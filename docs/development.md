# Development

## Local Setup

Install dependencies:

```bash
npm install
```

Run the local development server:

```bash
npm run dev
```

Copy the environment template and configure Supabase:

```bash
cp .env.example .env.local
```

Set `JAMCARDS_FEATURED_OWNER_ID` to the Supabase user ID whose Jam should appear on Home when the viewer does not have a current Jam. In the initial product this is Jesse's account. Without it, Home shows an honest empty state rather than selecting an arbitrary user's Jam.

Then open the local URL shown by Next.js, usually `http://localhost:3000`.

## OAuth Development

Google, GitHub, and Discord client secrets are configured in Supabase Dashboard, not in `.env.local`. Follow [Google, GitHub, And Discord OAuth Setup](oauth-setup.md). The local Supabase redirect allowlist must include:

```text
http://localhost:3000/auth/callback
http://localhost:3000/auth/oauth/callback
http://localhost:3000/auth/link/callback
```

Provider testing requires real provider test accounts. Sign in with an existing user's magic link before testing Account identity linking at `/account#sign-in-methods`, and confirm the Supabase UUID does not change. Callback cookie journals checkpoint immediately before code exchange; fixed failures restore that checkpoint so partial exchanged chunks are never sent, while link callbacks retain legitimate original-session refresh writes made before their checkpoint.

Account avatars require migration `0019_add_account_avatars.sql`. The browser converts accepted JPG, PNG, or WebP input to a static 256 x 256 WebP before uploading to the inactive one of two bounded private objects, `<uid>/avatar-a.webp` and `<uid>/avatar-b.webp`, in the `account-avatars` bucket. Normal changes and removal retain both private slots for later reuse; use `/account` to test upload, replacement, pointer removal, provider fallback, and initials fallback. Do not use a public bucket or apply the migration to a remote project without review.

Game completion forms send a freshly calculated browser-local `YYYY-MM-DD` as `localToday`. Server actions accept it only when it is a real calendar date within one day of the server UTC date, use it as the upper validation ceiling, and pass it to the database as `p_local_today`. Migration `0020_use_local_game_completion_dates.sql` gives both UTC-derived lower bounds and the local current-date upper bound exactly one day of timezone tolerance: host Games may be one day before the UTC Jam minimum, participant Games one day before the UTC attempt minimum, and no completion may exceed effective local today. A null RPC argument preserves the older UTC upper-bound behavior for compatible callers.

## Verification

Run the pure logic tests:

```bash
npm test
```

Create a production build:

```bash
npm run build
```

The app uses the Next.js App Router with Supabase Auth and Postgres. Supabase environment variables are required for authentication, persisted Jams, and public read-only Jam links.

## Known Notes

`npm audit` currently reports 3 high findings through Next.js and its transitive PostCSS and Sharp dependencies. The PostCSS advisories require attacker-controlled CSS or source-map input, which JamCards does not process at runtime; the Sharp advisory is less directly reachable because custom avatar conversion currently happens in the browser and server code does not pass user image bytes to Sharp. These are practical reachability notes, not fixes. Track an upstream-compatible release or document a reviewed exception, and never run `npm audit fix --force`.

