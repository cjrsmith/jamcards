import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BoundaryAutoRefresh } from "@/components/BoundaryAutoRefresh";
import { ShelfContent, type AwaitingShelfEntry, type CompletedShelfEntry } from "@/components/ShelfContent";
import { getRecipeById } from "@/data/recipes";
import { parseChallengeTimer } from "@/lib/challengeTimer";
import { isJamAwaitingSubmission } from "@/lib/gameSubmission";
import { fromPersistedChallengeCards } from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ShelfPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/sign-in?message=Sign%20in%20to%20view%20your%20Shelf");
  }

  const [{ data: jams, error: jamsError }, { data: games, error: gamesError }] = await Promise.all([
    supabase
      .from("challenges")
      .select("id, slug, title, mode_id, cards, timer, status, updated_at")
      .eq("owner_id", user.id)
      .eq("status", "finalised")
      .order("updated_at", { ascending: false }),
    supabase
      .from("games")
      .select("challenge_id, slug, title, completed_on, thumbnail_url, published_at")
      .eq("owner_id", user.id)
      .order("published_at", { ascending: false }),
  ]);

  if (jamsError || gamesError) {
    throw new Error("Your Shelf could not be loaded.");
  }

  const cookieStore = await cookies();
  const dismissalScope = cookieStore.get("jamcards-login-session")?.value ?? "current";
  const serverNow = new Date();
  const gamesByChallenge = new Map((games ?? []).map((game) => [game.challenge_id, game]));
  const awaiting: AwaitingShelfEntry[] = [];
  const completed: CompletedShelfEntry[] = [];
  const now = serverNow;
  let nextExpiry: string | null = null;

  for (const jam of jams ?? []) {
    const recipe = getRecipeById(jam.mode_id);

    if (!recipe) {
      continue;
    }

    const slots = fromPersistedChallengeCards(jam.cards, recipe).map((slot) => ({
      ...slot,
      revealed: true,
      concealed: false,
    }));
    const game = gamesByChallenge.get(jam.id);

    if (game) {
      completed.push({
        gameSlug: game.slug,
        gameTitle: game.title,
        completedOn: game.completed_on,
        thumbnailUrl: game.thumbnail_url,
        jamTitle: jam.title,
        slots,
      });
      continue;
    }

    const timer = parseChallengeTimer(jam.timer);

    if (timer && new Date(timer.endsAt) > now) {
      if (!nextExpiry || new Date(timer.endsAt) < new Date(nextExpiry)) {
        nextExpiry = timer.endsAt;
      }
    }

    if (isJamAwaitingSubmission(jam.status, timer, false, now)) {
      awaiting.push({
        challengeId: jam.id,
        jamSlug: jam.slug,
        jamTitle: jam.title,
        slots,
        expiryLabel: timer
          ? `Time expired ${formatDateTime(timer.endsAt)}`
          : "Untimed Jam waiting for its game",
        minimumCompletedOn: (timer?.startsAt ?? jam.updated_at).slice(0, 10),
      });
    }
  }

  completed.sort((first, second) => {
    const firstPublished = games?.find((game) => game.slug === first.gameSlug)?.published_at ?? "";
    const secondPublished = games?.find((game) => game.slug === second.gameSlug)?.published_at ?? "";
    return secondPublished.localeCompare(firstPublished);
  });

  return (
    <main id="main-content" className="shelf-page">
      <BoundaryAutoRefresh refreshAt={nextExpiry} initialNow={serverNow.toISOString()} />
      <header className="shelf-header">
        <p className="stage-kicker">My Shelf</p>
        <h1>Jams made into games.</h1>
      </header>
      <ShelfContent awaiting={awaiting} completed={completed} dismissalScope={dismissalScope} />
    </main>
  );
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
