"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signInOwner(formData: FormData) {
  const email = String(formData.get("email") || "").trim();

  if (!email) {
    redirect("/owner?message=Enter%20your%20email%20address");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${getSiteUrl()}/auth/callback`,
    },
  });

  if (error) {
    redirect(`/owner?message=${encodeURIComponent(error.message)}`);
  }

  redirect("/owner?message=Check%20your%20email%20for%20a%20sign-in%20link");
}

export async function signOutOwner() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/owner?message=Signed%20out");
}

function getSiteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
}

