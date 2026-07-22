# Supabase Setup

JamCards uses Supabase as the smallest practical backend for the revised v0.1 direction.

## Purpose

Supabase provides:

* owner sign-in;
* database persistence for the current challenge;
* cross-device access;
* public read-only challenge viewing;
* Row Level Security for owner-only writes.

## Required Environment Variables

Create `.env.local` from `.env.example`:

```bash
cp .env.example .env.local
```

Set:

```bash
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

These values come from the Supabase project settings.

## Authentication

Use Supabase Auth for the owner account.

Recommended first sign-in method:

* email magic link for the owner;
* public visitors do not sign in;
* disable broad public signup unless multiple owners are intentionally supported later.

## Database

Apply the SQL migration in `supabase/migrations/0001_create_challenges.sql`.

The initial model stores challenge cards as JSON because the card library is version-controlled TypeScript. This avoids overbuilding a database schema for cards before the app needs card editing or community decks.

## Access Model

Owner:

* can create challenges;
* can update their own challenges;
* can archive their own challenges;
* can mark a challenge as current.

Visitor:

* can read public current challenges;
* cannot mutate anything;
* does not need an account.

## Notes

The current local app still uses `localStorage`. The next implementation step is to move the current challenge source of truth to Supabase while keeping local React state for card dealing animations and temporary UI state.

