import type { ChallengeMode, JamCard } from "@/types";

type RandomSource = () => number;

export function drawChallengeCards(
  cards: JamCard[],
  mode: ChallengeMode,
  random: RandomSource = Math.random,
): JamCard[] {
  const selectedCards: JamCard[] = [];
  const selectedIds = new Set<string>();

  for (const draw of mode.draws) {
    for (let index = 0; index < draw.count; index += 1) {
      const eligibleCards = cards.filter((card) => {
        const difficultyAllowed =
          !draw.allowedDifficulties ||
          draw.allowedDifficulties.includes(card.difficulty);

        return (
          card.enabled &&
          card.category === draw.category &&
          difficultyAllowed &&
          !selectedIds.has(card.id)
        );
      });

      if (eligibleCards.length === 0) {
        throw new Error(
          `No eligible cards available for category "${draw.category}".`,
        );
      }

      const selectedCard = pickRandomCard(eligibleCards, random);
      selectedCards.push(selectedCard);
      selectedIds.add(selectedCard.id);
    }
  }

  return selectedCards;
}

function pickRandomCard(cards: JamCard[], random: RandomSource): JamCard {
  const index = Math.floor(clampRandom(random()) * cards.length);
  return cards[index];
}

function clampRandom(value: number): number {
  if (Number.isNaN(value) || value < 0) {
    return 0;
  }

  if (value >= 1) {
    return 0.999999999999;
  }

  return value;
}

