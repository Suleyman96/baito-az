import { describe, expect, it } from "vitest";
import { loginReason } from "../auth/login-reason";

describe("loginReason", () => {
  it("names the page in every language", () => {
    for (const lang of ["az", "en", "ja", "ru"]) {
      expect(loginReason(`/${lang}/my/saved`)).toBe("loginForSaved");
      expect(loginReason(`/${lang}/my/applications`)).toBe("loginForApplications");
    }
  });

  it.each([undefined, "", "/", "/az", "/my/saved", "/xx/my/saved", "/az/my/saved/more", "/az/my/saved?x=1", "/az/my/applications/abc", "/az/my/offers", "//evil.example/az/my/saved", "https://evil.example/az/my/saved"])("says nothing for %s", (next) => {
    expect(loginReason(next)).toBeUndefined();
  });
});
