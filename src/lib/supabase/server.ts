import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/lib/database.types";

export async function createSupabaseServerClient() {
  return createClient(false);
}

export async function createSupabaseServerActionClient() {
  return createClient(true);
}

async function createClient(strictCookieWrites: boolean) {
  const cookieStore = await cookies();
  return createServerClient<Database>(
    requireSupabaseEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireSupabaseEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cookiesToSet) {
          if (strictCookieWrites) {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
            return;
          }
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Server Components cannot set cookies; middleware or actions will refresh sessions.
          }
        },
      },
    },
  );
}

function requireSupabaseEnv(name: "NEXT_PUBLIC_SUPABASE_URL" | "NEXT_PUBLIC_SUPABASE_ANON_KEY") {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}
