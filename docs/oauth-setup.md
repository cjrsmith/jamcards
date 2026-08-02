# Google, GitHub, And Discord OAuth Setup

JamCards supports Google, GitHub, and Discord sign-in through Supabase Auth. Magic links remain enabled as the fallback and recovery method. Provider client secrets belong in the provider console and Supabase Dashboard only; never add them to this repository or a `NEXT_PUBLIC_*` environment variable.

## 1. Record Existing Account IDs

Before connecting a provider to an existing account:

1. Sign in with the account's existing magic-link email.
2. Open **Supabase Dashboard -> Authentication -> Users**.
3. Record the user's Supabase UUID.
4. For Jesse, confirm this is the same UUID configured as `JAMCARDS_FEATURED_OWNER_ID`.

Connecting an identity must preserve this UUID. Do not create a new OAuth account and manually move only selected rows.

## 2. Configure Supabase Auth

### Email Provider

Open **Supabase Dashboard -> Authentication -> Providers -> Email** and keep the Email provider enabled. JamCards uses it for magic links. Enabling Email makes Supabase email authentication available, but it does not add password forms to JamCards.

Review whether new user signups should be allowed for the current release phase. The existing JamCards magic-link action creates a user on first use when Supabase signups are enabled.

### Site URL And Redirect URLs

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

The provider-console callback is different: Google, GitHub, and Discord redirect to Supabase, and Supabase redirects to one of the JamCards callbacks above.

### Manual Identity Linking

Open **Supabase Dashboard -> Authentication -> Sign In / Providers**. Under **User Signups**, enable **Allow manual linking**, then save the changes. This is separate from enabling Google, GitHub, or Discord. JamCards requires it for the provider connection controls on `/account#sign-in-methods`. JamCards intentionally does not offer disconnect controls yet because removing login methods requires lockout prevention and a separate recovery design.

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

## 5. Configure Discord

1. Open the Discord Developer Portal and create or select an application.
2. Open **OAuth2** for that application.
3. Add the callback shown by the Supabase Discord provider panel under **Redirects**:

```text
https://your-project-ref.supabase.co/auth/v1/callback
```

4. Do not add the JamCards `/auth/oauth/callback` or `/auth/link/callback` URLs to Discord itself. Discord returns to Supabase first.
5. Copy the Discord Client ID and Client Secret into **Supabase Dashboard -> Authentication -> Providers -> Discord**.
6. Enable Discord. Supabase uses Discord's default `identify` and `email` scopes; do not add guild, connection, bot, webhook, or administration scopes.

Use separate Discord applications and secrets for separate development, staging, and production Supabase projects.

## 6. Customize The Magic-Link Email

Open **Supabase Dashboard -> Authentication -> Email Templates -> Magic Link**. You can customize the subject and HTML body with JamCards branding.

Keep `{{ .ConfirmationURL }}` as the link URL. Supabase generates this one-time URL and includes the PKCE flow plus the JamCards redirect configured by `emailRedirectTo`. Do not replace it with a custom `TokenHash` URL unless JamCards first adds a matching token-verification route.

A safe starting template is:

```html
<h2>Your JamCards sign-in link</h2>
<p>Use this one-time link to return to your Jams and Shelf.</p>
<p><a href="{{ .ConfirmationURL }}">Open JamCards</a></p>
<p>If you did not request this email, you can ignore it.</p>
```

Useful Supabase template variables include `{{ .ConfirmationURL }}`, `{{ .SiteURL }}`, `{{ .RedirectTo }}`, `{{ .Token }}`, and `{{ .TokenHash }}`. The current JamCards flow only requires `{{ .ConfirmationURL }}`.

## 7. Configure Email Delivery

Supabase's built-in SMTP service is suitable for initial development but has low limits and is not intended for production. Before a public release, configure a custom SMTP provider under Supabase Authentication email/SMTP settings.

Configure the sender name, sender address, SMTP host, port, username, and password in Supabase. Keep SMTP credentials out of this repository and out of `NEXT_PUBLIC_*` variables. Review **Authentication -> Rate Limits** after custom SMTP is active.

Send a real test magic link after every template, Site URL, redirect, or SMTP change. Confirm the button opens JamCards, removes the one-time code from the final URL, and returns to the requested local page.

## 8. Connect Existing Accounts Safely

For Jesse and every existing magic-link user:

1. Sign in with the established magic-link email.
2. Open `/account#sign-in-methods` within 15 minutes of signing in.
3. Under **Ways you can sign in**, select **Connect Google**, **Connect GitHub**, or **Connect Discord**.
4. Complete provider consent in the same browser.
5. Confirm the provider shows **Connected**.
6. Sign out and sign in with the connected provider.
7. Verify the Supabase UUID, creator profile, Jams, Games, attempts, and Shelf are unchanged.

If an identity already belongs to a different Supabase user, linking fails. Supabase may automatically link OAuth identities that return the same verified email, but JamCards does not perform custom email-based account merges. Existing and founder accounts should still use authenticated Account linking, especially when provider emails differ.

### Troubleshoot Connection Buttons

Signing in normally with a provider can automatically link it when Supabase receives the same verified email. That does not prove manual linking is enabled. The **Connect Google**, **Connect GitHub**, and **Connect Discord** buttons use a separate Supabase manual-linking endpoint.

If a Connect button returns immediately without opening the provider:

- **Account connections are not enabled yet:** enable **Allow manual linking** in the active Supabase project.
- **Provider connection is not configured:** confirm that provider is enabled in the same project referenced by `NEXT_PUBLIC_SUPABASE_URL`.
- **Your session expired:** sign out, sign in again, and retry from `/account#sign-in-methods` within 15 minutes.
- **Too many connection attempts:** wait briefly before retrying.

## 9. Verify New Sign-In

Use a separate test account to verify:

- Google, GitHub, and Discord can create a new JamCards session.
- Provider cancellation returns a fixed, non-sensitive message.
- Safe continuation links still return to the intended Jam.
- Magic-link sign-in still works.
- Existing users retain their UUID after explicit linking.
- OAuth codes and provider tokens do not remain in the final URL or appear in logs.

Keep magic links enabled as a recovery and rollback path.

## 10. Supabase Completion Checklist

Before testing the JamCards buttons, confirm all of these in Supabase:

- **Authentication -> Providers -> Email:** Enabled.
- **Authentication -> Providers -> Google:** Enabled with its client ID and secret.
- **Authentication -> Providers -> GitHub:** Enabled with its client ID and secret.
- **Authentication -> Providers -> Discord:** Enabled with its client ID and secret.
- **Authentication -> URL Configuration -> Site URL:** Set to the JamCards application origin.
- **Authentication -> URL Configuration -> Redirect URLs:** All three JamCards callback paths are allowlisted for the active environment.
- **Authentication -> Sign In / Providers -> User Signups -> Allow manual linking:** Enabled and saved.
- **Authentication -> Email Templates -> Magic Link:** Branded template saved with `{{ .ConfirmationURL }}` intact.
- **Authentication email/SMTP settings:** Custom SMTP configured before public release.
- **Authentication -> Rate Limits:** Reviewed for the chosen SMTP provider and expected traffic.

JamCards currently allowlists Google, GitHub, and Discord in application code. Enabling another provider in Supabase alone will not display or accept it until that provider is deliberately added to JamCards.
