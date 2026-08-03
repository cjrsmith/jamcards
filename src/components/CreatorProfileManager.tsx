"use client";

import { LoadingLink as Link } from "@/components/LoadingLink";
import { useState, useTransition } from "react";
import {
  saveCreatorProfile,
  setCreatorProfilePublished,
} from "@/app/creator-actions";
import { useConfirmationDialog } from "@/components/ConfirmationDialogProvider";
import { RequiredFieldNote, RequiredMark } from "@/components/RequiredField";
import type { CreatorProfile, CreatorProfileErrors } from "@/lib/creatorProfile";

export function CreatorProfileManager({ initialProfile }: { initialProfile: CreatorProfile | null }) {
  const [profile, setProfile] = useState(initialProfile);
  const [handle, setHandle] = useState(initialProfile?.handle ?? "");
  const [displayName, setDisplayName] = useState(initialProfile?.displayName ?? "");
  const [bio, setBio] = useState(initialProfile?.bio ?? "");
  const [errors, setErrors] = useState<CreatorProfileErrors>({});
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const confirmAction = useConfirmationDialog();
  const publicationIntent = Boolean(profile?.publishedAt && !profile.unpublishedAt);
  const blocked = profile?.moderationStatus === "blocked";
  const effectivelyPublished = publicationIntent && !blocked;
  const dirty = Boolean(profile) && (
    handle.trim().toLowerCase() !== profile!.handle ||
    displayName.trim() !== profile!.displayName ||
    bio.trim() !== profile!.bio
  );

  function saveProfile() {
    startTransition(async () => {
      const result = await saveCreatorProfile({ handle, displayName, bio });
      setErrors(result.errors);
      setMessage(result.message);

      if (result.ok) {
        setProfile(result.profile);
        setHandle(result.profile.handle);
        setDisplayName(result.profile.displayName);
        setBio(result.profile.bio);
      }
    });
  }

  async function changePublication(nextPublished: boolean) {
    if (!nextPublished && !await confirmAction({
      title: "Unpublish your profile?",
      message: "Your profile and public Shelf will disappear, but listed Jams and direct links will remain public.",
      confirmLabel: "Unpublish profile",
      variant: "destructive",
    })) {
      return;
    }

    startTransition(async () => {
      const result = await setCreatorProfilePublished(nextPublished);
      setErrors(result.errors);
      setMessage(result.message);

      if (result.ok) {
        setProfile(result.profile);
        setHandle(result.profile.handle);
        setDisplayName(result.profile.displayName);
        setBio(result.profile.bio);
      }
    });
  }

  return (
    <div className="owner-profile-layout">
      <form className="creator-profile-form" action={saveProfile} noValidate>
        <header>
          <p className="stage-kicker">Profile details</p>
          <h2>Your nameplate.</h2>
        </header>

        {errors.form ? <p className="form-error-summary" role="alert">{errors.form}</p> : null}
        <RequiredFieldNote />

        <label className="submission-field" htmlFor="creator-display-name">
          <span>Display name <RequiredMark /></span>
          <input
            id="creator-display-name"
            value={displayName}
            maxLength={60}
            aria-invalid={Boolean(errors.displayName)}
            aria-describedby={`creator-display-name-help${errors.displayName ? " creator-display-name-error" : ""}`}
            required
            disabled={isPending}
            onChange={(event) => setDisplayName(event.target.value)}
          />
          <small id="creator-display-name-help">Shown beside your listed work.</small>
          {errors.displayName ? <small className="field-error" id="creator-display-name-error">{errors.displayName}</small> : null}
        </label>

        <label className="submission-field" htmlFor="creator-handle">
          <span>Handle <RequiredMark /></span>
          <span className="creator-handle-input">
            <small>/creator/</small>
            <input
              id="creator-handle"
              value={handle}
              maxLength={30}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={Boolean(errors.handle)}
              aria-describedby={`creator-handle-help${errors.handle ? " creator-handle-error" : ""}`}
              required
              disabled={isPending || Boolean(profile?.handleLocked)}
              onChange={(event) => setHandle(event.target.value)}
            />
          </span>
          <small id="creator-handle-help">
            {profile?.handleLocked
              ? "Locked after first publication so public links stay stable."
              : "Use 3-30 lowercase letters, numbers, or single hyphens."}
          </small>
          {errors.handle ? <small className="field-error" id="creator-handle-error">{errors.handle}</small> : null}
        </label>

        <label className="submission-field" htmlFor="creator-bio">
          <span>Short bio</span>
          <textarea
            id="creator-bio"
            rows={5}
            value={bio}
            maxLength={280}
            aria-invalid={Boolean(errors.bio)}
            aria-describedby={`creator-bio-help${errors.bio ? " creator-bio-error" : ""}`}
            disabled={isPending}
            onChange={(event) => setBio(event.target.value)}
          />
          <small id="creator-bio-help">Plain text, {bio.length}/280 characters.</small>
          {errors.bio ? <small className="field-error" id="creator-bio-error">{errors.bio}</small> : null}
        </label>

        <button className="primary-action" type="submit" disabled={isPending}>
          {isPending ? "Saving..." : "Save profile"}
        </button>
      </form>

      <aside className="creator-publication-panel" aria-labelledby="publication-title">
        <p className="stage-kicker">{blocked && publicationIntent ? "Unavailable" : publicationIntent ? "Published" : "Not published"}</p>
        <h2 id="publication-title">
          {blocked && publicationIntent ? "Hidden by moderation." : publicationIntent ? "Your work has a maker." : "Publish when ready."}
        </h2>
        <p>
          {blocked && publicationIntent
            ? "Your profile and creator bylines are not publicly visible. You can still revoke publication."
            : publicationIntent
              ? "Your profile, public Shelf, and creator bylines are visible for Jams you list in Jamverse."
              : "Only you can see these details. Listed Jams remain public without your name or handle."}
        </p>

        {effectivelyPublished && profile ? (
          <p className="creator-public-url">jamcards.app/creator/<strong>{profile.handle}</strong></p>
        ) : null}

        <div className="creator-publication-actions">
          {effectivelyPublished && profile ? (
            <Link className="secondary-action" href={`/creator/${profile.handle}`}>View public profile</Link>
          ) : null}
          <button
            className={publicationIntent ? "text-action text-action-danger" : "primary-action"}
            type="button"
            disabled={isPending || !profile || (!publicationIntent && (blocked || dirty))}
            onClick={() => changePublication(!publicationIntent)}
          >
            {publicationIntent ? "Unpublish profile" : "Publish profile"}
          </button>
        </div>

        {blocked ? <p className="field-error">This profile cannot currently be published.</p> : null}
        {!publicationIntent && dirty ? <p className="creator-dirty-note">Save profile changes before publishing.</p> : null}
        <p className="creator-publication-note">
          Publishing never lists a private Jam. Unpublishing does not remove existing Jam or Game links.
        </p>
      </aside>

      <p className="owner-profile-message" role="status" aria-live="polite">
        {message}
      </p>
    </div>
  );
}
