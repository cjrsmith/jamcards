"use client";

import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { LoadingOverlay } from "@/components/LoadingOverlay";
import { useDocumentScrollLock } from "@/hooks/useDocumentScrollLock";

interface NavigationLoadingContextValue {
  hideLoading: () => void;
  showLoading: (label?: string) => void;
}

const NavigationLoadingContext = createContext<NavigationLoadingContextValue | null>(null);

export function NavigationLoadingProvider({ children }: { children: ReactNode }) {
  const [label, setLabel] = useState<string | null>(null);
  const showLoading = useCallback((nextLabel = "Loading...") => setLabel(nextLabel), []);
  const hideLoading = useCallback(() => setLabel(null), []);
  useDocumentScrollLock(Boolean(label));

  useEffect(() => {
    const handlePopState = () => showLoading();
    window.addEventListener("popstate", handlePopState);
    window.addEventListener("pageshow", hideLoading);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("pageshow", hideLoading);
    };
  }, [hideLoading, showLoading]);

  return (
    <NavigationLoadingContext.Provider value={{ hideLoading, showLoading }}>
      <div className="app-shell" aria-busy={Boolean(label)} inert={Boolean(label)}>
        {children}
      </div>
      {label ? <LoadingOverlay label={label} /> : null}
      <Suspense fallback={null}>
        <NavigationLoadingReset />
      </Suspense>
    </NavigationLoadingContext.Provider>
  );
}

export function useNavigationLoading() {
  const context = useContext(NavigationLoadingContext);

  if (!context) {
    throw new Error("useNavigationLoading must be used within NavigationLoadingProvider");
  }

  return context;
}

function NavigationLoadingReset() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { hideLoading } = useNavigationLoading();

  useEffect(() => {
    hideLoading();
  }, [hideLoading, pathname, searchParams]);

  return null;
}
