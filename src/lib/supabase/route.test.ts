import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

type CookieWrite = { name: string; value: string; options: { maxAge?: number; path?: string } };
type CookieAdapter = {
  getAll: () => { name: string; value: string }[];
  setAll: (cookies: CookieWrite[], headers: Record<string, string>) => void;
};

const mocks = vi.hoisted(() => ({
  adapter: null as CookieAdapter | null,
  createServerClient: vi.fn((_url: string, _key: string, options: { cookies: CookieAdapter }) => {
    mocks.adapter = options.cookies;
    return {};
  }),
}));
vi.mock("@supabase/ssr", () => ({ createServerClient: mocks.createServerClient }));

import { createSupabaseRouteClient } from "./route";

const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
beforeAll(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-key";
});
afterAll(() => {
  if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
  if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
});
beforeEach(() => { mocks.adapter = null; vi.clearAllMocks(); });

describe("Supabase route cookie adapter", () => {
  it("exposes effective writes and deletions across chunked cookies", () => {
    createSupabaseRouteClient(new NextRequest("http://localhost/callback", { headers: { cookie: "sb-auth.0=old-zero; sb-auth.1=old-one; other=kept" } }));
    const adapter = requireAdapter();
    adapter.setAll([
      { name: "sb-auth.0", value: "new-zero", options: { path: "/" } },
      { name: "sb-auth.2", value: "new-two", options: { path: "/" } },
    ], {});
    expect(Object.fromEntries(adapter.getAll().map(({ name, value }) => [name, value]))).toEqual({
      "sb-auth.0": "new-zero", "sb-auth.1": "old-one", "sb-auth.2": "new-two", other: "kept",
    });
    adapter.setAll([{ name: "sb-auth.0", value: "", options: { path: "/", maxAge: 0 } }], {});
    expect(adapter.getAll().some(({ name }) => name === "sb-auth.0")).toBe(false);
    expect(adapter.getAll()).toContainEqual({ name: "sb-auth.2", value: "new-two" });
  });

  it("restores effective cookies and pending writes to a checkpoint", () => {
    const { checkpoint, restore, applyTo } = createSupabaseRouteClient(new NextRequest("http://localhost/callback"));
    const adapter = requireAdapter();
    adapter.setAll([{ name: "sb-original", value: "refreshed", options: { path: "/" } }], { "x-auth-step": "original-refresh" });
    const beforeExchange = checkpoint();
    adapter.setAll([
      { name: "sb-exchanged.0", value: "chunk-zero", options: { path: "/" } },
      { name: "sb-exchanged.1", value: "chunk-one", options: { path: "/" } },
    ], { "x-auth-step": "exchange" });
    restore(beforeExchange);
    expect(adapter.getAll()).toContainEqual({ name: "sb-original", value: "refreshed" });
    expect(adapter.getAll().some(({ name }) => name.startsWith("sb-exchanged"))).toBe(false);
    const response = applyTo(NextResponse.json({ ok: false }));
    expect(response.headers.get("set-cookie")).toContain("sb-original=refreshed");
    expect(response.headers.get("set-cookie")).not.toContain("sb-exchanged");
    expect(response.headers.get("x-auth-step")).toBe("original-refresh");
  });

  it("applies only the latest cookie and header write", () => {
    const { applyTo } = createSupabaseRouteClient(new NextRequest("http://localhost/callback"));
    const adapter = requireAdapter();
    adapter.setAll([{ name: "sb-test-session", value: "exchanged", options: { path: "/" } }], { "x-auth-step": "exchange" });
    adapter.setAll([{ name: "sb-test-session", value: "", options: { path: "/", maxAge: 0 } }], { "x-auth-step": "sign-out" });
    const response = applyTo(NextResponse.json({ ok: false }));
    expect(response.headers.get("set-cookie")).not.toContain("exchanged");
    expect(response.headers.get("set-cookie")).toContain("sb-test-session=");
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(response.headers.get("x-auth-step")).toBe("sign-out");
  });
});

function requireAdapter() {
  if (!mocks.adapter) throw new Error("Cookie adapter was not captured");
  return mocks.adapter;
}
