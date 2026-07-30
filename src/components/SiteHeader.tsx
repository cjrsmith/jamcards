import Link from "next/link";
import { signOut } from "@/app/auth-actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function SiteHeader() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <header className="site-header">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <div className="site-header-inner">
        <Link className="site-brand" href="/" aria-label="JamCards home">
          JamCards
        </Link>
        <nav className="site-nav" aria-label="Primary navigation">
          <Link href="/concoct">Concoct</Link>
          <Link href="/jamverse">Jamverse</Link>
          <Link href="/creator/jesse#shelf">Jesse&apos;s Shelf</Link>
          {user ? <Link href="/shelf">My Shelf</Link> : null}
          {user ? <Link href="/profile">Profile</Link> : null}
          {user ? (
            <form action={signOut}>
              <button className="nav-action" type="submit">
                Sign out
              </button>
            </form>
          ) : (
            <Link href="/sign-in">Sign in / Sign up</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
