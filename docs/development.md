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

Provider testing requires real provider test accounts. Sign in with an existing user's magic link before testing Profile identity linking, and confirm the Supabase UUID does not change.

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

