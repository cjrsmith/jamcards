"use server";

import { revalidatePath } from "next/cache";
import {
  parseCreatorProfile,
  validateCreatorProfile,
  type CreatorProfileErrors,
} from "@/lib/creatorProfile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function saveCreatorProfile(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return profileFailure({ form: "The profile details are invalid." });
  }

  const values = input as Record<string, unknown>;
  if (
    typeof values.handle !== "string" || values.handle.length > 100 ||
    typeof values.displayName !== "string" || values.displayName.length > 200 ||
    typeof values.bio !== "string" || values.bio.length > 1000
  ) {
    return profileFailure({ form: "The profile details are invalid or oversized." });
  }

  const validation = validateCreatorProfile({
    handle: values.handle,
    displayName: values.displayName,
    bio: values.bio,
  });
  if (!validation.ok) {
    return profileFailure(validation.errors);
  }

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return profileFailure({ form: "Sign in to save a creator profile." });
  }

  const value = validation.value;
  const { data, error } = await supabase.rpc("save_creator_profile", {
    p_handle: value.handle,
    p_display_name: value.displayName,
    p_bio: value.bio,
  });

  if (error) {
    console.error("Creator profile save failed", { code: error.code, userId: user.id });
    return error.code === "P2001"
      ? profileFailure({ handle: "That handle is unavailable or locked." })
      : profileFailure({ form: "The creator profile could not be saved. Please try again." });
  }

  const profile = parseCreatorProfile(data);
  if (!profile) {
    return profileFailure({ form: "The creator profile could not be saved." });
  }

  revalidateCreatorPages();
  return { ok: true as const, profile, errors: {}, message: "Creator profile saved." };
}

export async function setCreatorProfilePublished(published: unknown) {
  if (typeof published !== "boolean") {
    return profileFailure({ form: "The publication request is invalid." });
  }

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return profileFailure({ form: "Sign in to publish a creator profile." });
  }

  const { data, error } = await supabase.rpc("set_creator_profile_publication", {
    p_published: published,
  });

  if (error) {
    console.error("Creator profile publication failed", { code: error.code, userId: user.id });
    return profileFailure({
      form: published
        ? "The creator profile could not be published. Save valid profile details first."
        : "The creator profile could not be unpublished.",
    });
  }

  const profile = parseCreatorProfile(data);
  if (!profile) {
    return profileFailure({ form: "The creator profile publication state is invalid." });
  }

  revalidateCreatorPages();
  return {
    ok: true as const,
    profile,
    errors: {},
    message: published
      ? "Creator profile published."
      : "Creator profile unpublished. Listed Jams remain public.",
  };
}

function profileFailure(errors: CreatorProfileErrors) {
  return {
    ok: false as const,
    profile: null,
    errors,
    message: errors.form ?? "Check the highlighted profile fields.",
  };
}

function revalidateCreatorPages() {
  revalidatePath("/profile");
  revalidatePath("/jamverse");
  revalidatePath("/creator/[handle]", "page");
}
