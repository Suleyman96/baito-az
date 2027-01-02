import type { ReceivedReview } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/button";
import { FormSection } from "@/components/form-section";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatDate } from "@/jobs/format-job";
import { ReportButton } from "@/reports/report-button";
import { Stars } from "@/reviews/stars";
import { useTheme } from "@/theme/theme";

/** What employers wrote. The API gives only the newest ones, and `count` of all */
export function WorkerReviews({ reviews, count }: { reviews: ReceivedReview[]; count: number }) {
  const strings = useStrings();
  const { profile: texts } = strings.workers;
  return (
    <FormSection title={strings.reviews.title}>
      {reviews.length === 0 && <Text color="textSecondary">{texts.noReviews}</Text>}
      {count > reviews.length && reviews.length > 0 && (
        <Text variant="small" color="textSecondary">
          {fill(texts.newestReviews, { count: reviews.length })}
        </Text>
      )}
      {reviews.map((review) => (
        <Review key={review.id} review={review} />
      ))}
    </FormSection>
  );
}

function Review({ review }: { review: ReceivedReview }) {
  const strings = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  const { id, author, jobTitle, createdAt, rating, comment } = review;
  const { company } = author;
  return (
    <View style={[styles.review, { borderBottomColor: colors.borderSubtle }]}>
      {company ? (
        <View style={styles.start}>
          <Button
            variant="link"
            label={company.name}
            onPress={() => router.push({ pathname: "/company/[id]", params: { id: company.id } })}
          />
        </View>
      ) : (
        <Text variant="bodyStrong">{author.name}</Text>
      )}
      <Text variant="small" color="textSecondary">
        {`${jobTitle} · ${formatDate(createdAt, strings).short}`}
      </Text>
      <Stars rating={rating} />
      <Text>{comment}</Text>
      <View style={styles.start}>
        <ReportButton targetType="REVIEW" targetId={id} subject={`${strings.reviews.title}, ${company?.name ?? author.name}`} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  review: { gap: spacing.xs, paddingVertical: spacing.sm, borderBottomWidth: 1 },
  start: { alignItems: "flex-start" },
});
