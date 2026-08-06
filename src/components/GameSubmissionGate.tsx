"use client";

import { useEffect, useState } from "react";
import { GameSubmissionDialog } from "@/components/GameSubmissionDialog";

interface GameSubmissionGateProps {
  challengeId: string;
  jamSlug: string;
  jamTitle: string;
  eligible: boolean;
  automatic?: boolean;
  dismissalScope?: string;
  minimumCompletedOn?: string;
}

export function GameSubmissionGate({
  challengeId,
  jamSlug,
  jamTitle,
  eligible,
  automatic = true,
  dismissalScope = "current",
  minimumCompletedOn = "",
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
        jamTitle={jamTitle}
        open={open}
        minimumCompletedOn={minimumCompletedOn}
        submissionOpen={eligible}
        onClose={dismiss}
      />
    </>
  );
}
