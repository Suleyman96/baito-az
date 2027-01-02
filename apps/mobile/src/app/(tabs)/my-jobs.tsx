import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PagedScreen } from "@/components/paged-screen";
import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";
import { EmployerOnly, useIsEmployer } from "@/own-jobs/employer-only";
import { OwnJobCard } from "@/own-jobs/own-job-card";
import { useOwnJobs } from "@/own-jobs/queries";

/** The employer's own jobs */
export default function MyJobsScreen() {
  const { ownJobs: texts } = useStrings();
  if (useIsEmployer()) return <MyJobs />;
  return (
    <Screen title={texts.title}>
      <EmployerOnly>{null}</EmployerOnly>
    </Screen>
  );
}

function MyJobs() {
  const { ownJobs: texts } = useStrings();
  const router = useRouter();
  const list = useOwnJobs();
  const openForm = () => router.push("/my-job/new");
  return (
    <PagedScreen
      title={texts.title}
      header={
        list.data && list.data.length > 0 ? (
          <View style={styles.add}>
            <Button label={texts.newTitle} onPress={openForm} />
          </View>
        ) : undefined
      }
      list={list}
      keyOf={({ id }) => id}
      renderItem={(job) => <OwnJobCard job={job} />}
      empty={<EmptyState icon="briefcase" title={texts.empty} text={texts.emptyText} action={{ label: texts.newTitle, onPress: openForm }} />}
    />
  );
}

const styles = StyleSheet.create({ add: { marginTop: spacing.md } });
