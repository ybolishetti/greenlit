// Client-side video frame extraction.
//
// Claude has no video input, so a recorded/uploaded clip on its own tells the
// Diagnostician nothing. We sample a few evenly-spaced still frames from the
// clip in the browser (via an offscreen <video> + <canvas>) and upload them as
// ordinary photo media — the llm-proxy then attaches them to the model call as
// image blocks alongside the raw video (which is kept for the mechanic).
//
// Best-effort by design: some codecs won't decode in every browser. Callers
// should treat a thrown error (or an empty array) as "no frames" and still
// upload the original video.

function waitForEvent(el, name, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      el.removeEventListener(name, onOk)
      el.removeEventListener('error', onErr)
      clearTimeout(timer)
    }
    const onOk = () => {
      cleanup()
      resolve()
    }
    const onErr = () => {
      cleanup()
      reject(new Error(`video "${name}" failed`))
    }
    const timer = setTimeout(() => {
      cleanup()
      reject(new Error(`video "${name}" timed out`))
    }, timeoutMs)
    el.addEventListener(name, onOk, { once: true })
    el.addEventListener('error', onErr, { once: true })
  })
}

function seek(video, time) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked)
      video.removeEventListener('error', onErr)
      clearTimeout(timer)
    }
    const onSeeked = () => {
      cleanup()
      resolve()
    }
    const onErr = () => {
      cleanup()
      reject(new Error('video seek failed'))
    }
    const timer = setTimeout(() => {
      cleanup()
      reject(new Error('video seek timed out'))
    }, 15000)
    video.addEventListener('seeked', onSeeked, { once: true })
    video.addEventListener('error', onErr, { once: true })
    try {
      video.currentTime = time
    } catch (err) {
      cleanup()
      reject(err)
    }
  })
}

// MediaRecorder-produced WebM often reports duration = Infinity until the
// browser is forced to compute it by seeking past the end. This nudges it and
// waits for the corrected value.
async function resolveDuration(video) {
  if (Number.isFinite(video.duration) && video.duration > 0) return video.duration
  try {
    await new Promise((resolve, reject) => {
      const cleanup = () => {
        video.removeEventListener('durationchange', onChange)
        clearTimeout(timer)
      }
      const onChange = () => {
        if (Number.isFinite(video.duration) && video.duration > 0) {
          cleanup()
          resolve()
        }
      }
      const timer = setTimeout(() => {
        cleanup()
        reject(new Error('duration resolve timed out'))
      }, 5000)
      video.addEventListener('durationchange', onChange)
      video.currentTime = 1e101
    })
    video.currentTime = 0
  } catch {
    /* fall through — caller handles a non-finite duration */
  }
  return Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0
}

/**
 * Extract up to `maxFrames` evenly-spaced JPEG stills from a video Blob/File.
 * Returns an array of File objects (image/jpeg); may be empty if decoding fails.
 */
export async function extractVideoFrames(blob, { maxFrames = 3, quality = 0.8 } = {}) {
  const url = URL.createObjectURL(blob)
  const video = document.createElement('video')
  video.preload = 'auto'
  video.muted = true
  video.playsInline = true
  video.crossOrigin = 'anonymous'
  video.src = url

  try {
    await waitForEvent(video, 'loadedmetadata')
    const duration = await resolveDuration(video)

    const count = Math.max(1, maxFrames)
    const timestamps = []
    if (duration <= 0) {
      timestamps.push(0)
    } else {
      // Skip the very first/last instants (often black or blurred).
      for (let i = 0; i < count; i++) {
        const frac = (i + 1) / (count + 1)
        timestamps.push(Math.min(duration * frac, Math.max(0, duration - 0.05)))
      }
    }

    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    const frames = []

    for (const t of timestamps) {
      try {
        await seek(video, t)
      } catch {
        continue
      }
      const w = video.videoWidth
      const h = video.videoHeight
      if (!w || !h) continue
      canvas.width = w
      canvas.height = h
      ctx.drawImage(video, 0, 0, w, h)
      const frameBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
      if (frameBlob) {
        frames.push(new File([frameBlob], `frame-${frames.length + 1}.jpg`, { type: 'image/jpeg' }))
      }
    }

    return frames
  } finally {
    URL.revokeObjectURL(url)
  }
}
