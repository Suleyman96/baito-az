import {
  AVAILABILITY_FILTERS,
  EMPLOYMENT_TYPES,
  EXPECTED_PAY_PERIODS,
  parseAmount,
  WORKER_SORTS,
  type EmploymentType,
  type QueryOf,
} from "@baito/contracts";

export type WorkerFilters = {
  text: string;
  group: string | null;
  profession: string | null;
  districts: string[];
  types: EmploymentType[];
  minExperience: number | null;
  pay: (typeof EXPECTED_PAY_PERIODS)[number] | null;
  /** As typed; it means something only within one pay period */
  payMax: string;
  availability: (typeof AVAILABILITY_FILTERS)[number] | null;
  sort: (typeof WORKER_SORTS)[number];
};

export const noWorkerFilters: WorkerFilters = {
  text: "",
  group: null,
  profession: null,
  districts: [],
  types: [],
  minExperience: null,
  pay: null,
  payMax: "",
  availability: null,
  sort: "relevance",
};

/** Years, as on the website */
export const experienceSteps = [1, 3, 5, 10] as const;

/** Applies a change and drops what no longer fits it */
export function changeWorkerFilters(filters: WorkerFilters, change: Partial<WorkerFilters>): WorkerFilters {
  const next = { ...filters, ...change };
  if (change.group !== undefined && change.group !== filters.group) next.profession = null;
  if (change.pay !== undefined && change.pay !== filters.pay) next.payMax = "";
  return next;
}

/** How many filters are set in the filter sheet. The text has its own field, and pay with its amount is one */
export const countWorkerFilters = ({ group, profession, districts, types, minExperience, pay, availability }: WorkerFilters): number =>
  districts.length + types.length + [group, profession, minExperience, pay, availability].filter((value) => value !== null).length;

export type WorkersQuery = NonNullable<QueryOf<"getWorkersMap">>;

/** The filters as the API takes them, without those that are not set, so that equal filters share one cache entry */
export function toWorkersQuery(filters: WorkerFilters): WorkersQuery {
  const { text, group, profession, districts, types, minExperience, pay, payMax, availability, sort } = filters;
  // What is half typed or wrong is not sent: the field says so itself
  const amount = pay ? parseAmount(payMax) : null;
  return {
    ...(text.trim() ? { q: text.trim().slice(0, 100) } : {}),
    // The server would use only the profession
    ...(profession ? { profession } : group ? { professionGroup: group } : {}),
    ...(districts.length ? { districts: [...districts].sort() } : {}),
    ...(types.length ? { types: [...types].sort() } : {}),
    ...(minExperience !== null ? { minExperience } : {}),
    ...(pay ? { pay } : {}),
    ...(amount ? { payMax: amount } : {}),
    ...(availability ? { availability } : {}),
    ...(sort !== "relevance" ? { sort } : {}),
  };
}

export type WorkerSearchParams = Partial<
  Record<"q" | "group" | "profession" | "districts" | "types" | "minExperience" | "pay" | "payMax" | "availability" | "sort", string>
>;

/** For the address of the list or the map, so that one opens with the filters of the other */
export function toWorkerParams({ text, group, profession, districts, types, minExperience, pay, payMax, availability, sort }: WorkerFilters): WorkerSearchParams {
  const params = {
    q: text.trim(),
    group,
    profession,
    districts: districts.join(","),
    types: types.join(","),
    minExperience: minExperience === null ? "" : String(minExperience),
    pay,
    payMax,
    availability,
    sort: sort === "relevance" ? "" : sort,
  };
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value));
}

/** The filters another screen opens the search with. Unknown values, for example from an old link, are left out */
export function readWorkerParams(params: WorkerSearchParams): WorkerFilters {
  const list = (value: string | undefined) => value?.split(",").filter(Boolean) ?? [];
  const pay = EXPECTED_PAY_PERIODS.find((period) => period === params.pay) ?? null;
  return {
    text: params.q ?? "",
    group: params.group ?? null,
    profession: params.profession ?? null,
    districts: list(params.districts),
    types: EMPLOYMENT_TYPES.filter((type) => list(params.types).includes(type)),
    minExperience: experienceSteps.find((years) => String(years) === params.minExperience) ?? null,
    pay,
    payMax: pay ? (params.payMax ?? "") : "",
    availability: AVAILABILITY_FILTERS.find((value) => value === params.availability) ?? null,
    sort: WORKER_SORTS.find((value) => value === params.sort) ?? "relevance",
  };
}
