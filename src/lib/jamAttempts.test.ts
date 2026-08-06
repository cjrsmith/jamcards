import { describe, expect, it } from "vitest";
import { parseAttemptsPage, parseParticipationContext, safeReturnPath } from "@/lib/jamAttempts";

describe("participation context", () => {
  it("parses a joined context", () => {
    expect(parseParticipationContext({ state: "joined", can_leave: true, can_submit: true, can_edit: false, has_outcome: false, submission_state: "open", minimum_completed_on: "2026-07-30", evaluated_at: "2026-07-30T12:00:00Z", next_boundary_at: null })).toEqual({ state: "joined", canLeave: true, canSubmit: true, canEdit: false, hasOutcome: false, submissionState: "open", minimumCompletedOn: "2026-07-30", evaluatedAt: "2026-07-30T12:00:00Z", nextBoundaryAt: null });
  });
  it("rejects unknown states", () => {
    expect(parseParticipationContext({ state: "private", can_leave: false, can_submit: false, can_edit: false, has_outcome: false, submission_state: "closed", minimum_completed_on: null, evaluated_at: "2026-07-30T12:00:00Z", next_boundary_at: null })).toBeNull();
  });
});

describe("safeReturnPath", () => {
  it("accepts local Jam paths", () => expect(safeReturnPath("/jam/jam-example")).toBe("/jam/jam-example"));
  it.each(["https://evil.example", "//evil.example", "/%2f%2fevil.example", "/\\evil", "/%0A/evil.example", "/%09/evil.example"])("rejects unsafe path %s", (value) => {
    expect(safeReturnPath(value)).toBe("/");
  });
});

describe("attempt outcome projection", () => {
  it("parses private publication intent separately from effective visibility", () => {
    const page = parseAttemptsPage({
      attempts: [{
        jam_slug: "jam-abc", jam_title: "A Jam", mode_id: "tiny-challenge", cards: [], timer: null,
        joined_at: "2026-07-30T10:00:00Z", lifecycle: "active", can_submit: false, can_edit: true, submission_state: "open",
        minimum_completed_on: "2026-07-30", outcome: {
          slug: "outcome-abc", title: "A Game", completed_on: "2026-07-30", thumbnail_url: null,
          submitted_at: "2026-07-30T12:00:00Z", published: false, publication_intent: true,
          moderation_status: "blocked", content_version: 2,
        },
      }],
      evaluated_at: "2026-07-30T12:00:00Z", next_boundary_at: null,
    });
    expect(page?.attempts[0].outcome?.publicationIntent).toBe(true);
    expect(page?.attempts[0].outcome?.published).toBe(false);
  });
});
