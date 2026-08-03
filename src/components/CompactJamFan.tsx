import { categoryLabels } from "@/data/cardCategories";
import type { ChallengeCardSlot } from "@/types";

export function CompactJamFan({ slots, jamTitle }: { slots: ChallengeCardSlot[]; jamTitle: string }) {
  return (
    <div className="compact-jam-fan" data-dense={slots.length > 4 || undefined} role="img" aria-label={`${jamTitle} Jam cards`}>
      {slots.map((slot, index) => {
        const angle = slots.length > 4 ? 3 : 4;
        const rotation = (index - (slots.length - 1) / 2) * angle;

        return (
          <span
            className={`fan-card ${slot.card || slot.concealed ? "" : "fan-card-empty"}`}
            data-category={slot.category}
            key={slot.position}
            style={{ "--fan-rotation": `${rotation}deg` } as React.CSSProperties}
          >
            <small>{categoryLabels[slot.category]}</small>
            <strong>{slot.card?.title ?? (slot.concealed ? "Face down" : "Empty")}</strong>
          </span>
        );
      })}
    </div>
  );
}
