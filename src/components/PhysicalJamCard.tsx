import { categoryLabels } from "@/data/cardCategories";
import type { ChallengeCardSlot } from "@/types";

interface PhysicalJamCardProps {
  slot: ChallengeCardSlot;
  selected: boolean;
  selectable: boolean;
  forceReveal: boolean;
  onSelect: (position: number) => void;
  children?: React.ReactNode;
}

export function PhysicalJamCard({
  slot,
  selected,
  selectable,
  forceReveal,
  onSelect,
  children,
}: PhysicalJamCardProps) {
  const category = categoryLabels[slot.category];
  const occupied = Boolean(slot.card) || slot.concealed;
  const faceUp = Boolean(slot.card) && (slot.revealed || forceReveal);
  const accessibleLabel =
    faceUp && slot.card
      ? `${category} card: ${slot.card.title}. ${slot.card.description}`
      : `${category} card, face down`;
  const trayId = `card-actions-${slot.position}`;
  const cardVisual = (
    <span className={`physical-card ${faceUp ? "is-face-up" : "is-face-down"}`}>
      {faceUp && slot.card ? (
        <span className="card-face card-front">
          <span className="card-category">{category}</span>
          <span className="card-title-panel">
            <strong>{slot.card.title}</strong>
          </span>
          <span className="card-description">{slot.card.description}</span>
        </span>
      ) : (
        <span className="card-face card-back" aria-hidden="true">
          <span className="card-back-mark">JC</span>
          <strong>{category}</strong>
        </span>
      )}
    </span>
  );

  return (
    <li className="jam-slot" data-category={slot.category}>
      {occupied ? (
        selectable ? (
          <button
            className="card-select"
            id={`card-trigger-${slot.position}`}
            type="button"
            aria-pressed={selected}
            aria-expanded={selected}
            aria-controls={trayId}
            aria-label={accessibleLabel}
            onClick={() => onSelect(slot.position)}
          >
            {cardVisual}
          </button>
        ) : (
          <article className="card-static" aria-label={accessibleLabel}>
            {cardVisual}
          </article>
        )
      ) : (
        <div className="empty-card-slot" role="status">
          <span>{category}</span>
          <strong>Discarded</strong>
        </div>
      )}
      <div className="card-action-tray" id={trayId}>
        {selected ? children : null}
      </div>
    </li>
  );
}
