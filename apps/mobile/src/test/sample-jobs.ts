import type { JobCard, JobDetail, JobsPage, QueryOf } from "@baito/contracts";
import { examples } from "@baito/contracts/examples";

// FOR TESTS ONLY: metro.config.js keeps this folder out of releases. The contract's four example jobs, repeated
// until there are enough for several pages.

type JobsQuery = NonNullable<QueryOf<"getJobs">>;

const jobCount = 46;
const day = 24 * 60 * 60 * 1000;
const districts = ["zaqatala", "sheki", "qax", "baki", "balaken"];
const extraCategories = ["transport", "education", "construction", "healthcare", "it", "office"];
const originalCount = examples.getJobs.items.length;

function repeatJob(index: number): JobCard {
  const original = examples.getJobs.items[index % originalCount] as JobCard;
  const round = Math.floor(index / originalCount);
  // Examples have fixed dates; work that is about to start must stay in the future
  const workStart = original.workStart && new Date(Math.ceil(Date.now() / day + index / 3) * day + 5 * 60 * 60 * 1000).toISOString();
  if (round === 0) return { ...original, workStart };
  const district = districts[index % districts.length] as string;
  return {
    ...original,
    id: `${original.id}-${round}`,
    title: `${original.title} ${round + 1}`,
    category: index % 3 === 0 ? (extraCategories[round % extraCategories.length] as string) : original.category,
    place: district === original.place.district ? original.place : { district, locationId: null, name: null },
    distanceMeters: original.distanceMeters && original.distanceMeters + round * 700,
    pay: original.pay.min ? { ...original.pay, min: original.pay.min + round * 5, max: original.pay.max && original.pay.max + round * 5 } : original.pay,
    workStart,
  };
}

const allJobs = () => Array.from({ length: jobCount }, (_, index) => repeatJob(index));

const fold = (text: string) => text.replace(/[İIı]/g, "i").toLowerCase();
const has = (values: readonly string[] | undefined, value: string) => !values || values.includes(value);

function findJobs(query: JobsQuery): JobCard[] {
  const found = allJobs().filter(
    (job) =>
      fold(`${job.title} ${job.company.name}`).includes(fold(query.q ?? "")) &&
      has(query.types, job.employmentType) &&
      has(query.categories, job.category) &&
      has(query.districts, job.place.district) &&
      (!query.locationId || job.place.locationId === query.locationId) &&
      (!query.pay || job.pay.period === query.pay) &&
      (!query.payMin || (job.pay.max ?? job.pay.min ?? 0) >= query.payMin),
  );
  if (query.sort === "distance") return found.sort((a, b) => (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity));
  if (query.sort !== "workStart") return found;
  return found.filter((job) => job.workStart).sort((a, b) => (a.workStart ?? "").localeCompare(b.workStart ?? ""));
}

export function getSamplePage(query: JobsQuery): JobsPage {
  const start = Number(query.cursor ?? 0);
  const end = start + (query.limit ?? 20);
  const jobs = findJobs(query);
  return { items: jobs.slice(start, end), nextCursor: end < jobs.length ? String(end) : null };
}

/** null: there is no such job */
export function getSampleJob(id: string): JobDetail | null {
  const job = allJobs().find((candidate) => candidate.id === id);
  if (!job) return null;
  // Like the server, which keeps a private person's street to itself
  const address = job.company.isPrivatePerson ? null : examples.getJob.address;
  return { ...examples.getJob, ...job, address, myApplication: null };
}
