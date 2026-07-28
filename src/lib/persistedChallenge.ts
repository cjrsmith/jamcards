import { defaultRecipe } from "@/data/recipes";
import { cards } from "@/data/cards";
import { getChallengeSlotCategories, getChallengeSlots } from "@/lib/challenge";
import type {
  ChallengeCardSlot,
  ChallengeMode,
  DiscardedChallengeCard,
} from "@/types";

export interface PersistedChallengeCard {
  cardId: string | null;
  position: number;
  revealed: boolean;
  concealed?: boolean;
}

export interface PersistedDiscardedCard {
  cardId: string;
  position: number;
}

export function toPersistedChallengeCards(
  slots: ChallengeCardSlot[],
): PersistedChallengeCard[] {
  return slots.map((slot) => ({
    cardId: slot.card?.id ?? null,
    position: slot.position,
    revealed: slot.revealed,
  }));
}

export function fromPersistedChallengeCards(
  value: unknown,
  mode: ChallengeMode = defaultRecipe,
): ChallengeCardSlot[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const categories = getChallengeSlotCategories(mode);
  const slotDefinitions = getChallengeSlots(mode);

  return categories.map((category, position) => {
    const valueAtPosition = value.find(
      (candidate) => isRecord(candidate) && candidate.position === position,
    );

    if (!isRecord(valueAtPosition)) {
      return { position, category, card: null, revealed: false };
    }

    if (valueAtPosition.concealed === true) {
      return { position, category, card: null, revealed: false, concealed: true };
    }

    if (valueAtPosition.cardId === null) {
      return { position, category, card: null, revealed: false };
    }

    if (typeof valueAtPosition.cardId !== "string") {
      return { position, category, card: null, revealed: false };
    }

    const card = cards.find((candidateCard) => candidateCard.id === valueAtPosition.cardId);

    const allowedDifficulties = slotDefinitions[position]?.allowedDifficulties;
    const legacySlot = typeof valueAtPosition.revealed !== "boolean";

    if (
      !card ||
      card.category !== category ||
      (!legacySlot && allowedDifficulties && !allowedDifficulties.includes(card.difficulty))
    ) {
      return { position, category, card: null, revealed: false };
    }

    return {
      position,
      category,
      card,
      revealed:
        typeof valueAtPosition.revealed === "boolean"
          ? valueAtPosition.revealed
          : true,
    };
  });
}

export function toPersistedDiscardedCards(
  discardedCards: DiscardedChallengeCard[],
): PersistedDiscardedCard[] {
  return discardedCards.map((discardedCard) => ({
    cardId: discardedCard.card.id,
    position: discardedCard.position,
  }));
}

export function fromPersistedDiscardedCards(value: unknown): DiscardedChallengeCard[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((candidate) => {
    if (
      !isRecord(candidate) ||
      typeof candidate.cardId !== "string" ||
      typeof candidate.position !== "number"
    ) {
      return [];
    }

    const card = cards.find((candidateCard) => candidateCard.id === candidate.cardId);
    return card ? [{ position: candidate.position, card }] : [];
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}
