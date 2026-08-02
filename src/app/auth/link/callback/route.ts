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
    if (status !== "link-cancelled") console.error("Identity provider returned an error", { provider: transaction.provider, code: errorCode(providerError) });
    return failure(status, transaction.provider);
  }
  const code = singleParameter(url, "code");
  if (!code) return failure("link-invalid", transaction.provider);
  const { supabase, checkpoint, restore, applyTo } = createSupabaseRouteClient(request);
  let existing: Awaited<ReturnType<typeof supabase.auth.getUser>>;
  try {
    existing = await supabase.auth.getUser();
  } catch (error) {
    console.error("Identity link session validation failed", { provider: transaction.provider, userId: transaction.userId, code: errorCode(error) });
    return applyTo(failure("link-session-changed", transaction.provider));
  }
  const existingUser = existing.data.user;
  if (existing.error || !existingUser || existingUser.id !== transaction.userId) return applyTo(failure("link-session-changed", transaction.provider));
  const beforeExchange = checkpoint();
  const rollback = (status: "link-callback-failed" | "link-session-changed") => { restore(beforeExchange); return applyTo(failure(status, transaction.provider)); };
  let exchange: Awaited<ReturnType<typeof supabase.auth.exchangeCodeForSession>>;
  try {
    exchange = await supabase.auth.exchangeCodeForSession(code);
  } catch (error) {
    console.error("Identity link callback failed", { provider: transaction.provider, userId: existingUser.id, code: errorCode(error) });
    return rollback("link-callback-failed");
  }
  if (exchange.error || !exchange.data.user) {
    console.error("Identity link callback failed", { provider: transaction.provider, userId: existingUser.id, code: errorCode(exchange.error) });
    return rollback("link-callback-failed");
  }
  if (exchange.data.user.id !== transaction.userId) {
    console.error("Identity link changed authenticated user", { provider: transaction.provider, userId: exchange.data.user.id });
    return rollback("link-session-changed");
  }
  let refreshed: Awaited<ReturnType<typeof supabase.auth.getUser>>;
  try {
    refreshed = await supabase.auth.getUser();
  } catch (error) {
    console.error("Linked identity validation failed", { provider: transaction.provider, userId: exchange.data.user.id, code: errorCode(error) });
    return rollback("link-callback-failed");
  }
  const refreshedUser = refreshed.data.user;
  const uuidMismatch = refreshedUser?.id !== transaction.userId;
  const providerMismatch = !refreshedUser?.identities?.some((identity) => identity.provider === transaction.provider);
  if (refreshed.error || uuidMismatch || providerMismatch) {
    console.error("Linked identity validation failed", { provider: transaction.provider, userId: refreshedUser?.id ?? exchange.data.user.id, code: errorCode(refreshed.error) });
    return rollback(uuidMismatch ? "link-session-changed" : "link-callback-failed");
  }
  return applyTo(accountResponse("linked", transaction.provider));
}
function errorCode(value: unknown) { const code = value && typeof value === "object" && "code" in value ? value.code : value; return typeof code === "string" && /^[a-z0-9_.:-]{1,100}$/i.test(code) ? code : undefined; }
function accountResponse(status: string, provider?: string, clearState = true) { const response = NextResponse.redirect(new URL("/account?authStatus=" + status + (provider ? "&provider=" + provider : "") + "#sign-in-methods", getSiteUrl())); if (clearState) clearFlowCookie(response); response.headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate, max-age=0"); return response; }
function failure(status: string, provider?: string, clearState = true) { return accountResponse(status, provider, clearState); }
function clearFlowCookie(response: NextResponse) { response.cookies.set(authFlowCookieName("link"), "", { path: authFlowCookiePath("link"), maxAge: 0 }); response.cookies.delete(activeAuthFlowCookieName); }
function singleParameter(url: URL, name: string) { const values = url.searchParams.getAll(name); return values.length === 1 ? values[0] : null; }
