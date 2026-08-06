import { describe, expect, it } from "vitest";
import { getGameSubmissionState, getHostSubmissionErrors, shouldAutoPromptForGame, validateGameSubmission } from "./gameSubmission";

const validInput = {
  title: "One Button Weekend",
  gameUrl: "https://example.com/game",
  sourceUrl: "https://github.com/example/game",
  completedOn: "2026-07-27",
  description: "A tiny game made from four constraints.",
  thumbnailUrl: "https://img.itch.zone/aW1hZ2Uvgame.png",
};

describe("validateGameSubmission", () => {
  it("normalizes a valid submission", () => {
    const result = validateGameSubmission(validInput, "2026-07-28");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.gameUrl).toBe("https://example.com/game");
    }
  });

  it("rejects unsafe URLs and future dates", () => {
    const result = validateGameSubmission({
      ...validInput,
      gameUrl: "http://localhost/game",
      sourceUrl: "javascript:alert(1)",
      completedOn: "2026-07-29",
    }, "2026-07-28");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.gameUrl).toBeDefined();
      expect(result.errors.sourceUrl).toBeDefined();
      expect(result.errors.completedOn).toBeDefined();
    }
  });

  it("rejects alternate private hosts and secret-bearing URLs", () => {
    for (const gameUrl of [
      "https://2130706433/game",
      "https://127.1/game",
      "https://localhost./game",
      "https://example.com/game?api_key=secret",
      "https://example.com/game?title=My%20Game",
    ]) {
      const result = validateGameSubmission({ ...validInput, gameUrl }, "2026-07-28");
      expect(result.ok).toBe(false);
    }
  });

  it("restricts automatic thumbnail hosts", () => {
    const result = validateGameSubmission({
      ...validInput,
      thumbnailUrl: "https://tracker.example.com/pixel.png",
    }, "2026-07-28");

    expect(result.ok).toBe(false);
  });

  it("allows absent optional URLs", () => {
    const result = validateGameSubmission({
      ...validInput,
      sourceUrl: "",
      thumbnailUrl: "",
    }, "2026-07-28");

    expect(result.ok).toBe(true);
  });
});

describe("game submission windows", () => {
  const now = new Date("2026-07-28T12:00:00.000Z");
  const activeTimer = { startsAt: "2026-07-28T10:00:00.000Z", endsAt: "2026-07-28T13:00:00.000Z" };
  const expiredTimer = { startsAt: "2026-07-28T10:00:00.000Z", endsAt: "2026-07-28T12:00:00.000Z" };

  it("opens active and untimed finalised Jams", () => {
    expect(getGameSubmissionState("finalised", null, false, true, false, now)).toBe("open");
    expect(getGameSubmissionState("finalised", activeTimer, true, true, false, now)).toBe("open");
  });

  it("closes locked Jams at the exact deadline", () => {
    expect(getGameSubmissionState("finalised", expiredTimer, true, true, false, new Date("2026-07-28T11:59:59.999Z"))).toBe("open");
    expect(getGameSubmissionState("finalised", expiredTimer, true, true, false, now)).toBe("closed");
  });

  it("keeps unlocked Jams open after the deadline", () => {
    const state = getGameSubmissionState("finalised", expiredTimer, false, true, false, now);
    expect(state).toBe("open");
    expect(shouldAutoPromptForGame(state, expiredTimer, false, now)).toBe(true);
  });

  it("does not auto-prompt while active or when late submissions are locked", () => {
    expect(shouldAutoPromptForGame("open", activeTimer, false, now)).toBe(false);
    expect(shouldAutoPromptForGame("closed", expiredTimer, true, now)).toBe(false);
  });

  it("preserves automatic prompts for untimed Jams", () => {
    expect(shouldAutoPromptForGame("open", null, false, now)).toBe(true);
  });

  it("rejects scheduled, mutable, and submitted Jams", () => {
    expect(getGameSubmissionState("finalised", { startsAt: "2026-07-28T12:00:01.000Z", endsAt: "2026-07-28T13:00:00.000Z" }, true, true, false, now)).toBe("not_started");
    expect(getGameSubmissionState("current", null, false, true, false, now)).toBe("closed");
    expect(getGameSubmissionState("finalised", null, false, true, true, now)).toBe("submitted");
  });

  it("preserves the old after-deadline opening rule for existing Jams", () => {
    expect(getGameSubmissionState("finalised", activeTimer, false, false, false, now)).toBe("not_started");
    expect(getGameSubmissionState("finalised", expiredTimer, false, false, false, now)).toBe("open");
  });
});

describe("host submission errors", () => {
  it("maps database business errors to actionable fields", () => {
    expect(getHostSubmissionErrors("COMPLETION_DATE_BEFORE_JAM")).toEqual({ completedOn: "The completion date cannot be before this Jam started." });
    expect(getHostSubmissionErrors("INVALID_GAME_URL").gameUrl).toBeDefined();
    expect(getHostSubmissionErrors("unexpected").form).toBe("The Game could not be added. Please try again.");
  });
});
