import { describe, expect, it } from "vitest";
import { parseCreatorAttemptGames, parseGameEditContext, parsePublicGamePage } from "@/lib/gamePage";

describe("parsePublicGamePage", () => {
  it("parses a participant Game without exposing private IDs", () => {
    expect(parsePublicGamePage({
      game_kind: "participant", game_slug: "outcome-1234567890abcdef1234567890abcdef", game_title: "A Game",
      game_url: "https://example.com", source_url: null, completed_on: "2026-07-30",
      description: "Made during a Jam.", thumbnail_url: null, published_at: "2026-07-30T12:00:00Z",
      jam_slug: "jam-abc", jam_title: "A Jam", mode_id: "tiny-challenge", cards: [],
      creator: { handle: "maker", display_name: "Maker" },
    })?.gameKind).toBe("participant");
  });
});

describe("additional Game page contracts", () => {
  it("parses a host Game without creator attribution", () => {
    expect(parsePublicGamePage({
      game_kind: "host", game_slug: "game-1234567890abcdef12345678", game_title: "Host Game",
      game_url: "https://example.com", source_url: null, completed_on: "2026-07-30",
      description: "Host result.", thumbnail_url: null, published_at: "2026-07-30T12:00:00Z",
      jam_slug: "jam-abc", jam_title: "A Jam", mode_id: "tiny-challenge", cards: [], creator: null,
    })?.creator).toBeNull();
  });

  it("rejects malformed public Game payloads", () => {
    expect(parsePublicGamePage({ game_kind: "participant", game_slug: "outcome-abc" })).toBeNull();
  });

  it("parses an owner-only Game editing context", () => {
    expect(parseGameEditContext({
      game_kind: "participant", game_slug: "outcome-1234567890abcdef1234567890abcdef", game_title: "A Game",
      game_url: "https://example.com", source_url: null, completed_on: "2026-07-30",
      description: "Made during a Jam.", thumbnail_url: null, content_version: 3,
      jam_slug: "jam-abc", jam_title: "A Jam", minimum_completed_on: "2026-07-29",
      published: false, allows_thumbnail: false, submission_state: "open", can_edit: true,
      evaluated_at: "2026-07-30T12:00:00Z", next_boundary_at: "2026-07-30T13:00:00Z",
    })?.contentVersion).toBe(3);
  });

  it("parses participant creator Shelf pagination", () => {
    expect(parseCreatorAttemptGames({ games: [], has_more: true })).toEqual({ games: [], hasMore: true });
    expect(parseCreatorAttemptGames({ games: [{ game_slug: "bad" }], has_more: false })).toBeNull();
  });
});
