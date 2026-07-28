create or replace function public.validate_tiny_jam_shape()
returns trigger
language plpgsql
as $$
declare
  slot jsonb;
  slot_position integer;
  card_id text;
  expected_prefix text;
begin
  if new.mode_id <> 'tiny-challenge' then
    raise exception 'Unknown Jam recipe';
  end if;

  if jsonb_array_length(new.cards) <> 4 then
    raise exception 'Tiny Jam must contain exactly four slots';
  end if;

  if (
    select count(*) <> count(distinct (value->>'position')::integer)
    from jsonb_array_elements(new.cards)
  ) then
    raise exception 'Jam slot positions must be unique';
  end if;

  if exists (
    select required.position
    from generate_series(0, 3) as required(position)
    where not exists (
      select 1
      from jsonb_array_elements(new.cards) as slot(value)
      where (slot.value->>'position')::integer = required.position
    )
  ) then
    raise exception 'Tiny Jam requires slot positions zero through three';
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
    expected_prefix := case slot_position
      when 0 then 'scope-'
      when 1 then 'interaction-'
      when 2 then 'visual-'
      when 3 then 'time-'
    end;

    if card_id is not null and card_id not like expected_prefix || '%' then
      raise exception 'Card does not belong to its Tiny Jam slot';
    end if;
  end loop;

  if tg_op = 'INSERT' and new.status <> 'current' then
    raise exception 'A new Jam must be current';
  end if;

  if tg_op = 'UPDATE' and new.status <> old.status and (
    new.cards <> old.cards
    or new.discarded_cards <> old.discarded_cards
    or new.rerolls_remaining <> old.rerolls_remaining
  ) then
    raise exception 'Card changes and status changes must use separate actions';
  end if;

  return new;
end;
$$;

create trigger challenges_validate_tiny_jam_shape
before insert or update on public.challenges
for each row
execute function public.validate_tiny_jam_shape();

drop policy "Owners can delete unlocked own challenges" on public.challenges;

revoke all on function public.sanitise_public_jam_cards(jsonb, text, jsonb)
from public, anon, authenticated;
