import { NextResponse, type NextRequest } from "next/server";
import { activeAuthFlowCookieName, authFlowCookieName, authFlowCookiePath, getSiteUrl, oauthErrorStatus, parseActiveAuthFlow, parseAuthFlowTransaction } from "@/lib/auth";
import { createSupabaseRouteClient } from "@/lib/supabase/route";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const transactionId = singleParameter(url, "transaction");
  const activeFlow = parseActiveAuthFlow(request.cookies.get(activeAuthFlowCookieName)?.value);
  const transaction = parseAuthFlowTransaction(request.cookies.get(authFlowCookieName("oauth"))?.value, "oauth");
  if (!transaction || !activeFlow || activeFlow.flow !== "oauth" || transactionId !== transaction.nonce || activeFlow.nonce !== transaction.nonce) return failure("oauth-invalid", "/", false);
  const providerError = singleParameter(url, "error");
  if (providerError) {
    const status = oauthErrorStatus(providerError, "oauth");
    if (status !== "oauth-cancelled") console.error("OAuth provider returned an error", { provider: transaction.provider, error: providerError });
    return failure(status, transaction.next);
  }
  const code = singleParameter(url, "code");
  if (!code) return failure("oauth-invalid", transaction.next);
  const { supabase, applyTo } = createSupabaseRouteClient(request);
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    console.error("OAuth callback failed", { provider: transaction.provider, code: error?.code });
    return applyTo(failure("oauth-callback-failed", transaction.next));
  }
  const { data: { user: refreshedUser } } = await supabase.auth.getUser();
  if (!refreshedUser?.identities?.some((identity) => identity.provider === transaction.provider)) {
    await supabase.auth.signOut({ scope: "local" });
    console.error("OAuth callback provider identity mismatch", { provider: transaction.provider, userId: data.user.id });
    return applyTo(failure("oauth-callback-failed", transaction.next));
  }
  const response = NextResponse.redirect(new URL(transaction.next, getSiteUrl()));
  response.cookies.set("jamcards-login-session", crypto.randomUUID(), { httpOnly: true, path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  clearFlowCookie(response);
  return applyTo(response);
}
function failure(status: string, next: string, clearState = true) { const response = NextResponse.redirect(new URL("/sign-in?status=" + status + "&next=" + encodeURIComponent(next), getSiteUrl())); if (clearState) clearFlowCookie(response); response.headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate, max-age=0"); return response; }
function clearFlowCookie(response: NextResponse) { response.cookies.set(authFlowCookieName("oauth"), "", { path: authFlowCookiePath("oauth"), maxAge: 0 }); response.cookies.delete(activeAuthFlowCookieName); }
function singleParameter(url: URL, name: string) { const values = url.searchParams.getAll(name); return values.length === 1 ? values[0] : null; }
