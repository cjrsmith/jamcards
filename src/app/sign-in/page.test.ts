import React from "react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const getUser = vi.fn();
  const createSupabaseServerClient = vi.fn(async () => ({ auth: { getUser } }));
  return { getUser, createSupabaseServerClient };
});
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mocks.createSupabaseServerClient }));
vi.mock("@/app/auth-actions", () => ({ signIn: vi.fn(), signOut: vi.fn(), startOAuthSignIn: vi.fn() }));

import SignInPage from "./page";

const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
beforeAll(() => vi.stubGlobal("React", React));
afterAll(() => { consoleError.mockRestore(); vi.unstubAllGlobals(); });
beforeEach(() => vi.clearAllMocks());

describe("sign-in status page", () => {
  it("renders the controlled message and sign-in controls on returned getUser error", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: { code: "service_unavailable", message: "secret detail" } });
    const page = await SignInPage({ searchParams: Promise.resolve({ status: "sign-out-failed" }) });
    const text = textContent(page);
    expect(text).toContain("Sign out could not be confirmed. Refresh and try again before leaving this device.");
    expect(text).toMatch(/Continue with\s+Google/);
    expect(consoleError).toHaveBeenCalledWith("Sign-in session check failed", { operation: "get_user", code: "service_unavailable" });
  });

  it("renders the controlled page when getUser throws", async () => {
    mocks.getUser.mockRejectedValue(Object.assign(new Error("secret detail"), { code: "network_error" }));
    const page = await SignInPage({ searchParams: Promise.resolve({ status: "sign-out-failed" }) });
    const text = textContent(page);
    expect(text).toContain("Sign out could not be confirmed. Refresh and try again before leaving this device.");
    expect(text).toContain("Send sign-in link");
    expect(consoleError).toHaveBeenCalledWith("Sign-in session check failed", { operation: "get_user", code: "network_error" });
  });
});

function textContent(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(textContent).join(" ");
  if (value && typeof value === "object" && "props" in value) {
    const props = (value as { props?: { children?: unknown } }).props;
    return textContent(props?.children);
  }
  return "";
}
