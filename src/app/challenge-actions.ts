"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getRecipeById } from "@/data/recipes";
import { cards } from "@/data/cards";
import {
  createChallengeCardSlots,
  drawChallengeCardForPosition,
  drawChallengeCards,
  hasRemainingNonTimeCard,
  validateChallengeRecipe,
} from "@/lib/challenge";
import { createChallengeTimer, getChallengeDurationHours, parseChallengeTimer } from "@/lib/challengeTimer";
import type { Json } from "@/lib/database.types";
import { normalizeJamTitle } from "@/lib/jamTitle";
import {
  fromPersistedChallengeCards,
  fromPersistedDiscardedCards,
  toPersistedChallengeCards,
  toPersistedDiscardedCards,
} from "@/lib/persistedChallenge";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ChallengeStatus } from "@/types";

const staleJamMessage = "This Jam changed elsewhere. Refresh before trying again.";
const currentJamColumns =
  "id, slug, title, mode_id, cards, discarded_cards, timer, status, rerolls_remaining, version, submissions_close_at_deadline" as const;

export async function dealJam(recipeId: string, requestedTitle: string) {
  const recipe = typeof recipeId === "string" ? getRecipeById(recipeId) : null;

  if (!recipe) {
    return jamFailure("Choose a valid Jam Recipe.");
  }

  const recipeError = validateChallengeRecipe(recipe);
  if (recipeError) {
    return jamFailure(recipeError);
  }

  const titleResult = normalizeJamTitle(requestedTitle, recipe.name);

  if (!titleResult.ok) {
    return jamFailure(titleResult.message);
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return jamFailure("Sign in to deal a Jam.");
  }

  const { data: currentJam, error: currentError } = await supabase
    .from("challenges")
    .select("id")
    .eq("owner_id", user.id)
    .eq("status", "current")
    .maybeSingle();

  if (currentError) {
    return databaseFailure(currentError, "check the current Jam");
  }

  if (currentJam) {
    return jamFailure("Discard the current Jam before dealing another one.");
  }

  const slots = createChallengeCardSlots(
    drawChallengeCards(cards, recipe),
    recipe,
  );
  const slug = createChallengeSlug();
  const { data: savedJam, error } = await supabase
    .from("challenges")
    .insert({
      title: titleResult.title,
      mode_id: recipe.id,
      cards: toPersistedChallengeCards(slots) as unknown as Json,
      discarded_cards: [] as Json,
      timer: null,
      rerolls_remaining: recipe.rerollsAllowed,
      version: 0,
      status: "current",
      owner_id: user.id,
      slug,
    })
    .select(currentJamColumns)
    .maybeSingle();

  if (error) {
    return databaseFailure(error, "deal the Jam");
  }

  if (!savedJam) {
    return jamFailure(staleJamMessage);
  }

  revalidateJamPages(savedJam.slug);
  return jamSuccess(savedJam, `${recipe.name} dealt face down.`);
}

export async function revealChallengeCard(position: number, expectedVersion: number) {
  if (!isValidPosition(position)) {
    return jamFailure("That card slot does not exist.");
  }

  return mutateVisibleCards(expectedVersion, (slots) => {
    const slot = slots.find((candidate) => candidate.position === position);

    if (!slot?.card) {
      return { ok: false as const, message: "That card slot is empty." };
    }

    if (slot.revealed) {
      return { ok: false as const, message: "That card is already revealed." };
    }

    return {
      ok: true as const,
      slots: slots.map((candidate) =>
        candidate.position === position ? { ...candidate, revealed: true } : candidate,
      ),
      message: `${slot.category} card revealed.`,
    };
  });
}

export async function revealAllChallengeCards(expectedVersion: number) {
  return mutateVisibleCards(expectedVersion, (slots) => {
    if (!slots.some((slot) => slot.card && !slot.revealed)) {
      return { ok: false as const, message: "Every dealt card is already revealed." };
    }

    return {
      ok: true as const,
      slots: slots.map((slot) => (slot.card ? { ...slot, revealed: true } : slot)),
      message: "All dealt cards revealed.",
    };
  });
}

