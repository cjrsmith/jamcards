import { safeReturnPath } from "@/lib/jamAttempts";

export const oauthProviders = [
  { id: "google", label: "Google", mark: "G" },
  { id: "github", label: "GitHub", mark: "GH" },
  { id: "discord", label: "Discord", mark: "D" },
] as const;
export type OAuthProvider = typeof oauthProviders[number]["id"];
export type AuthFlow = "oauth" | "link";
export type ActiveAuthFlow = "magic" | AuthFlow;
export const activeAuthFlowCookieName = "jamcards-auth-active";

export interface AuthFlowTransaction {
  flow: AuthFlow;
  nonce: string;
  provider: OAuthProvider;
  next: string;
  userId: string | null;
  expiresAt: number;
}

export function parseOAuthProvider(value: unknown): OAuthProvider | null {
  return oauthProviders.find((provider) => provider.id === value)?.id ?? null;
}
export function providerLabel(provider: OAuthProvider) { return oauthProviders.find((candidate) => candidate.id === provider)!.label; }
export function authFlowCookieName(flow: AuthFlow) { return flow === "oauth" ? "jamcards-oauth-flow" : "jamcards-link-flow"; }
export function authFlowCookiePath(flow: AuthFlow) { return flow === "oauth" ? "/auth/oauth/callback" : "/auth/link/callback"; }
export function encodeActiveAuthFlow(flow: ActiveAuthFlow, nonce: string, expiresAt: number) { return encodeURIComponent(JSON.stringify({ flow, nonce, expiresAt })); }
export function parseActiveAuthFlow(value: string | undefined, now = Date.now()): { flow: ActiveAuthFlow; nonce: string; expiresAt: number } | null {
  if (!value || value.length > 300) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as unknown;
    if (!isRecord(parsed) || !["magic", "oauth", "link"].includes(String(parsed.flow)) || !/^[0-9a-f]{64}$/.test(String(parsed.nonce)) ||
      typeof parsed.expiresAt !== "number" || !Number.isInteger(parsed.expiresAt) || parsed.expiresAt <= now || parsed.expiresAt > now + 20 * 60_000) return null;
    return parsed as { flow: ActiveAuthFlow; nonce: string; expiresAt: number };
  } catch { return null; }
}

export function identityLinkStartStatus(errorCode: unknown, hasRedirectUrl: boolean) {
  if (errorCode === "manual_linking_disabled") return "link-not-enabled";
  if (errorCode === "provider_disabled" || errorCode === "oauth_provider_not_supported") return "link-provider-unavailable";
  if (["session_not_found", "session_expired", "refresh_token_not_found", "bad_jwt", "no_authorization"].includes(String(errorCode))) return "link-session-expired";
  if (["over_request_rate_limit", "over_email_send_rate_limit"].includes(String(errorCode))) return "link-rate-limited";
  return hasRedirectUrl ? null : "link-start-failed";
}

export function oauthErrorStatus(error: string | null, flow: AuthFlow) {
  if (error === "access_denied") return flow === "oauth" ? "oauth-cancelled" : "link-cancelled";
  return flow === "oauth" ? "oauth-callback-failed" : "link-callback-failed";
}

export function encodeAuthFlowTransaction(transaction: AuthFlowTransaction) { return encodeURIComponent(JSON.stringify(transaction)); }

export function parseAuthFlowTransaction(value: string | undefined, expectedFlow: AuthFlow, now = Date.now()): AuthFlowTransaction | null {
  if (!value || value.length > 1000) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as unknown;
    if (!isRecord(parsed) || parsed.flow !== expectedFlow || !/^[0-9a-f]{64}$/.test(String(parsed.nonce)) ||
      !parseOAuthProvider(parsed.provider) || typeof parsed.next !== "string" || safeReturnPath(parsed.next) !== parsed.next ||
      typeof parsed.expiresAt !== "number" || !Number.isInteger(parsed.expiresAt) || parsed.expiresAt <= now || parsed.expiresAt > now + 10 * 60_000 ||
      !(parsed.userId === null || (typeof parsed.userId === "string" && isUuid(parsed.userId)))) return null;
    if ((expectedFlow === "link") !== (typeof parsed.userId === "string")) return null;
    return parsed as unknown as AuthFlowTransaction;
  } catch { return null; }
}

export function getSiteUrl() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000");
  let url: URL;
  try { url = new URL(configured); } catch { throw new Error("NEXT_PUBLIC_SITE_URL must be a valid absolute URL."); }
  const localHost = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:" && !localHost) throw new Error("NEXT_PUBLIC_SITE_URL must use HTTPS in production.");
  if (url.protocol !== "https:" && !localHost) throw new Error("NEXT_PUBLIC_SITE_URL must use HTTPS outside local development.");
  return url.origin;
}

export function authCallbackUrl(flow: AuthFlow, nonce: string) {
  const path = flow === "oauth" ? "/auth/oauth/callback" : "/auth/link/callback";
  const url = new URL(path, getSiteUrl());
  url.searchParams.set("transaction", nonce);
  return url.toString();
}
export function isRecentSignIn(lastSignInAt: string | undefined, now = Date.now()) {
  if (!lastSignInAt) return false;
  const signedInAt = new Date(lastSignInAt).getTime();
  return Number.isFinite(signedInAt) && signedInAt <= now && now - signedInAt <= 15 * 60_000;
}

export function signInStatusMessage(value: unknown) {
  const messages: Record<string, string> = {
    "sign-in-required": "Sign in to continue.", "email-required": "Enter your email address.",
    "email-start-failed": "Email sign-in could not be started. Please try again.", "check-email": "Check your email for a sign-in link.",
    "invalid-link": "The sign-in link is invalid or expired.", "callback-failed": "The sign-in link could not be used.",
    "oauth-invalid": "That sign-in request is invalid or expired.", "oauth-cancelled": "Provider sign-in was canceled.",
    "oauth-start-failed": "Provider sign-in could not be started. Please try again.",
    "oauth-callback-failed": "Provider sign-in could not be completed. Please try again.",
    "sign-out-failed": "Sign out could not be confirmed. Refresh and try again before leaving this device.",
    "auth-in-progress": "Another authentication attempt is already in progress. Complete it or wait a few minutes before trying again.",
  };
  return typeof value === "string" ? messages[value] ?? null : null;
}

export function accountAuthStatusMessage(value: unknown, providerValue: unknown) {
  const provider = parseOAuthProvider(providerValue);
  const label = provider ? providerLabel(provider) : "Provider";
  const messages: Record<string, string> = {
    "linked": label + " is now connected to this JamCards account.", "already-linked": label + " is already connected.",
    "link-start-failed": label + " could not be connected. Please try again later.",
    "link-not-enabled": "Account connections are not enabled yet.",
    "link-provider-unavailable": label + " connection is not configured in the active authentication project.",
    "link-session-expired": "Your session expired. Sign in again before connecting " + label + ".",
    "link-rate-limited": "Too many connection attempts. Wait a moment and try again.",
    "link-invalid": "That connection request is invalid or expired.", "link-cancelled": label + " connection was canceled.",
    "link-callback-failed": label + " could not be connected. Please try again.",
    "link-session-changed": "The connection was stopped because the JamCards account changed.",
    "reauth-required": "Sign out and sign back in before connecting another sign-in method.",
    "auth-in-progress": "Another authentication attempt is already in progress. Complete it or wait a few minutes before trying again.",
  };
  return typeof value === "string" ? messages[value] ?? null : null;
}
function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === "object" && !Array.isArray(value); }
function isUuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
