"use client";

import { ImagePlus, RotateCcw, X } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { announce } from "@/lib/announce";
import { ALLOWED_IMAGE_TYPES, imageUrl, MAX_IMAGE_BYTES, MAX_JOB_IMAGES } from "@/lib/images";
import { keepFocus } from "@/lib/keep-focus";
import { resizeImage } from "@/lib/resize-image";
import { t } from "@/lib/format";
import { uploadFile } from "@/lib/upload-client";
import { MAX_FORM_FILES_BYTES, type UploadPurpose } from "@/lib/uploads";
import { FieldNote } from "./ui";

type Texts = {
  imagesTitle: string;
  imagesHint: string;
  addImages: string;
  removeImage: string;
  undoRemove: string;
  imagesTooMany: string;
  imageTooLarge: string;
  imageType: string;
  uploading: string;
  uploadFailed: string;
  uploadInvalid: string;
  tooManyRequests: string;
};

/** A chosen picture on its way to storage. `id`: arrived and checked. `failed`: did not arrive, goes with the form */
export type NewImage = { file: File; preview: string; percent: number; id?: string; failed?: boolean };

const sizeWithForm = (files: NewImage[]) => files.reduce((sum, f) => sum + (f.id ? 0 : f.file.size), 0);

/**
 * Optional job images: keep, remove or add, with previews. The chosen files and removals live in the
 * parent (outside the job <form>, which remounts after a server error), so nothing is lost when the form re-renders.
 * A chosen file goes to storage right away. The form sends "imageUpload" for each new picture, in order: the
 * upload's id, or empty for one that did not get there and is sent as a file in "images". Removed saved images are
 * sent as "removeImage".
 */
