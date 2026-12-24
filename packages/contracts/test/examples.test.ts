import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ZodType } from "zod";
import { API_BASE_PATH, endpoints, ERROR_CODES, CONTACT_METHODS, errorResponseSchema, jobContactSchema, type EndpointKey } from "../src";
import { errorExamples, examples, jobContactExamples } from "../src/examples";

const keys = Object.keys(endpoints) as EndpointKey[];

describe("examples", () => {
  it("cover every endpoint and nothing else", () => expect(Object.keys(examples).sort()).toEqual([...keys].sort()));

  it.each(keys)("%s matches its schema exactly", (key) => {
    const schema: ZodType | null = endpoints[key].response;
    const example: unknown = examples[key];
    if (!schema) return expect(example).toBeNull();
    // Equal, so an example has no field that the contract does not know
    expect(schema.parse(example)).toEqual(example);
    // Survives JSON: no Date, no undefined
    expect(JSON.parse(JSON.stringify(example))).toEqual(example);
  });

  it.each(CONTACT_METHODS)("a job's %s contact matches its schema exactly", (method) => {
    expect(jobContactSchema.parse(jobContactExamples[method])).toEqual(jobContactExamples[method]);
    expect(jobContactExamples[method].method).toBe(method);
  });

  it("SITE_ONLY with a number breaks the contract", () => {
    expect(jobContactSchema.safeParse({ method: "SITE_ONLY", phone: "+994500000001" }).success).toBe(false);
  });

  it.each(ERROR_CODES)("%s error matches the error schema", (code) => {
    expect(errorResponseSchema.parse(errorExamples[code])).toEqual(errorExamples[code]);
    expect(errorExamples[code].error.code).toBe(code);
  });
});

describe("endpoints", () => {
  it("are unique and answer 204 only without a body", () => {
    const addresses = keys.map((key) => `${endpoints[key].method} ${endpoints[key].path}`);
    expect(new Set(addresses).size).toBe(addresses.length);
    for (const key of keys) if (endpoints[key].status === 204) expect(endpoints[key].response).toBeNull();
  });

  it("are all listed in docs/api.md with their login rule", () => {
    const rows = readFileSync(new URL("../../../docs/api.md", import.meta.url), "utf8")
      .split("\n")
      .flatMap((line) => /^\| `(\w+)` \| `(\w+) ([^`]+)` \| (\w+) \|/.exec(line)?.slice(1).join(" ") ?? []);
    expect(rows.sort()).toEqual(keys.map((key) => `${key} ${endpoints[key].method} ${endpoints[key].path} ${endpoints[key].auth}`).sort());
    expect(API_BASE_PATH).toBe("/api/v1");
  });
});
