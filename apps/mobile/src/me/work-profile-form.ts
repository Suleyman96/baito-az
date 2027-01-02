import { parseAmount, type BodyOf, type Me, type OwnWorkerProfile } from "@baito/contracts";

import { today, type Day } from "@/jobs/calendar";

import { linksBody, typedLinks } from "./social-links";

/** A photo of the user's work: one the server has, or one that is sent and joins the profile when the form is saved */
export type WorkPhoto = { kind: "kept"; id: string; uri: string } | { kind: "new"; id: string; uri: string };

/** The form's fields. Numbers are texts here, as they are typed */
export type WorkProfileValues = {
  /** Asked for only when the account has none, since a work profile needs one */
  phone: string;
  primaryProfession: string | null;
  additionalProfessions: string[];
  skills: string[];
  experience: string;
  workHistory: string;
  certificates: string;
  bio: string;
  ageRange: OwnWorkerProfile["ageRange"];
  availableDays: OwnWorkerProfile["availableDays"];
  /** null: now */
  availableFrom: Day | null;
  district: string | null;
  place: { id: number; name: string } | null;
  preferredDistricts: string[];
  commute: string;
  willingToRelocate: boolean;
  workTypes: OwnWorkerProfile["workTypes"];
  workplace: OwnWorkerProfile["workplace"];
  pay: string;
  payPeriod: OwnWorkerProfile["expectedPay"]["period"];
  photos: WorkPhoto[];
  visible: boolean;
};

/** Like on the website, a new profile is shown to employers only when its owner says so */
const emptyValues: Omit<WorkProfileValues, "phone"> = {
  primaryProfession: null,
  additionalProfessions: [],
  skills: [],
  experience: "",
  workHistory: "",
  certificates: "",
  bio: "",
  ageRange: null,
  availableDays: [],
  availableFrom: null,
  district: null,
  place: null,
  preferredDistricts: [],
  commute: "",
  willingToRelocate: false,
  workTypes: [],
  workplace: "ONSITE",
  pay: "",
  payPeriod: "MONTH",
  photos: [],
  visible: false,
};

/** A number as it is typed */
export const toText = (value: number | null, separator = ".") => (value === null ? "" : String(value).replace(".", separator));

export function toFormValues({ phone, workerProfile: profile }: Me, decimalSeparator: string): WorkProfileValues {
  if (!profile) return { ...emptyValues, phone: phone ?? "" };
  const { place, expectedPay, availableFrom } = profile;
  return {
    phone: phone ?? "",
    primaryProfession: profile.primaryProfession,
    additionalProfessions: profile.additionalProfessions,
    skills: profile.skills,
    experience: toText(profile.experienceYears),
    workHistory: profile.workHistory ?? "",
    certificates: profile.certificates ?? "",
    bio: profile.bio ?? "",
    ageRange: profile.ageRange,
    availableDays: profile.availableDays,
    availableFrom: availableFrom && availableFrom > today() ? availableFrom : null,
    district: place.district,
    place: place.locationId === null ? null : { id: place.locationId, name: place.name ?? "" },
    preferredDistricts: profile.preferredDistricts,
    commute: toText(profile.maxCommuteKm),
    willingToRelocate: profile.willingToRelocate,
    workTypes: profile.workTypes,
    workplace: profile.workplace,
    pay: toText(expectedPay.amount, decimalSeparator),
    payPeriod: expectedPay.period,
    photos: profile.portfolio.map(({ id, url }) => ({ kind: "kept", id, uri: url })),
    visible: profile.visible,
  };
}

/** NaN for what is not a number: the contract's rules refuse it at the right field */
export const toNumber = (text: string) => (text.trim() === "" ? null : Number(text.trim()));

/** The request replaces the whole profile, so everything is in it, also the name and links, which this form only passes on */
export function toBody(values: WorkProfileValues, me: Me): BodyOf<"saveWorkerProfile"> {
  const photoIds = (kind: WorkPhoto["kind"]) =>
    values.photos.filter((photo) => photo.kind === kind).map(({ id }) => id);
  const amount = parseAmount(values.pay);
  return {
    name: me.name,
    phone: values.phone,
    socialLinks: linksBody(typedLinks(me.socialLinks)),
    ageRange: values.ageRange,
    bio: values.bio,
    // An empty one is refused as missing
    primaryProfession: values.primaryProfession ?? "",
    additionalProfessions: values.additionalProfessions,
    skills: values.skills,
    experienceYears: toNumber(values.experience),
    workHistory: values.workHistory,
    certificates: values.certificates,
    district: values.district ?? "",
    locationId: values.place?.id ?? null,
    preferredDistricts: values.preferredDistricts,
    maxCommuteKm: toNumber(values.commute),
    willingToRelocate: values.willingToRelocate,
    workTypes: values.workTypes,
    availableFrom: values.availableFrom,
    availableDays: values.availableDays,
    expectedPay: { amount: amount === undefined ? NaN : amount, period: values.payPeriod },
    workplace: values.workplace,
    visible: values.visible,
    portfolioImageIds: photoIds("kept"),
    portfolioUploadIds: photoIds("new"),
  };
}
