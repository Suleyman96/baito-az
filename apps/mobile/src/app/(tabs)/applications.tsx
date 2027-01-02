import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { ApplicationCard } from "@/applications/application-card";
import { useMyApplications } from "@/applications/queries";
import { SeekerOnly } from "@/auth/seeker-only";
import { useSession } from "@/auth/session";
import { EmptyState } from "@/components/empty-state";
import { LoginPrompt } from "@/components/login-prompt";
import { MenuRow } from "@/components/menu-row";
import { PagedScreen } from "@/components/paged-screen";
import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

export default function ApplicationsScreen() {
  return (
    <SeekerOnly instead="/hiring">
      <ApplicationsContent />
    </SeekerOnly>
  );
}

function ApplicationsContent() {
  const strings = useStrings();
  return useSession().status === "user" ? (
    <MyApplications />
  ) : (
    <Screen title={strings.applications.title}>
      <LoginPrompt icon="send" text={strings.applications.guestText} />
    </Screen>
  );
}

function MyApplications() {
  const strings = useStrings();
  const router = useRouter();
  return (
    <PagedScreen
      title={strings.applications.title}
      header={
        <View style={styles.work}>
          <MenuRow icon="calendar" label={strings.work.title} onPress={() => router.push("/work")} />
        </View>
      }
      list={useMyApplications()}
      keyOf={({ id }) => id}
      renderItem={(application) => (
        <ApplicationCard
          application={application}
          onOpenJob={() => router.push({ pathname: "/job/[id]", params: { id: application.job.id } })}
        />
      )}
      empty={
        <EmptyState
          icon="send"
          title={strings.applications.emptyTitle}
          text={strings.applications.emptyText}
          action={{ label: strings.browseJobs, onPress: () => router.navigate("/") }}
        />
      }
    />
  );
}

const styles = StyleSheet.create({ work: { marginTop: spacing.xs } });
