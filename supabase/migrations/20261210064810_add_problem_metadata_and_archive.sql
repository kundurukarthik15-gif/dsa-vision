-- Module 3: Add algorithm metadata, trace payload, and non-destructive archive
-- support to public.problems without disturbing existing published records or
-- historical user_progress rows.

ALTER TABLE public.problems
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS difficulty text NOT NULL DEFAULT 'beginner'
    CONSTRAINT problems_difficulty_check
      CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  ADD COLUMN IF NOT EXISTS time_complexity text,
  ADD COLUMN IF NOT EXISTS space_complexity text,
  ADD COLUMN IF NOT EXISTS pseudocode text,
  ADD COLUMN IF NOT EXISTS trace_data jsonb
    CONSTRAINT problems_trace_data_object_check
      CHECK (trace_data IS NULL OR jsonb_typeof(trace_data) = 'object'),
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS problems_published_active_idx
  ON public.problems (category, slug)
  WHERE is_published = true AND is_archived = false;

DROP POLICY IF EXISTS "problems_select_published" ON public.problems;

CREATE POLICY "problems_select_published"
  ON public.problems
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true AND is_archived = false);
