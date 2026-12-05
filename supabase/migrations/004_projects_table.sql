-- SolarGrid: Loyihalarni bulutda saqlash uchun `public.projects` jadvali
CREATE TABLE IF NOT EXISTS public.projects (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_name TEXT NOT NULL DEFAULT 'Loyiha',
  client_name TEXT NOT NULL DEFAULT 'Mijoz',
  client_phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  roof_data JSONB,
  roofs_data JSONB,
  active_roof_id TEXT,
  panels_data JSONB DEFAULT '[]'::jsonb,
  financial_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_user_id ON public.projects (user_id);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own projects" ON public.projects;
CREATE POLICY "Users can manage own projects"
  ON public.projects
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
