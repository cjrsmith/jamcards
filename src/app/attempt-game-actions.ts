"use server";

import { revalidatePath } from "next/cache";
import { isCompletionOnOrAfterUtcMinimum, resolveSubmissionToday } from "@/lib/calendarDate";
import { getHostSubmissionErrors, validateGameSubmission } from "@/lib/gameSubmission";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function createAttemptGame(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return failure({ form: "The submission is invalid." });
  const values = input as Record<string, unknown>;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return failure({ form: "Sign in to add this Game." });
  if (typeof values.localToday !== "string" || values.localToday.length > 32) return failure({ completedOn: "Choose a valid completion date." });
  if (!hasBoundedFields(values) || typeof values.jamSlug !== "string" || !/^jam-[a-z0-9-]{1,96}$/.test(values.jamSlug)) return failure({ form: "The submission is invalid or oversized." });
  const resolvedToday = resolveSubmissionToday(values.localToday, new Date());
  if (!resolvedToday) return failure({ completedOn: "Choose a valid completion date." });
  const validation = validateGameSubmission({ title: values.title, gameUrl: values.gameUrl, sourceUrl: values.sourceUrl, completedOn: values.completedOn, description: values.description, thumbnailUrl: "" }, resolvedToday);
  if (!validation.ok) return failure(validation.errors);
  if (!isCompletionOnOrAfterUtcMinimum(validation.value.completedOn, values.minimumCompletedOn)) {
    return failure({ completedOn: "Completion cannot predate this attempt." });
  }
  const game = validation.value;
  const { data, error } = await supabase.rpc("submit_attempt_game", {
    p_jam_slug: values.jamSlug, p_title: game.title, p_game_url: game.gameUrl,
    p_source_url: game.sourceUrl, p_completed_on: game.completedOn,
    p_description: game.description, p_thumbnail_url: "", p_local_today: resolvedToday,
  });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) {
    if (error) console.error("Attempt Game creation failed", { code: error.code });
    return failure({ form: "The Game could not be added. Please try again." });
  }
  const result = data as Record<string, unknown>;
  if (result.ok !== true) return failure(getHostSubmissionErrors(result.error_code));
  if (typeof result.game_slug !== "string") return failure({ form: "The Game could not be added. Please try again." });
  revalidateOutcomePages(result.game_slug, values.jamSlug);
  return { ok: true as const, errors: {}, message: "Game added.", slug: result.game_slug };
}

export async function setAttemptGamePublished(jamSlug: string, published: boolean) {
  if (!/^jam-[a-z0-9-]{1,96}$/.test(jamSlug) || typeof published !== "boolean") return failure({ form: "The publication request is invalid." });
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return failure({ form: "Sign in to manage this Game." });
  const { data, error } = await supabase.rpc("set_attempt_game_publication", { p_jam_slug: jamSlug, p_published: published });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) {
    if (error) console.error("Attempt Game publication failed", { code: error.code });
    return failure({ form: published ? "The Game could not be published." : "The Game could not be removed from public view." });
  }
  const result = data as Record<string, unknown>;
  if (result.ok !== true) return failure({ form: result.error_code === "PUBLICATION_BLOCKED" ? "This Game cannot currently be published." : "The publication state could not be changed." });
  const slug = result.slug;
  if (typeof slug !== "string") return failure({ form: "The publication state is invalid." });
  revalidateOutcomePages(slug, jamSlug);
  return { ok: true as const, errors: {}, message: published ? "Game published." : "Game removed from public view.", slug };
}

function failure(errors: Record<string, string>) { return { ok: false as const, errors, message: errors.form ?? "Check the highlighted fields.", slug: null }; }
function revalidateOutcomePages(slug: string, jamSlug: string) {
  revalidatePath("/shelf");
  revalidatePath("/");
  revalidatePath("/jamverse");
  revalidatePath(`/game/${slug}`);
  revalidatePath(`/jam/${jamSlug}`);
  revalidatePath("/creator/[handle]", "page");
}

function hasBoundedFields(values: Record<string, unknown>) {
  const limits: Record<string, number> = { title: 500, gameUrl: 4096, sourceUrl: 4096, completedOn: 32, description: 8000, minimumCompletedOn: 32 };
  return Object.entries(limits).every(([key, limit]) => typeof values[key] === "string" && values[key].length <= limit);
}
