"use client";

import { useEffect, useState } from "react";
import { GameSubmissionDialog } from "@/components/GameSubmissionDialog";

interface GameSubmissionGateProps {
  challengeId: string | null;
  jamSlug: string;
  jamTitle: string;
  eligible: boolean;
  automatic?: boolean;
  dismissalScope?: string;
  minimumCompletedOn?: string;
  participant?: boolean;
}

export function GameSubmissionGate({
  challengeId,
  jamSlug,
  jamTitle,
  eligible,
  automatic = true,
  dismissalScope = "current",
  minimumCompletedOn = "",
  participant = false,
}: GameSubmissionGateProps) {
  const [open, setOpen] = useState(false);
  const dismissalKey = `jamcards:submission-prompt-dismissed:${dismissalScope}:${jamSlug}`;

  useEffect(() => {
    let dismissed = false;

    try {
      dismissed = window.sessionStorage.getItem(dismissalKey) === "true";
    } catch {
      dismissed = false;
    }

    if (eligible && automatic && !dismissed) {
      setOpen(true);
    }
  }, [automatic, dismissalKey, eligible]);

  if (!eligible && !open) {
    return null;
  }

  function dismiss() {
    try {
      window.sessionStorage.setItem(dismissalKey, "true");
    } catch {
      // Storage can be unavailable in privacy-restricted contexts.
    }
    setOpen(false);
  }

  return (
    <>
      {eligible ? <button className="primary-action" type="button" onClick={() => setOpen(true)}>
        Add Game
      </button> : null}
      <GameSubmissionDialog
        challengeId={challengeId}
        jamSlug={jamSlug}
        jamTitle={jamTitle}
        open={open}
        minimumCompletedOn={minimumCompletedOn}
        submissionOpen={eligible}
        participant={participant}
        onClose={dismiss}
      />
    </>
  );
}
