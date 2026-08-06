import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BoundaryAutoRefresh } from "@/components/BoundaryAutoRefresh";
import { ShelfContent, type AttemptShelfEntry, type AwaitingShelfEntry, type CompletedShelfEntry } from "@/components/ShelfContent";
import { getRecipeById } from "@/data/recipes";
import { parseChallengeTimer } from "@/lib/challengeTimer";
import { getGameSubmissionState } from "@/lib/gameSubmission";
import { parseAttemptsPage } from "@/lib/jamAttempts";
import { fromPersistedChallengeCards } from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ShelfPage({ searchParams }: { searchParams: Promise<{ attempts?: string }> }) {
  const { attempts: requestedAttemptsPage } = await searchParams;
  const parsedAttemptsPage = Number(requestedAttemptsPage);
  const attemptsPageNumber = Number.isInteger(parsedAttemptsPage) && parsedAttemptsPage > 0 ? Math.min(parsedAttemptsPage, 209) : 1;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/sign-in?status=sign-in-required&next=%2Fshelf");
  }

  const [{ data: jams, error: jamsError }, { data: games, error: gamesError }, { data: attemptsData, error: attemptsError }] = await Promise.all([
    supabase
      .from("challenges")
      .select("id, slug, title, mode_id, cards, timer, status, updated_at, submissions_close_at_deadline, submission_policy_configured")
      .eq("owner_id", user.id)
      .eq("status", "finalised")
      .order("updated_at", { ascending: false }),
    supabase
      .from("games")
      .select("challenge_id, slug, title, completed_on, thumbnail_url, published_at")
      .eq("owner_id", user.id)
      .order("published_at", { ascending: false }),
    supabase.rpc("get_my_jam_attempts", { p_limit: 25, p_offset: (attemptsPageNumber - 1) * 24 }),
  ]);

  if (jamsError || gamesError || attemptsError) {
    throw new Error("Your Shelf could not be loaded.");
  }

  const attemptsPage = parseAttemptsPage(attemptsData);
  if (!attemptsPage) throw new Error("Your Jam attempts could not be loaded.");

  const cookieStore = await cookies();
  const dismissalScope = cookieStore.get("jamcards-login-session")?.value ?? "current";
  const gamesByChallenge = new Map((games ?? []).map((game) => [game.challenge_id, game]));
  const hasNextAttemptsPage = attemptsPage.attempts.length > 24;
  const attempts: AttemptShelfEntry[] = attemptsPage.attempts.slice(0, 24).flatMap((attempt) => {
    const recipe = getRecipeById(attempt.modeId);
    if (!recipe) return [];
    return [{
      jamSlug: attempt.jamSlug,
      jamTitle: attempt.jamTitle,
      slots: fromPersistedChallengeCards(attempt.cards, recipe),
      statusLabel: formatAttemptStatus(attempt.lifecycle, attempt.timer),
      canSubmit: attempt.canSubmit,
      canEdit: attempt.canEdit,
      submissionState: attempt.submissionState,
      outcome: attempt.outcome,
    }];
  });
  const awaiting: AwaitingShelfEntry[] = [];
  const completed: CompletedShelfEntry[] = [];
  const now = new Date(attemptsPage.evaluatedAt);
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

    for (const boundary of timer ? [timer.startsAt, timer.endsAt] : []) {
      if (new Date(boundary) > now && (!nextExpiry || new Date(boundary) < new Date(nextExpiry))) {
        nextExpiry = boundary;
      }
    }

    const submissionState = getGameSubmissionState(
      jam.status,
      timer,
      jam.submissions_close_at_deadline,
      jam.submission_policy_configured,
      false,
      now,
    );
    const hostSubmissionStatus = formatHostSubmissionStatus(
      submissionState,
      timer,
      jam.submissions_close_at_deadline,
      now,
    );
    awaiting.push({
      challengeId: jam.id,
      jamSlug: jam.slug,
      jamTitle: jam.title,
      slots,
      canSubmit: submissionState === "open",
      submissionState,
      statusLabel: hostSubmissionStatus.label,
      statusAt: hostSubmissionStatus.at,
      minimumCompletedOn: (timer?.startsAt ?? jam.updated_at).slice(0, 10),
    });
  }

  completed.sort((first, second) => {
    const firstPublished = games?.find((game) => game.slug === first.gameSlug)?.published_at ?? "";
    const secondPublished = games?.find((game) => game.slug === second.gameSlug)?.published_at ?? "";
    return secondPublished.localeCompare(firstPublished);
  });

  if (attemptsPage.nextBoundaryAt && (!nextExpiry || new Date(attemptsPage.nextBoundaryAt) < new Date(nextExpiry))) {
    nextExpiry = attemptsPage.nextBoundaryAt;
  }

  return (
    <main id="main-content" className="shelf-page">
      <BoundaryAutoRefresh refreshAt={nextExpiry} initialNow={attemptsPage.evaluatedAt} />
      <header className="shelf-header">
        <p className="stage-kicker">My Shelf</p>
        <h1>Jams made into games.</h1>
      </header>
      <ShelfContent attempts={attempts} attemptsPage={attemptsPageNumber} hasNextAttemptsPage={hasNextAttemptsPage} awaiting={awaiting} completed={completed} dismissalScope={dismissalScope} />
    </main>
  );
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
    timeZone: "UTC",
  });
}

function formatAttemptStatus(lifecycle: string, timer: ReturnType<typeof parseChallengeTimer>) {
  if (lifecycle === "upcoming" && timer) return `Starts ${formatDateTime(timer.startsAt)}`;
  if (lifecycle === "active") return timer ? `Ends ${formatDateTime(timer.endsAt)}` : "Untimed · no deadline";
  if (lifecycle === "completed") return "Host game completed";
  return "Time expired";
}

function formatHostSubmissionStatus(
  state: ReturnType<typeof getGameSubmissionState>,
  timer: ReturnType<typeof parseChallengeTimer>,
  closesAtDeadline: boolean,
  now: Date,
) {
  if (state === "not_started" && timer) return { label: "Submissions open", at: timer.startsAt };
  if (state === "closed" && timer) return { label: "Submission closed", at: timer.endsAt };
  if (!timer) return { label: "Untimed Jam · submissions are open", at: null };
  if (closesAtDeadline) return { label: "Submissions close", at: timer.endsAt };
  if (new Date(timer.endsAt) <= now) return { label: "Deadline passed · late submissions are open", at: null };
  return { label: "Submissions stay open after the deadline", at: null };
}
