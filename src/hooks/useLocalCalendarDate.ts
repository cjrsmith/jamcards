"use client";

import { useEffect, useState } from "react";
import { localCalendarDate } from "@/lib/calendarDate";

const refreshIntervalMs = 60_000;

export function useLocalCalendarDate() {
  const [today, setToday] = useState("");
  useEffect(() => {
    const refresh = () => setToday(localCalendarDate());
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") refresh(); };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    const interval = window.setInterval(refresh, refreshIntervalMs);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.clearInterval(interval);
    };
  }, []);
  return today;
}
