interface LoadingOverlayProps {
  label?: string;
}

export function LoadingOverlay({ label = "Loading..." }: LoadingOverlayProps) {
  return (
    <div className="loading-overlay" role="status" aria-live="polite" aria-atomic="true">
      <div className="loading-card-stage" aria-hidden="true">
        <span className="physical-card loading-card">
          <span className="card-face card-front loading-card-front">
            <span className="card-title-panel">
              <strong>{label}</strong>
            </span>
          </span>
        </span>
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}
