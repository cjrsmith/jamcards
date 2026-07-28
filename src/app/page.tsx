import { JamCardsTable } from "@/components/JamCardsTable";
import { defaultRecipe, getRecipeById } from "@/data/recipes";
import { parseChallengeTimer } from "@/lib/challengeTimer";
import {
  fromPersistedChallengeCards,
  fromPersistedDiscardedCards,
} from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ChallengeStatus } from "@/types";

export default async function Home() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  let ownJam = null;

  if (user) {
    const { data, error } = await supabase
      .from("challenges")
      .select("title, mode_id, cards, discarded_cards, slug, timer, status, rerolls_remaining, version")
      .eq("owner_id", user.id)
      .in("status", ["current", "finalised"])
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error("The current Jam could not be loaded.");
    }

    ownJam = data;
  }

  const featuredOwnerId = process.env.JAMCARDS_FEATURED_OWNER_ID;
  let featuredJam = null;

  if (!ownJam && featuredOwnerId) {
    const { data, error } = await supabase.rpc("get_featured_public_jam", {
      p_owner_id: featuredOwnerId,
    });

    if (error) {
      throw new Error("The featured Jam could not be loaded.");
    }

    featuredJam = data?.[0] ?? null;
  }

  const currentJam = ownJam ?? featuredJam;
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
        ownJam?.discarded_cards,
      )}
      canEdit={false}
      publicSlug={currentJam?.slug ?? null}
      initialTimer={parseChallengeTimer(currentJam?.timer)}
      initialStatus={(currentJam?.status as ChallengeStatus | undefined) ?? null}
      initialDiscardsRemaining={currentJam?.rerolls_remaining ?? 0}
      initialNow={new Date().toISOString()}
      initialVersion={currentJam?.version ?? 0}
      initialTitle={currentJam?.title ?? null}
      initialRecipeId={currentJam?.mode_id ?? null}
      view="home"
    />
  );
}
