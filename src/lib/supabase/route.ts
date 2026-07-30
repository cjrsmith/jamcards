import { createServerClient } from "@supabase/ssr";
import { type NextRequest, type NextResponse } from "next/server";
import type { Database } from "@/lib/database.types";

export function createSupabaseRouteClient(request: NextRequest) {
  type PendingCookie = { name: string; value: string; options: Parameters<NextResponse["cookies"]["set"]>[2] };
  const pendingCookies = new Map<string, PendingCookie>();
  const pendingHeaders = new Map<string, string>();
  const supabase = createServerClient<Database>(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach((cookie) => pendingCookies.set(cookie.name, cookie));
        Object.entries(headers).forEach(([name, value]) => pendingHeaders.set(name, value));
      },
    },
  });
  return {
    supabase,
    applyTo(response: NextResponse) {
      pendingCookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      pendingHeaders.forEach((value, name) => response.headers.set(name, value));
      response.headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate, max-age=0");
      return response;
    },
  };
}
function requireEnv(name: "NEXT_PUBLIC_SUPABASE_URL" | "NEXT_PUBLIC_SUPABASE_ANON_KEY") {
  const value = process.env[name];
  if (!value) throw new Error("Missing environment variable: " + name);
  return value;
}
