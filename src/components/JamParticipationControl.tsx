"use client";

import { LoadingLink as Link } from "@/components/LoadingLink";
import { useEffect, useRef, useState, useTransition } from "react";
import { joinJam, leaveJam } from "@/app/attempt-actions";
import { BoundaryAutoRefresh } from "@/components/BoundaryAutoRefresh";
import { useConfirmationDialog } from "@/components/ConfirmationDialogProvider";
import type { ParticipationContext } from "@/lib/jamAttempts";

export function JamParticipationControl({ slug, initialContext }: { slug: string; initialContext: ParticipationContext }) {
  const [context, setContext] = useState(initialContext);
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const confirmAction = useConfirmationDialog();

  useEffect(() => {
    const activeElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const action = sectionRef.current?.contains(activeElement) ? activeElement?.dataset.participationAction : undefined;
    const actionWillDisappear =
      (action === "join" && initialContext.state !== "available") ||
      (action === "leave" && !(initialContext.state === "joined" && initialContext.canLeave));
    setContext(initialContext);
    if (actionWillDisappear) window.requestAnimationFrame(() => headingRef.current?.focus());
  }, [initialContext]);

  async function join() {
    const confirmed = await confirmAction({
      title: "Join this Jam?",
      message: "You will join with its fixed cards and shared deadline.",
      confirmLabel: "Join Jam",
    });
    if (!confirmed) return;

    startTransition(async () => {
      const result = await joinJam(slug);
      setMessage(result.message);
      if (result.ok) { setContext(result.context); window.requestAnimationFrame(() => headingRef.current?.focus()); }
    });
  }

  async function leave() {
    const confirmed = await confirmAction({
      title: "Leave this attempt?",
      message: "You will not be able to join it again.",
      confirmLabel: "Leave attempt",
      variant: "destructive",
    });
    if (!confirmed) return;

    startTransition(async () => {
      const result = await leaveJam(slug);
      setMessage(result.message);
      if (result.ok) { setContext(result.context); window.requestAnimationFrame(() => headingRef.current?.focus()); }
    });
  }

  if (context.state === "host") return null;

  return (
    <>
      <BoundaryAutoRefresh refreshAt={context.nextBoundaryAt} initialNow={context.evaluatedAt} />
      <section ref={sectionRef} className="participation-ticket" aria-labelledby="participation-title" aria-busy={isPending}>
      <p className="stage-kicker">{context.state === "joined" ? "Joined" : "Join"}</p>
      <h2 ref={headingRef} id="participation-title" tabIndex={-1}>{participationTitle(context.state)}</h2>
      <p>{participationCopy(context)}</p>
      {context.state === "sign_in" ? (
        <Link className="primary-action" href={`/sign-in?next=${encodeURIComponent(`/jam/${slug}`)}`}>Sign in to join</Link>
      ) : null}
      {context.state === "available" ? <button className="primary-action" data-participation-action="join" type="button" disabled={isPending} onClick={join}>Join Jam</button> : null}
      {context.state === "joined" && context.canSubmit ? <Link className="primary-action" href={`/attempt-game/${slug}`}>Add Game</Link> : null}
      {context.state === "joined" && context.hasOutcome ? <Link className="secondary-action" href="/shelf#attempts">Manage submitted Game</Link> : null}
      {context.state === "joined" && !context.canSubmit && !context.hasOutcome ? <Link className="secondary-action" href="/shelf#attempts">View on My Shelf</Link> : null}
      {context.state === "joined" && context.canLeave ? <button className="text-action text-action-danger" data-participation-action="leave" type="button" disabled={isPending} onClick={leave}>Leave attempt</button> : null}
      <p className="participation-message" role="status" aria-live="polite">{message}</p>
      </section>
    </>
  );
}

function participationTitle(state: ParticipationContext["state"]) {
  if (state === "joined") return "Your attempt is on the table.";
  if (state === "left") return "You left this attempt.";
  if (state === "unavailable") return "Joining is closed.";
  return "Make from this hand.";
}
function participationCopy(context: ParticipationContext) {
  if (context.state === "joined" && context.hasOutcome) return "Your Game is saved. Manage its public visibility from your Shelf.";
  if (context.state === "joined" && context.canSubmit) return "This attempt is ready for the Game you made from this hand.";
  if (context.state === "joined" && context.submissionState === "closed") return "The submission deadline has passed. This attempt can no longer accept a Game.";
  if (context.state === "joined" && context.submissionState === "not_started") return "Game submissions open when this Jam starts.";
  if (context.state === "joined") return "This attempt uses the host's fixed cards and shared deadline.";
  if (context.state === "left") return "The Jam remains available to inspect, but this attempt cannot be rejoined.";
  if (context.state === "unavailable") return "This Jam is not currently accepting new attempts.";
  return "Join with these exact cards. Joining does not restart or extend the shared clock.";
}
