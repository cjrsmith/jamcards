import type { JamCard } from "@/types";

export interface ChallengeTimer {
  startsAt: string;
  endsAt: string;
  durationHours: number;
}

export function getChallengeDurationHours(challengeCards: Array<{ card: JamCard | null }>) {
  const timeCard = challengeCards.find((drawnCard) => drawnCard.card?.category === "time");
  return timeCard?.card?.timer?.durationHours ?? null;
}

export function createChallengeTimer(startsAt: string, durationHours: number): ChallengeTimer {
  const startDate = new Date(startsAt);

  if (Number.isNaN(startDate.getTime()) || !Number.isFinite(durationHours) || durationHours <= 0) {
    throw new Error("Invalid challenge timer.");
  }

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

  const startsAt = new Date(timer.startsAt);
  const endsAt = new Date(timer.endsAt);
  const expectedDuration = timer.durationHours * 60 * 60 * 1000;

  if (
    Number.isNaN(startsAt.getTime()) ||
    Number.isNaN(endsAt.getTime()) ||
    !Number.isFinite(timer.durationHours) ||
    timer.durationHours <= 0 ||
    Math.abs(endsAt.getTime() - startsAt.getTime() - expectedDuration) >= 1000
  ) {
    return null;
  }

  return {
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    durationHours: timer.durationHours,
  };
}
