"use client";

import { useState } from "react";
import { DeckStackArtwork } from "@/components/DeckStackArtwork";
import { LoadingLink as Link } from "@/components/LoadingLink";
import { PhysicalJamCard } from "@/components/PhysicalJamCard";
import { categoryLabels } from "@/data/cardCategories";
import { cards } from "@/data/cards";
import type { CardCategory, JamCard } from "@/types";

const categories = Object.keys(categoryLabels) as CardCategory[];
const cardsByCategory = new Map(categories.map((category) => [category, cards.filter((card) => card.enabled && card.category === category)]));

interface DeckState { index: number; current: JamCard | null; discarded: JamCard[]; }

export function DeckExplorer() {
  const [decks, setDecks] = useState<Partial<Record<CardCategory, DeckState>>>({});

  function draw(category: CardCategory) {
    const deck = cardsByCategory.get(category) ?? [];
    if (deck.length === 0) return;
    setDecks((current) => {
      const state = current[category] ?? { index: -1, current: null, discarded: [] };
      if (state.index >= deck.length - 1) return current;
      const index = state.index + 1;
      return { ...current, [category]: { index, current: deck[index], discarded: state.current ? [...state.discarded, state.current] : state.discarded } };
    });
  }

  function reset(category: CardCategory) {
    setDecks((current) => ({ ...current, [category]: { index: -1, current: null, discarded: [] } }));
  }

  return (
    <main id="main-content" className="deck-explorer-page">
      <header className="deck-explorer-header"><h1 className="page-title">Explore JamCard decks</h1><p>Click each deck to explore every card. Earlier cards collect in the discard pile.</p></header>
      <ul className="deck-explorer-grid">
        {categories.map((category) => {
          const state = decks[category];
          const label = categoryLabels[category];
          const recentDiscards = state?.discarded.slice(-3) ?? [];
          const deck = cardsByCategory.get(category) ?? [];
          const exhausted = Boolean(state && state.index === deck.length - 1);
          return <li key={category}><section className="explorer-station" data-category={category} aria-labelledby={`explorer-${category}`}>
            <h2 id={`explorer-${category}`}>{label}</h2>
            <div className="explorer-station-table">
              {exhausted ? <button className="secondary-action explorer-reset" type="button" onClick={() => reset(category)}>Reset</button> : <button className="explorer-deck-button" type="button" aria-label={`Draw a ${label} card`} onClick={() => draw(category)}><DeckStackArtwork category={category} /></button>}
              <div className="explorer-current" aria-live="polite">
                {state?.current ? <ol className="explorer-current-card" key={`${category}-${state.index}`}><PhysicalJamCard slot={{ position: 0, category, card: state.current, revealed: true }} selected={false} selectable={false} forceReveal onSelect={() => undefined} /></ol> : null}
              </div>
              <div className="explorer-discard" aria-label={`${label} discard pile`}>
                {recentDiscards.map((card, index) => <span className="explorer-discard-card physical-card" style={{ "--discard-index": index } as React.CSSProperties} key={`${card.id}-${index}`} aria-hidden="true"><span className="card-face card-back"><span className="card-back-mark">JC</span><strong>{label}</strong></span></span>)}
              </div>
            </div>
          </section></li>;
        })}
      </ul>
      <footer className="deck-explorer-cta"><Link className="primary-action" href="/sign-in?next=%2Fconcoct">Sign In to create a Jam</Link></footer>
    </main>
  );
}
