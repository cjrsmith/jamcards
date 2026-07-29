create table public.creator_handles (
  handle text primary key,
  owner_id uuid references auth.users(id) on delete set null,
  claimed_at timestamptz not null default now(),
  constraint creator_handles_handle_owner_unique unique (handle, owner_id),
  constraint creator_handles_format_check check (
    handle = lower(handle)
    and char_length(handle) between 3 and 30
    and handle ~ '^[a-z][a-z0-9-]*[a-z0-9]$'
    and position('--' in handle) = 0
  )
);

create table public.creator_profiles (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique,
  display_name text not null,
  bio text,
  published_at timestamptz,
  unpublished_at timestamptz,
  moderation_status text not null default 'visible',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint creator_profiles_handle_owner_fkey
    foreign key (handle, owner_id)
    references public.creator_handles(handle, owner_id)
    on delete restrict,
  constraint creator_profiles_display_name_check check (
    display_name = btrim(display_name)
    and char_length(display_name) between 1 and 60
    and display_name !~ '[[:cntrl:]]'
    and position(U&'\2028' in display_name) = 0
    and position(U&'\2029' in display_name) = 0
    and position(U&'\202A' in display_name) = 0
    and position(U&'\202B' in display_name) = 0
    and position(U&'\202C' in display_name) = 0
    and position(U&'\202D' in display_name) = 0
    and position(U&'\202E' in display_name) = 0
    and position(U&'\2066' in display_name) = 0
    and position(U&'\2067' in display_name) = 0
    and position(U&'\2068' in display_name) = 0
    and position(U&'\2069' in display_name) = 0
  ),
  constraint creator_profiles_bio_check check (
    bio is null or (
      bio = btrim(bio)
      and char_length(bio) between 1 and 280
      and replace(replace(bio, E'\n', ''), E'\t', '') !~ '[[:cntrl:]]'
      and position(U&'\2028' in bio) = 0
      and position(U&'\2029' in bio) = 0
      and position(U&'\202A' in bio) = 0
      and position(U&'\202B' in bio) = 0
      and position(U&'\202C' in bio) = 0
      and position(U&'\202D' in bio) = 0
      and position(U&'\202E' in bio) = 0
      and position(U&'\2066' in bio) = 0
      and position(U&'\2067' in bio) = 0
      and position(U&'\2068' in bio) = 0
      and position(U&'\2069' in bio) = 0
    )
  ),
  constraint creator_profiles_moderation_check
    check (moderation_status in ('visible', 'blocked')),
  constraint creator_profiles_publication_check check (
    unpublished_at is null
    or (published_at is not null and unpublished_at >= published_at)
  )
);

create index creator_profiles_effective_idx
on public.creator_profiles(handle)
where published_at is not null
  and unpublished_at is null
  and moderation_status = 'visible';

create index jamverse_publications_owner_effective_idx
on public.jamverse_publications(owner_id, listed_at desc, challenge_id)
where unlisted_at is null and moderation_status = 'visible';

create trigger creator_profiles_set_updated_at
before update on public.creator_profiles
for each row
execute function public.set_updated_at();

alter table public.creator_handles enable row level security;
alter table public.creator_profiles enable row level security;
revoke all on table public.creator_handles from public, anon, authenticated;
revoke all on table public.creator_profiles from public, anon, authenticated;

create or replace function public.get_my_creator_profile()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'handle', profile.handle,
    'display_name', profile.display_name,
    'bio', profile.bio,
    'published_at', profile.published_at,
    'unpublished_at', profile.unpublished_at,
    'moderation_status', profile.moderation_status,
    'handle_locked', profile.published_at is not null
  )
  from public.creator_profiles as profile
  where profile.owner_id = auth.uid();
$$;

