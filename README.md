# JamCards

JamCards is a constraint-based game idea generator designed to help independent game developers stop over-scoping projects and start finishing them.

Working tagline: **JamCards helps game developers turn unlimited possibilities into finished games.**

Instead of generating a complete game idea, JamCards provides individual design constraints across several categories. A developer draws a small combination of cards and creates a game that satisfies those constraints.

For example:

* **Scope:** One screen only
* **Controls:** Two inputs maximum
* **Visuals:** Monochrome palette
* **Design lens:** Subvert expectations
* **Time:** Six working hours

Together, these cards form a small, self-contained game jam challenge.

Operational setup for the featured Jesse account is documented in [Founder Setup](docs/founder-setup.md). Google, GitHub, and Discord provider configuration is documented in [OAuth Setup](docs/oauth-setup.md).

## Current Product Direction

JamCards should be a card-first public website. The current challenge is the main event: cards laid out near the top of the page on a tabletop-like background. The owner can sign in to deal, lock, re-deal, and finalise cards. Visitors can open a public link and view the current challenge in read-only mode.

The near-term goal is no longer to prove whether constraint cards work. The system is assumed useful. The goal is to build the full owner-controlled current-challenge experience while still deferring large platform features such as voting, events, achievements, monetary rewards, and social feeds.

## Why JamCards Exists

Personal game projects often begin with too much freedom.

Without external requirements, deadlines, or assessment criteria, a small idea can quickly expand into a large project containing additional mechanics, levels, systems, art, narrative, and technical experimentation.

This can lead to:

* difficulty choosing what to build;
* uncertainty about what qualifies as a small game;
* unrealistic time estimates;
* feature creep;
* abandoning projects when novelty disappears;
* repeatedly starting new ideas instead of finishing existing ones.

JamCards creates artificial constraints similar to those found in game jams, university assignments, creative exercises, and design briefs.

Its purpose is not merely to generate ideas.

Its purpose is to help developers **finish games**.

## Core Principle

> Constraints do not reduce creativity. They give creativity a usable shape.

JamCards should reduce decisions, establish clear boundaries, and turn game creation into a manageable challenge.

The generated constraints should answer questions such as:

* What am I making?
* How large is it allowed to become?
* What should I focus on?
* What am I deliberately not building?
* When is the project finished?

## Intended Users

JamCards is initially being created as a personal tool.

The first user is its creator: an independent game developer who struggles with excessive scope, optimistic time estimates, competing ideas, and the open-ended nature of personal projects.

The tool may later be useful to:

* solo game developers;
* game jam participants;
* students;
* hobbyists;
* neurodivergent creators;
* developers learning a new engine or language;
* educators teaching game design;
* teams running internal prototyping exercises.

The initial version must not attempt to serve every possible audience.

## How It Works

Each card contains one independent constraint.

Cards are organised into categories. A user draws a small number of cards from selected categories, and the resulting combination becomes the brief for a game project.

A card should not describe an entire game.

Good card:

> Use no more than two player inputs.

Bad card:

> Create a monochrome survival game about keeping a creature alive using two buttons.

The second example combines several independent decisions and removes the modular nature of the system.

## Initial Card Categories

### Core categories

These are the main categories used to generate a basic challenge.

#### Scope

Defines the maximum size or complexity of the game.

Examples:

* One screen only.
* One core mechanic.
* One enemy type.
* No more than three levels.
* No more than five minutes per playthrough.
* No dialogue.
* No inventory.
* No permanent progression.

#### Interaction

Defines how the player controls or interacts with the game.

Examples:

* One input only.
* Two inputs maximum.
* Mouse only.
* Keyboard only.
* No direct movement control.
* Hold and release.
* The same input performs multiple actions.

#### Visuals

Defines limitations on the presentation or production of artwork.

Examples:

* Monochrome palette.
* Three colours maximum.
* Geometric shapes only.
* One shape only.
* Silhouettes only.
* No animation.
* Sixteen-pixel tiles.
* All artwork must be created during the challenge.

#### Game structure

Defines the broad structure of the play experience without prescribing a complete concept.

Examples:

* High-score game.
* Survive as long as possible.
* Reach an exit.
* Protect something.
* Maintain a balance.
* Collect and return.
* Repeat a short time loop.
* Clear one screen at a time.

### Optional categories

These add direction or difficulty but should not be required for every challenge.

#### Theme

Provides an interpretive subject rather than a concrete feature.

Examples:

