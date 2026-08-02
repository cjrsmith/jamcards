import { NextResponse, type NextRequest } from "next/server";
import { activeAuthFlowCookieName, getSiteUrl, parseActiveAuthFlow } from "@/lib/auth";
import { safeReturnPath } from "@/lib/jamAttempts";
import { createSupabaseRouteClient } from "@/lib/supabase/route";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const transactionId = singleParameter(requestUrl, "transaction");
  const activeFlow = parseActiveAuthFlow(request.cookies.get(activeAuthFlowCookieName)?.value);
  const code = singleParameter(requestUrl, "code");
  const next = safeReturnPath(singleParameter(requestUrl, "next"));
  if (!activeFlow || activeFlow.flow !== "magic" || transactionId !== activeFlow.nonce) return signInFailure("invalid-link", next, false);
  if (!code) return signInFailure("invalid-link", next);
  const { supabase, checkpoint, restore, applyTo } = createSupabaseRouteClient(request);
  const beforeExchange = checkpoint();
  let exchange: Awaited<ReturnType<typeof supabase.auth.exchangeCodeForSession>>;
  try {
    exchange = await supabase.auth.exchangeCodeForSession(code);
  } catch (error) {
    restore(beforeExchange);
    console.error("Authentication callback failed", { flow: "magic", code: errorCode(error) });
    return applyTo(signInFailure("callback-failed", next));
  }
  if (exchange.error || !exchange.data.user) {
    restore(beforeExchange);
    console.error("Authentication callback failed", { flow: "magic", code: errorCode(exchange.error) });
    return applyTo(signInFailure("callback-failed", next));
  }
  const response = NextResponse.redirect(new URL(next, getSiteUrl()));
  response.cookies.set("jamcards-login-session", crypto.randomUUID(), sessionCookieOptions());
  response.cookies.delete(activeAuthFlowCookieName);
  return applyTo(response);
}
function errorCode(value: unknown) { const code = value && typeof value === "object" && "code" in value ? value.code : value; return typeof code === "string" && /^[a-z0-9_.:-]{1,100}$/i.test(code) ? code : undefined; }
function signInFailure(status: string, next: string, clearActive = true) { const response = NextResponse.redirect(new URL("/sign-in?status=" + status + "&next=" + encodeURIComponent(next), getSiteUrl())); if (clearActive) response.cookies.delete(activeAuthFlowCookieName); response.headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate, max-age=0"); return response; }
function singleParameter(url: URL, name: string) { const values = url.searchParams.getAll(name); return values.length === 1 ? values[0] : null; }
function sessionCookieOptions() { return { httpOnly: true, path: "/", sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" }; }
