drop function public.submit_host_game(uuid,text,text,text,date,text,text);
drop function public.create_attempt_game(text,text,text,text,date,text,text);

create function public.submit_host_game(
  p_challenge_id uuid,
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
  current_user_id uuid := auth.uid();
  jam public.challenges%rowtype;
  existing_slug text;
  created_slug text;
  submitted_at timestamptz := clock_timestamp();
  submitted_on date;
  effective_today date;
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
  if p_local_today is not null and p_local_today not between submitted_on - 1 and submitted_on + 1 then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_COMPLETION_DATE');
  end if;
  effective_today := coalesce(p_local_today, submitted_on);
  if p_completed_on is null then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_COMPLETION_DATE');
  end if;
  if p_completed_on > effective_today then
    return jsonb_build_object('ok', false, 'error_code', 'COMPLETION_DATE_IN_FUTURE');
  end if;
  if p_completed_on < (
    (coalesce((jam.timer->>'startsAt')::timestamptz, jam.updated_at) at time zone 'UTC')::date - 1
  ) then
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

  created_slug := 'game-' || substring(replace(gen_random_uuid()::text, '-', '') from 1 for 24);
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

create function public.create_attempt_game(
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
  submission_now timestamptz;
  submission_date date;
  effective_today date;
  minimum_date date;
  created_slug text;
begin
  if participant is null or p_jam_slug is null or char_length(p_jam_slug) > 100 then
    raise exception 'This attempt cannot accept a Game';
  end if;

  select challenge.* into challenge_record
  from public.challenges as challenge
  where challenge.slug = p_jam_slug and challenge.status = 'finalised'
  for update;

  select attempt.* into attempt_record
  from public.jam_attempts as attempt
  where attempt.challenge_id = challenge_record.id
    and attempt.participant_id = participant
  for update;

  if not found or attempt_record.status <> 'joined' then
    raise exception 'This attempt cannot accept a Game';
  end if;

  select outcome.* into existing_game
  from public.attempt_games as outcome
  where outcome.attempt_id = attempt_record.id;

  if found then
    return jsonb_build_object('slug', existing_game.slug, 'published', existing_game.published_at is not null and existing_game.unpublished_at is null);
  end if;

  submission_now := clock_timestamp();
  if challenge_record.timer is not null
    and (challenge_record.timer->>'endsAt')::timestamptz > submission_now then
    raise exception 'This attempt cannot accept a Game';
  end if;

  minimum_date := (
    greatest(
      attempt_record.joined_at,
      coalesce((challenge_record.timer->>'startsAt')::timestamptz, attempt_record.joined_at)
    ) at time zone 'UTC'
  )::date;

  submission_date := (submission_now at time zone 'UTC')::date;
  if p_local_today is not null and p_local_today not between submission_date - 1 and submission_date + 1 then
    raise exception 'Invalid completion date';
  end if;
  effective_today := coalesce(p_local_today, submission_date);
  if p_completed_on is null
    or p_completed_on < minimum_date - 1
    or p_completed_on > effective_today then
    raise exception 'Invalid completion date';
  end if;

  created_slug := 'outcome-' || replace(gen_random_uuid()::text, '-', '');
  insert into public.attempt_games (
    attempt_id, owner_id, slug, title, game_url, source_url,
    completed_on, description, thumbnail_url, submitted_at
  ) values (
    attempt_record.id, participant, created_slug, btrim(p_title), p_game_url,
    nullif(p_source_url, ''), p_completed_on, btrim(p_description),
    nullif(p_thumbnail_url, ''), submission_now
  );

  return jsonb_build_object('slug', created_slug, 'published', false);
end;
$$;

revoke all on function public.submit_host_game(uuid,text,text,text,date,text,text,date)
from public, anon, authenticated;
revoke all on function public.create_attempt_game(text,text,text,text,date,text,text,date)
from public, anon, authenticated;
grant execute on function public.submit_host_game(uuid,text,text,text,date,text,text,date)
to authenticated;
grant execute on function public.create_attempt_game(text,text,text,text,date,text,text,date)
to authenticated;
