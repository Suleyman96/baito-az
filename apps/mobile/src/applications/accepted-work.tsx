import { radius, spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import type { OwnApplication } from "@/api/responses";
import { MessageButton } from "@/chats/message-button";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";
import { WorkFacts } from "@/work/work-facts";

import { statusLook } from "./status";

type AcceptedWorkProps = {
  work: NonNullable<OwnApplication["work"]>;
  /** A private person's, for this job seeker only */
  address: string | null;
  employerName: string;
};

/** What someone who was hired needs: when and where they work, and the employer's contact. Stays when the job is closed */
export function AcceptedWork({ work, address, employerName }: AcceptedWorkProps) {
  const strings = useStrings();
  const { colors } = useTheme();
  const { background, text } = statusLook("ACCEPTED");
  return (
    <View style={[styles.box, { backgroundColor: colors[background] }]}>
      <Text weight="700" color={text}>
        {strings.applications.hired}
      </Text>
      <WorkFacts work={work} address={address} />
      <MessageButton userId={work.employerId} name={employerName} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.control },
});
