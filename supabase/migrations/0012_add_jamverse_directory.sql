create or replace function public.is_canonical_jam_slot(slot jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(slot) <> 'object' then false
    when not (slot ?& array['position', 'cardId', 'revealed']) then false
    when slot - array['position', 'cardId', 'revealed'] <> '{}'::jsonb then false
    when jsonb_typeof(slot->'position') <> 'number'
      or slot->>'position' !~ '^[0-9]+$' then false
    when (slot->>'position')::numeric > 2147483647 then false
    when jsonb_typeof(slot->'cardId') not in ('string', 'null') then false
    when jsonb_typeof(slot->'revealed') <> 'boolean' then false
    when jsonb_typeof(slot->'cardId') = 'null'
      and slot->'revealed' <> 'false'::jsonb then false
    else true
  end;
$$;

create or replace function public.validate_jam_card_json_shape()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.cards = old.cards then
    return new;
  end if;

  if jsonb_typeof(new.cards) <> 'array' or exists (
    select 1
    from jsonb_array_elements(new.cards) as slot(value)
    where not public.is_canonical_jam_slot(slot.value)
  ) then
    raise exception 'Jam cards must use the canonical slot shape';
  end if;

  return new;
end;
$$;

create trigger challenges_00_validate_card_json_shape
before insert or update on public.challenges
for each row
execute function public.validate_jam_card_json_shape();

create or replace function public.sanitise_public_jam_cards(
  jam_cards jsonb,
  jam_status text,
  jam_timer jsonb
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      case
        when public.is_canonical_jam_slot(slot.value)
          and jsonb_typeof(slot.value->'cardId') = 'null' then
          jsonb_build_object(
            'position', slot.value->'position',
            'cardId', null,
            'revealed', false
          )
        when public.is_canonical_jam_slot(slot.value)
          and jsonb_typeof(slot.value->'cardId') = 'string'
          and (
            (slot.value->>'revealed')::boolean
            or (
              jam_status = 'finalised'
              and (
                jam_timer is null
                or (jam_timer->>'startsAt')::timestamptz <= now()
              )
            )
          ) then
          jsonb_build_object(
            'position', slot.value->'position',
            'cardId', slot.value->'cardId',
            'revealed', true
          )
        else
          jsonb_build_object(
            'position', case
              when public.is_canonical_jam_slot(slot.value)
              then slot.value->'position'
              else null
            end,
            'cardId', null,
            'revealed', false,
            'concealed', true
          )
      end
      order by case
        when public.is_canonical_jam_slot(slot.value)
        then (slot.value->>'position')::numeric
        else 2147483648
      end
    ),
    '[]'::jsonb
  )
  from jsonb_array_elements(
    case when jsonb_typeof(jam_cards) = 'array' then jam_cards else '[]'::jsonb end
  ) as slot(value);
$$;

create table public.jamverse_publications (
  challenge_id uuid primary key,
  owner_id uuid not null,
  listed_at timestamptz not null default now(),
  unlisted_at timestamptz,
  include_game boolean not null default true,
  moderation_status text not null default 'visible',
  constraint jamverse_publications_challenge_owner_fkey
    foreign key (challenge_id, owner_id)
    references public.challenges(id, owner_id)
    on delete cascade,
  constraint jamverse_publications_moderation_check
    check (moderation_status in ('visible', 'blocked'))
);

create index jamverse_publications_directory_idx
on public.jamverse_publications(listed_at desc, challenge_id)
where unlisted_at is null and moderation_status = 'visible';

alter table public.jamverse_publications enable row level security;
revoke all on table public.jamverse_publications from public, anon, authenticated;
grant select on table public.jamverse_publications to authenticated;

create policy "Owners can read their own Jamverse publication"
on public.jamverse_publications
for select
to authenticated
using (auth.uid() = owner_id);

