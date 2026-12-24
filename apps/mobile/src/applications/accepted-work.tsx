import { radius, spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import type { OwnApplication } from "@/api/responses";
import { ContactButton } from "@/components/contact-button";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { formatDate, formatHours, formatPlace } from "@/jobs/format-job";
import { useDistrictName } from "@/jobs/queries";
import { useTheme } from "@/theme/theme";

import { statusLook } from "./status";

type AcceptedWorkProps = {
  work: NonNullable<OwnApplication["work"]>;
  /** A private person's, for this job seeker only */
  address: string | null;
};

/** What someone who was hired needs: when and where they work, and the employer's contact. Stays when the job is closed */
export function AcceptedWork({ work, address }: AcceptedWorkProps) {
  const strings = useStrings();
  const { colors } = useTheme();
  const districtName = useDistrictName();
  const { background, text } = statusLook("ACCEPTED");
  const { workStart, contact } = work;
  const time = workStart && [formatDate(workStart, strings).long, formatHours(work)].filter(Boolean).join(" · ");

  return (
    <View style={[styles.box, { backgroundColor: colors[background] }]}>
      <Text weight="700" color={text}>
        {strings.applications.hired}
      </Text>
      {time && <Fact label={strings.job.date} value={time} />}
      <Fact label={strings.job.place} value={formatPlace(work, districtName)} />
      {address && (
        <View>
          <Text weight="600" selectable>
            {address}
          </Text>
          <Text variant="small" color="textSecondary">
            {strings.job.addressForYou}
          </Text>
        </View>
      )}
      {contact.method === "SITE_ONLY" ? (
        <Text variant="small">{strings.applications.employerWillContact}</Text>
      ) : (
        <ContactButton contact={contact} />
      )}
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Text variant="small" color="textSecondary">
        {label}
      </Text>
      <Text weight="600" selectable>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.control },
});
