"use server";

import { revalidatePath } from "next/cache";
import { isAllowedAccountAvatarPath, isInactiveAccountAvatarPath, parseAccountAvatarProfile } from "@/lib/accountIdentity";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function saveMyAccountAvatar(path: unknown) {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return { ok: false as const, path: null, message: "Sign in again before saving your avatar." };
  if (!isAllowedAccountAvatarPath(user.id, path)) return { ok: false as const, path: null, message: "The account avatar path is invalid." };

  const { data: previousData, error: previousError } = await supabase.rpc("get_my_account_profile");
  const previousProfile = previousData === null ? null : parseAccountAvatarProfile(previousData);
  if (previousError || (previousData !== null && !previousProfile)) {
    console.error("Previous account avatar load failed", { code: previousError?.code, userId: user.id });
    return { ok: false as const, path: null, message: "Your current avatar could not be loaded. Please try again." };
  }
  if (!isInactiveAccountAvatarPath(user.id, previousProfile?.avatarPath ?? null, path)) {
    return { ok: false as const, path: null, message: "Choose the inactive account avatar slot." };
  }

  const { error } = await supabase.rpc("set_my_account_avatar", { p_avatar_path: path });
  if (error) {
    console.error("Account avatar save failed", { code: error.code, userId: user.id });
    return { ok: false as const, path: null, message: "Your uploaded avatar could not be saved. Please try again." };
  }
  revalidateAccountChrome();
  return { ok: true as const, path, message: "Account avatar updated." };
}

export async function removeMyAccountAvatar() {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return { ok: false as const, message: "Sign in again before removing your avatar." };
  const { error: clearError } = await supabase.rpc("set_my_account_avatar", { p_avatar_path: null });
  if (clearError) {
    console.error("Account avatar pointer clear failed", { code: clearError.code, userId: user.id });
    return { ok: false as const, message: "Your avatar could not be removed. Please try again." };
  }
  revalidateAccountChrome();
  return { ok: true as const, message: "Account avatar removed." };
}

function revalidateAccountChrome() {
  revalidatePath("/", "layout");
  revalidatePath("/account");
}
