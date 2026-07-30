create or replace function public.is_valid_public_https_url(value text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  authority text;
  hostname text;
  query_string text;
  lower_value text;
begin
  if value is null or char_length(value) > 2048 or value !~ '^https://'
    or value ~ '[[:cntrl:]]' or position(E'\\' in value) > 0 or value ~ '[[:space:]]' or position('#' in value) > 0 then return false; end if;
  authority := substring(value from '^https://([^/?#]+)');
  lower_value := lower(value);
  if authority is null or authority = '' or authority like '%@%' or authority like '%\%%'
    or authority like '%.' or authority like '[%' then return false; end if;
  if authority ~ ':[0-9]+$' then
    if authority !~ ':443$' then return false; end if;
    authority := regexp_replace(authority, ':443$', '');
  elsif position(':' in authority) > 0 then return false; end if;
  hostname := lower(authority);
  if position('.' in hostname) = 0 or hostname like '%..%' or hostname like '%.-%'
    or hostname like '%-.%' or hostname !~ '^[a-z0-9][a-z0-9.-]*[a-z0-9]$'
    or hostname ~ '^[0-9.]+$' or hostname = 'localhost'
    or hostname like '%.localhost' or hostname like '%.local' then return false; end if;
  if position('?' in value) > 0 then
    query_string := split_part(value, '?', 2);
    if query_string like '%\%%' or lower_value ~ '[?&](access_token|token|signature|sig|api_key|auth|x-amz-[^=]*|x-goog-[^=]*)=' then return false; end if;
  end if;
  return true;
exception when others then return false;
end;
$$;

alter table public.jam_attempts
add constraint jam_attempts_id_participant_unique unique (id, participant_id);

create table public.attempt_games (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique,
  owner_id uuid not null,
  constraint attempt_games_attempt_owner_fkey
    foreign key (attempt_id, owner_id)
    references public.jam_attempts(id, participant_id)
    on delete cascade,
  slug text not null unique,
  title text not null,
  game_url text not null,
  source_url text,
  completed_on date not null,
  description text not null,
  thumbnail_url text,
  submitted_at timestamptz not null default now(),
  published_at timestamptz,
  unpublished_at timestamptz,
  moderation_status text not null default 'visible',
  updated_at timestamptz not null default now(),
  constraint attempt_games_slug_check check (slug ~ '^outcome-[0-9a-f]{32}$'),
  constraint attempt_games_title_check check (
    title = btrim(title) and char_length(title) between 1 and 120
    and title !~ '[[:cntrl:]]'
    and position(U&'\2028' in title) = 0
    and position(U&'\2029' in title) = 0
  ),
  constraint attempt_games_description_check check (public.is_valid_game_description(description) is true),
  constraint attempt_games_game_url_check check (public.is_valid_public_https_url(game_url) is true),
  constraint attempt_games_source_url_check check (source_url is null or public.is_valid_public_https_url(source_url) is true),
  constraint attempt_games_thumbnail_url_check check (thumbnail_url is null),
  constraint attempt_games_moderation_check check (moderation_status in ('visible', 'blocked')),
  constraint attempt_games_publication_check check (
    unpublished_at is null or (published_at is not null and unpublished_at >= published_at)
  )
);

create index attempt_games_owner_submitted_idx on public.attempt_games(owner_id, submitted_at desc, id);
create index attempt_games_public_idx on public.attempt_games(owner_id, published_at desc, id)
where published_at is not null and unpublished_at is null and moderation_status = 'visible';

create trigger attempt_games_set_updated_at
before update on public.attempt_games
for each row execute function public.set_updated_at();

alter table public.attempt_games enable row level security;
revoke all on table public.attempt_games from public, anon, authenticated;
grant select on table public.attempt_games to authenticated;
create policy "Participants read their own attempt Games"
on public.attempt_games for select to authenticated
using (auth.uid() = owner_id);

create or replace function public.create_attempt_game(
  p_jam_slug text,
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
  participant uuid := auth.uid();
  challenge_record public.challenges%rowtype;
  attempt_record public.jam_attempts%rowtype;
  existing_game public.attempt_games%rowtype;
  submission_now timestamptz;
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

  if p_completed_on is null
    or p_completed_on < minimum_date
    or p_completed_on > (submission_now at time zone 'UTC')::date then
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
  if participant is null or p_published is null then raise exception 'Invalid publication request'; end if;

  select challenge.* into challenge_record
  from public.challenges as challenge
  where challenge.slug = p_jam_slug and challenge.status = 'finalised'
  for update;

  select attempt.* into attempt_record
  from public.jam_attempts as attempt
  where attempt.challenge_id = challenge_record.id and attempt.participant_id = participant
  for update;

  select game.* into outcome
  from public.attempt_games as game
  where game.attempt_id = attempt_record.id and game.owner_id = participant
  for update;

  if not found then raise exception 'Game publication cannot be changed'; end if;
  if p_published and outcome.moderation_status <> 'visible' then raise exception 'Game publication cannot be changed'; end if;
  if p_published and not exists (
    select 1 from public.creator_profiles as profile
    where profile.owner_id = participant
      and profile.published_at is not null and profile.unpublished_at is null
      and profile.moderation_status = 'visible'
  ) then raise exception 'Publish a creator profile first'; end if;

  update public.attempt_games as game
  set published_at = case when p_published then coalesce(game.published_at, statement_timestamp()) else game.published_at end,
      unpublished_at = case when p_published then null when game.published_at is not null then statement_timestamp() else null end
  where game.id = outcome.id;

  return jsonb_build_object('slug', outcome.slug, 'published', p_published);
end;
$$;

revoke all on function public.create_attempt_game(text,text,text,text,date,text,text) from public, anon, authenticated;
revoke all on function public.set_attempt_game_publication(text,boolean) from public, anon, authenticated;
grant execute on function public.create_attempt_game(text,text,text,text,date,text,text) to authenticated;
grant execute on function public.set_attempt_game_publication(text,boolean) to authenticated;

create or replace function public.get_my_jam_attempts(p_limit integer, p_offset integer)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  participant uuid := auth.uid();
  evaluated_at timestamptz := statement_timestamp();
  result jsonb;
begin
  if participant is null then raise exception 'Authentication required'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 25 or p_offset is null or p_offset < 0 or p_offset > 5000 then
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
        when challenge.timer is null then 'active'
        when (challenge.timer->>'startsAt')::timestamptz > evaluated_at then 'upcoming'
        when (challenge.timer->>'endsAt')::timestamptz <= evaluated_at then 'expired'
        else 'active'
      end as lifecycle,
      outcome.id is null and (
        challenge.timer is null or (challenge.timer->>'endsAt')::timestamptz <= evaluated_at
      ) as can_submit,
      (greatest(attempt.joined_at, coalesce((challenge.timer->>'startsAt')::timestamptz, attempt.joined_at)) at time zone 'UTC')::date as minimum_completed_on,
      case when outcome.id is null then null else jsonb_build_object(
        'slug', outcome.slug,
        'title', outcome.title,
        'completed_on', outcome.completed_on,
        'thumbnail_url', outcome.thumbnail_url,
        'submitted_at', outcome.submitted_at,
        'published', outcome.published_at is not null and outcome.unpublished_at is null and outcome.moderation_status = 'visible',
        'publication_intent', outcome.published_at is not null and outcome.unpublished_at is null,
        'moderation_status', outcome.moderation_status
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
    left join public.attempt_games as outcome on outcome.attempt_id = attempt.id
    cross join lateral (values ((challenge.timer->>'startsAt')::timestamptz), ((challenge.timer->>'endsAt')::timestamptz)) as candidate(boundary_at)
    where attempt.participant_id = participant and attempt.status = 'joined'
      and outcome.id is null and challenge.timer is not null and candidate.boundary_at > evaluated_at
  )
  select jsonb_build_object(
    'attempts', coalesce((select jsonb_agg(to_jsonb(attempts) - 'sort_id' order by attempts.joined_at desc, attempts.sort_id) from attempts), '[]'::jsonb),
    'evaluated_at', evaluated_at,
    'next_boundary_at', boundary.value
  ) into result from boundary;
  return result;
end;
$$;

create or replace function public.get_public_game_page(p_slug text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  result jsonb;
begin
  if p_slug like 'game-%' then
    select jsonb_build_object(
      'game_kind', 'host', 'game_slug', game.slug, 'game_title', game.title,
      'game_url', game.game_url, 'source_url', game.source_url,
      'completed_on', game.completed_on, 'description', game.description,
      'thumbnail_url', game.thumbnail_url, 'published_at', game.published_at,
      'jam_slug', challenge.slug, 'jam_title', challenge.title,
      'mode_id', challenge.mode_id,
      'cards', public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer),
      'creator', case when profile.owner_id is null then null else jsonb_build_object('handle', profile.handle, 'display_name', profile.display_name) end
    ) into result
    from public.games as game
    join public.challenges as challenge on challenge.id = game.challenge_id and challenge.status = 'finalised'
    left join public.jamverse_publications as publication on publication.challenge_id = challenge.id
      and publication.unlisted_at is null and publication.moderation_status = 'visible' and publication.include_game
    left join public.creator_profiles as profile on profile.owner_id = game.owner_id
      and publication.challenge_id is not null
      and profile.published_at is not null and profile.unpublished_at is null and profile.moderation_status = 'visible'
    where game.slug = p_slug;
  elsif p_slug like 'outcome-%' then
    select jsonb_build_object(
      'game_kind', 'participant', 'game_slug', outcome.slug, 'game_title', outcome.title,
      'game_url', outcome.game_url, 'source_url', outcome.source_url,
      'completed_on', outcome.completed_on, 'description', outcome.description,
      'thumbnail_url', outcome.thumbnail_url, 'published_at', outcome.published_at,
      'jam_slug', challenge.slug, 'jam_title', challenge.title,
      'mode_id', challenge.mode_id,
      'cards', public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer),
      'creator', case when profile.owner_id is null then null else jsonb_build_object('handle', profile.handle, 'display_name', profile.display_name) end
    ) into result
    from public.attempt_games as outcome
    join public.jam_attempts as attempt on attempt.id = outcome.attempt_id
    join public.challenges as challenge on challenge.id = attempt.challenge_id and challenge.status = 'finalised'
    left join public.creator_profiles as profile on profile.owner_id = outcome.owner_id
      and profile.published_at is not null and profile.unpublished_at is null and profile.moderation_status = 'visible'
    where outcome.slug = p_slug
      and outcome.published_at is not null and outcome.unpublished_at is null
      and outcome.moderation_status = 'visible';
  end if;
  return result;
end;
$$;

revoke all on function public.get_public_game_page(text) from public, anon, authenticated;
grant execute on function public.get_public_game_page(text) to anon, authenticated;

create or replace function public.get_public_creator_attempt_games(
  p_handle text,
  p_limit integer,
  p_offset integer
)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  creator public.creator_profiles%rowtype;
  result jsonb;
begin
  if p_handle is null or char_length(p_handle) > 100
    or p_limit is null or p_limit < 1 or p_limit > 25
    or p_offset is null or p_offset < 0 or p_offset > 5000 then return null; end if;

  select profile.* into creator
  from public.creator_profiles as profile
  where profile.handle = p_handle
    and profile.published_at is not null and profile.unpublished_at is null
    and profile.moderation_status = 'visible';
  if not found then return null; end if;

  with candidates as (
    select
      outcome.slug as game_slug,
      outcome.title as game_title,
      outcome.completed_on,
      outcome.published_at as game_published_at,
      challenge.slug as jam_slug,
      challenge.title as jam_title,
      challenge.mode_id,
      public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer) as cards,
      outcome.id as sort_id
    from public.attempt_games as outcome
    join public.jam_attempts as attempt on attempt.id = outcome.attempt_id
    join public.challenges as challenge on challenge.id = attempt.challenge_id and challenge.status = 'finalised'
    join public.jamverse_publications as publication
      on publication.challenge_id = challenge.id and publication.unlisted_at is null
      and publication.moderation_status = 'visible'
    where outcome.owner_id = creator.owner_id
      and outcome.published_at is not null and outcome.unpublished_at is null
      and outcome.moderation_status = 'visible'
    order by outcome.published_at desc, outcome.id
    limit p_limit + 1 offset p_offset
  ), visible as (
    select * from candidates order by game_published_at desc, sort_id limit p_limit
  )
  select jsonb_build_object(
    'games', coalesce((select jsonb_agg(to_jsonb(visible) - 'sort_id' order by visible.game_published_at desc, visible.sort_id) from visible), '[]'::jsonb),
    'has_more', (select count(*) > p_limit from candidates)
  ) into result;
  return result;
