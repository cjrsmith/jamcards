"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  archiveCurrentChallenge,
  dealJam,
  dealReplacementCard,
  discardChallengeCard,
  finaliseCurrentChallenge,
  revealAllChallengeCards,
  revealChallengeCard,
  saveChallengeTimer,
} from "@/app/challenge-actions";
import { CategoryDeck } from "@/components/CategoryDeck";
import { useConfirmationDialog } from "@/components/ConfirmationDialogProvider";
import { ConcoctSetup } from "@/components/ConcoctSetup";
import { GameSubmissionGate } from "@/components/GameSubmissionGate";
import { JamFlipClock } from "@/components/JamFlipClock";
import { JamParticipationControl } from "@/components/JamParticipationControl";
import { JamverseListingControl } from "@/components/JamverseListingControl";
import { LoadingLink } from "@/components/LoadingLink";
import { useNavigationLoading } from "@/components/NavigationLoadingProvider";
import { PhysicalJamCard } from "@/components/PhysicalJamCard";
import { RequiredFieldNote, RequiredMark } from "@/components/RequiredField";

import { categoryLabels } from "@/data/cardCategories";
import { defaultRecipe, getRecipeById } from "@/data/recipes";
import { getChallengeSlotCategories, hasRemainingNonTimeCard } from "@/lib/challenge";
import type { ParticipationContext } from "@/lib/jamAttempts";
import type { ChallengeTimer } from "@/lib/challengeTimer";
import { getGameSubmissionState, shouldAutoPromptForGame } from "@/lib/gameSubmission";
import type {
  ChallengeCardSlot,
  ChallengeStatus,
  DiscardedChallengeCard,
} from "@/types";

type JamMutationResult = Awaited<ReturnType<typeof dealJam>>;

interface JamCardsTableProps {
  initialSlots: ChallengeCardSlot[];
  initialDiscardedCards: DiscardedChallengeCard[];
  canEdit: boolean;
  publicSlug: string | null;
  initialTimer: ChallengeTimer | null;
  initialStatus: ChallengeStatus | null;
  initialDiscardsRemaining: number;
  initialVersion: number;
  initialNow: string;
  initialTitle: string | null;
  initialRecipeId: string | null;
  initialSubmissionsCloseAtDeadline: boolean;
  isOwner: boolean;
  submissionPrompt: {
    challengeId: string;
    jamSlug: string;
    jamTitle: string;
    status: string;
    timer: ChallengeTimer | null;
    submissionsCloseAtDeadline: boolean;
    submissionPolicyConfigured: boolean;
    minimumCompletedOn: string;
  } | null;
  dismissalScope: string;
  jamverseListing: { challengeId: string; isListed: boolean } | null;
  participationContext: ParticipationContext | null;
  view: "home" | "concoct" | "public";
  afterStage?: ReactNode;
}

