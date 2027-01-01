import { View } from "react-native";

import type { OwnApplication } from "@/api/responses";
import { ContactButton } from "@/components/contact-button";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { formatDate, formatHours, formatPlace } from "@/jobs/format-job";
import { useDistrictName } from "@/jobs/queries";

type Work = NonNullable<OwnApplication["work"]>;
type WorkFactsProps = {
  work: Pick<Work, "workStart" | "durationHours" | "place"> & {
    /** null: nothing is said about it */
    contact: Work["contact"] | null;
  };
  /** A private person's, for this job seeker only */
  address: string | null;
};

/** When and where someone works, and how to reach the employer */
export function WorkFacts({ work, address }: WorkFactsProps) {
  const strings = useStrings();
  const districtName = useDistrictName();
  const { workStart, contact } = work;
  const time = workStart && [formatDate(workStart, strings).long, formatHours(work)].filter(Boolean).join(" · ");
  return (
    <>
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
      {contact?.method === "SITE_ONLY" ? (
        <Text variant="small">{strings.applications.employerWillContact}</Text>
      ) : (
        contact && <ContactButton contact={contact} />
      )}
    </>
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


