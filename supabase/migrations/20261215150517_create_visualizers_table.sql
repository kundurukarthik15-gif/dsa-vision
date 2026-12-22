-- Phase 4: Persistent user-generated visualizers & public shareable links.

create table if not exists public.visualizers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  algorithm text not null,
  template text not null,
  language text not null,
  source_code text not null,
  config jsonb not null
    constraint visualizers_config_object_check
      check (jsonb_typeof(config) = 'object'),
  is_public boolean not null default true,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

create index if not exists visualizers_user_id_created_at_idx
  on public.visualizers (user_id, created_at desc);

alter table public.visualizers enable row level security;

revoke all on public.visualizers from public, anon, authenticated;
grant select on public.visualizers to anon, authenticated;
grant insert, update, delete on public.visualizers to authenticated;
grant all on public.visualizers to service_role;

drop policy if exists "Users can read own visualizers" on public.visualizers;
create policy "Users can read own visualizers"
  on public.visualizers
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Anyone can read public visualizers by id" on public.visualizers;
create policy "Anyone can read public visualizers by id"
  on public.visualizers
  for select
  to anon, authenticated
  using (is_public = true);

drop policy if exists "Users can insert own visualizers" on public.visualizers;
create policy "Users can insert own visualizers"
  on public.visualizers
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own visualizers" on public.visualizers;
create policy "Users can delete own visualizers"
  on public.visualizers
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop trigger if exists visualizers_set_updated_at on public.visualizers;
create trigger visualizers_set_updated_at
  before update on public.visualizers
  for each row
  execute function private.set_updated_at();