export async function discardChallengeCard(position: number, expectedVersion: number) {
  if (!isValidPosition(position)) {
    return jamFailure("That card slot does not exist.");
  }

  const context = await getOwnedCurrentJam(expectedVersion);

  if (!context.ok) {
    return jamFailure(context.message);
  }

  const { supabase, jam, recipe } = context;
  const slots = fromPersistedChallengeCards(jam.cards, recipe);
  const discardedCards = fromPersistedDiscardedCards(jam.discarded_cards);
  const slot = slots.find((candidate) => candidate.position === position);

  if (!slot?.card) {
    return jamFailure("That card slot is already empty.");
  }

  if (jam.rerolls_remaining <= 0) {
    return jamFailure("No discards remain for this Jam.");
  }

  const nextSlots = slots.map((candidate) =>
    candidate.position === position
      ? { ...candidate, card: null, revealed: false, concealed: false }
      : candidate,
  );
  const nextDiscardedCards = [
    ...discardedCards,
    { position: slot.position, card: slot.card },
  ];
  const { data: updatedJam, error } = await supabase
    .from("challenges")
    .update({
      cards: toPersistedChallengeCards(nextSlots) as unknown as Json,
      discarded_cards: toPersistedDiscardedCards(nextDiscardedCards) as unknown as Json,
      rerolls_remaining: jam.rerolls_remaining - 1,
      timer: slot.category === "time" ? null : jam.timer,
      version: jam.version + 1,
    })
    .eq("id", jam.id)
    .eq("status", "current")
    .eq("version", expectedVersion)
    .select(currentJamColumns)
    .maybeSingle();

  if (error) {
    return databaseFailure(error, "update the Jam");
  }

  if (!updatedJam) {
    return jamFailure(staleJamMessage);
  }

  revalidateJamPages(updatedJam.slug);
  return jamSuccess(updatedJam, `${formatCategory(slot.category)} card discarded.`);
}

export async function dealReplacementCard(position: number, expectedVersion: number) {
  if (!isValidPosition(position)) {
    return jamFailure("That card slot does not exist.");
  }

  const context = await getOwnedCurrentJam(expectedVersion);

  if (!context.ok) {
    return jamFailure(context.message);
  }

  const { supabase, jam, recipe } = context;
  const slots = fromPersistedChallengeCards(jam.cards, recipe);
  const discardedCards = fromPersistedDiscardedCards(jam.discarded_cards);
  const slot = slots.find((candidate) => candidate.position === position);

  if (!slot) {
    return jamFailure("That card slot does not exist.");
  }

  if (slot.card) {
    return jamFailure("Discard the current card before dealing a replacement.");
  }

  const excludedIds = new Set([
    ...slots.flatMap((candidate) => (candidate.card ? [candidate.card.id] : [])),
    ...discardedCards.map((discardedCard) => discardedCard.card.id),
  ]);

  let replacement;

  try {
    replacement = drawChallengeCardForPosition(
      cards,
      recipe,
      position,
      excludedIds,
    );
  } catch {
    return jamFailure(`No ${formatCategory(slot.category)} replacements remain.`);
  }

  const nextSlots = slots.map((candidate) =>
    candidate.position === position
      ? { ...candidate, card: replacement, revealed: false, concealed: false }
      : candidate,
  );
  const { data: updatedJam, error } = await supabase
    .from("challenges")
    .update({
      cards: toPersistedChallengeCards(nextSlots) as unknown as Json,
      version: jam.version + 1,
    })
    .eq("id", jam.id)
    .eq("status", "current")
    .eq("version", expectedVersion)
    .select(currentJamColumns)
    .maybeSingle();

  if (error) {
    return databaseFailure(error, "update the Jam");
  }

  if (!updatedJam) {
    return jamFailure(staleJamMessage);
  }

  revalidateJamPages(updatedJam.slug);
  return jamSuccess(updatedJam, `${formatCategory(slot.category)} replacement dealt face down.`);
}

