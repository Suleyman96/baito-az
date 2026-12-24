import type { Me } from "@baito/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api";
import { updateAccount, useSession } from "@/auth/session";

import type { LocalFile } from "./local-file";
import { forgetFile } from "./send-file";
import { uploadFile } from "./upload-file";

export const meKey = ["me", "account"];

/** The user's account, CV and work profile, as the server has them now */
export function useMe({ reload = false } = {}) {
  return useQuery({
    queryKey: meKey,
    queryFn: ({ signal }) => api("getMe", { signal }),
    enabled: useSession().status === "user",
    // A form that replaces everything must start from the newest version, which may come from the website
    refetchOnMount: reload ? "always" : true,
  });
}

/** Keeps the server's answer to a change of the account */
export function useKeepMe() {
  const queryClient = useQueryClient();
  return (me: Me) => {
    queryClient.setQueryData<Me>(meKey, me);
    return updateAccount(me);
  };
}

function useChangeMe<Input>(change: (input: Input) => Promise<Partial<Me>>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (changed) => {
      queryClient.setQueryData<Me>(meKey, (me) => me && { ...me, ...changed });
      return queryClient.invalidateQueries({ queryKey: meKey });
    },
  });
}

/** Sends a chosen file and makes it the CV that goes with new applications; null removes the CV */
export const useSetResume = () => useChangeMe((file: LocalFile | null) => replaceFile("setResume", "RESUME", file));

/** The same for the profile photo */
export const useSetAvatar = () => useChangeMe((file: LocalFile | null) => replaceFile("setAvatar", "AVATAR", file));

async function replaceFile(
  endpoint: "setResume" | "setAvatar",
  purpose: "RESUME" | "AVATAR",
  file: LocalFile | null,
): Promise<Partial<Me>> {
  if (!file) return api(endpoint, { body: { uploadId: null } });
  try {
    return await api(endpoint, { body: { uploadId: await uploadFile(purpose, file) } });
  } finally {
    forgetFile(file);
  }
}
