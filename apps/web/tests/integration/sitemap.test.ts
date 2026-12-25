import { expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { createEmployer, createJob } from "./data";

const paths = async () => (await sitemap()).map(({ url }) => new URL(url).pathname);

it("the sitemap has the public jobs in every language, and no others", async () => {
  const employer = await createEmployer();
  const listed = await createJob(employer);
  const pending = await createJob(employer, { status: "PENDING" });
  const over = await createJob(employer, { expiresAt: new Date(Date.now() - 1000) });

  const all = await paths();
  for (const lang of ["az", "en", "ja", "ru"]) {
    expect(all).toContain(`/${lang}`);
    expect(all).toContain(`/${lang}/jobs/${listed.id}`);
  }
  expect(all.filter((path) => path.includes(pending.id) || path.includes(over.id))).toEqual([]);
});

it("the sitemap names no people or companies", async () => {
  const employer = await createEmployer();
  await createJob(employer);
  expect((await paths()).filter((path) => /\/(companies|workers)\/./.test(path))).toEqual([]);
});

it("robots.txt leads to the sitemap", async () => {
  expect((await robots()).sitemap).toMatch(/^https?:\/\/[^/]+\/sitemap\.xml$/);
});
