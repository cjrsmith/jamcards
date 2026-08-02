"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { removeMyAccountAvatar, saveMyAccountAvatar } from "@/app/account/account-actions";
import { AccountAvatar } from "@/components/AccountAvatar";
import { ACCOUNT_AVATAR_BUCKET, accountInitials, inactiveAccountAvatarPath, squareCrop, validateAvatarDimensions, validateAvatarFile } from "@/lib/accountIdentity";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

interface AccountAvatarEditorProps {
  ownerId: string;
  displayName: string;
  initialCandidates: string[];
  initialHasCustomAvatar: boolean;
  initialCustomAvatarAvailable: boolean;
  providerAvatarAvailable: boolean;
  currentAvatarPath: string | null;
}

export function AccountAvatarEditor({ ownerId, displayName, initialCandidates, initialHasCustomAvatar, initialCustomAvatarAvailable, providerAvatarAvailable, currentAvatarPath }: AccountAvatarEditorProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const selectionGeneration = useRef(0);
  const [processed, setProcessed] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [hasCustom, setHasCustom] = useState(initialHasCustomAvatar);
  const [customCandidateAvailable, setCustomCandidateAvailable] = useState(initialCustomAvatarAvailable);
  const [activePath, setActivePath] = useState(currentAvatarPath);
  const [isProcessing, setIsProcessing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const providerCandidates = initialCustomAvatarAvailable ? initialCandidates.slice(1) : initialCandidates;
  const shownCandidates = preview ? [preview, ...providerCandidates] : customCandidateAvailable ? initialCandidates : providerCandidates;
  const busy = isProcessing || isPending;

  useEffect(() => setActivePath(currentAvatarPath), [currentAvatarPath]);
  useEffect(() => setCustomCandidateAvailable(initialCustomAvatarAvailable), [initialCustomAvatarAvailable]);
  useEffect(() => () => { if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => { selectionGeneration.current += 1; }, []);

  async function chooseFile(file: File | undefined) {
    const generation = ++selectionGeneration.current;
    setError("");
    setMessage("");
    setProcessed(null);
    setCustomCandidateAvailable(initialCustomAvatarAvailable);
    if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    setPreview(null);
    if (!file) { setIsProcessing(false); return; }
    const fileError = validateAvatarFile(file);
    if (fileError) { setError(fileError); setIsProcessing(false); return; }

    setIsProcessing(true);
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(file);
      if (generation !== selectionGeneration.current) return;
      const dimensionError = validateAvatarDimensions(bitmap.width, bitmap.height);
      if (dimensionError) { setError(dimensionError); return; }
      const crop = squareCrop(bitmap.width, bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = crop.targetSize;
      canvas.height = crop.targetSize;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable");
      context.drawImage(bitmap, crop.sourceX, crop.sourceY, crop.sourceSize, crop.sourceSize, 0, 0, crop.targetSize, crop.targetSize);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
      if (generation !== selectionGeneration.current) return;
      if (!blob || blob.type !== "image/webp" || validateAvatarFile(blob)) throw new Error("WebP processing failed");
      setProcessed(blob);
      setCustomCandidateAvailable(true);
      setPreview(URL.createObjectURL(blob));
      setMessage("Preview ready. Upload to use it across your private account chrome.");
    } catch {
      if (generation === selectionGeneration.current) setError("That image could not be processed. Choose another JPG, PNG, or WebP image.");
    } finally {
      bitmap?.close();
      if (generation === selectionGeneration.current) setIsProcessing(false);
    }
  }

  function upload() {
    if (!processed) { inputRef.current?.click(); return; }
    startTransition(async () => {
      setError("");
      setMessage("Uploading avatar...");
      try {
        const supabase = createSupabaseBrowserClient();
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError || !user || user.id !== ownerId) throw new Error("SESSION");
        const path = inactiveAccountAvatarPath(user.id, activePath);
        const { error: uploadError } = await supabase.storage.from(ACCOUNT_AVATAR_BUCKET).upload(path, processed, { upsert: true, contentType: "image/webp", cacheControl: "0" });
        if (uploadError) throw uploadError;
        const result = await saveMyAccountAvatar(path);
        if (!result.ok) { setError(result.message); setMessage(""); return; }
        setActivePath(result.path);
        setHasCustom(true);
        setProcessed(null);
        setMessage(result.message);
      } catch {
        setError("Your avatar could not be uploaded. Check your connection and try again.");
        setMessage("");
      }
    });
  }

  function remove() {
    startTransition(async () => {
      setError("");
      setMessage("Removing avatar...");
      try {
        const result = await removeMyAccountAvatar();
        if (!result.ok) { setError(result.message); setMessage(""); return; }
        selectionGeneration.current += 1;
        if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
        setPreview(null);
        setProcessed(null);
        setHasCustom(false);
        setCustomCandidateAvailable(false);
        setActivePath(null);
        setMessage(result.message);
        if (inputRef.current) inputRef.current.value = "";
      } catch {
        setError("Your avatar could not be removed. Check your connection and try again.");
        setMessage("");
      }
    });
  }

  return (
    <section className="account-avatar-card" aria-labelledby="account-avatar-title">
      <div className="account-avatar-preview"><AccountAvatar candidates={shownCandidates} initials={accountInitials(displayName)} className="account-avatar account-avatar-large" /><span>{preview || customCandidateAvailable ? "Custom upload" : providerAvatarAvailable ? "Linked provider" : "Initials"}</span></div>
      <div className="account-avatar-copy">
        <p className="stage-kicker">Private account avatar</p>
        <h2 id="account-avatar-title">Your face at the table.</h2>
        <p>This avatar appears only in your signed-in account controls. It never changes your public creator profile.</p>
        <input ref={inputRef} className="sr-only" id="account-avatar-file" name="accountAvatar" type="file" aria-label="Choose account avatar image" aria-describedby="account-avatar-help" tabIndex={-1} accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => void chooseFile(event.target.files?.[0])} />
        <p className="account-avatar-help" id="account-avatar-help">JPG, PNG, or WebP up to 2 MB. Images are center-cropped and saved as a static 256 x 256 WebP.</p>
        <div className="account-avatar-actions">
          <button className="primary-action" type="button" disabled={busy} onClick={upload}>{isProcessing ? "Processing..." : processed ? "Upload" : hasCustom ? "Change" : "Upload"}</button>
          {hasCustom ? <button className="text-action text-action-danger" type="button" disabled={busy} onClick={remove}>Remove</button> : null}
        </div>
        {message ? <p className="account-avatar-status" role="status" aria-live="polite">{message}</p> : null}
        {error ? <p className="field-error account-avatar-status" role="alert">{error}</p> : null}
      </div>
    </section>
  );
}
