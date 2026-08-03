"use client";

import { LoadingLink as Link } from "@/components/LoadingLink";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { signOut } from "@/app/auth-actions";
import { AccountAvatar } from "@/components/AccountAvatar";
import { PendingFormOverlay } from "@/components/PendingFormOverlay";

export function AccountMenu({ displayName, initials, avatarCandidates }: { displayName: string; initials: string; avatarCandidates: string[] }) {
  const [open, setOpen] = useState(false);
  const disclosureRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const panelId = `account-menu-${useId().replace(/:/g, "")}`;

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!disclosureRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="account-menu" ref={disclosureRef}>
      <button ref={buttonRef} className="account-menu-trigger" type="button" aria-expanded={open} aria-controls={panelId} aria-label={`${displayName}, account menu`} onClick={() => setOpen((value) => !value)}>
        <AccountAvatar candidates={avatarCandidates} initials={initials} />
        <span className="account-menu-name">{displayName}</span>
      </button>
      <nav className="account-menu-panel" id={panelId} aria-label="Account navigation" hidden={!open}>
        <Link href="/profile" onClick={() => setOpen(false)}>Profile</Link>
        <Link href="/account" onClick={() => setOpen(false)}>Account</Link>
        <form action={signOut}><button type="submit">Sign out</button><PendingFormOverlay label="Signing out..." /></form>
      </nav>
    </div>
  );
}
