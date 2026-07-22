# Product Direction

## Positioning

Working tagline:

> JamCards helps game developers turn unlimited possibilities into finished games.

This captures the core promise: constraints are not the end goal. They are the mechanism that turns open-ended possibility into a concrete, finishable project.

## Current Direction

JamCards should become a public, card-first website where the current challenge is the main event.

The important use case is:

* the owner signs in;
* the owner deals, locks, and re-deals cards;
* the current challenge is saved to proper persistent storage;
* the current challenge can be viewed from phone, tablet, desktop, or a shared public link;
* visitors can view the current challenge in read-only mode;
* only the owner can change the current challenge.

The site should still avoid large community/platform features until the core owner/current-challenge experience is strong.

## Product Priority

The first screen should be the cards.

The title/logo can live in a compact top bar, but the current draw should dominate the page. Explanatory copy, how-it-works text, future dashboard links, and portfolio content should sit below the cards rather than above them.

This is important because the page may be shared publicly so other people can immediately see what challenge is currently being worked on.

## Interaction Language

Use card/deck language instead of generic generator language where practical.

Preferred terms:

* `deal` instead of `generate` when cards are being drawn;
* `re-deal` instead of `reroll` when replacing cards;
* `discard pile` for cards that have been replaced;
* `lock` for cards that are committed and should not change;
* `finalise` or `lock in challenge` for committing the current draw.

## Card-First Experience

The target experience should feel like handling physical cards on a table.

Desired sequence:

1. The page loads with a tabletop-like background.
2. Category decks are visible on the table.
3. Cards are dealt face down into the challenge area.
4. Cards flip over one at a time to reveal their constraints.
5. Locking a card gives clear tactile feedback.
6. Re-dealing a card sends the current card to a discard pile.
7. A replacement card is dealt face down and then revealed.
8. Re-dealing unlocked cards does this for each unlocked card.
9. Finalising the challenge gives a satisfying completion animation.

The first implementation can use placeholder card art, CSS texture, and simple animation. Later, custom art and card templates can replace the placeholders.

The interface must remain usable if animation is reduced or disabled.

## Category Decks And Challenge Recipes

JamCards should visually represent each category as its own deck on the table.

Examples:

* Scope deck;
* Interaction deck;
* Visual deck;
* Structure deck;
* Theme deck;
* Design Lens deck;
* Audio deck;
* Technology deck;
* Time deck.

Challenge modes should be treated as recipes for which decks are present and how many cards are dealt from each deck.

Examples:

* Tiny Challenge: one Scope, one Interaction, one Visual, one Time;
* a visual-heavy challenge: two Visual, one Interaction, one Time;
* a focused challenge: the owner chooses two decks and deals from those;
* custom challenge: the owner chooses which decks are included.

The interface should show the selected decks on the table. Dealing a card should feel like taking the top card from that category deck, moving it into the challenge area face down, and flipping it over.

The safe default should be one card per deck because multiple cards from the same category can contradict each other. Multiple cards from one deck can still be supported by specific challenge recipes later, but should either use carefully curated compatible cards or conflict metadata. Do not build sophisticated conflict resolution until a real mode needs it.

Timer cards should be optional in custom challenges. Some challenges may intentionally have no time limit.

## Challenge Timer

Time cards should drive an optional challenge timer.

The timer should not be a generic stopwatch. It should be derived from the dealt Time card and saved with the challenge.

Recommended behavior:

1. Time cards define a duration in metadata.
2. The owner selects a start datetime.
3. The end datetime is calculated from the card duration.
4. The countdown starts automatically when the start datetime is reached.
5. Visitors can see the countdown in read-only mode.
6. The owner can adjust or clear the timer if needed.

The timer should sit above the cards and eventually look like a stylised flip clock. The first implementation can be a plain countdown; the flip-clock animation can be layered on afterward.

Time cards must still follow the one-card-one-constraint rule. For example, `One weekend, twelve hours maximum` mixes two constraints and should be split into separate cards such as `One weekend` and `Twelve focused working hours`.

Future persisted timer shape:

```ts
interface ChallengeTimer {
  startsAt: string;
  endsAt: string;
  durationHours: number;
}
```

## Persistence And Sharing

`localStorage` is not enough for the intended product because the current challenge must be visible across devices and shareable with other people.

Recommended smallest backend path:

* Supabase Auth for owner sign-in;
* Supabase Postgres for persistent challenge state;
* Row Level Security so only the owner can mutate their challenges;
* public read-only challenge routes for visitors;
* Next.js server actions or route handlers for mutations.

Avoid a custom backend until a real need appears.

## Public And Owner Modes

Owner mode:

* sign in;
* deal a new challenge;
* lock cards;
* re-deal cards;
* finalise the current challenge;
* update the public current challenge.

Visitor mode:

* no sign-in required;
* view the current public challenge;
* copy challenge text or public URL;
* cannot deal, re-deal, lock, finalise, or edit cards.

## Minimal Persistent Data Model

A small `challenges` table is enough initially:

```ts
interface PersistedChallenge {
  id: string;
  slug: string;
  ownerId: string;
  title: string;
  modeId: string;
  cards: Array<{
    cardId: string;
    locked: boolean;
    position: number;
  }>;
  timer?: {
    startsAt: string;
    endsAt: string;
    durationHours: number;
  };
  status: "draft" | "current" | "archived";
  createdAt: string;
  updatedAt: string;
}
```

Only one challenge needs to be marked `current` for the owner at a time.

## Deferred Platform Features

These are still later product phases, not the immediate build target:

* multiple public user profiles;
* public feeds;
* voting;
* hosted events;
* achievements;
* levels;
* monetary rewards;
* fundraising;
* social integrations;
* project update logs;
* game submission galleries.

The near-term product should focus on making the owner-controlled current challenge page excellent.
