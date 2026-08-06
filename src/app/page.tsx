import { cookies } from "next/headers";
import { BoundaryAutoRefresh } from "@/components/BoundaryAutoRefresh";
import { DeckExplorer } from "@/components/DeckExplorer";
import { JamCardsTable } from "@/components/JamCardsTable";
import { defaultRecipe, getRecipeById } from "@/data/recipes";
import { parseChallengeTimer } from "@/lib/challengeTimer";
import { parseHomeJamPage } from "@/lib/homeJam";
import { fromPersistedChallengeCards, fromPersistedDiscardedCards } from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <DeckExplorer />;

  const { data, error } = await supabase.rpc("get_home_jam");
  const page = parseHomeJamPage(data);
  if (error || !page) throw new Error("Home could not be loaded.");
  const jam = page.jam;
  const recipe = jam ? getRecipeById(jam.modeId) : defaultRecipe;
  if (!recipe) throw new Error("This Jam uses an unknown Recipe.");
  const timer = parseChallengeTimer(jam?.timer);
  const cookieStore = await cookies();
  const dismissalScope = cookieStore.get("jamcards-login-session")?.value ?? "current";
  const submissionPrompt = jam?.association === "owner" && jam.status === "finalised" && jam.challengeId && jam.participationContext?.canSubmit && jam.participationContext.minimumCompletedOn ? {
    challengeId: jam.challengeId,
    jamSlug: jam.slug,
    jamTitle: jam.title,
    status: jam.status,
    timer,
    submissionsCloseAtDeadline: jam.submissionsCloseAtDeadline,
    submissionPolicyConfigured: jam.submissionPolicyConfigured,
    minimumCompletedOn: jam.participationContext.minimumCompletedOn,
  } : null;

  return <>
    <BoundaryAutoRefresh refreshAt={page.nextBoundaryAt} initialNow={page.evaluatedAt} />
    <JamCardsTable
      initialSlots={fromPersistedChallengeCards(jam?.cards, recipe)}
      initialDiscardedCards={fromPersistedDiscardedCards(jam?.discardedCards)}
      canEdit={false}
      publicSlug={jam?.slug ?? null}
      initialTimer={timer}
      initialStatus={jam?.status ?? null}
      initialDiscardsRemaining={jam?.rerollsRemaining ?? 0}
      initialNow={page.evaluatedAt}
      initialVersion={jam?.version ?? 0}
      initialTitle={jam?.title ?? null}
      initialRecipeId={jam?.modeId ?? null}
      initialSubmissionsCloseAtDeadline={jam?.submissionsCloseAtDeadline ?? false}
      isOwner={jam?.association === "owner"}
      submissionPrompt={submissionPrompt}
      dismissalScope={dismissalScope}
      jamverseListing={null}
      participationContext={jam?.participationContext ?? null}
      view="home"
    />
  </>;
}
