# Supabase Setup

JamCards uses Supabase Auth, Postgres, and Row Level Security. See [Founder Setup](founder-setup.md) for the non-secret Jesse account and featured-creator checklist.

## Required Environment Variables

Create `.env.local` from `.env.example`:

```bash
cp .env.example .env.local
```

Set:

```bash
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
JAMCARDS_FEATURED_OWNER_ID=featured-supabase-user-id
```

`JAMCARDS_FEATURED_OWNER_ID` identifies the creator whose current Jam appears on Home when the viewer does not have one. This will eventually be replaced by the profile and featured-creator model.

## Authentication

JamCards supports Google, GitHub, and Discord OAuth with email magic links retained as the fallback and recovery method. Supabase may create an account on first sign-in, so production signup policy must match the intended release phase. Configure the exact local and deployed callback URLs in Supabase Auth settings as documented in [Google, GitHub, And Discord OAuth Setup](oauth-setup.md).

Magic links, provider sign-in, and authenticated identity linking use separate callbacks. Each callback validates its continuation or one-time flow transaction before exchanging the PKCE code. The request-local cookie journal is checkpointed immediately before exchange. Returned or thrown exchange errors restore that checkpoint before applying a fixed failure response, so no post-checkpoint session chunks or headers reach the browser. OAuth also restores on refreshed UUID or provider validation failure. Link callbacks checkpoint after validating the bound original user, preserving legitimate original-session refresh writes while discarding every exchange or post-exchange write on failure. Existing users must connect providers while signed in so their stable Supabase UUID and ownership remain unchanged.

Intentional sign-out treats strict Supabase local sign-out as the authoritative operation. Returned, thrown, or auth-cookie persistence errors produce the uncertainty message `Sign out could not be confirmed. Refresh and try again before leaving this device.` JamCards flow-cookie cleanup is best effort in that state, while the login-session marker is explicitly cleared only after confirmed Supabase success. Marker cleanup remains best effort after success; failures are sanitized and logged, but the app still returns Home because Supabase authentication is gone.

## Identity And Editorial Configuration

Supabase `auth.users.id` is the stable account principal for every user. Owned rows store that value in `owner_id`, and RLS or authenticated RPCs compare it with `auth.uid()`. Email addresses, provider identities, creator handles, featured status, and future roles must not replace that ownership key.

Jesse Smithereens uses the public handle `jesse`. Set `JAMCARDS_FEATURED_OWNER_ID` to Jesse's Supabase user UUID to select Jesse's Jam as the signed-out Home fallback. Public links use `/creator/jesse` and do not expose the UUID. This environment setting is editorial configuration only and grants no authorization.

Google, GitHub, and Discord are Supabase social OAuth providers. The founder account must connect them through authenticated identity linking rather than creating a new provider account. Itch.io remains a separate connected-account integration. Future marketing communication requires a consent model separate from `auth.users.email`, and future admin/moderator/curator roles require private UUID-based role grants.

## Database

Migrations live in `supabase/migrations`. Apply pending migrations with:

```bash
npx supabase db push
```

Current migrations provide:

- persisted Jam card slots, reveal state, discard history, names, and timers;
- `current`, `finalised`, and `archived` lifecycle states;
- validated Tiny, Design, and Build Recipe definitions;
- Recipe-specific deck categories, difficulties, and discard allowances;
- versioned compare-and-swap mutations;
- sanitized public reads that conceal face-down card IDs;
- owner-only writes and immutable locked-in Jams;
- database validation for card slots, discard spending, replacements, and status transitions;
- owner-only, one-game-per-Jam publication through an authenticated RPC;
- private owner Shelf reads and sanitized public Game projections;
- explicit, owner-revocable Jamverse publication records;
- bounded public Jamverse directory and timer-boundary projections;
- explicitly published creator profiles with tombstoned public handles;
- public creator Shelves projected only from effective Jamverse listings;
- private one-per-user Jam attempts with database-authoritative Join and Leave rules;
- private owner-scoped account avatars stored as static WebP files.

The card library and Recipe presentation remain version-controlled TypeScript, mirrored by private database catalogs for integrity validation. Dealt slots and discard history stay in validated JSON. Narrow mutation RPCs will still be required before untrusted competitive play, because authenticated owners can currently call their own row policies directly.

## Access Model

Anonymous visitors read current and locked-in Jams through sanitized RPCs rather than direct table access. Face-down identities remain concealed until explicitly revealed or until a scheduled Jam starts. Authenticated users can create and mutate only their own current Jam. Locked-in and archived Jams cannot be changed, and direct deletion is disabled.

Direct-link visibility is not the same as Jamverse publication. Jamverse uses a separate publication record that defaults to absent, preserves the original listing timestamp across relisting, and can be revoked by the owner without disabling the Jam or Game direct links. Public directory RPCs return only finalised, listed, moderation-visible Jams and never expose owner IDs, raw game URLs, descriptions, thumbnails, or unsanitized cards.


## Game Submissions

Game submissions are stored separately from immutable finalised Jams. A timed Jam accepts Games from its start onward. When `submissions_close_at_deadline` is enabled, creation and metadata editing close exactly at `endsAt`; otherwise they remain open after the deadline. An untimed finalised Jam is immediately eligible. Database RPCs derive ownership from `auth.uid()`, use database time for the submission boundary, enforce one Game per Jam or attempt, validate completion dates and public HTTPS URLs, and return random public Game slugs.

