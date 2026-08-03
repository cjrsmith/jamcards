import { LoadingLink as Link } from "@/components/LoadingLink";
import { notFound, permanentRedirect } from "next/navigation";
import { BoundaryAutoRefresh } from "@/components/BoundaryAutoRefresh";
import { CompactJamFan } from "@/components/CompactJamFan";
import { JamverseEntry, type JamverseEntryData } from "@/components/JamverseEntry";
import { getRecipeById } from "@/data/recipes";
import { parsePublicCreatorPage } from "@/lib/creatorProfile";
import { parseCreatorAttemptGames } from "@/lib/gamePage";
import { fromPersistedChallengeCards } from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface CreatorPageProps {
  params: Promise<{ handle: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const pageSize = 12;
const maxPage = 417;

export default async function CreatorPage({ params, searchParams }: CreatorPageProps) {
  const [{ handle: requestedHandle }, query] = await Promise.all([params, searchParams]);
  const canonicalHandle = requestedHandle.toLowerCase();

  if (!/^[a-z][a-z0-9-]{1,28}[a-z0-9]$/.test(canonicalHandle)) {
    notFound();
  }

  const jamsQuery = normalizePageQuery(query.jams);
  const gamesQuery = normalizePageQuery(query.games);
  const outcomesQuery = normalizePageQuery(query.outcomes);
  const canonicalHref = creatorPageHref(canonicalHandle, jamsQuery.page, gamesQuery.page, outcomesQuery.page);

  if (
    requestedHandle !== canonicalHandle ||
    !jamsQuery.canonical ||
    !gamesQuery.canonical ||
    !outcomesQuery.canonical
  ) {
    permanentRedirect(canonicalHref);
  }

  const supabase = await createSupabaseServerClient();
  const [{ data, error }, { data: outcomeData, error: outcomeError }] = await Promise.all([
    supabase.rpc("get_public_creator_page", {
      p_handle: canonicalHandle,
      p_jam_limit: pageSize,
      p_jam_offset: (jamsQuery.page - 1) * pageSize,
      p_game_limit: pageSize,
      p_game_offset: (gamesQuery.page - 1) * pageSize,
    }),
    supabase.rpc("get_public_creator_attempt_games", {
      p_handle: canonicalHandle,
      p_limit: pageSize,
      p_offset: (outcomesQuery.page - 1) * pageSize,
    }),
  ]);

  if (error || outcomeError) {
    throw new Error("This creator profile could not be loaded.");
  }

  const creatorPage = parsePublicCreatorPage(data);
  const outcomePage = parseCreatorAttemptGames(outcomeData);
  if (!creatorPage || !outcomePage) {
    notFound();
  }

  const currentJams: JamverseEntryData[] = creatorPage.currentJams.flatMap((jam) => {
    const recipe = getRecipeById(jam.mode_id);
    if (!recipe) {
      return [];
    }

    return [{
      jamSlug: jam.jam_slug,
      jamTitle: jam.jam_title,
      recipeName: recipe.name,
      slots: fromPersistedChallengeCards(jam.cards, recipe),
      state: jam.directory_state,
      startsAt: jam.starts_at,
      endsAt: jam.ends_at,
      gameSlug: null,
      gameTitle: null,
      completedOn: null,
      creator: null,
    }];
  });
  const attemptGames = outcomePage.games.flatMap((game) => {
    const recipe = getRecipeById(game.mode_id);
    return recipe ? [{ ...game, slots: fromPersistedChallengeCards(game.cards, recipe) }] : [];
  });
  const games = creatorPage.completedGames.flatMap((game) => {
    const recipe = getRecipeById(game.mode_id);
    return recipe ? [{
      ...game,
      slots: fromPersistedChallengeCards(game.cards, recipe),
    }] : [];
  });

  return (
    <main id="main-content" className="creator-page">
      <BoundaryAutoRefresh
        refreshAt={creatorPage.nextBoundaryAt}
        initialNow={creatorPage.evaluatedAt}
      />

      <header className="creator-nameplate">
        <div>
          <p className="stage-kicker">Creator</p>
          <h1>{creatorPage.profile.displayName}</h1>
          <p className="creator-handle">@{creatorPage.profile.handle}</p>
        </div>
        {creatorPage.profile.bio ? <p className="creator-bio">{creatorPage.profile.bio}</p> : null}
      </header>

      {currentJams.length > 0 || jamsQuery.page > 1 ? (
        <section className="creator-section" aria-labelledby="creator-jams-title">
          <header className="creator-section-heading">
            <p className="stage-kicker">On the table</p>
            <h2 id="creator-jams-title">Active and upcoming Jams.</h2>
          </header>
          {currentJams.length > 0 ? (
            <ul className="jamverse-list">
              {currentJams.map((entry) => (
                <li key={entry.jamSlug}><JamverseEntry entry={entry} /></li>
              ))}
            </ul>
          ) : (
            <p className="creator-page-empty">No Jams are on this page.</p>
          )}
          {jamsQuery.page > 1 || creatorPage.hasMoreJams ? (
            <CreatorPagination
              label="Creator Jam pages"
              handle={canonicalHandle}
              jamsPage={jamsQuery.page}
              gamesPage={gamesQuery.page}
              outcomesPage={outcomesQuery.page}
              section="jams"
              hasMore={creatorPage.hasMoreJams}
            />
          ) : null}
        </section>
      ) : null}

      {games.length > 0 || gamesQuery.page > 1 ? (
        <section id="shelf" className="creator-section" aria-labelledby="creator-shelf-title">
          <header className="creator-section-heading">
            <p className="stage-kicker">Public Shelf</p>
            <h2 id="creator-shelf-title">Finished games.</h2>
          </header>
          {games.length > 0 ? (
            <ul className="creator-shelf-grid">
              {games.map((game) => (
                <li key={game.game_slug}>
                  <Link className="creator-game-card" href={`/game/${game.game_slug}`}>
                    <CompactJamFan slots={game.slots} jamTitle={game.jam_title} />
                    <div className="creator-game-cover">
                      <span>Game</span>
                      <strong>{game.game_title}</strong>
                    </div>
                    <h3>{game.game_title}</h3>
                    <p>From {game.jam_title}</p>
                    <time dateTime={game.completed_on}>{formatDate(game.completed_on)}</time>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="creator-page-empty">No games are on this Shelf page.</p>
          )}
          {gamesQuery.page > 1 || creatorPage.hasMoreGames ? (
            <CreatorPagination
              label="Creator Shelf pages"
              handle={canonicalHandle}
              jamsPage={jamsQuery.page}
              gamesPage={gamesQuery.page}
              outcomesPage={outcomesQuery.page}
              section="games"
              hasMore={creatorPage.hasMoreGames}
            />
          ) : null}
        </section>
      ) : null}

      {attemptGames.length > 0 || outcomesQuery.page > 1 ? (
        <section className="creator-section" aria-labelledby="creator-attempt-games-title">
          <header className="creator-section-heading"><p className="stage-kicker">Games from attempts</p><h2 id="creator-attempt-games-title">Made from another Jam hand.</h2></header>
          {attemptGames.length > 0 ? <ul className="creator-shelf-grid">{attemptGames.map((game) => (
            <li key={game.game_slug}><Link className="creator-game-card" href={`/game/${game.game_slug}`}>
              <CompactJamFan slots={game.slots} jamTitle={game.jam_title} />
              <div className="creator-game-cover"><span>Attempt Game</span><strong>{game.game_title}</strong></div>
              <h3>{game.game_title}</h3><p>Attempt at {game.jam_title}</p><time dateTime={game.completed_on}>{formatDate(game.completed_on)}</time>
            </Link></li>
          ))}</ul> : <p className="creator-page-empty">No attempt Games are on this page.</p>}
          {outcomesQuery.page > 1 || outcomePage.hasMore ? <CreatorPagination label="Attempt Game pages" handle={canonicalHandle} jamsPage={jamsQuery.page} gamesPage={gamesQuery.page} outcomesPage={outcomesQuery.page} section="outcomes" hasMore={outcomePage.hasMore} /> : null}
        </section>
      ) : null}

      {currentJams.length === 0 && games.length === 0 && attemptGames.length === 0 && jamsQuery.page === 1 && gamesQuery.page === 1 && outcomesQuery.page === 1 ? (
        <section className="creator-empty">
          <h2>This table is clear.</h2>
          <p>Listed Jams and completed games will appear here.</p>
        </section>
      ) : null}
    </main>
  );
}

function CreatorPagination({
  label,
  handle,
  jamsPage,
  gamesPage,
  outcomesPage,
  section,
  hasMore,
}: {
  label: string;
  handle: string;
  jamsPage: number;
  gamesPage: number;
  outcomesPage: number;
  section: "jams" | "games" | "outcomes";
  hasMore: boolean;
}) {
  const currentPage = section === "jams" ? jamsPage : section === "games" ? gamesPage : outcomesPage;
  const previousJams = section === "jams" ? jamsPage - 1 : jamsPage;
  const previousGames = section === "games" ? gamesPage - 1 : gamesPage;
  const previousOutcomes = section === "outcomes" ? outcomesPage - 1 : outcomesPage;
  const nextJams = section === "jams" ? jamsPage + 1 : jamsPage;
  const nextGames = section === "games" ? gamesPage + 1 : gamesPage;
  const nextOutcomes = section === "outcomes" ? outcomesPage + 1 : outcomesPage;

  return (
    <nav className="jamverse-pagination" aria-label={label}>
      {currentPage > 1 ? (
        <Link className="secondary-action" href={creatorPageHref(handle, previousJams, previousGames, previousOutcomes)}>
          Previous
        </Link>
      ) : <span />}
      <span>Page {currentPage}</span>
      {hasMore && currentPage < maxPage ? (
        <Link className="secondary-action" href={creatorPageHref(handle, nextJams, nextGames, nextOutcomes)}>
          Next
        </Link>
      ) : <span />}
    </nav>
  );
}

function creatorPageHref(handle: string, jamsPage: number, gamesPage: number, outcomesPage: number) {
  const params = new URLSearchParams();
  if (jamsPage > 1) params.set("jams", String(jamsPage));
  if (gamesPage > 1) params.set("games", String(gamesPage));
  if (outcomesPage > 1) params.set("outcomes", String(outcomesPage));
  const query = params.toString();
  return query ? `/creator/${handle}?${query}` : `/creator/${handle}`;
}

function normalizePageQuery(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  const requested = Number(raw);
  const page = Number.isInteger(requested) && requested > 0
    ? Math.min(requested, maxPage)
    : 1;
  const canonical = raw === undefined || (page > 1 && raw === String(page));
  return { page, canonical };
}

function formatDate(value: string) {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