* Isolation.
* Growth.
* Decay.
* Sacrifice.
* Obsession.
* Lost and found.
* Unintended consequences.
* Something out of place.

#### Design lens

Changes how the developer approaches the other constraints.

Examples:

* Subvert expectations.
* Reward experimentation.
* Make failure useful.
* Redefine winning.
* Teach without written instructions.
* Make the mechanic express the theme.
* Give an ordinary object unusual importance.
* Make the player reconsider an earlier assumption.

#### Audio

Constrains the sound design.

Examples:

* No music.
* One looping sound.
* Five sound effects maximum.
* Every action produces a sound.
* The game must remain understandable on mute.
* Sound communicates information not shown visually.

#### Technology

Defines an implementation constraint.

Examples:

* Runs in a browser.
* Use Godot.
* Use a new engine.
* Use no third-party assets.
* Use no third-party plugins.
* Text output only.
* Keep the build below a defined size.

Technology cards should be optional because learning an unfamiliar tool can dramatically increase the real scope of a project.

#### Time

Defines the available development budget.

Time should preferably represent **total focused working time**, optionally combined with a calendar deadline.

Examples:

* Two working hours.
* Six working hours.
* Twelve working hours.
* One working day.
* One weekend.
* Ten working hours completed within seven calendar days.

A user should be able to pause the timer for sleep, employment, family responsibilities, and unrelated interruptions.

## Challenge Modes

The first version should support a small number of understandable draw modes.

### Tiny Challenge

Designed for finishing a complete game quickly.

Draw:

* one Scope card;
* one Interaction card;
* one Visual card;
* one Time card.

Optional:

* one Theme card.

### Standard Challenge

Designed for a short solo game jam.

Draw:

* one Scope card;
* one Interaction card;
* one Visual card;
* one Game Structure card;
* one Theme card;
* one Time card.

### Focus Challenge

Designed to practise a particular skill.

The user fixes one choice, such as Godot, pixel art, sound design, or one-button interaction, and draws cards from the remaining categories.

### Chaos Challenge

Designed for experimentation rather than reliable completion.

Draw additional cards or use harder constraints.

This mode should be clearly separated from the default experience. JamCards should normally help users reduce scope, not create impossible combinations.

### Custom Draw

The user chooses which categories to include and how many cards to draw.

## Difficulty

Difficulty should not simply mean drawing more cards.

A challenge can become difficult in several different ways:

* **Technical difficulty:** unfamiliar technology or complex implementation.
* **Production difficulty:** more artwork, animation, audio, or content.
* **Design difficulty:** unusual or abstract constraints that are hard to reconcile.
* **Time pressure:** a smaller working-time allowance.
* **Constraint pressure:** limitations that significantly restrict possible solutions.

Each card may eventually contain metadata such as:

```json
{
  "id": "interaction-two-inputs",
  "category": "interaction",
  "title": "Two inputs maximum",
  "description": "The complete game may use no more than two distinct player inputs.",
  "difficulty": "easy",
  "impact": "medium",
  "tags": ["controls", "scope-friendly", "beginner"],
  "conflictsWith": []
}
```

The first version does not need an advanced balancing algorithm. It only needs a simple difficulty label and carefully curated cards.

## Scope Budget

A future version may include a scope-budget system.

The developer receives a limited number of scope points. Features consume those points.

Example costs:

* second player ability;
* additional enemy type;
* boss encounter;
* inventory;
* dialogue system;
* procedural generation;
* online leaderboard;
* permanent progression;
* save system;
* level editor.

This would help communicate an important principle:

> Every feature has a cost, even when it sounds small.

This system is not part of the first MVP.

## MVP

The initial version should be deliberately small.

It must allow a user to:

1. Visit the website.
2. Select a challenge mode.
3. Generate a set of cards.
4. Read each card clearly.
5. Reroll the complete challenge.
6. Reroll an individual card.
7. Lock a card while rerolling others.
8. Copy the generated challenge as text.
9. Let visitors view the current challenge without creating an account.
10. Let the owner sign in to deal, lock, re-deal, and finalise cards.
11. Save the current challenge in proper persistent storage so it can be revisited across devices.

The MVP should include:

* a curated local card dataset;
* approximately four to six core categories;
* approximately ten to twenty cards per included category;
* a simple challenge generator;
* clear card presentation;
* responsive desktop and mobile layouts;
* database persistence for the current challenge;
* owner authentication for write access;
* public read-only challenge viewing;
* no public user profiles;
* no community submissions;
* no analytics dashboard;
* no payment system;
* no social network;
* no AI-generated challenges;
* no custom backend unless a real requirement emerges.