create or replace function public.save_creator_profile(
  p_handle text,
  p_display_name text,
  p_bio text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  existing_profile public.creator_profiles%rowtype;
  normalized_bio text := nullif(p_bio, '');
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_handle is null
    or char_length(p_handle) not between 3 and 30
    or p_handle <> lower(p_handle)
    or p_handle !~ '^[a-z][a-z0-9-]*[a-z0-9]$'
    or position('--' in p_handle) > 0
    or p_handle in (
      'admin', 'api', 'auth', 'creator', 'creators', 'game', 'games',
      'jam', 'jams', 'jamcards', 'jamverse', 'owner', 'profile',
      'settings', 'shelf', 'signin', 'signup', 'support'
    ) then
    raise exception using errcode = 'P2001', message = 'Invalid or unavailable creator handle';
  end if;

  if p_display_name is null or p_bio is null then
    raise exception 'Invalid creator profile';
  end if;

  select profile.* into existing_profile
  from public.creator_profiles as profile
  where profile.owner_id = current_user_id
  for update;

  if not found then
    insert into public.creator_handles (handle, owner_id)
    values (p_handle, current_user_id);

    insert into public.creator_profiles (owner_id, handle, display_name, bio)
    values (current_user_id, p_handle, p_display_name, normalized_bio);
  else
    if existing_profile.handle <> p_handle then
      if existing_profile.published_at is not null then
        raise exception using errcode = 'P2001', message = 'A published creator handle cannot be changed';
      end if;

      insert into public.creator_handles (handle, owner_id)
      values (p_handle, current_user_id);

      update public.creator_profiles as profile
      set handle = p_handle,
          display_name = p_display_name,
          bio = normalized_bio
      where profile.owner_id = current_user_id;

      delete from public.creator_handles as handle_record
      where handle_record.handle = existing_profile.handle
        and handle_record.owner_id = current_user_id;
    else
      update public.creator_profiles as profile
      set display_name = p_display_name,
          bio = normalized_bio
      where profile.owner_id = current_user_id;
    end if;
  end if;

  return public.get_my_creator_profile();
exception
  when unique_violation then
    raise exception using errcode = 'P2001', message = 'Invalid or unavailable creator handle';
end;
$$;

create or replace function public.set_creator_profile_publication(p_published boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  profile public.creator_profiles%rowtype;
begin
  if current_user_id is null or p_published is null then
    raise exception 'Invalid profile publication request';
  end if;

  select creator.* into profile
  from public.creator_profiles as creator
  where creator.owner_id = current_user_id
  for update;

  if not found then
    raise exception 'Create a creator profile first';
  end if;

  if p_published and profile.moderation_status <> 'visible' then
    raise exception 'This creator profile cannot be published';
  end if;

  update public.creator_profiles as creator
  set published_at = case
        when p_published then coalesce(creator.published_at, statement_timestamp())
        else creator.published_at
      end,
      unpublished_at = case
        when p_published then null
        when creator.published_at is not null then statement_timestamp()
        else null
      end
  where creator.owner_id = current_user_id;

  return public.get_my_creator_profile();
end;
$$;

revoke all on function public.get_my_creator_profile() from public, anon, authenticated;
revoke all on function public.save_creator_profile(text, text, text) from public, anon, authenticated;
revoke all on function public.set_creator_profile_publication(boolean) from public, anon, authenticated;
grant execute on function public.get_my_creator_profile() to authenticated;
grant execute on function public.save_creator_profile(text, text, text) to authenticated;
grant execute on function public.set_creator_profile_publication(boolean) to authenticated;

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

  if not found then
    return null;
  end if;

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
        when game.id is not null and publication.include_game then 'completed'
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
    limit p_jam_limit + 1
    offset p_jam_offset
  ),
  current_jams as (
    select coalesce(
      jsonb_agg(
        to_jsonb(jam_row) - array['state_rank', 'state_time', 'sort_listed_at', 'sort_id']
        order by jam_row.state_rank, jam_row.state_time nulls last, jam_row.sort_listed_at desc, jam_row.sort_id
      ),
      '[]'::jsonb
    ) as value
    from (
      select *
      from current_jam_candidates
      order by state_rank, state_time nulls last, sort_listed_at desc, sort_id
      limit p_jam_limit
    ) as jam_row
  ),
  current_jams_page as (
    select count(*) > p_jam_limit as has_more
    from current_jam_candidates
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
    limit p_game_limit + 1
    offset p_game_offset
  ),
  completed_games as (
    select coalesce(
      jsonb_agg(
        to_jsonb(game_row) - 'sort_id'
        order by game_row.game_published_at desc, game_row.sort_id
      ),
      '[]'::jsonb
    ) as value
    from (
      select *
      from completed_game_candidates
      order by game_published_at desc, sort_id
      limit p_game_limit
    ) as game_row
  ),
  completed_games_page as (
    select count(*) > p_game_limit as has_more
    from completed_game_candidates
  ),
  boundary as (
    select min(candidate.boundary_at) as value
    from listed
    cross join lateral (
      values
        (case when listed.directory_state = 'upcoming' then (listed.timer->>'startsAt')::timestamptz end),
        (case when listed.directory_state = 'active' and listed.timer is not null then (listed.timer->>'endsAt')::timestamptz end)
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

revoke all on function public.get_public_creator_page(text, integer, integer, integer, integer)
from public, anon, authenticated;
grant execute on function public.get_public_creator_page(text, integer, integer, integer, integer)
to anon, authenticated;

create or replace function public.get_public_jamverse_page(
  p_state text,
  p_mode_id text,
  p_limit integer,
  p_offset integer
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with directory_entries as (
    select coalesce(
      jsonb_agg(
        (
          to_jsonb(directory_entry) - 'ordinality'
        ) || jsonb_build_object(
          'creator', case
            when profile.owner_id is not null then jsonb_build_object(
              'handle', profile.handle,
              'display_name', profile.display_name
            )
            else null
          end
        )
        order by directory_entry.ordinality
      ),
      '[]'::jsonb
    ) as entries
    from public.get_public_jamverse_directory(
      p_state,
      p_mode_id,
      p_limit,
      p_offset
    ) with ordinality as directory_entry
    join public.challenges as challenge on challenge.slug = directory_entry.jam_slug
    left join public.creator_profiles as profile
      on profile.owner_id = challenge.owner_id
      and profile.published_at is not null
      and profile.unpublished_at is null
      and profile.moderation_status = 'visible'
  ),
  boundary as (
    select evaluated_at, next_boundary_at
    from public.get_public_jamverse_boundary(p_state, p_mode_id)
  )
  select jsonb_build_object(
    'entries', directory_entries.entries,
    'evaluated_at', boundary.evaluated_at,
    'next_boundary_at', boundary.next_boundary_at
  )
  from directory_entries
  cross join boundary;
$$;

revoke all on function public.get_public_jamverse_page(text, text, integer, integer)
from public, anon, authenticated;
grant execute on function public.get_public_jamverse_page(text, text, integer, integer)
to anon, authenticated;
