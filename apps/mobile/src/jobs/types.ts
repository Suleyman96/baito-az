import type { CategoryName } from "@baito/tokens";

export type EmploymentType = "ONE_DAY" | "PART_TIME" | "FULL_TIME";
export type PayPeriod = "MONTH" | "DAY" | "HOUR" | "JOB";

export type Job = {
  id: string;
  title: string;
  company: string;
  category: CategoryName;
  employmentType: EmploymentType;
  /** In manat; payMax is set only when the pay is a range */
  payMin: number;
  payMax?: number;
  payPeriod: PayPeriod;
  place: string;
  /** From the user's location; missing when the job is in another city */
  distanceKm?: number;
  /** Day of a one-day job, YYYY-MM-DD */
  date?: string;
  /** HH:MM; an end at or before the start is on the next day */
  startTime?: string;
  endTime?: string;
  workersNeeded?: number;
  /** Free text from the employer */
  schedule?: string;
  description: string;
  requirements: string[];
};
