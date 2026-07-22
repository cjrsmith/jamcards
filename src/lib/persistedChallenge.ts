import { cards } from "@/data/cards";
import type { DrawnChallengeCard } from "@/types";

export interface PersistedChallengeCard {
  cardId: string;
  locked: boolean;
  position: number;
}

export function toPersistedChallengeCards(
  challengeCards: DrawnChallengeCard[],
): PersistedChallengeCard[] {
  return challengeCards.map((drawnCard, position) => ({
    cardId: drawnCard.card.id,
    locked: drawnCard.locked,
    position,
  }));
}

export function fromPersistedChallengeCards(value: unknown): DrawnChallengeCard[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .flatMap((slot) => {
      if (!isPersistedChallengeCard(slot)) {
        return [];
      }

      const card = cards.find((candidateCard) => candidateCard.id === slot.cardId);

      if (!card) {
        return [];
      }

      return [{ card, locked: slot.locked, position: slot.position }];
    })
    .sort((first, second) => first.position - second.position)
    .map(({ card, locked }) => ({ card, locked }));
}

function isPersistedChallengeCard(value: unknown): value is PersistedChallengeCard {
  if (!value || typeof value !== "object") {
    return false;
  }

  const slot = value as Record<string, unknown>;

  return (
    typeof slot.cardId === "string" &&
    typeof slot.locked === "boolean" &&
    typeof slot.position === "number"
  );
}
