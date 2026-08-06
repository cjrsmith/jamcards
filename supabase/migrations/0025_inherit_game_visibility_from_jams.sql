create or replace function public.get_public_game_page(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare result jsonb;
begin
  if p_slug like 'game-%' then
    select jsonb_build_object(
      'game_kind', 'host', 'game_slug', game.slug, 'game_title', game.title,
      'game_url', game.game_url, 'source_url', game.source_url,
      'completed_on', game.completed_on, 'description', game.description,
      'thumbnail_url', game.thumbnail_url, 'published_at', game.published_at,
      'jam_slug', challenge.slug, 'jam_title', challenge.title,
      'mode_id', challenge.mode_id,
      'cards', public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer),
      'creator', case when profile.owner_id is null then null else jsonb_build_object(
        'handle', profile.handle, 'display_name', profile.display_name
      ) end
    ) into result
    from public.games as game
    join public.challenges as challenge on challenge.id = game.challenge_id
      and challenge.status = 'finalised'
    left join public.jamverse_publications as publication
      on publication.challenge_id = challenge.id
      and publication.unlisted_at is null
      and publication.moderation_status = 'visible'
    left join public.creator_profiles as profile on profile.owner_id = game.owner_id
      and publication.challenge_id is not null
      and profile.published_at is not null
      and profile.unpublished_at is null
      and profile.moderation_status = 'visible'
    where game.slug = p_slug
      and (game.owner_id = auth.uid() or publication.challenge_id is not null);
  elsif p_slug like 'outcome-%' then
    select jsonb_build_object(
      'game_kind', 'participant', 'game_slug', outcome.slug, 'game_title', outcome.title,
      'game_url', outcome.game_url, 'source_url', outcome.source_url,
      'completed_on', outcome.completed_on, 'description', outcome.description,
      'thumbnail_url', outcome.thumbnail_url,
      'published_at', coalesce(outcome.published_at, outcome.submitted_at),
      'jam_slug', challenge.slug, 'jam_title', challenge.title,
      'mode_id', challenge.mode_id,
      'cards', public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer),
      'creator', case when profile.owner_id is null then null else jsonb_build_object(
        'handle', profile.handle, 'display_name', profile.display_name
      ) end
    ) into result
    from public.attempt_games as outcome
    join public.jam_attempts as attempt on attempt.id = outcome.attempt_id
    join public.challenges as challenge on challenge.id = attempt.challenge_id
      and challenge.status = 'finalised'
    left join public.jamverse_publications as publication
      on publication.challenge_id = challenge.id
      and publication.unlisted_at is null
      and publication.moderation_status = 'visible'
    left join public.creator_profiles as profile on profile.owner_id = outcome.owner_id
      and publication.challenge_id is not null
      and profile.published_at is not null
      and profile.unpublished_at is null
      and profile.moderation_status = 'visible'
    where outcome.slug = p_slug
      and (
        outcome.owner_id = auth.uid()
        or (publication.challenge_id is not null and outcome.moderation_status = 'visible')
      );
  end if;
  return result;
end;
$$;

update public.jamverse_publications set include_game = true where include_game is false;
alter table public.jamverse_publications
  add constraint jamverse_publications_include_game_always_true check (include_game);

