-- RAG corpus for the Diagnostician: ~2.1M real NHTSA fault records
-- (customer verbatim + normalized component, with heuristic verified_cause
-- where available) embedded for similarity retrieval. This is training/
-- reference data, NOT customer-facing — service role only, no client access.
--
-- Embeddings are 384-dim from the `gte-small` model. The SAME model must be
-- used at query time (Supabase Edge Functions ship a built-in `gte-small`),
-- or vectors are not comparable. Ingested by
-- greenlit-data/greenlit-data-scripts/scripts/ingest_diagnostic_corpus.py.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE diagnostic_corpus (
  -- Primary key is the training-set row UUID (see build_training_set.py).
  -- NHTSA ODINO (source_id) is NOT unique — it repeats across components — so
  -- the row UUID is the idempotency key for re-runnable ingestion.
  id                   uuid PRIMARY KEY,
  source               text NOT NULL,
  source_id            text,
  vehicle_year         integer,
  vehicle_make         text,
  vehicle_model        text,
  customer_verbatim    text NOT NULL,
  component_normalized text,
  verified_cause       text,          -- heuristic (make/model/year/component) match, ~15% coverage — a hint, not ground truth
  urgency              text,
  modality             text NOT NULL DEFAULT 'text',
  embedding            vector(384),   -- gte-small; cosine distance
  created_at           timestamptz NOT NULL DEFAULT now()
);

-- HNSW index for approximate-nearest-neighbor cosine search.
CREATE INDEX diagnostic_corpus_embedding_idx
  ON diagnostic_corpus USING hnsw (embedding vector_cosine_ops);

-- Filter helpers for the soft vehicle-preference re-rank in the RPC below.
CREATE INDEX diagnostic_corpus_vehicle_idx
  ON diagnostic_corpus (vehicle_make, vehicle_model, vehicle_year);

ALTER TABLE diagnostic_corpus ENABLE ROW LEVEL SECURITY;

-- No policies at all: RLS-enabled with zero policies denies anon/authenticated
-- entirely, while the service role (Edge Function + ingestion script) bypasses
-- RLS. Corpus rows must never be exposed to end users.

-- Retrieval RPC: ANN on the HNSW index first (raw cosine, index-accelerated),
-- then re-rank the candidate set with a soft same-vehicle preference —
-- cross-vehicle matches are down-weighted by 0.7 rather than excluded, so a
-- 2018 Civic brake complaint can still surface for a 2020 Corolla brake case.
CREATE OR REPLACE FUNCTION match_diagnostic_corpus(
  query_embedding vector(384),
  match_count     integer DEFAULT 5,
  filter_make     text    DEFAULT NULL,
  filter_model    text    DEFAULT NULL,
  filter_year     integer DEFAULT NULL
)
RETURNS TABLE (
  id                   uuid,
  customer_verbatim    text,
  component_normalized text,
  verified_cause       text,
  urgency              text,
  vehicle_make         text,
  vehicle_model        text,
  vehicle_year         integer,
  similarity           double precision
)
LANGUAGE sql STABLE
AS $$
  WITH candidates AS (
    -- Pull a generous candidate pool via the HNSW index (raw cosine order).
    SELECT
      c.id, c.customer_verbatim, c.component_normalized, c.verified_cause,
      c.urgency, c.vehicle_make, c.vehicle_model, c.vehicle_year,
      (c.embedding <=> query_embedding) AS distance
    FROM diagnostic_corpus c
    ORDER BY c.embedding <=> query_embedding
    LIMIT GREATEST(match_count * 10, 50)
  )
  SELECT
    candidates.id, candidates.customer_verbatim, candidates.component_normalized,
    candidates.verified_cause, candidates.urgency, candidates.vehicle_make,
    candidates.vehicle_model, candidates.vehicle_year,
    (1 - candidates.distance) * CASE
      WHEN filter_make IS NOT NULL
       AND candidates.vehicle_make = filter_make
       AND (filter_model IS NULL OR candidates.vehicle_model = filter_model)
       AND (filter_year  IS NULL OR candidates.vehicle_year  = filter_year)
      THEN 1.0
      ELSE 0.7
    END AS similarity
  FROM candidates
  ORDER BY similarity DESC
  LIMIT match_count;
$$;
