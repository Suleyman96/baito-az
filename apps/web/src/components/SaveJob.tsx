import { Suspense } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { t } from "@/lib/format";
import { getJobFlags } from "@/server/services/job-flags";
import { HeartButton } from "./HeartButton";

export type SavedJobs = Promise<{ guest: boolean; ids: Set<string> }>;

/**
 * Which of these jobs the visitor has saved, asked once for a whole list. Do not await it: pass it on to the
 * hearts, which stream in after the jobs, so a list never waits for the login.
 */
export async function getSaved(jobIds: string[]): SavedJobs {
  const user = await getCurrentUser();
  const flags = await getJobFlags(user, jobIds);
  return { guest: !user, ids: new Set(jobIds.filter((id) => flags.get(id)?.saved)) };
}

/** All jobs the visitor has saved, for a list that is put together in the browser. Not awaited either. */
export async function getAllSaved(): Promise<AllSaved> {
  const user = await getCurrentUser();
  const saved = user ? await db.savedJob.findMany({ where: { userId: user.id }, select: { jobId: true } }) : [];
  return { guest: !user, ids: saved.map(({ jobId }) => jobId) };
}

export type AllSaved = { guest: boolean; ids: string[] };

const LOOK = {
  /** White circle on a category's color */
  round: { place: "size-11 rounded-full bg-background", icon: "size-5.5" },
  /** The same on a job's own page, as large as the back button opposite */
  page: { place: "size-11.5 rounded-full bg-background", icon: "size-5.5" },
  plain: { place: "size-11", icon: "size-5.5" },
};

type Props = {
  job: { id: string; title: string };
  saved: SavedJobs;
  lang: Locale;
  dict: Dictionary;
  look: keyof typeof LOOK;
  /** Where it stands: absolute, in a positioned parent */
  className: string;
  next?: string;
  focusAfterUnsave?: string;
};

/**
 * The heart of a job. It stands next to the job's link, never inside it. Until the visitor's saved jobs are known it
 * can already be used: saving a job twice changes nothing.
 */
export function SaveJob({ saved, ...heart }: Props) {
  return (
    <Suspense fallback={<JobHeart {...heart} saved={false} guest={false} />}>
      <LoadedHeart {...heart} saved={saved} />
    </Suspense>
  );
}

async function LoadedHeart({ saved, ...heart }: Props) {
  const { guest, ids } = await saved;
  return <JobHeart {...heart} saved={ids.has(heart.job.id)} guest={guest} />;
}

function JobHeart({ job, saved, guest, lang, dict, look, className, next, focusAfterUnsave }: Omit<Props, "saved"> & { saved: boolean; guest: boolean }) {
  const s = dict.saved;
  return (
    <HeartButton
      jobId={job.id}
      lang={lang}
      saved={saved}
      guest={guest}
      next={next}
      texts={{ save: t(s.save, { title: job.title }), unsave: t(s.unsave, { title: job.title }), unavailable: dict.apply.errors.jobUnavailable, failed: s.failed }}
      className={`${className} ${LOOK[look].place}`}
      iconClassName={LOOK[look].icon}
      focusAfterUnsave={focusAfterUnsave}
    />
  );
}
