import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const getUser = vi.fn();
  const rpc = vi.fn();
  const revalidatePath = vi.fn();
  const createSupabaseServerClient = vi.fn(async () => ({ auth: { getUser }, rpc }));
  return { getUser, rpc, revalidatePath, createSupabaseServerClient };
});
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mocks.createSupabaseServerClient }));

import { submitGame, updateGame } from "./game-actions";
import { createAttemptGame } from "./attempt-game-actions";

const base = {
  title: "One Button Weekend",
  gameUrl: "https://example.com/game",
  sourceUrl: "",
  completedOn: "2026-08-03",
  description: "A tiny finished game.",
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-08-02T23:30:00.000Z"));
  vi.clearAllMocks();
  mocks.getUser.mockResolvedValue({ data: { user: { id: "123e4567-e89b-42d3-a456-426614174000" } }, error: null });
  mocks.rpc.mockImplementation(async (name: string) => name === "submit_host_game"
    ? { data: { ok: true, game_slug: "game-example", jam_slug: "jam-example" }, error: null }
    : name === "update_owned_game"
      ? { data: { ok: true, game_slug: "game-1234567890abcdef12345678", jam_slug: "jam-example", updated: true, published: true }, error: null }
      : { data: { ok: true, game_slug: "outcome-example" }, error: null });
});
afterAll(() => vi.useRealTimers());

describe("local completion date actions", () => {
  it("passes the bounded local date to host submission validation and RPC", async () => {
    const result = await submitGame({ ...base, challengeId: "123e4567-e89b-42d3-a456-426614174000", thumbnailUrl: "", localToday: "2026-08-03" });
    expect(result.ok).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("submit_host_game", expect.objectContaining({
      p_completed_on: "2026-08-03", p_local_today: "2026-08-03",
    }));
  });

  it("passes the bounded local date to participant Game creation", async () => {
    const result = await createAttemptGame({ ...base, jamSlug: "jam-example", minimumCompletedOn: "2026-08-01", localToday: "2026-08-03" });
    expect(result.ok).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("submit_attempt_game", expect.objectContaining({
      p_completed_on: "2026-08-03", p_local_today: "2026-08-03",
    }));
  });

  it("allows an attempt completion one day before its UTC minimum", async () => {
    const result = await createAttemptGame({ ...base, completedOn: "2026-08-01", jamSlug: "jam-example", minimumCompletedOn: "2026-08-02", localToday: "2026-08-03" });
    expect(result.ok).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("submit_attempt_game", expect.objectContaining({ p_completed_on: "2026-08-01" }));
  });

  it("rejects an attempt completion two days before its UTC minimum", async () => {
    const result = await createAttemptGame({ ...base, completedOn: "2026-07-31", jamSlug: "jam-example", minimumCompletedOn: "2026-08-02", localToday: "2026-08-03" });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("Expected the attempt submission to fail");
    expect(result.errors.completedOn).toBe("Completion cannot predate this attempt.");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("rejects an out-of-range client date before either RPC", async () => {
    const result = await submitGame({ ...base, challengeId: "123e4567-e89b-42d3-a456-426614174000", thumbnailUrl: "", localToday: "2026-08-04" });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("Expected the host submission to fail");
    expect(result.errors.completedOn).toBeDefined();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("updates an owned Game with an optimistic content version", async () => {
    const result = await updateGame({
      ...base,
      gameSlug: "game-1234567890abcdef12345678",
      contentVersion: 2,
      thumbnailUrl: "",
      localToday: "2026-08-03",
    });
    expect(result.ok).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("update_owned_game", expect.objectContaining({
      p_game_slug: "game-1234567890abcdef12345678",
      p_expected_content_version: 2,
    }));
  });
});
