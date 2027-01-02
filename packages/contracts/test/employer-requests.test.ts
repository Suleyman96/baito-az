import { describe, expect, it } from "vitest";
import type { ZodType } from "zod";
import { createJobBodySchema, endpoints, myCompanyBodySchema, sendOfferBodySchema, toFieldErrors, updateJobBodySchema, workersMapQuerySchema } from "../src";
import { examples } from "../src/examples";

const errorsOf = (schema: ZodType, input: unknown) => {
  const parsed = schema.safeParse(input);
  return parsed.success ? null : toFieldErrors(parsed.error);
};
const job = { employmentType: "PART_TIME", title: "Helper", description: "Help", category: "other", locationId: 4101, payPeriod: "MONTH" } as const;

describe("the body of a job", () => {
  it("needs little, and the rest is not given", () => {
    expect(createJobBodySchema.parse(job)).toMatchObject({ contactMethod: "PHONE", contactPhone: "", payMin: null, imageUploadIds: [] });
    expect(createJobBodySchema.parse({ ...job, workplace: null }).workplace).toBeUndefined();
    expect(updateJobBodySchema.parse(job).imageIds).toBeUndefined();
  });
  it("can be the form of a job, as it was received", () => expect(errorsOf(updateJobBodySchema, examples.getOwnJob.form)).toBeNull());
  it("names the field of each problem", () => {
    expect(errorsOf(createJobBodySchema, { employmentType: "PART_TIME", payPeriod: "MONTH" })).toEqual({ title: "titleRequired", description: "descriptionRequired", category: "categoryRequired", locationId: "locationRequired" });
    expect(errorsOf(createJobBodySchema, { ...job, workplace: { kind: "PIN", latitude: 91, longitude: 46 } })).toEqual({ workplace: "pinRequired" });
    expect(errorsOf(createJobBodySchema, { ...job, workplace: { kind: "PIN" } })).toEqual({ workplace: "pinRequired" });
    expect(errorsOf(createJobBodySchema, { ...job, payMin: "500" })).toEqual({ payMin: "salaryInvalid" });
  });
  it("has pay for the whole job only for one day, and never per month then", () => {
    expect(errorsOf(createJobBodySchema, { ...job, payPeriod: "JOB" })).toEqual({ payPeriod: "invalid" });
    expect(errorsOf(createJobBodySchema, { ...job, employmentType: "ONE_DAY" })).toEqual({ payPeriod: "invalid" });
    expect(errorsOf(createJobBodySchema, { ...job, employmentType: "ONE_DAY", payPeriod: "JOB" })).toBeNull();
  });
});

describe("the other bodies of employers", () => {
  it("check an offer", () => {
    expect(errorsOf(sendOfferBodySchema, { message: " short " })).toEqual({ message: "messageShort" });
    expect(errorsOf(sendOfferBodySchema, { message: "a".repeat(1001) })).toEqual({ message: "messageLong" });
    expect(sendOfferBodySchema.parse({ message: " Come and work with us " })).toEqual({ message: "Come and work with us", jobId: null });
  });
  it("check a company", () => {
    const company = { companyName: null, description: null, phone: null, address: null, position: null };
    expect(myCompanyBodySchema.parse(company)).toEqual({ ...company, socialLinks: {} });
    expect(errorsOf(myCompanyBodySchema, { ...company, position: { latitude: 95, longitude: 46 }, phone: "12", description: "a".repeat(1001) })).toEqual({ position: "locationInvalid", phone: "phoneInvalid", description: "descriptionLong" });
    expect(errorsOf(myCompanyBodySchema, { ...company, companyName: "!!" })).toEqual({ companyName: "companyNameInvalid" });
  });
  it("read the filters of the workers' map as the list does", () => expect(workersMapQuerySchema.parse({ payMax: "700", districts: "qax" })).toEqual({ payMax: 700, pay: "MONTH", districts: ["qax"], sort: "relevance" }));
});

describe("answers kept from before the employer's fields", () => {
  it("are still read", () => {
    const { company, newApplications, newJobDecisions, ...older } = examples.getMe;
    expect(endpoints.getMe.response.parse(older)).toEqual({ ...older, company, newApplications, newJobDecisions });
    expect(endpoints.getLocations.response.parse({ items: [{ id: 1, name: "Car" }] })).toEqual({ items: [{ id: 1, name: "Car", center: null }] });
  });
});
