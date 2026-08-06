"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateGame } from "@/app/game-actions";
import { LoadingLink as Link } from "@/components/LoadingLink";
import { RequiredFieldNote, RequiredMark } from "@/components/RequiredField";
import { useNavigationLoading } from "@/components/NavigationLoadingProvider";
import { completionDateInputMinimum, localCalendarDate } from "@/lib/calendarDate";
import type { GameEditContext } from "@/lib/gamePage";

type EditableField = "title" | "gameUrl" | "sourceUrl" | "completedOn" | "description" | "thumbnailUrl";

export function GameEditForm({ context, returnTo }: { context: GameEditContext; returnTo: string }) {
  const [values, setValues] = useState({
    title: context.gameTitle,
    gameUrl: context.gameUrl,
    sourceUrl: context.sourceUrl,
    completedOn: context.completedOn,
    description: context.description,
    thumbnailUrl: context.thumbnailUrl,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();
  const errorRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { hideLoading, showLoading } = useNavigationLoading();

  function setField(name: EditableField, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "" }));
  }

  function submit() {
    showLoading("Saving your game...");
    startTransition(async () => {
      let navigating = false;
      try {
        const result = await updateGame({
          gameSlug: context.gameSlug,
          contentVersion: context.contentVersion,
          ...values,
          thumbnailUrl: context.allowsThumbnail ? values.thumbnailUrl : "",
          localToday: localCalendarDate(),
        });
        setErrors(result.errors);
        if (result.ok && result.gameSlug) {
          navigating = true;
          router.push(result.published ? `/game/${result.gameSlug}` : returnTo);
        } else {
          window.requestAnimationFrame(() => errorRef.current?.focus());
        }
      } catch {
        setErrors({ form: "The Game could not be saved. Please try again." });
        window.requestAnimationFrame(() => errorRef.current?.focus());
      } finally {
        if (!navigating) hideLoading();
      }
    });
  }

  return (
    <form className="game-submission-form attempt-game-form game-edit-form" action={submit} noValidate aria-busy={isPending} inert={isPending}>
      <header>
        <p className="stage-kicker">Edit Game</p>
        <h1>Update your Game.</h1>
        <p>From {context.jamTitle}. {context.published ? "Saved changes appear on its public Game page." : "Saving changes will not publish this Game."}</p>
      </header>
      {Object.values(errors).some(Boolean) ? <div ref={errorRef} className="form-error-summary" role="alert" tabIndex={-1}>{errors.form ?? "Check the highlighted fields."}</div> : null}
      <RequiredFieldNote />
      <Field label="Game title" name="title" value={values.title} error={errors.title} required onChange={setField} />
      <Field label="Game or project URL" name="gameUrl" type="url" value={values.gameUrl} error={errors.gameUrl} required onChange={setField} />
      <Field label="Source URL (optional)" name="sourceUrl" type="url" value={values.sourceUrl} error={errors.sourceUrl} onChange={setField} />
      <Field label="Completion date" name="completedOn" type="date" min={completionDateInputMinimum(context.minimumCompletedOn)} max={localCalendarDate()} value={values.completedOn} error={errors.completedOn} required onChange={setField} />
      <label className="submission-field" htmlFor="edit-description">
        <span>Description <RequiredMark /></span>
        <textarea id="edit-description" rows={6} maxLength={4000} value={values.description} required aria-invalid={Boolean(errors.description)} aria-describedby={errors.description ? "edit-description-error" : undefined} onChange={(event) => setField("description", event.target.value)} />
        {errors.description ? <small id="edit-description-error" className="field-error">{errors.description}</small> : null}
      </label>
      {context.allowsThumbnail ? <Field label="Thumbnail URL (optional)" name="thumbnailUrl" type="url" value={values.thumbnailUrl} error={errors.thumbnailUrl} onChange={setField} /> : null}
      <div className="dialog-actions">
        <Link className="text-action" href={context.published ? `/game/${context.gameSlug}` : returnTo}>Cancel</Link>
        <button className="primary-action" type="submit" disabled={isPending}>{isPending ? "Saving..." : "Save changes"}</button>
      </div>
    </form>
  );
}

function Field({ label, name, value, type = "text", min, max, error, required = false, onChange }: { label: string; name: EditableField; value: string; type?: string; min?: string; max?: string; error?: string; required?: boolean; onChange: (name: EditableField, value: string) => void }) {
  const id = `edit-${name}`;
  const errorId = `${id}-error`;
  return (
    <label className="submission-field" htmlFor={id}>
      <span>{label} {required ? <RequiredMark /> : null}</span>
      <input id={id} type={type} min={min} max={max} value={value} required={required} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} onChange={(event) => onChange(name, event.target.value)} />
      {error ? <small id={errorId} className="field-error">{error}</small> : null}
    </label>
  );
}
