do $$
begin
  if not exists (
    select 1
    from public.card_catalog
    where id = 'time-two-focused-hours'
      and category = 'time'
      and difficulty = 'easy'
      and enabled
  ) then
    raise exception 'Build Jam Time backfill card is unavailable';
  end if;

  if exists (
    select 1
    from public.challenges as challenge
    where challenge.mode_id = 'build-jam'
      and (
        jsonb_array_length(challenge.cards) <> 4
        or challenge.version = 2147483647
        or (
          select array_agg((slot.value->>'position')::integer order by (slot.value->>'position')::integer)
          from jsonb_array_elements(challenge.cards) as slot(value)
        ) <> array[0, 1, 2, 3]
        or exists (
          select 1
          from jsonb_array_elements(challenge.cards) as slot(value)
          where slot.value->>'cardId' = 'time-two-focused-hours'
        )
        or exists (
          select 1
          from jsonb_array_elements(challenge.discarded_cards) as slot(value)
          where slot.value->>'cardId' = 'time-two-focused-hours'
        )
      )
  ) then
    raise exception 'Existing Build Jams cannot be safely upgraded';
  end if;
end;
$$;

alter table public.jam_recipe_slots
  add constraint jam_recipe_slots_max_position_check check (position <= 5);

alter table public.challenges
  add constraint challenges_cards_max_six_check check (
    case
      when jsonb_typeof(cards) = 'array' then jsonb_array_length(cards) <= 6
      else false
    end
  );

insert into public.jam_recipe_slots (recipe_id, position, category, allowed_difficulties)
values ('build-jam', 4, 'time', array['easy']::text[]);

alter table public.challenges disable trigger challenges_a_validate_recipe_shape;
alter table public.challenges disable trigger challenges_enforce_card_resources;
alter table public.challenges disable trigger challenges_set_updated_at;

update public.challenges
set cards = cards || jsonb_build_array(jsonb_build_object(
      'position', 4,
      'cardId', 'time-two-focused-hours',
      'revealed', false
    )),
    version = version + 1
where mode_id = 'build-jam';

alter table public.challenges enable trigger challenges_a_validate_recipe_shape;
alter table public.challenges enable trigger challenges_enforce_card_resources;
alter table public.challenges enable trigger challenges_set_updated_at;

do $$
begin
  if exists (
    select 1
    from public.challenges as challenge
    where challenge.mode_id = 'build-jam'
      and (
        jsonb_array_length(challenge.cards) <> 5
        or not exists (
          select 1
          from jsonb_array_elements(challenge.cards) as slot(value)
          where (slot.value->>'position')::integer = 4
            and slot.value->>'cardId' = 'time-two-focused-hours'
            and not (slot.value->>'revealed')::boolean
        )
      )
  ) then
    raise exception 'Build Jam Time backfill failed';
  end if;
end;
$$;

create function public.assert_valid_jam_recipe(p_recipe_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipe_enabled boolean;
  slot_count integer;
  first_position integer;
  last_position integer;
  time_count integer;
begin
  select recipe.enabled into recipe_enabled
  from public.jam_recipes as recipe
  where recipe.id = p_recipe_id
  for update;

  if recipe_enabled is null or not recipe_enabled then
    return;
  end if;

  select
    count(*),
    min(slot.position),
    max(slot.position),
    count(*) filter (where slot.category = 'time')
  into slot_count, first_position, last_position, time_count
  from public.jam_recipe_slots as slot
  where slot.recipe_id = p_recipe_id;

  if slot_count < 2 or slot_count > 6 then
    raise exception 'An enabled Jam Recipe must contain between 2 and 6 slots';
  end if;

  if first_position <> 0 or last_position <> slot_count - 1 then
    raise exception 'Jam Recipe slots must be contiguous from position zero';
  end if;

  if time_count <> 1 then
    raise exception 'An enabled Jam Recipe must contain exactly one Time slot';
  end if;
end;
$$;

create function public.validate_jam_recipe_slot_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.assert_valid_jam_recipe(old.recipe_id);
  elsif tg_op = 'INSERT' then
    perform public.assert_valid_jam_recipe(new.recipe_id);
  else
    if old.recipe_id <= new.recipe_id then
      perform public.assert_valid_jam_recipe(old.recipe_id);
      if new.recipe_id <> old.recipe_id then
        perform public.assert_valid_jam_recipe(new.recipe_id);
      end if;
    else
      perform public.assert_valid_jam_recipe(new.recipe_id);
      perform public.assert_valid_jam_recipe(old.recipe_id);
    end if;
  end if;

  return null;
end;
$$;

create function public.validate_jam_recipe_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_valid_jam_recipe(new.id);
  return null;
end;
$$;

create constraint trigger jam_recipe_slots_validate_definition
after insert or update or delete on public.jam_recipe_slots
deferrable initially deferred
for each row
execute function public.validate_jam_recipe_slot_change();

create constraint trigger jam_recipes_validate_definition
after insert or update on public.jam_recipes
deferrable initially deferred
for each row
execute function public.validate_jam_recipe_change();

do $$
declare
  recipe_id text;
begin
  for recipe_id in
    select id from public.jam_recipes where enabled order by id
  loop
    perform public.assert_valid_jam_recipe(recipe_id);
  end loop;
end;
$$;

create function public.require_non_time_card_for_finalisation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'current' and new.status = 'finalised' and not exists (
    select 1
    from public.jam_recipe_slots as recipe_slot
    join jsonb_array_elements(new.cards) as card_slot(value)
      on (card_slot.value->>'position')::integer = recipe_slot.position
    where recipe_slot.recipe_id = new.mode_id
      and recipe_slot.category <> 'time'
      and nullif(card_slot.value->>'cardId', '') is not null
  ) then
    raise exception 'A Jam must retain at least one non-Time card before finalisation';
  end if;

  return new;
end;
$$;

create trigger challenges_b_require_non_time_card_for_finalisation
before update on public.challenges
for each row
execute function public.require_non_time_card_for_finalisation();

revoke all on function public.assert_valid_jam_recipe(text)
from public, anon, authenticated;
revoke all on function public.validate_jam_recipe_slot_change()
from public, anon, authenticated;
revoke all on function public.validate_jam_recipe_change()
from public, anon, authenticated;
revoke all on function public.require_non_time_card_for_finalisation()
from public, anon, authenticated;
