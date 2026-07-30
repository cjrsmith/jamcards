create table public.jam_attempts (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  participant_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'joined',
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  constraint jam_attempts_participant_unique unique (challenge_id, participant_id),
  constraint jam_attempts_status_check check (status in ('joined', 'left')),
  constraint jam_attempts_state_check check (
    (status = 'joined' and left_at is null)
    or (status = 'left' and left_at is not null and left_at >= joined_at)
  )
);

create index jam_attempts_participant_joined_idx
on public.jam_attempts(participant_id, joined_at desc, id);

alter table public.jam_attempts enable row level security;
revoke all on table public.jam_attempts from public, anon, authenticated;
grant select on table public.jam_attempts to authenticated;

create policy "Participants read their own Jam attempts"
on public.jam_attempts
for select
to authenticated
using (auth.uid() = participant_id);

create or replace function public.get_jam_participation_context(p_slug text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  viewer_id uuid := auth.uid();
  challenge_record public.challenges%rowtype;
  attempt_record public.jam_attempts%rowtype;
  evaluated_at timestamptz := clock_timestamp();
  eligible boolean := false;
  next_boundary timestamptz;
begin
  if p_slug is null or char_length(p_slug) > 100 then
    return jsonb_build_object('state', 'unavailable', 'can_leave', false, 'evaluated_at', evaluated_at, 'next_boundary_at', null);
  end if;

  select challenge.* into challenge_record
  from public.challenges as challenge
  where challenge.slug = p_slug
    and challenge.status = 'finalised';

  if not found then
    return jsonb_build_object('state', 'unavailable', 'can_leave', false, 'evaluated_at', evaluated_at, 'next_boundary_at', null);
  end if;

  next_boundary := case
    when challenge_record.timer is null then null
    when (challenge_record.timer->>'startsAt')::timestamptz > evaluated_at then (challenge_record.timer->>'startsAt')::timestamptz
    when (challenge_record.timer->>'endsAt')::timestamptz > evaluated_at then (challenge_record.timer->>'endsAt')::timestamptz
    else null
  end;

  if viewer_id is not null and viewer_id = challenge_record.owner_id then
    return jsonb_build_object('state', 'host', 'can_leave', false, 'evaluated_at', evaluated_at, 'next_boundary_at', next_boundary);
  end if;

  if viewer_id is not null then
    select attempt.* into attempt_record
    from public.jam_attempts as attempt
    where attempt.challenge_id = challenge_record.id
      and attempt.participant_id = viewer_id;

    if found then
      return jsonb_build_object(
        'state', attempt_record.status,
        'can_leave', attempt_record.status = 'joined'
          and challenge_record.timer is not null
          and (challenge_record.timer->>'startsAt')::timestamptz > evaluated_at,
        'evaluated_at', evaluated_at,
        'next_boundary_at', next_boundary
      );
    end if;
  end if;

  eligible := exists (
    select 1
    from public.jamverse_publications as publication
    where publication.challenge_id = challenge_record.id
      and publication.unlisted_at is null
      and publication.moderation_status = 'visible'
  ) and not exists (
    select 1 from public.games as game where game.challenge_id = challenge_record.id
  ) and (
    challenge_record.timer is null
    or (challenge_record.timer->>'endsAt')::timestamptz > evaluated_at
  );

  return jsonb_build_object(
    'state', case
      when eligible and viewer_id is null then 'sign_in'
      when eligible then 'available'
      else 'unavailable'
    end,
    'can_leave', false,
    'evaluated_at', evaluated_at,
    'next_boundary_at', next_boundary
  );
end;
$$;

create or replace function public.join_jam(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  participant uuid := auth.uid();
  challenge_record public.challenges%rowtype;
  existing_attempt public.jam_attempts%rowtype;
  joined_now timestamptz;
begin
  if participant is null or p_slug is null or char_length(p_slug) > 100 then
    raise exception 'This Jam is not open to joining';
  end if;

  select challenge.* into challenge_record
  from public.challenges as challenge
  where challenge.slug = p_slug
    and challenge.status = 'finalised'
  for update;

  if not found or challenge_record.owner_id = participant then
    raise exception 'This Jam is not open to joining';
  end if;

  select attempt.* into existing_attempt
  from public.jam_attempts as attempt
  where attempt.challenge_id = challenge_record.id
    and attempt.participant_id = participant;

  if found then
    if existing_attempt.status = 'joined' then
      return public.get_jam_participation_context(p_slug);
    end if;
    raise exception 'This Jam is not open to joining';
  end if;

  joined_now := clock_timestamp();

  if not exists (
    select 1
    from public.jamverse_publications as publication
    where publication.challenge_id = challenge_record.id
      and publication.unlisted_at is null
      and publication.moderation_status = 'visible'
    for share
  ) or exists (
    select 1 from public.games as game where game.challenge_id = challenge_record.id
  ) or (
    challenge_record.timer is not null
    and (challenge_record.timer->>'endsAt')::timestamptz <= joined_now
  ) then
    raise exception 'This Jam is not open to joining';
  end if;

  insert into public.jam_attempts (challenge_id, participant_id, joined_at)
  values (challenge_record.id, participant, joined_now);

  return public.get_jam_participation_context(p_slug);
end;
$$;

create or replace function public.leave_jam(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  participant uuid := auth.uid();
  challenge_record public.challenges%rowtype;
  attempt_record public.jam_attempts%rowtype;
  leave_now timestamptz;
begin
  if participant is null or p_slug is null or char_length(p_slug) > 100 then
    raise exception 'This attempt cannot be left';
  end if;

  select challenge.* into challenge_record
  from public.challenges as challenge
  where challenge.slug = p_slug
    and challenge.status = 'finalised'
  for update;

  select attempt.* into attempt_record
  from public.jam_attempts as attempt
  where attempt.challenge_id = challenge_record.id
    and attempt.participant_id = participant
  for update;

  if not found then
    raise exception 'This attempt cannot be left';
  end if;

  if attempt_record.status = 'left' then
    return public.get_jam_participation_context(p_slug);
  end if;

  leave_now := clock_timestamp();

  if challenge_record.timer is null
    or (challenge_record.timer->>'startsAt')::timestamptz <= leave_now then
    raise exception 'This attempt cannot be left';
  end if;

  update public.jam_attempts as attempt
  set status = 'left', left_at = leave_now
  where attempt.id = attempt_record.id;

  return public.get_jam_participation_context(p_slug);
end;
$$;

create or replace function public.get_my_jam_attempts(p_limit integer, p_offset integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  participant uuid := auth.uid();
  evaluated_at timestamptz := statement_timestamp();
  result jsonb;
begin
  if participant is null then
    raise exception 'Authentication required';
  end if;

  if p_limit is null or p_limit < 1 or p_limit > 25
    or p_offset is null or p_offset < 0 or p_offset > 5000 then
    raise exception 'Invalid attempt pagination';
  end if;

  with attempts as (
    select
      attempt.id as sort_id,
      challenge.slug as jam_slug,
      challenge.title as jam_title,
      challenge.mode_id,
      public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer) as cards,
      challenge.timer,
      attempt.joined_at,
      case
        when game.id is not null then 'completed'
        when challenge.timer is null then 'active'
        when (challenge.timer->>'startsAt')::timestamptz > evaluated_at then 'upcoming'
        when (challenge.timer->>'endsAt')::timestamptz <= evaluated_at then 'expired'
        else 'active'
      end as lifecycle
    from public.jam_attempts as attempt
    join public.challenges as challenge on challenge.id = attempt.challenge_id
    left join public.games as game on game.challenge_id = challenge.id
    where attempt.participant_id = participant
      and attempt.status = 'joined'
    order by attempt.joined_at desc, attempt.id
    limit p_limit
    offset p_offset
  ),
  boundary as (
    select min(candidate.boundary_at) as value
    from public.jam_attempts as attempt
    join public.challenges as challenge on challenge.id = attempt.challenge_id
    cross join lateral (
      values
        ((challenge.timer->>'startsAt')::timestamptz),
        ((challenge.timer->>'endsAt')::timestamptz)
    ) as candidate(boundary_at)
    where attempt.participant_id = participant
      and attempt.status = 'joined'
      and challenge.timer is not null
      and candidate.boundary_at > evaluated_at
  )
  select jsonb_build_object(
    'attempts', coalesce((select jsonb_agg(to_jsonb(attempts) - 'sort_id' order by attempts.joined_at desc, attempts.sort_id) from attempts), '[]'::jsonb),
    'evaluated_at', evaluated_at,
    'next_boundary_at', boundary.value
  ) into result
  from boundary;

  return result;
end;
$$;

revoke all on function public.get_jam_participation_context(text) from public, anon, authenticated;
revoke all on function public.join_jam(text) from public, anon, authenticated;
revoke all on function public.leave_jam(text) from public, anon, authenticated;
revoke all on function public.get_my_jam_attempts(integer, integer) from public, anon, authenticated;
grant execute on function public.get_jam_participation_context(text) to anon, authenticated;
grant execute on function public.join_jam(text) to authenticated;
grant execute on function public.leave_jam(text) to authenticated;
grant execute on function public.get_my_jam_attempts(integer, integer) to authenticated;
