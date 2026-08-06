"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function setJamverseListing(challengeId: string, listed: boolean, jamSlug: string) {
  if (!isUuid(challengeId) || typeof listed !== "boolean" || !/^jam-[a-z0-9-]{1,96}$/.test(jamSlug)) {
    return { ok: false as const, message: "The Jamverse listing request is invalid." };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false as const, message: "Sign in to manage this Jam listing." };
  }

  const { data, error } = await supabase.rpc("set_jamverse_listing", {
    p_challenge_id: challengeId,
    p_listed: listed,
  });

  if (error) {
    console.error("Jamverse listing update failed", {
      code: error.code,
      userId: user.id,
      challengeId,
    });
    return { ok: false as const, message: "The Jamverse listing could not be changed." };
  }

  if (data === "blocked") {
    return {
      ok: false as const,
      message: "This Jam cannot currently be listed in Jamverse.",
    };
  }

  if (data !== "listed" && data !== "unlisted") {
    return { ok: false as const, message: "The Jamverse listing could not be changed." };
  }

  revalidatePath("/");
  revalidatePath("/jamverse");
  revalidatePath("/creator/[handle]", "page");
  revalidatePath("/shelf");
  revalidatePath("/game/[slug]", "page");
  revalidatePath(`/jam/${jamSlug}`);

  const isListed = data === "listed";
  return {
    ok: true as const,
    listed: isListed,
    message: isListed
      ? "This Jam is listed in Jamverse."
      : "Jam removed from Jamverse.",
  };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
