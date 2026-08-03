import { LoadingLink as Link } from "@/components/LoadingLink";
import { PendingFormOverlay } from "@/components/PendingFormOverlay";
import { BoundaryAutoRefresh } from "@/components/BoundaryAutoRefresh";
import { JamverseEntry, type JamverseEntryData } from "@/components/JamverseEntry";
import { recipes, getRecipeById } from "@/data/recipes";
import {
  buildJamverseHref,
  isJamverseState,
  jamverseStates,
  maxJamversePage,
  normalizeJamverseQuery,
  parseJamversePagePayload,
  type JamverseState,
} from "@/lib/jamverse";
import { fromPersistedChallengeCards } from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface JamversePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const pageSize = 12;
const filterLabels: Array<{ state: JamverseState | null; label: string }> = [
  { state: null, label: "All" },
  ...jamverseStates.map((state) => ({
    state,
    label: state.charAt(0).toUpperCase() + state.slice(1),
  })),
];

export default async function JamversePage({ searchParams }: JamversePageProps) {
  const query = normalizeJamverseQuery(await searchParams);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_public_jamverse_page", {
    p_state: query.state,
    p_mode_id: query.recipeId,
    p_limit: pageSize + 1,
    p_offset: (query.page - 1) * pageSize,
  });
  const page = parseJamversePagePayload(data);

  if (error || !page) {
    throw new Error("The Jamverse could not be loaded.");
  }

  const rows = page.entries;
  const hasNextPage = rows.length > pageSize;
  const entries: JamverseEntryData[] = rows.slice(0, pageSize).flatMap((row) => {
    const recipe = getRecipeById(row.mode_id);

    if (!recipe || !isJamverseState(row.directory_state)) {
      return [];
    }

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
      creator: row.creator ? {
        handle: row.creator.handle,
        displayName: row.creator.display_name,
      } : null,
    }];
  });
  const evaluatedAt = page.evaluated_at;
  const nextBoundaryAt = page.next_boundary_at;

  return (
    <main id="main-content" className="jamverse-page">
      <BoundaryAutoRefresh refreshAt={nextBoundaryAt} initialNow={evaluatedAt} />

      <header className="jamverse-header">
        <div>
          <p className="stage-kicker">Jamverse</p>
          <h1>Public Jams.</h1>
          <p>Jams underway, upcoming, and made into games.</p>
        </div>
        <Link className="primary-action" href="/concoct">Concoct a Jam</Link>
      </header>

      <section className="jamverse-directory" aria-labelledby="directory-title">
        <div className="jamverse-toolbar">
          <nav className="jamverse-state-filters" aria-label="Filter public Jams">
            {filterLabels.map((filter) => (
              <Link
                key={filter.state ?? "all"}
                href={buildJamverseHref(query, { state: filter.state, page: 1 })}
                aria-current={query.state === filter.state ? "page" : undefined}
              >
                {filter.label}
              </Link>
            ))}
          </nav>

          <form className="jamverse-recipe-filter" action="/jamverse">
            {query.state ? <input type="hidden" name="state" value={query.state} /> : null}
            <label htmlFor="jamverse-recipe">Recipe</label>
            <select id="jamverse-recipe" name="recipe" defaultValue={query.recipeId ?? ""}>
              <option value="">All Recipes</option>
              {recipes.map((recipe) => (
                <option key={recipe.id} value={recipe.id}>{recipe.name}</option>
              ))}
            </select>
            <button className="secondary-action" type="submit">Apply</button>
            <PendingFormOverlay label="Filtering Jams..." />
          </form>
        </div>

        <h2 id="directory-title" className="visually-hidden">Public Jam directory</h2>

        {entries.length > 0 ? (
          <ul className="jamverse-list">
            {entries.map((entry) => (
              <li key={entry.jamSlug}><JamverseEntry entry={entry} /></li>
            ))}
          </ul>
        ) : (
          <div className="jamverse-empty">
            <h2>{emptyTitle(query.state)}</h2>
            <p>Try another filter, or concoct a Jam and choose to list it when you start.</p>
          </div>
        )}

        {query.page > 1 || hasNextPage ? (
          <nav className="jamverse-pagination" aria-label="Jamverse pages">
            {query.page > 1 ? (
              <Link className="secondary-action" href={buildJamverseHref(query, { page: query.page - 1 })}>
                Previous
              </Link>
            ) : <span />}
            <span>Page {query.page}</span>
            {hasNextPage && query.page < maxJamversePage ? (
              <Link className="secondary-action" href={buildJamverseHref(query, { page: query.page + 1 })}>
                Next
              </Link>
            ) : <span />}
          </nav>
        ) : null}
      </section>
    </main>
  );
}

function emptyTitle(state: JamverseState | null) {
  return state ? `No ${state} Jams.` : "No public Jams yet.";
}
