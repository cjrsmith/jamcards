import { notFound } from "next/navigation";
import { JamCardsTable } from "@/components/JamCardsTable";
import { parseChallengeTimer } from "@/lib/challengeTimer";
import { fromPersistedChallengeCards } from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface PublicChallengePageProps {
  params: Promise<{
    slug: string;
  }>;
}

export default async function PublicChallengePage({ params }: PublicChallengePageProps) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();
  const { data: challenge } = await supabase
    .from("challenges")
    .select("cards, slug, timer")
    .eq("slug", slug)
    .eq("status", "current")
    .maybeSingle();

  if (!challenge) {
    notFound();
  }

  return (
    <JamCardsTable
      initialChallengeCards={fromPersistedChallengeCards(challenge.cards)}
      isOwner={false}
      publicSlug={challenge.slug}
      initialTimer={parseChallengeTimer(challenge.timer)}
    />
  );
}
