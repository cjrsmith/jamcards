import type { DrawnChallengeCard } from "@/types";

export interface ChallengeTimer {
  startsAt: string;
  endsAt: string;
  durationHours: number;
}

export function getChallengeDurationHours(challengeCards: DrawnChallengeCard[]) {
  const timeCard = challengeCards.find((drawnCard) => drawnCard.card.category === "time");
  return timeCard?.card.timer?.durationHours ?? null;
}

export function createChallengeTimer(startsAt: string, durationHours: number): ChallengeTimer {
  const startDate = new Date(startsAt);
  const endsAt = new Date(startDate.getTime() + durationHours * 60 * 60 * 1000);

  return {
    startsAt: startDate.toISOString(),
    endsAt: endsAt.toISOString(),
    durationHours,
  };
}

export function parseChallengeTimer(value: unknown): ChallengeTimer | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const timer = value as Record<string, unknown>;

  if (
    typeof timer.startsAt !== "string" ||
    typeof timer.endsAt !== "string" ||
    typeof timer.durationHours !== "number"
  ) {
    return null;
  }

  return {
    startsAt: timer.startsAt,
    endsAt: timer.endsAt,
    durationHours: timer.durationHours,
  };
}
