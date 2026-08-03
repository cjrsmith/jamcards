import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { JamFlipClock } from "@/components/JamFlipClock";
import type { ChallengeTimer } from "@/lib/challengeTimer";

const timer: ChallengeTimer = {
  startsAt: "2026-08-03T00:00:00.000Z",
  endsAt: "2026-08-04T02:03:04.000Z",
  durationHours: 26 + 3 / 60 + 4 / 3600,
};

describe("JamFlipClock", () => {
  it("shows days, hours, minutes, and seconds", () => {
    const markup = renderToStaticMarkup(
      <JamFlipClock timer={timer} now={new Date(timer.startsAt)} />,
    );

    expect(markup).toContain("Days");
    expect(markup).toContain("Hours");
    expect(markup).toContain("Minutes");
    expect(markup).toContain("Seconds");
    expect(markup).toContain("Time left: 1 days, 2 hours, 3 minutes, and 4 seconds.");
  });

  it("rounds a partial final second up", () => {
    const markup = renderToStaticMarkup(
      <JamFlipClock timer={timer} now={new Date(new Date(timer.endsAt).getTime() - 1)} />,
    );

    expect(markup).toContain("Time left: 0 days, 0 hours, 0 minutes, and 1 seconds.");
  });

  it("shows zero seconds when time expires", () => {
    const markup = renderToStaticMarkup(
      <JamFlipClock timer={timer} now={new Date(timer.endsAt)} />,
    );

    expect(markup).toContain("Time expired");
    expect(markup).toContain("No time remaining");
  });
});
