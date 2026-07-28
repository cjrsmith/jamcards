alter table public.challenges
add column rerolls_remaining integer not null default 3,
add constraint challenges_rerolls_remaining_check check (rerolls_remaining >= 0);

alter table public.challenges
  drop constraint challenges_status_check,
  add constraint challenges_status_check check (status in ('draft', 'current', 'finalised', 'archived'));

drop policy "Public can read current challenges" on public.challenges;

create policy "Public can read public challenges"
on public.challenges
for select
to anon, authenticated
using (status in ('current', 'finalised'));


drop policy "Owners can update their own challenges" on public.challenges;

create policy "Owners can update unfinalised own challenges"
on public.challenges
for update
to authenticated
using (auth.uid() = owner_id and status <> 'finalised')
with check (auth.uid() = owner_id);
