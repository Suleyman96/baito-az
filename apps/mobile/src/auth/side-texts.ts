import { useStrings } from "@/i18n";

import { useSide } from "./side";

/** Sentences on screens that both sides use, where one sentence cannot fit both */
export function useSideTexts() {
  const { profile, auth, notifications, push, chats, photo, account, deleteAccount, browseJobs, company } =
    useStrings();
  const side = useSide();
  if (side === "EMPLOYER") return { ...company.side, browse: company.browseWorkers };
  return {
    guestText: profile.guestText,
    loginText: auth.loginText,
    notifications: notifications.emptyText,
    push: push.text,
    pushTitle: push.title,
    pushRefused: push.refusedText,
    chats: chats.emptyText,
    chatNotFound: chats.notFoundText,
    photo: photo.hint,
    phone: account.phoneHint,
    deleted: deleteAccount.doneText,
    consequences: deleteAccount.consequences,
    /** The home screen shows jobs to one side and workers to the other */
    browse: browseJobs,
  };
}
