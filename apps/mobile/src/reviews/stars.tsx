import { size, spacing } from "@baito/tokens";
import { Pressable, StyleSheet, View } from "react-native";

import { FormNote } from "@/components/form-note";
import { Icon } from "@/components/icon";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

const ratings = [1, 2, 3, 4, 5];

export function Stars({ rating }: { rating: number }) {
  const { reviews } = useStrings();
  const { colors } = useTheme();
  return (
    <View
      style={styles.stars}
      accessible
      accessibilityRole="image"
      accessibilityLabel={fill(reviews.stars, { count: rating })}
    >
      {ratings.map((star) => (
        <Icon
          key={star}
          name="star"
          size={18}
          color={star <= rating ? colors.accent : colors.borderControl}
          filled={star <= rating}
        />
      ))}
    </View>
  );
}

type StarsFieldProps = { rating: number | null; error?: string; onChange: (rating: number) => void };

export function StarsField({ rating, error, onChange }: StarsFieldProps) {
  const { reviews } = useStrings();
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <Text variant="label" weight="600">
        {reviews.rating}
      </Text>
      <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={reviews.rating}>
        {ratings.map((star) => {
          const filled = rating !== null && star <= rating;
          return (
            <Pressable
              key={star}
              accessibilityRole="radio"
              accessibilityState={{ checked: star === rating }}
              aria-checked={star === rating}
              accessibilityLabel={fill(reviews.stars, { count: star })}
              onPress={() => onChange(star)}
              style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
            >
              <Icon name="star" size={34} color={filled ? colors.accent : colors.borderControl} filled={filled} />
            </Pressable>
          );
        })}
      </View>
      <FormNote error={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  stars: { flexDirection: "row", gap: 2, alignSelf: "flex-start" },
  field: { gap: spacing.xs, marginTop: spacing.lg },
  // The stars, not their touch areas, line up with the page margin
  choices: { flexDirection: "row", gap: spacing.xxs, marginLeft: -5 },
  choice: { width: size.touchTarget, height: size.touchTarget, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.6 },
});
