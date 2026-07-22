import { JamCardsTable } from "@/components/JamCardsTable";
import { parseChallengeTimer } from "@/lib/challengeTimer";
import { fromPersistedChallengeCards } from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const query = supabase
    .from("challenges")
    .select("cards, slug, timer")
    .eq("status", "current")
    .limit(1);

  const { data: currentChallenge } = user
    ? await query.eq("owner_id", user.id).maybeSingle()
    : await query.maybeSingle();

  return (
    <JamCardsTable
      initialChallengeCards={fromPersistedChallengeCards(currentChallenge?.cards)}
      isOwner={Boolean(user)}
      publicSlug={currentChallenge?.slug ?? null}
      initialTimer={parseChallengeTimer(currentChallenge?.timer)}
    />
  );
}
