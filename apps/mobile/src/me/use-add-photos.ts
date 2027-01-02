import type { FieldErrorKey, UploadPurpose } from "@baito/contracts";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { chooseImages } from "./choose-images";
import type { LocalFile } from "./local-file";
import { forgetFile } from "./send-file";
import { uploadFile } from "./upload-file";
import type { WorkPhoto } from "./work-profile-form";

/** Sharp on a full screen */
const longestSide = 1600;

/** Lets the user choose photos, of their work or a job, and sends them at once; they join it when the form is saved */
export function useAddPhotos(onAdd: (photo: WorkPhoto) => void, purpose: UploadPurpose = "PORTFOLIO") {
  const [problem, setProblem] = useState<FieldErrorKey | null>(null);
  const shownFiles = useRef<LocalFile[]>([]);
  const sending = useMutation({
    mutationFn: async (files: LocalFile[]) => {
      for (const file of files) onAdd({ kind: "new", id: await uploadFile(purpose, file), uri: file.uri });
    },
  });

  // The files are shown until the form closes
  useEffect(() => {
    const files = shownFiles.current;
    return () => files.forEach(forgetFile);
  }, []);

  async function add(most: number) {
    setProblem(null);
    sending.reset();
    const chosen = await chooseImages({ longest: longestSide, most });
    if (!chosen) return;
    setProblem(chosen.problem);
    shownFiles.current.push(...chosen.files);
    if (chosen.files.length > 0) sending.mutate(chosen.files);
  }

  return { add, adding: sending.isPending, problem, error: sending.error };
}
