import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { activeAuthFlowCookieName, authFlowCookieName, encodeActiveAuthFlow, encodeAuthFlowTransaction } from "@/lib/auth";
import { GET as magicCallback } from "@/app/auth/callback/route";
import { GET as oauthCallback } from "@/app/auth/oauth/callback/route";
import { GET as linkCallback } from "@/app/auth/link/callback/route";

const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
beforeAll(() => { process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000"; });
afterAll(() => {
  if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
});

describe("authentication callback failures", () => {
  it("rejects an invalid magic-link callback without caching it", async () => {
    const response = await magicCallback(new NextRequest("http://localhost:3000/auth/callback?next=/shelf"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("status=invalid-link");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("rejects a stale OAuth callback without clearing the current flow", async () => {
    const nonce = "a".repeat(64);
    const transaction = encodeAuthFlowTransaction({ flow: "oauth", nonce, provider: "google", next: "/", userId: null, expiresAt: Date.now() + 300_000 });
    const active = encodeActiveAuthFlow("oauth", nonce, Date.now() + 300_000);
    const request = new NextRequest("http://localhost:3000/auth/oauth/callback?transaction=stale", { headers: { cookie: authFlowCookieName("oauth") + "=" + transaction + "; " + activeAuthFlowCookieName + "=" + active } });
    const response = await oauthCallback(request);
    expect(response.headers.get("location")).toContain("status=oauth-invalid");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("rejects an unbound identity-link callback without changing accounts", async () => {
    const response = await linkCallback(new NextRequest("http://localhost:3000/auth/link/callback?transaction=forged"));
    expect(response.headers.get("location")).toBe("http://localhost:3000/account?authStatus=link-invalid#sign-in-methods");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
});
