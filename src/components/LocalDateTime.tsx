"use client";

import React, { useEffect, useState } from "react";

interface LocalDateTimeProps {
  prefix?: string;
  value: string;
}

export function LocalDateTime({ prefix = "", value }: LocalDateTimeProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  return (
    <time dateTime={value}>
      {prefix}{formatDateTime(value, mounted)}
    </time>
  );
}

export function formatDateTime(value: string, local: boolean) {
  const options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    timeZoneName: "short",
  };

  if (!local) {
    options.timeZone = "UTC";
  }

  return new Date(value).toLocaleString(local ? undefined : "en-GB", options);
}
