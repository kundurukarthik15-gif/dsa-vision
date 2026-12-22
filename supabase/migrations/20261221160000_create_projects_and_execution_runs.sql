-- Phase 6.3: Persistent IDE projects and execution run history (preserving public.visualizers).

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  language text not null,
  code text not null,
  instructions text,
  latest_analysis jsonb
    constraint projects_latest_analysis_object_check
      check (latest_analysis is null or jsonb_typeof(latest_analysis) = 'object'),
  latest_config jsonb
    constraint projects_latest_config_object_check
      check (latest_config is null or jsonb_typeof(latest_config) = 'object'),
  visualizer_id uuid references public.visualizers(id) on delete set null,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

create index if not exists projects_user_id_updated_at_idx
  on public.projects (user_id, updated_at desc);

alter table public.projects enable row level security;

revoke all on public.projects from public, anon, authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant all on public.projects to service_role;

drop policy if exists "Users can read own projects" on public.projects;
create policy "Users can read own projects"
  on public.projects
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own projects" on public.projects;
create policy "Users can insert own projects"
  on public.projects
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own projects" on public.projects;
create policy "Users can update own projects"
  on public.projects
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own projects" on public.projects;
create policy "Users can delete own projects"
  on public.projects
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
  before update on public.projects
  for each row
  execute function private.set_updated_at();

create table if not exists public.execution_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  title text not null,
  algorithm text not null,
  template text not null,
  language text not null,
  source_code text not null,
  instructions text,
  verification_source text,
  config jsonb not null
    constraint execution_runs_config_object_check
      check (jsonb_typeof(config) = 'object'),
  analysis jsonb
    constraint execution_runs_analysis_object_check
      check (analysis is null or jsonb_typeof(analysis) = 'object'),
  created_at timestamptz not null default pg_catalog.now()
);

create index if not exists execution_runs_user_id_created_at_idx
  on public.execution_runs (user_id, created_at desc);

create index if not exists execution_runs_project_id_created_at_idx
  on public.execution_runs (project_id, created_at desc);

alter table public.execution_runs enable row level security;

revoke all on public.execution_runs from public, anon, authenticated;
grant select, insert, delete on public.execution_runs to authenticated;
grant all on public.execution_runs to service_role;

drop policy if exists "Users can read own execution_runs" on public.execution_runs;
create policy "Users can read own execution_runs"
  on public.execution_runs
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own execution_runs" on public.execution_runs;
create policy "Users can insert own execution_runs"
  on public.execution_runs
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own execution_runs" on public.execution_runs;
create policy "Users can delete own execution_runs"
  on public.execution_runs
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
