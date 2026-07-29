create or replace function public.is_valid_public_https_url(value text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  authority text;
  hostname text;
  lower_value text;
begin
  if value is null or char_length(value) > 2048 or value !~ '^https://[^[:space:]/]+(?:/.*)?$' then
    return false;
  end if;

  if value ~ '[[:cntrl:]]' or position('#' in value) > 0 then
    return false;
  end if;

  authority := split_part(value, '/', 3);
  lower_value := lower(value);

  if authority = '' or position('@' in authority) > 0 or authority like '%.' or authority like '[%' then
    return false;
  end if;

  if authority ~ ':[0-9]+$' and authority !~ ':443$' then
    return false;
  end if;

  hostname := lower(regexp_replace(authority, ':443$', ''));

  if hostname = 'localhost'
    or hostname like '%.localhost'
    or hostname like '%.local'
    or hostname ~ '^(0|10|127)\.'
    or hostname ~ '^169\.254\.'
    or hostname ~ '^192\.168\.'
    or hostname ~ '^172\.(1[6-9]|2[0-9]|3[01])\.'
    or hostname ~ '^100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.' then
    return false;
  end if;

  if lower_value ~ '[?&](access_token|token|signature|sig|api_key|auth|x-amz-[^=]*|x-goog-[^=]*)=' then
    return false;
  end if;

  return true;
exception
  when others then
    return false;
end;
$$;

create or replace function public.is_valid_thumbnail_url(value text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  authority text;
  hostname text;
begin
  if not public.is_valid_public_https_url(value) then
    return false;
  end if;

  authority := lower(split_part(value, '/', 3));
  hostname := regexp_replace(authority, ':443$', '');
  return hostname like '%.itch.zone' or hostname like '%.githubusercontent.com';
end;
$$;

create or replace function public.is_valid_game_description(value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select value is not null
    and value = btrim(value)
    and char_length(value) between 1 and 4000
    and replace(replace(value, E'\n', ''), E'\t', '') !~ '[[:cntrl:]]'
    and position(U&'\2028' in value) = 0
    and position(U&'\2029' in value) = 0;
$$;

revoke all on function public.is_valid_public_https_url(text) from public, anon;
revoke all on function public.is_valid_thumbnail_url(text) from public, anon;
revoke all on function public.is_valid_game_description(text) from public, anon;
grant execute on function public.is_valid_public_https_url(text) to authenticated;
grant execute on function public.is_valid_thumbnail_url(text) to authenticated;
grant execute on function public.is_valid_game_description(text) to authenticated;

alter table public.challenges
add constraint challenges_id_owner_unique unique (id, owner_id);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null unique,
  owner_id uuid not null,
  constraint games_challenge_owner_fkey
    foreign key (challenge_id, owner_id)
    references public.challenges(id, owner_id)
    on delete cascade,
  slug text not null unique,
  title text not null,
  game_url text not null,
  source_url text,
  completed_on date not null,
  description text not null,
  thumbnail_url text,
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint games_title_check check (
    title = btrim(title)
    and char_length(title) between 1 and 120
    and title !~ '[[:cntrl:]]'
    and position(U&'\2028' in title) = 0
    and position(U&'\2029' in title) = 0
  ),
  constraint games_description_check check (public.is_valid_game_description(description) is true),
  constraint games_game_url_check check (public.is_valid_public_https_url(game_url) is true),
  constraint games_source_url_check check (
    source_url is null or public.is_valid_public_https_url(source_url) is true
  ),
  constraint games_thumbnail_url_check check (
    thumbnail_url is null or public.is_valid_thumbnail_url(thumbnail_url) is true
  )
);

create index games_owner_published_idx on public.games(owner_id, published_at desc);

create trigger games_set_updated_at
before update on public.games
for each row
execute function public.set_updated_at();

alter table public.games enable row level security;
revoke all on table public.games from public, anon, authenticated;
grant select on table public.games to authenticated;

create policy "Owners can read their own games"
on public.games
for select
to authenticated
using (auth.uid() = owner_id);

create or replace function public.publish_game_submission(
  p_challenge_id uuid,
  p_title text,
  p_game_url text,
  p_source_url text,
  p_completed_on date,
  p_description text,
  p_thumbnail_url text
)
returns table (game_slug text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid;
  jam public.challenges%rowtype;
  existing_slug text;
  created_slug text;
  submission_now timestamptz;
  submission_today date;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  select * into jam
  from public.challenges
  where id = p_challenge_id
    and owner_id = current_user_id
    and status = 'finalised'
  for update;

  if not found then
    raise exception 'Jam is not eligible for submission';
  end if;

  submission_now := clock_timestamp();
  submission_today := (submission_now at time zone 'UTC')::date;

  select slug into existing_slug
  from public.games
  where challenge_id = jam.id;

  if existing_slug is not null then
    return query select existing_slug;
    return;
  end if;

  if jam.timer is not null
    and (jam.timer->>'endsAt')::timestamptz > submission_now then
    raise exception 'Timed Jam has not expired';
  end if;

  if p_completed_on is null or p_completed_on > submission_today then
    raise exception 'Completion date cannot be in the future';
  end if;

  if p_completed_on < (
    coalesce(
      (jam.timer->>'startsAt')::timestamptz,
      jam.updated_at
    ) at time zone 'UTC'
  )::date then
    raise exception 'Completion date predates the Jam';
  end if;

  created_slug := 'game-' || encode(gen_random_bytes(12), 'hex');

  insert into public.games (
    challenge_id,
    owner_id,
    slug,
    title,
    game_url,
    source_url,
    completed_on,
    description,
    thumbnail_url
  ) values (
    jam.id,
    current_user_id,
    created_slug,
    btrim(p_title),
    p_game_url,
    nullif(p_source_url, ''),
    p_completed_on,
    btrim(p_description),
    nullif(p_thumbnail_url, '')
  );

  return query select created_slug;
end;
$$;

revoke all on function public.publish_game_submission(uuid, text, text, text, date, text, text)
from public, anon, authenticated;
grant execute on function public.publish_game_submission(uuid, text, text, text, date, text, text)
to authenticated;

create or replace function public.get_public_game(p_slug text)
returns table (
  game_slug text,
  game_title text,
  game_url text,
  source_url text,
  completed_on date,
  description text,
  thumbnail_url text,
  published_at timestamptz,
  jam_slug text,
  jam_title text,
  mode_id text,
  cards jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    game.slug,
    game.title,
    game.game_url,
    game.source_url,
    game.completed_on,
    game.description,
    game.thumbnail_url,
    game.published_at,
    challenge.slug,
    challenge.title,
    challenge.mode_id,
    public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer)
  from public.games as game
  join public.challenges as challenge on challenge.id = game.challenge_id
  where game.slug = p_slug
    and challenge.status = 'finalised'
  limit 1;
$$;

revoke all on function public.get_public_game(text) from public;
grant execute on function public.get_public_game(text) to anon, authenticated;
