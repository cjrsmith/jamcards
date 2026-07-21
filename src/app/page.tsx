"use client";

import { useEffect, useState } from "react";
import { tinyChallengeMode } from "@/data/challengeModes";
import { cards } from "@/data/cards";
import {
  createDrawnChallengeCards,
  drawChallengeCards,
  rerollChallengeCard,
  rerollUnlockedChallengeCards,
} from "@/lib/challenge";
import type { CardCategory, DrawnChallengeCard } from "@/types";

const savedChallengeKey = "jamcards.currentChallenge";
const tinyChallengeCardCount = tinyChallengeMode.draws.reduce(
  (total, draw) => total + draw.count,
  0,
);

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

interface SavedChallengeCard {
  cardId: string;
  locked: boolean;
}

export default function Home() {
  const [challengeCards, setChallengeCards] = useState<DrawnChallengeCard[]>([]);
  const [statusMessage, setStatusMessage] = useState("");
  const [hasLoadedSavedChallenge, setHasLoadedSavedChallenge] = useState(false);

  useEffect(() => {
    const savedChallenge = window.localStorage.getItem(savedChallengeKey);

    if (savedChallenge) {
      const parsedChallenge = parseSavedChallenge(savedChallenge);
      setChallengeCards(parsedChallenge);

      if (parsedChallenge.length > 0) {
        setStatusMessage("Saved challenge restored on this device.");
      }
    }

    setHasLoadedSavedChallenge(true);
  }, []);

  useEffect(() => {
    if (!hasLoadedSavedChallenge) {
      return;
    }

    if (challengeCards.length === 0) {
      window.localStorage.removeItem(savedChallengeKey);
      return;
    }

    window.localStorage.setItem(
      savedChallengeKey,
      JSON.stringify(
        challengeCards.map((drawnCard) => ({
          cardId: drawnCard.card.id,
          locked: drawnCard.locked,
        })),
      ),
    );
  }, [challengeCards, hasLoadedSavedChallenge]);

  function generateTinyChallenge() {
    setChallengeCards(
      createDrawnChallengeCards(drawChallengeCards(cards, tinyChallengeMode)),
    );
    setStatusMessage("Tiny Challenge generated and saved on this device.");
  }

  function rerollCard(cardId: string) {
    setChallengeCards((currentCards) =>
      rerollChallengeCard(cards, tinyChallengeMode, currentCards, cardId),
    );
    setStatusMessage("Card rerolled.");
  }

  function rerollUnlockedCards() {
    setChallengeCards((currentCards) =>
      rerollUnlockedChallengeCards(cards, tinyChallengeMode, currentCards),
    );
    setStatusMessage("Unlocked cards rerolled.");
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

  function resetChallenge() {
    setChallengeCards([]);
    setStatusMessage("Challenge reset and removed from this device.");
  }

  function toggleCardLock(cardId: string) {
    setChallengeCards((currentCards) =>
      currentCards.map((drawnCard) =>
        drawnCard.card.id === cardId
          ? { ...drawnCard, locked: !drawnCard.locked }
          : drawnCard,
      ),
    );
    setStatusMessage("Card lock updated.");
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
            JamCards creates compact game jam briefs designed to reduce scope,
            remove decisions, and help you complete more projects.
          </p>
          <button className="primary-action" type="button" onClick={generateTinyChallenge}>
            {hasChallenge ? "Generate a New Tiny Challenge" : "Generate a Tiny Challenge"}
          </button>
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
            <button
              className="secondary-action"
              type="button"
              disabled={allCardsLocked}
              onClick={rerollUnlockedCards}
            >
              Reroll Unlocked
            </button>
            <button className="secondary-action" type="button" onClick={copyChallenge}>
              Copy Challenge
            </button>
            <button className="secondary-action" type="button" onClick={resetChallenge}>
              Reset
            </button>
          </div>

          <p className="status" role="status" aria-live="polite">
            {statusMessage || "Current challenge is saved on this device."}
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
                <div
                  className="card-actions"
                  role="group"
                  aria-label={`${drawnCard.card.title} actions`}
                >
                  <button
                    className="card-control"
                    type="button"
                    aria-label={`Reroll ${drawnCard.card.title}`}
                    onClick={() => rerollCard(drawnCard.card.id)}
                  >
                    Reroll
                  </button>
                  <button
                    className="card-control"
                    type="button"
                    aria-pressed={drawnCard.locked}
                    aria-label={`${drawnCard.locked ? "Unlock" : "Lock"} ${drawnCard.card.title}`}
                    onClick={() => toggleCardLock(drawnCard.card.id)}
                  >
                    {drawnCard.locked ? "Locked" : "Lock"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}

function parseSavedChallenge(savedChallenge: string): DrawnChallengeCard[] {
  try {
    const parsedChallenge = JSON.parse(savedChallenge) as SavedChallengeCard[];

    if (!Array.isArray(parsedChallenge) || parsedChallenge.length !== tinyChallengeCardCount) {
      return [];
    }

    const restoredCards = parsedChallenge.flatMap((savedCard) => {
      const card = cards.find((candidateCard) => candidateCard.id === savedCard.cardId);

      if (!card) {
        return [];
      }

      return [{ card, locked: Boolean(savedCard.locked) }];
    });

    return restoredCards.length === tinyChallengeCardCount ? restoredCards : [];
  } catch {
    return [];
  }
}

function formatChallengeText(challengeCards: DrawnChallengeCard[]): string {
  const cardLines = challengeCards.map(
    (drawnCard) =>
      `${categoryLabels[drawnCard.card.category]}: ${drawnCard.card.title} - ${drawnCard.card.description}`,
  );

  return [`${tinyChallengeMode.name}`, "", ...cardLines].join("\n");
}

