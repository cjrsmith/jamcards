"use client";

import { useEffect, useState, useTransition } from "react";
import { setJamverseListing } from "@/app/jamverse-actions";

export function JamverseListingControl({
  challengeId,
  initialListed,
}: {
  challengeId: string;
  initialListed: boolean;
}) {
  const [listed, setListed] = useState(initialListed);
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setListed(initialListed);
    setMessage("");
  }, [challengeId, initialListed]);

  function changeListing() {
    const nextListed = !listed;

    if (!nextListed && !window.confirm(
      "Remove this Jam from Jamverse? Its direct link and game page will still work.",
    )) {
      return;
    }

    startTransition(async () => {
      try {
        const result = await setJamverseListing(challengeId, nextListed);
        setMessage(result.message);

        if (result.ok) {
          setListed(result.listed);
        }
      } catch {
        setMessage("The Jamverse listing could not be changed.");
      }
    });
  }

  return (
    <div className="jamverse-listing-control">
      <button
        className="text-action"
        type="button"
        disabled={isPending}
        onClick={changeListing}
      >
        {isPending
          ? "Updating Jamverse..."
          : listed
            ? "Remove from Jamverse"
            : "List in Jamverse"}
      </button>
      <p role="status" aria-live="polite">
        {message || (listed ? "Discoverable in Jamverse." : "Direct-link only.")}
      </p>
    </div>
  );
}
