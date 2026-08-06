import { describe, expect, it } from "vitest";
import { parseHomeJamPage } from "@/lib/homeJam";

describe("parseHomeJamPage", () => {
  it("parses a selected public Jam", () => {
    const page = parseHomeJamPage({ jam: { association: "public", challenge_id: null, slug: "jam-public", title: "Public Jam", mode_id: "tiny-challenge", cards: [], discarded_cards: [], timer: null, status: "finalised", rerolls_remaining: 0, version: 1, submissions_close_at_deadline: false, submission_policy_configured: true, directory_state: "active", participation_context: { state: "available", can_leave: false, can_submit: false, can_edit: false, has_outcome: false, submission_state: "open", minimum_completed_on: null, evaluated_at: "2026-08-06T12:00:00Z", next_boundary_at: null } }, evaluated_at: "2026-08-06T12:00:00Z", next_boundary_at: null });
    expect(page?.jam).toMatchObject({ association: "public", slug: "jam-public" });
  });

  it("parses an empty signed-in Home", () => {
    expect(parseHomeJamPage({ jam: null, evaluated_at: "2026-08-06T12:00:00Z", next_boundary_at: null })?.jam).toBeNull();
  });
});
