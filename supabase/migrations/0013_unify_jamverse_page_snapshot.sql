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
                or (jam_timer->>'startsAt')::timestamptz <= statement_timestamp()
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
        to_jsonb(directory_entry) - 'ordinality'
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
