import { useRouter } from "expo-router";

import { useSession } from "@/auth/session";
import { EmptyState } from "@/components/empty-state";
import { JobRow } from "@/components/job-row";
import { LoginPrompt } from "@/components/login-prompt";
import { PagedScreen } from "@/components/paged-screen";
import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";
import { useSavedJobs } from "@/jobs/saved-jobs";

export default function SavedScreen() {
  const strings = useStrings();
  return useSession().status === "user" ? (
    <SavedJobs />
  ) : (
    <Screen title={strings.saved.title}>
      <LoginPrompt icon="heart" text={strings.saved.guestText} />
    </Screen>
  );
}

function SavedJobs() {
  const strings = useStrings();
  const router = useRouter();
  return (
    <PagedScreen
      title={strings.saved.title}
      list={useSavedJobs()}
      keyOf={({ job }) => job.id}
      renderItem={({ job, open }) => (
        <JobRow
          job={job}
          closed={!open}
          onPress={() => router.push({ pathname: "/job/[id]", params: { id: job.id } })}
        />
      )}
      empty={
        <EmptyState
          icon="heart"
          title={strings.saved.emptyTitle}
          text={strings.saved.emptyText}
          action={{ label: strings.browseJobs, onPress: () => router.navigate("/") }}
        />
      }
    />
  );
}
