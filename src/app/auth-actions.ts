"use server";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  activeAuthFlowCookieName, authCallbackUrl, authFlowCookieName, authFlowCookiePath, encodeActiveAuthFlow, encodeAuthFlowTransaction,
  getSiteUrl, identityLinkStartStatus, isRecentSignIn, parseActiveAuthFlow, parseOAuthProvider,
} from "@/lib/auth";
import { safeReturnPath } from "@/lib/jamAttempts";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  const next = safeReturnPath(formData.get("next"));
  if (!email) redirect(signInUrl("email-required", next));
  const cookieStore = await cookies();
  if (parseActiveAuthFlow(cookieStore.get(activeAuthFlowCookieName)?.value)) redirect(signInUrl("auth-in-progress", next));
  const nonce = randomBytes(32).toString("hex");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: getSiteUrl() + "/auth/callback?transaction=" + nonce + "&next=" + encodeURIComponent(next) } });
  if (error) {
    console.error("Magic-link sign in failed", { code: error.code });
    redirect(signInUrl("email-start-failed", next));
  }
  cookieStore.set(activeAuthFlowCookieName, encodeActiveAuthFlow("magic", nonce, Date.now() + 15 * 60_000), activeFlowCookieOptions(15 * 60));
  redirect(signInUrl("check-email", next));
}

export async function startOAuthSignIn(formData: FormData) {
  const provider = parseOAuthProvider(formData.get("provider"));
  const next = safeReturnPath(formData.get("next"));
  if (!provider) redirect(signInUrl("oauth-invalid", next));
  const cookieStore = await cookies();
  if (parseActiveAuthFlow(cookieStore.get(activeAuthFlowCookieName)?.value)) redirect(signInUrl("auth-in-progress", next));
  const nonce = randomBytes(32).toString("hex");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: authCallbackUrl("oauth", nonce),
      skipBrowserRedirect: true,
      queryParams: provider === "google" ? { prompt: "select_account" } : undefined,
    },
  });
  if (error || !data.url) {
    console.error("OAuth sign in failed to start", { provider, code: error?.code });
    redirect(signInUrl("oauth-start-failed", next));
  }
  cookieStore.set(authFlowCookieName("oauth"), encodeAuthFlowTransaction({
    flow: "oauth", nonce, provider, next, userId: null, expiresAt: Date.now() + 5 * 60_000,
  }), flowCookieOptions("oauth"));
  cookieStore.set(activeAuthFlowCookieName, encodeActiveAuthFlow("oauth", nonce, Date.now() + 5 * 60_000), activeFlowCookieOptions(5 * 60));
  redirect(data.url);
}

export async function startIdentityLink(formData: FormData) {
  const provider = parseOAuthProvider(formData.get("provider"));
  if (!provider) redirect(profileAuthUrl("link-invalid"));
  const cookieStore = await cookies();
  if (parseActiveAuthFlow(cookieStore.get(activeAuthFlowCookieName)?.value)) redirect(profileAuthUrl("auth-in-progress", provider));
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect(signInUrl("sign-in-required", "/profile"));
  if (user.identities?.some((identity) => identity.provider === provider)) redirect(profileAuthUrl("already-linked", provider));
  if (!isRecentSignIn(user.last_sign_in_at)) redirect(profileAuthUrl("reauth-required", provider));
  const nonce = randomBytes(32).toString("hex");
  const { data, error } = await supabase.auth.linkIdentity({
    provider,
    options: {
      redirectTo: authCallbackUrl("link", nonce),
      skipBrowserRedirect: true,
      queryParams: provider === "google" ? { prompt: "select_account" } : undefined,
    },
  });
  if (error || !data.url) {
    const status = identityLinkStartStatus(error?.code, Boolean(data.url)) ?? "link-start-failed";
    console.error("OAuth identity link failed to start", {
      provider, code: error?.code ?? "missing_authorization_url", status: error?.status,
      errorType: error?.name, hasRedirectUrl: Boolean(data.url), userId: user.id,
    });
    redirect(profileAuthUrl(status, provider));
  }
  cookieStore.set(authFlowCookieName("link"), encodeAuthFlowTransaction({
    flow: "link", nonce, provider, next: "/profile", userId: user.id, expiresAt: Date.now() + 5 * 60_000,
  }), flowCookieOptions("link"));
  cookieStore.set(activeAuthFlowCookieName, encodeActiveAuthFlow("link", nonce, Date.now() + 5 * 60_000), activeFlowCookieOptions(5 * 60));
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  const cookieStore = await cookies();
  cookieStore.delete(activeAuthFlowCookieName);
  redirect("/");
}

function signInUrl(status: string, next: string) { return "/sign-in?status=" + status + "&next=" + encodeURIComponent(next); }
function profileAuthUrl(status: string, provider?: string) { return "/profile?authStatus=" + status + (provider ? "&provider=" + provider : "") + "#sign-in-methods"; }
function activeFlowCookieOptions(maxAge: number) { return { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge }; }
function flowCookieOptions(flow: "oauth" | "link") {
  return { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: authFlowCookiePath(flow), maxAge: 5 * 60 };
}
