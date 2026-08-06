create function public.jam_lifecycle(p_timer jsonb, p_has_host_game boolean, p_at timestamptz)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_has_host_game and (p_timer is null or (p_timer->>'endsAt')::timestamptz <= p_at) then 'completed'
    when p_timer is not null and (p_timer->>'startsAt')::timestamptz > p_at then 'upcoming'
    when p_timer is not null and (p_timer->>'endsAt')::timestamptz <= p_at then 'expired'
    else 'active'
  end;
$$;

revoke all on function public.jam_lifecycle(jsonb,boolean,timestamptz)
from public, anon, authenticated;

alter function public.get_jam_participation_context(text)
rename to get_jam_participation_context_0023;

create function public.get_jam_participation_context(p_slug text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  viewer_id uuid := auth.uid();
  base jsonb;
  can_leave boolean := false;
begin
  base := public.get_jam_participation_context_0023(p_slug);
  if viewer_id is not null and base->>'state' = 'joined' and (base->>'has_outcome')::boolean is false then
    select public.jam_lifecycle(challenge.timer, host_game.id is not null, statement_timestamp()) in ('upcoming', 'active')
    into can_leave
    from public.challenges as challenge
    join public.jam_attempts as attempt on attempt.challenge_id = challenge.id
      and attempt.participant_id = viewer_id and attempt.status = 'joined'
    left join public.games as host_game on host_game.challenge_id = challenge.id
    where challenge.slug = p_slug and challenge.status = 'finalised';
  end if;
  return base || jsonb_build_object('can_leave', coalesce(can_leave, false));
end;
$$;

revoke all on function public.get_jam_participation_context_0023(text)
from public, anon, authenticated;
revoke all on function public.get_jam_participation_context(text)
from public, anon, authenticated;
grant execute on function public.get_jam_participation_context(text) to anon, authenticated;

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
  host_game_exists boolean;
  leave_now timestamptz;
begin
  if participant is null or p_slug is null or char_length(p_slug) > 100 then
    raise exception 'This Jam cannot be left';
  end if;
  select challenge.* into challenge_record from public.challenges as challenge
  where challenge.slug = p_slug and challenge.status = 'finalised'
  for share;
  select attempt.* into attempt_record from public.jam_attempts as attempt
  where attempt.challenge_id = challenge_record.id and attempt.participant_id = participant
  for update;
  if not found then raise exception 'This Jam cannot be left'; end if;
  if attempt_record.status = 'left' then return public.get_jam_participation_context(p_slug); end if;
  if exists (select 1 from public.attempt_games as outcome where outcome.attempt_id = attempt_record.id) then
    raise exception 'A Jam with a submitted Game cannot be left';
  end if;
  select exists(select 1 from public.games as game where game.challenge_id = challenge_record.id)
  into host_game_exists;
  leave_now := clock_timestamp();
  if public.jam_lifecycle(challenge_record.timer, host_game_exists, leave_now) not in ('upcoming', 'active') then
    raise exception 'This Jam can no longer be left';
  end if;
  update public.jam_attempts set status = 'left', left_at = leave_now where id = attempt_record.id;
  return public.get_jam_participation_context(p_slug);
end;
$$;

create or replace function public.get_public_jamverse_directory(
  p_state text, p_mode_id text, p_limit integer, p_offset integer
)
returns table (
  jam_slug text, jam_title text, mode_id text, cards jsonb,
  starts_at timestamptz, ends_at timestamptz, directory_state text,
  game_slug text, game_title text, game_completed_on date, game_published_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare directory_now timestamptz := statement_timestamp();
begin
  if p_state is not null and p_state not in ('upcoming', 'active', 'expired', 'completed') then raise exception 'Invalid Jamverse state'; end if;
  if p_mode_id is not null and (char_length(p_mode_id) > 100 or not exists (select 1 from public.jam_recipes where id = p_mode_id)) then raise exception 'Invalid Jamverse Recipe'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 25 or p_offset is null or p_offset < 0 or p_offset > 5000 then raise exception 'Invalid Jamverse pagination'; end if;
  return query
  with classified as (
    select challenge.id, challenge.slug, challenge.title, challenge.mode_id, challenge.cards,
      challenge.timer, publication.listed_at, game.slug as result_slug,
      game.title as result_title, game.completed_on as result_completed_on,
      game.published_at as result_published_at,
      public.jam_lifecycle(challenge.timer, game.id is not null and publication.include_game, directory_now) as result_state
    from public.jamverse_publications as publication
    join public.challenges as challenge on challenge.id = publication.challenge_id
    left join public.games as game on game.challenge_id = challenge.id and publication.include_game
    where publication.unlisted_at is null and publication.moderation_status = 'visible'
      and challenge.status = 'finalised' and (p_mode_id is null or challenge.mode_id = p_mode_id)
  )
  select classified.slug, classified.title, classified.mode_id,
    public.sanitise_public_jam_cards(classified.cards, 'finalised', classified.timer),
    (classified.timer->>'startsAt')::timestamptz, (classified.timer->>'endsAt')::timestamptz,
    classified.result_state, classified.result_slug, classified.result_title,
    classified.result_completed_on, classified.result_published_at
  from classified
  where (p_state is null and classified.result_state in ('active', 'upcoming'))
    or classified.result_state = p_state
  order by
    case classified.result_state when 'active' then 1 when 'upcoming' then 2 when 'completed' then 3 else 4 end,
    case when classified.result_state = 'active' and classified.timer is not null then (classified.timer->>'endsAt')::timestamptz end asc nulls last,
    case when classified.result_state = 'upcoming' then (classified.timer->>'startsAt')::timestamptz end asc nulls last,
    case when classified.result_state = 'completed' then classified.result_published_at end desc nulls last,
    case when classified.result_state = 'expired' then (classified.timer->>'endsAt')::timestamptz end desc nulls last,
    classified.listed_at desc, classified.id
  limit p_limit offset p_offset;
end;
$$;

create function public.get_my_jamverse_page(p_mode_id text, p_limit integer, p_offset integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare viewer_id uuid := auth.uid(); evaluated_at timestamptz := statement_timestamp(); result jsonb;
begin
  if viewer_id is null then raise exception 'Authentication required'; end if;
  if p_mode_id is not null and (char_length(p_mode_id) > 100 or not exists(select 1 from public.jam_recipes where id = p_mode_id)) then raise exception 'Invalid Recipe'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 25 or p_offset is null or p_offset < 0 or p_offset > 5000 then raise exception 'Invalid pagination'; end if;
  with personal as (
    select challenge.id, challenge.slug, challenge.title, challenge.mode_id, challenge.cards, challenge.timer,
      challenge.status, challenge.updated_at as associated_at, 'owner'::text as association,
      challenge.id as challenge_id, host_game.id is not null as has_host_game
    from public.challenges as challenge
    left join public.games as host_game on host_game.challenge_id = challenge.id
    where challenge.owner_id = viewer_id and challenge.status in ('current', 'finalised')
    union all
    select challenge.id, challenge.slug, challenge.title, challenge.mode_id,
      public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer),
      challenge.timer, challenge.status, attempt.joined_at, 'joined'::text, null::uuid,
      host_game.id is not null
    from public.jam_attempts as attempt
    join public.challenges as challenge on challenge.id = attempt.challenge_id
    left join public.games as host_game on host_game.challenge_id = challenge.id
    where attempt.participant_id = viewer_id and attempt.status = 'joined' and challenge.status = 'finalised'
  ), filtered as (
    select personal.*, case when personal.status = 'current' then 'active'
      else public.jam_lifecycle(personal.timer, personal.has_host_game, evaluated_at) end as directory_state
    from personal where p_mode_id is null or personal.mode_id = p_mode_id
  ), paged as (
    select * from filtered order by associated_at desc, id limit p_limit offset p_offset
  ), boundary as (
    select min(candidate.at) as value from filtered
    cross join lateral (values ((filtered.timer->>'startsAt')::timestamptz), ((filtered.timer->>'endsAt')::timestamptz)) candidate(at)
    where candidate.at > evaluated_at
  )
  select jsonb_build_object(
    'entries', coalesce((select jsonb_agg(jsonb_build_object(
      'association', paged.association, 'challenge_id', paged.challenge_id,
      'jam_slug', paged.slug, 'jam_title', paged.title, 'mode_id', paged.mode_id,
      'cards', paged.cards, 'timer', paged.timer, 'status', paged.status,
      'current', paged.status = 'current', 'directory_state', paged.directory_state,
      'context', case when paged.status = 'current' then null else public.get_jam_participation_context(paged.slug) end
    ) order by paged.associated_at desc, paged.id) from paged), '[]'::jsonb),
    'evaluated_at', evaluated_at, 'next_boundary_at', boundary.value
  ) into result from boundary;
  return result;
end;
$$;

create function public.get_home_jam()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare viewer_id uuid := auth.uid(); evaluated_at timestamptz := statement_timestamp(); selected record; next_boundary timestamptz;
begin
  if viewer_id is null then raise exception 'Authentication required'; end if;
  with related as (
    select challenge.*, 'owner'::text as association, challenge.id as owner_challenge_id,
      challenge.updated_at as associated_at, host_game.id is not null as has_host_game
    from public.challenges as challenge left join public.games as host_game on host_game.challenge_id = challenge.id
    where challenge.owner_id = viewer_id and challenge.status = 'finalised'
    union all
    select challenge.*, 'joined'::text, null::uuid, attempt.joined_at, host_game.id is not null
    from public.jam_attempts as attempt join public.challenges as challenge on challenge.id = attempt.challenge_id
    left join public.games as host_game on host_game.challenge_id = challenge.id
    where attempt.participant_id = viewer_id and attempt.status = 'joined' and challenge.status = 'finalised'
  ), candidates as (
    select related.*, case when related.status = 'current' then 'active'
      else public.jam_lifecycle(related.timer, related.has_host_game, evaluated_at) end as lifecycle,
      1 as priority from related
    union all
    select challenge.*, 'public'::text, null::uuid, publication.listed_at, host_game.id is not null,
      public.jam_lifecycle(challenge.timer, host_game.id is not null and publication.include_game, evaluated_at), 2
    from public.jamverse_publications as publication
    join public.challenges as challenge on challenge.id = publication.challenge_id
    left join public.games as host_game on host_game.challenge_id = challenge.id
    where publication.unlisted_at is null and publication.moderation_status = 'visible'
      and challenge.status = 'finalised' and challenge.owner_id <> viewer_id
      and not exists(select 1 from public.jam_attempts where challenge_id = challenge.id and participant_id = viewer_id)
  ), boundary as (
    select min(candidate.at) as value from candidates
    cross join lateral (values ((candidates.timer->>'startsAt')::timestamptz), ((candidates.timer->>'endsAt')::timestamptz)) candidate(at)
    where candidate.at > evaluated_at
  ), ranked as (
    select * from candidates where (priority = 1 and lifecycle in ('active', 'expired')) or (priority = 2 and lifecycle = 'active')
    order by case when priority = 1 and lifecycle = 'active' then 1 when priority = 2 then 2 else 3 end,
      case when lifecycle = 'active' and timer is not null then (timer->>'endsAt')::timestamptz end asc nulls last,
      case when lifecycle = 'expired' then (timer->>'endsAt')::timestamptz end desc nulls last,
      associated_at desc, id limit 1
  ) select ranked.*, boundary.value as selection_boundary into selected from ranked cross join boundary;
  if not found then
    select min(upcoming.starts_at) into next_boundary from (
      select (challenge.timer->>'startsAt')::timestamptz as starts_at
      from public.challenges as challenge where challenge.owner_id = viewer_id and challenge.status = 'finalised'
      union all
      select (challenge.timer->>'startsAt')::timestamptz
      from public.jam_attempts as attempt join public.challenges as challenge on challenge.id = attempt.challenge_id
      where attempt.participant_id = viewer_id and attempt.status = 'joined' and challenge.status = 'finalised'
      union all
      select (challenge.timer->>'startsAt')::timestamptz
      from public.jamverse_publications as publication join public.challenges as challenge on challenge.id = publication.challenge_id
      where publication.unlisted_at is null and publication.moderation_status = 'visible' and challenge.status = 'finalised'
        and challenge.owner_id <> viewer_id and not exists(select 1 from public.jam_attempts where challenge_id = challenge.id and participant_id = viewer_id)
    ) upcoming where upcoming.starts_at > evaluated_at;
    return jsonb_build_object('jam', null, 'evaluated_at', evaluated_at, 'next_boundary_at', next_boundary);
  end if;
  return jsonb_build_object('jam', jsonb_build_object(
    'association', selected.association, 'challenge_id', selected.owner_challenge_id,
    'slug', selected.slug, 'title', selected.title, 'mode_id', selected.mode_id,
    'cards', case when selected.association = 'owner' then selected.cards else public.sanitise_public_jam_cards(selected.cards, selected.status, selected.timer) end,
    'discarded_cards', case when selected.association = 'owner' then selected.discarded_cards else '[]'::jsonb end,
    'timer', selected.timer, 'status', selected.status, 'rerolls_remaining', selected.rerolls_remaining,
    'version', selected.version, 'submissions_close_at_deadline', selected.submissions_close_at_deadline,
    'submission_policy_configured', selected.submission_policy_configured, 'directory_state', selected.lifecycle,
    'participation_context', case when selected.status = 'current' then null else public.get_jam_participation_context(selected.slug) end
  ), 'evaluated_at', evaluated_at,
  'next_boundary_at', selected.selection_boundary);
end;
$$;

create function public.get_my_games_page(p_limit integer, p_offset integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare viewer_id uuid := auth.uid(); evaluated_at timestamptz := statement_timestamp(); result jsonb;
begin
  if viewer_id is null then raise exception 'Authentication required'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 25 or p_offset is null or p_offset < 0 or p_offset > 5000 then raise exception 'Invalid pagination'; end if;
  with collection as (
    select game.id, 'host'::text as game_kind, game.slug as game_slug, game.title as game_title,
      game.completed_on, game.thumbnail_url, game.published_at as sort_at,
      challenge.slug as jam_slug, challenge.title as jam_title, challenge.mode_id, challenge.cards, challenge.timer,
      false as publication_intent, 'visible'::text as moderation_status, 0 as content_version,
      public.jam_submission_state(challenge.timer, challenge.submissions_close_at_deadline, challenge.submission_policy_configured, evaluated_at) as submission_state
    from public.games as game join public.challenges as challenge on challenge.id = game.challenge_id
    where game.owner_id = viewer_id
    union all
    select outcome.id, 'participant', outcome.slug, outcome.title, outcome.completed_on, outcome.thumbnail_url,
      outcome.submitted_at, challenge.slug, challenge.title, challenge.mode_id,
      public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer), challenge.timer,
      outcome.published_at is not null and outcome.unpublished_at is null,
      outcome.moderation_status, outcome.content_version,
      public.jam_submission_state(challenge.timer, challenge.submissions_close_at_deadline, challenge.submission_policy_configured, evaluated_at)
    from public.attempt_games as outcome
    join public.jam_attempts as attempt on attempt.id = outcome.attempt_id
    join public.challenges as challenge on challenge.id = attempt.challenge_id
    where outcome.owner_id = viewer_id
  ), paged as (
    select * from collection order by sort_at desc, id limit p_limit offset p_offset
  ), boundary as (
    select min(candidate.at) as value from collection
    cross join lateral (values ((collection.timer->>'startsAt')::timestamptz), ((collection.timer->>'endsAt')::timestamptz)) candidate(at)
    where candidate.at > evaluated_at
  )
  select jsonb_build_object('games', coalesce((select jsonb_agg(to_jsonb(paged) - 'id' order by paged.sort_at desc, paged.id) from paged), '[]'::jsonb), 'evaluated_at', evaluated_at, 'next_boundary_at', boundary.value)
  into result from boundary;
  return result;
end;
$$;

revoke all on function public.leave_jam(text) from public, anon, authenticated;
revoke all on function public.get_public_jamverse_directory(text,text,integer,integer) from public, anon, authenticated;
revoke all on function public.get_my_jamverse_page(text,integer,integer) from public, anon, authenticated;
revoke all on function public.get_home_jam() from public, anon, authenticated;
revoke all on function public.get_my_games_page(integer,integer) from public, anon, authenticated;
grant execute on function public.leave_jam(text) to authenticated;
grant execute on function public.get_public_jamverse_directory(text,text,integer,integer) to anon, authenticated;
grant execute on function public.get_my_jamverse_page(text,integer,integer) to authenticated;
grant execute on function public.get_home_jam() to authenticated;
grant execute on function public.get_my_games_page(integer,integer) to authenticated;

revoke all on function public.get_featured_public_jam(uuid) from public, anon, authenticated;
