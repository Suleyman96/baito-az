import type { CategoryName } from "@baito/tokens";

import type { EmploymentType, Job } from "./types";

export type JobFilters = {
  query: string;
  category: CategoryName | null;
  employmentType: EmploymentType | null;
};

export const noFilters: JobFilters = { query: "", category: null, employmentType: null };

export function hasFilters(filters: JobFilters): boolean {
  return Boolean(filters.query.trim() || filters.category || filters.employmentType);
}

/** Azerbaijani has a dotted and a dotless i ("İş", "Qızıl"); one letter for all of them finds both spellings */
function normalize(text: string): string {
  return text.replace(/[İIı]/g, "i").toLowerCase();
}

export function filterJobs(jobs: Job[], { query, category, employmentType }: JobFilters): Job[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return jobs.filter((job) => {
    const text = normalize(`${job.title} ${job.company} ${job.place}`);
    return (
      words.every((word) => text.includes(word)) &&
      (!category || job.category === category) &&
      (!employmentType || job.employmentType === employmentType)
    );
  });
}