The saved current challenge is part of the MVP because it supports accountability and sharing: the owner can return to the same constraints from any device, and visitors can see the current challenge from a public read-only link. Browser local storage is acceptable only as a temporary prototype mechanism. Version 0.1 should use proper persistent storage.

## Recommended Initial Technology

The recommended default implementation is:

* Next.js;
* TypeScript;
* React;
* plain CSS in `src/app/globals.css` for v0.1;
* card data stored in version-controlled JSON or TypeScript files;
* Supabase Auth for owner sign-in;
* Supabase Postgres for the current challenge state;
* Row Level Security for owner-only writes and public read-only access;
* local React state for in-progress dealing interactions;
* static or serverless deployment.

The architecture should remain simple enough that the content and rules can later be moved into a different frontend without major difficulty.

A custom backend is unnecessary for the first version. Supabase plus Next.js server actions or route handlers should be enough for owner authentication, persistence, and public read-only sharing.

Next.js and React are suitable for the initial product because JamCards is a website with tactile card interactions, not a real-time game. Decks, hands, flips, locks, rerolls, and small transitions can be implemented with standard web UI techniques. A game engine such as Unity, Godot, or Phaser should not be introduced unless the site itself becomes a game-like simulation that needs a game loop.

Animation should be layered in progressively. The first implementation should work without animation, then add card-like layout and small CSS transitions. A dedicated animation library should only be considered if simple CSS becomes awkward.

### Styling Approach for Version 0.1

Use plain CSS with custom properties and ordinary class names for the first version. The current UI is small enough that Tailwind CSS, a component library, or a CSS-in-JS solution would add more setup than value.

The styling approach should be:

* global design tokens in `src/app/globals.css`;
* simple semantic class names for page sections, cards, buttons, and controls;
* responsive layout with standard CSS features such as `grid`, `flex`, `clamp`, and media queries;
* visible `:focus-visible` states for keyboard users;
* small CSS transitions only where they improve the card/deck feeling;
* no animation requirement for understanding or using the interface.

If styles become difficult to keep organized, introduce CSS Modules for component-specific styles before adding a larger styling dependency.

## Suggested Data Model

Each card should include:

* stable ID;
* category;
* short title;
* concise description;
* difficulty;
* optional tags;
* optional incompatibilities;
* enabled status.

Example:

```ts
export type CardDifficulty = "easy" | "medium" | "hard";

export type CardCategory =
  | "scope"
  | "interaction"
  | "visual"
  | "structure"
  | "theme"
  | "design-lens"
  | "audio"
  | "technology"
  | "time";

export interface JamCard {
  id: string;
  category: CardCategory;
  title: string;
  description: string;
  difficulty: CardDifficulty;
  tags?: string[];
  conflictsWith?: string[];
  enabled: boolean;
}
```

Challenge modes should be data-driven rather than hard-coded throughout the interface.

```ts
export interface ChallengeMode {
  id: string;
  name: string;
  description: string;
  draws: Array<{
    category: CardCategory;
    count: number;
    allowedDifficulties?: CardDifficulty[];
  }>;
}
```

## Design Principles

### Completion over possibility

The product should help users finish something, not expose them to every conceivable option.

### One card, one idea

Each card must contain one clear constraint.

### Constraints must be actionable

A developer should understand how a card changes the project.

### Scope cards should remove work

The strongest scope cards prohibit or cap features.

### Randomness with limited agency

Users may reroll, but the interface should not encourage endless rerolling in search of a perfect result.

### Clear defaults

A user should be able to generate a sensible challenge without configuring the system.

### Progressive disclosure

Advanced controls should not overwhelm first-time users.

### Public read, owner write

Visitors should be able to view the current challenge without an account. The owner should sign in before dealing, locking, re-dealing, or finalising cards.

### The product should follow its own advice

JamCards must begin as a small, finishable project.

## User Experience

The first visit should quickly communicate:

> Draw a small set of constraints. Make a small game. Finish it.

The primary action should be obvious:

> Generate a challenge

The current card draw should be the first major thing on the page. Explanatory text can sit below it. The page should feel shareable, so a visitor immediately sees what challenge is currently being worked on.

Each card should display:

* category;
* constraint title;
* short explanation;
* difficulty indicator;
* lock action;
* re-deal action.

The page should also provide:

