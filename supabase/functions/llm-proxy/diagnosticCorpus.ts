// Diagnostician RAG retrieval against the `diagnostic_corpus` table.
//
// Lives in the Edge Function (not src/) because it depends on two server-only
// capabilities: the built-in `Supabase.ai` embedding model and service-role
// access to the private corpus via the admin client.
//
// The embedding model here MUST match the one used at ingest
// (thenlper/gte-small, mean-pooled + L2-normalized, 384-dim). The Supabase
// edge runtime's built-in `gte-small` is the same checkpoint, so query and
// stored vectors are comparable. If you change one side, change both.
import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'

// Provided by the Supabase Edge runtime.
declare const Supabase: {
  ai: {
    Session: new (model: string) => {
      run(input: string, opts?: Record<string, unknown>): Promise<number[]>
    }
  }
}

export interface CorpusMatch {
  id: string
  customer_verbatim: string
  component_normalized: string | null
  verified_cause: string | null
  urgency: string | null
  vehicle_make: string | null
  vehicle_model: string | null
  vehicle_year: number | null
  similarity: number
}

type Vehicle =
  | { year?: number | string | null; make?: string | null; model?: string | null }
  | null
  | undefined

// One session per isolate — model load is cached across warm invocations.
let _session: InstanceType<typeof Supabase.ai.Session> | null = null
function gteSmall() {
  if (!_session) _session = new Supabase.ai.Session('gte-small')
  return _session
}

function textFromContent(content: unknown): string {
  if (content == null) return ''
  if (typeof content === 'string') return content
  if (Array.isArray(content)) return content.map(textFromContent).filter(Boolean).join(' ')
  if (typeof content === 'object') {
    const o = content as Record<string, unknown>
    for (const key of ['text', 'free_text', 'value', 'answer', 'text_content']) {
      const v = o[key]
      if (typeof v === 'string' && v.trim()) return v
    }
  }
  return ''
}

// Roles that are NOT the driver — everything else is treated as the driver's
// own words. Inverted allow-list so we don't depend on the exact user-role
// string (which varies), and we still capture Q&A answers.
const NON_USER_ROLES = new Set([
  'assistant',
  'system',
  'interviewer',
  'diagnostician',
  'ai',
  'bot',
])

/**
 * Build the retrieval query from the driver's own words: user-role message
 * text plus any free-text media description. Falls back to all message text if
 * nothing looks like a user role, so the query is never empty. Capped to keep
 * within gte-small's 512-token window.
 */
export function buildRetrievalQuery(
  conversation: Array<{ role?: string; content?: unknown }> = [],
  mediaSummary: Array<{ text_content?: unknown }> = [],
): string {
  const userParts = conversation
    .filter((m) => !NON_USER_ROLES.has(String(m.role ?? '').toLowerCase()))
    .map((m) => textFromContent(m.content).trim())
    .filter(Boolean)
  const parts = userParts.length
    ? userParts
    : conversation.map((m) => textFromContent(m.content).trim()).filter(Boolean)
  const mediaText = (mediaSummary ?? [])
    .map((m) => (typeof m.text_content === 'string' ? m.text_content.trim() : ''))
    .filter(Boolean)
  return [...parts, ...mediaText].join('\n').slice(0, 2000).trim()
}

export async function embedQuery(text: string): Promise<number[]> {
  // mean_pool + normalize to match the ingest-side encode(normalize=True).
  return await gteSmall().run(text, { mean_pool: true, normalize: true })
}

/**
 * Retrieve the top-k most similar historical cases. Soft-prefers the same
 * vehicle (the RPC down-weights cross-vehicle matches, does not exclude them).
 * Fail-open: any error returns [] so retrieval can never block a diagnosis.
 */
export async function retrieveSimilarCases(
  admin: SupabaseClient,
  queryText: string,
  vehicle: Vehicle,
  k = 5,
): Promise<CorpusMatch[]> {
  const trimmed = (queryText ?? '').trim()
  if (!trimmed) return []

  let embedding: number[]
  try {
    embedding = await embedQuery(trimmed)
  } catch (err) {
    console.error('[diagnosticCorpus] embed failed:', err)
    return []
  }

  const norm = (v: string | null | undefined) =>
    v != null && String(v).trim() !== '' ? String(v).trim().toUpperCase() : null
  const rawYear = vehicle?.year
  const yearNum =
    rawYear != null && String(rawYear).trim() !== '' ? parseInt(String(rawYear), 10) : NaN

  const { data, error } = await admin.rpc('match_diagnostic_corpus', {
    // Passed as a JS number[]; PostgREST coerces it to the vector(384) arg.
    query_embedding: embedding,
    match_count: k,
    filter_make: norm(vehicle?.make),
    filter_model: norm(vehicle?.model),
    filter_year: Number.isFinite(yearNum) ? yearNum : null,
  })

  if (error) {
    console.error('[diagnosticCorpus] match RPC failed:', error.message)
    return []
  }
  return (data ?? []) as CorpusMatch[]
}
