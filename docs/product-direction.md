# Product Direction

## Positioning

JamCards is a card-first game-making challenge system. It helps game developers turn unlimited possibilities into finished games by dealing a compact set of constraints.

The core loop is:

1. Concoct a Jam.
2. Deal its cards.
3. Reveal or adjust the hand using limited discards.
4. Start immediately or schedule the Jam.
5. Make a game before the Time card expires.
6. Submit the game and place the Jam on a Shelf.

The interface should feel like a game with rules and limited resources, not a flexible project configuration tool.

## Product Vocabulary

Use the branded terms at the product boundary while retaining clear card-game language for individual actions.

- **Jam:** one dealt game-making challenge.
- **Recipe:** a predefined combination of decks and rules.
- **Concoct:** create and configure a Jam.
- **Deal:** draw the initial cards.
- **Reveal:** turn over one card or the whole hand.
- **Discard:** spend a limited resource to remove a card.
- **Replacement:** a new face-down card dealt from the same deck.
- **Start or Schedule:** commit the Jam irreversibly.
- **Game:** the result submitted for a Jam.
- **Shelf:** a user's collection of Jams and resulting games.
- **Jamverse:** public discovery for Jams, games, and creators.

Do not force the metaphor into every control. Standard terms such as profile, sign in, submit, and search should remain clear.

## Information Architecture

### Home

Home is the focused current-Jam view.

- The JamCards logo links home.
- Signed-in users see their own current Jam by default.
- Signed-out visitors see the featured Jam, initially Jesse's.
- A future switch allows a signed-in user to move between their Jam and Jesse's Jam.
- The Jam name, timer, and cards dominate the page.

### Concoct

Concoct owns the complete Jam creation flow.

1. Select a predefined Recipe or choose a custom deck combination.
2. Collapse the Recipe selector to the chosen decks.
3. Deal cards face down.
4. Reveal all cards, reveal individual cards, or leave cards hidden.
5. Discard selected cards using a limited discard allowance.
6. Deal face-down replacements from the relevant decks.
7. Choose whether the committed Jam should be discoverable in Jamverse or direct-link only.
8. Start now or schedule a future start.
9. Commit the hand so it cannot be changed afterward.

The first functional Recipe is Tiny Jam. Additional Recipes and custom deck selection should only appear when they work.

### Jamverse

Jamverse is the public discovery destination.

The first directory slice contains explicitly listed upcoming, active, expired, and completed Jams with sanitized card previews, timing state, Recipe filters, and submitted Game links where relevant. Owners opt in when starting or scheduling and can later list or unlist from the permanent Jam page. Existing Jams remain unlisted unless their owner chooses otherwise. Direct-link visibility and Jamverse publication are separate concerns. Creator identity, profiles, and Join are available; participant counts and search remain later work.

### Join And Attempts

Authenticated non-host users can join effectively listed upcoming or active Jams. Joining creates one private attempt that references the host's immutable cards and shared absolute timer; it does not copy the Jam, restart the clock, expose participant identity, or alter the host's Game. Untimed listed Jams remain joinable until the host publishes a Game.

Attempts appear privately on My Shelf. A participant may leave only before a scheduled start, and leaving is terminal. Unlisting or moderating a Jam prevents new joins but does not erase an existing participant's private attempt. Public participant counts and rosters remain deferred. Each participant may privately save one Game per attempt after the Jam starts, or immediately for untimed Jams, and explicitly publish or unpublish it from their Shelf. A Jam may close submissions and Game edits at its deadline; otherwise both remain open afterward. Participant Games use a separate model from host Games. Explicitly published participant Games appear alongside the host Game in the source Jam's public submission list; private outcomes never appear there.

### Shelf

My Shelf is the signed-in user's collection. Public profiles expose named Shelves such as Jesse's Shelf.

