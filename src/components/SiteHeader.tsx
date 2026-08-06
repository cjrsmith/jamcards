import { LoadingLink as Link } from "@/components/LoadingLink";
import { AccountMenu } from "@/components/AccountMenu";
import { ACCOUNT_AVATAR_BUCKET, accountInitials, getProviderAvatarCandidates, parseAccountAvatarProfile, resolveAccountDisplayName, versionAccountAvatarUrl } from "@/lib/accountIdentity";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function SiteHeader() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  let accountMenu: React.ReactNode = null;
  if (user) {
    const [{ data: creatorData }, { data: accountData }] = await Promise.all([
      supabase.rpc("get_my_creator_profile"),
      supabase.rpc("get_my_account_profile"),
    ]);
    const savedName = creatorData && typeof creatorData === "object" && !Array.isArray(creatorData) ? creatorData.display_name : null;
    const displayName = resolveAccountDisplayName(savedName, user.identities, user.email);
    const providerAvatars = getProviderAvatarCandidates(user.identities);
    const accountProfile = parseAccountAvatarProfile(accountData);
    let customAvatarUrl: string | null = null;
    if (accountProfile?.avatarPath) {
      const { data } = await supabase.storage.from(ACCOUNT_AVATAR_BUCKET).createSignedUrl(accountProfile.avatarPath, 3600);
      customAvatarUrl = data?.signedUrl && accountProfile.avatarUpdatedAt
        ? versionAccountAvatarUrl(data.signedUrl, accountProfile.avatarUpdatedAt)
        : null;
    }
    accountMenu = <AccountMenu displayName={displayName} initials={accountInitials(displayName)} avatarCandidates={customAvatarUrl ? [customAvatarUrl, ...providerAvatars] : providerAvatars} />;
  }

  return (
    <header className="site-header">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <div className="site-header-inner">
        <Link className="site-brand" href="/" aria-label="JamCards home">JamCards</Link>
        <nav className="site-nav" aria-label="Primary navigation">
          <Link href="/concoct">Concoct</Link>
          <Link href="/jamverse">Jamverse</Link>
          <Link href="/creator/jesse#shelf">Jesse&apos;s Shelf</Link>
          {user ? <Link href="/shelf">My Games</Link> : null}
        </nav>
        {user ? accountMenu : <Link className="header-sign-in" href="/sign-in">Sign in</Link>}
      </div>
    </header>
  );
}
