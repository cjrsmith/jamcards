create table public.card_catalog (
  id text primary key,
  category text not null,
  difficulty text not null,
  enabled boolean not null
);

revoke all on table public.card_catalog from public, anon, authenticated;

insert into public.card_catalog (id, category, difficulty, enabled) values
  ('scope-one-screen-only', 'scope', 'easy', true),
  ('scope-one-core-mechanic', 'scope', 'easy', true),
  ('scope-one-enemy-or-hazard-type', 'scope', 'easy', true),
  ('scope-one-objective-only', 'scope', 'easy', true),
  ('scope-five-minute-run', 'scope', 'easy', true),
  ('scope-no-permanent-progression', 'scope', 'easy', true),
  ('scope-two-minute-run', 'scope', 'easy', true),
  ('scope-no-menus', 'scope', 'easy', true),
  ('interaction-one-input-only', 'interaction', 'easy', true),
  ('interaction-two-inputs-maximum', 'interaction', 'easy', true),
  ('interaction-mouse-only', 'interaction', 'easy', true),
  ('interaction-keyboard-only', 'interaction', 'easy', true),
  ('interaction-hold-and-release', 'interaction', 'easy', true),
  ('interaction-no-direct-movement-control', 'interaction', 'easy', true),
  ('interaction-click-only', 'interaction', 'easy', true),
  ('interaction-arrow-keys-only', 'interaction', 'easy', true),
  ('interaction-wasd-only', 'interaction', 'easy', true),
  ('interaction-microphone-input', 'interaction', 'hard', false),
  ('interaction-controller-triggers-only', 'interaction', 'hard', false),
  ('visual-monochrome-palette', 'visual', 'easy', true),
  ('visual-three-colours-maximum', 'visual', 'easy', true),
  ('visual-geometric-shapes-only', 'visual', 'easy', true),
  ('visual-silhouettes-only', 'visual', 'easy', true),
  ('visual-one-tile-size', 'visual', 'easy', true),
  ('visual-four-animation-frames', 'visual', 'easy', true),
  ('visual-circles-only', 'visual', 'easy', true),
  ('visual-hand-drawn-art-only', 'visual', 'medium', false),
  ('visual-black-and-white-interface', 'visual', 'easy', true),
  ('visual-pixel-art-under-32', 'visual', 'medium', false),
  ('structure-no-win-state', 'structure', 'medium', true),
  ('structure-restart-on-death', 'structure', 'easy', true),
  ('design-lens-no-failure-state', 'design-lens', 'medium', true),
  ('design-lens-learn-through-play', 'design-lens', 'medium', true),
  ('design-lens-subvert-known-mechanic', 'design-lens', 'medium', true),
  ('design-lens-prioritise-feel', 'design-lens', 'easy', true),
  ('design-lens-reward-experimentation', 'design-lens', 'medium', true),
  ('design-lens-simple-metaphor', 'design-lens', 'easy', true),
  ('audio-success-failure-only', 'audio', 'easy', true),
  ('audio-reuse-effects-creatively', 'audio', 'easy', true),
  ('audio-one-ambient-loop', 'audio', 'easy', true),
  ('audio-no-background-music', 'audio', 'easy', true),
  ('audio-free-assets-only', 'audio', 'easy', true),
  ('audio-playable-on-mute', 'audio', 'easy', true),
  ('technology-simple-engine', 'technology', 'medium', true),
  ('technology-three-libraries-maximum', 'technology', 'easy', true),
  ('technology-mobile-compatible', 'technology', 'hard', false),
  ('technology-browser-playable', 'technology', 'medium', true),
  ('technology-javascript-only', 'technology', 'medium', true),
  ('theme-isolation', 'theme', 'easy', true),
  ('theme-small-world', 'theme', 'easy', true),
  ('theme-growth', 'theme', 'easy', true),
  ('theme-echoes', 'theme', 'easy', true),
  ('theme-balance', 'theme', 'easy', true),
  ('theme-lost-and-found', 'theme', 'easy', true),
  ('time-one-focused-hour', 'time', 'hard', false),
  ('time-two-focused-hours', 'time', 'easy', true),
  ('time-three-focused-hours', 'time', 'easy', true),
  ('time-four-focused-hours', 'time', 'easy', true),
  ('time-six-focused-hours', 'time', 'easy', true),
  ('time-eight-focused-hours', 'time', 'easy', true),
  ('time-twelve-focused-hours', 'time', 'easy', true),
  ('time-one-weekend', 'time', 'easy', true),
  ('time-twenty-four-focused-hours', 'time', 'medium', false),
  ('time-forty-eight-focused-hours', 'time', 'hard', false),
  ('time-one-week', 'time', 'medium', false),
  ('time-two-weeks', 'time', 'hard', false);

create or replace function public.validate_jam_card_catalog()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  slot jsonb;
  card_id text;
  slot_position integer;
  expected_category text;
  is_new_card boolean;
begin
  for slot in select value from jsonb_array_elements(new.cards)
  loop
    card_id := slot->>'cardId';

    if card_id is null then
      continue;
    end if;

    slot_position := (slot->>'position')::integer;
    expected_category := case slot_position
      when 0 then 'scope'
      when 1 then 'interaction'
      when 2 then 'visual'
      when 3 then 'time'
    end;

    if not exists (
      select 1
      from public.card_catalog as catalog
      where catalog.id = card_id
        and catalog.category = expected_category
    ) then
      raise exception 'Unknown card or invalid card category';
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
      select 1
      from public.card_catalog as catalog
      where catalog.id = card_id
        and catalog.enabled
    ) then
      raise exception 'Disabled cards cannot be dealt';
    end if;
  end loop;

  return new;
end;
$$;

create trigger challenges_validate_card_catalog
before insert or update on public.challenges
for each row
execute function public.validate_jam_card_catalog();

create or replace function public.is_valid_challenge_timer(timer jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  starts_at timestamptz;
  ends_at timestamptz;
  duration_hours numeric;
begin
  if timer is null then
    return true;
  end if;

  if jsonb_typeof(timer) <> 'object' then
    return false;
  end if;

  starts_at := (timer->>'startsAt')::timestamptz;
  ends_at := (timer->>'endsAt')::timestamptz;
  duration_hours := (timer->>'durationHours')::numeric;

  return duration_hours > 0
    and ends_at > starts_at
    and abs(extract(epoch from (ends_at - starts_at)) - duration_hours * 3600) < 1;
exception
  when others then
    return false;
end;
$$;

alter table public.challenges
add constraint challenges_timer_valid_check check (public.is_valid_challenge_timer(timer));

revoke all on function public.is_valid_challenge_timer(jsonb)
from public, anon, authenticated;
