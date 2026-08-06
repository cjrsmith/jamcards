alter table public.challenges
add column submissions_close_at_deadline boolean not null default false,
add column submission_policy_configured boolean not null default false;

alter table public.challenges
add constraint challenges_submission_deadline_timer_check check (
  not submissions_close_at_deadline or timer is not null
);

alter table public.games
add column content_version integer not null default 0,
add constraint games_content_version_check check (content_version >= 0),
add constraint games_slug_check check (slug ~ '^game-[0-9a-f]{24}$') not valid;

alter table public.games validate constraint games_slug_check;

alter table public.attempt_games
add column content_version integer not null default 0,
add constraint attempt_games_content_version_check check (content_version >= 0);

create function public.jam_submission_state(
  p_timer jsonb,
  p_closes_at_deadline boolean,
  p_policy_configured boolean,
  p_evaluated_at timestamptz
)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_timer is null then 'open'
    when p_evaluated_at < (p_timer->>'startsAt')::timestamptz then 'not_started'
    when not p_policy_configured
      and p_evaluated_at < (p_timer->>'endsAt')::timestamptz then 'not_started'
    when p_closes_at_deadline
      and p_evaluated_at >= (p_timer->>'endsAt')::timestamptz then 'closed'
    else 'open'
  end;
$$;

revoke all on function public.jam_submission_state(jsonb,boolean,boolean,timestamptz)
from public, anon, authenticated;

create function public.enforce_host_game_invariants()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  jam public.challenges%rowtype;
  content_changed boolean;
begin
  select challenge.* into jam
  from public.challenges as challenge
  where challenge.id = new.challenge_id
    and challenge.owner_id = new.owner_id;

  if not found or jam.status <> 'finalised' then
    raise exception 'Host Game must belong to a finalised Jam';
  end if;

  if tg_op = 'INSERT' then
    if public.jam_submission_state(
      jam.timer,
      jam.submissions_close_at_deadline,
      jam.submission_policy_configured,
      clock_timestamp()
    ) <> 'open' then
      raise exception using errcode = 'P0022', message = 'Host Game submission is not open';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
    or new.challenge_id is distinct from old.challenge_id
    or new.owner_id is distinct from old.owner_id
    or new.slug is distinct from old.slug
    or new.published_at is distinct from old.published_at then
    raise exception 'Host Game identity cannot be changed';
  end if;

  content_changed := row(
    new.title, new.game_url, new.source_url, new.completed_on,
    new.description, new.thumbnail_url
  ) is distinct from row(
    old.title, old.game_url, old.source_url, old.completed_on,
    old.description, old.thumbnail_url
  );

  if content_changed then
    if public.jam_submission_state(
      jam.timer,
      jam.submissions_close_at_deadline,
      jam.submission_policy_configured,
      clock_timestamp()
    ) <> 'open' then
      raise exception using errcode = 'P0022', message = 'Host Game editing is closed';
    end if;
    if new.content_version <> old.content_version + 1 then
      raise exception 'Host Game content version must increase once';
    end if;
  elsif new.content_version <> old.content_version then
    raise exception 'Host Game content version changed without a content edit';
  end if;

  return new;
end;
$$;

create function public.enforce_attempt_game_invariants()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  jam public.challenges%rowtype;
  attempt_record public.jam_attempts%rowtype;
  content_changed boolean;
begin
  select attempt.* into attempt_record
  from public.jam_attempts as attempt
  where attempt.id = new.attempt_id
    and attempt.participant_id = new.owner_id;

  select challenge.* into jam
  from public.challenges as challenge
  where challenge.id = attempt_record.challenge_id;

  if not found or attempt_record.status <> 'joined' or jam.status <> 'finalised' then
    raise exception 'Attempt Game must belong to a joined attempt';
  end if;

  if tg_op = 'INSERT' then
    if public.jam_submission_state(
      jam.timer,
      jam.submissions_close_at_deadline,
      jam.submission_policy_configured,
      clock_timestamp()
    ) <> 'open' then
      raise exception using errcode = 'P0022', message = 'Attempt Game submission is not open';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
    or new.attempt_id is distinct from old.attempt_id
    or new.owner_id is distinct from old.owner_id
    or new.slug is distinct from old.slug
    or new.submitted_at is distinct from old.submitted_at then
    raise exception 'Attempt Game identity cannot be changed';
  end if;

  content_changed := row(
    new.title, new.game_url, new.source_url, new.completed_on,
    new.description, new.thumbnail_url
  ) is distinct from row(
    old.title, old.game_url, old.source_url, old.completed_on,
    old.description, old.thumbnail_url
  );

  if content_changed then
    if public.jam_submission_state(
      jam.timer,
      jam.submissions_close_at_deadline,
      jam.submission_policy_configured,
      clock_timestamp()
    ) <> 'open' then
      raise exception using errcode = 'P0022', message = 'Attempt Game editing is closed';
    end if;
    if new.content_version <> old.content_version + 1 then
      raise exception 'Attempt Game content version must increase once';
    end if;
  elsif new.content_version <> old.content_version then
    raise exception 'Attempt Game content version changed without a content edit';
  end if;

  return new;
end;
$$;

create trigger games_enforce_invariants
before insert or update on public.games
for each row execute function public.enforce_host_game_invariants();

create trigger attempt_games_enforce_invariants
before insert or update on public.attempt_games
for each row execute function public.enforce_attempt_game_invariants();

revoke all on function public.enforce_host_game_invariants()
from public, anon, authenticated;
revoke all on function public.enforce_attempt_game_invariants()
from public, anon, authenticated;

drop function public.finalise_current_jam(uuid,integer,jsonb,boolean);

