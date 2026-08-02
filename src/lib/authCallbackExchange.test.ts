import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, type NextResponse } from "next/server";
import { activeAuthFlowCookieName, authFlowCookieName, encodeActiveAuthFlow, encodeAuthFlowTransaction } from "@/lib/auth";

const userId = "123e4567-e89b-42d3-a456-426614174000";
const otherUserId = "223e4567-e89b-42d3-a456-426614174000";
const mocks = vi.hoisted(() => {
  type Snapshot = { cookies: Map<string, string>; header: string | undefined };
  const state: Snapshot = { cookies: new Map(), header: undefined };
  const exchangeCodeForSession = vi.fn();
  const getUser = vi.fn();
  const checkpoint = vi.fn((): Snapshot => ({ cookies: new Map(state.cookies), header: state.header }));
  const restore = vi.fn((snapshot: Snapshot) => { state.cookies = new Map(snapshot.cookies); state.header = snapshot.header; });
  const applyTo = vi.fn((response: NextResponse) => {
    state.cookies.forEach((value, name) => response.cookies.set(name, value, { path: "/" }));
    if (state.header) response.headers.set("x-auth-step", state.header);
    response.headers.set("x-auth-state-applied", "true");
    response.headers.set("Cache-Control", "private, no-cache, no-store");
    return response;
  });
  return {
    state, exchangeCodeForSession, getUser, checkpoint, restore, applyTo,
    createSupabaseRouteClient: vi.fn(() => ({
      supabase: { auth: { exchangeCodeForSession, getUser } }, checkpoint, restore, applyTo,
    })),
  };
});
vi.mock("@/lib/supabase/route", () => ({ createSupabaseRouteClient: mocks.createSupabaseRouteClient }));

import { GET as magicCallback } from "@/app/auth/callback/route";
import { GET as oauthCallback } from "@/app/auth/oauth/callback/route";
import { GET as linkCallback } from "@/app/auth/link/callback/route";

