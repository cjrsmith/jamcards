import { categoryLabels } from "@/data/cardCategories";
import type { ChallengeCardSlot } from "@/types";

export function CompactJamFan({ slots, jamTitle }: { slots: ChallengeCardSlot[]; jamTitle: string }) {
  return (
    <div className="compact-jam-fan" role="img" aria-label={`${jamTitle} Jam cards`}>
      {slots.map((slot, index) => (
        <span
          className={`fan-card ${slot.card || slot.concealed ? "" : "fan-card-empty"}`}
          data-category={slot.category}
          key={slot.position}
          style={{ "--fan-index": index } as React.CSSProperties}
        >
          <small>{categoryLabels[slot.category]}</small>
          <strong>{slot.card?.title ?? (slot.concealed ? "Face down" : "Empty")}</strong>
        </span>
      ))}
    </div>
  );
}
