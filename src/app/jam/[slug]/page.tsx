import { notFound } from "next/navigation";
import { JamCardsTable } from "@/components/JamCardsTable";
import { getRecipeById } from "@/data/recipes";
import { parseChallengeTimer } from "@/lib/challengeTimer";
import { fromPersistedChallengeCards } from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ChallengeStatus } from "@/types";

interface PublicJamPageProps {
  params: Promise<{
    slug: string;
  }>;
}

export default async function PublicJamPage({ params }: PublicJamPageProps) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();
  const { data: rows, error } = await supabase.rpc("get_public_jam", { p_slug: slug });

  if (error) {
    throw new Error("The public Jam could not be loaded.");
  }

  const jam = rows?.[0];

  if (!jam) {
    notFound();
  }

  const recipe = getRecipeById(jam.mode_id);

  if (!recipe) {
    notFound();
  }

  return (
    <JamCardsTable
      initialSlots={fromPersistedChallengeCards(jam.cards, recipe)}
      initialDiscardedCards={[]}
      canEdit={false}
      publicSlug={jam.slug}
      initialTimer={parseChallengeTimer(jam.timer)}
      initialStatus={jam.status as ChallengeStatus}
      initialDiscardsRemaining={jam.rerolls_remaining}
      initialNow={new Date().toISOString()}
      initialVersion={jam.version}
      initialTitle={jam.title}
      initialRecipeId={jam.mode_id}
      isOwner={false}
      submissionPrompt={null}
      dismissalScope="public"
      view="public"
    />
  );
}
