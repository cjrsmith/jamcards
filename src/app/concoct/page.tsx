import { redirect } from "next/navigation";
import { JamCardsTable } from "@/components/JamCardsTable";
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
    redirect("/sign-in?message=Sign%20in%20to%20concoct%20a%20Jam");
  }

  const { data: currentJam, error } = await supabase
    .from("challenges")
    .select("cards, discarded_cards, slug, timer, status, rerolls_remaining, version")
    .eq("owner_id", user.id)
    .eq("status", "current")
    .maybeSingle();

  if (error) {
    throw new Error("The current Jam could not be loaded.");
  }

  return (
    <JamCardsTable
      initialSlots={fromPersistedChallengeCards(currentJam?.cards)}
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
      view="concoct"
    />
  );
}
