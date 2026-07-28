"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") || "").trim();

  if (!email) {
    redirect("/sign-in?message=Enter%20your%20email%20address");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${getSiteUrl()}/auth/callback`,
    },
  });

  if (error) {
    console.error("Magic-link sign in failed", error);
    redirect("/sign-in?message=Sign-in%20could%20not%20be%20started.%20Please%20try%20again");
  }

  redirect("/sign-in?message=Check%20your%20email%20for%20a%20sign-in%20link");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
}

function getSiteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
}
