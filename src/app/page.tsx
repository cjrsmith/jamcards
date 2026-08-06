import { cookies } from "next/headers";
import { JamCardsTable } from "@/components/JamCardsTable";
import { defaultRecipe, getRecipeById } from "@/data/recipes";
import { parseChallengeTimer } from "@/lib/challengeTimer";
import { getGameSubmissionState, shouldAutoPromptForGame } from "@/lib/gameSubmission";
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
      .select("id, title, mode_id, cards, discarded_cards, slug, timer, status, rerolls_remaining, version, submissions_close_at_deadline, submission_policy_configured")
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

  let submissionPrompt = null;

  if (user) {
    const [{ data: finalisedJams, error: jamsError }, { data: games, error: gamesError }] = await Promise.all([
      supabase
        .from("challenges")
        .select("id, slug, title, timer, status, updated_at, submissions_close_at_deadline, submission_policy_configured")
        .eq("owner_id", user.id)
        .eq("status", "finalised")
        .order("updated_at", { ascending: false }),
      supabase
        .from("games")
        .select("challenge_id")
        .eq("owner_id", user.id),
    ]);

    if (jamsError || gamesError) {
      throw new Error("The Jam submission state could not be loaded.");
    }

    const submittedChallengeIds = new Set((games ?? []).map((game) => game.challenge_id));
    const unsubmittedJams = (finalisedJams ?? []).filter(
      (jam) => !submittedChallengeIds.has(jam.id),
    );
    const serverNow = new Date();
    const openJams = unsubmittedJams.filter((jam) =>
      getGameSubmissionState(
        jam.status,
        parseChallengeTimer(jam.timer),
        jam.submissions_close_at_deadline,
        jam.submission_policy_configured,
        false,
        serverNow,
      ) === "open",
    );
    const automaticJam = openJams.find((jam) =>
      shouldAutoPromptForGame(
        "open",
        parseChallengeTimer(jam.timer),
        jam.submissions_close_at_deadline,
        serverNow,
      ),
    );
    const candidate = automaticJam ?? openJams
      .filter((jam) => parseChallengeTimer(jam.timer))
      .sort((first, second) =>
        new Date(parseChallengeTimer(first.timer)!.endsAt).getTime() -
        new Date(parseChallengeTimer(second.timer)!.endsAt).getTime(),
      )[0] ?? openJams[0];

    if (candidate) {
      submissionPrompt = {
        challengeId: candidate.id,
        jamSlug: candidate.slug,
        jamTitle: candidate.title,
        status: candidate.status,
        timer: parseChallengeTimer(candidate.timer),
        submissionsCloseAtDeadline: candidate.submissions_close_at_deadline,
        submissionPolicyConfigured: candidate.submission_policy_configured,
        minimumCompletedOn: (
          parseChallengeTimer(candidate.timer)?.startsAt ?? candidate.updated_at
        ).slice(0, 10),
      };
    }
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
  const cookieStore = await cookies();
  const dismissalScope = cookieStore.get("jamcards-login-session")?.value ?? "current";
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
      initialSubmissionsCloseAtDeadline={currentJam?.submissions_close_at_deadline ?? false}
      isOwner={Boolean(user)}
      submissionPrompt={submissionPrompt}
      dismissalScope={dismissalScope}
      jamverseListing={null}
      participationContext={null}
      view="home"
    />
  );
}
