"use client";

import NextLink from "next/link";
import type { ComponentProps } from "react";
import { useNavigationLoading } from "@/components/NavigationLoadingProvider";

export function LoadingLink({ onNavigate, ...props }: ComponentProps<typeof NextLink>) {
  const { showLoading } = useNavigationLoading();

  return (
    <NextLink
      {...props}
      onNavigate={(event) => {
        let prevented = false;
        onNavigate?.({
          preventDefault: () => {
            prevented = true;
            event.preventDefault();
          },
        });
        if (!prevented && isNewRoute(props.href)) {
          showLoading();
        }
      }}
    />
  );
}

function isNewRoute(href: ComponentProps<typeof NextLink>["href"]) {
  if (typeof href !== "string") {
    return true;
  }

  const destination = new URL(href, window.location.href);
  return destination.pathname !== window.location.pathname || destination.search !== window.location.search;
}
