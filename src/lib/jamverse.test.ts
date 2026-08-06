import { describe, expect, it } from "vitest";
import { buildJamverseHref, maxJamversePage, normalizeJamverseQuery, parseJamversePagePayload, parseJamverseViewerContexts, parseMyJamversePage } from "@/lib/jamverse";

describe("normalizeJamverseQuery", () => {
  it("accepts known state, Recipe, and page values", () => {
    expect(normalizeJamverseQuery({
      state: "active",
      recipe: "design-jam",
      page: "3",
    })).toEqual({ state: "active", recipeId: "design-jam", page: 3 });
  });

  it("falls back safely for unknown and excessive values", () => {
    expect(normalizeJamverseQuery({
      state: "private",
      recipe: "secret-recipe",
      page: "99999",
    })).toEqual({ state: null, recipeId: null, page: maxJamversePage });
  });

  it("accepts the private My Jams filter", () => {
    expect(normalizeJamverseQuery({ state: "mine" })).toEqual({ state: "mine", recipeId: null, page: 1 });
  });
});

describe("parseMyJamversePage", () => {
  it("parses owned current Jams without a participation context", () => {
    expect(parseMyJamversePage({ entries: [{ association: "owner", challenge_id: "challenge-id", jam_slug: "jam-current", jam_title: "Current", mode_id: "tiny-challenge", cards: [], timer: null, status: "current", current: true, directory_state: "active", context: null }], evaluated_at: "2026-08-06T12:00:00Z", next_boundary_at: null })?.entries[0]).toMatchObject({ association: "owner", current: true });
  });
});

describe("parseJamverseViewerContexts", () => {
  it("parses a joined viewer's Add Game state", () => {
    expect(parseJamverseViewerContexts({ entries: [{
      jam_slug: "jam-example",
      challenge_id: null,
      context: {
        state: "joined",
        can_leave: true,
        can_submit: true,
        can_edit: false,
        has_outcome: false,
        submission_state: "open",
        minimum_completed_on: "2026-07-29",
        evaluated_at: "2026-07-29T12:00:00.000Z",
        next_boundary_at: null,
      },
    }] })?.[0]).toMatchObject({ jamSlug: "jam-example", challengeId: null, context: { state: "joined", canSubmit: true, canLeave: true } });
  });
});

describe("buildJamverseHref", () => {
  it("preserves filters and resets omitted page state", () => {
    expect(buildJamverseHref(
      { state: "active", recipeId: "tiny-challenge", page: 4 },
      { state: "completed", page: 1 },
    )).toBe("/jamverse?state=completed&recipe=tiny-challenge");
  });
});

describe("parseJamversePagePayload", () => {
  it("accepts an empty page with independent boundary metadata", () => {
    expect(parseJamversePagePayload({
      entries: [],
      evaluated_at: "2026-07-29T12:00:00.000Z",
      next_boundary_at: "2026-07-29T13:00:00.000Z",
    })).toEqual({
      entries: [],
      evaluated_at: "2026-07-29T12:00:00.000Z",
      next_boundary_at: "2026-07-29T13:00:00.000Z",
    });
  });

  it("parses optional published creator attribution", () => {
    const page = parseJamversePagePayload({
      entries: [{
        jam_slug: "jam-example",
        jam_title: "Example Jam",
        mode_id: "tiny-challenge",
        cards: [],
        starts_at: null,
        ends_at: null,
        directory_state: "active",
        game_slug: null,
        game_title: null,
        game_completed_on: null,
        game_published_at: null,
        creator: { handle: "pixel-witch", display_name: "Pixel Witch" },
      }],
      evaluated_at: "2026-07-29T12:00:00.000Z",
      next_boundary_at: null,
    });

    expect(page?.entries[0].creator?.handle).toBe("pixel-witch");
  });

  it("rejects malformed directory entries", () => {
    expect(parseJamversePagePayload({
      entries: [{ jam_slug: "jam-example", directory_state: "private" }],
      evaluated_at: "2026-07-29T12:00:00.000Z",
      next_boundary_at: null,
    })).toBeNull();
  });
});
