create or replace function public.is_valid_public_https_url(value text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  authority text;
  hostname text;
  query_string text;
  lower_value text;
begin
  if value is null
    or char_length(value) > 2048
    or value !~ '^https://'
    or value ~ '[[:cntrl:]\\]'
    or position('#' in value) > 0 then
    return false;
  end if;

  authority := substring(value from '^https://([^/?#]+)');
  lower_value := lower(value);

  if authority is null
    or authority = ''
    or authority like '%@%'
    or authority like '%\%%'
    or authority like '%.'
    or authority like '[%' then
    return false;
  end if;

  if authority ~ ':[0-9]+$' then
    if authority !~ ':443$' then
      return false;
    end if;
    authority := regexp_replace(authority, ':443$', '');
  elsif position(':' in authority) > 0 then
    return false;
  end if;

  hostname := lower(authority);

  if position('.' in hostname) = 0
    or hostname like '%..%'
    or hostname like '%.-%'
    or hostname like '%-.%'
    or hostname !~ '^[a-z0-9][a-z0-9.-]*[a-z0-9]$'
    or hostname ~ '^[0-9.]+$'
    or hostname = 'localhost'
    or hostname like '%.localhost'
    or hostname like '%.local' then
    return false;
  end if;

  if position('?' in value) > 0 then
    query_string := split_part(value, '?', 2);

    if query_string like '%\%%'
      or lower_value ~ '[?&](access_token|token|signature|sig|api_key|auth|x-amz-[^=]*|x-goog-[^=]*)=' then
      return false;
    end if;
  end if;

  return true;
exception
  when others then
    return false;
end;
$$;

alter table public.games
  drop constraint games_game_url_check,
  drop constraint games_source_url_check,
  drop constraint games_thumbnail_url_check,
  add constraint games_game_url_check
    check (public.is_valid_public_https_url(game_url) is true),
  add constraint games_source_url_check
    check (source_url is null or public.is_valid_public_https_url(source_url) is true),
  add constraint games_thumbnail_url_check
    check (thumbnail_url is null or public.is_valid_thumbnail_url(thumbnail_url) is true);
