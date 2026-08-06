import { redirect } from "next/navigation";
import { ShelfContent, type GameShelfEntry } from "@/components/ShelfContent";
import { BoundaryAutoRefresh } from "@/components/BoundaryAutoRefresh";
import { getRecipeById } from "@/data/recipes";
import { parseMyGamesPage } from "@/lib/myGames";
import { fromPersistedChallengeCards } from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const pageSize = 24;

export default async function ShelfPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const requested = Number((await searchParams).page);
  const pageNumber = Number.isInteger(requested) && requested > 0 ? Math.min(requested, 209) : 1;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?status=sign-in-required&next=%2Fshelf");

  const { data, error } = await supabase.rpc("get_my_games_page", { p_limit: pageSize + 1, p_offset: (pageNumber - 1) * pageSize });
  const page = parseMyGamesPage(data);
  if (error || !page) throw new Error("Your Games could not be loaded.");
  const entries: GameShelfEntry[] = page.games.slice(0, pageSize).flatMap((game) => {
    const recipe = getRecipeById(game.modeId);
    if (!recipe) return [];
    return [{ ...game, slots: fromPersistedChallengeCards(game.cards, recipe) }];
  });

  return (
    <main id="main-content" className="shelf-page">
      <BoundaryAutoRefresh refreshAt={page.nextBoundaryAt} initialNow={page.evaluatedAt} />
      <header className="shelf-header"><h1 className="page-title">My Games</h1><p>Games made from your own and joined Jams.</p></header>
      <ShelfContent games={entries} page={pageNumber} hasNextPage={page.games.length > pageSize} />
    </main>
  );
}
