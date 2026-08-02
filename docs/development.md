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

Provider testing requires real provider test accounts. Sign in with an existing user's magic link before testing Account identity linking at `/account#sign-in-methods`, and confirm the Supabase UUID does not change.

Account avatars require migration `0019_add_account_avatars.sql`. The browser converts accepted JPG, PNG, or WebP input to a static 256 x 256 WebP before uploading to the inactive one of two bounded private objects, `<uid>/avatar-a.webp` and `<uid>/avatar-b.webp`, in the `account-avatars` bucket. Normal changes and removal retain both private slots for later reuse; use `/account` to test upload, replacement, pointer removal, provider fallback, and initials fallback. Do not use a public bucket or apply the migration to a remote project without review.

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

`npm audit` currently reports 2 moderate dependency vulnerabilities. Do not run `npm audit fix --force` casually; it may introduce breaking dependency changes. Review the dependency tree before changing framework versions.

