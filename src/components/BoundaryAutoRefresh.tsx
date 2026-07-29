"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function BoundaryAutoRefresh({
  refreshAt,
  initialNow,
}: {
  refreshAt: string | null;
  initialNow: string;
}) {
  const router = useRouter();

  useEffect(() => {
    function refreshAfterResume() {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }

    document.addEventListener("visibilitychange", refreshAfterResume);
    window.addEventListener("pageshow", refreshAfterResume);

    if (!refreshAt) {
      return () => {
        document.removeEventListener("visibilitychange", refreshAfterResume);
        window.removeEventListener("pageshow", refreshAfterResume);
      };
    }

    const serverStart = new Date(initialNow).getTime();
    const clientStart = window.performance.now();
    let timeoutId: number | undefined;
    let cancelled = false;

    function schedule() {
      if (cancelled) {
        return;
      }

      const authoritativeNow = serverStart + window.performance.now() - clientStart;
      const remaining = new Date(refreshAt!).getTime() - authoritativeNow;

      if (remaining <= 0) {
        router.refresh();
        return;
      }

      timeoutId = window.setTimeout(schedule, Math.min(remaining + 250, 2_147_000_000));
    }

    schedule();
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", refreshAfterResume);
      window.removeEventListener("pageshow", refreshAfterResume);
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [initialNow, refreshAt, router]);

  return null;
}
