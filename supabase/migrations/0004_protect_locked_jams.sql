alter table public.challenges
add column version integer not null default 0,
add constraint challenges_version_check check (version >= 0),
add constraint challenges_rerolls_remaining_max_check check (rerolls_remaining <= 3);

create or replace function public.enforce_challenge_card_resources()
returns trigger
language plpgsql
as $$
declare
  old_card_ids jsonb;
  new_card_ids jsonb;
begin
  if tg_op = 'INSERT' then
    if new.rerolls_remaining <> 3 then
      raise exception 'A new Tiny Jam must start with three re-deals';
    end if;

    if new.version <> 0 then
      raise exception 'A new Jam must start at version zero';
    end if;

    return new;
  end if;

  if new.version <> old.version + 1 then
    raise exception 'A Jam update must increment its version exactly once';
  end if;

  old_card_ids := jsonb_path_query_array(old.cards, '$[*].cardId');
  new_card_ids := jsonb_path_query_array(new.cards, '$[*].cardId');

  if new_card_ids <> old_card_ids then
    if new.rerolls_remaining <> old.rerolls_remaining - 1 then
      raise exception 'Changing dealt cards must spend exactly one re-deal';
    end if;
  elsif new.rerolls_remaining <> old.rerolls_remaining then
    raise exception 'Re-deals can only be spent when dealt cards change';
  end if;

  return new;
end;
$$;

create trigger challenges_enforce_card_resources
before insert or update on public.challenges
for each row
execute function public.enforce_challenge_card_resources();

drop policy "Owners can delete their own challenges" on public.challenges;

create policy "Owners can delete unlocked own challenges"
on public.challenges
for delete
to authenticated
using (auth.uid() = owner_id and status <> 'finalised');