end;
$$;

revoke all on function public.get_public_creator_attempt_games(text,integer,integer) from public, anon, authenticated;
grant execute on function public.get_public_creator_attempt_games(text,integer,integer) to anon, authenticated;

create or replace function public.get_my_attempt_game_context(p_jam_slug text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  participant uuid := auth.uid();
  challenge_record public.challenges%rowtype;
  attempt_record public.jam_attempts%rowtype;
  outcome_exists boolean;
  evaluated_at timestamptz := statement_timestamp();
begin
  if participant is null then raise exception 'Authentication required'; end if;
  select challenge.* into challenge_record from public.challenges as challenge
  where challenge.slug = p_jam_slug and challenge.status = 'finalised';
  select attempt.* into attempt_record from public.jam_attempts as attempt
  where attempt.challenge_id = challenge_record.id and attempt.participant_id = participant and attempt.status = 'joined';
  if not found then return null; end if;
  select exists(select 1 from public.attempt_games as outcome where outcome.attempt_id = attempt_record.id) into outcome_exists;
  return jsonb_build_object(
    'jam_slug', challenge_record.slug, 'jam_title', challenge_record.title,
    'mode_id', challenge_record.mode_id,
    'cards', public.sanitise_public_jam_cards(challenge_record.cards, challenge_record.status, challenge_record.timer),
    'timer', challenge_record.timer,
    'can_submit', not outcome_exists and (challenge_record.timer is null or (challenge_record.timer->>'endsAt')::timestamptz <= evaluated_at),
    'minimum_completed_on', (greatest(attempt_record.joined_at, coalesce((challenge_record.timer->>'startsAt')::timestamptz, attempt_record.joined_at)) at time zone 'UTC')::date,
    'has_outcome', outcome_exists
  );
end;
$$;

revoke all on function public.get_my_attempt_game_context(text) from public, anon, authenticated;
grant execute on function public.get_my_attempt_game_context(text) to authenticated;
