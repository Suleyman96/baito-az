import { radius, spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import type { ReceivedOffer } from "@/api/responses";
import { Tag } from "@/components/tag";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { formatDate } from "@/jobs/format-job";
import { Avatar } from "@/me/avatar";
import { useTheme } from "@/theme/theme";

import { knownOfferStatus, offerLook } from "./status";

/** Employers are shown under their company's name */
export const employerName = ({ employer }: ReceivedOffer) => employer.company?.name ?? employer.name;

/** Who offers what, and the user's answer */
export function OfferDetails({ offer }: { offer: ReceivedOffer }) {
  const strings = useStrings();
  const { offers: texts } = strings;
  const { colors } = useTheme();
  const { employer, job, message, reply, status, isNew, createdAt } = offer;
  const name = employerName(offer);
  return (
    <>
      <View style={styles.tags}>
        {isNew && <Tag label={texts.new} background="actionPrimary" text="onActionPrimary" />}
        <Tag label={texts.status[knownOfferStatus(status)]} {...offerLook(status)} />
      </View>
      <View style={styles.employer}>
        <Avatar name={name} image={employer.avatar} size={48} />
        <View style={styles.names}>
          <Text variant="bodyStrong" accessibilityRole="header">
            {name}
          </Text>
          <Text variant="small" color="textSecondary">
            {`${job?.title ?? texts.general} · ${formatDate(createdAt, strings).short}`}
          </Text>
        </View>
      </View>
      <Text>{message}</Text>
      {reply && (
        <View style={[styles.reply, { backgroundColor: colors.surfaceSubtle }]}>
          <Text variant="small" color="textSecondary">
            {texts.yourReply}
          </Text>
          <Text>{reply}</Text>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  employer: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  names: { flex: 1, gap: 2 },
  reply: { gap: 2, padding: spacing.sm, borderRadius: radius.control },
});
