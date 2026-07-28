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
        <span className="deck-layer deck-layer-back" aria-hidden="true" />
        <span className="deck-layer deck-layer-middle" aria-hidden="true" />
        <span className="deck-layer deck-layer-front">
          <span className="deck-mark" aria-hidden="true">JC</span>
          <strong>{label}</strong>
        </span>
      </button>
      {enabled ? <small>Deal replacement</small> : null}
    </li>
  );
}
