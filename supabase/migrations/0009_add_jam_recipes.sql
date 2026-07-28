create table public.jam_recipes (
  id text primary key,
  name text not null,
  description text not null,
  discards_allowed integer not null check (discards_allowed >= 0),
  enabled boolean not null default true,
  display_order integer not null
);

create table public.jam_recipe_slots (
  recipe_id text not null references public.jam_recipes(id) on delete restrict,
  position integer not null check (position >= 0),
  category text not null check (category in ('scope', 'interaction', 'visual', 'structure', 'theme', 'design-lens', 'audio', 'technology', 'time')),
  allowed_difficulties text[] not null check (cardinality(allowed_difficulties) > 0 and allowed_difficulties <@ array['easy', 'medium', 'hard']::text[]),
  primary key (recipe_id, position)
);

revoke all on table public.jam_recipes from public, anon, authenticated;
revoke all on table public.jam_recipe_slots from public, anon, authenticated;

insert into public.jam_recipes (id, name, description, discards_allowed, enabled, display_order) values

  ('tiny-challenge', 'Tiny Jam', 'A small, finishable Jam built from four core decks.', 3, true, 0),
  ('design-jam', 'Design Jam', 'Shape a strong concept through theme, design, and visual constraints.', 3, true, 1),
  ('build-jam', 'Build Jam', 'A systems-focused Jam combining interaction, sound, and technology.', 3, true, 2);

insert into public.jam_recipe_slots (recipe_id, position, category, allowed_difficulties) values

  ('tiny-challenge', 0, 'scope', array['easy']::text[]),
  ('tiny-challenge', 1, 'interaction', array['easy']::text[]),
  ('tiny-challenge', 2, 'visual', array['easy']::text[]),
  ('tiny-challenge', 3, 'time', array['easy']::text[]),
  ('design-jam', 0, 'theme', array['easy']::text[]),
  ('design-jam', 1, 'design-lens', array['easy', 'medium', 'hard']::text[]),
  ('design-jam', 2, 'visual', array['easy']::text[]),
  ('design-jam', 3, 'time', array['easy']::text[]),
  ('build-jam', 0, 'scope', array['easy']::text[]),
  ('build-jam', 1, 'interaction', array['easy']::text[]),
  ('build-jam', 2, 'audio', array['easy']::text[]),
  ('build-jam', 3, 'technology', array['easy', 'medium', 'hard']::text[]);

alter table public.challenges
  drop constraint challenges_rerolls_remaining_max_check,
  add constraint challenges_title_valid_check check (
    title = btrim(title)
    and char_length(title) between 1 and 80
    and title !~ '[[:cntrl:]]'
    and position(U&'\2028' in title) = 0
    and position(U&'\2029' in title) = 0
  ),
  add constraint challenges_recipe_id_fkey
    foreign key (mode_id) references public.jam_recipes(id) on delete restrict not valid;

alter table public.challenges validate constraint challenges_recipe_id_fkey;

drop trigger challenges_validate_tiny_jam_shape on public.challenges;
drop function public.validate_tiny_jam_shape();
drop trigger challenges_validate_card_catalog on public.challenges;
drop function public.validate_jam_card_catalog();

create or replace function public.validate_jam_recipe_shape()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipe_enabled boolean;
  expected_slot_count integer;
  slot jsonb;
  slot_position integer;
  card_id text;
  is_new_card boolean;
