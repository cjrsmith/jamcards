import { describe, expect, it } from "vitest";
import { jamSubmissionPageHref, normalizeSubmissionPage, parsePublicJamSubmissions } from "@/lib/jamSubmissions";

const submission = {
  game_kind: "participant",
  game_slug: "outcome-abc",
  game_title: "Small Signals",
  completed_on: "2026-07-30",
  published_at: "2026-07-30T12:00:00Z",
  creator: { handle: "maker", display_name: "A Maker" },
};

describe("public Jam submissions", () => {
  it("parses published host and participant Games", () => {
    const page = parsePublicJamSubmissions({
      submissions: [{ ...submission, game_kind: "host", game_slug: "game-abc", creator: null }, submission],
      has_more: true,
    });
    expect(page?.submissions.map((game) => game.gameKind)).toEqual(["host", "participant"]);
    expect(page?.submissions[1].creator?.displayName).toBe("A Maker");
    expect(page?.hasMore).toBe(true);
  });

  it("accepts an empty page", () => {
    expect(parsePublicJamSubmissions({ submissions: [], has_more: false })).toEqual({ submissions: [], hasMore: false });
  });

  it("rejects malformed or private-state-shaped payloads", () => {
    expect(parsePublicJamSubmissions({ submissions: [{ ...submission, published_at: null }], has_more: false })).toBeNull();
    expect(parsePublicJamSubmissions({ submissions: [submission], has_more: "false" })).toBeNull();
  });

  it("canonicalizes pagination without exceeding the RPC offset ceiling", () => {
    expect(normalizeSubmissionPage(undefined)).toEqual({ page: 1, canonical: true });
    expect(normalizeSubmissionPage("1")).toEqual({ page: 1, canonical: false });
    expect(normalizeSubmissionPage("357913943")).toEqual({ page: 357_913_942, canonical: false });
    expect(jamSubmissionPageHref("jam-abc", 2)).toBe("/jam/jam-abc?submissions=2#submissions");
  });
});
