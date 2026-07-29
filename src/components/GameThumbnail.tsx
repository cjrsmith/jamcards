"use client";

import { useEffect, useState } from "react";

export function GameThumbnail({
  src,
  title,
  decorative = false,
}: {
  src: string | null;
  title: string;
  decorative?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  if (!src || failed) {
    return <span>{src ? "Thumbnail unavailable" : "No thumbnail"}</span>;
  }

  return (
    <img
      src={src}
      alt={decorative ? "" : `Screenshot of ${title}`}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
