import type { ChallengeCardSlot, ChallengeMode, ChallengeModeDraw, DrawnChallengeCard, JamCard } from "@/types";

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
      const selectedCard = drawCardForSlot(cards, draw, selectedIds, random);
      selectedCards.push(selectedCard);
      selectedIds.add(selectedCard.id);
    }
  }

  return selectedCards;
}

export function createDrawnChallengeCards(cards: JamCard[]): DrawnChallengeCard[] {
  return cards.map((card) => ({ card, locked: false }));
}

export function createChallengeCardSlots(cards: JamCard[], mode: ChallengeMode): ChallengeCardSlot[] {
  const slots = getChallengeSlots(mode);

  return cards.map((card, position) => ({
    position,
    category: slots[position].category,
    card,
    revealed: false,
  }));
}

export function drawChallengeCardForPosition(
  cards: JamCard[],
  mode: ChallengeMode,
  position: number,
  excludedIds: Set<string>,
  random: RandomSource = Math.random,
): JamCard {
  const slots = getChallengeSlots(mode);
  const slot = slots[position];

  if (!slot) {
    throw new Error("Challenge slot does not exist.");
  }

  return drawCardForSlot(cards, slot, excludedIds, random);
}

export function getChallengeSlotCategories(mode: ChallengeMode) {
  return getChallengeSlots(mode).map((slot) => slot.category);
}

export function rerollChallengeCard(
  cards: JamCard[],
  mode: ChallengeMode,
  currentCards: DrawnChallengeCard[],
  cardId: string,
  random: RandomSource = Math.random,
): DrawnChallengeCard[] {
  const cardIndex = currentCards.findIndex((drawnCard) => drawnCard.card.id === cardId);

  if (cardIndex === -1) {
    return currentCards;
  }

  const slots = getChallengeSlots(mode);

  if (currentCards.length !== slots.length) {
    throw new Error("Current challenge does not match the selected challenge mode.");
  }

  const selectedIds = new Set(currentCards.map((drawnCard) => drawnCard.card.id));
  const selectedCard = drawCardForSlot(cards, slots[cardIndex], selectedIds, random);

  return currentCards.map((drawnCard, index) =>
    index === cardIndex ? { card: selectedCard, locked: false } : drawnCard,
  );
}

export function rerollUnlockedChallengeCards(
  cards: JamCard[],
  mode: ChallengeMode,
  currentCards: DrawnChallengeCard[],
  random: RandomSource = Math.random,
): DrawnChallengeCard[] {
  const slots = getChallengeSlots(mode);

  if (currentCards.length !== slots.length) {
    throw new Error("Current challenge does not match the selected challenge mode.");
  }

  const selectedIds = new Set(currentCards.map((drawnCard) => drawnCard.card.id));

  return currentCards.map((drawnCard, index) => {
    if (drawnCard.locked) {
      return drawnCard;
    }

    const selectedCard = drawCardForSlot(cards, slots[index], selectedIds, random);
    selectedIds.add(selectedCard.id);

    return {
      card: selectedCard,
      locked: false,
    };
  });
}

export function getChallengeSlots(mode: ChallengeMode): ChallengeModeDraw[] {
  return mode.draws.flatMap((draw) => Array.from({ length: draw.count }, () => draw));
}

function drawCardForSlot(
  cards: JamCard[],
  draw: ChallengeModeDraw,
  excludedIds: Set<string>,
  random: RandomSource,
): JamCard {
  const eligibleCards = cards.filter((card) => {
    const difficultyAllowed =
      !draw.allowedDifficulties || draw.allowedDifficulties.includes(card.difficulty);

    return (
      card.enabled &&
      card.category === draw.category &&
      difficultyAllowed &&
      !excludedIds.has(card.id)
    );
  });

  if (eligibleCards.length === 0) {
    throw new Error(`No eligible cards available for category "${draw.category}".`);
  }

  return pickRandomCard(eligibleCards, random);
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

