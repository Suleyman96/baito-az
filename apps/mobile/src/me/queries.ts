import type { Me } from "@baito/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api";
import { useSession } from "@/auth/session";

import type { ResumeFile } from "./resume-file";
import { uploadResume } from "./upload-resume";

const meKey = ["me", "account"];

/** The user's account, CV and work profile, as the server has them now */
export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: ({ signal }) => api("getMe", { signal }),
    enabled: useSession().status === "user",
  });
}

/** Sends a chosen file and makes it the CV that goes with new applications */
export function useUploadResume() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: ResumeFile) => uploadResume(file),
    onSuccess: (resume) => {
      queryClient.setQueryData<Me>(meKey, (me) => me && { ...me, resume });
      return queryClient.invalidateQueries({ queryKey: meKey });
    },
  });
}
