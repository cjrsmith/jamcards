"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createAttemptGame } from "@/app/attempt-game-actions";

type AttemptGameField = "title" | "gameUrl" | "sourceUrl" | "completedOn" | "description";

export function AttemptGameForm({ jamSlug, jamTitle, minimumCompletedOn }: { jamSlug: string; jamTitle: string; minimumCompletedOn: string }) {
  const [values, setValues] = useState({ title: "", gameUrl: "", sourceUrl: "", completedOn: new Date().toISOString().slice(0, 10), description: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();
  const errorRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  function field(name: AttemptGameField, value: string) { setValues((current) => ({ ...current, [name]: value })); }
  function submit() {
    if (!window.confirm("Save this Game privately? Its details cannot be edited in this version.")) return;
    startTransition(async () => {
      try {
        const result = await createAttemptGame({ jamSlug, minimumCompletedOn, ...values });
        setErrors(result.errors);
        if (result.ok) router.push("/shelf#attempts");
        else window.requestAnimationFrame(() => errorRef.current?.focus());
      } catch {
        setErrors({ form: "The Game could not be saved. Please try again." });
        window.requestAnimationFrame(() => errorRef.current?.focus());
      }
    });
  }
  const hasErrors = Object.keys(errors).length > 0;
  return (
    <form className="game-submission-form attempt-game-form" action={submit} noValidate>
      <header><p className="stage-kicker">Your attempt</p><h1>Add the Game you made.</h1><p>From {jamTitle}. Review carefully: it is saved privately and cannot yet be edited. Publishing is a separate action.</p></header>
      {hasErrors ? <div ref={errorRef} className="form-error-summary" role="alert" tabIndex={-1}>{errors.form ?? "Check the highlighted fields."}</div> : null}
      <Field label="Game title" name="title" value={values.title} error={errors.title} onChange={field} />
      <Field label="Game URL" name="gameUrl" type="url" value={values.gameUrl} error={errors.gameUrl} onChange={field} />
      <Field label="Source URL (optional)" name="sourceUrl" type="url" value={values.sourceUrl} error={errors.sourceUrl} onChange={field} />
      <Field label="Completed on" name="completedOn" type="date" min={minimumCompletedOn} max={new Date().toISOString().slice(0, 10)} value={values.completedOn} error={errors.completedOn} onChange={field} />
      <label className="submission-field" htmlFor="attempt-description"><span>Description</span><textarea id="attempt-description" rows={6} maxLength={4000} value={values.description} aria-invalid={Boolean(errors.description)} aria-describedby={errors.description ? "attempt-description-error" : undefined} onChange={(event) => field("description", event.target.value)} />{errors.description ? <small id="attempt-description-error" className="field-error">{errors.description}</small> : null}</label>
      <div className="dialog-actions"><Link className="text-action" href="/shelf#attempts">Back to My Shelf</Link><button className="primary-action" type="submit" disabled={isPending}>{isPending ? "Saving..." : "Save privately"}</button></div>
    </form>
  );
}

function Field({ label, name, value, type = "text", min, max, error, onChange }: { label: string; name: AttemptGameField; value: string; type?: string; min?: string; max?: string; error?: string; onChange: (name: AttemptGameField, value: string) => void }) {
  const id = `attempt-${name}`;
  const errorId = `${id}-error`;
  return <label className="submission-field" htmlFor={id}><span>{label}</span><input id={id} type={type} min={min} max={max} value={value} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} onChange={(event) => onChange(name, event.target.value)} />{error ? <small id={errorId} className="field-error">{error}</small> : null}</label>;
}
