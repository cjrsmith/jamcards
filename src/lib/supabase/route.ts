import { createServerClient } from "@supabase/ssr";
import { type NextRequest, type NextResponse } from "next/server";
import type { Database } from "@/lib/database.types";

export function createSupabaseRouteClient(request: NextRequest) {
  type PendingCookie = { name: string; value: string; options: Parameters<NextResponse["cookies"]["set"]>[2] };
  const effectiveCookies = new Map(request.cookies.getAll().map(({ name, value }) => [name, value]));
  type JournalSnapshot = {
    effectiveCookies: Map<string, string>;
    pendingCookies: Map<string, PendingCookie>;
    pendingHeaders: Map<string, string>;
  };
  type JournalCheckpoint = object;
  const pendingCookies = new Map<string, PendingCookie>();
  const pendingHeaders = new Map<string, string>();
  const checkpoints = new WeakMap<JournalCheckpoint, JournalSnapshot>();
  const supabase = createServerClient<Database>(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    cookies: {
      getAll: () => [...effectiveCookies].map(([name, value]) => ({ name, value })),
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach((cookie) => {
          pendingCookies.set(cookie.name, cookie);
          if (cookie.options.maxAge === 0) effectiveCookies.delete(cookie.name);
          else effectiveCookies.set(cookie.name, cookie.value);
        });
        Object.entries(headers).forEach(([name, value]) => pendingHeaders.set(name, value));
      },
    },
  });
  return {
    supabase,
    checkpoint(): JournalCheckpoint {
      const checkpoint = Object.freeze({});
      checkpoints.set(checkpoint, {
        effectiveCookies: new Map(effectiveCookies),
        pendingCookies: new Map([...pendingCookies].map(([name, cookie]) => [name, { ...cookie, options: { ...cookie.options } }])),
        pendingHeaders: new Map(pendingHeaders),
      });
      return checkpoint;
    },
    restore(checkpoint: JournalCheckpoint) {
      const snapshot = checkpoints.get(checkpoint);
      if (!snapshot) throw new Error("Invalid cookie journal checkpoint.");
      replaceMap(effectiveCookies, snapshot.effectiveCookies);
      replaceMap(pendingCookies, snapshot.pendingCookies);
      replaceMap(pendingHeaders, snapshot.pendingHeaders);
    },
    applyTo(response: NextResponse) {
      pendingCookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      pendingHeaders.forEach((value, name) => response.headers.set(name, value));
      response.headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate, max-age=0");
      return response;
    },
  };
}
function replaceMap<K, V>(target: Map<K, V>, source: Map<K, V>) { target.clear(); source.forEach((value, key) => target.set(key, value)); }
function requireEnv(name: "NEXT_PUBLIC_SUPABASE_URL" | "NEXT_PUBLIC_SUPABASE_ANON_KEY") {
  const value = process.env[name];
  if (!value) throw new Error("Missing environment variable: " + name);
  return value;
}
