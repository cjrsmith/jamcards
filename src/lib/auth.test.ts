import { describe, expect, it } from "vitest";
import {
  encodeActiveAuthFlow, encodeAuthFlowTransaction, getSiteUrl, identityLinkStartStatus, isRecentSignIn, oauthErrorStatus, parseActiveAuthFlow, parseAuthFlowTransaction,
  parseOAuthProvider, accountAuthStatusMessage, signInStatusMessage,
  type AuthFlowTransaction,
} from "@/lib/auth";

const now = new Date("2026-07-30T12:00:00Z").getTime();
const oauthTransaction: AuthFlowTransaction = {
  flow: "oauth",
  nonce: "a".repeat(64),
  provider: "google",
  next: "/jam/jam-example",
  userId: null,
  expiresAt: now + 300_000,
};

describe("OAuth providers", () => {
  it("allows only configured providers", () => {
    expect(parseOAuthProvider("google")).toBe("google");
    expect(parseOAuthProvider("github")).toBe("github");
    expect(parseOAuthProvider("discord")).toBe("discord");
    expect(parseOAuthProvider("gitlab")).toBeNull();
  });
});

describe("auth flow transactions", () => {
  it("serializes active PKCE starts across authentication methods", () => {
    expect(parseActiveAuthFlow(encodeActiveAuthFlow("magic", "b".repeat(64), now + 300_000), now)).toEqual({ flow: "magic", nonce: "b".repeat(64), expiresAt: now + 300_000 });
    expect(parseActiveAuthFlow(encodeActiveAuthFlow("oauth", "c".repeat(64), now), now)).toBeNull();
  });
  it("round-trips a valid OAuth transaction", () => {
    expect(parseAuthFlowTransaction(encodeAuthFlowTransaction(oauthTransaction), "oauth", now)).toEqual(oauthTransaction);
  });

  it("rejects expired, unsafe, and wrong-purpose transactions", () => {
    expect(parseAuthFlowTransaction(encodeAuthFlowTransaction({ ...oauthTransaction, expiresAt: now }), "oauth", now)).toBeNull();
    expect(parseAuthFlowTransaction(encodeAuthFlowTransaction({ ...oauthTransaction, next: "https://evil.example" }), "oauth", now)).toBeNull();
    expect(parseAuthFlowTransaction(encodeAuthFlowTransaction(oauthTransaction), "link", now)).toBeNull();
  });

  it("requires linking transactions to bind an existing user", () => {
    const link = { ...oauthTransaction, flow: "link" as const, userId: "123e4567-e89b-42d3-a456-426614174000" };
    expect(parseAuthFlowTransaction(encodeAuthFlowTransaction(link), "link", now)).toEqual(link);
    expect(parseAuthFlowTransaction(encodeAuthFlowTransaction({ ...link, userId: null }), "link", now)).toBeNull();
  });
});

describe("site URL", () => {
  it("requires HTTPS for non-local production origins", () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
    expect(getSiteUrl()).toBe("http://localhost:3000");
    process.env.NEXT_PUBLIC_SITE_URL = "http://jamcards.example";
    expect(() => getSiteUrl()).toThrow("HTTPS");
    process.env.NODE_ENV = originalNodeEnv;
    if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
  });
});

describe("authentication status", () => {
  it("maps identity-link configuration and session failures", () => {
    expect(identityLinkStartStatus("manual_linking_disabled", false)).toBe("link-not-enabled");
    expect(identityLinkStartStatus("provider_disabled", false)).toBe("link-provider-unavailable");
    expect(identityLinkStartStatus("session_expired", false)).toBe("link-session-expired");
    expect(accountAuthStatusMessage("link-not-enabled", "github")).toBe("Account connections are not enabled yet.");
  });

  it("distinguishes provider cancellation from provider failure", () => {
    expect(oauthErrorStatus("access_denied", "oauth")).toBe("oauth-cancelled");
    expect(oauthErrorStatus("server_error", "link")).toBe("link-callback-failed");
  });

  it("does not reflect arbitrary query-string messages", () => {
    expect(signInStatusMessage("sign-out-failed")).toBe("Sign out could not be confirmed. Refresh and try again before leaving this device.");
    expect(signInStatusMessage("Click this malicious link")).toBeNull();
    expect(accountAuthStatusMessage("linked", "google")).toContain("Google");
    expect(accountAuthStatusMessage("linked", "discord")).toContain("Discord");
  });

  it("requires a recent sign-in before linking", () => {
    expect(isRecentSignIn("2026-07-30T11:50:00Z", now)).toBe(true);
    expect(isRecentSignIn("2026-07-30T11:40:00Z", now)).toBe(false);
  });
});
