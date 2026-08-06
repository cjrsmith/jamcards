"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { joinJam, leaveJam } from "@/app/attempt-actions";
import { useConfirmationDialog } from "@/components/ConfirmationDialogProvider";
import { GameSubmissionGate } from "@/components/GameSubmissionGate";
import { LoadingLink as Link } from "@/components/LoadingLink";
import type { ParticipationContext } from "@/lib/jamAttempts";
import type { JamverseState } from "@/lib/jamverse";

export function JamverseEntryAction({ jamSlug, jamTitle, state, challengeId, initialContext, showStatusBadge = true }: { jamSlug: string; jamTitle: string; state: JamverseState; challengeId: string | null; initialContext: ParticipationContext | null; showStatusBadge?: boolean }) {
  const [context, setContext] = useState(initialContext);
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const confirmAction = useConfirmationDialog();
  const router = useRouter();

  useEffect(() => {
    setContext(initialContext);
    setMessage("");
  }, [initialContext]);

  async function join() {
    if (!await confirmAction({ title: "Join this Jam?", message: "You'll use its fixed cards and shared clock.", confirmLabel: "Join" })) return;
    startTransition(async () => {
      const result = await joinJam(jamSlug);
      setMessage(result.message);
      if (result.ok) { setContext(result.context); router.refresh(); }
    });
  }

  async function leave() {
    if (!await confirmAction({ title: "Leave this Jam?", message: "You won't be able to join it again.", confirmLabel: "Leave Jam", variant: "destructive" })) return;
    startTransition(async () => {
      const result = await leaveJam(jamSlug);
      setMessage(result.message);
      if (result.ok) { setContext(result.context); router.refresh(); }
    });
  }

  let action: React.ReactNode = null;
  if (!context) {
    if (state === "upcoming" || state === "active") action = <Link className="secondary-action" href={`/sign-in?next=${encodeURIComponent(`/jam/${jamSlug}`)}`}>Join</Link>;
  } else if (context.state === "sign_in") {
    action = <Link className="secondary-action" href={`/sign-in?next=${encodeURIComponent(`/jam/${jamSlug}`)}`}>Join</Link>;
  } else if (context.state === "available") {
    action = <button className="secondary-action" type="button" disabled={isPending} onClick={join}>Join</button>;
  } else if (context.state === "joined" && context.canSubmit && context.minimumCompletedOn) {
    action = <><GameSubmissionGate challengeId={null} jamSlug={jamSlug} jamTitle={jamTitle} eligible automatic={false} dismissalScope="jamverse-participant" minimumCompletedOn={context.minimumCompletedOn} participant />{context.canLeave ? <button className="text-action text-action-danger" type="button" disabled={isPending} onClick={leave}>Leave Jam</button> : null}</>;
  } else if (context.state === "host" && context.canSubmit && context.minimumCompletedOn && challengeId) {
    action = <GameSubmissionGate challengeId={challengeId} jamSlug={jamSlug} jamTitle={jamTitle} eligible automatic={false} dismissalScope="jamverse-host" minimumCompletedOn={context.minimumCompletedOn} />;
  } else if (context.state === "joined" && context.hasOutcome) {
    action = <Link className="secondary-action" href="/shelf">My Games</Link>;
  } else if (context.state === "joined") {
    action = <>{showStatusBadge ? <span className="jam-status-badge">Joined</span> : null}{context.canLeave ? <button className="text-action text-action-danger" type="button" disabled={isPending} onClick={leave}>Leave Jam</button> : null}</>;
  } else if (context.state === "host") {
    action = showStatusBadge ? <span className="jam-status-badge">Your Jam</span> : null;
  } else if (context.state === "left") {
    action = <span className="jam-status-badge">Left</span>;
  }

  return <div className="jamverse-entry-action">{action}<small role="status" aria-live="polite">{message}</small></div>;
}
