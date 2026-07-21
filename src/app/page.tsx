"use client";

import { useState } from "react";
import { tinyChallengeMode } from "@/data/challengeModes";
import { cards } from "@/data/cards";
import { createDrawnChallengeCards, drawChallengeCards } from "@/lib/challenge";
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

export default function Home() {
  const [challengeCards, setChallengeCards] = useState<DrawnChallengeCard[]>([]);

  function generateTinyChallenge() {
    setChallengeCards(
      createDrawnChallengeCards(drawChallengeCards(cards, tinyChallengeMode)),
    );
  }

  function toggleCardLock(cardId: string) {
    setChallengeCards((currentCards) =>
      currentCards.map((drawnCard) =>
        drawnCard.card.id === cardId
          ? { ...drawnCard, locked: !drawnCard.locked }
          : drawnCard,
      ),
    );
  }

  return (
    <main className="shell">
      <section className="hero" aria-labelledby="page-title">
        <p className="eyebrow">JamCards</p>
        <h1 id="page-title">Draw constraints. Make a small game. Finish it.</h1>
        <p className="lede">
          JamCards creates compact game jam briefs designed to reduce scope,
          remove decisions, and help you complete more projects.
        </p>
        <button className="primary-action" type="button" onClick={generateTinyChallenge}>
          Generate a Tiny Challenge
        </button>
      </section>

      {challengeCards.length > 0 ? (
        <section className="challenge" aria-labelledby="challenge-title">
          <div className="challenge-heading">
            <p className="eyebrow">Current Draw</p>
            <h2 id="challenge-title">{tinyChallengeMode.name}</h2>
            <p>{tinyChallengeMode.description}</p>
          </div>

          <div className="card-grid" aria-label="Generated challenge cards">
            {challengeCards.map((drawnCard) => (
              <article className="jam-card" key={drawnCard.card.id}>
                <div className="card-topline">
                  <span>{categoryLabels[drawnCard.card.category]}</span>
                  <span>{drawnCard.card.difficulty}</span>
                </div>
                <h3>{drawnCard.card.title}</h3>
                <p>{drawnCard.card.description}</p>
                <button
                  className="card-control"
                  type="button"
                  aria-pressed={drawnCard.locked}
                  aria-label={`${drawnCard.locked ? "Unlock" : "Lock"} ${drawnCard.card.title}`}
                  onClick={() => toggleCardLock(drawnCard.card.id)}
                >
                  {drawnCard.locked ? "Locked" : "Lock card"}
                </button>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}

