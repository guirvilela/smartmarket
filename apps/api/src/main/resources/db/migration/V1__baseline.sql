-- Baseline: PostgreSQL extensions required by product matching.
-- pg_trgm: trigram similarity for the last matching stage (same packaging only).
-- unaccent: accent folding when normalizing product descriptions (AÇÚCAR -> ACUCAR).
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
