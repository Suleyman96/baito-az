import { useLocalSearchParams, useRouter } from "expo-router";

import { EmployerOnly } from "@/auth/employer-only";
import { ApplicationsList } from "@/hiring/applications-list";
import { HiringNav, type HiringPart } from "@/hiring/hiring-nav";
import { WorkersList } from "@/hiring/workers-list";
import { useStrings } from "@/i18n";

/** Who applied and who was hired */
export default function HiringScreen() {
  const { hiring: texts } = useStrings();
  return (
    <EmployerOnly tab title={texts.title} icon="people" guestText={texts.guestText}>
      <Hiring />
    </EmployerOnly>
  );
}

function Hiring() {
  const router = useRouter();
  // The address keeps the open part while the user is in another tab, and lets a link choose it
  const { view, jobId } = useLocalSearchParams<{ view?: string; jobId?: string }>();
  const show = (part: HiringPart) => router.setParams({ view: part });

  return view === "workers" ? (
    <WorkersList nav={<HiringNav part="workers" onChange={show} />} onSeeApplications={() => show("applications")} />
  ) : (
    <ApplicationsList
      nav={<HiringNav part="applications" onChange={show} />}
      jobId={jobId || undefined}
      onShowAll={() => router.setParams({ jobId: undefined })}
    />
  );
}