export async function saveChallengeTimer(
  startsAt: string | null,
  expectedVersion: number,
) {
  const context = await getOwnedCurrentJam(expectedVersion);

  if (!context.ok) {
    return jamFailure(context.message);
  }

  const { supabase, jam, recipe } = context;
  const slots = fromPersistedChallengeCards(jam.cards, recipe);
  const durationHours = getChallengeDurationHours(slots);

  if (startsAt && !durationHours) {
    return jamFailure("This Jam has no Time card.");
  }

  if (startsAt && Number.isNaN(new Date(startsAt).getTime())) {
    return jamFailure("Choose a valid start date and time.");
  }

  const timer = startsAt && durationHours
    ? createChallengeTimer(startsAt, durationHours)
    : null;
  const { data: updatedJam, error } = await supabase
    .from("challenges")
    .update({
      timer: timer as unknown as Json | null,
      version: jam.version + 1,
    })
    .eq("id", jam.id)
    .eq("status", "current")
    .eq("version", expectedVersion)
    .select(currentJamColumns)
    .maybeSingle();

  if (error) {
    return databaseFailure(error, "update the Jam");
  }

  if (!updatedJam) {
    return jamFailure(staleJamMessage);
  }

  revalidateJamPages(updatedJam.slug);
  return jamSuccess(updatedJam, timer ? "Jam start scheduled." : "Jam timer cleared.");
}

export async function finaliseCurrentChallenge(
  expectedVersion: number,
  publishToJamverse: boolean,
  submissionsCloseAtDeadline: boolean,
) {
  if (typeof publishToJamverse !== "boolean" || typeof submissionsCloseAtDeadline !== "boolean") {
    return jamFailure("Choose valid Jam publication and submission settings.");
  }

  const context = await getOwnedCurrentJam(expectedVersion);

  if (!context.ok) {
    return jamFailure(context.message);
  }

  const { supabase, jam, recipe } = context;
  const slots = fromPersistedChallengeCards(jam.cards, recipe);

  if (!hasRemainingNonTimeCard(slots)) {
    return jamFailure("Deal at least one non-Time replacement before starting this Jam.");
  }

  const durationHours = getChallengeDurationHours(slots);
  const timer = parseChallengeTimer(jam.timer) ?? (
    durationHours ? createChallengeTimer(new Date().toISOString(), durationHours) : null
  );
  const closesAtDeadline = Boolean(timer && submissionsCloseAtDeadline);
  const { data, error } = await supabase.rpc("finalise_current_jam", {
    p_challenge_id: jam.id,
    p_expected_version: expectedVersion,
    p_timer: timer as unknown as Json | null,
    p_publish_to_jamverse: publishToJamverse,
    p_submissions_close_at_deadline: closesAtDeadline,
  });

  if (error) {
    return databaseFailure(error, "update the Jam");
  }

  const lockedJam = data?.[0];

  if (!lockedJam) {
    return jamFailure(staleJamMessage);
  }

  revalidateJamPages(lockedJam.slug);
  return jamSuccess(lockedJam, "Jam locked in. The cards can no longer be changed.");
}

export async function archiveCurrentChallenge(expectedVersion: number) {
  const context = await getOwnedCurrentJam(expectedVersion);

  if (!context.ok) {
    return jamFailure(context.message);
  }

  const { supabase, jam, recipe } = context;
  const { data: archivedJam, error } = await supabase
    .from("challenges")
    .update({ status: "archived", version: jam.version + 1 })
    .eq("id", jam.id)
    .eq("status", "current")
    .eq("version", expectedVersion)
    .select(currentJamColumns)
    .maybeSingle();

  if (error) {
    return databaseFailure(error, "update the Jam");
  }

  if (!archivedJam) {
    return jamFailure(staleJamMessage);
  }

  revalidateJamPages(archivedJam.slug);
  return jamSuccess(archivedJam, "Current Jam discarded.");
}

