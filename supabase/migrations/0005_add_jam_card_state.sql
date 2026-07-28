alter table public.challenges
add column discarded_cards jsonb not null default '[]'::jsonb,
add constraint challenges_discarded_cards_array_check check (jsonb_typeof(discarded_cards) = 'array');

drop trigger challenges_enforce_card_resources on public.challenges;

create or replace function public.enforce_challenge_card_resources()
returns trigger
language plpgsql
as $$
declare
  old_slot jsonb;
  new_slot jsonb;
  old_id text;
  new_id text;
  slot_position integer;
  removed_count integer := 0;
  added_count integer := 0;
  swapped_count integer := 0;
  removed_id text;
  removed_position integer;
  old_history_length integer;
  new_history_length integer;
begin
  if jsonb_typeof(new.cards) <> 'array' or jsonb_typeof(new.discarded_cards) <> 'array' then
    raise exception 'Jam card state must use arrays';
  end if;

  if tg_op = 'INSERT' then
    if new.rerolls_remaining <> 3 or new.version <> 0 then
      raise exception 'A new Tiny Jam must start with three discards at version zero';
    end if;

    if jsonb_array_length(new.discarded_cards) <> 0 then
      raise exception 'A new Jam cannot have discard history';
    end if;

    if exists (
      select 1
      from jsonb_array_elements(new.cards) as slot(value)
      where slot.value->>'cardId' is null
         or coalesce((slot.value->>'revealed')::boolean, false)
    ) then
      raise exception 'New Jam cards must be occupied and face down';
    end if;

    return new;
  end if;

  if old.status <> 'current' then
    raise exception 'Only a current Jam can be changed';
  end if;

  if new.version <> old.version + 1 then
    raise exception 'A Jam update must increment its version exactly once';
  end if;

  if new.owner_id <> old.owner_id or new.slug <> old.slug or new.mode_id <> old.mode_id then
    raise exception 'Jam identity cannot be changed';
  end if;

  if new.status <> old.status and new.status not in ('finalised', 'archived') then
    raise exception 'Invalid Jam status transition';
  end if;

  if jsonb_array_length(new.cards) <> jsonb_array_length(old.cards) then
    raise exception 'Jam slot count cannot change';
  end if;

  for old_slot in select value from jsonb_array_elements(old.cards)
  loop
    slot_position := (old_slot->>'position')::integer;

    select value into new_slot
    from jsonb_array_elements(new.cards)
    where (value->>'position')::integer = slot_position;

    if new_slot is null then
      raise exception 'Jam slot positions cannot change';
    end if;

    old_id := old_slot->>'cardId';
    new_id := new_slot->>'cardId';

    if old_id is distinct from new_id then
      if old_id is not null and new_id is null then
        removed_count := removed_count + 1;
        removed_id := old_id;
        removed_position := slot_position;

        if coalesce((new_slot->>'revealed')::boolean, false) then
          raise exception 'An empty slot cannot be revealed';
        end if;
      elsif old_id is null and new_id is not null then
        added_count := added_count + 1;

        if coalesce((new_slot->>'revealed')::boolean, false) then
          raise exception 'A replacement card must be face down';
        end if;
      else
        swapped_count := swapped_count + 1;
      end if;
    elsif coalesce((old_slot->>'revealed')::boolean, true)
      and not coalesce((new_slot->>'revealed')::boolean, true) then
      raise exception 'A revealed card cannot be hidden again';
    end if;
  end loop;

  if (
    select count(*) <> count(distinct slot.value->>'cardId')
    from jsonb_array_elements(new.cards) as slot(value)
    where slot.value->>'cardId' is not null
  ) then
    raise exception 'Current Jam cards must be unique';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(new.cards) as current_slot(value)
    join jsonb_array_elements(new.discarded_cards) as discarded(value)
      on current_slot.value->>'cardId' = discarded.value->>'cardId'
    where current_slot.value->>'cardId' is not null
  ) then
    raise exception 'A discarded card cannot return to the same Jam';
  end if;

  old_history_length := jsonb_array_length(old.discarded_cards);
  new_history_length := jsonb_array_length(new.discarded_cards);

  if swapped_count > 0 or removed_count > 1 or added_count > 1 or (removed_count > 0 and added_count > 0) then
    raise exception 'Cards must be discarded and replaced in separate actions';
  elsif removed_count = 1 then
    if new.rerolls_remaining <> old.rerolls_remaining - 1
      or new_history_length <> old_history_length + 1
      or new.discarded_cards - (new_history_length - 1) <> old.discarded_cards
      or new.discarded_cards->(new_history_length - 1)->>'cardId' <> removed_id
      or (new.discarded_cards->(new_history_length - 1)->>'position')::integer <> removed_position then
      raise exception 'Discard history and allowance must match the removed card';
    end if;
  elsif added_count = 1 then
    if new.rerolls_remaining <> old.rerolls_remaining or new.discarded_cards <> old.discarded_cards then
      raise exception 'Dealing a replacement cannot spend another discard';
    end if;
  elsif new.rerolls_remaining <> old.rerolls_remaining or new.discarded_cards <> old.discarded_cards then
    raise exception 'Discard resources changed without a card discard';
  end if;

  return new;
