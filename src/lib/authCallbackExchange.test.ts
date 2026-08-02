import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, type NextResponse } from "next/server";
import {
  activeAuthFlowCookieName, authFlowCookieName, encodeActiveAuthFlow,
  encodeAuthFlowTransaction,
} from "@/lib/auth";

const mocks = vi.hoisted(() => {
  const exchangeCodeForSession = vi.fn();
  const getUser = vi.fn();
  const signOut = vi.fn();
  const applyTo = vi.fn((response: NextResponse) => {
    response.cookies.set("sb-test-session", "forwarded", { path: "/" });
    response.headers.set("x-auth-state-applied", "true");
    response.headers.set("Cache-Control", "private, no-cache, no-store");
    return response;
  });
  return {
    exchangeCodeForSession, getUser, signOut, applyTo,
    createSupabaseRouteClient: vi.fn(() => ({
      supabase: { auth: { exchangeCodeForSession, getUser, signOut } }, applyTo,
    })),
  };
});

vi.mock("@/lib/supabase/route", () => ({ createSupabaseRouteClient: mocks.createSupabaseRouteClient }));

import { GET as magicCallback } from "@/app/auth/callback/route";
import { GET as oauthCallback } from "@/app/auth/oauth/callback/route";
import { GET as linkCallback } from "@/app/auth/link/callback/route";

const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
const userId = "123e4567-e89b-42d3-a456-426614174000";
beforeAll(() => { process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000"; });
afterAll(() => {
  consoleError.mockRestore();
  if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.exchangeCodeForSession.mockResolvedValue({ data: { user: { id: userId, identities: [] } }, error: null });
  mocks.getUser.mockResolvedValue({ data: { user: { id: userId, identities: [] } }, error: null });
  mocks.signOut.mockResolvedValue({ error: null });
});

describe("successful authentication callbacks", () => {
  it("forwards auth cookies and creates the JamCards login session for a magic link", async () => {
    const nonce = "a".repeat(64);
    const request = requestWithCookies("/auth/callback?transaction=" + nonce + "&code=one-time&next=%2Fshelf", {
      [activeAuthFlowCookieName]: encodeActiveAuthFlow("magic", nonce, Date.now() + 300_000),
    });
    const response = await magicCallback(request);
    expect(response.headers.get("location")).toBe("http://localhost:3000/shelf");
    expect(response.headers.get("set-cookie")).toContain("jamcards-login-session=");
    expect(response.headers.get("set-cookie")).toContain("sb-test-session=forwarded");
    expect(response.headers.get("x-auth-state-applied")).toBe("true");
  });

  it("completes provider sign-in only when the expected identity is present", async () => {
    const nonce = "b".repeat(64);
    mocks.exchangeCodeForSession.mockResolvedValue({ data: { user: { id: userId, identities: [{ provider: "google" }] } }, error: null });
    mocks.getUser.mockResolvedValue({ data: { user: { id: userId, identities: [{ provider: "google" }] } }, error: null });
    const response = await oauthCallback(oauthRequest(nonce));
    expect(response.headers.get("location")).toBe("http://localhost:3000/shelf");
    expect(response.headers.get("set-cookie")).toContain("jamcards-login-session=");
  });

  it("signs out a post-exchange provider mismatch", async () => {
    const nonce = "c".repeat(64);
    const response = await oauthCallback(oauthRequest(nonce));
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(response.headers.get("location")).toContain("status=oauth-callback-failed");
  });

  it("keeps the same UUID when linking and does not create a login-session marker", async () => {
    const nonce = "d".repeat(64);
    const user = { id: userId, identities: [{ provider: "discord" }] };
    mocks.exchangeCodeForSession.mockResolvedValue({ data: { user }, error: null });
    mocks.getUser.mockResolvedValue({ data: { user }, error: null });
    const transaction = encodeAuthFlowTransaction({ flow: "link", nonce, provider: "discord", next: "/account", userId, expiresAt: Date.now() + 300_000 });
    const response = await linkCallback(requestWithCookies("/auth/link/callback?transaction=" + nonce + "&code=one-time", {
      [activeAuthFlowCookieName]: encodeActiveAuthFlow("link", nonce, Date.now() + 300_000),
      [authFlowCookieName("link")]: transaction,
    }));
    expect(response.headers.get("location")).toBe("http://localhost:3000/account?authStatus=linked&provider=discord#sign-in-methods");
    expect(response.headers.get("set-cookie")).not.toContain("jamcards-login-session=");
    expect(mocks.signOut).not.toHaveBeenCalled();
  });
});

function oauthRequest(nonce: string) {
  const transaction = encodeAuthFlowTransaction({ flow: "oauth", nonce, provider: "google", next: "/shelf", userId: null, expiresAt: Date.now() + 300_000 });
  return requestWithCookies("/auth/oauth/callback?transaction=" + nonce + "&code=one-time", {
    [activeAuthFlowCookieName]: encodeActiveAuthFlow("oauth", nonce, Date.now() + 300_000),
    [authFlowCookieName("oauth")]: transaction,
  });
}
function requestWithCookies(path: string, cookies: Record<string, string>) {
  return new NextRequest("http://localhost:3000" + path, { headers: { cookie: Object.entries(cookies).map(([name, value]) => name + "=" + value).join("; ") } });
}