begin
  select recipe.enabled into recipe_enabled
  from public.jam_recipes as recipe
  where recipe.id = new.mode_id;

  if recipe_enabled is null or (tg_op = 'INSERT' and not recipe_enabled) then
    raise exception 'Unknown or disabled Jam Recipe';
  end if;

  select count(*) into expected_slot_count
  from public.jam_recipe_slots
  where recipe_id = new.mode_id;

  if jsonb_array_length(new.cards) <> expected_slot_count then
    raise exception 'Jam slots must match the selected Recipe';
  end if;

  if (
    select count(*) <> count(distinct (value->>'position')::integer)
    from jsonb_array_elements(new.cards)
  ) then
    raise exception 'Jam slot positions must be unique';
  end if;

  if exists (
    select recipe_slot.position
    from public.jam_recipe_slots as recipe_slot
    where recipe_slot.recipe_id = new.mode_id
      and not exists (
        select 1
        from jsonb_array_elements(new.cards) as card_slot(value)
        where (card_slot.value->>'position')::integer = recipe_slot.position
      )
  ) then
    raise exception 'Jam slots do not match the selected Recipe';
  end if;

  if (
    select count(*) <> count(distinct value->>'cardId')
    from jsonb_array_elements(new.cards)
    where value->>'cardId' is not null
  ) then
    raise exception 'Jam card IDs must be unique';
  end if;

  for slot in select value from jsonb_array_elements(new.cards)
  loop
    slot_position := (slot->>'position')::integer;
    card_id := slot->>'cardId';

    if card_id is null then
      continue;
    end if;

    if not exists (
      select 1
      from public.jam_recipe_slots as recipe_slot
      join public.card_catalog as catalog
        on catalog.id = card_id
       and catalog.category = recipe_slot.category
       and catalog.difficulty = any(recipe_slot.allowed_difficulties)
      where recipe_slot.recipe_id = new.mode_id
        and recipe_slot.position = slot_position
    ) then
      if tg_op <> 'UPDATE' or not exists (
        select 1
        from jsonb_array_elements(old.cards) as old_slot(value)
        where (old_slot.value->>'position')::integer = slot_position
          and old_slot.value->>'cardId' = card_id
      ) then
        raise exception 'Card does not belong to its Recipe slot';
      end if;
    end if;

    if tg_op = 'INSERT' then
      is_new_card := true;
    else
      select not exists (
        select 1
        from jsonb_array_elements(old.cards) as old_slot(value)
        where old_slot.value->>'cardId' = card_id
      ) into is_new_card;
    end if;

    if is_new_card and not exists (
      select 1 from public.card_catalog as catalog
      where catalog.id = card_id and catalog.enabled
    ) then
      raise exception 'Disabled cards cannot be dealt';
    end if;
  end loop;

  if new.timer is not null and not exists (
    select 1
    from public.jam_recipe_slots as recipe_slot
    join jsonb_array_elements(new.cards) as card_slot(value)
      on (card_slot.value->>'position')::integer = recipe_slot.position
     and card_slot.value->>'cardId' is not null
    where recipe_slot.recipe_id = new.mode_id
      and recipe_slot.category = 'time'
  ) then
    raise exception 'Only a Jam with a dealt Time card can have a timer';
  end if;

  if tg_op = 'INSERT' and new.status <> 'current' then
    raise exception 'A new Jam must be current';
  end if;

  if tg_op = 'UPDATE' then
    if new.title <> old.title then
      raise exception 'A Jam title cannot be changed after dealing';
    end if;

    if new.status <> old.status and (
      new.cards <> old.cards
      or new.discarded_cards <> old.discarded_cards
      or new.rerolls_remaining <> old.rerolls_remaining
    ) then
      raise exception 'Card changes and status changes must use separate actions';
    end if;
  end if;

  return new;
end;
$$;

create trigger challenges_a_validate_recipe_shape
before insert or update on public.challenges
for each row
execute function public.validate_jam_recipe_shape();

create or replace function public.enforce_challenge_card_resources()
returns trigger
language plpgsql
security definer
set search_path = ''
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
  allowed_discards integer;
begin
  if jsonb_typeof(new.cards) <> 'array' or jsonb_typeof(new.discarded_cards) <> 'array' then
    raise exception 'Jam card state must use arrays';
  end if;

  if tg_op = 'INSERT' then
    select recipe.discards_allowed into allowed_discards
    from public.jam_recipes as recipe
    where recipe.id = new.mode_id and recipe.enabled;

    if allowed_discards is null
      or new.rerolls_remaining <> allowed_discards
      or new.version <> 0 then
      raise exception 'A new Jam must use its Recipe discard allowance at version zero';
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

create index challenges_mode_id_idx on public.challenges(mode_id);

revoke all on function public.validate_jam_recipe_shape()
from public, anon, authenticated;
revoke all on function public.enforce_challenge_card_resources()
from public, anon, authenticated;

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
    challenge.mode_id,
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

create function public.get_featured_public_jam(p_owner_id uuid)
returns table (
  slug text,
  title text,
  mode_id text,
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
    challenge.mode_id,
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
