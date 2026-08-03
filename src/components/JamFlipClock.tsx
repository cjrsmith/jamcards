"use client";

import React, { useEffect, useState } from "react";
import type { ChallengeTimer } from "@/lib/challengeTimer";

interface JamFlipClockProps {
  timer: ChallengeTimer;
  now: Date;
}

export function JamFlipClock({ timer, now }: JamFlipClockProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const startsAt = new Date(timer.startsAt);
  const endsAt = new Date(timer.endsAt);
  const pending = now < startsAt;
  const expired = now >= endsAt;
  const target = pending ? startsAt : endsAt;
  const milliseconds = Math.max(0, target.getTime() - now.getTime());
  const totalSeconds = Math.ceil(milliseconds / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const label = expired ? "Time expired" : pending ? "Starts in" : "Time left";
  const absoluteLabel = pending ? "Starts" : "Ends";
  const absoluteDate = pending ? startsAt : endsAt;
  const absoluteTime = formatAbsoluteTime(absoluteDate, mounted);
  const remainingLabel = expired
    ? "No time remaining"
    : `${days} days, ${hours} hours, ${minutes} minutes, and ${seconds} seconds`;

  return (
    <div className="jam-clock">
      <p className="clock-state">{label}</p>
      <div className="flip-clock" aria-hidden="true">
        <ClockUnit label="Days" value={days} />
        <span className="clock-separator">:</span>
        <ClockUnit label="Hours" value={hours} />
        <span className="clock-separator">:</span>
        <ClockUnit label="Minutes" value={minutes} />
        <span className="clock-separator">:</span>
        <ClockUnit label="Seconds" value={seconds} />
      </div>
      <p className="sr-only" role="timer">{label}: {remainingLabel}.</p>
      <time dateTime={absoluteDate.toISOString()}>
        {absoluteLabel} {absoluteTime}
      </time>
    </div>
  );
}

function ClockUnit({ label, value }: { label: string; value: number }) {
  return (
    <span className="clock-unit">
      <span className="clock-unit-label">{label}</span>
      <span className="clock-digits">{value.toString().padStart(2, "0")}</span>
    </span>
  );
}

function formatAbsoluteTime(value: Date, local: boolean) {
  return value.toLocaleString(local ? undefined : "en-GB", {
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    timeZone: local ? undefined : "UTC",
    timeZoneName: "short",
    year: "numeric",
  });
}
