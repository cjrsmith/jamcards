"use client";

import { useState, useTransition } from "react";
import { archiveCurrentChallenge, saveCurrentChallenge } from "@/app/challenge-actions";
import { tinyChallengeMode } from "@/data/challengeModes";
import { cards } from "@/data/cards";
import {
  createDrawnChallengeCards,
  drawChallengeCards,
  rerollChallengeCard,
  rerollUnlockedChallengeCards,
} from "@/lib/challenge";
import { toPersistedChallengeCards } from "@/lib/persistedChallenge";
import type { CardCategory, DrawnChallengeCard } from "@/types";

const categoryLabels: Record<CardCategory, string> = {
  scope: "Scope",
  interaction: "Interaction",
  visual: "Visual",
  structure: "Structure",
  theme: "Theme",
  "design-lens": "Design Lens",
  audio: "Audio",
  technology: "Technology",
  time: "Time",
};

interface JamCardsTableProps {
  initialChallengeCards: DrawnChallengeCard[];
  isOwner: boolean;
  publicSlug: string | null;
}

export function JamCardsTable({ initialChallengeCards, isOwner, publicSlug }: JamCardsTableProps) {
  const [challengeCards, setChallengeCards] = useState(initialChallengeCards);
  const [statusMessage, setStatusMessage] = useState(
    initialChallengeCards.length > 0
      ? "Current challenge loaded from JamCards."
      : "No current challenge has been dealt yet.",
  );
  const [isPending, startTransition] = useTransition();

  function dealTinyChallenge() {
    const nextCards = createDrawnChallengeCards(drawChallengeCards(cards, tinyChallengeMode));
    setChallengeCards(nextCards);
    persistChallenge(nextCards, "Tiny Challenge dealt and saved.");
  }

  function reDealCard(cardId: string) {
    const nextCards = rerollChallengeCard(cards, tinyChallengeMode, challengeCards, cardId);
    setChallengeCards(nextCards);
    persistChallenge(nextCards, "Card re-dealt and saved.");
  }

  function reDealUnlockedCards() {
    const nextCards = rerollUnlockedChallengeCards(cards, tinyChallengeMode, challengeCards);
    setChallengeCards(nextCards);
    persistChallenge(nextCards, "Unlocked cards re-dealt and saved.");
  }

  async function copyChallenge() {
    const challengeText = formatChallengeText(challengeCards);

    try {
      await window.navigator.clipboard.writeText(challengeText);
      setStatusMessage("Challenge copied.");
    } catch {
      setStatusMessage("Copy failed. Select and copy the cards manually.");
    }
  }

  async function copyPublicLink() {
    if (!publicSlug) {
      setStatusMessage("Deal a challenge before copying a public link.");
      return;
    }

    try {
      await window.navigator.clipboard.writeText(`${window.location.origin}/challenge/${publicSlug}`);
      setStatusMessage("Public challenge link copied.");
    } catch {
      setStatusMessage("Copy failed. Copy the page URL manually.");
    }
  }

  function resetChallenge() {
    setChallengeCards([]);

    if (!isOwner) {
      setStatusMessage("Only the owner can reset the challenge.");
      return;
    }

    startTransition(async () => {
      const result = await archiveCurrentChallenge();
      setStatusMessage(result.message);
    });
  }

  function toggleCardLock(cardId: string) {
    const nextCards = challengeCards.map((drawnCard) =>
      drawnCard.card.id === cardId
        ? { ...drawnCard, locked: !drawnCard.locked }
        : drawnCard,
    );

    setChallengeCards(nextCards);
    persistChallenge(nextCards, "Card lock updated and saved.");
  }

  function persistChallenge(nextCards: DrawnChallengeCard[], successMessage: string) {
    if (!isOwner) {
      setStatusMessage("Only the owner can change the current challenge.");
      return;
    }

    startTransition(async () => {
      const result = await saveCurrentChallenge(toPersistedChallengeCards(nextCards));
      setStatusMessage(result.ok ? successMessage : result.message);
    });
  }

  const hasChallenge = challengeCards.length > 0;
  const allCardsLocked = hasChallenge && challengeCards.every((drawnCard) => drawnCard.locked);

  return (
    <main className="shell">
      <section className="hero" aria-labelledby="page-title">
        <div className="hero-copy">
          <p className="eyebrow">JamCards</p>
          <h1 id="page-title">Draw constraints. Make a small game. Finish it.</h1>
          <p className="lede">
            JamCards helps game developers turn unlimited possibilities into finished games.
          </p>
          {isOwner ? (
            <button className="primary-action" type="button" onClick={dealTinyChallenge} disabled={isPending}>
              {hasChallenge ? "Deal a New Tiny Challenge" : "Deal a Tiny Challenge"}
            </button>
          ) : null}
        </div>

        <div className="deck-preview" aria-hidden="true">
          <div className="deck-card deck-card-back" />
          <div className="deck-card deck-card-middle" />
          <div className="deck-card deck-card-front">
            <span>Tiny</span>
            <strong>Challenge</strong>
          </div>
        </div>
      </section>

      {hasChallenge ? (
        <section className="challenge" aria-labelledby="challenge-title">
          <div className="challenge-heading">
            <p className="eyebrow">Current Draw</p>
            <h2 id="challenge-title">{tinyChallengeMode.name}</h2>
            <p>{tinyChallengeMode.description}</p>
          </div>

          <div className="challenge-actions" role="group" aria-label="Challenge actions">
            {isOwner ? (
              <>
                <button
                  className="secondary-action"
                  type="button"
                  disabled={allCardsLocked || isPending}
                  onClick={reDealUnlockedCards}
                >
                  Re-deal Unlocked
                </button>
                <button className="secondary-action" type="button" disabled={isPending} onClick={resetChallenge}>
                  Reset
                </button>
              </>
            ) : null}
            <button className="secondary-action" type="button" onClick={copyChallenge}>
              Copy Challenge
            </button>
            {publicSlug ? (
              <button className="secondary-action" type="button" onClick={copyPublicLink}>
                Copy Public Link
              </button>
            ) : null}
          </div>

          <p className="status" role="status" aria-live="polite">
            {isPending ? "Saving challenge..." : statusMessage}
          </p>

          <div className="card-grid" aria-label="Generated challenge cards">
            {challengeCards.map((drawnCard) => (
              <article className="jam-card" key={drawnCard.card.id}>
                <div className="card-topline">
                  <span>{categoryLabels[drawnCard.card.category]}</span>
                  <span>{drawnCard.card.difficulty}</span>
                </div>
                <h3>{drawnCard.card.title}</h3>
                <p>{drawnCard.card.description}</p>
                {isOwner ? (
                  <div
                    className="card-actions"
                    role="group"
                    aria-label={`${drawnCard.card.title} actions`}
                  >
                    <button
                      className="card-control"
                      type="button"
                      disabled={isPending}
                      aria-label={`Re-deal ${drawnCard.card.title}`}
                      onClick={() => reDealCard(drawnCard.card.id)}
                    >
                      Re-deal
                    </button>
                    <button
                      className="card-control"
                      type="button"
                      disabled={isPending}
                      aria-pressed={drawnCard.locked}
                      aria-label={`${drawnCard.locked ? "Unlock" : "Lock"} ${drawnCard.card.title}`}
                      onClick={() => toggleCardLock(drawnCard.card.id)}
                    >
                      {drawnCard.locked ? "Locked" : "Lock"}
                    </button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : (
        <section className="challenge" aria-labelledby="empty-title">
          <div className="challenge-heading">
            <p className="eyebrow">Current Draw</p>
            <h2 id="empty-title">No challenge dealt yet.</h2>
            <p>
              {isOwner
                ? "Deal a Tiny Challenge to publish the current cards."
                : "The current JamCards challenge will appear here once it has been dealt."}
            </p>
          </div>
        </section>
      )}
    </main>
  );
}

function formatChallengeText(challengeCards: DrawnChallengeCard[]): string {
  const cardLines = challengeCards.map(
    (drawnCard) =>
      `${categoryLabels[drawnCard.card.category]}: ${drawnCard.card.title} - ${drawnCard.card.description}`,
  );

  return [`${tinyChallengeMode.name}`, "", ...cardLines].join("\n");
}
