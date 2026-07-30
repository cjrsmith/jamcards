drop function public.publish_game_submission(uuid,text,text,text,date,text,text);

create or replace function public.submit_host_game(
  p_challenge_id uuid,
  p_title text,
  p_game_url text,
  p_source_url text,
  p_completed_on date,
  p_description text,
  p_thumbnail_url text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  jam public.challenges%rowtype;
  existing_slug text;
  created_slug text;
  submitted_at timestamptz := clock_timestamp();
  submitted_on date;
  clean_title text := btrim(p_title);
  clean_description text := btrim(p_description);
  clean_source_url text := nullif(p_source_url, '');
  clean_thumbnail_url text := nullif(p_thumbnail_url, '');
begin
  if current_user_id is null then
    return jsonb_build_object('ok', false, 'error_code', 'AUTH_REQUIRED');
  end if;

  select challenge.* into jam
  from public.challenges as challenge
  where challenge.id = p_challenge_id
    and challenge.owner_id = current_user_id
    and challenge.status = 'finalised'
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error_code', 'JAM_NOT_ELIGIBLE');
  end if;

  select game.slug into existing_slug
  from public.games as game
  where game.challenge_id = jam.id;

  if existing_slug is not null then
    return jsonb_build_object(
      'ok', true,
      'game_slug', existing_slug,
      'jam_slug', jam.slug,
      'created', false
    );
  end if;

  if jam.timer is not null and (jam.timer->>'endsAt')::timestamptz > submitted_at then
    return jsonb_build_object('ok', false, 'error_code', 'TIMED_JAM_NOT_EXPIRED');
  end if;

  submitted_on := (submitted_at at time zone 'UTC')::date;
  if p_completed_on is null then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_COMPLETION_DATE');
  end if;
  if p_completed_on > submitted_on then
    return jsonb_build_object('ok', false, 'error_code', 'COMPLETION_DATE_IN_FUTURE');
  end if;
  if p_completed_on < (
    coalesce((jam.timer->>'startsAt')::timestamptz, jam.updated_at) at time zone 'UTC'
  )::date then
    return jsonb_build_object('ok', false, 'error_code', 'COMPLETION_DATE_BEFORE_JAM');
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
  if clean_thumbnail_url is not null and public.is_valid_thumbnail_url(clean_thumbnail_url) is not true then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_THUMBNAIL_URL');
  end if;

  created_slug := 'game-' || encode(gen_random_bytes(12), 'hex');
  insert into public.games (
    challenge_id, owner_id, slug, title, game_url, source_url,
    completed_on, description, thumbnail_url
  ) values (
    jam.id, current_user_id, created_slug, clean_title, p_game_url, clean_source_url,
    p_completed_on, clean_description, clean_thumbnail_url
  );

  return jsonb_build_object(
    'ok', true,
    'game_slug', created_slug,
    'jam_slug', jam.slug,
    'created', true
  );
end;
$$;

revoke all on function public.submit_host_game(uuid,text,text,text,date,text,text)
from public, anon, authenticated;
grant execute on function public.submit_host_game(uuid,text,text,text,date,text,text)
to authenticated;

create or replace function public.get_public_jam_submissions(
  p_slug text,
  p_limit integer,
  p_offset integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  jam public.challenges%rowtype;
  result jsonb;
begin
  if p_slug is null or char_length(p_slug) > 100 then
    return null;
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 25
    or p_offset is null or p_offset < 0 then
    raise exception 'Invalid Jam submission pagination';
  end if;

  select challenge.* into jam
  from public.challenges as challenge
  where challenge.slug = p_slug
    and challenge.status in ('current', 'finalised');
  if not found then return null; end if;

  with candidates as (
    select
      0 as sort_rank,
      game.id as sort_id,
      'host'::text as game_kind,
      game.slug as game_slug,
      game.title as game_title,
      game.completed_on,
      game.published_at,
      case when profile.owner_id is null then null else jsonb_build_object(
        'handle', profile.handle,
        'display_name', profile.display_name
      ) end as creator
    from public.games as game
    left join public.jamverse_publications as publication
      on publication.challenge_id = game.challenge_id
      and publication.unlisted_at is null
      and publication.moderation_status = 'visible'
      and publication.include_game
    left join public.creator_profiles as profile
      on profile.owner_id = game.owner_id
      and publication.challenge_id is not null
      and profile.published_at is not null
      and profile.unpublished_at is null
      and profile.moderation_status = 'visible'
    where jam.status = 'finalised' and game.challenge_id = jam.id

    union all

    select
      1 as sort_rank,
      outcome.id as sort_id,
      'participant'::text as game_kind,
      outcome.slug as game_slug,
      outcome.title as game_title,
      outcome.completed_on,
      outcome.published_at,
      case when profile.owner_id is null then null else jsonb_build_object(
        'handle', profile.handle,
        'display_name', profile.display_name
      ) end as creator
    from public.jam_attempts as attempt
    join public.attempt_games as outcome on outcome.attempt_id = attempt.id
    left join public.creator_profiles as profile
      on profile.owner_id = outcome.owner_id
      and profile.published_at is not null
      and profile.unpublished_at is null
      and profile.moderation_status = 'visible'
    where jam.status = 'finalised'
      and attempt.challenge_id = jam.id
      and attempt.status = 'joined'
      and outcome.published_at is not null
      and outcome.unpublished_at is null
      and outcome.moderation_status = 'visible'
  ), page_plus_one as (
    select * from candidates
    order by sort_rank, published_at desc, sort_id
    limit p_limit + 1 offset p_offset
  ), visible as (
    select * from page_plus_one
    order by sort_rank, published_at desc, sort_id
    limit p_limit
  )
  select jsonb_build_object(
    'submissions', coalesce((
      select jsonb_agg(
        to_jsonb(visible) - 'sort_rank' - 'sort_id'
        order by sort_rank, published_at desc, sort_id
      ) from visible
    ), '[]'::jsonb),
    'has_more', case when p_offset::bigint + p_limit::bigint > 2147483647 then false else (select count(*) > p_limit from page_plus_one) end
  ) into result;

  return result;
end;
$$;

revoke all on function public.get_public_jam_submissions(text,integer,integer)
from public, anon, authenticated;
grant execute on function public.get_public_jam_submissions(text,integer,integer)
to anon, authenticated;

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
  can_submit boolean := false;
begin
  if p_slug is null or char_length(p_slug) > 100 then
    return jsonb_build_object('state', 'unavailable', 'can_leave', false, 'can_submit', false, 'has_outcome', false, 'evaluated_at', evaluated_at, 'next_boundary_at', null);
  end if;

  select challenge.* into challenge_record
  from public.challenges as challenge
  where challenge.slug = p_slug and challenge.status = 'finalised';
  if not found then
    return jsonb_build_object('state', 'unavailable', 'can_leave', false, 'can_submit', false, 'has_outcome', false, 'evaluated_at', evaluated_at, 'next_boundary_at', null);
  end if;

  next_boundary := case
    when challenge_record.timer is null then null
    when (challenge_record.timer->>'startsAt')::timestamptz > evaluated_at then (challenge_record.timer->>'startsAt')::timestamptz
    when (challenge_record.timer->>'endsAt')::timestamptz > evaluated_at then (challenge_record.timer->>'endsAt')::timestamptz
    else null
  end;

  if viewer_id is not null and viewer_id = challenge_record.owner_id then
    return jsonb_build_object('state', 'host', 'can_leave', false, 'can_submit', false, 'has_outcome', false, 'evaluated_at', evaluated_at, 'next_boundary_at', next_boundary);
  end if;

  if viewer_id is not null then
    select attempt.* into attempt_record
    from public.jam_attempts as attempt
    where attempt.challenge_id = challenge_record.id and attempt.participant_id = viewer_id;

    if found then
      select exists(
        select 1 from public.attempt_games as outcome where outcome.attempt_id = attempt_record.id
      ) into outcome_exists;
      can_submit := attempt_record.status = 'joined'
        and not outcome_exists
        and (challenge_record.timer is null or (challenge_record.timer->>'endsAt')::timestamptz <= evaluated_at);
      return jsonb_build_object(
        'state', attempt_record.status,
        'can_leave', attempt_record.status = 'joined'
          and challenge_record.timer is not null
          and (challenge_record.timer->>'startsAt')::timestamptz > evaluated_at,
        'can_submit', can_submit,
        'has_outcome', outcome_exists,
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
    'can_submit', false,
    'has_outcome', false,
    'evaluated_at', evaluated_at,
    'next_boundary_at', next_boundary
  );
end;
$$;
