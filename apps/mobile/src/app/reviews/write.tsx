import { FORM_FIELD, REVIEW_COMMENT_MAX, reviewBodySchema, type MyReviews } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";

import { useIsOnline } from "@/api/query-client";
import { useSession } from "@/auth/session";
import { EmptyState } from "@/components/empty-state";
import { FormField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { LoginPrompt } from "@/components/login-prompt";
import { LoadProblem } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { useUnsavedChanges } from "@/forms/use-unsaved-changes";
import { useStrings } from "@/i18n";
import { useMyReviews, useSendReview } from "@/reviews/queries";
import { StarsField } from "@/reviews/stars";

type Pending = MyReviews["pending"][number];

/** A review of someone from a completed job */
export default function WriteReviewScreen() {
  const { jobId, subjectId } = useLocalSearchParams<{ jobId: string; subjectId: string }>();
  const { reviews: texts } = useStrings();
  const online = useIsOnline();
  const isUser = useSession().status === "user";
  const { data, error, isLoading, refetch } = useMyReviews();
  const found = data?.pending.find(({ job, subject }) => job.id === jobId && subject.id === subjectId);
  // Stays while the review is sent, which takes it off the list
  const [start, setStart] = useState<Pending | null>(null);
  if (!start && found) setStart(found);

  return (
    <Screen back title={texts.write}>
      {!isUser ? (
        <LoginPrompt icon="star" text={texts.guestText} />
      ) : start ? (
        <ReviewForm pending={start} />
      ) : data ? (
        <EmptyState icon="star" title={texts.unavailable} text={texts.unavailableText} />
      ) : (
        <LoadProblem error={error} loading={online && isLoading} onRetry={refetch} />
      )}
    </Screen>
  );
}

function ReviewForm({ pending: { job, subject } }: { pending: Pending }) {
  const { reviews: texts } = useStrings();
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const { leave, leaveSheet } = useUnsavedChanges(rating !== null || comment.trim() !== "");
  const form = useForm({ schema: reviewBodySchema, submit: useSendReview(), fields: ["rating", "comment"] });

  function send() {
    form.send(
      // Without a choice the contract's own rule asks for one
      { jobId: job.id, subjectId: subject.id, rating: rating ?? 0, comment },
      {
        onSuccess: () => {
          AccessibilityInfo.announceForAccessibility(texts.sent);
          leave();
        },
      },
    );
  }

  return (
    <>
      <View style={styles.subject}>
        <Text variant="bodyStrong">{subject.company?.name ?? subject.name}</Text>
        <Text color="textSecondary">{job.title}</Text>
      </View>
      <StarsField
        rating={rating}
        error={form.fieldError("rating")}
        onChange={(stars) => {
          setRating(stars);
          form.clearFieldError("rating");
        }}
      />
      <FormField
        multiline
        label={texts.comment}
        hint={texts.commentHint}
        error={form.fieldError("comment")}
        value={comment}
        onChangeText={(text) => {
          setComment(text);
          form.clearFieldError("comment");
          form.clearFieldError(FORM_FIELD);
        }}
        maxLength={REVIEW_COMMENT_MAX}
      />
      <FormFooter error={form.formError} submitLabel={texts.submit} busy={form.pending} onSubmit={send} />
      {leaveSheet}
    </>
  );
}

const styles = StyleSheet.create({ subject: { gap: 2, marginTop: spacing.md } });
