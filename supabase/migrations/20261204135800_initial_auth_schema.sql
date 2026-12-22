-- Initial authentication and domain schema for DSA Vision (ADR 0001).
-- Prepared locally only; do not execute directly without review and verification.

-- ---------------------------------------------------------------------------
-- 1. Non-exposed internal schema for privileged helper/trigger functions
-- ---------------------------------------------------------------------------
create schema if not exi sts private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. public.profiles (1:1 application profile referencing auth.users)
-- ----------------  -----------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'student'
    constraint profiles_role_check check (role in ('student', 'admin')),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

alter table public.profiles enable row level security;

revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant all on public.profiles to service_role;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and role = (
      select p.role
      from public.profiles as p
      where p.id = (select auth.uid())
    )
  );

create or replace function private.guard_profile_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Defense-in-depth alongside column-level GRANT and RLS WITH CHECK:
  -- block self-privilege escalation if table-wide UPDATE is ever granted.
  -- `current_user` is a reserved SQL keyword (unaffected by search_path = '').
  if new.role is distinct from old.role
     and current_user in ('anon', 'authenticated') then
    raise exception 'Users cannot modify their own role';
  end if;

  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function private.guard_profile_update() from public, anon, authenticated, service_role;

drop trigger if exists profiles_guard_update on public.profiles;
create trigger profiles_guard_update
  before update on public.profiles
  for each row
  execute function private.guard_profile_update();

-- Hardened signup trigger function:
-- Lives in the non-exposed `private` schema with EXECUTE revoked, pins
-- `search_path = ''`, qualifies all references, and forces role = 'student'
-- (ignoring any user-supplied raw_user_meta_data). Note: auth.uid() is NULL
-- during auth.users insertion because no user session exists yet.
-- Intended Supabase migration runner is `postgres` (which owns the function
-- and holds BYPASSRLS so inserts into RLS-enabled public.profiles succeed);
-- explicit OWNER TO postgres is omitted to keep local/CI runs portable.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role)
  values (new.id, 'student');
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated, service_role;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- 3. public.problems (Algorithm catalogue)
-- ---------------------------------------------------------------------------
create table if not exists public.problems (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  slug text not null unique,
  title text not null,
  category text not null default 'dsa'
    constraint problems_category_check check (category in ('dsa', 'python', 'java', 'backend')),
  is_published boolean not null default true,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

alter table public.problems enable row level security;

-- Resolved (docs/auth-requirements.md Question 2): anon and authenticated may
-- read published problems (is_published = true); unpublished problems stay
-- hidden, personal progress requires authentication, Anonymous Sign-Ins must
-- remain disabled, email verification must be enforced in Supabase Auth
-- settings (auth.uid() alone does not verify email), public /api/traces must
-- expose only published data, and service_role is server-side admin only.
revoke all on public.problems from public, anon, authenticated;
grant select on public.problems to anon, authenticated;
grant all on public.problems to service_role;

drop policy if exists "problems_select_published" on public.problems;
create policy "problems_select_published"
  on public.problems
  for select
  to anon, authenticated
  using (is_published = true);

drop trigger if exists problems_set_updated_at on public.problems;
create trigger problems_set_updated_at
  before update on public.problems
  for each row
  execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. public.user_progress (Student progress scoped to public.profiles)
-- ---------------------------------------------------------------------------
create table if not exists public.user_progress (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  problem_id uuid not null references public.problems(id) on delete cascade,
  status text not null default 'not_started'
    constraint user_progress_status_check check (status in ('not_started', 'in_progress', 'completed')),
  last_step_index integer not null default 0
    constraint user_progress_last_step_index_check check (last_step_index >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint user_progress_user_problem_unique unique (user_id, problem_id),
  constraint user_progress_not_started_step_check check (
    status <> 'not_started' or last_step_index = 0
  ),
  constraint user_progress_completed_at_check check (
    (status = 'completed' and completed_at is not null)
    or (status <> 'completed' and completed_at is null)
  )
);

-- Index problem_id FK explicitly; user_id is the leading column of
-- user_progress_user_problem_unique.
create index if not exists user_progress_problem_id_idx
  on public.user_progress (problem_id);

alter table public.user_progress enable row level security;

-- Least-privilege column grants: id, user_id (on update), problem_id (on update),
-- completed_at, created_at, and updated_at are never directly writable by clients.
revoke all on public.user_progress from public, anon, authenticated;
grant select on public.user_progress to authenticated;
grant insert (user_id, problem_id, status, last_step_index)
  on public.user_progress to authenticated;
grant update (status, last_step_index)
  on public.user_progress to authenticated;
grant all on public.user_progress to service_role;

drop policy if exists "user_progress_select_own" on public.user_progress;
create policy "user_progress_select_own"
  on public.user_progress
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_progress_insert_own" on public.user_progress;
create policy "user_progress_insert_own"
  on public.user_progress
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.problems as pr
      where pr.id = problem_id
    )
  );