async function mutateVisibleCards(
  expectedVersion: number,
  mutation: (
    slots: ReturnType<typeof fromPersistedChallengeCards>,
  ) =>
    | { ok: false; message: string }
    | {
        ok: true;
        slots: ReturnType<typeof fromPersistedChallengeCards>;
        message: string;
      },
) {
  const context = await getOwnedCurrentJam(expectedVersion);

  if (!context.ok) {
    return jamFailure(context.message);
  }

  const { supabase, jam, recipe } = context;
  const result = mutation(fromPersistedChallengeCards(jam.cards, recipe));

  if (!result.ok) {
    return jamFailure(result.message);
  }

  const { data: updatedJam, error } = await supabase
    .from("challenges")
    .update({
      cards: toPersistedChallengeCards(result.slots) as unknown as Json,
      version: jam.version + 1,
    })
    .eq("id", jam.id)
    .eq("status", "current")
    .eq("version", expectedVersion)
    .select(currentJamColumns)
    .maybeSingle();

  if (error) {
    return databaseFailure(error, "update the Jam");
  }

  if (!updatedJam) {
    return jamFailure(staleJamMessage);
  }

  revalidateJamPages(updatedJam.slug);
  return jamSuccess(updatedJam, result.message);
}

async function getOwnedCurrentJam(expectedVersion: number) {
  if (!Number.isInteger(expectedVersion) || expectedVersion < 0) {
    return { ok: false as const, message: "The Jam version is invalid." };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false as const, message: "Sign in to change this Jam." };
  }

  const { data: jam, error } = await supabase
    .from("challenges")
    .select(currentJamColumns)
    .eq("owner_id", user.id)
    .eq("status", "current")
    .maybeSingle();

  if (error) {
    console.error("Failed to load the current Jam", error);
    return { ok: false as const, message: "The Jam could not be loaded. Please try again." };
  }

  if (!jam || jam.version !== expectedVersion) {
    return { ok: false as const, message: staleJamMessage };
  }

  const recipe = getRecipeById(jam.mode_id);

  if (!recipe) {
    return { ok: false as const, message: "This Jam uses an unknown Recipe." };
  }

  return { ok: true as const, supabase, jam, recipe };
}

function jamSuccess(
  jam: {
    slug: string;
    title: string;
    mode_id: string;
    cards: Json;
    discarded_cards: Json;
    timer: Json | null;
    status: string;
    rerolls_remaining: number;
    version: number;
    submissions_close_at_deadline: boolean;
  },
  message: string,
) {
  const recipe = getRecipeById(jam.mode_id);

  if (!recipe) {
    return jamFailure("This Jam uses an unknown Recipe.");
  }

  return {
    ok: true as const,
    message,
    title: jam.title,
    recipeId: recipe.id,
    slots: fromPersistedChallengeCards(jam.cards, recipe),
    discardedCards: fromPersistedDiscardedCards(jam.discarded_cards),
    discardsRemaining: jam.rerolls_remaining,
    timer: parseChallengeTimer(jam.timer),
    status: jam.status as ChallengeStatus,
    slug: jam.slug,
    version: jam.version,
    submissionsCloseAtDeadline: jam.submissions_close_at_deadline,
  };
}

function databaseFailure(error: unknown, operation: string) {
  console.error(`Failed to ${operation}`, error);
  return jamFailure("The Jam could not be updated. Please try again.");
}

function isValidPosition(position: number) {
  return Number.isInteger(position) && position >= 0;
}

function jamFailure(message: string) {
  return {
    ok: false as const,
    message,
    title: null,
    recipeId: null,
    slots: null,
    discardedCards: null,
    discardsRemaining: null,
    timer: null,
    status: null,
    slug: null,
    version: null,
    submissionsCloseAtDeadline: null,
  };
}

function revalidateJamPages(slug: string) {
  revalidatePath("/");
  revalidatePath("/concoct");
  revalidatePath("/jamverse");
  revalidatePath("/creator/[handle]", "page");
  revalidatePath(`/jam/${slug}`);
}

function createChallengeSlug() {
  return `jam-${randomBytes(12).toString("hex")}`;
}

function formatCategory(category: string) {
  return category.charAt(0).toUpperCase() + category.slice(1);
}
