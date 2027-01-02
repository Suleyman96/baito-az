import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import type { OwnSentOffer } from "@/api/responses";
import { MessageButton } from "@/chats/message-button";
import { Button } from "@/components/button";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { ReportButton } from "@/reports/report-button";
import { useTheme } from "@/theme/theme";

import { CancelSentOfferButton } from "./cancel-offer-button";
import { OfferContent } from "./offer-content";

type SentOfferCardProps = {
  offer: OwnSentOffer;
  /** On the worker's own page, which already says who it is */
  onProfile?: boolean;
};

/** An offer the employer sent, its answer, and what can be done next */
export function SentOfferCard({ offer, onProfile = false }: SentOfferCardProps) {
  const { workers, applications } = useStrings();
  const { sent: texts } = workers;
  const router = useRouter();
  const { colors } = useTheme();
  const { id, job, status, worker, reply, canCancel } = offer;
  const { name } = worker;
  return (
    <View style={[styles.card, { borderBottomColor: colors.borderSubtle }]}>
      <OfferContent
        offer={offer}
        person={onProfile ? undefined : worker}
        statusTexts={texts.status}
        replyLabel={texts.theirReply}
      />
      {!worker.hasPage && (
        <Text variant="small" color="textSecondary">
          {texts.noPage}
        </Text>
      )}
      {status === "ACCEPTED" && worker.hasPage && <MessageButton userId={worker.id} name={name} />}
      <View style={styles.links}>
        {!onProfile && worker.hasPage && (
          <Button
            variant="link"
            label={texts.openProfile}
            accessibilityLabel={`${texts.openProfile}: ${name}`}
            onPress={() => router.push({ pathname: "/worker/[id]", params: { id: worker.id } })}
          />
        )}
        {job && (
          <Button
            variant="link"
            label={applications.openJob}
            accessibilityLabel={`${applications.openJob}: ${job.title}`}
            onPress={() => router.push({ pathname: "/my-job/[id]", params: { id: job.id } })}
          />
        )}
        {canCancel && <CancelSentOfferButton offerId={id} name={name} />}
        {reply && <ReportButton targetType="OFFER" targetId={id} subject={name} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, paddingTop: spacing.lg, paddingBottom: spacing.xs, borderBottomWidth: 1 },
  links: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg },
});
