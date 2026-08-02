"use server";

import { revalidatePath } from "next/cache";
import { resolveSubmissionToday } from "@/lib/calendarDate";
import { getHostSubmissionErrors, validateGameSubmission } from "@/lib/gameSubmission";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function submitGame(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return submissionFailure({ form: "The submission is invalid." });
  }

  const values = input as Record<string, unknown>;

  if (typeof values.challengeId !== "string" || !isUuid(values.challengeId)) {
    return submissionFailure({ form: "This Jam cannot accept a submission." });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return submissionFailure({ form: "Sign in to add a game." });
  }

  if (typeof values.localToday !== "string" || values.localToday.length > 32) {
    return submissionFailure({ completedOn: "Choose a valid completion date." });
  }
  if (!hasBoundedStringFields(values)) {
    return submissionFailure({ form: "The submission contains invalid or oversized fields." });
  }

  const resolvedToday = resolveSubmissionToday(values.localToday, new Date());
  if (!resolvedToday) return submissionFailure({ completedOn: "Choose a valid completion date." });

  const validation = validateGameSubmission({
    title: values.title,
    gameUrl: values.gameUrl,
    sourceUrl: values.sourceUrl,
    completedOn: values.completedOn,
    description: values.description,
    thumbnailUrl: values.thumbnailUrl,
  }, resolvedToday);

  if (!validation.ok) {
    return submissionFailure(validation.errors);
  }

  const game = validation.value;
  const { data, error } = await supabase.rpc("submit_host_game", {
    p_challenge_id: values.challengeId,
    p_title: game.title,
    p_game_url: game.gameUrl,
    p_source_url: game.sourceUrl,
    p_completed_on: game.completedOn,
    p_description: game.description,
    p_thumbnail_url: game.thumbnailUrl,
    p_local_today: resolvedToday,
  });

  if (error) {
    console.error("Host Game submission failed", { code: error.code, message: error.message, operation: "submit_host_game", userId: user.id, challengeId: values.challengeId });
    return submissionFailure({ form: "The Game could not be added. Please try again." });
  }

  if (!isRecord(data) || data.ok !== true) {
    if (!isRecord(data) || typeof data.error_code !== "string") {
      console.error("Host Game submission returned an invalid envelope", { operation: "submit_host_game", userId: user.id, challengeId: values.challengeId });
    }
    return submissionFailure(getHostSubmissionErrors(isRecord(data) ? data.error_code : null));
  }

  const gameSlug = data.game_slug;
  const jamSlug = data.jam_slug;
  if (typeof gameSlug !== "string" || typeof jamSlug !== "string") {
    return submissionFailure({ form: "The Game could not be added. Please try again." });
  }

  revalidatePath("/");
  revalidatePath("/shelf");
  revalidatePath("/jamverse");
  revalidatePath("/creator/[handle]", "page");
  revalidatePath(`/game/${gameSlug}`);
  revalidatePath(`/jam/${jamSlug}`);

  return {
    ok: true as const,
    errors: {},
    message: "Game added to your Shelf.",
    gameSlug,
  };
}

function submissionFailure(errors: Record<string, string>) {
  return {
    ok: false as const,
    errors,
    message: errors.form ?? "Check the highlighted fields.",
    gameSlug: null,
  };
}

function hasBoundedStringFields(values: Record<string, unknown>) {
  const limits: Record<string, number> = {
    title: 500,
    gameUrl: 4096,
    sourceUrl: 4096,
    completedOn: 32,
    description: 8000,
    thumbnailUrl: 4096,
  };

  return Object.entries(limits).every(([key, limit]) =>
    typeof values[key] === "string" && values[key].length <= limit,
  );
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === "object" && !Array.isArray(value); }
