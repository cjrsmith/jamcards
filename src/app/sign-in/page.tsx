import { LoadingLink as Link } from "@/components/LoadingLink";
import { signIn, signOut, startOAuthSignIn } from "@/app/auth-actions";
import { oauthProviders, signInStatusMessage } from "@/lib/auth";
import { PendingFormOverlay } from "@/components/PendingFormOverlay";
import { RequiredFieldNote, RequiredMark } from "@/components/RequiredField";
import { safeReturnPath } from "@/lib/jamAttempts";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface SignInPageProps {
  searchParams: Promise<{
    status?: string | string[];
    next?: string | string[];
  }>;
}

function errorCode(value: unknown) {
  const code = value && typeof value === "object" && "code" in value ? value.code : value;
  return typeof code === "string" && /^[a-z0-9_.:-]{1,100}$/i.test(code) ? code : undefined;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const { status, next: requestedNext } = await searchParams;
  const next = safeReturnPath(requestedNext);
  const message = signInStatusMessage(status);
  let user: { email?: string | null } | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const result = await supabase.auth.getUser();
    if (result.error) console.error("Sign-in session check failed", { operation: "get_user", code: errorCode(result.error) });
    else user = result.data.user;
  } catch (error) {
    console.error("Sign-in session check failed", { operation: "get_user", code: errorCode(error) });
  }

  return (
    <main id="main-content" className="owner-shell">
      <section className="owner-panel" aria-labelledby="sign-in-title">
        <p className="eyebrow">Your JamCards account</p>
        <h1 id="sign-in-title">Sign in.</h1>
        <p className="lede">Sign in to Concoct Jams and collect your Games.</p>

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
              <PendingFormOverlay label="Signing out..." />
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
                  <button className="provider-action" type="submit"><span className="provider-mark" aria-hidden="true">{provider.mark}</span>Continue with {provider.label}</button>
                  <PendingFormOverlay label={`Connecting to ${provider.label}...`} />
                </form>
              ))}
            </div>
            <div className="auth-divider"><span>or use a magic link</span></div>
            <form className="owner-form" action={signIn}>
              <input type="hidden" name="next" value={next} />
              <RequiredFieldNote />
              <label htmlFor="email">Email address <RequiredMark /></label>
              <input id="email" name="email" type="email" autoComplete="email" required />
              <button className="primary-action" type="submit">
                Send sign-in link
              </button>
              <PendingFormOverlay label="Sending your link..." />
            </form>
            <p className="owner-note auth-linking-note">Already have a JamCards account? Use its magic-link email first, then connect another provider from Account.</p>
          </div>
        )}
      </section>
    </main>
  );
}
