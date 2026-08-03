import { describe, expect, it } from "vitest";
import { tinyChallengeMode } from "../data/challengeModes";
import { recipes } from "../data/recipes";
import { cards } from "../data/cards";
import {
  createChallengeCardSlots,
  createDrawnChallengeCards,
  drawChallengeCardForPosition,
  drawChallengeCards,
  getChallengeSlots,
  hasRemainingNonTimeCard,
  MAX_JAM_CARDS,
  rerollChallengeCard,
  rerollUnlockedChallengeCards,
  validateChallengeRecipe,
} from "./challenge";
import { createChallengeTimer, getChallengeDurationHours, parseChallengeTimer } from "./challengeTimer";
import type { ChallengeMode, DrawnChallengeCard, JamCard } from "../types";

describe("Jam Recipes", () => {
  it("deals the configured categories for every preset Recipe", () => {
    for (const recipe of recipes) {
      const dealtCards = drawChallengeCards(cards, recipe, () => 0);
      const expectedCategories = recipe.draws.flatMap((draw) =>
        Array.from({ length: draw.count }, () => draw.category),
      );

      expect(dealtCards.map((card) => card.category)).toEqual(expectedCategories);
      expect(new Set(dealtCards.map((card) => card.id)).size).toBe(dealtCards.length);
    }
  });

  it("has enough eligible cards for every Recipe slot and three discards", () => {
    for (const recipe of recipes) {
      for (const draw of recipe.draws) {
        const eligibleCards = cards.filter((card) =>
          card.enabled &&
          card.category === draw.category &&
          (!draw.allowedDifficulties || draw.allowedDifficulties.includes(card.difficulty)),
        );

        expect(eligibleCards.length).toBeGreaterThan(recipe.rerollsAllowed);
      }
    }
  });

  it("requires one Time deck and no more than six cards in every preset Recipe", () => {
    for (const recipe of recipes) {
      const slots = getChallengeSlots(recipe);

      expect(validateChallengeRecipe(recipe)).toBeNull();
      expect(slots.length).toBeLessThanOrEqual(MAX_JAM_CARDS);
      expect(slots.filter((slot) => slot.category === "time")).toHaveLength(1);
      expect(recipe.rerollsAllowed).toBe(3);
    }
  });

  it("includes Time as the fifth Build Jam deck", () => {
    const buildJam = recipes.find((recipe) => recipe.id === "build-jam")!;

    expect(getChallengeSlots(buildJam).map((slot) => slot.category)).toEqual([
      "scope",
      "interaction",
      "audio",
      "technology",
      "time",
    ]);
  });

  it("rejects Recipes with invalid, excessive, or missing Time slots", () => {
    const recipe = (draws: ChallengeMode["draws"]): ChallengeMode => ({
      id: "test-recipe",
      name: "Test Recipe",
      description: "Test Recipe",
      rerollsAllowed: 3,
      draws,
    });

    expect(() => getChallengeSlots(recipe([{ category: "scope", count: 0 }]))).toThrow("invalid card count");
    expect(() => getChallengeSlots(recipe([{ category: "scope", count: 7 }]))).toThrow("between 1 and 6 cards");
    expect(validateChallengeRecipe(recipe([
      { category: "scope", count: 1 },
      { category: "interaction", count: 1 },
    ]))).toBe("A Jam Recipe must include exactly one Time deck.");
    expect(validateChallengeRecipe(recipe([
      { category: "time", count: 1 },
    ]))).toBe("A Jam Recipe must include at least one non-Time deck.");
  });
});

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
      rerollsAllowed: 1,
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
    const threeScopeCards = cards.filter((card) => card.category === "scope").slice(0, 3) as [
      JamCard,
      JamCard,
      JamCard,
    ];
    const mode: ChallengeMode = {
      id: "two-scope-cards",
      name: "Two Scope Cards",
      description: "Test mode",
      rerollsAllowed: 1,
      draws: [{ category: "scope", count: 2, allowedDifficulties: ["easy"] }],
    };
    const currentCards: DrawnChallengeCard[] = [
      { card: threeScopeCards[0], locked: true },
      { card: threeScopeCards[1], locked: false },
    ];

    const rerolledCards = rerollUnlockedChallengeCards(
      threeScopeCards,
      mode,
      currentCards,
      () => 0,
    );

    expect(rerolledCards.map((drawnCard) => drawnCard.card.id)).toEqual([
      threeScopeCards[0].id,
      threeScopeCards[2].id,
    ]);
  });
});



describe("challenge card slots", () => {
  it("creates a face-down slot for every dealt card", () => {
    const dealtCards = drawChallengeCards(cards, tinyChallengeMode, () => 0);
    const slots = createChallengeCardSlots(dealtCards, tinyChallengeMode);

    expect(slots.map(({ position, category, revealed }) => ({ position, category, revealed }))).toEqual([
      { position: 0, category: "scope", revealed: false },
      { position: 1, category: "interaction", revealed: false },
      { position: 2, category: "visual", revealed: false },
      { position: 3, category: "time", revealed: false },
    ]);
  });

  it("does not deal current or discarded cards as replacements", () => {
    const interactionCards = cards.filter(
      (card) => card.category === "interaction" && card.difficulty === "easy",
    );
    const excludedIds = new Set(interactionCards.slice(0, 2).map((card) => card.id));
    const replacement = drawChallengeCardForPosition(
      cards,
      tinyChallengeMode,
      1,
      excludedIds,
      () => 0,
    );

    expect(excludedIds.has(replacement.id)).toBe(false);
    expect(replacement.category).toBe("interaction");
  });
});

describe("Jam finalisation requirements", () => {
  const timeCard = cards.find((card) => card.category === "time" && card.enabled)!;
  const scopeCard = cards.find((card) => card.category === "scope" && card.enabled)!;

  it("rejects a hand containing only a Time card", () => {
    expect(hasRemainingNonTimeCard([
      { category: "scope", card: null },
      { category: "time", card: timeCard },
    ])).toBe(false);
  });

  it("accepts a non-Time card when Time has been discarded", () => {
    expect(hasRemainingNonTimeCard([
      { category: "scope", card: scopeCard },
      { category: "time", card: null },
    ])).toBe(true);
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

  it("rejects malformed persisted timers", () => {
    expect(parseChallengeTimer({
      startsAt: "not-a-date",
      endsAt: "also-not-a-date",
      durationHours: 2,
    })).toBeNull();

    expect(parseChallengeTimer({
      startsAt: "2026-07-25T00:00:00.000Z",
      endsAt: "2026-07-26T00:00:00.000Z",
      durationHours: 2,
    })).toBeNull();
  });
});
