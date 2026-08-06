"use server";

import { revalidatePath } from "next/cache";
import { parseParticipationContext } from "@/lib/jamAttempts";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function joinJam(slug: string) {
  return mutateAttempt(slug, "join_jam", "This Jam is not currently open to joining.");
}

export async function leaveJam(slug: string) {
  return mutateAttempt(slug, "leave_jam", "This Jam can no longer be left.");
}

async function mutateAttempt(slug: string, rpc: "join_jam" | "leave_jam", failure: string) {
  if (!/^jam-[a-z0-9-]{1,96}$/.test(slug)) return { ok: false as const, message: failure, context: null };
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, message: "Sign in to join this Jam.", context: null };
  const { data, error } = await supabase.rpc(rpc, { p_slug: slug });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) {
    if (error) console.error("Jam attempt mutation failed", { code: error.code, operation: rpc });
    return { ok: false as const, message: failure, context: null };
  }
  const context = parseParticipationContext(data);
  if (!context || (context.state !== "joined" && context.state !== "left")) return { ok: false as const, message: failure, context: null };
  revalidatePath(`/jam/${slug}`);
  revalidatePath("/shelf");
  revalidatePath("/");
  revalidatePath("/jamverse");
  return { ok: true as const, message: context.state === "joined" ? "You joined this Jam." : "You left this Jam.", context };
}
