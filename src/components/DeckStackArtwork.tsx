import { categoryLabels } from "@/data/cardCategories";
import type { CardCategory } from "@/types";

interface DeckStackArtworkProps {
  category: CardCategory;
  compact?: boolean;
}

export function DeckStackArtwork({ category, compact = false }: DeckStackArtworkProps) {
  const label = categoryLabels[category];

  return (
    <span
      className={`deck-artwork ${compact ? "deck-artwork-compact" : ""}`}
      data-category={category}
      aria-hidden="true"
    >
      <span className="deck-layer deck-layer-back" />
      <span className="deck-layer deck-layer-middle" />
      <span className="deck-layer deck-layer-front">
        <span className="deck-mark">JC</span>
        <strong>{label}</strong>
      </span>
    </span>
  );
}
