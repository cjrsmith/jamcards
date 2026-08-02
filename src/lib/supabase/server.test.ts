import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

type CookieAdapter = {
  getAll: () => { name: string; value: string }[];
  setAll: (cookies: { name: string; value: string; options: { path?: string } }[]) => void;
};
const mocks = vi.hoisted(() => {
  const set = vi.fn();
  const getAll = vi.fn(() => []);
  const cookies = vi.fn(async () => ({ set, getAll }));
  const adapters: CookieAdapter[] = [];
  const createServerClient = vi.fn((_url: string, _key: string, options: { cookies: CookieAdapter }) => {
    adapters.push(options.cookies);
    return {};
  });
  return { set, getAll, cookies, adapters, createServerClient };
});
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@supabase/ssr", () => ({ createServerClient: mocks.createServerClient }));

import { createSupabaseServerActionClient, createSupabaseServerClient } from "./server";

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
beforeEach(() => { vi.clearAllMocks(); mocks.adapters.length = 0; });

describe("Supabase server cookie adapters", () => {
  it("tolerates component cookie write errors", async () => {
    mocks.set.mockImplementation(() => { throw new Error("read-only cookies"); });
    await createSupabaseServerClient();
    expect(() => latestAdapter().setAll([{ name: "sb-test", value: "value", options: { path: "/" } }])).not.toThrow();
  });

  it("propagates partial action cookie write errors", async () => {
    mocks.set.mockImplementationOnce(() => undefined).mockImplementationOnce(() => { throw new Error("write failed"); });
    await createSupabaseServerActionClient();
    expect(() => latestAdapter().setAll([
      { name: "sb-test.0", value: "first", options: { path: "/" } },
      { name: "sb-test.1", value: "second", options: { path: "/" } },
    ])).toThrow("write failed");
    expect(mocks.set).toHaveBeenCalledTimes(2);
  });
});

function latestAdapter() {
  const adapter = mocks.adapters.at(-1);
  if (!adapter) throw new Error("Cookie adapter was not captured");
  return adapter;
}
