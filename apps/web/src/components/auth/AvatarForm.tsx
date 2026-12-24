"use client";

import { Camera, Trash2 } from "lucide-react";
import { startTransition, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { removeAvatar, updateAvatar } from "@/lib/auth/account-actions";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/images";
import { resizeImage } from "@/lib/resize-image";
import { uploadFile } from "@/lib/upload-client";
import { MAX_FORM_FILES_BYTES } from "@/lib/uploads";
import type { FileErrorKey } from "@/server/services/file-check";
import { ActionForm } from "../forms/ActionForm";
import { Avatar } from "../Avatar";
import { buttonClass, cardClass, cardPadding, dangerHover } from "../ui";
import { useFormAction } from "../forms/useFormAction";

/**
 * Profile photo with preview: choose → see it → save. Also used as the company logo for employers.
 * Render it with key={avatarId}: after a save the id changes and the form starts fresh.
 */
export function AvatarForm({ lang, dict, name, avatarId }: { lang: Locale; dict: Dictionary; name: string; avatarId: string | null }) {
  const [state, action, pending] = useFormAction(updateAvatar);
  const [preview, setPreview] = useState<string | null>(null);
  /** Kept here too: the file input is emptied after each try */
  const [chosen, setChosen] = useState<File | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  /** Percent sent, while the photo goes to storage */
  const [progress, setProgress] = useState<number | null>(null);
  const u = dict.upload;
  const busy = pending || progress !== null;

  // Free the preview's memory when it is replaced or the form goes away
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  const shownPreview = preview;
  const errorText = (key: keyof typeof u | FileErrorKey) => (key in u ? u[key as keyof typeof u] : u.uploadFailed);

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setClientError(null);
    if (!file) return setPreview(null);
    // Profile photos are shown small, so 512 px is plenty
    const small = await resizeImage(file, 512);
    if (small.size > MAX_IMAGE_BYTES) return setClientError(u.imageTooLarge);
    const files = new DataTransfer();
    files.items.add(small);
    e.target.files = files.files;
    setChosen(small);
    setPreview(URL.createObjectURL(small));
  }

  /** The photo goes to storage first; if that fails, it is sent with the form */
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !chosen) return;
    const formData = new FormData();
    formData.set("lang", lang);
    setClientError(null);
    setProgress(0);
    const upload = await uploadFile("AVATAR", chosen, setProgress);
    setProgress(null);
    if (upload.ok) formData.set("uploadId", upload.id);
    else if (upload.error === "uploadFailed" && chosen.size <= MAX_FORM_FILES_BYTES) formData.set("avatar", chosen);
    else return setClientError(errorText(upload.error));
    startTransition(() => action(formData));
  }

  const error = clientError ?? (state?.error ? errorText(state.error) : null);

  return (
    <section className={`${cardClass} ${cardPadding}`}>
      <h2 className="text-title">{u.photoTitle}</h2>
      <p className="mt-1 text-small text-muted">{u.photoHint}</p>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        {shownPreview ? (
          // eslint-disable-next-line @next/next/no-img-element -- local preview of a file not uploaded yet
          <img src={shownPreview} alt="" className="size-24 rounded-sheet object-cover" />
        ) : (
          <Avatar name={name} imageId={avatarId} size="xl" />
        )}
        <div className="flex flex-wrap items-center gap-2">
          <form action={action} onSubmit={save} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="lang" value={lang} />
            <label className={`${buttonClass.secondary} cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent`}>
              <Camera className="size-4" aria-hidden />
              {avatarId || shownPreview ? u.changePhoto : u.choosePhoto}
              <input type="file" name="avatar" accept={ALLOWED_IMAGE_TYPES.join(",")} onChange={choose} disabled={busy} className="sr-only" />
            </label>
            {shownPreview && (
              <button type="submit" disabled={busy} className={buttonClass.primary}>
                {busy ? `${u.uploading}${progress ? ` ${progress}%` : ""}` : dict.account.save}
              </button>
            )}
          </form>
          {avatarId && !shownPreview && (
            <ActionForm action={removeAvatar}>
              <input type="hidden" name="lang" value={lang} />
              <button type="submit" className={`${buttonClass.secondary} ${dangerHover}`}>
                <Trash2 className="size-4" aria-hidden />
                {u.removePhoto}
              </button>
            </ActionForm>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-small font-semibold text-error">
          {error}
        </p>
      )}
    </section>
  );
}
