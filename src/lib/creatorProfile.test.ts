import { describe, expect, it } from "vitest";
import {
  parseCreatorProfile,
  parsePublicCreatorPage,
  validateCreatorProfile,
} from "@/lib/creatorProfile";

describe("validateCreatorProfile", () => {
  it("normalizes valid profile fields", () => {
    expect(validateCreatorProfile({
      handle: "  Pixel-Witch ",
      displayName: " Pixel Witch ",
      bio: " Small games. ",
    })).toEqual({
      ok: true,
      value: {
        handle: "pixel-witch",
        displayName: "Pixel Witch",
        bio: "Small games.",
      },
    });
  });

  it.each(["ab", "-creator", "creator-", "two--hyphens", "jamverse"])(
    "rejects invalid or reserved handle %s",
    (handle) => {
      expect(validateCreatorProfile({ handle, displayName: "Creator", bio: "" }).ok).toBe(false);
    },
  );

  it("rejects bidi controls in public text", () => {
    expect(validateCreatorProfile({
      handle: "safe-handle",
      displayName: "Safe\u202eName",
      bio: "",
    }).ok).toBe(false);
  });
});

describe("creator payload parsing", () => {
  it("parses owner profile state", () => {
    expect(parseCreatorProfile({
      handle: "pixel-witch",
      display_name: "Pixel Witch",
      bio: null,
      published_at: null,
      unpublished_at: null,
      moderation_status: "visible",
      handle_locked: false,
    })?.handle).toBe("pixel-witch");
  });

  it("accepts an empty public creator page", () => {
    expect(parsePublicCreatorPage({
      profile: { handle: "pixel-witch", display_name: "Pixel Witch", bio: null },
      current_jams: [],
      completed_games: [],
      current_jams_has_more: false,
      completed_games_has_more: false,
      evaluated_at: "2026-07-29T12:00:00Z",
      next_boundary_at: null,
    })?.profile.displayName).toBe("Pixel Witch");
  });
});