end;
$$;

create trigger challenges_enforce_card_resources
before insert or update on public.challenges
for each row
execute function public.enforce_challenge_card_resources();

drop policy "Public can read public challenges" on public.challenges;

drop policy "Owners can update unfinalised own challenges" on public.challenges;

create policy "Owners can update current own Jams"
on public.challenges
for update
to authenticated
using (auth.uid() = owner_id and status = 'current')
with check (auth.uid() = owner_id and status in ('current', 'finalised', 'archived'));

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
        when slot.value->>'cardId' is null then
          jsonb_build_object(
            'position', slot.value->'position',
            'cardId', null,
            'revealed', false
          )
        when coalesce((slot.value->>'revealed')::boolean, true)
          or (
            jam_status = 'finalised'
            and (
              jam_timer is null
              or (jam_timer->>'startsAt')::timestamptz <= now()
            )
          ) then
          slot.value || jsonb_build_object('revealed', true)
        else
          jsonb_build_object(
            'position', slot.value->'position',
            'cardId', null,
            'revealed', false,
            'concealed', true
          )
      end
      order by (slot.value->>'position')::integer
    ),
    '[]'::jsonb
  )
  from jsonb_array_elements(jam_cards) as slot(value);
$$;

create or replace function public.get_public_jam(p_slug text)
returns table (
  slug text,
  title text,
  cards jsonb,
  timer jsonb,
  status text,
  rerolls_remaining integer,
  version integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    challenge.slug,
    challenge.title,
    public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer),
    challenge.timer,
    challenge.status,
    challenge.rerolls_remaining,
    challenge.version
  from public.challenges as challenge
  where challenge.slug = p_slug
    and challenge.status in ('current', 'finalised')
  limit 1;
$$;

create or replace function public.get_featured_public_jam(p_owner_id uuid)
returns table (
  slug text,
  title text,
  cards jsonb,
  timer jsonb,
  status text,
  rerolls_remaining integer,
  version integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    challenge.slug,
    challenge.title,
    public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer),
    challenge.timer,
    challenge.status,
    challenge.rerolls_remaining,
    challenge.version
  from public.challenges as challenge
  where challenge.owner_id = p_owner_id
    and challenge.status in ('current', 'finalised')
  order by challenge.updated_at desc
  limit 1;
$$;

revoke all on function public.get_public_jam(text) from public;
revoke all on function public.get_featured_public_jam(uuid) from public;
grant execute on function public.get_public_jam(text) to anon, authenticated;
grant execute on function public.get_featured_public_jam(uuid) to anon, authenticated;
