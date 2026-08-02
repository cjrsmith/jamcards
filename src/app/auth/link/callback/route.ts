import { NextResponse, type NextRequest } from "next/server";
import { activeAuthFlowCookieName, authFlowCookieName, authFlowCookiePath, getSiteUrl, oauthErrorStatus, parseActiveAuthFlow, parseAuthFlowTransaction } from "@/lib/auth";
import { createSupabaseRouteClient } from "@/lib/supabase/route";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const transactionId = singleParameter(url, "transaction");
  const activeFlow = parseActiveAuthFlow(request.cookies.get(activeAuthFlowCookieName)?.value);
  const transaction = parseAuthFlowTransaction(request.cookies.get(authFlowCookieName("link"))?.value, "link");
  if (!transaction || !activeFlow || activeFlow.flow !== "link" || transactionId !== transaction.nonce || activeFlow.nonce !== transaction.nonce) return failure("link-invalid", undefined, false);
  const providerError = singleParameter(url, "error");
  if (providerError) {
    const status = oauthErrorStatus(providerError, "link");
    if (status !== "link-cancelled") console.error("Identity provider returned an error", { provider: transaction.provider, error: providerError });
    return failure(status, transaction.provider);
  }
  const code = singleParameter(url, "code");
  if (!code) return failure("link-invalid", transaction.provider);
  const { supabase, applyTo } = createSupabaseRouteClient(request);
  const { data: { user: existingUser } } = await supabase.auth.getUser();
  if (!existingUser || existingUser.id !== transaction.userId) return applyTo(failure("link-session-changed", transaction.provider));
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    console.error("Identity link callback failed", { provider: transaction.provider, code: error?.code, userId: existingUser.id });
    return applyTo(failure("link-callback-failed", transaction.provider));
  }
  if (data.user.id !== existingUser.id) {
    await supabase.auth.signOut({ scope: "local" });
    console.error("Identity link changed authenticated user", { provider: transaction.provider, expectedUserId: existingUser.id, actualUserId: data.user.id });
    return applyTo(failure("link-session-changed", transaction.provider));
  }
  const { data: { user: refreshedUser } } = await supabase.auth.getUser();
  if (!refreshedUser?.identities?.some((identity) => identity.provider === transaction.provider)) {
    console.error("Linked identity was not present after callback", { provider: transaction.provider, userId: existingUser.id });
    return applyTo(failure("link-callback-failed", transaction.provider));
  }
  return applyTo(accountResponse("linked", transaction.provider));
}
function accountResponse(status: string, provider?: string, clearState = true) { const response = NextResponse.redirect(new URL("/account?authStatus=" + status + (provider ? "&provider=" + provider : "") + "#sign-in-methods", getSiteUrl())); if (clearState) clearFlowCookie(response); response.headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate, max-age=0"); return response; }
function failure(status: string, provider?: string, clearState = true) { return accountResponse(status, provider, clearState); }
function clearFlowCookie(response: NextResponse) { response.cookies.set(authFlowCookieName("link"), "", { path: authFlowCookiePath("link"), maxAge: 0 }); response.cookies.delete(activeAuthFlowCookieName); }
function singleParameter(url: URL, name: string) { const values = url.searchParams.getAll(name); return values.length === 1 ? values[0] : null; }