Migration `0020_use_local_game_completion_dates.sql` adds optional `p_local_today` to `submit_host_game` and `create_attempt_game`. The application sends the browser's current local calendar date. Both server actions and RPCs require a non-null supplied date to be within the server UTC submission date plus or minus one day, then cap `completed_on` against that effective local date. The lower bound is always the UTC-derived minimum minus exactly one calendar day: the Jam minimum for a host Game and the attempt minimum for a participant Game. The date controls expose that same bound across month and year boundaries; no completion may be two days earlier. Existing Game retries return their idempotent result before timer or date revalidation. Null preserves the previous UTC upper ceiling for compatible direct callers; malformed or out-of-range application values are rejected before the RPC.

The submission flow is manual and owner-editable while the source Jam's submission window is open. Editing uses optimistic content versions and owner-only security-definer RPCs; identity, ownership, association, submission, publication, and moderation fields remain immutable. It does not fetch submitted URLs, import Itch.io metadata, optimize remote images, or accept file uploads. Thumbnail rendering is restricted to approved Itch.io and GitHub asset hosts.


## Jamverse

Starting or scheduling a Jam uses an authenticated atomic RPC that commits the immutable Jam and optionally creates its Jamverse publication record. Existing finalised Jams are not backfilled. Owners can list or unlist their finalised Jams through a separate authenticated RPC; moderation state remains independent of owner consent.

The anonymous directory is read through bounded security-definer RPCs rather than table access. Lifecycle is derived from database time: scheduled Jams are upcoming, started timed or untimed Jams are active, elapsed timed Jams without a Game are expired, and listed Jams with a submitted Game are completed. The public page RPC returns directory entries and boundary metadata from one database statement, so filtered pages, including empty results, refresh consistently when Jams enter or leave a lifecycle state. Card sanitization reconstructs an allowlisted public slot shape and treats malformed or legacy non-canonical slots as concealed.

## Account Identity And Avatars

`/account` owns private sign-in identity and account chrome; `/profile` owns the separately published creator identity. A saved creator display name may label the private header even while unpublished, followed by validated linked-provider metadata and then an email/fallback label. This metadata is presentation only and never authorizes access.

Migration `0019_add_account_avatars.sql` creates the RPC-only `account_profiles` pointer and private `account-avatars` bucket. The bucket accepts only WebP objects up to 2 MB and bounds every account to `<auth.uid()>/avatar-a.webp` and `<auth.uid()>/avatar-b.webp`. Authenticated users may read both of their slots, but a hardened security-definer policy helper permits insert or update only for the slot that is not the current profile pointer; there is no authenticated delete policy. Storage upsert therefore continues to work for an existing inactive object without permitting direct overwrite of the active avatar. After a completed upload, the avatar RPC verifies the object and switches the pointer. The profile pointer reflects the last completed action.

Normal avatar changes and removal retain both private objects for bounded reuse. Removal clears only the database pointer, so an already issued signed URL can remain usable for its one-hour lifetime. Account deletion must use a privileged Storage operation to remove both exact avatar slots before deleting the Auth user; the normal authenticated account UI cannot perform that cleanup. Direct account-profile table access remains revoked.

Custom account avatars are private signed-in chrome, not public creator media. Provider avatar metadata is rendered only after strict HTTPS host validation, and the CSP names the Google, GitHub, Discord, and active Supabase project image origins rather than allowing arbitrary HTTPS images.

## Creator Profiles

Creator profiles are separate from authentication identity and are never inferred from email or auth metadata. Owners explicitly save a lowercase ASCII handle, display name, and optional plain-text bio, then publish the profile separately. Handles are reserved in a private registry, become immutable after first publication, and remain tombstoned after account deletion to prevent public URL takeover.

Publishing a profile adds optional creator attribution to the owner's currently listed Jamverse entries and exposes `/creator/[handle]`. The public creator RPC returns only active/upcoming listed Jams and completed Games whose Jamverse publication remains effective and permits Game inclusion. It returns sanitized cards and public slugs, but no owner UUIDs, email, external URLs, descriptions, or remote thumbnails. Current Jams and completed Games use independent bounded pagination.

Unpublishing hides the creator route, bylines, and public Shelf. It does not unlist Jams or disable direct Jam/Game links. Moderation visibility is independent from owner publication intent, and blocked owners retain the ability to revoke publication.

## Jam Attempts

Joining creates a private `jam_attempts` row referencing the original finalised Jam. The authenticated RPC derives the participant from `auth.uid()`, rejects the host, requires an effective Jamverse listing, rejects expired or host-completed Jams, and enforces one attempt per participant and Jam. Cards and timers are never copied.

Participants can read only their own attempts. Attempts use sanitized card projections, appear on the private Shelf, and retain the host's shared deadline. Leaving is terminal and permitted only before a scheduled start. Unlisting blocks future joins without deleting existing attempts. Public participant identities, counts, and rosters are not exposed.

Participant Games are stored separately in `attempt_games`, with one private Game per attempt. Timed attempts become eligible at their shared start and follow the source Jam's submission deadline policy; untimed attempts are eligible immediately. Publication is explicit, remains separate from metadata editing, and requires an effective public creator profile. Unlisting the source Jam removes the Game from creator-Shelf discovery without revoking an already published direct Game URL. Participant thumbnails are disabled initially. The public Jam submission projection combines its host Game with only effectively published participant Games; it exposes no attempt IDs, owner IDs, private outcomes, participant totals, or roster data.
