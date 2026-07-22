import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signInOwner, signOutOwner } from "./actions";

interface OwnerPageProps {
  searchParams: Promise<{
    message?: string;
  }>;
}

export default async function OwnerPage({ searchParams }: OwnerPageProps) {
  const { message } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="owner-shell">
      <section className="owner-panel" aria-labelledby="owner-title">
        <p className="eyebrow">Owner Mode</p>
        <h1 id="owner-title">Control the current challenge.</h1>
        <p className="lede">
          Sign in to deal cards, lock constraints, re-deal cards, and publish the current JamCards challenge.
        </p>

        {message ? (
          <p className="status" role="status" aria-live="polite">
            {message}
          </p>
        ) : null}

        {user ? (
          <div className="owner-stack">
            <p className="owner-note">Signed in as {user.email}</p>
            <p>
              Owner controls will move here next. Public visitors will only see the read-only current challenge.
            </p>
            <form action={signOutOwner}>
              <button className="secondary-action" type="submit">
                Sign out
              </button>
            </form>
          </div>
        ) : (
          <form className="owner-form" action={signInOwner}>
            <label htmlFor="email">Email address</label>
            <input id="email" name="email" type="email" autoComplete="email" required />
            <button className="primary-action" type="submit">
              Send sign-in link
            </button>
          </form>
        )}

        <Link className="owner-link" href="/">
          Back to current challenge
        </Link>
      </section>
    </main>
  );
}

