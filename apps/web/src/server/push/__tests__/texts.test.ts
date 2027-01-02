import { describe, expect, it } from "vitest";
import { NotificationType } from "@/generated/prisma/enums";
import { locales } from "@/i18n/config";
import { newMessageText, pushText } from "../texts";

describe("pushText", () => {
  it.each(locales)("has a finished text for everything in %s", (locale) => {
    const all = Object.values(NotificationType).flatMap((type) =>
      (type === "APPLICATION_STATUS" ? ["REVIEWED", "ACCEPTED", "REJECTED"] : [undefined]).map((applicationStatus) => pushText(locale, { type, applicationStatus, jobTitle: "Ofisiant" })),
    );
    for (const text of all) {
      expect(text?.title).toBeTruthy();
      expect(text?.body).toContain("Ofisiant");
      expect(text?.body).not.toMatch(/[{}]/);
    }
    for (const type of ["NEW_OFFER", "OFFER_REPLY", "OFFER_CANCELLED"] as const) expect(pushText(locale, { type, jobTitle: null })?.body).not.toMatch(/[{}]|null|«|“/);
  });

  it("does not say no on a locked screen", () => {
    const { title, body } = pushText("en", { type: "APPLICATION_STATUS", applicationStatus: "REJECTED", jobTitle: "Waiter" })!;
    expect(title + body).not.toMatch(/reject|declin/i);
  });

  it("says nothing about an answer that was taken back", () => {
    for (const applicationStatus of ["NEW", "WITHDRAWN", undefined]) expect(pushText("en", { type: "APPLICATION_STATUS", applicationStatus, jobTitle: "Waiter" })).toBeNull();
  });

  it("uses Azerbaijani for a language the site does not have", () => {
    expect(pushText("de", { type: "NEW_APPLICATION", jobTitle: "A" })).toEqual(pushText("az", { type: "NEW_APPLICATION", jobTitle: "A" }));
  });

  it.each(locales)("has a text for a new message in %s", (locale) => {
    const { title, body } = newMessageText(locale);
    expect(title && body).toBeTruthy();
    expect(title + body).not.toMatch(/[{}]/);
  });
});
