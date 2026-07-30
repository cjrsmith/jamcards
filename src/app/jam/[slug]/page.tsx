import { notFound, redirect } from "next/navigation";
import { JamCardsTable } from "@/components/JamCardsTable";
import { JamSubmissions } from "@/components/JamSubmissions";
import { getRecipeById } from "@/data/recipes";
import { parseChallengeTimer } from "@/lib/challengeTimer";
import { parseParticipationContext } from "@/lib/jamAttempts";
import { jamSubmissionPageHref, normalizeSubmissionPage, parsePublicJamSubmissions } from "@/lib/jamSubmissions";
import { fromPersistedChallengeCards } from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ChallengeStatus } from "@/types";

interface PublicJamPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ submissions?: string | string[] }>;
}

export default async function PublicJamPage({ params, searchParams }: PublicJamPageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const submissionsQuery = normalizeSubmissionPage(query.submissions);
  if (!submissionsQuery.canonical) redirect(jamSubmissionPageHref(slug, submissionsQuery.page));
  const supabase = await createSupabaseServerClient();
  const [
    { data: rows, error },
    { data: participationData, error: participationError },
    { data: submissionsData, error: submissionsError },
    { data: { user } },
  ] = await Promise.all([
    supabase.rpc("get_public_jam", { p_slug: slug }),
    supabase.rpc("get_jam_participation_context", { p_slug: slug }),
    supabase.rpc("get_public_jam_submissions", { p_slug: slug, p_limit: 6, p_offset: (submissionsQuery.page - 1) * 6 }),
    supabase.auth.getUser(),
  ]);

  if (error || participationError || submissionsError) {
    throw new Error("The public Jam could not be loaded.");
  }

  const jam = rows?.[0];

  if (!jam) {
    notFound();
  }

  const recipe = getRecipeById(jam.mode_id);
  const participationContext = parseParticipationContext(participationData);
  const submissionsPage = parsePublicJamSubmissions(submissionsData);
  let jamverseListing = null;

  if (user && jam.status === "finalised") {
    const { data: ownedJam, error: ownerError } = await supabase
      .from("challenges")
      .select("id")
      .eq("slug", jam.slug)
      .eq("owner_id", user.id)
      .eq("status", "finalised")
      .maybeSingle();

    if (ownerError) {
      throw new Error("The Jam ownership state could not be loaded.");
    }

    if (ownedJam) {
      const { data: publication, error: publicationError } = await supabase
        .from("jamverse_publications")
        .select("unlisted_at, moderation_status")
        .eq("challenge_id", ownedJam.id)
        .maybeSingle();

      if (publicationError) {
        throw new Error("The Jamverse listing state could not be loaded.");
      }

      jamverseListing = {
        challengeId: ownedJam.id,
        isListed: Boolean(
          publication &&
          !publication.unlisted_at &&
          publication.moderation_status === "visible"
        ),
      };
    }
  }

  if (!recipe || !participationContext || !submissionsPage) {
    notFound();
  }

  if (submissionsQuery.page > 1 && submissionsPage.submissions.length === 0) redirect(`/jam/${slug}#submissions`);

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
      jamverseListing={jamverseListing}
      participationContext={participationContext}
      view="public"
      afterStage={<JamSubmissions slug={slug} page={submissionsQuery.page} data={submissionsPage} />}
    />
  );
}