A Shelf contains completed Jams and their games. Jams without a Game remain visible with their submission state. Open Jams provide an Add Game action; a missed locked deadline remains visible without one. Selecting a completed entry opens its Game page.

### Profiles And Creators

A public creator profile is an explicit owner-published identity with a stable handle, display name, short bio, active/upcoming listed Jams, and a public Shelf derived only from listed completed Jams. Unpublishing the profile removes creator attribution and the public Shelf without changing Jamverse listings or direct links. Public creator avatars, creator search, follows, and social statistics remain later work. The private custom avatar used in signed-in account chrome is deliberately separate and is never projected onto creator pages.

### Jam And Game Pages

A Jam page is the permanent shareable record of its cards, timing, creator, participation, host Game, and explicitly published participant Games.

A Game page contains the submitted game metadata, thumbnail, description, Itch.io and/or GitHub links, associated JamCards hand, creator, and relevant dates.

## Jam Lifecycle

The target lifecycle is:

```text
Recipe selection
    -> dealt and configuring
    -> cards revealed, discarded, or replaced
    -> scheduled or started and immutable
    -> active
    -> time expired and awaiting outcome
    -> game submitted or closed without submission
```

Important rules:

- Dealt cards and card positions are persisted.
- Face-up and face-down state is persisted before a Jam starts.
- Any remaining face-down cards reveal automatically when the Jam starts.
- Discard and replacement history is persisted.
- Replacements are dealt face down from the same deck.
- Current, discarded, and otherwise excluded cards should not be dealt again into the same hand.
- Starting or scheduling commits the Jam irreversibly.
- Timer expiry does not prove completion; it creates an awaiting-outcome state.
- A submitted game completes the normal loop but never changes the original cards.

## Timer Behaviour

A Time card supplies the Jam duration. Removing the Time card makes the Jam untimed.

### Scheduled

- Display a countdown labelled `Starts in`.
- Show the absolute start date, time, and timezone.
- Preserve the currently revealed and hidden cards.

### Active

- Reveal every remaining hidden card.
- Display days, hours, and minutes remaining.
- Show the calculated end time as supporting information.

### Expired

- Display `Time expired`, not only a zeroed clock.
- Prompt the owner to add a Game only when the Jam allows late submissions.
- Allow dismissal while retaining an open submission entry on My Shelf.

The timer is an authoritative wall-clock countdown in the initial implementation. Pausable focused-work timers would be a separate future timer type.

## Game Submission

After a Jam starts, the owner and joined participants can associate one Game with it. Timed Jams may close submissions and metadata edits at their deadline; otherwise both remain open afterward.

Supported targets should include:

- an Itch.io page, with imported metadata where reliable;
- a GitHub repository;
- both links when appropriate;
- manually entered title, date, description, and thumbnail.

Game metadata remains editable while its Jam accepts submissions. Dismissing the submission modal does not lose the pending submission state; for Jams that allow late submissions, the prompt returns on later sign-ins and remains available from the Shelf.

## Access And Ownership

- Anonymous visitors can view public Jams, Jamverse, public Shelves, games, and creator profiles.
- Authenticated users can Concoct and manage only their own mutable Jams.
- A signed-in user viewing another creator's Jam remains a visitor.
- Row Level Security must enforce ownership and immutable committed Jams.
- Public discovery must not assume that every direct-link-readable Jam was intentionally published to Jamverse.

## Identity, Ownership, And Editorial Defaults

Every authenticated account has a stable Supabase user ID. Jams, Games, publications, and creator profiles use that ID as their private `owner_id`; ownership is available to every creator and is enforced with `auth.uid()`, not email addresses or a founder flag.

Jesse Smithereens is the site's creative host and default editorial creator, but this grants no extra content permissions. The initial implementation uses `JAMCARDS_FEATURED_OWNER_ID` only to choose Jesse's Jam for signed-out Home. Site navigation can intentionally link to the stable public creator URL `/creator/jesse` and Shelf anchor `/creator/jesse#shelf`, just as it can link to any other published creator page. Future creator ordering or multiple feature slots should use a database-backed curation model rather than authorization roles.

