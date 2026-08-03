"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useDocumentScrollLock } from "@/hooks/useDocumentScrollLock";

interface ConfirmationOptions {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: "default" | "destructive";
}

interface ConfirmationRequest extends ConfirmationOptions {
  owner: symbol;
  resolve: (confirmed: boolean) => void;
  trigger: HTMLElement | null;
}

interface ConfirmationDialogContextValue {
  cancel: (owner: symbol) => void;
  request: (options: ConfirmationOptions, owner: symbol) => Promise<boolean>;
}

const ConfirmationDialogContext = createContext<ConfirmationDialogContextValue | null>(null);

export function ConfirmationDialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmationRequest | null>(null);
  const requestRef = useRef<ConfirmationRequest | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const messageId = useId();
  useDocumentScrollLock(Boolean(request));

  const finish = useCallback((confirmed: boolean) => {
    const current = requestRef.current;
    if (!current) {
      return;
    }

    requestRef.current = null;
    dialogRef.current?.close();
    setRequest(null);
    current.resolve(confirmed);
    window.requestAnimationFrame(() => {
      if (current.trigger?.isConnected) {
        current.trigger.focus();
      }
    });
  }, []);

  const confirmAction = useCallback((options: ConfirmationOptions, owner: symbol) => {
    if (requestRef.current) {
      return Promise.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
      const nextRequest = {
        ...options,
        owner,
        resolve,
        trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null,
      };
      requestRef.current = nextRequest;
      setRequest(nextRequest);
    });
  }, []);

  const cancel = useCallback((owner: symbol) => {
    if (requestRef.current?.owner === owner) {
      finish(false);
    }
  }, [finish]);

  const contextValue = useMemo(() => ({ cancel, request: confirmAction }), [cancel, confirmAction]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!request || !dialog || dialog.open) {
      return;
    }

    dialog.showModal();
    window.requestAnimationFrame(() => cancelRef.current?.focus());
  }, [request]);

  useEffect(() => () => requestRef.current?.resolve(false), []);

  useEffect(() => {
    const cancelForNavigation = () => finish(false);
    window.addEventListener("popstate", cancelForNavigation);
    return () => window.removeEventListener("popstate", cancelForNavigation);
  }, [finish]);

  return (
    <ConfirmationDialogContext.Provider value={contextValue}>
      {children}
      <dialog
        className="confirmation-dialog"
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        onCancel={(event) => {
          event.preventDefault();
          finish(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            finish(false);
          }
        }}
      >
        {request ? (
          <div className="confirmation-dialog-content">
            <p className="stage-kicker">Please confirm</p>
            <h2 id={titleId}>{request.title}</h2>
            <p id={messageId}>{request.message}</p>
            <div className="dialog-actions">
              <button ref={cancelRef} className="secondary-action" type="button" onClick={() => finish(false)}>
                {request.cancelLabel ?? "Cancel"}
              </button>
              <button
                className={request.variant === "destructive" ? "confirmation-danger-action" : "primary-action"}
                type="button"
                onClick={() => finish(true)}
              >
                {request.confirmLabel}
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </ConfirmationDialogContext.Provider>
  );
}

export function useConfirmationDialog() {
  const context = useContext(ConfirmationDialogContext);
  const ownerRef = useRef(Symbol("confirmation-owner"));

  useEffect(() => {
    if (!context) {
      return;
    }

    return () => context.cancel(ownerRef.current);
  }, [context]);

  const confirmAction = useCallback((options: ConfirmationOptions) => {
    if (!context) {
      return Promise.resolve(false);
    }

    return context.request(options, ownerRef.current);
  }, [context]);

  if (!context) {
    throw new Error("useConfirmationDialog must be used within ConfirmationDialogProvider");
  }

  return confirmAction;
}
