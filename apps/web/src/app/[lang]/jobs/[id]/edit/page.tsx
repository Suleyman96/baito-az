import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { JobFormLoader } from "@/components/JobFormLoader";
import { PageHeader } from "@/components/PageHeader";
import { PanelsSkeleton } from "@/components/Skeletons";
import { pageClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { updateJob } from "@/lib/job-actions";
import { jobToFormValues } from "@/lib/job-form";
import { getOwnedJob } from "@/lib/jobs";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).manageJob.editTitle };
}

export default async function EditJobPage({ params }: PageProps<"/[lang]/jobs/[id]/edit">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className={`${pageClass} mx-auto max-w-3xl`}>
      <PageHeader title={dict.manageJob.editTitle} subtitle={dict.manageJob.editNote} />
      <Suspense fallback={<PanelsSkeleton label={dict.home.loading} heading={false} />}>
        <EditJob lang={lang} dict={dict} params={params} />
      </Suspense>
    </div>
  );
}

async function EditJob({ lang, dict, params }: { lang: Locale; dict: Dictionary; params: PageProps<"/[lang]/jobs/[id]/edit">["params"] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/jobs/${id}/edit`)}`);
  // Someone else's job looks the same as a missing one
  const job = await getOwnedJob(user.id, id);
  if (!job) notFound();
  // A completed job is final (updateJob refuses it too)
  if (job.status === "COMPLETED") redirect(`/${lang}/my/jobs`);

  return (
    <JobFormLoader
      userId={user.id}
      lang={lang}
      dict={dict}
      action={updateJob.bind(null, job.id)}
      initial={jobToFormValues(job)}
      existingImages={job.images.map((i) => i.id)}
      submitLabel={dict.manageJob.save}
    />
  );
}
