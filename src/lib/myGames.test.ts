import { describe, expect, it } from "vitest";
import { parseMyGamesPage } from "@/lib/myGames";

describe("parseMyGamesPage", () => {
  it("accepts only actual Game rows", () => {
    const page = parseMyGamesPage({ games: [{ game_kind: "participant", game_slug: "outcome-one", game_title: "One", completed_on: "2026-08-06", thumbnail_url: null, jam_slug: "jam-one", jam_title: "Jam One", mode_id: "tiny-challenge", cards: [], publication_intent: true, moderation_status: "visible", content_version: 0, submission_state: "open" }], evaluated_at: "2026-08-06T12:00:00Z", next_boundary_at: null });
    expect(page?.games).toHaveLength(1);
    expect(page?.games[0]).toMatchObject({ kind: "participant", slug: "outcome-one" });
  });

  it("rejects Jam rows without a Game", () => {
    expect(parseMyGamesPage({ games: [{ jam_slug: "jam-only" }], evaluated_at: "2026-08-06T12:00:00Z", next_boundary_at: null })).toBeNull();
  });
});
