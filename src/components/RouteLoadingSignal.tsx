"use client";

import { useLayoutEffect } from "react";
import { useNavigationLoading } from "@/components/NavigationLoadingProvider";

export function RouteLoadingSignal() {
  const { hideLoading, showLoading } = useNavigationLoading();

  useLayoutEffect(() => {
    showLoading();
    return hideLoading;
  }, [hideLoading, showLoading]);

  return null;
}
