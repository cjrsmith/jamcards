import { describe, expect, it } from "vitest";
import { tinyChallengeMode } from "../data/challengeModes";
import { cards } from "../data/cards";
import {
  createDrawnChallengeCards,
  drawChallengeCards,
  rerollChallengeCard,
  rerollUnlockedChallengeCards,
} from "./challenge";
import { createChallengeTimer, getChallengeDurationHours } from "./challengeTimer";
import type { ChallengeMode, DrawnChallengeCard, JamCard } from "../types";

describe("drawChallengeCards", () => {
  it("draws one card for each Tiny Challenge category", () => {
    const challengeCards = drawChallengeCards(cards, tinyChallengeMode, () => 0);

    expect(challengeCards).toHaveLength(4);
    expect(challengeCards.map((card) => card.category)).toEqual([
      "scope",
      "interaction",
      "visual",
      "time",
    ]);
  });

  it("does not draw duplicate card IDs", () => {
    const mode: ChallengeMode = {
      id: "double-scope",
      name: "Double Scope",
      description: "Test mode",
      draws: [{ category: "scope", count: 2, allowedDifficulties: ["easy"] }],
    };

    const challengeCards = drawChallengeCards(cards, mode, () => 0);
    const ids = challengeCards.map((card) => card.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("rerollChallengeCard", () => {
  it("rerolls one card while preserving the other cards", () => {
    const currentCards = createDrawnChallengeCards(
      drawChallengeCards(cards, tinyChallengeMode, () => 0),
    );
    const rerolledCards = rerollChallengeCard(
      cards,
      tinyChallengeMode,
      currentCards,
      currentCards[1].card.id,
      () => 0.99,
    );

    expect(rerolledCards[0]).toEqual(currentCards[0]);
    expect(rerolledCards[2]).toEqual(currentCards[2]);
    expect(rerolledCards[3]).toEqual(currentCards[3]);
    expect(rerolledCards[1].card.id).not.toBe(currentCards[1].card.id);
    expect(rerolledCards[1].locked).toBe(false);
  });
});

describe("rerollUnlockedChallengeCards", () => {
  it("preserves locked cards", () => {
    const currentCards = createDrawnChallengeCards(
      drawChallengeCards(cards, tinyChallengeMode, () => 0),
    );
    const lockedCard = currentCards[0];
    const challengeCards: DrawnChallengeCard[] = [
      { ...lockedCard, locked: true },
      ...currentCards.slice(1),
    ];

    const rerolledCards = rerollUnlockedChallengeCards(
      cards,
      tinyChallengeMode,
      challengeCards,
      () => 0.99,
    );

    expect(rerolledCards[0]).toEqual({ ...lockedCard, locked: true });
  });

  it("does not duplicate a locked card when rerolling", () => {
    const twoScopeCards = cards.filter((card) => card.category === "scope").slice(0, 2) as [
      JamCard,
      JamCard,
    ];
    const mode: ChallengeMode = {
      id: "two-scope-cards",
      name: "Two Scope Cards",
      description: "Test mode",
      draws: [{ category: "scope", count: 2, allowedDifficulties: ["easy"] }],
    };
    const currentCards: DrawnChallengeCard[] = [
      { card: twoScopeCards[0], locked: true },
      { card: twoScopeCards[1], locked: false },
    ];

    const rerolledCards = rerollUnlockedChallengeCards(
      twoScopeCards,
      mode,
      currentCards,
      () => 0,
    );

    expect(rerolledCards.map((drawnCard) => drawnCard.card.id)).toEqual([
      twoScopeCards[0].id,
      twoScopeCards[1].id,
    ]);
  });
});



describe("challenge timers", () => {
  it("gets duration metadata from the dealt time card", () => {
    const challengeCards = createDrawnChallengeCards(
      drawChallengeCards(cards, tinyChallengeMode, () => 0),
    );

    expect(getChallengeDurationHours(challengeCards)).toBe(2);
  });

  it("calculates the end time from a start time and duration", () => {
    const timer = createChallengeTimer("2026-07-25T00:00:00.000Z", 48);

    expect(timer).toEqual({
      startsAt: "2026-07-25T00:00:00.000Z",
      endsAt: "2026-07-27T00:00:00.000Z",
      durationHours: 48,
    });
  });
});
