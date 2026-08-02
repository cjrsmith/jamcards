import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { activeAuthFlowCookieName, authFlowCookieName, authFlowCookiePath } from "@/lib/auth";

const mocks = vi.hoisted(() => {
  const set = vi.fn();
  const cookies = vi.fn(async () => ({ set }));
  const redirect = vi.fn((url: string) => { throw new Error("REDIRECT:" + url); });
  const supabaseSignOut = vi.fn();
  const createSupabaseServerClient = vi.fn(async () => ({ auth: { signOut: supabaseSignOut } }));
  const createSupabaseServerActionClient = vi.fn(async () => ({ auth: { signOut: supabaseSignOut } }));
  return { set, cookies, redirect, supabaseSignOut, createSupabaseServerClient, createSupabaseServerActionClient };
});
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
  createSupabaseServerActionClient: mocks.createSupabaseServerActionClient,
}));

import { signOut } from "./auth-actions";

const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
afterAll(() => consoleError.mockRestore());
beforeEach(() => {
  vi.clearAllMocks();
  mocks.set.mockImplementation(() => undefined);
  mocks.supabaseSignOut.mockResolvedValue({ error: null });
});

describe("signOut", () => {
  it("uses local scope, clears all flow state and the login marker on success", async () => {
    await expect(signOut()).rejects.toThrow("REDIRECT:/");
    expect(mocks.createSupabaseServerActionClient).toHaveBeenCalledOnce();
    expect(mocks.supabaseSignOut).toHaveBeenCalledWith({ scope: "local" });
    expect(mocks.set.mock.calls).toEqual([
      [activeAuthFlowCookieName, "", { path: "/", maxAge: 0 }],
      [authFlowCookieName("oauth"), "", { path: authFlowCookiePath("oauth"), maxAge: 0 }],
      [authFlowCookieName("link"), "", { path: authFlowCookiePath("link"), maxAge: 0 }],
      ["jamcards-login-session", "", { path: "/", maxAge: 0 }],
    ]);
    expect(mocks.redirect).toHaveBeenCalledWith("/");
  });

  it("retains the login marker and redirects to a retryable state on returned error", async () => {
    mocks.supabaseSignOut.mockResolvedValue({ error: { code: "session_not_found", name: "AuthError", message: "secret detail" } });
    await expect(signOut()).rejects.toThrow("REDIRECT:/sign-in?status=sign-out-failed&next=%2F");
    expectFlowCookiesOnly();
    expect(consoleError).toHaveBeenCalledWith("Sign out could not be confirmed", { code: "session_not_found", name: "AuthError" });
  });

  it("retains the login marker and handles a thrown sign-out error", async () => {
    mocks.supabaseSignOut.mockRejectedValue(Object.assign(new Error("secret detail"), { code: "network_error" }));
    await expect(signOut()).rejects.toThrow("REDIRECT:/sign-in?status=sign-out-failed&next=%2F");
    expect(mocks.supabaseSignOut).toHaveBeenCalledWith({ scope: "local" });
    expectFlowCookiesOnly();
    expect(consoleError).toHaveBeenCalledWith("Sign out could not be confirmed", { code: "network_error", name: "Error" });
  });

  it("redirects home after confirmed sign-out even when login marker cleanup throws", async () => {
    mocks.set.mockImplementation((name: string) => {
      if (name === "jamcards-login-session") throw Object.assign(new Error("secret detail"), { code: "marker_write_failed" });
    });
    await expect(signOut()).rejects.toThrow("REDIRECT:/");
    expect(mocks.set).toHaveBeenCalledWith("jamcards-login-session", "", { path: "/", maxAge: 0 });
    expect(consoleError).toHaveBeenCalledWith("Sign-out marker cleanup failed", { code: "marker_write_failed", name: "Error" });
    expect(mocks.redirect).toHaveBeenCalledWith("/");
  });

  it("keeps marker semantics and controlled failure when flow cleanup partially throws", async () => {
    mocks.supabaseSignOut.mockRejectedValue(Object.assign(new Error("secret detail"), { code: "cookie_write_failed" }));
    mocks.set.mockImplementation((name: string) => {
      if (name === authFlowCookieName("oauth")) throw Object.assign(new Error("secret detail"), { code: "flow_write_failed" });
    });
    await expect(signOut()).rejects.toThrow("REDIRECT:/sign-in?status=sign-out-failed&next=%2F");
    expectFlowCookiesOnly();
    expect(consoleError).toHaveBeenCalledWith("Sign-out flow cleanup failed", { code: "flow_write_failed", name: "Error" });
  });
});

function expectFlowCookiesOnly() {
  expect(mocks.set.mock.calls).toEqual([
    [activeAuthFlowCookieName, "", { path: "/", maxAge: 0 }],
    [authFlowCookieName("oauth"), "", { path: authFlowCookiePath("oauth"), maxAge: 0 }],
    [authFlowCookieName("link"), "", { path: authFlowCookiePath("link"), maxAge: 0 }],
  ]);
  expect(mocks.set).not.toHaveBeenCalledWith("jamcards-login-session", expect.anything(), expect.anything());
  expect(mocks.redirect).toHaveBeenCalledWith("/sign-in?status=sign-out-failed&next=%2F");
}
