import { redirect } from "next/navigation";
import { AccountAvatarEditor } from "@/components/AccountAvatarEditor";
import { AccountConnections } from "@/components/AccountConnections";
import { ACCOUNT_AVATAR_BUCKET, accountInitials, getProviderAvatarCandidates, parseAccountAvatarProfile, resolveAccountDisplayName, versionAccountAvatarUrl } from "@/lib/accountIdentity";
import { accountAuthStatusMessage, parseOAuthProvider, type OAuthProvider } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ authStatus?: string | string[]; provider?: string | string[] }> }) {
  const query = await searchParams;
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/sign-in?status=sign-in-required&next=%2Faccount");

  const [{ data: creatorData, error: creatorError }, { data: accountData, error: accountError }] = await Promise.all([
    supabase.rpc("get_my_creator_profile"),
    supabase.rpc("get_my_account_profile"),
  ]);
  if (creatorError || accountError) throw new Error("Your account details could not be loaded.");
  const creatorDisplayName = creatorData && typeof creatorData === "object" && !Array.isArray(creatorData) ? creatorData.display_name : null;
  const accountProfile = accountData === null ? null : parseAccountAvatarProfile(accountData);
  if (accountData !== null && !accountProfile) throw new Error("Your account avatar state is invalid.");

  const displayName = resolveAccountDisplayName(creatorDisplayName, user.identities, user.email);
  const providerAvatars = getProviderAvatarCandidates(user.identities);
  let customAvatarUrl: string | null = null;
  if (accountProfile?.avatarPath && accountProfile.avatarUpdatedAt) {
    const { data, error } = await supabase.storage.from(ACCOUNT_AVATAR_BUCKET).createSignedUrl(accountProfile.avatarPath, 3600);
    if (error) console.error("Account avatar URL creation failed", { message: error.message, userId: user.id });
    else customAvatarUrl = versionAccountAvatarUrl(data.signedUrl, accountProfile.avatarUpdatedAt);
  }
  const avatarCandidates = customAvatarUrl ? [customAvatarUrl, ...providerAvatars] : providerAvatars;
  const linkedProviders = (user.identities ?? []).flatMap((identity): OAuthProvider[] => {
    const provider = parseOAuthProvider(identity.provider);
    return provider ? [provider] : [];
  });

  return (
    <main id="main-content" className="account-page">
      <header className="account-page-header">
        <p className="stage-kicker">Account</p>
        <h1>Your seat at the table.</h1>
        <p>Manage the private identity and sign-in methods attached to your JamCards account.</p>
      </header>
      <AccountAvatarEditor ownerId={user.id} displayName={displayName} initialCandidates={avatarCandidates} initialHasCustomAvatar={Boolean(accountProfile?.avatarPath)} initialCustomAvatarAvailable={Boolean(customAvatarUrl)} providerAvatarAvailable={providerAvatars.length > 0} currentAvatarPath={accountProfile?.avatarPath ?? null} />
      <AccountConnections email={user.email ?? null} linkedProviders={linkedProviders} message={accountAuthStatusMessage(query.authStatus, query.provider)} />
    </main>
  );
}
