import { usePreventRemove } from "expo-router";
import { useState, type ReactElement } from "react";

import { ConfirmSheet } from "@/components/confirm-sheet";
import { useGoBack } from "@/components/screen";
import { useStrings } from "@/i18n";

type UnsavedChanges = {
  /** Goes back without asking, after saving */
  leave: () => void;
  /** To be put anywhere on the screen */
  leaveSheet: ReactElement;
};

/** Asks before a screen with unsaved changes closes, by any button or gesture */
export function useUnsavedChanges(changed: boolean): UnsavedChanges {
  const { form } = useStrings();
  const goBack = useGoBack();
  const [finished, setFinished] = useState(false);
  const [asked, setAsked] = useState<{ repeat: () => void } | null>(null);
  const allowLeaving = usePreventRemove(changed && !finished, ({ repeat }) => setAsked({ repeat }));

  return {
    leave: () => {
      setFinished(true);
      allowLeaving();
      goBack();
    },
    leaveSheet: (
      <ConfirmSheet
        visible={asked !== null}
        title={form.leaveTitle}
        text={form.leaveText}
        confirmLabel={form.leave}
        onConfirm={() => {
          setFinished(true);
          setAsked(null);
          asked?.repeat();
        }}
        onClose={() => setAsked(null)}
      />
    ),
  };
}
