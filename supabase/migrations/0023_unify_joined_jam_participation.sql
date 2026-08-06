create function public.submit_attempt_game(
  p_jam_slug text,
  p_title text,
  p_game_url text,
  p_source_url text,
  p_completed_on date,
  p_description text,
  p_thumbnail_url text,
  p_local_today date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  participant uuid := auth.uid();
  challenge_record public.challenges%rowtype;
  attempt_record public.jam_attempts%rowtype;
  existing_game public.attempt_games%rowtype;
  accepted_at timestamptz;
  accepted_on date;
  effective_today date;
  minimum_date date;
  submission_state text;
  created_slug text;
  clean_title text := btrim(p_title);
  clean_description text := btrim(p_description);
  clean_source_url text := nullif(p_source_url, '');
begin
  if participant is null then
    return jsonb_build_object('ok', false, 'error_code', 'AUTH_REQUIRED');
  end if;
  if p_jam_slug is null or char_length(p_jam_slug) > 100 then
    return jsonb_build_object('ok', false, 'error_code', 'ATTEMPT_NOT_ELIGIBLE');
  end if;

  select challenge.* into challenge_record
  from public.challenges as challenge
  where challenge.slug = p_jam_slug and challenge.status = 'finalised';

  select attempt.* into attempt_record
  from public.jam_attempts as attempt
  where attempt.challenge_id = challenge_record.id
    and attempt.participant_id = participant
  for update;

  if not found or attempt_record.status <> 'joined' then
    return jsonb_build_object('ok', false, 'error_code', 'ATTEMPT_NOT_ELIGIBLE');
  end if;

  select outcome.* into existing_game
  from public.attempt_games as outcome
  where outcome.attempt_id = attempt_record.id;

  if found then
    if existing_game.published_at is null or existing_game.unpublished_at is not null then
      return jsonb_build_object('ok', false, 'error_code', 'EXISTING_PRIVATE_GAME');
    end if;
    return jsonb_build_object(
      'ok', true,
      'game_slug', existing_game.slug,
      'slug', existing_game.slug,
      'jam_slug', challenge_record.slug,
      'created', false,
      'published', existing_game.published_at is not null
        and existing_game.unpublished_at is null
        and existing_game.moderation_status = 'visible',
      'publication_intent', existing_game.published_at is not null
        and existing_game.unpublished_at is null,
      'content_version', existing_game.content_version
    );
  end if;

  accepted_at := clock_timestamp();
  submission_state := public.jam_submission_state(
    challenge_record.timer,
    challenge_record.submissions_close_at_deadline,
    challenge_record.submission_policy_configured,
    accepted_at
  );
  if submission_state = 'not_started' then
    return jsonb_build_object('ok', false, 'error_code', 'JAM_NOT_STARTED');
  elsif submission_state = 'closed' then
    return jsonb_build_object('ok', false, 'error_code', 'SUBMISSIONS_CLOSED');
  end if;

  minimum_date := (
    greatest(
      attempt_record.joined_at,
      coalesce((challenge_record.timer->>'startsAt')::timestamptz, attempt_record.joined_at)
    ) at time zone 'UTC'
  )::date;
  accepted_on := (accepted_at at time zone 'UTC')::date;
  if p_local_today is not null and p_local_today not between accepted_on - 1 and accepted_on + 1 then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_COMPLETION_DATE');
  end if;
  effective_today := coalesce(p_local_today, accepted_on);
  if p_completed_on is null or p_completed_on < minimum_date - 1 then
    return jsonb_build_object('ok', false, 'error_code', 'COMPLETION_DATE_BEFORE_ATTEMPT');
  end if;
  if p_completed_on > effective_today then
    return jsonb_build_object('ok', false, 'error_code', 'COMPLETION_DATE_IN_FUTURE');
  end if;
  if clean_title is null or char_length(clean_title) not between 1 and 120
    or clean_title ~ '[[:cntrl:]]'
    or position(U&'\2028' in clean_title) > 0
    or position(U&'\2029' in clean_title) > 0 then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_TITLE');
  end if;
  if public.is_valid_public_https_url(p_game_url) is not true then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_GAME_URL');
  end if;
  if clean_source_url is not null and public.is_valid_public_https_url(clean_source_url) is not true then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_SOURCE_URL');
  end if;
  if public.is_valid_game_description(clean_description) is not true then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_DESCRIPTION');
  end if;
  if nullif(p_thumbnail_url, '') is not null then
    return jsonb_build_object('ok', false, 'error_code', 'THUMBNAIL_NOT_SUPPORTED');
  end if;

  created_slug := 'outcome-' || replace(gen_random_uuid()::text, '-', '');
  begin
    insert into public.attempt_games (
      attempt_id, owner_id, slug, title, game_url, source_url,
      completed_on, description, thumbnail_url, submitted_at, published_at
    ) values (
      attempt_record.id, participant, created_slug, clean_title, p_game_url,
      clean_source_url, p_completed_on, clean_description, null,
      accepted_at, accepted_at
    );
  exception when sqlstate 'P0022' then
    return jsonb_build_object('ok', false, 'error_code', 'SUBMISSIONS_CLOSED');
  end;

  return jsonb_build_object(
    'ok', true,
    'game_slug', created_slug,
    'slug', created_slug,
    'jam_slug', challenge_record.slug,
    'created', true,
    'published', true,
    'publication_intent', true,
    'content_version', 0
  );
end;
$$;

revoke all on function public.submit_attempt_game(text,text,text,text,date,text,text,date)
from public, anon, authenticated;
grant execute on function public.submit_attempt_game(text,text,text,text,date,text,text,date)
to authenticated;

revoke all on function public.create_attempt_game(text,text,text,text,date,text,text,date)
from public, anon, authenticated;

create or replace function public.set_attempt_game_publication(p_jam_slug text, p_published boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  participant uuid := auth.uid();
  challenge_record public.challenges%rowtype;
  attempt_record public.jam_attempts%rowtype;
  outcome public.attempt_games%rowtype;
begin
  if participant is null then
    return jsonb_build_object('ok', false, 'error_code', 'AUTH_REQUIRED');
  end if;
  if p_published is null or p_jam_slug is null or char_length(p_jam_slug) > 100 then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_REQUEST');
  end if;

  select challenge.* into challenge_record
  from public.challenges as challenge
  where challenge.slug = p_jam_slug and challenge.status = 'finalised';

  select attempt.* into attempt_record
  from public.jam_attempts as attempt
  where attempt.challenge_id = challenge_record.id
    and attempt.participant_id = participant
  for update;

  select game.* into outcome
  from public.attempt_games as game
  where game.attempt_id = attempt_record.id and game.owner_id = participant
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error_code', 'GAME_NOT_FOUND');
  end if;
  if p_published and outcome.moderation_status <> 'visible' then
    return jsonb_build_object('ok', false, 'error_code', 'PUBLICATION_BLOCKED');
  end if;

  update public.attempt_games as game
  set published_at = case
        when p_published then coalesce(game.published_at, statement_timestamp())
        else game.published_at
      end,
      unpublished_at = case
        when p_published then null
        when game.published_at is not null then statement_timestamp()
        else null
      end
  where game.id = outcome.id;

  return jsonb_build_object(
    'ok', true,
    'slug', outcome.slug,
    'game_slug', outcome.slug,
    'jam_slug', challenge_record.slug,
    'published', p_published,
    'publication_intent', p_published
  );
end;
$$;

revoke all on function public.set_attempt_game_publication(text,boolean)
from public, anon, authenticated;
grant execute on function public.set_attempt_game_publication(text,boolean)
to authenticated;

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
  outcome_exists boolean := false;
  submission_state text := 'closed';
  minimum_completed_on date;
begin
  if p_slug is null or char_length(p_slug) > 100 then
    return jsonb_build_object(
      'state', 'unavailable', 'can_leave', false, 'can_submit', false,
      'can_edit', false, 'has_outcome', false, 'submission_state', 'closed',
      'minimum_completed_on', null,
      'evaluated_at', evaluated_at, 'next_boundary_at', null
    );
  end if;

  select challenge.* into challenge_record
  from public.challenges as challenge
  where challenge.slug = p_slug and challenge.status = 'finalised';
  if not found then
    return jsonb_build_object(
      'state', 'unavailable', 'can_leave', false, 'can_submit', false,
      'can_edit', false, 'has_outcome', false, 'submission_state', 'closed',
      'minimum_completed_on', null,
      'evaluated_at', evaluated_at, 'next_boundary_at', null
    );
  end if;

  submission_state := public.jam_submission_state(
    challenge_record.timer,
    challenge_record.submissions_close_at_deadline,
    challenge_record.submission_policy_configured,
    evaluated_at
  );
  next_boundary := case
    when challenge_record.timer is null then null
    when (challenge_record.timer->>'startsAt')::timestamptz > evaluated_at
      then (challenge_record.timer->>'startsAt')::timestamptz
    when (challenge_record.timer->>'endsAt')::timestamptz > evaluated_at
      then (challenge_record.timer->>'endsAt')::timestamptz
    else null
  end;

  if viewer_id is not null and viewer_id = challenge_record.owner_id then
    select exists(
      select 1 from public.games as game where game.challenge_id = challenge_record.id
    ) into outcome_exists;
    minimum_completed_on := (
      coalesce((challenge_record.timer->>'startsAt')::timestamptz, challenge_record.updated_at)
      at time zone 'UTC'
    )::date;
    return jsonb_build_object(
      'state', 'host', 'can_leave', false,
      'can_submit', not outcome_exists and submission_state = 'open',
      'can_edit', outcome_exists and submission_state = 'open',
      'has_outcome', outcome_exists, 'submission_state', submission_state,
      'minimum_completed_on', minimum_completed_on,
      'evaluated_at', evaluated_at, 'next_boundary_at', next_boundary
    );
  end if;

  if viewer_id is not null then
    select attempt.* into attempt_record
    from public.jam_attempts as attempt
    where attempt.challenge_id = challenge_record.id
      and attempt.participant_id = viewer_id;

    if found then
      select exists(
        select 1 from public.attempt_games as outcome where outcome.attempt_id = attempt_record.id
      ) into outcome_exists;
      minimum_completed_on := (
        greatest(
          attempt_record.joined_at,
          coalesce((challenge_record.timer->>'startsAt')::timestamptz, attempt_record.joined_at)
        ) at time zone 'UTC'
      )::date;
      return jsonb_build_object(
        'state', attempt_record.status,
        'can_leave', attempt_record.status = 'joined' and not outcome_exists,
        'can_submit', attempt_record.status = 'joined'
          and not outcome_exists and submission_state = 'open',
        'can_edit', attempt_record.status = 'joined'
          and outcome_exists and submission_state = 'open',
        'has_outcome', outcome_exists,
        'submission_state', submission_state,
        'minimum_completed_on', minimum_completed_on,
        'evaluated_at', evaluated_at,
        'next_boundary_at', next_boundary
      );
    end if;
  end if;

  eligible := exists (
    select 1 from public.jamverse_publications as publication
    where publication.challenge_id = challenge_record.id
      and publication.unlisted_at is null
      and publication.moderation_status = 'visible'
  ) and (
    (
      challenge_record.timer is null
      and not exists (
        select 1 from public.games as game where game.challenge_id = challenge_record.id
      )
    )
    or (
      challenge_record.timer is not null
      and (challenge_record.timer->>'endsAt')::timestamptz > evaluated_at
    )
  );

  return jsonb_build_object(
    'state', case
      when eligible and viewer_id is null then 'sign_in'
      when eligible then 'available'
      else 'unavailable'
    end,
    'can_leave', false, 'can_submit', false, 'can_edit', false,
    'has_outcome', false, 'submission_state', submission_state,
    'minimum_completed_on', null,
    'evaluated_at', evaluated_at, 'next_boundary_at', next_boundary
  );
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
    raise exception 'This Jam cannot be left';
  end if;

  select challenge.* into challenge_record
  from public.challenges as challenge
  where challenge.slug = p_slug and challenge.status = 'finalised';

  select attempt.* into attempt_record
  from public.jam_attempts as attempt
  where attempt.challenge_id = challenge_record.id
    and attempt.participant_id = participant
  for update;

  if not found then raise exception 'This Jam cannot be left'; end if;
  if attempt_record.status = 'left' then
    return public.get_jam_participation_context(p_slug);
  end if;
  if exists (
    select 1 from public.attempt_games as outcome
    where outcome.attempt_id = attempt_record.id
    for share
  ) then
    raise exception 'A Jam with a submitted Game cannot be left';
  end if;

  leave_now := clock_timestamp();
  update public.jam_attempts as attempt
  set status = 'left', left_at = leave_now
  where attempt.id = attempt_record.id;

  return public.get_jam_participation_context(p_slug);
end;
$$;

create function public.get_my_jamverse_contexts(p_slugs text[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  viewer_id uuid := auth.uid();
  result jsonb;
begin
  if viewer_id is null then raise exception 'Authentication required'; end if;
  if p_slugs is null or cardinality(p_slugs) > 25 or exists (
    select 1 from unnest(p_slugs) as requested(slug)
    where requested.slug is null or requested.slug !~ '^jam-[a-z0-9-]{1,96}$'
  ) then
    raise exception 'Invalid Jamverse context request';
  end if;

  select jsonb_build_object(
    'entries', coalesce(jsonb_agg(jsonb_build_object(
      'jam_slug', challenge.slug,
      'challenge_id', case when challenge.owner_id = viewer_id then challenge.id else null end,
      'context', public.get_jam_participation_context(challenge.slug)
    ) order by requested.ordinality), '[]'::jsonb)
  ) into result
  from unnest(p_slugs) with ordinality as requested(slug, ordinality)
  join public.challenges as challenge on challenge.slug = requested.slug
    and challenge.status = 'finalised'
  join public.jamverse_publications as publication
    on publication.challenge_id = challenge.id
    and publication.unlisted_at is null
    and publication.moderation_status = 'visible';

  return result;
end;
$$;

revoke all on function public.get_jam_participation_context(text)
from public, anon, authenticated;
revoke all on function public.leave_jam(text)
from public, anon, authenticated;
revoke all on function public.get_my_jamverse_contexts(text[])
from public, anon, authenticated;
grant execute on function public.get_jam_participation_context(text) to anon, authenticated;
grant execute on function public.leave_jam(text) to authenticated;
grant execute on function public.get_my_jamverse_contexts(text[]) to authenticated;
