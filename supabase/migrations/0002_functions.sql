-- Atomic quota and progress functions. Day boundaries come from the database clock in UTC.

create or replace function public.claim_runner_runs(
  p_subject text,
  p_amount integer,
  p_cap integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
begin
  if p_subject is null or p_subject = '' or p_amount is null or p_amount < 1 or p_cap is null or p_cap < 0 or p_amount > p_cap then
    return false;
  end if;

  insert into public.runner_usage (subject, day_utc, runs_used)
  values (p_subject, v_day, p_amount)
  on conflict (subject, day_utc) do update
    set runs_used = public.runner_usage.runs_used + excluded.runs_used
    where public.runner_usage.runs_used + excluded.runs_used <= p_cap;

  return found;
end;
$$;

create or replace function public.release_runner_runs(
  p_subject text,
  p_amount integer
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
  v_amount integer := greatest(coalesce(p_amount, 0), 0);
begin
  if p_subject is null or v_amount = 0 then
    return;
  end if;

  update public.runner_usage
  set runs_used = greatest(runs_used - v_amount, 0)
  where subject = p_subject and day_utc = v_day;
end;
$$;

create or replace function public.record_lesson_step(
  p_user_id uuid,
  p_lesson_slug text,
  p_step text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user_id is null or p_lesson_slug is null or p_lesson_slug = '' or p_step not in ('predict', 'code', 'explain') then
    return;
  end if;

  insert into public.lesson_progress (user_id, lesson_slug)
  values (p_user_id, p_lesson_slug)
  on conflict (user_id, lesson_slug) do nothing;

  update public.lesson_progress
  set
    predict_passed_at = case when p_step = 'predict' then coalesce(predict_passed_at, now()) else predict_passed_at end,
    code_passed_at = case when p_step = 'code' then coalesce(code_passed_at, now()) else code_passed_at end,
    explain_passed_at = case when p_step = 'explain' then coalesce(explain_passed_at, now()) else explain_passed_at end,
    updated_at = now()
  where user_id = p_user_id and lesson_slug = p_lesson_slug;

  update public.lesson_progress
  set completed_at = coalesce(completed_at, now())
  where user_id = p_user_id
    and lesson_slug = p_lesson_slug
    and predict_passed_at is not null
    and code_passed_at is not null
    and explain_passed_at is not null
    and completed_at is null;
end;
$$;

revoke all on function public.claim_runner_runs(text, integer, integer) from public, anon, authenticated;
revoke all on function public.release_runner_runs(text, integer) from public, anon, authenticated;
revoke all on function public.record_lesson_step(uuid, text, text) from public, anon, authenticated;

grant execute on function public.claim_runner_runs(text, integer, integer) to service_role;
grant execute on function public.release_runner_runs(text, integer) to service_role;
grant execute on function public.record_lesson_step(uuid, text, text) to service_role;
