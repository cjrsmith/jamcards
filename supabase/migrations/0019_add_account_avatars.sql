create table public.account_profiles (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  avatar_path text,
  avatar_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint account_profiles_avatar_state_check check (
    (avatar_path is null and avatar_updated_at is null)
    or (
      avatar_path in (owner_id::text || '/avatar-a.webp', owner_id::text || '/avatar-b.webp')
      and avatar_updated_at is not null
    )
  )
);

create trigger account_profiles_set_updated_at
before update on public.account_profiles
for each row execute function public.set_updated_at();

alter table public.account_profiles enable row level security;
revoke all on table public.account_profiles from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('account-avatars', 'account-avatars', false, 2097152, array['image/webp']);

create or replace function public.is_my_inactive_account_avatar_path(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    auth.uid() is not null
    and p_name in (
      auth.uid()::text || '/avatar-a.webp',
      auth.uid()::text || '/avatar-b.webp'
    )
    and not exists (
      select 1
      from public.account_profiles as profile
      where profile.owner_id = auth.uid()
        and profile.avatar_path = p_name
    ),
    false
  );
$$;

revoke all on function public.is_my_inactive_account_avatar_path(text)
from public, anon, authenticated;
grant execute on function public.is_my_inactive_account_avatar_path(text)
to authenticated;

create policy "account avatar owners can read"
on storage.objects for select to authenticated
using (bucket_id = 'account-avatars' and name in (auth.uid()::text || '/avatar-a.webp', auth.uid()::text || '/avatar-b.webp'));

create policy "account avatar owners can insert inactive slot"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'account-avatars'
  and (select public.is_my_inactive_account_avatar_path(name))
);

create policy "account avatar owners can update inactive slot"
on storage.objects for update to authenticated
using (
  bucket_id = 'account-avatars'
  and (select public.is_my_inactive_account_avatar_path(name))
)
with check (
  bucket_id = 'account-avatars'
  and (select public.is_my_inactive_account_avatar_path(name))
);

create or replace function public.get_my_account_profile()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'avatar_path', profile.avatar_path,
    'avatar_updated_at', profile.avatar_updated_at
  )
  from public.account_profiles as profile
  where profile.owner_id = auth.uid();
$$;

create or replace function public.set_my_account_avatar(p_avatar_path text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  allowed_path_a text;
  allowed_path_b text;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;
  allowed_path_a := current_user_id::text || '/avatar-a.webp';
  allowed_path_b := current_user_id::text || '/avatar-b.webp';
  if p_avatar_path is not null and p_avatar_path not in (allowed_path_a, allowed_path_b) then
    raise exception 'Invalid account avatar path';
  end if;
  if p_avatar_path is not null and not exists (
    select 1 from storage.objects as object
    where object.bucket_id = 'account-avatars' and object.name = p_avatar_path
  ) then
    raise exception 'Account avatar object does not exist';
  end if;
  insert into public.account_profiles (owner_id, avatar_path, avatar_updated_at)
  values (current_user_id, p_avatar_path, case when p_avatar_path is null then null else statement_timestamp() end)
  on conflict (owner_id) do update
  set avatar_path = excluded.avatar_path,
      avatar_updated_at = excluded.avatar_updated_at;
  return public.get_my_account_profile();
end;
$$;

revoke all on function public.get_my_account_profile() from public, anon, authenticated;
revoke all on function public.set_my_account_avatar(text) from public, anon, authenticated;
grant execute on function public.get_my_account_profile() to authenticated;
grant execute on function public.set_my_account_avatar(text) to authenticated;