create function public.finalise_current_jam(
  p_challenge_id uuid,
  p_expected_version integer,
  p_timer jsonb,
  p_publish_to_jamverse boolean,
  p_submissions_close_at_deadline boolean
)
returns table (
  id uuid,
  slug text,
  title text,
  mode_id text,
  cards jsonb,
  discarded_cards jsonb,
  timer jsonb,
  status text,
  rerolls_remaining integer,
  version integer,
  submissions_close_at_deadline boolean,
  submission_policy_configured boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  jam public.challenges%rowtype;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_expected_version is null or p_expected_version < 0
    or p_publish_to_jamverse is null
    or p_submissions_close_at_deadline is null
    or (p_submissions_close_at_deadline and p_timer is null) then
    raise exception 'Invalid finalisation request';
  end if;

  select challenge.* into jam
  from public.challenges as challenge
  where challenge.id = p_challenge_id
    and challenge.owner_id = current_user_id
    and challenge.status = 'current'
    and challenge.version = p_expected_version
  for update;

  if not found then
    raise exception 'Jam cannot be finalised';
  end if;

  update public.challenges as challenge
  set status = 'finalised',
      timer = p_timer,
      submissions_close_at_deadline = p_submissions_close_at_deadline,
      submission_policy_configured = true,
      version = challenge.version + 1
  where challenge.id = jam.id
  returning challenge.* into jam;

  if p_publish_to_jamverse then
    insert into public.jamverse_publications (challenge_id, owner_id, include_game)
    values (jam.id, current_user_id, true);
  end if;

  return query select
    jam.id, jam.slug, jam.title, jam.mode_id, jam.cards,
    jam.discarded_cards, jam.timer, jam.status,
    jam.rerolls_remaining, jam.version,
    jam.submissions_close_at_deadline,
    jam.submission_policy_configured;
end;
$$;

revoke all on function public.finalise_current_jam(uuid,integer,jsonb,boolean,boolean)
from public, anon, authenticated;
grant execute on function public.finalise_current_jam(uuid,integer,jsonb,boolean,boolean)
to authenticated;

create function public.finalise_current_jam(
  p_challenge_id uuid,
  p_expected_version integer,
  p_timer jsonb,
  p_publish_to_jamverse boolean
)
returns table (
  id uuid,
  slug text,
  title text,
  mode_id text,
  cards jsonb,
  discarded_cards jsonb,
  timer jsonb,
  status text,
  rerolls_remaining integer,
  version integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  jam public.challenges%rowtype;
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  if p_expected_version is null or p_expected_version < 0 or p_publish_to_jamverse is null then
    raise exception 'Invalid finalisation request';
  end if;

  select challenge.* into jam
  from public.challenges as challenge
  where challenge.id = p_challenge_id
    and challenge.owner_id = current_user_id
    and challenge.status = 'current'
    and challenge.version = p_expected_version
  for update;
  if not found then raise exception 'Jam cannot be finalised'; end if;

  update public.challenges as challenge
  set status = 'finalised',
      timer = p_timer,
      submissions_close_at_deadline = false,
      submission_policy_configured = false,
      version = challenge.version + 1
  where challenge.id = jam.id
  returning challenge.* into jam;

  if p_publish_to_jamverse then
    insert into public.jamverse_publications (challenge_id, owner_id, include_game)
    values (jam.id, current_user_id, true);
  end if;

  return query select
    jam.id, jam.slug, jam.title, jam.mode_id, jam.cards,
    jam.discarded_cards, jam.timer, jam.status,
    jam.rerolls_remaining, jam.version;
end;
$$;

revoke all on function public.finalise_current_jam(uuid,integer,jsonb,boolean)
from public, anon, authenticated;
grant execute on function public.finalise_current_jam(uuid,integer,jsonb,boolean)
to authenticated;

create or replace function public.submit_host_game(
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
  existing_game public.games%rowtype;
  created_slug text;
  accepted_at timestamptz;
  accepted_on date;
  effective_today date;
  submission_state text;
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

  select game.* into existing_game
  from public.games as game
  where game.challenge_id = jam.id;

  if found then
    return jsonb_build_object(
      'ok', true, 'game_slug', existing_game.slug,
      'jam_slug', jam.slug, 'created', false,
      'content_version', existing_game.content_version
    );
  end if;

  accepted_at := clock_timestamp();
  submission_state := public.jam_submission_state(
    jam.timer, jam.submissions_close_at_deadline,
    jam.submission_policy_configured, accepted_at
  );
  if submission_state = 'not_started' then
    return jsonb_build_object('ok', false, 'error_code', 'JAM_NOT_STARTED');
  elsif submission_state = 'closed' then
    return jsonb_build_object('ok', false, 'error_code', 'SUBMISSIONS_CLOSED');
  end if;

  accepted_on := (accepted_at at time zone 'UTC')::date;
  if p_local_today is not null and p_local_today not between accepted_on - 1 and accepted_on + 1 then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_COMPLETION_DATE');
  end if;
  effective_today := coalesce(p_local_today, accepted_on);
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
  begin
    insert into public.games (
      challenge_id, owner_id, slug, title, game_url, source_url,
      completed_on, description, thumbnail_url, published_at
    ) values (
      jam.id, current_user_id, created_slug, clean_title, p_game_url,
      clean_source_url, p_completed_on, clean_description,
      clean_thumbnail_url, accepted_at
    );
  exception when sqlstate 'P0022' then
    return jsonb_build_object('ok', false, 'error_code', 'SUBMISSIONS_CLOSED');
  end;

  return jsonb_build_object(
    'ok', true, 'game_slug', created_slug, 'jam_slug', jam.slug,
    'created', true, 'content_version', 0
  );
end;
$$;

create or replace function public.create_attempt_game(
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
  where challenge.slug = p_jam_slug and challenge.status = 'finalised'
  for update;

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
    return jsonb_build_object(
      'ok', true, 'game_slug', existing_game.slug, 'slug', existing_game.slug,
      'jam_slug', challenge_record.slug, 'created', false,
      'published', existing_game.published_at is not null
        and existing_game.unpublished_at is null
        and existing_game.moderation_status = 'visible',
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
      completed_on, description, thumbnail_url, submitted_at
    ) values (
      attempt_record.id, participant, created_slug, clean_title, p_game_url,
      clean_source_url, p_completed_on, clean_description, null, accepted_at
    );
  exception when sqlstate 'P0022' then
    return jsonb_build_object('ok', false, 'error_code', 'SUBMISSIONS_CLOSED');
  end;

  return jsonb_build_object(
    'ok', true, 'game_slug', created_slug, 'slug', created_slug,
    'jam_slug', challenge_record.slug, 'created', true,
    'published', false, 'content_version', 0
  );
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

create function public.get_my_game_edit_context(p_game_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  evaluated_at timestamptz := statement_timestamp();
  result jsonb;
begin
  if current_user_id is null or p_game_slug is null or char_length(p_game_slug) > 100 then
    return null;
  end if;

  if p_game_slug ~ '^game-[0-9a-f]{24}$' then
    select jsonb_build_object(
      'game_kind', 'host',
      'game_slug', game.slug,
      'game_title', game.title,
      'game_url', game.game_url,
      'source_url', game.source_url,
      'completed_on', game.completed_on,
      'description', game.description,
      'thumbnail_url', game.thumbnail_url,
      'content_version', game.content_version,
      'jam_slug', challenge.slug,
      'jam_title', challenge.title,
      'minimum_completed_on', (
        coalesce((challenge.timer->>'startsAt')::timestamptz, challenge.updated_at)
        at time zone 'UTC'
      )::date,
      'published', true,
      'allows_thumbnail', true,
      'submission_state', public.jam_submission_state(
        challenge.timer,
        challenge.submissions_close_at_deadline,
        challenge.submission_policy_configured,
        evaluated_at
      ),
      'can_edit', public.jam_submission_state(
        challenge.timer,
        challenge.submissions_close_at_deadline,
        challenge.submission_policy_configured,
        evaluated_at
      ) = 'open',
      'evaluated_at', evaluated_at,
      'next_boundary_at', case
        when challenge.timer is not null
          and (challenge.timer->>'startsAt')::timestamptz > evaluated_at
          then (challenge.timer->>'startsAt')::timestamptz
        when challenge.timer is not null
          and challenge.submissions_close_at_deadline
          and (challenge.timer->>'endsAt')::timestamptz > evaluated_at
          then (challenge.timer->>'endsAt')::timestamptz
        else null
      end
    ) into result
    from public.games as game
    join public.challenges as challenge
      on challenge.id = game.challenge_id and challenge.status = 'finalised'
    where game.slug = p_game_slug and game.owner_id = current_user_id;
  elsif p_game_slug ~ '^outcome-[0-9a-f]{32}$' then
    select jsonb_build_object(
      'game_kind', 'participant',
      'game_slug', outcome.slug,
      'game_title', outcome.title,
      'game_url', outcome.game_url,
      'source_url', outcome.source_url,
      'completed_on', outcome.completed_on,
      'description', outcome.description,
      'thumbnail_url', outcome.thumbnail_url,
      'content_version', outcome.content_version,
      'jam_slug', challenge.slug,
      'jam_title', challenge.title,
      'minimum_completed_on', (
        greatest(
          attempt.joined_at,
          coalesce((challenge.timer->>'startsAt')::timestamptz, attempt.joined_at)
        ) at time zone 'UTC'
      )::date,
      'published', outcome.published_at is not null
        and outcome.unpublished_at is null
        and outcome.moderation_status = 'visible',
      'allows_thumbnail', false,
      'submission_state', public.jam_submission_state(
        challenge.timer,
        challenge.submissions_close_at_deadline,
        challenge.submission_policy_configured,
        evaluated_at
      ),
      'can_edit', public.jam_submission_state(
        challenge.timer,
        challenge.submissions_close_at_deadline,
        challenge.submission_policy_configured,
        evaluated_at
      ) = 'open',
      'evaluated_at', evaluated_at,
      'next_boundary_at', case
        when challenge.timer is not null
          and (challenge.timer->>'startsAt')::timestamptz > evaluated_at
          then (challenge.timer->>'startsAt')::timestamptz
        when challenge.timer is not null
          and challenge.submissions_close_at_deadline
          and (challenge.timer->>'endsAt')::timestamptz > evaluated_at
          then (challenge.timer->>'endsAt')::timestamptz
        else null
      end
    ) into result
    from public.attempt_games as outcome
    join public.jam_attempts as attempt on attempt.id = outcome.attempt_id
    join public.challenges as challenge
      on challenge.id = attempt.challenge_id and challenge.status = 'finalised'
    where outcome.slug = p_game_slug
      and outcome.owner_id = current_user_id
      and attempt.participant_id = current_user_id
      and attempt.status = 'joined';
  end if;

  return result;
end;
$$;

create function public.update_owned_game(
  p_game_slug text,
  p_expected_content_version integer,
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
  host_game public.games%rowtype;
  attempt_record public.jam_attempts%rowtype;
  attempt_game public.attempt_games%rowtype;
  target_attempt_id uuid;
  accepted_at timestamptz;
  accepted_on date;
  effective_today date;
  minimum_date date;
  submission_state text;
  clean_title text := btrim(p_title);
  clean_description text := btrim(p_description);
  clean_source_url text := nullif(p_source_url, '');
  clean_thumbnail_url text := nullif(p_thumbnail_url, '');
begin
  if current_user_id is null then
    return jsonb_build_object('ok', false, 'error_code', 'AUTH_REQUIRED');
  end if;
  if p_game_slug is null or char_length(p_game_slug) > 100
    or p_expected_content_version is null or p_expected_content_version < 0 then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_REQUEST');
  end if;

  if p_game_slug ~ '^game-[0-9a-f]{24}$' then
    select challenge.* into jam
    from public.challenges as challenge
    where challenge.id = (
      select game.challenge_id from public.games as game
      where game.slug = p_game_slug and game.owner_id = current_user_id
    )
      and challenge.owner_id = current_user_id
      and challenge.status = 'finalised'
    for update;

    if not found then
      return jsonb_build_object('ok', false, 'error_code', 'GAME_NOT_FOUND');
    end if;

    select game.* into host_game
    from public.games as game
    where game.challenge_id = jam.id
      and game.slug = p_game_slug
      and game.owner_id = current_user_id
    for update;

    if not found then
      return jsonb_build_object('ok', false, 'error_code', 'GAME_NOT_FOUND');
    end if;

    accepted_at := clock_timestamp();
    submission_state := public.jam_submission_state(
      jam.timer, jam.submissions_close_at_deadline,
      jam.submission_policy_configured, accepted_at
    );
    if submission_state = 'not_started' then
      return jsonb_build_object('ok', false, 'error_code', 'JAM_NOT_STARTED');
    elsif submission_state = 'closed' then
      return jsonb_build_object('ok', false, 'error_code', 'SUBMISSIONS_CLOSED');
    end if;
    if host_game.content_version <> p_expected_content_version then
      return jsonb_build_object('ok', false, 'error_code', 'VERSION_CONFLICT');
    end if;

    minimum_date := (
      coalesce((jam.timer->>'startsAt')::timestamptz, jam.updated_at)
      at time zone 'UTC'
    )::date;
  elsif p_game_slug ~ '^outcome-[0-9a-f]{32}$' then
    select attempt.* into attempt_record
    from public.jam_attempts as attempt
    where attempt.id = (
      select outcome.attempt_id from public.attempt_games as outcome
      where outcome.slug = p_game_slug and outcome.owner_id = current_user_id
    )
      and attempt.participant_id = current_user_id
      and attempt.status = 'joined';

    if not found then
      return jsonb_build_object('ok', false, 'error_code', 'GAME_NOT_FOUND');
    end if;
    target_attempt_id := attempt_record.id;

    select challenge.* into jam
    from public.challenges as challenge
    where challenge.id = attempt_record.challenge_id
      and challenge.status = 'finalised'
    for update;

    if not found then
      return jsonb_build_object('ok', false, 'error_code', 'GAME_NOT_FOUND');
    end if;

    select attempt.* into attempt_record
    from public.jam_attempts as attempt
    where attempt.id = target_attempt_id
      and attempt.participant_id = current_user_id
      and attempt.status = 'joined'
    for update;

    select outcome.* into attempt_game
    from public.attempt_games as outcome
    where outcome.attempt_id = attempt_record.id
      and outcome.slug = p_game_slug
      and outcome.owner_id = current_user_id
    for update;

    if not found then
      return jsonb_build_object('ok', false, 'error_code', 'GAME_NOT_FOUND');
    end if;

    accepted_at := clock_timestamp();
    submission_state := public.jam_submission_state(
      jam.timer, jam.submissions_close_at_deadline,
      jam.submission_policy_configured, accepted_at
    );
    if submission_state = 'not_started' then
      return jsonb_build_object('ok', false, 'error_code', 'JAM_NOT_STARTED');
    elsif submission_state = 'closed' then
      return jsonb_build_object('ok', false, 'error_code', 'SUBMISSIONS_CLOSED');
    end if;
    if attempt_game.content_version <> p_expected_content_version then
      return jsonb_build_object('ok', false, 'error_code', 'VERSION_CONFLICT');
    end if;
    if clean_thumbnail_url is not null then
      return jsonb_build_object('ok', false, 'error_code', 'THUMBNAIL_NOT_SUPPORTED');
    end if;

    minimum_date := (
      greatest(
        attempt_record.joined_at,
        coalesce((jam.timer->>'startsAt')::timestamptz, attempt_record.joined_at)
      ) at time zone 'UTC'
    )::date;
  else
    return jsonb_build_object('ok', false, 'error_code', 'GAME_NOT_FOUND');
  end if;

  accepted_on := (accepted_at at time zone 'UTC')::date;
  if p_local_today is not null and p_local_today not between accepted_on - 1 and accepted_on + 1 then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_COMPLETION_DATE');
  end if;
  effective_today := coalesce(p_local_today, accepted_on);
  if p_completed_on is null or p_completed_on < minimum_date - 1 then
    return jsonb_build_object(
      'ok', false,
      'error_code', case when host_game.id is not null
        then 'COMPLETION_DATE_BEFORE_JAM'
        else 'COMPLETION_DATE_BEFORE_ATTEMPT'
      end
    );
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
  if host_game.id is not null and clean_thumbnail_url is not null
    and public.is_valid_thumbnail_url(clean_thumbnail_url) is not true then
    return jsonb_build_object('ok', false, 'error_code', 'INVALID_THUMBNAIL_URL');
  end if;

  if host_game.id is not null then
    if row(
      host_game.title, host_game.game_url, host_game.source_url,
      host_game.completed_on, host_game.description, host_game.thumbnail_url
    ) is not distinct from row(
      clean_title, p_game_url, clean_source_url,
      p_completed_on, clean_description, clean_thumbnail_url
    ) then
      return jsonb_build_object(
        'ok', true, 'game_slug', host_game.slug, 'jam_slug', jam.slug,
        'updated', false, 'published', true,
        'content_version', host_game.content_version
      );
    end if;

    begin
      update public.games as game
      set title = clean_title,
          game_url = p_game_url,
          source_url = clean_source_url,
          completed_on = p_completed_on,
          description = clean_description,
          thumbnail_url = clean_thumbnail_url,
          content_version = game.content_version + 1
      where game.id = host_game.id;
    exception when sqlstate 'P0022' then
      return jsonb_build_object('ok', false, 'error_code', 'SUBMISSIONS_CLOSED');
    end;

    return jsonb_build_object(
      'ok', true, 'game_slug', host_game.slug, 'jam_slug', jam.slug,
      'updated', true, 'published', true,
      'content_version', host_game.content_version + 1
    );
  end if;

  if row(
    attempt_game.title, attempt_game.game_url, attempt_game.source_url,
    attempt_game.completed_on, attempt_game.description
  ) is not distinct from row(
    clean_title, p_game_url, clean_source_url,
    p_completed_on, clean_description
  ) then
    return jsonb_build_object(
      'ok', true, 'game_slug', attempt_game.slug, 'jam_slug', jam.slug,
      'updated', false,
      'published', attempt_game.published_at is not null
        and attempt_game.unpublished_at is null
        and attempt_game.moderation_status = 'visible',
      'content_version', attempt_game.content_version
    );
  end if;

  begin
    update public.attempt_games as outcome
    set title = clean_title,
        game_url = p_game_url,
        source_url = clean_source_url,
        completed_on = p_completed_on,
        description = clean_description,
        content_version = outcome.content_version + 1
    where outcome.id = attempt_game.id;
  exception when sqlstate 'P0022' then
    return jsonb_build_object('ok', false, 'error_code', 'SUBMISSIONS_CLOSED');
  end;

  return jsonb_build_object(
    'ok', true, 'game_slug', attempt_game.slug, 'jam_slug', jam.slug,
    'updated', true,
    'published', attempt_game.published_at is not null
      and attempt_game.unpublished_at is null
      and attempt_game.moderation_status = 'visible',
    'content_version', attempt_game.content_version + 1
  );
end;
$$;

revoke all on function public.get_my_game_edit_context(text)
from public, anon, authenticated;
revoke all on function public.update_owned_game(text,integer,text,text,text,date,text,text,date)
from public, anon, authenticated;
grant execute on function public.get_my_game_edit_context(text) to authenticated;
grant execute on function public.update_owned_game(text,integer,text,text,text,date,text,text,date)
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
begin
  if p_slug is null or char_length(p_slug) > 100 then
    return jsonb_build_object(
      'state', 'unavailable', 'can_leave', false, 'can_submit', false,
      'can_edit', false, 'has_outcome', false, 'submission_state', 'closed',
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
    return jsonb_build_object(
      'state', 'host', 'can_leave', false,
      'can_submit', not outcome_exists and submission_state = 'open',
      'can_edit', outcome_exists and submission_state = 'open',
      'has_outcome', outcome_exists, 'submission_state', submission_state,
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
      return jsonb_build_object(
        'state', attempt_record.status,
        'can_leave', attempt_record.status = 'joined'
          and challenge_record.timer is not null
          and (challenge_record.timer->>'startsAt')::timestamptz > evaluated_at,
        'can_submit', attempt_record.status = 'joined'
          and not outcome_exists and submission_state = 'open',
        'can_edit', attempt_record.status = 'joined'
          and outcome_exists and submission_state = 'open',
        'has_outcome', outcome_exists,
        'submission_state', submission_state,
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
    'evaluated_at', evaluated_at, 'next_boundary_at', next_boundary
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
  where challenge.slug = p_slug and challenge.status = 'finalised'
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
    select 1 from public.jamverse_publications as publication
    where publication.challenge_id = challenge_record.id
      and publication.unlisted_at is null
      and publication.moderation_status = 'visible'
    for share
  ) or (
    challenge_record.timer is null
    and exists (select 1 from public.games as game where game.challenge_id = challenge_record.id)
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
  if participant is null then raise exception 'Authentication required'; end if;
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
      challenge.submissions_close_at_deadline,
      attempt.joined_at,
      case
        when challenge.timer is null then 'active'
        when (challenge.timer->>'startsAt')::timestamptz > evaluated_at then 'upcoming'
        when (challenge.timer->>'endsAt')::timestamptz <= evaluated_at then 'expired'
        else 'active'
      end as lifecycle,
      public.jam_submission_state(
        challenge.timer,
        challenge.submissions_close_at_deadline,
        challenge.submission_policy_configured,
        evaluated_at
      ) as submission_state,
      outcome.id is null and public.jam_submission_state(
        challenge.timer,
        challenge.submissions_close_at_deadline,
        challenge.submission_policy_configured,
        evaluated_at
      ) = 'open' as can_submit,
      outcome.id is not null and public.jam_submission_state(
        challenge.timer,
        challenge.submissions_close_at_deadline,
        challenge.submission_policy_configured,
        evaluated_at
      ) = 'open' as can_edit,
      (greatest(
        attempt.joined_at,
        coalesce((challenge.timer->>'startsAt')::timestamptz, attempt.joined_at)
      ) at time zone 'UTC')::date as minimum_completed_on,
      case when outcome.id is null then null else jsonb_build_object(
        'slug', outcome.slug,
        'title', outcome.title,
        'completed_on', outcome.completed_on,
        'thumbnail_url', outcome.thumbnail_url,
        'submitted_at', outcome.submitted_at,
        'published', outcome.published_at is not null
          and outcome.unpublished_at is null
          and outcome.moderation_status = 'visible',
        'publication_intent', outcome.published_at is not null
          and outcome.unpublished_at is null,
        'moderation_status', outcome.moderation_status,
        'content_version', outcome.content_version
      ) end as outcome
    from public.jam_attempts as attempt
    join public.challenges as challenge on challenge.id = attempt.challenge_id
    left join public.attempt_games as outcome on outcome.attempt_id = attempt.id
    where attempt.participant_id = participant and attempt.status = 'joined'
    order by attempt.joined_at desc, attempt.id
    limit p_limit offset p_offset
  ),
  boundary as (
    select min(candidate.boundary_at) as value
    from public.jam_attempts as attempt
    join public.challenges as challenge on challenge.id = attempt.challenge_id
    cross join lateral (values
      ((challenge.timer->>'startsAt')::timestamptz),
      ((challenge.timer->>'endsAt')::timestamptz)
    ) as candidate(boundary_at)
    where attempt.participant_id = participant and attempt.status = 'joined'
      and challenge.timer is not null and candidate.boundary_at > evaluated_at
  )
  select jsonb_build_object(
    'attempts', coalesce((
      select jsonb_agg(to_jsonb(attempts) - 'sort_id' order by attempts.joined_at desc, attempts.sort_id)
      from attempts
    ), '[]'::jsonb),
    'evaluated_at', evaluated_at,
    'next_boundary_at', boundary.value
  ) into result from boundary;
  return result;
end;
$$;

create or replace function public.get_my_attempt_game_context(p_jam_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  participant uuid := auth.uid();
  challenge_record public.challenges%rowtype;
  attempt_record public.jam_attempts%rowtype;
  outcome_exists boolean;
  evaluated_at timestamptz := statement_timestamp();
  submission_state text;
begin
  if participant is null then raise exception 'Authentication required'; end if;
  select challenge.* into challenge_record from public.challenges as challenge
  where challenge.slug = p_jam_slug and challenge.status = 'finalised';
  select attempt.* into attempt_record from public.jam_attempts as attempt
  where attempt.challenge_id = challenge_record.id
    and attempt.participant_id = participant and attempt.status = 'joined';
  if not found then return null; end if;
  select exists(
    select 1 from public.attempt_games as outcome where outcome.attempt_id = attempt_record.id
  ) into outcome_exists;
  submission_state := public.jam_submission_state(
    challenge_record.timer,
    challenge_record.submissions_close_at_deadline,
    challenge_record.submission_policy_configured,
    evaluated_at
  );
  return jsonb_build_object(
    'jam_slug', challenge_record.slug,
    'jam_title', challenge_record.title,
    'mode_id', challenge_record.mode_id,
    'cards', public.sanitise_public_jam_cards(
      challenge_record.cards, challenge_record.status, challenge_record.timer
    ),
    'timer', challenge_record.timer,
    'submissions_close_at_deadline', challenge_record.submissions_close_at_deadline,
    'submission_state', submission_state,
    'evaluated_at', evaluated_at,
    'next_boundary_at', case
      when challenge_record.timer is not null
        and (challenge_record.timer->>'startsAt')::timestamptz > evaluated_at
        then (challenge_record.timer->>'startsAt')::timestamptz
      when challenge_record.timer is not null
        and (
          challenge_record.submissions_close_at_deadline
          or not challenge_record.submission_policy_configured
        )
        and (challenge_record.timer->>'endsAt')::timestamptz > evaluated_at
        then (challenge_record.timer->>'endsAt')::timestamptz
      else null
    end,
    'can_submit', not outcome_exists and submission_state = 'open',
    'minimum_completed_on', (greatest(
      attempt_record.joined_at,
      coalesce((challenge_record.timer->>'startsAt')::timestamptz, attempt_record.joined_at)
    ) at time zone 'UTC')::date,
    'has_outcome', outcome_exists
  );
end;
$$;

revoke all on function public.get_jam_participation_context(text)
from public, anon, authenticated;
revoke all on function public.join_jam(text)
from public, anon, authenticated;
revoke all on function public.get_my_jam_attempts(integer,integer)
from public, anon, authenticated;
revoke all on function public.get_my_attempt_game_context(text)
from public, anon, authenticated;
grant execute on function public.get_jam_participation_context(text) to anon, authenticated;
grant execute on function public.join_jam(text) to authenticated;
grant execute on function public.get_my_jam_attempts(integer,integer) to authenticated;
grant execute on function public.get_my_attempt_game_context(text) to authenticated;

drop function public.get_public_jam(text);
drop function public.get_featured_public_jam(uuid);

create function public.get_public_jam(p_slug text)
returns table (
  slug text,
  title text,
  mode_id text,
  cards jsonb,
  timer jsonb,
  status text,
  rerolls_remaining integer,
  version integer,
  submissions_close_at_deadline boolean,
  submission_policy_configured boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    challenge.slug,
    challenge.title,
    challenge.mode_id,
    public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer),
    challenge.timer,
    challenge.status,
    challenge.rerolls_remaining,
    challenge.version,
    challenge.submissions_close_at_deadline,
    challenge.submission_policy_configured
  from public.challenges as challenge
  where challenge.slug = p_slug
    and challenge.status in ('current', 'finalised')
  limit 1;
$$;

create function public.get_featured_public_jam(p_owner_id uuid)
returns table (
  slug text,
  title text,
  mode_id text,
  cards jsonb,
  timer jsonb,
  status text,
  rerolls_remaining integer,
  version integer,
  submissions_close_at_deadline boolean,
  submission_policy_configured boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    challenge.slug,
    challenge.title,
    challenge.mode_id,
    public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer),
    challenge.timer,
    challenge.status,
    challenge.rerolls_remaining,
    challenge.version,
    challenge.submissions_close_at_deadline,
    challenge.submission_policy_configured
  from public.challenges as challenge
  where challenge.owner_id = p_owner_id
    and challenge.status in ('current', 'finalised')
  order by challenge.updated_at desc
  limit 1;
$$;

revoke all on function public.get_public_jam(text) from public, anon, authenticated;
revoke all on function public.get_featured_public_jam(uuid) from public, anon, authenticated;
grant execute on function public.get_public_jam(text) to anon, authenticated;
grant execute on function public.get_featured_public_jam(uuid) to anon, authenticated;

create or replace function public.get_public_jamverse_directory(
  p_state text,
  p_mode_id text,
  p_limit integer,
  p_offset integer
)
returns table (
  jam_slug text,
  jam_title text,
  mode_id text,
  cards jsonb,
  starts_at timestamptz,
  ends_at timestamptz,
  directory_state text,
  game_slug text,
  game_title text,
  game_completed_on date,
  game_published_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  directory_now timestamptz := statement_timestamp();
begin
  if p_state is not null and p_state not in ('upcoming', 'active', 'expired', 'completed') then
    raise exception 'Invalid Jamverse state';
  end if;
  if p_mode_id is not null and (
    char_length(p_mode_id) > 100
    or not exists (select 1 from public.jam_recipes as recipe where recipe.id = p_mode_id)
  ) then
    raise exception 'Invalid Jamverse Recipe';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 25
    or p_offset is null or p_offset < 0 or p_offset > 5000 then
    raise exception 'Invalid Jamverse pagination';
  end if;

  return query
  with classified as (
    select
      challenge.id,
      challenge.slug,
      challenge.title,
      challenge.mode_id,
      challenge.cards,
      challenge.timer,
      publication.listed_at,
      game.slug as result_slug,
      game.title as result_title,
      game.completed_on as result_completed_on,
      game.published_at as result_published_at,
      case
        when game.id is not null and publication.include_game
          and (
            challenge.timer is null
            or (challenge.timer->>'endsAt')::timestamptz <= directory_now
          ) then 'completed'
        when challenge.timer is not null
          and (challenge.timer->>'startsAt')::timestamptz > directory_now then 'upcoming'
        when challenge.timer is not null
          and (challenge.timer->>'endsAt')::timestamptz <= directory_now then 'expired'
        else 'active'
      end as result_state
    from public.jamverse_publications as publication
    join public.challenges as challenge on challenge.id = publication.challenge_id
    left join public.games as game
      on game.challenge_id = challenge.id and publication.include_game
    where publication.unlisted_at is null
      and publication.moderation_status = 'visible'
      and challenge.status = 'finalised'
      and (p_mode_id is null or challenge.mode_id = p_mode_id)
  )
  select
    classified.slug,
    classified.title,
    classified.mode_id,
    public.sanitise_public_jam_cards(classified.cards, 'finalised', classified.timer),
    (classified.timer->>'startsAt')::timestamptz,
    (classified.timer->>'endsAt')::timestamptz,
    classified.result_state,
    classified.result_slug,
    classified.result_title,
    classified.result_completed_on,
    classified.result_published_at
  from classified
  where p_state is null or classified.result_state = p_state
  order by
    case classified.result_state
      when 'active' then 1 when 'upcoming' then 2
      when 'completed' then 3 else 4
    end,
    case when classified.result_state = 'active' and classified.timer is not null
      then (classified.timer->>'endsAt')::timestamptz end asc nulls last,
    case when classified.result_state = 'upcoming'
      then (classified.timer->>'startsAt')::timestamptz end asc nulls last,
    case when classified.result_state = 'completed'
      then classified.result_published_at end desc nulls last,
    case when classified.result_state = 'expired'
      then (classified.timer->>'endsAt')::timestamptz end desc nulls last,
    classified.listed_at desc,
    classified.id
  limit p_limit offset p_offset;
end;
$$;

create or replace function public.get_public_jamverse_boundary(
  p_state text,
  p_mode_id text
)
returns table (evaluated_at timestamptz, next_boundary_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  directory_now timestamptz := statement_timestamp();
begin
  if p_state is not null and p_state not in ('upcoming', 'active', 'expired', 'completed') then
    raise exception 'Invalid Jamverse state';
  end if;
  if p_mode_id is not null and (
    char_length(p_mode_id) > 100
    or not exists (select 1 from public.jam_recipes as recipe where recipe.id = p_mode_id)
  ) then
    raise exception 'Invalid Jamverse Recipe';
  end if;

  return query
  with classified as (
    select
      challenge.timer,
      case
        when game.id is not null and publication.include_game
          and (
            challenge.timer is null
            or (challenge.timer->>'endsAt')::timestamptz <= directory_now
          ) then 'completed'
        when challenge.timer is not null
          and (challenge.timer->>'startsAt')::timestamptz > directory_now then 'upcoming'
        when challenge.timer is not null
          and (challenge.timer->>'endsAt')::timestamptz <= directory_now then 'expired'
        else 'active'
      end as result_state
    from public.jamverse_publications as publication
    join public.challenges as challenge on challenge.id = publication.challenge_id
    left join public.games as game
      on game.challenge_id = challenge.id and publication.include_game
    where publication.unlisted_at is null
      and publication.moderation_status = 'visible'
      and challenge.status = 'finalised'
      and (p_mode_id is null or challenge.mode_id = p_mode_id)
  )
  select directory_now, min(candidate.boundary_at)
  from classified
  cross join lateral (values
    (case when classified.result_state = 'upcoming'
      and (p_state is null or p_state in ('upcoming', 'active'))
      then (classified.timer->>'startsAt')::timestamptz end),
    (case when classified.result_state = 'active' and classified.timer is not null
      and (p_state is null or p_state in ('active', 'expired', 'completed'))
      then (classified.timer->>'endsAt')::timestamptz end)
  ) as candidate(boundary_at)
  where candidate.boundary_at > directory_now;
end;
$$;

revoke all on function public.get_public_jamverse_directory(text,text,integer,integer)
from public, anon, authenticated;
revoke all on function public.get_public_jamverse_boundary(text,text)
from public, anon, authenticated;
grant execute on function public.get_public_jamverse_directory(text,text,integer,integer)
to anon, authenticated;
grant execute on function public.get_public_jamverse_boundary(text,text)
to anon, authenticated;

create or replace function public.get_public_creator_page(
  p_handle text,
  p_jam_limit integer,
  p_jam_offset integer,
  p_game_limit integer,
  p_game_offset integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  creator public.creator_profiles%rowtype;
  page_now timestamptz := statement_timestamp();
  result jsonb;
begin
  if p_handle is null or char_length(p_handle) > 100
    or p_handle !~ '^[a-z][a-z0-9-]*[a-z0-9]$' then
    return null;
  end if;
  if p_jam_limit is null or p_jam_limit < 1 or p_jam_limit > 25
    or p_jam_offset is null or p_jam_offset < 0 or p_jam_offset > 5000
    or p_game_limit is null or p_game_limit < 1 or p_game_limit > 25
    or p_game_offset is null or p_game_offset < 0 or p_game_offset > 5000 then
    raise exception 'Invalid creator page pagination';
  end if;

  select profile.* into creator
  from public.creator_profiles as profile
  where profile.handle = p_handle
    and profile.published_at is not null
    and profile.unpublished_at is null
    and profile.moderation_status = 'visible';
  if not found then return null; end if;

  with listed as (
    select
      challenge.id,
      challenge.slug,
      challenge.title,
      challenge.mode_id,
      challenge.cards,
      challenge.timer,
      publication.listed_at,
      publication.include_game,
      game.slug as game_slug,
      game.title as game_title,
      game.completed_on,
      game.published_at as game_published_at,
      case
        when game.id is not null and publication.include_game
          and (
            challenge.timer is null
            or (challenge.timer->>'endsAt')::timestamptz <= page_now
          ) then 'completed'
        when challenge.timer is not null
          and (challenge.timer->>'startsAt')::timestamptz > page_now then 'upcoming'
        when challenge.timer is not null
          and (challenge.timer->>'endsAt')::timestamptz <= page_now then 'expired'
        else 'active'
      end as directory_state
    from public.jamverse_publications as publication
    join public.challenges as challenge
      on challenge.id = publication.challenge_id
      and challenge.owner_id = creator.owner_id
      and challenge.status = 'finalised'
    left join public.games as game
      on game.challenge_id = challenge.id
      and game.owner_id = creator.owner_id
      and publication.include_game
    where publication.owner_id = creator.owner_id
      and publication.unlisted_at is null
      and publication.moderation_status = 'visible'
  ),
  current_jam_candidates as (
    select
      listed.slug as jam_slug,
      listed.title as jam_title,
      listed.mode_id,
      public.sanitise_public_jam_cards(listed.cards, 'finalised', listed.timer) as cards,
      (listed.timer->>'startsAt')::timestamptz as starts_at,
      (listed.timer->>'endsAt')::timestamptz as ends_at,
      listed.directory_state,
      case when listed.directory_state = 'active' then 1 else 2 end as state_rank,
      case
        when listed.directory_state = 'active' then (listed.timer->>'endsAt')::timestamptz
        else (listed.timer->>'startsAt')::timestamptz
      end as state_time,
      listed.listed_at as sort_listed_at,
      listed.id as sort_id
    from listed
    where listed.directory_state in ('active', 'upcoming')
    order by state_rank, state_time nulls last, sort_listed_at desc, sort_id
    limit p_jam_limit + 1 offset p_jam_offset
  ),
  current_jams as (
    select coalesce(
      jsonb_agg(
        to_jsonb(jam_row) - array['state_rank', 'state_time', 'sort_listed_at', 'sort_id']
        order by jam_row.state_rank, jam_row.state_time nulls last,
          jam_row.sort_listed_at desc, jam_row.sort_id
      ),
      '[]'::jsonb
    ) as value
    from (
      select * from current_jam_candidates
      order by state_rank, state_time nulls last, sort_listed_at desc, sort_id
      limit p_jam_limit
    ) as jam_row
  ),
  current_jams_page as (
    select count(*) > p_jam_limit as has_more from current_jam_candidates
  ),
  completed_game_candidates as (
    select
      listed.game_slug,
      listed.game_title,
      listed.completed_on,
      listed.game_published_at,
      listed.slug as jam_slug,
      listed.title as jam_title,
      listed.mode_id,
      public.sanitise_public_jam_cards(listed.cards, 'finalised', listed.timer) as cards,
      listed.id as sort_id
    from listed
    where listed.directory_state = 'completed'
    order by listed.game_published_at desc, listed.id
    limit p_game_limit + 1 offset p_game_offset
  ),
  completed_games as (
    select coalesce(
      jsonb_agg(to_jsonb(game_row) - 'sort_id' order by game_row.game_published_at desc, game_row.sort_id),
      '[]'::jsonb
    ) as value
    from (
      select * from completed_game_candidates
      order by game_published_at desc, sort_id
      limit p_game_limit
    ) as game_row
  ),
  completed_games_page as (
    select count(*) > p_game_limit as has_more from completed_game_candidates
  ),
  boundary as (
    select min(candidate.boundary_at) as value
    from listed
    cross join lateral (values
      (case when listed.directory_state = 'upcoming'
        then (listed.timer->>'startsAt')::timestamptz end),
      (case when listed.directory_state = 'active' and listed.timer is not null
        then (listed.timer->>'endsAt')::timestamptz end)
    ) as candidate(boundary_at)
    where candidate.boundary_at > page_now
  )
  select jsonb_build_object(
    'profile', jsonb_build_object(
      'handle', creator.handle,
      'display_name', creator.display_name,
      'bio', creator.bio
    ),
    'current_jams', current_jams.value,
    'current_jams_has_more', current_jams_page.has_more,
    'completed_games', completed_games.value,
    'completed_games_has_more', completed_games_page.has_more,
    'evaluated_at', page_now,
    'next_boundary_at', boundary.value
  ) into result
  from current_jams
  cross join current_jams_page
  cross join completed_games
  cross join completed_games_page
  cross join boundary;

  return result;
end;
$$;

revoke all on function public.get_public_creator_page(text,integer,integer,integer,integer)
from public, anon, authenticated;
grant execute on function public.get_public_creator_page(text,integer,integer,integer,integer)
to anon, authenticated;

revoke all on table public.games from public, anon, authenticated;
revoke all on table public.attempt_games from public, anon, authenticated;
grant select on table public.games to authenticated;
grant select on table public.attempt_games to authenticated;
