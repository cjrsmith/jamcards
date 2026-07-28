create or replace function public.is_valid_challenge_timer(timer jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  starts_at timestamptz;
  ends_at timestamptz;
  duration_hours numeric;
begin
  if timer is null then
    return true;
  end if;

  if jsonb_typeof(timer) <> 'object'
    or timer->>'startsAt' is null
    or timer->>'endsAt' is null
    or timer->>'durationHours' is null then
    return false;
  end if;

  starts_at := (timer->>'startsAt')::timestamptz;
  ends_at := (timer->>'endsAt')::timestamptz;
  duration_hours := (timer->>'durationHours')::numeric;

  return coalesce(
    duration_hours > 0
      and ends_at > starts_at
      and abs(extract(epoch from (ends_at - starts_at)) - duration_hours * 3600) < 1,
    false
  );
exception
  when others then
    return false;
end;
$$;

grant execute on function public.is_valid_challenge_timer(jsonb) to authenticated;

alter table public.challenges
  drop constraint challenges_timer_valid_check,
  add constraint challenges_timer_valid_check
    check (public.is_valid_challenge_timer(timer) is true);
