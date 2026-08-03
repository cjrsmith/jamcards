import { describe, expect, it } from "vitest";
import { cards } from "@/data/cards";
import { getRecipeById } from "@/data/recipes";
import {
  fromPersistedChallengeCards,
  fromPersistedDiscardedCards,
  toPersistedChallengeCards,
  toPersistedDiscardedCards,
} from "./persistedChallenge";
import type { ChallengeCardSlot, DiscardedChallengeCard } from "@/types";

describe("persisted Jam cards", () => {
  it("loads legacy cards face up", () => {
    const scopeCard = cards.find((card) => card.category === "scope")!;
    const interactionCard = cards.find((card) => card.category === "interaction")!;
    const visualCard = cards.find((card) => card.category === "visual")!;
    const timeCard = cards.find((card) => card.category === "time")!;
    const slots = fromPersistedChallengeCards([
      { cardId: timeCard.id, locked: false, position: 3 },
      { cardId: scopeCard.id, locked: false, position: 0 },
      { cardId: visualCard.id, locked: true, position: 2 },
      { cardId: interactionCard.id, locked: false, position: 1 },
    ]);

    expect(slots.map((slot) => slot.revealed)).toEqual([true, true, true, true]);
    expect(slots.map((slot) => slot.card?.id)).toEqual([
      scopeCard.id,
      interactionCard.id,
      visualCard.id,
      timeCard.id,
    ]);
  });

  it("round trips hidden and empty slots", () => {
    const scopeCard = cards.find((card) => card.category === "scope")!;
    const slots: ChallengeCardSlot[] = [
      { position: 0, category: "scope", card: scopeCard, revealed: false },
      { position: 1, category: "interaction", card: null, revealed: false },
      { position: 2, category: "visual", card: cards.find((card) => card.category === "visual")!, revealed: true },
      { position: 3, category: "time", card: cards.find((card) => card.category === "time" && card.difficulty === "easy" && card.enabled)!, revealed: false },
    ];

    const restored = fromPersistedChallengeCards(toPersistedChallengeCards(slots));

    expect(restored.map((slot) => ({
      position: slot.position,
      cardId: slot.card?.id ?? null,
      revealed: slot.revealed,
    }))).toEqual(slots.map((slot) => ({
      position: slot.position,
      cardId: slot.card?.id ?? null,
      revealed: slot.revealed,
    })));
  });

  it("round trips a non-Tiny Recipe using its persisted slot rules", () => {
    const recipe = getRecipeById("design-jam")!;
    const designCards = ["theme", "design-lens", "visual", "time"].map(
      (category) => cards.find((card) =>
        card.category === category && card.enabled &&
        (category === "design-lens" || card.difficulty === "easy"),
      )!,
    );
    const slots: ChallengeCardSlot[] = designCards.map((card, position) => ({
      position,
      category: card.category,
      card,
      revealed: position === 0,
    }));

    const restored = fromPersistedChallengeCards(
      toPersistedChallengeCards(slots),
      recipe,
    );

    expect(restored.map((slot) => slot.card?.category)).toEqual([
      "theme",
      "design-lens",
      "visual",
      "time",
    ]);
  });

  it("round trips all five Build Jam slots", () => {
    const recipe = getRecipeById("build-jam")!;
    const buildCards = ["scope", "interaction", "audio", "technology", "time"].map(
      (category) => cards.find((card) =>
        card.category === category && card.enabled &&
        (category === "technology" || card.difficulty === "easy"),
      )!,
    );
    const slots: ChallengeCardSlot[] = buildCards.map((card, position) => ({
      position,
      category: card.category,
      card,
      revealed: false,
    }));

    const restored = fromPersistedChallengeCards(toPersistedChallengeCards(slots), recipe);

    expect(restored.map((slot) => slot.card?.category)).toEqual([
      "scope",
      "interaction",
      "audio",
      "technology",
      "time",
    ]);
  });

  it("round trips discard history", () => {
    const discardedCards: DiscardedChallengeCard[] = [
      { position: 1, card: cards.find((card) => card.category === "interaction")! },
      { position: 3, card: cards.find((card) => card.category === "time")! },
    ];

    const restored = fromPersistedDiscardedCards(
      toPersistedDiscardedCards(discardedCards),
    );

    expect(restored.map((entry) => ({ position: entry.position, cardId: entry.card.id }))).toEqual(
      discardedCards.map((entry) => ({ position: entry.position, cardId: entry.card.id })),
    );
  });
});
