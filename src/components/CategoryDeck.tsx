import { DeckStackArtwork } from "@/components/DeckStackArtwork";
import { categoryLabels } from "@/data/cardCategories";
import type { CardCategory } from "@/types";

interface CategoryDeckProps {
  category: CardCategory;
  position: number;
  enabled: boolean;
  onDeal: () => void;
}

export function CategoryDeck({ category, position, enabled, onDeal }: CategoryDeckProps) {
  const label = categoryLabels[category];

  return (
    <li className="deck-slot" data-category={category}>
      <button
        className="category-deck"
        id={`deck-${position}`}
        type="button"
        disabled={!enabled}
        aria-label={enabled ? `Deal a replacement from the ${label} deck` : `${label} deck`}
        onClick={onDeal}
      >
        <DeckStackArtwork category={category} />
      </button>
      {enabled ? <small>Deal replacement</small> : null}
    </li>
  );
}
