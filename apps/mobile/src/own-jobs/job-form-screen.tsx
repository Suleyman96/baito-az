import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import type { MyCompany } from "@baito/contracts";

import { useIsOnline } from "@/api/query-client";
import type { OwnJob, OwnJobDetail } from "@/api/responses";
import { useSession } from "@/auth/session";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { LoadProblem } from "@/components/problem";
import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";
import { PushPrompt } from "@/push/push-prompt";

import { EmployerOnly, useIsEmployer } from "./employer-only";
import { JobForm } from "./job-form";
import { useOwnCompany, useOwnJobForm, useReloadAfterChange } from "./queries";
import { useCreateJob, useUpdateJob } from "./send-job";

/** purpose: to change the job with this id, or to start a new one with its values */
type JobFormScreenProps = { title: string; id?: string; purpose: "edit" | "copy" };
type Start = { company: MyCompany; job: OwnJobDetail | null };
type FormProps = Start & { onSaved: (job: OwnJob) => void };

/** The form of a job in every state: for guests, while it loads, open, and after it was saved */
export function JobFormScreen({ title, id, purpose }: JobFormScreenProps) {
  const isEmployer = useIsEmployer();
  const online = useIsOnline();
  const reload = useReloadAfterChange();
  const company = useOwnCompany({ enabled: isEmployer });
  const source = useOwnJobForm(id, { purpose, enabled: isEmployer });
  // Kept from here on: a later answer, or none, must not take away what the user is typing
  const [start, setStart] = useState<Start | null>(null);
  const [saved, setSaved] = useState<OwnJob | null>(null);
  const [final, setFinal] = useState(false);

  if (!start && company.data && company.isFetchedAfterMount && !company.isRefetchError && (id === undefined || source.data)) {
    setStart({ company: company.data, job: source.data ?? null });
  }

  function keepSaved(job: OwnJob) {
    setSaved(job);
    reload();
  }

  function content() {
    if (!isEmployer) return <EmployerOnly>{null}</EmployerOnly>;
    if (saved) return <Saved job={saved} isNew={purpose === "copy"} />;
    if (!start) {
      return (
        <LoadProblem
          error={company.error ?? source.error}
          loading={online && (company.isFetching || source.isFetching)}
          onRetry={() => {
            void company.refetch();
            if (id !== undefined) void source.refetch();
          }}
        />
      );
    }
    if (purpose === "copy") return <NewJobForm {...start} onSaved={keepSaved} />;
    if (!start.job || final || !start.job.can.edit) return <Final id={id} />;
    return (
      <EditJobForm
        company={start.company}
        job={start.job}
        onSaved={keepSaved}
        onFinal={() => {
          setFinal(true);
          reload();
        }}
      />
    );
  }

  return (
    <Screen back title={saved ? undefined : title}>
      {content()}
    </Screen>
  );
}

function useAccountPhone() {
  const session = useSession();
  return session.status === "user" ? session.account.phone : null;
}

function NewJobForm({ onSaved, ...start }: FormProps) {
  return <JobForm {...start} copy accountPhone={useAccountPhone()} sender={useCreateJob()} onSaved={onSaved} />;
}

function EditJobForm({ job, company, onSaved, onFinal }: FormProps & { job: OwnJobDetail; onFinal: () => void }) {
  return <JobForm job={job} company={company} copy={false} accountPhone={useAccountPhone()} sender={useUpdateJob(job, onFinal)} onSaved={onSaved} />;
}

/** What happens next: an admin reads it, or it is on the site already */
function Saved({ job, isNew }: { job: OwnJob; isNew: boolean }) {
  const { ownJobs: texts } = useStrings();
  const router = useRouter();
  const savedText = job.status === "ACTIVE" ? texts.savedLive : texts.savedReview;
  return (
    <View accessibilityLiveRegion="polite">
      <EmptyState
        icon="check"
        title={isNew ? texts.created : texts.saved}
        text={isNew ? texts.createdText : savedText}
        action={{ label: texts.title, onPress: () => router.dismissTo("/my-jobs") }}
      />
      <PushPrompt onlyNew />
    </View>
  );
}

/** A completed job stays as it was */
function Final({ id }: { id: string | undefined }) {
  const { ownJobs: texts } = useStrings();
  const router = useRouter();
  return (
    <>
      <EmptyState icon="briefcase" title={texts.final} text={texts.finalText} action={{ label: texts.title, onPress: () => router.dismissTo("/my-jobs") }} />
      {id !== undefined && (
        <Button variant="quiet" label={texts.actions.copy} onPress={() => router.replace({ pathname: "/my-job/new", params: { from: id } })} />
      )}
    </>
  );
}
