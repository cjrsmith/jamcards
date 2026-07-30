import { describe, expect, it } from "vitest";
import { parseParticipationContext, safeReturnPath } from "@/lib/jamAttempts";

describe("participation context", () => {
  it("parses a joined context", () => {
    expect(parseParticipationContext({ state: "joined", can_leave: true, evaluated_at: "2026-07-30T12:00:00Z", next_boundary_at: null })).toEqual({ state: "joined", canLeave: true, evaluatedAt: "2026-07-30T12:00:00Z", nextBoundaryAt: null });
  });
  it("rejects unknown states", () => {
    expect(parseParticipationContext({ state: "private", can_leave: false, evaluated_at: "2026-07-30T12:00:00Z", next_boundary_at: null })).toBeNull();
  });
});

describe("safeReturnPath", () => {
  it("accepts local Jam paths", () => expect(safeReturnPath("/jam/jam-example")).toBe("/jam/jam-example"));
  it.each(["https://evil.example", "//evil.example", "/%2f%2fevil.example", "/\\evil", "/%0A/evil.example", "/%09/evil.example"])("rejects unsafe path %s", (value) => {
    expect(safeReturnPath(value)).toBe("/");
  });
});
