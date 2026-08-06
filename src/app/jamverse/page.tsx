import { redirect } from "next/navigation";
import { BoundaryAutoRefresh } from "@/components/BoundaryAutoRefresh";
import { JamverseEntry, type JamverseEntryData } from "@/components/JamverseEntry";
import { LoadingLink as Link } from "@/components/LoadingLink";
import { PendingFormOverlay } from "@/components/PendingFormOverlay";
import { recipes, getRecipeById } from "@/data/recipes";
import { parseChallengeTimer } from "@/lib/challengeTimer";
import {
  buildJamverseHref,
  isJamverseState,
  jamverseStates,
  maxJamversePage,
  normalizeJamverseQuery,
  parseJamversePagePayload,
  parseJamverseViewerContexts,
  parseMyJamversePage,
  type JamverseFilter,
  type JamverseViewerContextRow,
} from "@/lib/jamverse";
import { fromPersistedChallengeCards } from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const pageSize = 12;

export default async function JamversePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = normalizeJamverseQuery(await searchParams);
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (query.state === "mine" && !user) redirect(`/sign-in?next=${encodeURIComponent("/jamverse?state=mine")}`);

  let entries: JamverseEntryData[] = [];
  let evaluatedAt = new Date().toISOString();
  let nextBoundaryAt: string | null = null;
  let hasNextPage = false;

  if (query.state === "mine") {
    const { data, error } = await supabase.rpc("get_my_jamverse_page", { p_mode_id: query.recipeId, p_limit: pageSize + 1, p_offset: (query.page - 1) * pageSize });
    const page = parseMyJamversePage(data);
    if (error || !page) throw new Error("Your Jams could not be loaded.");
    hasNextPage = page.entries.length > pageSize;
    evaluatedAt = page.evaluatedAt;
    nextBoundaryAt = page.nextBoundaryAt;
    entries = page.entries.slice(0, pageSize).flatMap((row): JamverseEntryData[] => {
      const recipe = getRecipeById(row.mode_id);
      if (!recipe) return [];
      const timer = parseChallengeTimer(row.timer);
      return [{
        jamSlug: row.jam_slug,
        jamTitle: row.jam_title,
        recipeName: recipe.name,
        slots: fromPersistedChallengeCards(row.cards, recipe),
        state: row.directory_state,
        stateLabel: row.current ? "Concocting" : undefined,
        relationship: row.association === "owner" ? "Your Jam" : "Joined",
        titleHref: row.current ? "/concoct" : `/jam/${row.jam_slug}`,
        startsAt: timer?.startsAt ?? null,
        endsAt: timer?.endsAt ?? null,
        gameSlug: null,
        gameTitle: null,
        completedOn: null,
        creator: null,
        viewerContext: row.context,
        viewerChallengeId: row.challenge_id,
        showParticipationAction: !row.current,
        continueInConcoct: row.current,
      }];
    });
  } else {
    const { data, error } = await supabase.rpc("get_public_jamverse_page", { p_state: query.state, p_mode_id: query.recipeId, p_limit: pageSize + 1, p_offset: (query.page - 1) * pageSize });
    const page = parseJamversePagePayload(data);
    if (error || !page) throw new Error("The Jamverse could not be loaded.");
    const rows = page.entries;
    let viewerContexts = new Map<string, JamverseViewerContextRow>();
    if (user && rows.length > 0) {
      const { data: viewerData, error: viewerError } = await supabase.rpc("get_my_jamverse_contexts", { p_slugs: rows.map((row) => row.jam_slug) });
      const parsed = parseJamverseViewerContexts(viewerData);
      if (viewerError || !parsed) throw new Error("Your Jamverse participation state could not be loaded.");
      viewerContexts = new Map(parsed.map((entry) => [entry.jamSlug, entry]));
    }
    hasNextPage = rows.length > pageSize;
    evaluatedAt = page.evaluated_at;
    nextBoundaryAt = page.next_boundary_at;
    entries = rows.slice(0, pageSize).flatMap((row): JamverseEntryData[] => {
      const recipe = getRecipeById(row.mode_id);
      if (!recipe || !isJamverseState(row.directory_state)) return [];
      return [{
        jamSlug: row.jam_slug,
        jamTitle: row.jam_title,
        recipeName: recipe.name,
        slots: fromPersistedChallengeCards(row.cards, recipe),
        state: row.directory_state,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        gameSlug: row.game_slug,
        gameTitle: row.game_title,
        completedOn: row.game_completed_on,
        creator: row.creator ? { handle: row.creator.handle, displayName: row.creator.display_name } : null,
        viewerContext: viewerContexts.get(row.jam_slug)?.context ?? null,
        viewerChallengeId: viewerContexts.get(row.jam_slug)?.challengeId ?? null,
        showParticipationAction: true,
      }];
    });
  }

  const filterLabels: Array<{ state: JamverseFilter | null; label: string }> = [
    { state: null, label: "All" },
    ...(user ? [{ state: "mine" as const, label: "My Jams" }] : []),
    ...jamverseStates.map((state) => ({ state, label: state.charAt(0).toUpperCase() + state.slice(1) })),
  ];

  return (
    <main id="main-content" className="jamverse-page">
      <BoundaryAutoRefresh refreshAt={nextBoundaryAt} initialNow={evaluatedAt} />
      <header className="jamverse-header">
        <div><h1 className="page-title">Jamverse</h1><p>Jams underway, upcoming, and made into games.</p></div>
        <Link className="primary-action" href="/concoct">Concoct a Jam</Link>
      </header>
      <section className="jamverse-directory" aria-labelledby="directory-title">
        <div className="jamverse-toolbar">
          <nav className="jamverse-state-filters" aria-label="Filter Jams">
            {filterLabels.map((filter) => <Link key={filter.state ?? "all"} href={buildJamverseHref(query, { state: filter.state, page: 1 })} aria-current={query.state === filter.state ? "page" : undefined}>{filter.label}</Link>)}
          </nav>
          <form className="jamverse-recipe-filter" action="/jamverse">
            {query.state ? <input type="hidden" name="state" value={query.state} /> : null}
            <label htmlFor="jamverse-recipe">Recipe</label>
            <select id="jamverse-recipe" name="recipe" defaultValue={query.recipeId ?? ""}><option value="">All Recipes</option>{recipes.map((recipe) => <option key={recipe.id} value={recipe.id}>{recipe.name}</option>)}</select>
            <button className="secondary-action" type="submit">Apply</button><PendingFormOverlay label="Filtering Jams..." />
          </form>
        </div>
        <h2 id="directory-title" className="visually-hidden">{query.state === "mine" ? "My Jams" : "Jam directory"}</h2>
        {entries.length > 0 ? <ul className="jamverse-list">{entries.map((entry) => <li key={entry.jamSlug}><JamverseEntry entry={entry} /></li>)}</ul> : <div className="jamverse-empty"><h2>{emptyTitle(query.state)}</h2><p>{query.state === "mine" ? "Start a Jam or join one from the Jamverse." : "Try another filter, or concoct a Jam and choose to list it when you start."}</p></div>}
        {query.page > 1 || hasNextPage ? <nav className="jamverse-pagination" aria-label="Jamverse pages">
          {query.page > 1 ? <Link className="secondary-action" href={buildJamverseHref(query, { page: query.page - 1 })}>Previous</Link> : <span />}
          <span>Page {query.page}</span>
          {hasNextPage && query.page < maxJamversePage ? <Link className="secondary-action" href={buildJamverseHref(query, { page: query.page + 1 })}>Next</Link> : <span />}
        </nav> : null}
      </section>
    </main>
  );
}

function emptyTitle(state: JamverseFilter | null) { return state === "mine" ? "No Jams here yet." : state ? `No ${state} Jams.` : "No active or upcoming Jams."; }
