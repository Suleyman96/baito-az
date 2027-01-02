import type { ApiImage } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import { Tag } from "@/components/tag";
import { Text } from "@/components/text";
import { useStrings, type Strings } from "@/i18n";
import { formatDate } from "@/jobs/format-job";
import { Avatar } from "@/me/avatar";
import { useTheme } from "@/theme/theme";

import { knownOfferStatus, offerLook } from "./status";

type OfferContentProps = {
  offer: {
    job: { title: string } | null;
    message: string;
    reply: string | null;
    status: string;
    isNew: boolean;
    createdAt: string;
  };
  /** The other side; left out on their own page */
  person?: { name: string; avatar: ApiImage | null };
  /** The same status reads differently for the one who sent the offer */
  statusTexts: Strings["offers"]["status"];
  replyLabel: string;
};

/** What an offer says and what was answered, for either side */
export function OfferContent({ offer, person, statusTexts, replyLabel }: OfferContentProps) {
  const strings = useStrings();
  const { offers: texts } = strings;
  const { colors } = useTheme();
  const { job, message, reply, status, isNew, createdAt } = offer;
  const about = job?.title ?? texts.general;
  const date = formatDate(createdAt, strings).short;
  return (
    <>
      <View style={styles.tags}>
        {isNew && <Tag label={texts.new} background="actionPrimary" text="onActionPrimary" />}
        <Tag label={statusTexts[knownOfferStatus(status)]} {...offerLook(status)} />
      </View>
      <View style={styles.person}>
        {person && <Avatar name={person.name} image={person.avatar} size={48} />}
        <View style={styles.names}>
          <Text variant="bodyStrong" accessibilityRole="header">
            {person?.name ?? about}
          </Text>
          <Text variant="small" color="textSecondary">
            {person ? `${about} · ${date}` : date}
          </Text>
        </View>
      </View>
      <Text>{message}</Text>
      {reply && (
        <View style={[styles.reply, { backgroundColor: colors.surfaceSubtle }]}>
          <Text variant="small" color="textSecondary">
            {replyLabel}
          </Text>
          <Text>{reply}</Text>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  person: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  names: { flex: 1, gap: 2 },
  reply: { gap: 2, padding: spacing.sm, borderRadius: radius.control },
});
