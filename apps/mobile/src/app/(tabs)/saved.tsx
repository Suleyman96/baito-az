import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { StyleSheet } from "react-native";

import { useSession } from "@/auth/session";
import { EmptyState } from "@/components/empty-state";
import { JobRow } from "@/components/job-row";
import { LoginPrompt } from "@/components/login-prompt";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { useSavedJobs } from "@/jobs/saved-jobs";

export default function SavedScreen() {
  const strings = useStrings();
  const router = useRouter();
  const session = useSession();
  const jobs = useSavedJobs();

  return (
    <Screen title={strings.saved.title}>
      {session.status !== "user" ? (
        <LoginPrompt icon="heart" text={strings.saved.guestText} />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon="heart"
          title={strings.saved.emptyTitle}
          text={strings.saved.emptyText}
          action={{ label: strings.browseJobs, onPress: () => router.navigate("/") }}
        />
      ) : (
        <>
          <Text variant="label" weight="500" color="textSecondary" style={styles.count}>
            {fill(strings.saved.count, { count: jobs.length })}
          </Text>
          {jobs.map((job) => (
            <JobRow
              key={job.id}
              job={job}
              onPress={() => router.push({ pathname: "/job/[id]", params: { id: job.id } })}
            />
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  count: { marginTop: spacing.xs },
});
