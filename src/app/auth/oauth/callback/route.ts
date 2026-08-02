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
    if (status !== "oauth-cancelled") console.error("OAuth provider returned an error", { provider: transaction.provider, code: errorCode(providerError) });
    return failure(status, transaction.next);
  }
  const code = singleParameter(url, "code");
  if (!code) return failure("oauth-invalid", transaction.next);
  const { supabase, checkpoint, restore, applyTo } = createSupabaseRouteClient(request);
  const beforeExchange = checkpoint();
  const rollback = () => { restore(beforeExchange); return applyTo(failure("oauth-callback-failed", transaction.next)); };
  let exchange: Awaited<ReturnType<typeof supabase.auth.exchangeCodeForSession>>;
  try {
    exchange = await supabase.auth.exchangeCodeForSession(code);
  } catch (error) {
    console.error("OAuth callback failed", { provider: transaction.provider, code: errorCode(error) });
    return rollback();
  }
  if (exchange.error || !exchange.data.user) {
    console.error("OAuth callback failed", { provider: transaction.provider, userId: exchange.data.user?.id, code: errorCode(exchange.error) });
    return rollback();
  }
  const exchangedUser = exchange.data.user;
  let refreshed: Awaited<ReturnType<typeof supabase.auth.getUser>>;
  try {
    refreshed = await supabase.auth.getUser();
  } catch (error) {
    console.error("OAuth callback identity validation failed", { provider: transaction.provider, userId: exchangedUser.id, code: errorCode(error) });
    return rollback();
  }
  const refreshedUser = refreshed.data.user;
  if (refreshed.error || refreshedUser?.id !== exchangedUser.id || !refreshedUser.identities?.some((identity) => identity.provider === transaction.provider)) {
    console.error("OAuth callback identity validation failed", { provider: transaction.provider, userId: refreshedUser?.id ?? exchangedUser.id, code: errorCode(refreshed.error) });
    return rollback();
  }
  const response = NextResponse.redirect(new URL(transaction.next, getSiteUrl()));
  response.cookies.set("jamcards-login-session", crypto.randomUUID(), { httpOnly: true, path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  clearFlowCookie(response);
  return applyTo(response);
}
function errorCode(value: unknown) { const code = value && typeof value === "object" && "code" in value ? value.code : value; return typeof code === "string" && /^[a-z0-9_.:-]{1,100}$/i.test(code) ? code : undefined; }
function failure(status: string, next: string, clearState = true) { const response = NextResponse.redirect(new URL("/sign-in?status=" + status + "&next=" + encodeURIComponent(next), getSiteUrl())); if (clearState) clearFlowCookie(response); response.headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate, max-age=0"); return response; }
function clearFlowCookie(response: NextResponse) { response.cookies.set(authFlowCookieName("oauth"), "", { path: authFlowCookiePath("oauth"), maxAge: 0 }); response.cookies.delete(activeAuthFlowCookieName); }
function singleParameter(url: URL, name: string) { const values = url.searchParams.getAll(name); return values.length === 1 ? values[0] : null; }