drop policy if exists "user_progress_update_own" on public.user_progress;
create policy "user_progress_update_own"
  on public.user_progress
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.problems as pr
      where pr.id = problem_id
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.problems as pr
      where pr.id = problem_id
    )
  );

-- Enforces completion monotonicity and reset state on ALL anon/authenticated writes
-- (both RPC calls and direct PostgREST INSERT/PATCH).
-- Note: `service_role` / `postgres` bypass the student state machine for admin
-- backfills and repairs, while still obeying table CHECK constraints and
-- automatic `updated_at` maintenance.
create or replace function private.enforce_user_progress_state()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.status = 'completed' then
        new.completed_at := pg_catalog.now();
      elsif new.status = 'not_started' then
        if new.last_step_index <> 0 then
          raise exception 'not_started progress must have last_step_index = 0'
            using errcode = '22023';
        end if;
        new.completed_at := null;
      else
        new.completed_at := null;
      end if;
    elsif tg_op = 'UPDATE' then
      if new.status = 'not_started' then
        if new.last_step_index <> 0 then
          raise exception 'Resetting to not_started requires last_step_index = 0'
            using errcode = '22023';
        end if;
        new.completed_at := null;
      elsif old.status = 'completed' then
        new.status := 'completed';
        new.completed_at := coalesce(old.completed_at, pg_catalog.now());
      elsif new.status = 'completed' then
        new.completed_at := coalesce(old.completed_at, pg_catalog.now());
      else
        new.completed_at := null;
      end if;
    end if;
  end if;

  if tg_op = 'UPDATE' then
    new.updated_at := pg_catalog.now();
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_user_progress_state()
  from public, anon, authenticated, service_role;

drop trigger if exists user_progress_set_updated_at on public.user_progress;
drop trigger if exists user_progress_enforce_state on public.user_progress;
create trigger user_progress_enforce_state
  before insert or update on public.user_progress
  for each row
  execute function private.enforce_user_progress_state();

-- User-scoped atomic progress upsert / reset RPC.
-- `p_reset = true` (with 'not_started', 0) is the sole RPC reset path;
-- calling with `p_reset = false` and `p_status = 'not_started'` creates an
-- initial row if absent without overwriting an existing row's progress.
create or replace function public.upsert_user_progress(
  p_problem_id uuid,
  p_status text default 'not_started',
  p_last_step_index integer default 0,
  p_reset boolean default false
)
returns public.user_progress
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_row public.user_progress;
begin
  if v_user_id is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if p_problem_id is null then
    raise exception 'p_problem_id must not be null'
      using errcode = '22004';
  end if;

  if p_reset is null then
    raise exception 'p_reset must not be null'
      using errcode = '22004';
  end if;

  if p_status is null
     or p_status not in ('not_started', 'in_progress', 'completed') then
    raise exception 'Invalid status: %. Allowed values are not_started, in_progress, completed.', p_status
      using errcode = '22023';
  end if;

  if p_last_step_index is null or p_last_step_index < 0 then
    raise exception 'p_last_step_index must be a non-negative integer'
      using errcode = '22023';
  end if;

  if p_status = 'not_started' and p_last_step_index <> 0 then
    raise exception 'status = not_started requires p_last_step_index = 0'
      using errcode = '22023';
  end if;

  if p_reset and (p_status <> 'not_started' or p_last_step_index <> 0) then
    raise exception 'When p_reset is true, p_status must be not_started and p_last_step_index must be 0'
      using errcode = '22023';
  end if;

  -- Evaluates problems_select_published RLS; same error for missing or unpublished.
  if not exists (
    select 1
    from public.problems as pr
    where pr.id = p_problem_id
  ) then
    raise exception 'Problem not found or unavailable'
      using errcode = '42501';
  end if;

  insert into public.user_progress (
    user_id,
    problem_id,
    status,
    last_step_index
  )
  values (
    v_user_id,
    p_problem_id,
    case when p_reset then 'not_started' else p_status end,
    case when p_reset then 0 else p_last_step_index end
  )
  on conflict (user_id, problem_id) do update
  set status = case
        when p_reset then 'not_started'
        when public.user_progress.status = 'completed' then 'completed'
        when excluded.status = 'not_started' then public.user_progress.status
        else excluded.status
      end,
      last_step_index = case
        when p_reset then 0
        when excluded.status = 'not_started' then public.user_progress.last_step_index
        else excluded.last_step_index
      end
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.upsert_user_progress(uuid, text, integer, boolean)
  from public, anon, service_role;
grant execute on function public.upsert_user_progress(uuid, text, integer, boolean)
  to authenticated;
