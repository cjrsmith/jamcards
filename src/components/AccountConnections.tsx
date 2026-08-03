"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { startIdentityLink } from "@/app/auth-actions";
import { PendingFormOverlay } from "@/components/PendingFormOverlay";
import { oauthProviders, type OAuthProvider } from "@/lib/auth";

export function AccountConnections({ email, linkedProviders, message }: { email: string | null; linkedProviders: OAuthProvider[]; message: string | null }) {
  const connected = new Set(linkedProviders);
  const sectionRef = useRef<HTMLElement>(null);
  useEffect(() => { if (message) sectionRef.current?.focus(); }, [message]);
  return (
    <section ref={sectionRef} className="account-connections" id="sign-in-methods" aria-labelledby="sign-in-methods-title" tabIndex={message ? -1 : undefined}>
      <header>
        <p className="stage-kicker">Account access</p>
        <h2 id="sign-in-methods-title" tabIndex={-1}>Ways you can sign in.</h2>
        <p>Connect another account for a quicker way back. Your creator profile, UUID, Jams, and Shelf stay the same.</p>
      </header>
      {message ? <p className="owner-profile-message account-auth-message" role="status" aria-live="polite">{message}</p> : null}
      <div className="account-method-list">
        <div className="account-method-row">
          <span className="provider-mark" aria-hidden="true">@</span>
          <div><strong>Magic link</strong><span>{email ? "Available at " + email : "Available when your provider supplies an email address."}</span></div>
          <span className="connection-status">{email ? "Available" : "Unavailable"}</span>
        </div>
        {oauthProviders.map((provider) => {
          const isConnected = connected.has(provider.id);
          return (
            <div className="account-method-row" key={provider.id}>
              <span className="provider-mark" aria-hidden="true">{provider.mark}</span>
              <div><strong>{provider.label}</strong><span>{isConnected ? "Connected to this JamCards account." : "Not connected."}</span></div>
              {isConnected ? <span className="connection-status">Connected</span> : (
                <form action={startIdentityLink}>
                  <input type="hidden" name="provider" value={provider.id} />
                  <ConnectButton label={provider.label} />
                  <PendingFormOverlay label={`Connecting ${provider.label}...`} />
                </form>
              )}
            </div>
          );
        })}
      </div>
      <p className="account-security-note">For safety, connecting a provider requires a recent sign-in. Disconnecting methods is not available yet.</p>
    </section>
  );
}

function ConnectButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button className="secondary-action" type="submit" disabled={pending}>{pending ? "Connecting..." : "Connect " + label}</button>;
}
