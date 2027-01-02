import { MAX_PORTFOLIO_IMAGES } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { Image, StyleSheet, View } from "react-native";

import { errorText, fieldErrorText } from "@/api/errors";
import { Button } from "@/components/button";
import { FormNote } from "@/components/form-note";
import { IconButton } from "@/components/icon-button";
import { fill, useStrings, type Strings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import type { useAddPhotos } from "./use-add-photos";
import type { WorkPhoto } from "./work-profile-form";

type PhotosFieldProps = {
  photos: WorkPhoto[];
  onRemove: (photo: WorkPhoto) => void;
  adding: ReturnType<typeof useAddPhotos>;
  error?: string;
  /** Instead of the photos of a work profile */
  most?: number;
  texts?: Pick<Strings["workProfile"], "photo" | "photoRemove" | "photosAdd" | "photosHint">;
};

export function PhotosField({
  photos,
  onRemove,
  adding: { add, adding, problem, error: sendError },
  error,
  most = MAX_PORTFOLIO_IMAGES,
  texts: ownTexts,
}: PhotosFieldProps) {
  const strings = useStrings();
  const texts = ownTexts ?? strings.workProfile;
  const { colors } = useTheme();
  const left = most - photos.length;
  const shownError = problem ? fieldErrorText(problem, strings) : sendError ? errorText(sendError, strings) : error;

  return (
    <View style={styles.field}>
      {photos.length > 0 && (
        <View style={styles.photos}>
          {photos.map((photo, index) => (
            <View key={photo.id}>
              <Image
                source={{ uri: photo.uri }}
                accessible
                accessibilityRole="image"
                accessibilityLabel={fill(texts.photo, { number: index + 1 })}
                style={[styles.photo, { backgroundColor: colors.surfaceMuted }]}
              />
              <View style={styles.remove}>
                <IconButton
                  raised
                  icon="close"
                  color={colors.textPrimary}
                  label={fill(texts.photoRemove, { number: index + 1 })}
                  onPress={() => onRemove(photo)}
                />
              </View>
            </View>
          ))}
        </View>
      )}
      {(left > 0 || adding) && (
        <Button variant="quiet" label={texts.photosAdd} busy={adding} onPress={() => add(left)} />
      )}
      <FormNote hint={fill(texts.photosHint, { count: most })} error={shownError} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm, marginTop: spacing.sm },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  photo: { width: 136, height: 102, borderRadius: radius.control },
  remove: { position: "absolute", top: spacing.xxs, right: spacing.xxs },
});
