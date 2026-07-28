import Link from "next/link";
import { signIn, signOut } from "@/app/auth-actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface SignInPageProps {
  searchParams: Promise<{
    message?: string;
  }>;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const { message } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main id="main-content" className="owner-shell">
      <section className="owner-panel" aria-labelledby="sign-in-title">
        <p className="eyebrow">Your JamCards account</p>
        <h1 id="sign-in-title">Sign in or sign up.</h1>
        <p className="lede">Use a magic link to Concoct Jams and build your Shelf.</p>

        {message ? (
          <p className="status" role="status" aria-live="polite">
            {message}
          </p>
        ) : null}

        {user ? (
          <div className="owner-stack">
            <p className="owner-note">Signed in as {user.email}</p>
            <Link className="primary-action" href="/concoct">
              Go to Concoct
            </Link>
            <form action={signOut}>
              <button className="secondary-action" type="submit">
                Sign out
              </button>
            </form>
          </div>
        ) : (
          <form className="owner-form" action={signIn}>
            <label htmlFor="email">Email address</label>
            <input id="email" name="email" type="email" autoComplete="email" required />
            <button className="primary-action" type="submit">
              Send sign-in link
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
