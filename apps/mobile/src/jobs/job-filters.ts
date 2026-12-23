import {
  EMPLOYMENT_TYPES,
  PAY_PERIODS,
  type EmploymentType,
  type PayPeriod,
  type QueryOf,
} from "@baito/contracts";

export type JobFilters = {
  text: string;
  types: EmploymentType[];
  categories: string[];
  districts: string[];
  /** A town or village; only together with exactly one district, the one it is in */
  place: { id: number; name: string } | null;
  pay: PayPeriod | null;
  payMin: number | null;
};

export const noFilters: JobFilters = {
  text: "",
  types: [],
  categories: [],
  districts: [],
  place: null,
  pay: null,
  payMin: null,
};

/** Amounts to choose from; they mean something only within one pay period */
export const payMinimums: Record<PayPeriod, readonly number[]> = {
  MONTH: [300, 500, 800, 1000],
  DAY: [30, 40, 50],
  HOUR: [3, 5, 8],
  JOB: [30, 50, 100],
};

/** Applies a change and drops what no longer fits it */
export function changeFilters(filters: JobFilters, change: Partial<JobFilters>): JobFilters {
  const next = { ...filters, ...change };
  if (change.districts) next.place = null;
  if (change.pay !== undefined && change.pay !== filters.pay) next.payMin = null;
  return next;
}

export const toggle = <Item>(items: Item[], item: Item): Item[] =>
  items.includes(item) ? items.filter((other) => other !== item) : [...items, item];

/** How many filters are set in the filter sheet. The text has its own field, and pay with its amount is one */
export const countFilters = ({ types, categories, districts, place, pay }: JobFilters): number =>
  types.length + categories.length + districts.length + (place ? 1 : 0) + (pay ? 1 : 0);

/** The filters as the API takes them, without those that are not set, so that equal filters share one cache entry */
export function toJobsQuery(filters: JobFilters): NonNullable<QueryOf<"getJobs">> {
  const { text, types, categories, districts, place, pay, payMin } = filters;
  const sorted = <Item extends string>(items: Item[]) => [...items].sort();
  return {
    ...(text.trim() ? { q: text.trim().slice(0, 100) } : {}),
    ...(types.length ? { types: sorted(types) } : {}),
    ...(categories.length ? { categories: sorted(categories) } : {}),
    ...(districts.length ? { districts: sorted(districts) } : {}),
    ...(place ? { locationId: place.id } : {}),
    ...(pay ? { pay } : {}),
    ...(pay && payMin !== null ? { payMin } : {}),
  };
}

export type SearchParams = { q?: string; types?: string; categories?: string; districts?: string; pay?: string };

/** The filters another screen opens the search with. Unknown values, for example from an old link, are left out */
export function readSearchParams(params: SearchParams): JobFilters {
  const list = (value: string | undefined) => value?.split(",").filter(Boolean) ?? [];
  return {
    ...noFilters,
    text: params.q ?? "",
    types: EMPLOYMENT_TYPES.filter((type) => list(params.types).includes(type)),
    categories: list(params.categories),
    districts: list(params.districts),
    pay: PAY_PERIODS.find((period) => period === params.pay) ?? null,
  };
}
