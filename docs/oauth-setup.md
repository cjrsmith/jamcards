# Google And GitHub OAuth Setup

JamCards supports Google and GitHub sign-in through Supabase Auth. Magic links remain enabled as the fallback and recovery method. Provider client secrets belong in the provider console and Supabase Dashboard only; never add them to this repository or a `NEXT_PUBLIC_*` environment variable.

## 1. Record Existing Account IDs

Before connecting a provider to an existing account:

1. Sign in with the account's existing magic-link email.
2. Open **Supabase Dashboard -> Authentication -> Users**.
3. Record the user's Supabase UUID.
4. For Jesse, confirm this is the same UUID configured as `JAMCARDS_FEATURED_OWNER_ID`.

Connecting an identity must preserve this UUID. Do not create a new OAuth account and manually move only selected rows.

## 2. Configure Supabase URLs

In **Supabase Dashboard -> Authentication -> URL Configuration**, set **Site URL** to the application origin, such as `http://localhost:3000` for a development project or `https://your-production-domain` for production.

Add these exact paths under **Redirect URLs**:

```text
http://localhost:3000/auth/callback
http://localhost:3000/auth/oauth/callback
http://localhost:3000/auth/link/callback
https://your-production-domain/auth/callback
https://your-production-domain/auth/oauth/callback
https://your-production-domain/auth/link/callback
```

The provider-console callback is different: Google and GitHub redirect to Supabase, and Supabase redirects to one of the JamCards callbacks above.

## 3. Configure Google

1. Open Google Auth Platform and configure the consent screen.
2. Add test users while the app remains in testing mode.
3. Create an OAuth client with application type **Web application**.
4. Add `http://localhost:3000` and the production origin under **Authorized JavaScript origins**.
5. Under **Authorized redirect URIs**, add the callback shown by the Supabase Google provider panel. It normally has this form:

```text
https://your-project-ref.supabase.co/auth/v1/callback
```

6. Copy the Google Client ID and Client Secret into **Supabase Dashboard -> Authentication -> Providers -> Google**.
7. Enable Google. Request only normal identity, email, and profile access.

## 4. Configure GitHub

1. Open **GitHub -> Settings -> Developer settings -> OAuth Apps**.
2. Create an OAuth App.
3. Set the Homepage URL to the JamCards origin.
4. Set the Authorization callback URL to the callback shown by the Supabase GitHub provider panel:

```text
https://your-project-ref.supabase.co/auth/v1/callback
```

5. Copy the GitHub Client ID and Client Secret into **Supabase Dashboard -> Authentication -> Providers -> GitHub**.
6. Enable GitHub. Do not request repository scopes.

A GitHub OAuth App has limited callback configuration. Use separate OAuth Apps for separate Supabase development, staging, and production projects.

## 5. Enable Manual Linking

Enable **Manual Identity Linking** in Supabase Auth settings. JamCards uses `linkIdentity()` only from the authenticated Profile page.

JamCards intentionally does not offer disconnect controls yet. Removing login methods requires lockout prevention and a separate recovery design.

## 6. Connect Existing Accounts Safely

For Jesse and every existing magic-link user:

1. Sign in with the established magic-link email.
2. Open `/profile` within 15 minutes of signing in.
3. Under **Ways you can sign in**, select **Connect Google** or **Connect GitHub**.
4. Complete provider consent in the same browser.
5. Confirm the provider shows **Connected**.
6. Sign out and sign in with the connected provider.
7. Verify the Supabase UUID, creator profile, Jams, Games, attempts, and Shelf are unchanged.

If an identity already belongs to a different Supabase user, linking fails. JamCards does not merge users based on matching email addresses or profile metadata.

## 7. Verify New Sign-In

Use a separate test account to verify:

- Google and GitHub can create a new JamCards session.
- Provider cancellation returns a fixed, non-sensitive message.
- Safe continuation links still return to the intended Jam.
- Magic-link sign-in still works.
- Existing users retain their UUID after explicit linking.
- OAuth codes and provider tokens do not remain in the final URL or appear in logs.

Keep magic links enabled as a recovery and rollback path.
