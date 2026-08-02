# Founder Setup

This checklist configures Jesse Smithereens as JamCards' featured editorial creator without creating a special ownership or administrator flag.

Do not commit a real email address, Supabase user UUID, API key, or provider secret to this repository.

## 1. Configure The Site Environment

Create `.env.local` from `.env.example` and set:

```bash
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
JAMCARDS_FEATURED_OWNER_ID=your-supabase-user-uuid
```

Set equivalent values in the deployment environment. Use the deployed HTTPS origin for `NEXT_PUBLIC_SITE_URL`, then restart the local server or redeploy after changes.

`JAMCARDS_FEATURED_OWNER_ID` is editorial configuration only. It chooses the creator whose latest Jam appears on signed-out Home and grants no additional permissions.

## 2. Create The Founder Account

1. Choose one canonical email account for JamCards ownership and secure that mailbox.
2. Sign in to JamCards once with its magic link.
3. Open **Supabase Dashboard -> Authentication -> Users**.
4. Find that account and copy its **User UID**.
5. Set that UID as `JAMCARDS_FEATURED_OWNER_ID` locally and in deployment.

Every Jam and Game created while signed in to this account automatically stores the same UID as its private `owner_id`.

If existing founder content belongs to a different UID, use a reviewed database migration to transfer the complete ownership graph. Do not update only one table manually.

## 3. Publish The Jesse Profile

1. Sign in with the founder account.
2. Open `/profile`.
3. Set the handle to `jesse`.
4. Set the display name to `Jesse Smithereens`.
5. Add the desired public bio.
6. Save the profile.
7. Review the public identity and publication explanation.
8. Publish the profile.

The handle becomes permanently locked after first publication so `/creator/jesse` remains stable.

## 4. Publish Featured Work

1. Create or open a Jam while signed in as the founder account.
2. Start or schedule it using the normal immutable Jam flow.
3. Choose **List this Jam in Jamverse** when it should be publicly discoverable.
4. Add the completed Game when appropriate.

Direct links work independently of Jamverse listing. The creator page and public Shelf only include effectively listed work.

## 5. Verify The Public Experience

Check these while signed out:

- Home shows Jesse's configured Jam fallback.
- `/creator/jesse` shows the published creator profile.
- `/creator/jesse#shelf` reaches Jesse's public Shelf.
- The **Jesse's Shelf** navigation link resolves correctly.
- Listed Jamverse entries show the Jesse creator byline.
- Unlisted Jams and Games do not appear on the public creator Shelf.
- No page exposes the founder email address or Supabase user UUID.

## 6. Configure Auth Redirects

In Supabase Auth URL configuration, allow the local and deployed callback URLs:

```text
http://localhost:3000/auth/callback
http://localhost:3000/auth/oauth/callback
http://localhost:3000/auth/link/callback
https://your-production-domain/auth/callback
https://your-production-domain/auth/oauth/callback
https://your-production-domain/auth/link/callback
```

Magic-link continuations preserve safe local return paths, including returning a user to a Jam they intended to join.

## 7. Connect Login Providers

Follow [Google, GitHub, And Discord OAuth Setup](oauth-setup.md), then:

1. Record the founder's existing Supabase User UID.
2. Sign in to the existing founder account with its magic link.
3. Open `/account#sign-in-methods` within 15 minutes and connect each provider.
4. Confirm the account retains the original Supabase User UID and all owned work.
5. Keep magic-link email available as a recovery method.
6. Optionally set a private account avatar on `/account`; this changes signed-in account chrome only, not `/creator/jesse`.

Do not create a fresh OAuth account for the founder or merge accounts based only on a user-entered email address.

Treat Itch.io as a connected creator integration for verification or metadata imports, not as a primary JamCards login provider.

## Deferred Operational Work

Add these only when the corresponding product workflow exists:

- explicit newsletter consent, double opt-in, and unsubscribe records;
- UUID-based admin, moderator, and curator role grants;
- database-backed featured-creator ordering or scheduled editorial slots.
