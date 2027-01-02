import type { FieldErrorKey, Me } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { errorText, fieldErrorText } from "@/api/errors";
import { useSideTexts } from "@/auth/side-texts";
import { Button } from "@/components/button";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { FormNote } from "@/components/form-note";
import { useStrings } from "@/i18n";

import { Avatar } from "./avatar";
import { chooseImages } from "./choose-images";
import { useSetAvatar } from "./queries";

/** Large enough for the sharpest phones at the size it is shown */
const longestSide = 800;

/** The profile photo. A change is saved at once, without the form around it */
export function AvatarField({ me }: { me: Me }) {
  const strings = useStrings();
  const { photo } = strings;
  const { photo: hint } = useSideTexts();
  const upload = useSetAvatar();
  const removal = useSetAvatar();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<FieldErrorKey | null>(null);

  async function choose() {
    setProblem(null);
    upload.reset();
    const chosen = await chooseImages({ longest: longestSide, square: true });
    const file = chosen?.files[0];
    if (file) upload.mutate(file);
    else setProblem(chosen?.problem ?? null);
  }

  function askToRemove() {
    removal.reset();
    setAsking(true);
  }

  return (
    <View style={styles.field}>
      <Avatar name={me.name} image={me.avatar} size={88} />
      <View style={styles.actions}>
        <Button
          variant="quiet"
          label={me.avatar ? photo.change : photo.choose}
          busy={upload.isPending}
          onPress={choose}
        />
        {me.avatar && (
          <View style={styles.remove}>
            <Button variant="link" label={photo.remove} disabled={upload.isPending} onPress={askToRemove} />
          </View>
        )}
        <FormNote
          hint={hint}
          error={
            problem ? fieldErrorText(problem, strings) : upload.error ? errorText(upload.error, strings) : undefined
          }
        />
      </View>
      <ConfirmSheet
        visible={asking}
        title={photo.removeTitle}
        text={photo.removeText}
        confirmLabel={photo.remove}
        busy={removal.isPending}
        error={removal.error && errorText(removal.error, strings)}
        onConfirm={() => removal.mutate(null, { onSuccess: () => setAsking(false) })}
        onClose={() => setAsking(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.lg },
  actions: { flex: 1, gap: spacing.xxs },
  remove: { alignItems: "center" },
});
