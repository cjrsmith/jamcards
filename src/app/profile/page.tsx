import { redirect } from "next/navigation";
import { AccountConnections } from "@/components/AccountConnections";
import { CreatorProfileManager } from "@/components/CreatorProfileManager";
import { parseOAuthProvider, profileAuthStatusMessage, type OAuthProvider } from "@/lib/auth";
import { parseCreatorProfile } from "@/lib/creatorProfile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ authStatus?: string | string[]; provider?: string | string[] }> }) {
  const query = await searchParams;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/sign-in?status=sign-in-required&next=%2Fprofile");
  }

  const { data, error } = await supabase.rpc("get_my_creator_profile");
  if (error) {
    throw new Error("Your creator profile could not be loaded.");
  }

  const profile = data === null ? null : parseCreatorProfile(data);
  if (data !== null && !profile) {
    throw new Error("Your creator profile state is invalid.");
  }

  const linkedProviders = (user.identities ?? []).flatMap((identity): OAuthProvider[] => {
    const provider = parseOAuthProvider(identity.provider);
    return provider ? [provider] : [];
  });
  const authMessage = profileAuthStatusMessage(query.authStatus, query.provider);

  return (
    <main id="main-content" className="owner-profile-page">
      <header className="owner-profile-header">
        <p className="stage-kicker">Creator profile</p>
        <h1>Put your name on your work.</h1>
        <p>Choose what people see on your creator page and beside your listed Jams.</p>
      </header>
      <CreatorProfileManager initialProfile={profile} />
      <AccountConnections email={user.email ?? null} linkedProviders={linkedProviders} message={authMessage} />
    </main>
  );
}