const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
beforeAll(() => { process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000"; });
afterAll(() => {
  consoleError.mockRestore();
  if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.state.cookies = new Map();
  mocks.state.header = undefined;
  mocks.exchangeCodeForSession.mockImplementation(async () => {
    writeExchangedCookies();
    return { data: { user: { id: userId, identities: [] } }, error: null };
  });
  mocks.getUser.mockResolvedValue({ data: { user: { id: userId, identities: [] } }, error: null });
});

describe("authentication callback cookie rollback", () => {
  it("forwards the exchanged session for a successful magic link", async () => {
    const nonce = "a".repeat(64);
    const response = await magicCallback(magicRequest(nonce));
    expect(response.headers.get("location")).toBe("http://localhost:3000/shelf");
    expect(response.headers.get("set-cookie")).toContain("jamcards-login-session=");
    expect(response.headers.get("set-cookie")).toContain("sb-test-session=exchanged");
  });

  it("restores a fixed magic-link failure when exchange returns an error", async () => {
    mockExchange({ data: { user: null }, error: { code: "bad_code" } });
    const response = await magicCallback(magicRequest("9".repeat(64)));
    expect(response.headers.get("location")).toContain("status=callback-failed");
    expectRejected(response);
  });

  it("returns a fixed magic-link failure when exchange throws", async () => {
    mocks.exchangeCodeForSession.mockImplementationOnce(async () => { writeExchangedCookies(); throw Object.assign(new Error("network"), { code: "network_error" }); });
    const response = await magicCallback(magicRequest("b".repeat(64)));
    expect(response.headers.get("location")).toContain("status=callback-failed");
    expectRejected(response);
  });

  it("forwards OAuth cookies only after refreshed UUID and provider validation", async () => {
    const user = { id: userId, identities: [{ provider: "google" }] };
    mockExchange({ data: { user }, error: null });
    mocks.getUser.mockResolvedValue({ data: { user }, error: null });
    const response = await oauthCallback(oauthRequest("c".repeat(64)));
    expect(response.headers.get("location")).toBe("http://localhost:3000/shelf");
    expect(response.headers.get("set-cookie")).toContain("sb-test-session=exchanged");
    expect(response.headers.get("set-cookie")).toContain("jamcards-login-session=");
  });

  it("rolls back returned and thrown OAuth exchange errors", async () => {
    mockExchange({ data: { user: null }, error: { code: "bad_code" } });
    const returned = await oauthCallback(oauthRequest("d".repeat(64)));
    expect(returned.headers.get("location")).toContain("status=oauth-callback-failed");
    expectRejected(returned);

    mocks.exchangeCodeForSession.mockImplementationOnce(async () => { writeExchangedCookies(); throw Object.assign(new Error("network"), { code: "network_error" }); });
    const thrown = await oauthCallback(oauthRequest("e".repeat(64)));
    expect(thrown.headers.get("location")).toContain("status=oauth-callback-failed");
    expectRejected(thrown);
  });

  it("rolls back when refreshed OAuth getUser throws", async () => {
    mocks.getUser.mockRejectedValueOnce(Object.assign(new Error("network"), { code: "network_error" }));
    const response = await oauthCallback(oauthRequest("f".repeat(64)));
    expect(response.headers.get("location")).toContain("status=oauth-callback-failed");
    expectRejected(response);
  });

  it("rolls back an OAuth identity mismatch", async () => {
    const response = await oauthCallback(oauthRequest("1".repeat(64)));
    expect(response.headers.get("location")).toContain("status=oauth-callback-failed");
    expectRejected(response);
  });

  it("preserves original-session refresh writes when link exchange fails", async () => {
    mocks.getUser.mockImplementationOnce(async () => {
      mocks.state.cookies.set("sb-test-session", "original-refreshed");
      mocks.state.header = "original-refresh";
      return { data: { user: { id: userId, identities: [] } }, error: null };
    });
    mockExchange({ data: { user: null }, error: { code: "bad_code" } });
    const response = await linkCallback(linkRequest("2".repeat(64)));
    expect(response.headers.get("location")).toContain("authStatus=link-callback-failed");
    expect(response.headers.get("set-cookie")).toContain("sb-test-session=original-refreshed");
    expect(response.headers.get("x-auth-step")).toBe("original-refresh");
    expectRejected(response);
  });

  it("returns a fixed link failure when exchange throws", async () => {
    mocks.exchangeCodeForSession.mockImplementationOnce(async () => { writeExchangedCookies(); throw Object.assign(new Error("network"), { code: "network_error" }); });
    const response = await linkCallback(linkRequest("3".repeat(64)));
    expect(response.headers.get("location")).toContain("authStatus=link-callback-failed");
    expectRejected(response);
  });

  it("rolls back a link exchange with the wrong UUID", async () => {
    mockExchange({ data: { user: { id: otherUserId, identities: [{ provider: "discord" }] } }, error: null });
    const response = await linkCallback(linkRequest("4".repeat(64)));
    expect(response.headers.get("location")).toContain("authStatus=link-session-changed");
    expectRejected(response);
  });

  it("rolls back when the same UUID lacks the linked provider", async () => {
    const response = await linkCallback(linkRequest("5".repeat(64)));
    expect(response.headers.get("location")).toContain("authStatus=link-callback-failed");
    expectRejected(response);
  });

  it("rolls back when refreshed link validation returns a different UUID", async () => {
    mocks.getUser.mockResolvedValueOnce({ data: { user: { id: userId, identities: [] } }, error: null })
      .mockResolvedValueOnce({ data: { user: { id: otherUserId, identities: [{ provider: "discord" }] } }, error: null });
    const response = await linkCallback(linkRequest("6".repeat(64)));
    expect(response.headers.get("location")).toContain("authStatus=link-session-changed");
    expectRejected(response);
  });

  it("returns a fixed failure when refreshed link getUser throws", async () => {
    mocks.getUser.mockResolvedValueOnce({ data: { user: { id: userId, identities: [] } }, error: null })
      .mockRejectedValueOnce(Object.assign(new Error("network"), { code: "network_error" }));
    const response = await linkCallback(linkRequest("7".repeat(64)));
    expect(response.headers.get("location")).toContain("authStatus=link-callback-failed");
    expectRejected(response);
  });

  it("forwards a successful same-UUID link without a login marker", async () => {
    const user = { id: userId, identities: [{ provider: "discord" }] };
    mockExchange({ data: { user }, error: null });
    mocks.getUser.mockResolvedValueOnce({ data: { user: { id: userId, identities: [] } }, error: null })
      .mockResolvedValueOnce({ data: { user }, error: null });
    const response = await linkCallback(linkRequest("8".repeat(64)));
    expect(response.headers.get("location")).toBe("http://localhost:3000/account?authStatus=linked&provider=discord#sign-in-methods");
    expect(response.headers.get("set-cookie")).toContain("sb-test-session=exchanged");
    expect(response.headers.get("set-cookie")).not.toContain("jamcards-login-session=");
  });
});

function writeExchangedCookies() {
  mocks.state.cookies.set("sb-test-session", "exchanged");
  mocks.state.cookies.set("sb-test-session.0", "chunk-exchanged-zero");
  mocks.state.cookies.set("sb-test-session.1", "chunk-exchanged-one");
  mocks.state.header = "exchange";
}
function mockExchange(result: unknown) {
  mocks.exchangeCodeForSession.mockImplementationOnce(async () => { writeExchangedCookies(); return result; });
}
function expectRejected(response: NextResponse) {
  const cookies = response.headers.get("set-cookie") ?? "";
  expect(cookies).not.toContain("sb-test-session=exchanged");
  expect(cookies).not.toContain("chunk-exchanged");
}
function magicRequest(nonce: string) {
  return requestWithCookies("/auth/callback?transaction=" + nonce + "&code=one-time&next=%2Fshelf", {
    [activeAuthFlowCookieName]: encodeActiveAuthFlow("magic", nonce, Date.now() + 300_000),
  });
}
function oauthRequest(nonce: string) {
  const transaction = encodeAuthFlowTransaction({ flow: "oauth", nonce, provider: "google", next: "/shelf", userId: null, expiresAt: Date.now() + 300_000 });
  return requestWithCookies("/auth/oauth/callback?transaction=" + nonce + "&code=one-time", {
    [activeAuthFlowCookieName]: encodeActiveAuthFlow("oauth", nonce, Date.now() + 300_000),
    [authFlowCookieName("oauth")]: transaction,
  });
}
function linkRequest(nonce: string) {
  const transaction = encodeAuthFlowTransaction({ flow: "link", nonce, provider: "discord", next: "/account", userId, expiresAt: Date.now() + 300_000 });
  return requestWithCookies("/auth/link/callback?transaction=" + nonce + "&code=one-time", {
    [activeAuthFlowCookieName]: encodeActiveAuthFlow("link", nonce, Date.now() + 300_000),
    [authFlowCookieName("link")]: transaction,
  });
}
function requestWithCookies(path: string, cookies: Record<string, string>) {
  return new NextRequest("http://localhost:3000" + path, { headers: { cookie: Object.entries(cookies).map(([name, value]) => name + "=" + value).join("; ") } });
}