create or replace function public.get_public_jam_submissions(
  p_slug text, p_limit integer, p_offset integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare jam public.challenges%rowtype; result jsonb; is_public boolean;
begin
  if p_slug is null or char_length(p_slug) > 100 then return null; end if;
  if p_limit is null or p_limit < 1 or p_limit > 25
    or p_offset is null or p_offset < 0 or p_offset > 5000 then
    raise exception 'Invalid Jam submission pagination';
  end if;
  select challenge.* into jam from public.challenges as challenge
  where challenge.slug = p_slug and challenge.status in ('current', 'finalised');
  if not found then return null; end if;
  select exists(
    select 1 from public.jamverse_publications as publication
    where publication.challenge_id = jam.id
      and publication.unlisted_at is null
      and publication.moderation_status = 'visible'
  ) into is_public;
  if not is_public then return jsonb_build_object('submissions', '[]'::jsonb, 'has_more', false); end if;

  with candidates as (
    select 0 as sort_rank, game.id as sort_id, 'host'::text as game_kind,
      game.slug as game_slug, game.title as game_title, game.completed_on,
      game.published_at,
      case when profile.owner_id is null then null else jsonb_build_object(
        'handle', profile.handle, 'display_name', profile.display_name
      ) end as creator
    from public.games as game
    left join public.creator_profiles as profile on profile.owner_id = game.owner_id
      and profile.published_at is not null and profile.unpublished_at is null
      and profile.moderation_status = 'visible'
    where jam.status = 'finalised' and game.challenge_id = jam.id
    union all
    select 1, outcome.id, 'participant', outcome.slug, outcome.title,
      outcome.completed_on, coalesce(outcome.published_at, outcome.submitted_at),
      case when profile.owner_id is null then null else jsonb_build_object(
        'handle', profile.handle, 'display_name', profile.display_name
      ) end
    from public.jam_attempts as attempt
    join public.attempt_games as outcome on outcome.attempt_id = attempt.id
    left join public.creator_profiles as profile on profile.owner_id = outcome.owner_id
      and profile.published_at is not null and profile.unpublished_at is null
      and profile.moderation_status = 'visible'
    where jam.status = 'finalised' and attempt.challenge_id = jam.id
      and attempt.status = 'joined' and outcome.moderation_status = 'visible'
  ), page_plus_one as (
    select * from candidates order by sort_rank, published_at desc, sort_id
    limit p_limit + 1 offset p_offset
  ), visible as (
    select * from page_plus_one order by sort_rank, published_at desc, sort_id limit p_limit
  )
  select jsonb_build_object(
    'submissions', coalesce((select jsonb_agg(
      to_jsonb(visible) - 'sort_rank' - 'sort_id'
      order by sort_rank, published_at desc, sort_id
    ) from visible), '[]'::jsonb),
    'has_more', (select count(*) > p_limit from page_plus_one)
  ) into result;
  return result;
end;
$$;

create or replace function public.get_public_creator_attempt_games(
  p_handle text, p_limit integer, p_offset integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare creator public.creator_profiles%rowtype; result jsonb;
begin
  if p_handle is null or char_length(p_handle) > 100
    or p_limit is null or p_limit < 1 or p_limit > 25
    or p_offset is null or p_offset < 0 or p_offset > 5000 then return null; end if;
  select profile.* into creator from public.creator_profiles as profile
  where profile.handle = p_handle and profile.published_at is not null
    and profile.unpublished_at is null and profile.moderation_status = 'visible';
  if not found then return null; end if;
  with candidates as (
    select outcome.slug as game_slug, outcome.title as game_title,
      outcome.completed_on, coalesce(outcome.published_at, outcome.submitted_at) as game_published_at,
      challenge.slug as jam_slug, challenge.title as jam_title, challenge.mode_id,
      public.sanitise_public_jam_cards(challenge.cards, challenge.status, challenge.timer) as cards,
      outcome.id as sort_id
    from public.attempt_games as outcome
    join public.jam_attempts as attempt on attempt.id = outcome.attempt_id
    join public.challenges as challenge on challenge.id = attempt.challenge_id
      and challenge.status = 'finalised'
    join public.jamverse_publications as publication on publication.challenge_id = challenge.id
      and publication.unlisted_at is null and publication.moderation_status = 'visible'
    where outcome.owner_id = creator.owner_id and attempt.status = 'joined'
      and outcome.moderation_status = 'visible'
    order by coalesce(outcome.published_at, outcome.submitted_at) desc, outcome.id
    limit p_limit + 1 offset p_offset
  ), visible as (
    select * from candidates order by game_published_at desc, sort_id limit p_limit
  )
  select jsonb_build_object(
    'games', coalesce((select jsonb_agg(to_jsonb(visible) - 'sort_id'
      order by visible.game_published_at desc, visible.sort_id) from visible), '[]'::jsonb),
    'has_more', (select count(*) > p_limit from candidates)
  ) into result;
  return result;
end;
$$;

revoke all on function public.get_public_game_page(text) from public, anon, authenticated;
revoke all on function public.get_public_jam_submissions(text,integer,integer) from public, anon, authenticated;
revoke all on function public.get_public_creator_attempt_games(text,integer,integer) from public, anon, authenticated;
revoke all on function public.set_attempt_game_publication(text,boolean) from public, anon, authenticated;
revoke all on function public.get_public_game(text) from public, anon, authenticated;
grant execute on function public.get_public_game_page(text) to anon, authenticated;
grant execute on function public.get_public_jam_submissions(text,integer,integer) to anon, authenticated;
grant execute on function public.get_public_creator_attempt_games(text,integer,integer) to anon, authenticated;
