import Link from "next/link";
import { signIn, signOut, startOAuthSignIn } from "@/app/auth-actions";
import { oauthProviders, signInStatusMessage } from "@/lib/auth";
import { safeReturnPath } from "@/lib/jamAttempts";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface SignInPageProps {
  searchParams: Promise<{
    status?: string | string[];
    next?: string | string[];
  }>;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const { status, next: requestedNext } = await searchParams;
  const next = safeReturnPath(requestedNext);
  const message = signInStatusMessage(status);
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main id="main-content" className="owner-shell">
      <section className="owner-panel" aria-labelledby="sign-in-title">
        <p className="eyebrow">Your JamCards account</p>
        <h1 id="sign-in-title">Sign in or sign up.</h1>
        <p className="lede">Sign in to Concoct Jams and build your Shelf.</p>

        {message ? (
          <p className="status" role="status" aria-live="polite">
            {message}
          </p>
        ) : null}

        {user ? (
          <div className="owner-stack">
            <p className="owner-note">Signed in as {user.email ?? "your JamCards account"}</p>
            <Link className="primary-action" href={next === "/" ? "/concoct" : next}>
              {next === "/" ? "Go to Concoct" : "Continue"}
            </Link>
            <form action={signOut}>
              <button className="secondary-action" type="submit">
                Sign out
              </button>
            </form>
          </div>
        ) : (
          <div className="auth-choice">
            <div className="provider-sign-in-group" role="group" aria-labelledby="provider-sign-in-title">
              <h2 className="sr-only" id="provider-sign-in-title">Continue with a provider</h2>
              {oauthProviders.map((provider) => (
                <form action={startOAuthSignIn} key={provider.id}>
                  <input type="hidden" name="provider" value={provider.id} />
                  <input type="hidden" name="next" value={next} />
                  <button className="provider-action" type="submit"><span className="provider-mark" aria-hidden="true">{provider.id === "google" ? "G" : "GH"}</span>Continue with {provider.label}</button>
                </form>
              ))}
            </div>
            <div className="auth-divider"><span>or use a magic link</span></div>
            <form className="owner-form" action={signIn}>
              <input type="hidden" name="next" value={next} />
              <label htmlFor="email">Email address</label>
              <input id="email" name="email" type="email" autoComplete="email" required />
              <button className="primary-action" type="submit">
                Send sign-in link
              </button>
            </form>
            <p className="owner-note auth-linking-note">Already have a JamCards account? Use its magic-link email first, then connect Google or GitHub from your Profile.</p>
          </div>
        )}
      </section>
    </main>
  );
}
