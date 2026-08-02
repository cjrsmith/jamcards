export function RequiredMark() {
  return <span className="required-mark" aria-hidden="true">*</span>;
}

export function RequiredFieldNote({ className = "required-field-note" }: { className?: string }) {
  return <p className={className}><span className="required-mark" aria-hidden="true">*</span> Required fields</p>;
}
