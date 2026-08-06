import { redirect } from "next/navigation";
import { JamCardsTable } from "@/components/JamCardsTable";
import { defaultRecipe, getRecipeById } from "@/data/recipes";
import { parseChallengeTimer } from "@/lib/challengeTimer";
import {
  fromPersistedChallengeCards,
  fromPersistedDiscardedCards,
} from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ConcoctPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/sign-in?status=sign-in-required&next=%2Fconcoct");
  }

  const { data: currentJam, error } = await supabase
    .from("challenges")
    .select("id, title, mode_id, cards, discarded_cards, slug, timer, status, rerolls_remaining, version, submissions_close_at_deadline")
    .eq("owner_id", user.id)
    .eq("status", "current")
    .maybeSingle();

  if (error) {
    throw new Error("The current Jam could not be loaded.");
  }

  const recipe = currentJam
    ? getRecipeById(currentJam.mode_id)
    : defaultRecipe;

  if (!recipe) {
    throw new Error("This Jam uses an unknown Recipe.");
  }

  return (
    <JamCardsTable
      initialSlots={fromPersistedChallengeCards(currentJam?.cards, recipe)}
      initialDiscardedCards={fromPersistedDiscardedCards(
        currentJam?.discarded_cards,
      )}
      canEdit
      publicSlug={currentJam?.slug ?? null}
      initialTimer={parseChallengeTimer(currentJam?.timer)}
      initialStatus={currentJam?.status ?? null}
      initialDiscardsRemaining={currentJam?.rerolls_remaining ?? 0}
      initialNow={new Date().toISOString()}
      initialVersion={currentJam?.version ?? 0}
      initialTitle={currentJam?.title ?? null}
      initialRecipeId={currentJam?.mode_id ?? null}
      initialSubmissionsCloseAtDeadline={currentJam?.submissions_close_at_deadline ?? false}
      isOwner
      submissionPrompt={null}
      dismissalScope="concoct"
      jamverseListing={null}
      participationContext={null}
      view="concoct"
    />
  );
}
