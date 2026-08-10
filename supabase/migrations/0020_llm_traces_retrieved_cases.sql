-- RAG observability: record which diagnostic_corpus cases were retrieved and
-- injected into each Diagnostician call, so we can later ask "did the
-- RAG-surfaced cases correlate with an accurate diagnosis?" against
-- intake_ratings. Compact by design — an array of {id, similarity}, not the
-- full case text (that lives in diagnostic_corpus, joinable by id). NULL for
-- interviewer traces and for diagnostician calls made with RAG disabled.

ALTER TABLE llm_traces
  ADD COLUMN retrieved_cases jsonb;