Authentication uses Google, GitHub, and Discord OAuth through Supabase while retaining magic links as a fallback. Sign-in methods and the private account avatar live on `/account`; public creator identity stays on `/profile`. Existing accounts must link new identities while signed in so their stable user ID and ownership remain unchanged. Itch.io should be a separately connected creator integration for profile verification or imports, not a primary login provider, because its API uses OAuth implicit flow and does not provide a dependable JamCards email identity.

Account email in Supabase supports login, recovery, and transactional communication. Marketing or newsletter mail requires separate explicit consent, verification, and unsubscribe records. Future admin, moderator, and curator roles remain separate from ownership, featured status, profiles, login providers, and email addresses.

## Card-First Experience

The cards remain the visual and interaction focus.

- Category decks should be visible during Concoct.
- Cards are dealt face down.
- Reveals should feel tactile but remain optional under reduced motion.
- A discarded card can move visibly off the play area.
- Replacement cards come from the appropriate visible deck.
- Setup controls appear only while relevant and disappear after commitment.
- The final art direction, colors, fonts, textures, and card illustrations will be addressed in a dedicated design pass.

## Delivery Order

1. Establish Jam, Concoct, Shelf, and Jamverse terminology and routes.
2. Separate the read-only Home/Jam views from the Concoct workspace.
3. Redesign persisted Jam state for reveal, discard, replacement, scheduling, and lifecycle.
4. Implement the complete Concoct flow.
5. Rebuild Home around the signed-in user's Jam and Jesse's featured Jam.
6. Add game submissions and Shelf entries.
7. Add Game pages.
8. Add Jamverse discovery.
9. Add profiles, creator search, participation, and Join.
10. Complete the final visual and interaction polish pass.

## Current Implementation

JamCards currently supports named Jams and three preset Recipes: Tiny Jam, Design Jam, and Build Jam. It persists card reveals, limited discards, category replacements, scheduling, irreversible start, configurable submission deadlines, and sanitized public links. Hosts and participants can save one Game after the Jam starts and edit it while submissions remain open. My Shelf, public Game and Jam pages, explicit Jamverse listing, Join and private attempts, published participant Games, creator profiles, provider identity linking, and private account avatars are implemented. Custom Recipes, metadata import, public creator avatars, search, counts, follows, and broader social features remain deferred.

Internal code and database names may continue using `challenge`. Product-facing language should use Jam consistently.

## Polish And Launch Plan

### Fix Now - Completed Hardening

- Restore callback cookie-journal checkpoints unless magic-link, OAuth, or identity-link validation fully succeeds.
- Make intentional local sign-out strict about auth-cookie persistence, retryable, and truthful about uncertainty and best-effort marker cleanup.
- Validate and persist completion dates against the browser's bounded local calendar date.

### During Polish Before Launch

- Make Account degrade gracefully if the creator-profile request fails.
- Add clear same-browser PKCE wording for magic-link sign-in.
- Make and document a truthful avatar removal versus retention decision.
- Synchronize product, development, Supabase, OAuth, and operator documentation.
- Define and test the account-erasure and operator process, including private avatar objects.

### Before Launch

- Take an upstream-compatible dependency advisory fix or document a reviewed reachability exception; never use `npm audit fix --force`.
- Run hosted OAuth, magic-link, avatar, and RLS smoke tests.
- Decide signup controls, rate limits, and whether CAPTCHA is required.
- Establish monitoring, privacy, and moderation processes.
- Rehearse a clean production Supabase and Vercel setup from documented configuration.

### Deferred After MVP

- Server-side avatar byte processing.
- Self-service provider unlinking with lockout protection.
- Public creator avatars.
- Custom Recipes, search, participant counts, follows, and broader social expansion.
