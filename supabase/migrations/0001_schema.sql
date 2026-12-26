-- Core tables for EASE-C progress and daily runner counters.

create table if not exists public.lesson_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_slug text not null,
  predict_passed_at timestamptz,
  code_passed_at timestamptz,
  explain_passed_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_slug)
);

create table if not exists public.runner_usage (
  subject text not null,
  day_utc date not null,
  runs_used integer not null default 0 check (runs_used >= 0),
  primary key (subject, day_utc)
);

alter table public.lesson_progress enable row level security;
alter table public.runner_usage enable row level security;

-- No policies: the browser roles are denied everything. Only the API secret key,
-- which bypasses RLS, reads or writes these tables.
revoke all on table public.lesson_progress from public, anon, authenticated;
revoke all on table public.runner_usage from public, anon, authenticated;

grant select on table public.lesson_progress to service_role;
grant select on table public.runner_usage to service_role;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