* re-deal unlocked cards;
* copy challenge text or public URL;
* finalise or lock in the current challenge;
* begin again;
* optional draw-mode selection.

The interface should feel playful, tactile, and game-like. The ideal feeling is drawing from a deck and arranging a small hand of cards on a table, not filling out a productivity form. Cards should be dealt face down, flip over one at a time, move to a discard pile when re-dealt, and give satisfying feedback when the challenge is finalised. This visual direction should not compromise accessibility, mobile usability, or the ability to use the site with reduced motion.

## Possible Visual Direction

JamCards may use the visual language of:

* playing cards;
* tabletop game components;
* arcade cabinets;
* game jam posters;
* index cards;
* developer notebooks.

The design should feel creative and approachable rather than like enterprise project-management software.

Visual polish should not delay the functional MVP.

## Initial Validation

JamCards should first be tested privately.

The creator should use it to produce several small games and record:

* which cards inspired useful ideas;
* which cards felt vague;
* which combinations became contradictory;
* how many cards felt manageable;
* whether the project was completed;
* estimated time versus actual time;
* which unplanned features were added;
* whether the challenge reduced decision fatigue;
* whether the user wanted to reroll excessively.

A simple post-project reflection could ask:

1. Did I finish the game?
2. How long did I expect it to take?
3. How long did it actually take?
4. Which card helped the most?
5. Which card caused unnecessary difficulty?
6. What features did I add outside the brief?
7. What should change before the next draw?

## Definition of Done for Version 0.1

Version 0.1 is complete when:

* the site can generate a Tiny Challenge;
* the challenge contains one card from each configured category;
* individual cards can be locked and rerolled;
* the complete challenge can be rerolled;
* challenge text can be copied;
* the current challenge persists in a database and works across desktop, phone, and tablet;
* visitors can view the current challenge from a public read-only link;
* only the owner can deal, lock, re-deal, or finalise cards;
* the layout works on desktop and mobile;
* the dataset contains enough curated cards to test repeated use;
* the site can be deployed publicly;
* the creator has used it to begin at least one game project.

It is not necessary for Version 0.1 to include every planned category or mode.

## Development Phases

### Phase 1: Functional prototype

* Create the project.
* Define the card and challenge-mode models.
* Add a small seed dataset.
* Implement random card selection.
* Display generated cards.
* Add reroll and lock behaviour.
* Add copy-to-clipboard support.
* Persist the current challenge in a database.
* Add owner sign-in and public read-only viewing.

### Phase 2: Personal playtesting

* Use JamCards for real game projects.
* Record problems and useful combinations.
* Rewrite unclear cards.
* Remove frustrating cards.
* Adjust draw rules.
* Add cards only when a real gap is observed.

### Phase 3: Public MVP

* Improve responsive layout.
* Add concise onboarding.
* Add a small set of challenge modes.
* Expand and edit the card library.
* Refine the card/deck visual treatment with face-down dealing, reveal, discard, and finalise feedback.
* Deploy the site.
* Publish an article explaining why the project exists.

### Phase 4: Possible later features

Only consider these after real usage demonstrates a need:

* custom decks;
* shareable challenge URLs;
* seeded challenges;
* printable decks;
* project reflection logs;
* database-backed saved challenges;
* cross-device challenge access;
* scope-budget mode;
* community-created cards;
* weekly challenges;
* accounts;
* challenge history;
* public game submissions;
* public profiles and portfolio pages;
* user voting on whether a game satisfies its cards;
* hosted JamCards events;
* achievements and user levels;
* social media integrations;
* modifier cards;
* monetary rewards, bounties, or fundraising.

## Non-Goals

JamCards is not initially:

* a complete game-design curriculum;
* a project-management platform;
* a social network;
* an AI game-idea generator;
* a commercial marketplace;
* a bounty or fundraising platform;
* a community voting platform;
* a game engine;
* a replacement for game jams;
* a guarantee that every generated combination will produce a good game.

Long-term platform ideas such as portfolios, public challenge histories, event hosting, achievements, voting, social integrations, modifier-card systems, user levels, and monetary rewards should be treated as separate product phases. They should not be built until the private MVP demonstrates that drawing and committing to constraints helps the creator finish games.

## Project Philosophy

JamCards should be built iteratively from real use.

The first version is not required to prove that the concept can become a large platform.

The core product assumption is already accepted: constraint cards help create finishable briefs. The immediate goal is to make JamCards a satisfying, persistent, shareable home for the current challenge. Larger community and platform features should still grow from evidence rather than speculation.
