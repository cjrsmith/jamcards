"use client";

import { LoadingLink as Link } from "@/components/LoadingLink";
import { useEffect, useState, useTransition } from "react";
import { setAttemptGamePublished } from "@/app/attempt-game-actions";
import { useConfirmationDialog } from "@/components/ConfirmationDialogProvider";
import type { AttemptGameSummary } from "@/lib/jamAttempts";

export function AttemptGameControl({ jamSlug, canSubmit, outcome }: { jamSlug: string; canSubmit: boolean; outcome: AttemptGameSummary | null }) {
  const [publicationIntent, setPublicationIntent] = useState(outcome?.publicationIntent ?? false);
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const confirmAction = useConfirmationDialog();
  const isPublished = publicationIntent && outcome?.moderationStatus === "visible";
  useEffect(() => setPublicationIntent(outcome?.publicationIntent ?? false), [outcome]);
  if (!outcome) {
    return canSubmit
      ? <Link className="primary-action" href={`/attempt-game/${jamSlug}`}>Add Game</Link>
      : <small>Game submission unlocks when this attempt is eligible.</small>;
  }
  async function changePublication(next: boolean) {
    const confirmed = await confirmAction({
      title: next ? "Publish this Game?" : "Unpublish this Game?",
      message: next
        ? "It will appear on your public Shelf."
        : "It will be removed from your public Shelf and kept private.",
      confirmLabel: next ? "Publish Game" : "Unpublish Game",
      variant: next ? "default" : "destructive",
    });
    if (!confirmed) return;

    startTransition(async () => {
      try {
        const result = await setAttemptGamePublished(jamSlug, next);
        setMessage(result.message);
        if (result.ok) setPublicationIntent(next);
      } catch {
        setMessage("The Game publication could not be changed. Please try again.");
      }
    });
  }
  return (
    <div className="attempt-game-controls">
      <strong>{outcome.title}</strong>
      <span>{outcome.moderationStatus === "blocked" && publicationIntent ? "Publication unavailable" : publicationIntent ? "Published Game" : "Saved privately"}</span>
      {isPublished ? <Link className="secondary-action" href={`/game/${outcome.slug}`}>View public Game</Link> : null}
      <button className={publicationIntent ? "text-action text-action-danger" : "primary-action"} type="button" disabled={isPending || (!publicationIntent && outcome.moderationStatus === "blocked")} onClick={() => changePublication(!publicationIntent)}>
        {publicationIntent ? "Unpublish Game" : "Publish Game"}
      </button>
      {!publicationIntent ? <Link className="text-action" href="/profile">Check public profile</Link> : null}
      <small role="status" aria-live="polite">{message}</small>
    </div>
  );
}
