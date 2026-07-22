create extension if not exists pgcrypto;

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  mode_id text not null,
  cards jsonb not null default '[]'::jsonb,
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint challenges_status_check check (status in ('draft', 'current', 'archived')),
  constraint challenges_cards_array_check check (jsonb_typeof(cards) = 'array')
);

create index challenges_owner_id_idx on public.challenges(owner_id);
create index challenges_status_idx on public.challenges(status);
create index challenges_slug_idx on public.challenges(slug);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger challenges_set_updated_at
before update on public.challenges
for each row
execute function public.set_updated_at();

create unique index challenges_one_current_per_owner_idx
on public.challenges(owner_id)
where status = 'current';

alter table public.challenges enable row level security;

create policy "Public can read current challenges"
on public.challenges
for select
to anon, authenticated
using (status = 'current');

create policy "Owners can read their own challenges"
on public.challenges
for select
to authenticated
using (auth.uid() = owner_id);

create policy "Owners can create their own challenges"
on public.challenges
for insert
to authenticated
with check (auth.uid() = owner_id);

create policy "Owners can update their own challenges"
on public.challenges
for update
to authenticated
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

create policy "Owners can delete their own challenges"
on public.challenges
for delete
to authenticated
using (auth.uid() = owner_id);

