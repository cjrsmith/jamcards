"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitGame } from "@/app/game-actions";

interface GameSubmissionDialogProps {
  challengeId: string;
  jamTitle: string;
  open: boolean;
  minimumCompletedOn: string;
  onClose: () => void;
}

export function GameSubmissionDialog({
  challengeId,
  jamTitle,
  open,
  minimumCompletedOn,
  onClose,
}: GameSubmissionDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const errorSummaryRef = useRef<HTMLParagraphElement>(null);
  const id = useId();
  const [title, setTitle] = useState("");
  const [gameUrl, setGameUrl] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [completedOn, setCompletedOn] = useState("");
  const [description, setDescription] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (open && dialog && !dialog.open) {
      if (!completedOn) {
        setCompletedOn(new Date().toISOString().slice(0, 10));
      }
      dialog.showModal();
    } else if (!open && dialog?.open) {
      dialog.close();
    }
  }, [completedOn, open]);

  function closeDialog() {
    if (!isPending) {
      dialogRef.current?.close();
      onClose();
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});

    startTransition(async () => {
      try {
        const result = await submitGame({
          challengeId,
          title,
          gameUrl,
          sourceUrl,
          completedOn,
          description,
          thumbnailUrl,
        });

        if (!result.ok || !result.gameSlug) {
          setErrors(result.errors);
          window.requestAnimationFrame(() => errorSummaryRef.current?.focus());
          return;
        }

        dialogRef.current?.close();
        router.push(`/game/${result.gameSlug}`);
      } catch {
        setErrors({ form: "The game could not be added. Please try again." });
        window.requestAnimationFrame(() => errorSummaryRef.current?.focus());
      }
    });
  }

  return (
    <dialog
      className="game-dialog"
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault();
        closeDialog();
      }}
      onClose={() => {
        if (open) {
          onClose();
        }
      }}
    >
      <form className="game-submission-form" onSubmit={handleSubmit}>
        <header>
          <p className="stage-kicker">Add your game</p>
          <h2 id={`${id}-title`}>{jamTitle} is waiting for its game.</h2>
          <p>The information you publish here will be visible on the public Game page.</p>
        </header>

        {Object.values(errors).some(Boolean) ? (
          <p className="form-error-summary" id={`${id}-errors`} ref={errorSummaryRef} role="alert" tabIndex={-1}>
            {errors.form ?? "Check the highlighted fields."}
          </p>
        ) : null}

        <SubmissionField label="Game title" error={errors.title}>
          <input
            id={`${id}-game-title`}
            name="title"
            type="text"
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? `${id}-title-error` : undefined}
            value={title}
            maxLength={120}
            autoFocus
            disabled={isPending}
            onChange={(event) => {
              setTitle(event.target.value);
              setErrors((current) => ({ ...current, title: "" }));
            }}
          />
        </SubmissionField>

        <SubmissionField label="Game or project URL" error={errors.gameUrl} hint="A playable page, Itch.io page, or project page.">
          <input
            id={`${id}-game-url`}
            name="gameUrl"
            type="url"
            aria-invalid={Boolean(errors.gameUrl)}
            aria-describedby={errors.gameUrl ? `${id}-game-url-error` : undefined}
            inputMode="url"
            value={gameUrl}
            placeholder="https://"
            disabled={isPending}
            onChange={(event) => {
              setGameUrl(event.target.value);
              setErrors((current) => ({ ...current, gameUrl: "" }));
            }}
          />
        </SubmissionField>

        <SubmissionField label="Source URL (optional)" error={errors.sourceUrl}>
          <input
            id={`${id}-source-url`}
            name="sourceUrl"
            type="url"
            aria-invalid={Boolean(errors.sourceUrl)}
            aria-describedby={errors.sourceUrl ? `${id}-source-url-error` : undefined}
            inputMode="url"
            value={sourceUrl}
            placeholder="https://github.com/..."
            disabled={isPending}
            onChange={(event) => {
              setSourceUrl(event.target.value);
              setErrors((current) => ({ ...current, sourceUrl: "" }));
            }}
          />
        </SubmissionField>

        <SubmissionField label="Completion date" error={errors.completedOn}>
          <input
            id={`${id}-completed-on`}
            name="completedOn"
            type="date"
            min={minimumCompletedOn || undefined}
            max={new Date().toISOString().slice(0, 10)}
            aria-invalid={Boolean(errors.completedOn)}
            aria-describedby={errors.completedOn ? `${id}-completed-on-error` : undefined}
            value={completedOn}
            disabled={isPending}
            onChange={(event) => {
              setCompletedOn(event.target.value);
              setErrors((current) => ({ ...current, completedOn: "" }));
            }}
          />
        </SubmissionField>

        <SubmissionField label="Description" error={errors.description}>
          <textarea
            id={`${id}-description`}
            name="description"
            value={description}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={errors.description ? `${id}-description-error` : undefined}
            maxLength={4000}
            rows={5}
            disabled={isPending}
            onChange={(event) => {
              setDescription(event.target.value);
              setErrors((current) => ({ ...current, description: "" }));
            }}
          />
        </SubmissionField>

        <SubmissionField label="Thumbnail URL (optional)" error={errors.thumbnailUrl} hint="Uploads and automatic Itch.io artwork are coming later.">
          <input
            id={`${id}-thumbnail-url`}
            name="thumbnailUrl"
            type="url"
            aria-invalid={Boolean(errors.thumbnailUrl)}
            aria-describedby={errors.thumbnailUrl ? `${id}-thumbnail-url-error` : undefined}
            inputMode="url"
            value={thumbnailUrl}
            placeholder="https://"
            disabled={isPending}
            onChange={(event) => {
              setThumbnailUrl(event.target.value);
              setErrors((current) => ({ ...current, thumbnailUrl: "" }));
            }}
          />
        </SubmissionField>

        <div className="dialog-actions">
          <button className="text-action" type="button" disabled={isPending} onClick={closeDialog}>
            Not now
          </button>
          <button className="primary-action" type="submit" disabled={isPending}>
            {isPending ? "Adding..." : "Add game"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function SubmissionField({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="submission-field">
      <span>{label}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
      {error ? <strong className="field-error" id={getErrorId(children)}>{error}</strong> : null}
    </label>
  );
}

function getErrorId(children: React.ReactNode) {
  if (!children || typeof children !== "object" || !("props" in children)) {
    return undefined;
  }

  const describedBy = (children as React.ReactElement<{ "aria-describedby"?: string }>).props["aria-describedby"];
  return describedBy;
}
