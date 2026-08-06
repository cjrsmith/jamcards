"use client";

import { LoadingLink as Link } from "@/components/LoadingLink";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createAttemptGame } from "@/app/attempt-game-actions";
import { useConfirmationDialog } from "@/components/ConfirmationDialogProvider";
import { useNavigationLoading } from "@/components/NavigationLoadingProvider";
import { RequiredFieldNote, RequiredMark } from "@/components/RequiredField";
import { advanceCompletionDateDefault, completionDateInputMinimum, localCalendarDate } from "@/lib/calendarDate";
import { useLocalCalendarDate } from "@/hooks/useLocalCalendarDate";

type AttemptGameField = "title" | "gameUrl" | "sourceUrl" | "completedOn" | "description";

export function AttemptGameForm({ jamSlug, jamTitle, minimumCompletedOn }: { jamSlug: string; jamTitle: string; minimumCompletedOn: string }) {
  const [values, setValues] = useState({ title: "", gameUrl: "", sourceUrl: "", completedOn: "", description: "" });
  const localToday = useLocalCalendarDate();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();
  const errorRef = useRef<HTMLDivElement>(null);
  const previousLocalToday = useRef("");
  const router = useRouter();
  const confirmAction = useConfirmationDialog();
  const { hideLoading, showLoading } = useNavigationLoading();
  useEffect(() => {
    if (!localToday) return;
    setValues((current) => ({ ...current, completedOn: advanceCompletionDateDefault(current.completedOn, previousLocalToday.current, localToday) }));
    previousLocalToday.current = localToday;
  }, [localToday]);
  function field(name: AttemptGameField, value: string) { setValues((current) => ({ ...current, [name]: value })); }
  async function submit() {
    const confirmed = await confirmAction({
      title: "Save this Game privately?",
      message: "You can edit it while this Jam's submission window remains open. Publishing is a separate action.",
      confirmLabel: "Save privately",
    });
    if (!confirmed) return;

    showLoading("Saving your game...");
    startTransition(async () => {
      let navigating = false;

      try {
        const result = await createAttemptGame({ jamSlug, minimumCompletedOn, ...values, localToday: localCalendarDate() });
        setErrors(result.errors);
        if (result.ok) {
          navigating = true;
          router.push("/shelf#attempts");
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
  const completedOnMinimum = completionDateInputMinimum(minimumCompletedOn);
  return (
    <form className="game-submission-form attempt-game-form" action={submit} noValidate>
      <header><p className="stage-kicker">Your attempt</p><h1>Add the Game you made.</h1><p>From {jamTitle}. It is saved privately and can be edited while submissions remain open. Publishing is a separate action.</p></header>
      {Object.keys(errors).length ? <div ref={errorRef} className="form-error-summary" role="alert" tabIndex={-1}>{errors.form ?? "Check the highlighted fields."}</div> : null}
      <RequiredFieldNote />
      <Field label="Game title" name="title" value={values.title} error={errors.title} required onChange={field} />
      <Field label="Game URL" name="gameUrl" type="url" value={values.gameUrl} error={errors.gameUrl} required onChange={field} />
      <Field label="Source URL (optional)" name="sourceUrl" type="url" value={values.sourceUrl} error={errors.sourceUrl} onChange={field} />
      <Field label="Completed on" name="completedOn" type="date" min={completedOnMinimum} max={localToday || undefined} value={values.completedOn} error={errors.completedOn} required onChange={field} />
      <label className="submission-field" htmlFor="attempt-description"><span>Description <RequiredMark /></span><textarea id="attempt-description" rows={6} maxLength={4000} value={values.description} required aria-invalid={Boolean(errors.description)} aria-describedby={errors.description ? "attempt-description-error" : undefined} onChange={(event) => field("description", event.target.value)} />{errors.description ? <small id="attempt-description-error" className="field-error">{errors.description}</small> : null}</label>
      <div className="dialog-actions"><Link className="text-action" href="/shelf#attempts">Back to My Shelf</Link><button className="primary-action" type="submit" disabled={isPending}>{isPending ? "Saving..." : "Save privately"}</button></div>
    </form>
  );
}

function Field({ label, name, value, type = "text", min, max, error, required = false, onChange }: { label: string; name: AttemptGameField; value: string; type?: string; min?: string; max?: string; error?: string; required?: boolean; onChange: (name: AttemptGameField, value: string) => void }) {
  const id = `attempt-${name}`; const errorId = `${id}-error`;
  return <label className="submission-field" htmlFor={id}><span>{label} {required ? <RequiredMark /> : null}</span><input id={id} type={type} min={min} max={max} value={value} required={required} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} onChange={(event) => onChange(name, event.target.value)} />{error ? <small id={errorId} className="field-error">{error}</small> : null}</label>;
}
