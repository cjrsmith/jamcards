"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setJamverseListing } from "@/app/jamverse-actions";
import { useConfirmationDialog } from "@/components/ConfirmationDialogProvider";

export function JamverseListingControl({
  challengeId,
  initialListed,
  jamSlug,
}: {
  challengeId: string;
  initialListed: boolean;
  jamSlug: string;
}) {
  const [listed, setListed] = useState(initialListed);
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const confirmAction = useConfirmationDialog();

  useEffect(() => {
    setListed(initialListed);
    setMessage("");
  }, [challengeId, initialListed]);

  async function changeListing() {
    const nextListed = !listed;

    if (!nextListed && !await confirmAction({
      title: "Remove this Jam from Jamverse?",
      message: "Its direct link and game page will still work.",
      confirmLabel: "Remove from Jamverse",
      variant: "destructive",
    })) {
      return;
    }

    startTransition(async () => {
      try {
        const result = await setJamverseListing(challengeId, nextListed, jamSlug);
        setMessage(result.message);

        if (result.ok) {
          setListed(result.listed);
          router.refresh();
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
