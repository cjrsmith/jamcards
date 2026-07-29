import { describe, expect, it } from "vitest";
import { buildJamverseHref, maxJamversePage, normalizeJamverseQuery, parseJamversePagePayload } from "@/lib/jamverse";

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
