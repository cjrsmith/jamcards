"use client";

import { useState } from "react";
import { DeckStackArtwork } from "@/components/DeckStackArtwork";
import { LoadingLink as Link } from "@/components/LoadingLink";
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
      const index = (state.index + 1) % deck.length;
      return { ...current, [category]: { index, current: deck[index], discarded: state.current ? [...state.discarded, state.current] : state.discarded } };
    });
  }

  return (
    <main id="main-content" className="deck-explorer-page">
      <header className="deck-explorer-header"><h1 className="page-title">Explore JamCard decks</h1><p>Draw as often as you like. Earlier cards collect in the discard pile.</p></header>
      <ul className="deck-explorer-grid">
        {categories.map((category) => {
          const state = decks[category];
          const label = categoryLabels[category];
          const recentDiscards = state?.discarded.slice(-3) ?? [];
          return <li key={category}><section className="explorer-station" data-category={category} aria-labelledby={`explorer-${category}`}>
            <h2 id={`explorer-${category}`}>{label}</h2>
            <div className="explorer-station-table">
              <button className="explorer-deck-button" type="button" aria-label={`Draw a ${label} card`} onClick={() => draw(category)}><DeckStackArtwork category={category} compact /><span>Draw</span></button>
              <div className="explorer-current" aria-live="polite">
                {state?.current ? <article className="explorer-card" key={`${category}-${state.index}`}><span>{label}</span><strong>{state.current.title}</strong><p>{state.current.description}</p></article> : <div className="explorer-card-placeholder"><strong>Draw from this deck</strong><span>The card will land here.</span></div>}
              </div>
              <div className="explorer-discard" aria-label={`${label} discard pile, ${state?.discarded.length ?? 0} cards`}>
                {recentDiscards.map((card, index) => <span className="explorer-discard-card" style={{ "--discard-index": index } as React.CSSProperties} key={`${card.id}-${index}`} aria-hidden="true"><small>{card.title}</small></span>)}
                <strong>{state?.discarded.length ?? 0}</strong><small>discarded</small>
              </div>
            </div>
          </section></li>;
        })}
      </ul>
      <footer className="deck-explorer-cta"><Link className="primary-action" href="/sign-in?next=%2Fconcoct">Sign In to create a Jam</Link></footer>
    </main>
  );
}
