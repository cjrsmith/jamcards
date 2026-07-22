"use server";

import { revalidatePath } from "next/cache";
import { tinyChallengeMode } from "@/data/challengeModes";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/database.types";
import type { ChallengeTimer } from "@/lib/challengeTimer";
import type { PersistedChallengeCard } from "@/lib/persistedChallenge";

const currentChallengeTitle = "Current Tiny Challenge";

export async function saveCurrentChallenge(challengeCards: PersistedChallengeCard[]) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, message: "Sign in to save the current challenge." };
  }

  const { data: currentChallenge, error: currentError } = await supabase
    .from("challenges")
    .select("id")
    .eq("owner_id", user.id)
    .eq("status", "current")
    .maybeSingle();

  if (currentError) {
    return { ok: false, message: currentError.message };
  }

  const payload = {
    title: currentChallengeTitle,
    mode_id: tinyChallengeMode.id,
    cards: challengeCards as unknown as Json,
    status: "current" as const,
  };

  const { error } = currentChallenge
    ? await supabase.from("challenges").update(payload).eq("id", currentChallenge.id)
    : await supabase.from("challenges").insert({
        ...payload,
        owner_id: user.id,
        slug: createChallengeSlug(),
      });

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidatePath("/");
  return { ok: true, message: "Current challenge saved." };
}


export async function saveChallengeTimer(timer: ChallengeTimer | null) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, message: "Sign in to save the challenge timer." };
  }

  const { error } = await supabase
    .from("challenges")
    .update({ timer: timer as unknown as Json | null })
    .eq("owner_id", user.id)
    .eq("status", "current");

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidatePath("/");
  return { ok: true, message: timer ? "Challenge timer saved." : "Challenge timer cleared." };
}

export async function archiveCurrentChallenge() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, message: "Sign in to reset the current challenge." };
  }

  const { error } = await supabase
    .from("challenges")
    .update({ status: "archived" })
    .eq("owner_id", user.id)
    .eq("status", "current");

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidatePath("/");
  return { ok: true, message: "Current challenge archived." };
}

function createChallengeSlug() {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `tiny-${Date.now().toString(36)}-${randomPart}`;
}
