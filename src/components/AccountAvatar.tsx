"use client";

import { useEffect, useState } from "react";

export function AccountAvatar({ candidates, initials, className = "account-avatar" }: { candidates: string[]; initials: string; className?: string }) {
  const [index, setIndex] = useState(0);
  const candidateKey = candidates.join("\u0000");
  useEffect(() => setIndex(0), [candidateKey]);
  const source = candidates[index];
  return (
    <span className={className} aria-hidden="true">
      {source ? <img src={source} alt="" width={44} height={44} referrerPolicy="no-referrer" onError={() => setIndex((current) => current + 1)} /> : <span>{initials}</span>}
    </span>
  );
}
