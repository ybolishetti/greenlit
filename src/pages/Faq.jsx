import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

const SECTIONS = [
  {
    title: 'Getting started',
    items: [
      {
        q: 'What is Greenlit?',
        a: "Greenlit turns a plain-language description of a car problem — \"it makes a weird noise when I turn\" — into a precise, mechanic-ready diagnostic brief: ranked probable causes, an urgency rating, and the components a mechanic should inspect first. It works entirely in your browser with no download required — a dedicated app is coming soon.",
      },
      {
        q: 'Do I need to know anything about cars to use it?',
        a: "No — that's the whole point. The questions are in plain language with no jargon, and you can describe the problem however is easiest for you. Speak normally; Greenlit handles the translation into mechanic terms.",
      },
      {
        q: 'How do I describe my problem?',
        a: "Four ways, in any combination: record or upload audio of a noise, add a photo or video of visible damage or dashboard lights, answer a few guided questions, and use \"feel\" sliders for things like pedal stiffness, steering resistance, or vibration. No single input is required — capture whatever you can.",
      },
    ],
  },
  {
    title: 'Your brief',
    items: [
      {
        q: "What's in the diagnostic brief?",
        a: "A category for the issue, an urgency rating (Immediate, Monitor, or Routine), a ranked list of probable causes with confidence levels, the components a mechanic should inspect first, an estimated cost range, and your own words quoted back so the shop hears the symptom exactly as you described it. Share it at drop-off or export it as a PDF.",
      },
      {
        q: 'How accurate is the cost estimate?',
        a: "Close. Greenlit's estimates are grounded in real-world repair-cost data for the specific issue category and your vehicle's year, make, model, and mileage — so the range reflects what that repair actually tends to cost, not a wild guess. The final number can shift once a mechanic confirms exactly what's wrong, but you'll walk in knowing what to expect and whether a quote is fair.",
      },
    ],
  },
  {
    title: 'Accuracy & limits',
    items: [
      {
        q: 'Is this a real diagnosis?',
        a: "Think of it as a strong first step — and a good one. Greenlit gives you and your mechanic a structured, informed starting point instead of a vague description from memory. It's accurate and built on real diagnostic data, but no triage tool can promise 100% accuracy — the mechanic's inspection is what confirms the final answer.",
      },
      {
        q: 'Can Greenlit use my photos, video, and recordings?',
        a: "Photos and video are analyzed directly — Greenlit looks at what you captured (leaks, wear, damage, dashboard lights) and factors it into your brief. Audio recordings are saved and shared with your mechanic today, with automated sound analysis coming soon. Everything you capture travels with your brief, so the more you add, the sharper it gets.",
      },
    ],
  },
  {
    title: 'Privacy',
    items: [
      {
        q: 'Who can see my information?',
        a: "Your intake stays private to you. All AI processing runs securely on Greenlit's servers — your browser never handles the AI keys, and your raw intake isn't exposed to third parties. You decide when to share your brief, by bringing it to a shop or scanning a shop's QR code at drop-off.",
      },
    ],
  },
  {
    title: 'For repair shops',
    items: [
      {
        q: 'How does Greenlit help my shop?',
        a: "Customers arrive with a structured, ranked intake instead of a vague verbal description. You hand out a QR code at drop-off, and every intake comes in organized and prioritized before the car reaches your bay — so your team starts from the full story and spends less time playing twenty questions at the counter.",
      },
      {
        q: "Does Greenlit replace my technician's judgment?",
        a: "Not at all — and it's not meant to. Greenlit does the legwork of the first step: it lays out where to look first and the most likely causes, so your technician can move straight to confirming what's actually going on. The expertise stays with your team; Greenlit just gives them a running start.",
      },
    ],
  },
]

export default function Faq() {
  return (
    <div>
      <section className="mx-auto max-w-3xl px-6 pt-20 pb-10 text-center">
        <p className="text-sm font-medium tracking-wide text-brand uppercase">Questions?</p>
        <h1 className="mt-4 text-4xl md:text-5xl font-semibold tracking-tight text-white">
          Frequently asked questions
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-lg text-white/60">
          Everything you need to know about turning a car problem into a
          mechanic-ready brief.
        </p>
      </section>

      <section className="mx-auto max-w-3xl px-6 pb-16">
        {SECTIONS.map((section) => (
          <div key={section.title} className="mt-12 first:mt-0">
            <h2 className="text-sm font-medium tracking-wide text-brand uppercase">
              {section.title}
            </h2>
            <div className="mt-4 space-y-4">
              {section.items.map((item) => (
                <div
                  key={item.q}
                  className="rounded-2xl border border-line bg-panel p-6"
                >
                  <h3 className="font-medium text-white">{item.q}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/60">
                    {item.a}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="border-t border-line/60 bg-panel/40">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 px-6 py-16 text-center">
          <h2 className="text-2xl font-semibold text-white">Still have a question?</h2>
          <p className="max-w-xl text-white/50">
            The fastest way to see what Greenlit does is to try it — describe
            what your car is doing and get a brief in a few minutes.
          </p>
          <Link
            to="/intake"
            className="mt-2 inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-ink hover:bg-brand-dim transition-colors"
          >
            Start intake
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </div>
  )
}