export function ImagesField({
  purpose,
  existing,
  files,
  setFiles,
  removed,
  setRemoved,
  error,
  texts,
}: {
  purpose: UploadPurpose;
  existing: string[];
  files: NewImage[];
  setFiles: Dispatch<SetStateAction<NewImage[]>>;
  removed: string[];
  setRemoved: (ids: string[]) => void;
  error?: string;
  texts: Texts;
}) {
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const kept = existing.filter((id) => !removed.includes(id));
  const room = MAX_JOB_IMAGES - kept.length - files.length;

  const tooBigForForm = sizeWithForm(files) > MAX_FORM_FILES_BYTES;
  /** Chosen, and being made smaller */
  const [preparing, setPreparing] = useState(0);
  const uploading = preparing > 0 || files.some((f) => !f.id && !f.failed);
  /** The form was sent while pictures were on their way: it goes out when they have arrived */
  const waiting = useRef(false);

  // The real <input type="file"> that the form submits always holds exactly the files that are not in storage
  useEffect(() => {
    if (!fileInput.current) return;
    const list = new DataTransfer();
    files.forEach((f) => !f.id && list.items.add(f.file));
    fileInput.current.files = list.files;
    if (!uploading && waiting.current) {
      waiting.current = false;
      if (!tooBigForForm) fileInput.current.form?.requestSubmit();
    }
  }, [files, uploading, tooBigForForm]);

  // How many there are, once the chosen ones have arrived
  const count = kept.length + files.length;
  const wasUploading = useRef(false);
  useEffect(() => {
    if (wasUploading.current && !uploading) announce(`${texts.imagesTitle}: ${count} / ${MAX_JOB_IMAGES}`);
    wasUploading.current = uploading;
  }, [uploading, count, texts.imagesTitle]);

  // Before the form's own handlers: a request with too many bytes would be refused, and lose what was typed
  useEffect(() => {
    const form = fileInput.current?.form;
    const hold = (e: SubmitEvent) => {
      if (!uploading && !tooBigForForm) return;
      e.preventDefault();
      e.stopPropagation();
      waiting.current = true;
      if (!uploading) files.filter((f) => f.failed).forEach((f) => void send(f.file));
    };
    form?.addEventListener("submit", hold, true);
    return () => form?.removeEventListener("submit", hold, true);
  });

  // Pictures chosen before the page's scripts had started. A form sent then was held by EARLY_FORMS_SCRIPT, and waits
  // for them like one that is sent during an upload
  const addEarly = useEffectEvent(() => {
    const input = picker.current;
    const form = input?.form;
    if (!input?.files?.length || !form) return;
    waiting.current = form.dataset.held !== undefined;
    void add(input);
    delete form.dataset.held;
    form.removeAttribute("aria-busy");
  });
  useEffect(() => addEarly(), []);

  function drop(file: File) {
    setFiles((all) => all.filter((f) => f.file !== file));
    const image = files.find((f) => f.file === file);
    if (image) URL.revokeObjectURL(image.preview);
  }

  async function send(file: File) {
    const update = (change: Partial<NewImage>) => setFiles((all) => all.map((f) => (f.file === file ? { ...f, ...change } : f)));
    update({ percent: 0, failed: false });
    const upload = await uploadFile(purpose, file, (percent) => update({ percent }));
    if (upload.ok) return update({ id: upload.id });
    if (upload.error === "uploadFailed") return update({ failed: true });
    // Refused: sending it again would not help
    drop(file);
    refuse(texts[upload.error as keyof Texts] ?? texts.uploadFailed);
  }

  /** A chosen picture is left out: a form that waits for the pictures stays open, so that its owner decides */
  function refuse(message: string) {
    waiting.current = false;
    setClientError(message);
  }

  async function add(input: HTMLInputElement) {
    const chosen = [...(input.files ?? [])];
    input.value = "";
    setClientError(null);
    if (chosen.length > room) refuse(t(texts.imagesTooMany, { max: MAX_JOB_IMAGES }));
    setPreparing((n) => n + 1);
    // Shrunk in the browser: 1600 px is sharp on any screen and keeps uploads small on mobile data
    const resized = await Promise.all(chosen.slice(0, Math.max(0, room)).map((f) => resizeImage(f, 1600)));
    setPreparing((n) => n - 1);
    const fitting = resized.filter((f) => f.size <= MAX_IMAGE_BYTES);
    if (fitting.length < resized.length) refuse(texts.imageTooLarge);
    setFiles((all) => [...all, ...fitting.map((file) => ({ file, preview: URL.createObjectURL(file), percent: 0 }))]);
    fitting.forEach((file) => void send(file));
  }

  const problem = clientError ?? (tooBigForForm && !uploading ? texts.uploadFailed : error);

  const tile = "relative aspect-[4/3] overflow-hidden rounded-control border border-line bg-surface-2";
  const removeButton = "absolute right-1.5 top-1.5 flex size-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

  return (
    <fieldset aria-describedby={`${id}-hint ${id}-error`} className="space-y-2">
      <legend className="text-label">{texts.imagesTitle}</legend>
      <p id={`${id}-hint`} className="text-small text-muted">{t(texts.imagesHint, { max: MAX_JOB_IMAGES })}</p>
      {removed.map((id) => (
        <input key={id} type="hidden" name="removeImage" value={id} />
      ))}
      <input ref={fileInput} type="file" name="images" multiple accept={ALLOWED_IMAGE_TYPES.join(",")} className="hidden" tabIndex={-1} aria-hidden />

      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {existing.map((id, i) => {
          const isRemoved = removed.includes(id);
          return (
            <li key={id} className={tile}>
              {/* eslint-disable-next-line @next/next/no-img-element -- our own image route */}
              <img src={imageUrl(id, "small")} alt="" className={`size-full object-cover ${isRemoved ? "opacity-30 grayscale" : ""}`} />
              {isRemoved ? (
                <button
                  type="button"
                  onClick={() => {
                    keepFocus().done();
                    setRemoved(removed.filter((r) => r !== id));
                  }}
                  className={`${removeButton} w-auto gap-1 px-2.5 text-xs font-semibold`}
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  {texts.undoRemove}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    keepFocus().done();
                    setRemoved([...removed, id]);
                  }}
                  aria-label={`${texts.removeImage} ${i + 1}`}
                  className={removeButton}
                >
                  <X className="size-4" aria-hidden />
                </button>
              )}
            </li>
          );
        })}
        {files.map(({ file, preview, id, percent, failed }, i) => (
          <li key={`${file.name}-${i}`} className={tile}>
            <input type="hidden" name="imageUpload" value={id ?? ""} />
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a file not uploaded yet */}
            <img src={preview} alt="" className="size-full object-cover" />
            {!id && !failed && <span className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-center text-xs font-semibold text-white">{percent}%</span>}
            <button
              type="button"
              onClick={() => {
                keepFocus().done();
                drop(file);
              }}
              aria-label={`${texts.removeImage} ${existing.length + i + 1}`}
              className={removeButton}
            >
              <X className="size-4" aria-hidden />
            </button>
          </li>
        ))}
        {room > 0 && (
          <li>
            <label className={`${tile} flex cursor-pointer flex-col items-center justify-center gap-1 border-dashed px-2 text-center border-line-strong text-label text-muted hover:border-accent hover:text-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent`}>
              <ImagePlus className="size-6" aria-hidden />
              {texts.addImages}
              <input ref={picker} type="file" multiple accept={ALLOWED_IMAGE_TYPES.join(",")} onChange={(e) => void add(e.target)} data-early-files className="sr-only" />
            </label>
          </li>
        )}
      </ul>
      {uploading && (
        <p role="status" className="text-small text-muted">
          {texts.uploading}
        </p>
      )}
      <FieldNote id={`${id}-error`} error={problem} />
    </fieldset>
  );
}