create or replace function public.finalise_current_jam(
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
  current_user_id uuid;
  jam public.challenges%rowtype;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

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

  if not found then
    raise exception 'Jam cannot be finalised';
  end if;

  update public.challenges as challenge
  set status = 'finalised',
      timer = p_timer,
      version = challenge.version + 1
  where challenge.id = jam.id
  returning challenge.* into jam;

  if p_publish_to_jamverse then
    insert into public.jamverse_publications (challenge_id, owner_id, include_game)
    values (jam.id, current_user_id, true);
  end if;

  return query select
    jam.id,
    jam.slug,
    jam.title,
    jam.mode_id,
    jam.cards,
    jam.discarded_cards,
    jam.timer,
    jam.status,
    jam.rerolls_remaining,
    jam.version;
end;
$$;

revoke all on function public.finalise_current_jam(uuid, integer, jsonb, boolean)
from public, anon, authenticated;
grant execute on function public.finalise_current_jam(uuid, integer, jsonb, boolean)
to authenticated;

create or replace function public.set_jamverse_listing(
  p_challenge_id uuid,
  p_listed boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid;
  jam_owner_id uuid;
begin
  current_user_id := auth.uid();

  if current_user_id is null or p_listed is null then
    raise exception 'Invalid listing request';
  end if;

  select challenge.owner_id into jam_owner_id
  from public.challenges as challenge
  where challenge.id = p_challenge_id
    and challenge.owner_id = current_user_id
    and challenge.status = 'finalised'
  for update;

  if not found then
    raise exception 'Jam cannot be listed';
  end if;

  if p_listed and exists (
    select 1
    from public.jamverse_publications as publication
    where publication.challenge_id = p_challenge_id
      and publication.owner_id = current_user_id
      and publication.moderation_status = 'blocked'
  ) then
    return 'blocked';
  end if;

  if p_listed then
    insert into public.jamverse_publications (
      challenge_id,
      owner_id,
      include_game,
      unlisted_at
    ) values (
      p_challenge_id,
      current_user_id,
      true,
      null
    )
    on conflict (challenge_id) do update
    set unlisted_at = null
    where public.jamverse_publications.owner_id = current_user_id
      and public.jamverse_publications.moderation_status = 'visible';
  else
    update public.jamverse_publications as publication
    set unlisted_at = coalesce(publication.unlisted_at, clock_timestamp())
    where publication.challenge_id = p_challenge_id
      and publication.owner_id = current_user_id;
  end if;

  return case when exists (
    select 1
    from public.jamverse_publications as publication
    where publication.challenge_id = p_challenge_id
      and publication.owner_id = current_user_id
      and publication.unlisted_at is null
      and publication.moderation_status = 'visible'
  ) then 'listed' else 'unlisted' end;
end;
$$;

revoke all on function public.set_jamverse_listing(uuid, boolean)
from public, anon, authenticated;
grant execute on function public.set_jamverse_listing(uuid, boolean)
to authenticated;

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
        when game.id is not null and publication.include_game then 'completed'
        when challenge.timer is not null
          and (challenge.timer->>'startsAt')::timestamptz > directory_now then 'upcoming'
        when challenge.timer is not null
          and (challenge.timer->>'endsAt')::timestamptz <= directory_now then 'expired'
        else 'active'
      end as result_state
    from public.jamverse_publications as publication
    join public.challenges as challenge on challenge.id = publication.challenge_id
    left join public.games as game
      on game.challenge_id = challenge.id
      and publication.include_game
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
      when 'active' then 1
      when 'upcoming' then 2
      when 'completed' then 3
      else 4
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
  limit p_limit
  offset p_offset;
end;
$$;

revoke all on function public.get_public_jamverse_directory(text, text, integer, integer)
from public, anon, authenticated;
grant execute on function public.get_public_jamverse_directory(text, text, integer, integer)
to anon, authenticated;

create or replace function public.get_public_jamverse_boundary(
  p_state text,
  p_mode_id text
)
returns table (
  evaluated_at timestamptz,
  next_boundary_at timestamptz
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

  return query
  with classified as (
    select
      challenge.timer,
      case
        when game.id is not null and publication.include_game then 'completed'
        when challenge.timer is not null
          and (challenge.timer->>'startsAt')::timestamptz > directory_now then 'upcoming'
        when challenge.timer is not null
          and (challenge.timer->>'endsAt')::timestamptz <= directory_now then 'expired'
        else 'active'
      end as result_state
    from public.jamverse_publications as publication
    join public.challenges as challenge on challenge.id = publication.challenge_id
    left join public.games as game
      on game.challenge_id = challenge.id
      and publication.include_game
    where publication.unlisted_at is null
      and publication.moderation_status = 'visible'
      and challenge.status = 'finalised'
      and (p_mode_id is null or challenge.mode_id = p_mode_id)
  )
  select directory_now, min(candidate.boundary_at)
  from classified
  cross join lateral (
    values
      (case
        when classified.result_state = 'upcoming'
          and (p_state is null or p_state in ('upcoming', 'active'))
        then (classified.timer->>'startsAt')::timestamptz
      end),
      (case
        when classified.result_state = 'active'
          and classified.timer is not null
          and (p_state is null or p_state in ('active', 'expired'))
        then (classified.timer->>'endsAt')::timestamptz
      end)
  ) as candidate(boundary_at)
  where candidate.boundary_at > directory_now;
end;
$$;

revoke all on function public.get_public_jamverse_boundary(text, text)
from public, anon, authenticated;
grant execute on function public.get_public_jamverse_boundary(text, text)
to anon, authenticated;

revoke all on function public.validate_jam_card_json_shape()
from public, anon, authenticated;
revoke all on function public.is_canonical_jam_slot(jsonb)
from public, anon, authenticated;
