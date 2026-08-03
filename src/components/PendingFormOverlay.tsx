"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { useNavigationLoading } from "@/components/NavigationLoadingProvider";

export function PendingFormOverlay({ label }: { label: string }) {
  const { pending } = useFormStatus();
  const markerRef = useRef<HTMLSpanElement>(null);
  const sawPending = useRef(false);
  const { hideLoading, showLoading } = useNavigationLoading();

  useEffect(() => {
    const form = markerRef.current?.closest("form");
    if (!form) {
      return;
    }

    const handleSubmit = () => showLoading(label);
    form.addEventListener("submit", handleSubmit);
    return () => form.removeEventListener("submit", handleSubmit);
  }, [label, showLoading]);

  useEffect(() => {
    if (pending) {
      sawPending.current = true;
    } else if (sawPending.current) {
      sawPending.current = false;
      hideLoading();
    }
  }, [hideLoading, pending]);

  useEffect(() => () => hideLoading(), [hideLoading]);

  return <span ref={markerRef} hidden />;
}