export function JamCardsTable({
  initialSlots,
  initialDiscardedCards,
  canEdit,
  publicSlug: initialPublicSlug,
  initialTimer,
  initialStatus,
  initialDiscardsRemaining,
  initialVersion,
  initialNow,
  initialTitle,
  initialRecipeId,
  initialSubmissionsCloseAtDeadline,
  isOwner,
  submissionPrompt,
  dismissalScope,
  jamverseListing,
  participationContext,
  view,
  afterStage,
}: JamCardsTableProps) {
  const [slots, setSlots] = useState(initialSlots);
  const [discardedCards, setDiscardedCards] = useState(initialDiscardedCards);
  const [challengeTimer, setChallengeTimer] = useState(initialTimer);
  const [challengeStatus, setChallengeStatus] = useState<ChallengeStatus | null>(initialStatus);
  const [discardsRemaining, setDiscardsRemaining] = useState(initialDiscardsRemaining);
  const [publicSlug, setPublicSlug] = useState(initialPublicSlug);
  const [jamVersion, setJamVersion] = useState(initialVersion);
  const [jamTitle, setJamTitle] = useState(initialTitle ?? defaultRecipe.name);
  const [recipeId, setRecipeId] = useState(initialRecipeId ?? defaultRecipe.id);
  const [selectedPosition, setSelectedPosition] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [publishToJamverse, setPublishToJamverse] = useState(false);
  const [submissionsCloseAtDeadline, setSubmissionsCloseAtDeadline] = useState(initialSubmissionsCloseAtDeadline);
  const [scheduledStartInput, setScheduledStartInput] = useState("");
  const [now, setNow] = useState(() => new Date(initialNow));
  const [isPending, startTransition] = useTransition();
  const revealRefreshAttempts = useRef<Record<string, number>>({});
  const router = useRouter();
  const confirmAction = useConfirmationDialog();
  const { hideLoading, showLoading } = useNavigationLoading();

  useEffect(() => {
    const serverStart = new Date(initialNow).getTime();
    const clientStart = window.performance.now();
    setNow(new Date(serverStart));
    const intervalId = window.setInterval(() => {
      setNow(new Date(serverStart + window.performance.now() - clientStart));
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [initialNow]);

  useEffect(() => {
    function refreshAfterResume() {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }

    document.addEventListener("visibilitychange", refreshAfterResume);
    window.addEventListener("pageshow", refreshAfterResume);
    return () => {
      document.removeEventListener("visibilitychange", refreshAfterResume);
      window.removeEventListener("pageshow", refreshAfterResume);
    };
  }, [router]);

  useEffect(() => {
    setSlots(initialSlots);
    setDiscardedCards(initialDiscardedCards);
    setChallengeTimer(initialTimer);
    setChallengeStatus(initialStatus);
    setDiscardsRemaining(initialDiscardsRemaining);
    setPublicSlug(initialPublicSlug);
    setJamVersion(initialVersion);
    setJamTitle(initialTitle ?? defaultRecipe.name);
    setRecipeId(initialRecipeId ?? defaultRecipe.id);
    setSubmissionsCloseAtDeadline(initialSubmissionsCloseAtDeadline);
  }, [
    initialDiscardedCards,
    initialDiscardsRemaining,
    initialPublicSlug,
    initialSlots,
    initialStatus,
    initialTimer,
    initialVersion,
    initialTitle,
    initialRecipeId,
    initialSubmissionsCloseAtDeadline,
  ]);

  useEffect(() => {
    setPublishToJamverse(false);
  }, [initialPublicSlug]);

  useEffect(() => {
    setScheduledStartInput(
      challengeTimer ? toDateTimeLocal(challengeTimer.startsAt) : "",
    );
  }, [challengeTimer]);

  useEffect(() => {
    if (!challengeTimer || !publicSlug || !slots.some((slot) => slot.concealed)) {
      return;
    }

    const refreshKey = `${publicSlug}:${jamVersion}:${challengeTimer.startsAt}`;
    let timeoutId: number | undefined;
    let cancelled = false;

    function refreshAtStart() {
      if (cancelled) {
        return;
      }

      const remaining = new Date(challengeTimer!.startsAt).getTime() - Date.now();

      if (remaining > 0) {
        timeoutId = window.setTimeout(refreshAtStart, Math.min(remaining + 250, 2_147_000_000));
        return;
      }

      const attempts = revealRefreshAttempts.current[refreshKey] ?? 0;

      if (attempts >= 6) {
        return;
      }

      timeoutId = window.setTimeout(() => {
        revealRefreshAttempts.current[refreshKey] = attempts + 1;
        router.refresh();
      }, attempts === 0 ? 0 : 5000);
    }

    refreshAtStart();

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [challengeTimer, jamVersion, publicSlug, router, slots]);

  const hasJam = slots.length > 0;
  const canMutate = canEdit && hasJam && challengeStatus === "current";
  const startsAt = challengeTimer ? new Date(challengeTimer.startsAt) : null;
  const forceReveal =
    challengeStatus === "finalised" &&
    (!startsAt || now >= startsAt);
  const hasHiddenCards = slots.some((slot) => slot.card && !slot.revealed);
  const canStartJam = hasRemainingNonTimeCard(slots);
  const timeSlot = slots.find((slot) => slot.category === "time");
  const activeRecipe = getRecipeById(recipeId) ?? defaultRecipe;
  const categories = hasJam
    ? slots.map((slot) => slot.category)
    : getChallengeSlotCategories(activeRecipe);
  const jamState = getJamState(challengeStatus, challengeTimer, now);
  const submissionState = submissionPrompt
    ? getGameSubmissionState(
        submissionPrompt.status,
        submissionPrompt.timer,
        submissionPrompt.submissionsCloseAtDeadline,
        submissionPrompt.submissionPolicyConfigured,
        false,
        now,
      )
    : "closed";
  const automaticSubmissionPrompt = submissionPrompt
    ? shouldAutoPromptForGame(
        submissionState,
        submissionPrompt.timer,
        submissionPrompt.submissionsCloseAtDeadline,
        now,
      )
    : false;

  function performMutation(
    mutation: () => Promise<JamMutationResult>,
    clearSelection = true,
    onSuccess?: (result: Extract<JamMutationResult, { ok: true }>) => void,
    pendingLabel?: string,
    keepLoadingOnSuccess = false,
  ) {
    if (pendingLabel) {
      showLoading(pendingLabel);
    }

    startTransition(async () => {
      let succeeded = false;

      try {
        const result = await mutation();

        if (result.ok && result.slots && result.discardedCards && result.status && result.slug !== null && result.version !== null && result.discardsRemaining !== null) {
          setSlots(result.slots);
          setDiscardedCards(result.discardedCards);
          setDiscardsRemaining(result.discardsRemaining);
          setChallengeTimer(result.timer);
          setChallengeStatus(result.status);
          setPublicSlug(result.slug);
          setJamVersion(result.version);
          setJamTitle(result.title);
          setRecipeId(result.recipeId);
          setSubmissionsCloseAtDeadline(result.submissionsCloseAtDeadline);

          if (clearSelection) {
            setSelectedPosition(null);
          }

          onSuccess?.(result);
          succeeded = true;
        }

        setStatusMessage(result.message);
      } catch {
        setStatusMessage("The Jam could not be updated. Please try again.");
      } finally {
        if (pendingLabel && (!succeeded || !keepLoadingOnSuccess)) {
          hideLoading();
        }
      }
    });
  }

  function setTimerStart() {
    const localStart = new Date(scheduledStartInput);

    if (!scheduledStartInput || Number.isNaN(localStart.getTime())) {
      setStatusMessage("Choose a valid start date and time.");
      return;
    }

    performMutation(() => saveChallengeTimer(localStart.toISOString(), jamVersion));
  }

  function selectCard(position: number) {
    if (!canMutate) {
      return;
    }

    setSelectedPosition((current) => (current === position ? null : position));
  }

  function dealFromDeck(position: number) {
    performMutation(
      () => dealReplacementCard(position, jamVersion),
      true,
      () => window.requestAnimationFrame(() => {
        document.getElementById(`card-trigger-${position}`)?.focus();
      }),
      "Dealing...",
    );
  }

  async function lockInJam() {
    if (!canStartJam) {
      setStatusMessage("Deal at least one non-Time replacement before starting this Jam.");
      return;
    }

    const verb = challengeTimer && new Date(challengeTimer.startsAt) > new Date()
      ? "Schedule"
      : "Start";
    const directoryNotice = publishToJamverse
      ? " It and any game you publish for it will be discoverable in Jamverse."
      : " It will remain available by direct link only.";
    const submissionNotice = !timeSlot?.card
      ? " This untimed Jam will keep Game submissions and edits open."
      : submissionsCloseAtDeadline
        ? " Game submissions and edits will close when the timer expires."
        : " Game submissions and edits will remain open after the timer expires.";
    const confirmed = await confirmAction({
      title: `${verb} this Jam?`,
      message: `Its cards and submission policy cannot be changed afterward.${submissionNotice}${directoryNotice}`,
      confirmLabel: `${verb} Jam`,
      variant: "destructive",
    });
    if (!confirmed) {
      return;
    }

    performMutation(
      () => finaliseCurrentChallenge(jamVersion, publishToJamverse, Boolean(timeSlot?.card && submissionsCloseAtDeadline)),
      true,
      (result) => router.push(`/jam/${result.slug}`),
      verb === "Schedule" ? "Scheduling..." : "Starting...",
      true,
    );
  }

  async function copyJam() {
    const lines = slots.map((slot) => {
      const label = categoryLabels[slot.category];

      if (slot.concealed) {
        return `${label}: Face down`;
      }

      if (!slot.card) {
        return `${label}: No card`;
      }

      if (!slot.revealed && !forceReveal) {
        return `${label}: Face down`;
      }

      return `${label}: ${slot.card.title} - ${slot.card.description}`;
    });

    try {
      await window.navigator.clipboard.writeText([jamTitle, `Recipe: ${activeRecipe.name}`, "", ...lines].join("\n"));
      setStatusMessage("Jam copied.");
    } catch {
      setStatusMessage("Copy failed. Copy the cards manually.");
    }
  }

  async function copyPublicLink() {
    if (!publicSlug) {
      return;
    }

    try {
      await window.navigator.clipboard.writeText(`${window.location.origin}/jam/${publicSlug}`);
      setStatusMessage("Public Jam link copied.");
    } catch {
      setStatusMessage("Copy failed. Copy the page URL manually.");
    }
  }

  if (!hasJam) {
    return (
      <main id="main-content" className="jam-screen jam-screen-empty">
        <section className="empty-jam-stage" aria-labelledby="empty-jam-title">
          <p className="stage-kicker">{view === "concoct" ? "Concoct" : "JamCards"}</p>
          <h1 id="empty-jam-title" tabIndex={-1}>
            {view === "concoct" ? "Concoct a Jam" : "No Jam is active."}
          </h1>
          {view === "concoct" ? (
            <ConcoctSetup
              disabled={isPending}
              onDeal={(selectedRecipeId, title) =>
                performMutation(
                  () => dealJam(selectedRecipeId, title),
                  true,
                  () => {
                    setPublishToJamverse(false);
                    setSubmissionsCloseAtDeadline(false);
                    window.requestAnimationFrame(() => {
                      document.getElementById("jam-title")?.focus();
                    });
                  },
                  "Dealing...",
                )
              }
            />
          ) : (
            <LoadingLink className="primary-action" href="/concoct">
              Concoct a Jam
            </LoadingLink>
          )}
        </section>
        <p className="jam-message" role="status" aria-live="polite">
          {isPending ? "Dealing Jam..." : statusMessage}
        </p>
      </main>
    );
  }

  return (
    <main id="main-content" className={`jam-screen jam-screen-${view}`}>
      <section className="jam-stage" aria-labelledby="jam-title">
        <header className="jam-heading">
          <p className="stage-kicker">{jamState}</p>
          <h1 id="jam-title" tabIndex={-1}>{jamTitle}</h1>
          <div className="recipe-stamp">
            <span>Recipe · {activeRecipe.name}</span>
            <span>{categories.map((category) => categoryLabels[category]).join(" · ")}</span>
          </div>
        </header>

        {challengeTimer ? <JamFlipClock timer={challengeTimer} now={now} /> : null}
        {challengeStatus === "finalised" ? (
          <p className="submission-policy-note">
            {!challengeTimer
              ? "This untimed Jam keeps Game submissions and edits open."
              : submissionsCloseAtDeadline
                ? "Game submissions and edits close when the timer expires."
                : "Game submissions and edits stay open after the deadline."}
          </p>
        ) : null}

        <ol className="jam-hand" aria-label="Jam cards">
          {slots.map((slot) => (
            <PhysicalJamCard
              key={slot.position}
              slot={slot}
              selected={selectedPosition === slot.position}
              selectable={canMutate && Boolean(slot.card || slot.concealed)}
              forceReveal={forceReveal}
              onSelect={selectCard}
            >
              {slot.card && !slot.revealed ? (
                <button
                  className="tray-action"
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    performMutation(
                      () => revealChallengeCard(slot.position, jamVersion),
                      false,
                      () => window.requestAnimationFrame(() => {
                        document.getElementById(`card-trigger-${slot.position}`)?.focus();
                      }),
                    )
                  }
                >
                  Reveal
                </button>
              ) : null}
              {slot.card ? (
                <button
                  className="tray-action tray-action-danger"
                  type="button"
                  disabled={isPending || discardsRemaining <= 0}
                  onClick={() =>
                    performMutation(
                      () => discardChallengeCard(slot.position, jamVersion),
                      true,
                      () => window.requestAnimationFrame(() => {
                        document.getElementById(`deck-${slot.position}`)?.focus();
                      }),
                    )
                  }
                >
                  Discard · {discardsRemaining} left
                </button>
              ) : null}
            </PhysicalJamCard>
          ))}
        </ol>

        {canMutate ? (
          <div className="concoct-controls">
            <div className="hand-controls">
              <span>{discardsRemaining} discards left</span>
              {hasHiddenCards ? (
                <button
                  className="text-action"
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    performMutation(
                      () => revealAllChallengeCards(jamVersion),
                      true,
                      () => window.requestAnimationFrame(() => {
                        document.getElementById("card-trigger-0")?.focus();
                      }),
                    )
                  }
                >
                  Reveal all
                </button>
              ) : null}
            </div>

            {timeSlot?.card ? (
              <>
              <form className="schedule-form" action={setTimerStart}>
                <label htmlFor="startsAt">Start date and time <RequiredMark /></label>
                <RequiredFieldNote className="schedule-required-note" />
                <input
                  id="startsAt"
                  name="startsAt"
                  type="datetime-local"
                  required
                  value={scheduledStartInput}
                  disabled={isPending}
                  onChange={(event) => setScheduledStartInput(event.target.value)}
                />
                <button className="secondary-action" type="submit" disabled={isPending}>
                  {challengeTimer ? "Update start" : "Set start"}
                </button>
                {challengeTimer ? (
                  <button
                    className="text-action"
                    type="button"
                    disabled={isPending}
                    onClick={() => performMutation(() => saveChallengeTimer(null, jamVersion))}
                  >
                    Clear
                  </button>
                ) : null}
              </form>
              <label className="jamverse-consent submission-deadline-consent">
                <input
                  type="checkbox"
                  checked={submissionsCloseAtDeadline}
                  disabled={isPending}
                  onChange={(event) => setSubmissionsCloseAtDeadline(event.target.checked)}
                />
                <span>
                  <strong>Close Game submissions at the deadline</strong>
                  <small>Games can be added and edited while the Jam is active. When time expires, both actions close.</small>
                </span>
              </label>
              </>
            ) : null}

            <label className="jamverse-consent">
              <input
                type="checkbox"
                checked={publishToJamverse}
                disabled={isPending}
                onChange={(event) => setPublishToJamverse(event.target.checked)}
              />
              <span>
                <strong>List this Jam in Jamverse</strong>
                <small>Its cards, schedule, and any game you publish will enter the public directory. Direct links work either way.</small>
              </span>
            </label>

            <div className="commit-controls">
              <button
                className="primary-action"
                type="button"
                aria-describedby={!canStartJam ? "jam-start-requirement" : undefined}
                aria-disabled={!canStartJam}
                disabled={isPending}
                onClick={lockInJam}
              >
                {challengeTimer && new Date(challengeTimer.startsAt) > new Date()
                  ? "Schedule Jam"
                  : "Start Jam"}
              </button>
              <button
                className="text-action text-action-danger"
                type="button"
                disabled={isPending}
                onClick={() =>
                  performMutation(
                    () => archiveCurrentChallenge(jamVersion),
                    true,
                    () => {
                      setSlots([]);
                      setDiscardedCards([]);
                      setChallengeTimer(null);
                      setChallengeStatus(null);
                      setDiscardsRemaining(0);
                      setPublicSlug(null);
                      setJamVersion(0);
                      setJamTitle(defaultRecipe.name);
                      setRecipeId(defaultRecipe.id);
                      setPublishToJamverse(false);
                      setSubmissionsCloseAtDeadline(false);
                      window.requestAnimationFrame(() => {
                        document.getElementById("empty-jam-title")?.focus();
                      });
                    },
                  )
                }
              >
                Discard Jam
              </button>
            </div>
            {!canStartJam ? (
              <p className="commit-requirement" id="jam-start-requirement" role="status">
                Deal at least one non-Time replacement before starting this Jam.
              </p>
            ) : null}
          </div>
        ) : null}

        {isOwner && submissionPrompt ? (
          <div className="game-submission-gate">
            <GameSubmissionGate
              key={submissionPrompt.challengeId}
              challengeId={submissionPrompt.challengeId}
              jamSlug={submissionPrompt.jamSlug}
              jamTitle={submissionPrompt.jamTitle}
              eligible={submissionState === "open"}
              automatic={view === "home" && automaticSubmissionPrompt}
              dismissalScope={dismissalScope}
              minimumCompletedOn={submissionPrompt.minimumCompletedOn}
            />
          </div>
        ) : null}

        {participationContext && publicSlug ? (
          <JamParticipationControl slug={publicSlug} initialContext={participationContext} />
        ) : null}

        {jamverseListing ? (
          <JamverseListingControl
            key={jamverseListing.challengeId}
            challengeId={jamverseListing.challengeId}
            initialListed={jamverseListing.isListed}
            jamSlug={publicSlug ?? ""}
          />
        ) : null}

        <div className="jam-utilities">
          <button className="text-action" type="button" onClick={copyJam}>
            Copy Jam
          </button>
          {publicSlug ? (
            <button className="text-action" type="button" onClick={copyPublicLink}>
              Copy link
            </button>
          ) : null}
          {view === "home" && challengeStatus === "current" ? (
            <LoadingLink className="text-action" href="/concoct">
              Continue in Concoct
            </LoadingLink>
          ) : null}
          {view === "home" && challengeStatus === "finalised" && publicSlug ? (
            <LoadingLink className="text-action" href={`/jam/${publicSlug}`}>
              View Jam
            </LoadingLink>
          ) : null}
        </div>
      </section>

      {view === "concoct" && canMutate ? (
        <DeckDock categories={categories} slots={slots} disabled={isPending} onDeal={dealFromDeck} />
      ) : null}

      <p className="jam-message" role="status" aria-live="polite">
        {isPending ? "Saving..." : statusMessage}
      </p>

      <span className="discard-count" aria-hidden="true">
        {discardedCards.length > 0 ? `${discardedCards.length} discarded` : ""}
      </span>

      {afterStage}
    </main>
  );
}

function DeckDock({
  categories,
  slots,
  disabled,
  onDeal,
}: {
  categories: ChallengeCardSlot["category"][];
  slots: ChallengeCardSlot[];
  disabled: boolean;
  onDeal: (position: number) => void;
}) {
  return (
    <section className="deck-dock" aria-labelledby="deck-dock-title">
      <h2 id="deck-dock-title">Decks</h2>
      <ul className="deck-row">
        {categories.map((category, position) => {
          const slot = slots.find((candidate) => candidate.position === position);
          const enabled = !disabled && Boolean(slot && !slot.card && !slot.concealed);

          return (
            <CategoryDeck
              key={`${category}-${position}`}
              category={category}
              position={position}
              enabled={enabled}
              onDeal={() => onDeal(position)}
            />
          );
        })}
      </ul>
    </section>
  );
}

function getJamState(
  status: ChallengeStatus | null,
  timer: ChallengeTimer | null,
  now: Date,
) {
  if (status === "current") {
    return "Concocting";
  }

  if (status !== "finalised") {
    return "JamCards";
  }

  if (!timer) {
    return "Untimed Jam";
  }

  const currentTime = now;

  if (currentTime < new Date(timer.startsAt)) {
    return "Scheduled Jam";
  }

  if (currentTime >= new Date(timer.endsAt)) {
    return "Time expired";
  }

  return "Active Jam";
}

function toDateTimeLocal(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}
