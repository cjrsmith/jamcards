"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitGame } from "@/app/game-actions";
import { createAttemptGame } from "@/app/attempt-game-actions";
import { LoadingOverlay } from "@/components/LoadingOverlay";
import { useNavigationLoading } from "@/components/NavigationLoadingProvider";
import { RequiredFieldNote, RequiredMark } from "@/components/RequiredField";
import { advanceCompletionDateDefault, completionDateInputMinimum, localCalendarDate } from "@/lib/calendarDate";
import { useDocumentScrollLock } from "@/hooks/useDocumentScrollLock";
import { useLocalCalendarDate } from "@/hooks/useLocalCalendarDate";


interface GameSubmissionDialogProps {
  challengeId: string | null;
  jamSlug: string;
  jamTitle: string;
  open: boolean;
  minimumCompletedOn: string;
  submissionOpen: boolean;
  participant: boolean;
  onClose: () => void;
}

export function GameSubmissionDialog({
  challengeId,
  jamSlug,
  jamTitle,
  open,
  minimumCompletedOn,
  submissionOpen,
  participant,
  onClose,
}: GameSubmissionDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const errorSummaryRef = useRef<HTMLParagraphElement>(null);
  const previousLocalToday = useRef("");
  const id = useId();
  const [title, setTitle] = useState("");
  const [gameUrl, setGameUrl] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [completedOn, setCompletedOn] = useState("");
  const localToday = useLocalCalendarDate();
  const [description, setDescription] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [, startTransition] = useTransition();
  const router = useRouter();
  const { showLoading } = useNavigationLoading();
  useDocumentScrollLock(isSubmitting);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (open && dialog) {
      if (localToday) {
        setCompletedOn((current) => advanceCompletionDateDefault(current, previousLocalToday.current, localToday));
        previousLocalToday.current = localToday;
      }
      if (!dialog.open) dialog.showModal();
    } else if (!open && dialog?.open) {
      dialog.close();
    }
  }, [localToday, open]);

  useEffect(() => {
    if (open && !submissionOpen) {
      setErrors({ form: "The submission deadline has passed. Your Game was not added." });
      window.requestAnimationFrame(() => errorSummaryRef.current?.focus());
    }
  }, [open, submissionOpen]);

  function closeDialog() {
    if (!isSubmitting) {
      dialogRef.current?.close();
      onClose();
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!submissionOpen) {
      setErrors({ form: "The submission deadline has passed. Your Game was not added." });
      window.requestAnimationFrame(() => errorSummaryRef.current?.focus());
      return;
    }
    setErrors({});
    setIsSubmitting(true);

    startTransition(async () => {
      let navigating = false;

      try {
        let result;
        let gameSlug: string | null;
        if (participant) {
          const participantResult = await createAttemptGame({ jamSlug, minimumCompletedOn, title, gameUrl, sourceUrl, completedOn, description, localToday: localCalendarDate() });
          result = participantResult;
          gameSlug = participantResult.slug;
        } else {
          const hostResult = await submitGame({ challengeId, title, gameUrl, sourceUrl, completedOn, description, thumbnailUrl, localToday: localCalendarDate() });
          result = hostResult;
          gameSlug = hostResult.gameSlug;
        }

        if (!result.ok || !gameSlug) {
          setErrors(result.errors);
          window.requestAnimationFrame(() => errorSummaryRef.current?.focus());
          return;
        }

        dialogRef.current?.close();
        navigating = true;
        showLoading("Adding your game...");
        router.push(`/game/${gameSlug}`);
      } catch {
        setErrors({ form: "The game could not be added. Please try again." });
        window.requestAnimationFrame(() => errorSummaryRef.current?.focus());
      } finally {
        if (!navigating) {
          setIsSubmitting(false);
        }
      }
    });
  }

  const completedOnMinimum = completionDateInputMinimum(minimumCompletedOn);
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
      <form className="game-submission-form" onSubmit={handleSubmit} noValidate aria-busy={isSubmitting} inert={isSubmitting}>
        <header>
          <p className="stage-kicker">Add your Game</p>
          <h2 id={`${id}-title`}>Add a Game for {jamTitle}.</h2>
          <p>Its visibility follows this Jam: listed Jams show submitted Games publicly, while unlisted Jams keep them in My Games. You can edit it while this Jam accepts submissions.</p>
        </header>

        {Object.values(errors).some(Boolean) ? (
          <p className="form-error-summary" id={`${id}-errors`} ref={errorSummaryRef} role="alert" tabIndex={-1}>
            {errors.form ?? "Check the highlighted fields."}
          </p>
        ) : null}
        <RequiredFieldNote />

        <SubmissionField label="Game title" required error={errors.title}>
          <input
            id={`${id}-game-title`}
            name="title"
            required
            type="text"
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? `${id}-title-error` : undefined}
            value={title}
            maxLength={120}
            autoFocus
            disabled={isSubmitting}
            onChange={(event) => {
              setTitle(event.target.value);
              setErrors((current) => ({ ...current, title: "" }));
            }}
          />
        </SubmissionField>

        <SubmissionField label="Game or project URL" required hintId={`${id}-game-url-help`} error={errors.gameUrl} hint="A playable page, Itch.io page, or project page.">
          <input
            id={`${id}-game-url`}
            name="gameUrl"
            required
            type="url"
            aria-invalid={Boolean(errors.gameUrl)}
            aria-describedby={`${id}-game-url-help${errors.gameUrl ? ` ${id}-game-url-error` : ""}`}
            inputMode="url"
            value={gameUrl}
            placeholder="https://"
            disabled={isSubmitting}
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
            disabled={isSubmitting}
            onChange={(event) => {
              setSourceUrl(event.target.value);
              setErrors((current) => ({ ...current, sourceUrl: "" }));
            }}
          />
        </SubmissionField>

        <SubmissionField label="Completion date" required error={errors.completedOn}>
          <input
            id={`${id}-completed-on`}
            name="completedOn"
            required
            type="date"
            min={completedOnMinimum || undefined}
            max={localToday || undefined}
            aria-invalid={Boolean(errors.completedOn)}
            aria-describedby={errors.completedOn ? `${id}-completed-on-error` : undefined}
            value={completedOn}
            disabled={isSubmitting}
            onChange={(event) => {
              setCompletedOn(event.target.value);
              setErrors((current) => ({ ...current, completedOn: "" }));
            }}
          />
        </SubmissionField>

        <SubmissionField label="Description" required error={errors.description}>
          <textarea
            id={`${id}-description`}
            name="description"
            required
            value={description}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={errors.description ? `${id}-description-error` : undefined}
            maxLength={4000}
            rows={5}
            disabled={isSubmitting}
            onChange={(event) => {
              setDescription(event.target.value);
              setErrors((current) => ({ ...current, description: "" }));
            }}
          />
        </SubmissionField>

        {!participant ? <SubmissionField label="Thumbnail URL (optional)" error={errors.thumbnailUrl} hintId={`${id}-thumbnail-url-help`} hint="Uploads and automatic Itch.io artwork are coming later.">
          <input
            id={`${id}-thumbnail-url`}
            name="thumbnailUrl"
            type="url"
            aria-invalid={Boolean(errors.thumbnailUrl)}
            aria-describedby={`${id}-thumbnail-url-help${errors.thumbnailUrl ? ` ${id}-thumbnail-url-error` : ""}`}
            inputMode="url"
            value={thumbnailUrl}
            placeholder="https://"
            disabled={isSubmitting}
            onChange={(event) => {
              setThumbnailUrl(event.target.value);
              setErrors((current) => ({ ...current, thumbnailUrl: "" }));
            }}
          />
        </SubmissionField> : null}

        <div className="dialog-actions">
          <button className="text-action" type="button" disabled={isSubmitting} onClick={closeDialog}>
            Not now
          </button>
          <button className="primary-action" type="submit" disabled={isSubmitting || !submissionOpen}>
            {isSubmitting ? "Adding..." : "Add Game"}
          </button>
        </div>
      </form>
      {isSubmitting ? <LoadingOverlay label="Adding your game..." /> : null}
    </dialog>
  );
}

function SubmissionField({
  label,
  error,
  hint,
  hintId,
  required = false,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  hintId?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="submission-field">
      <span>{label} {required ? <RequiredMark /> : null}</span>
      {children}
      {hint ? <small id={hintId}>{hint}</small> : null}
      {error ? <strong className="field-error" id={getErrorId(children)}>{error}</strong> : null}
    </label>
  );
}

function getErrorId(children: React.ReactNode) {
  if (!children || typeof children !== "object" || !("props" in children)) {
    return undefined;
  }

  const describedBy = (children as React.ReactElement<{ "aria-describedby"?: string }>).props["aria-describedby"];
  return describedBy?.split(/\s+/).at(-1);
}
