import { describe, expect, it } from "vitest";
import { accountSchema, companySchema, normalizePhone, parseIdentifier, passwordChangeSchema, registerSchema, safeNext } from "../auth/validation";

describe("normalizePhone", () => {
  it.each(["050 123 45 67", "+994 50 123-45-67", "994501234567", "501234567", "(055) 123 45 67"])("accepts %s", (input) => {
    expect(normalizePhone(input)).toMatch(/^\+994(50|55)1234567$/);
  });

  it.each(["12345", "012 123 45 67", "050 123 45 6", "abc", "+7 900 123 45 67"])("rejects %s", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});

describe("registerSchema", () => {
  const base = { role: "SEEKER", name: "Əli Məmmədov", email: "", phone: "", password: "secret123", companyName: "", acceptTerms: "on" };
  const errors = (input: object) => {
    const result = registerSchema.safeParse(input);
    return result.success ? [] : result.error.issues.map((i) => `${String(i.path[0])}:${i.message}`);
  };

  it("accepts phone only and normalizes it", () => {
    const result = registerSchema.parse({ ...base, phone: "050 123 45 67" });
    expect(result).toMatchObject({ phone: "+994501234567", email: undefined });
  });

  it("accepts email only and lowercases it", () => {
    expect(registerSchema.parse({ ...base, email: " Ali@Mail.AZ " }).email).toBe("ali@mail.az");
  });

  it("requires the Terms of Use and Privacy Policy to be accepted", () => {
    expect(errors({ ...base, phone: "0501234567", acceptTerms: "" })).toEqual(["acceptTerms:termsRequired"]);
    expect(errors({ ...base, phone: "0501234567", acceptTerms: "yes" })).toEqual(["acceptTerms:termsRequired"]);
  });

  it("requires an email or a phone", () => {
    expect(errors(base)).toEqual(["email:contactRequired"]);
    expect(errors({ ...base, whatsappPhone: "+90 532 123 45 67" })).toEqual([]);
    expect(errors({ ...base, whatsappPhone: "532 123 45 67" })).toEqual(["whatsappPhone:whatsappInvalid"]);
    // The contact number is always from Azerbaijan
    expect(errors({ ...base, phone: "+90 532 123 45 67" })).toEqual(["phone:phoneInvalid"]);
  });

  it("lets employers leave the company name empty (private persons)", () => {
    expect(registerSchema.parse({ ...base, phone: "0501234567", role: "EMPLOYER" }).companyName).toBeUndefined();
    expect(registerSchema.parse({ ...base, phone: "0501234567", role: "EMPLOYER", companyName: " Bərəkət " }).companyName).toBe("Bərəkət");
  });

  it("ignores a company name left over from switching to job seeker", () => {
    const input = { ...base, phone: "0501234567", companyName: "Shop 😀" };
    expect(registerSchema.parse(input).companyName).toBeUndefined();
    expect(errors({ ...input, role: "EMPLOYER" })).toEqual(["companyName:companyNameInvalid"]);
  });

  it("reports invalid fields with dictionary keys", () => {
    expect(errors({ ...base, name: "A", email: "nope", phone: "123", password: "short" })).toEqual(
      expect.arrayContaining(["name:nameInvalid", "email:emailInvalid", "phone:phoneInvalid", "password:passwordShort"]),
    );
    expect(errors({ ...base, phone: "0501234567", name: "  " })).toEqual(["name:nameRequired"]);
  });

  it("accepts letters only in a name, and stores it with single spaces", () => {
    expect(errors({ ...base, phone: "0501234567", name: "Əli123" })).toEqual(["name:nameInvalid"]);
    expect(errors({ ...base, phone: "0501234567", name: "12345" })).toEqual(["name:nameInvalid"]);
    expect(registerSchema.parse({ ...base, phone: "0501234567", name: "  Anna-Mariya   O'Neil " }).name).toBe("Anna-Mariya O'Neil");
  });

  it("wants a password with a letter and a digit, within bcrypt's 72 bytes", () => {
    expect(errors({ ...base, phone: "0501234567", password: "abcdefgh" })).toEqual(["password:passwordWeak"]);
    expect(errors({ ...base, phone: "0501234567", password: `a1${"ə".repeat(40)}` })).toEqual(["password:passwordLong"]);
  });

  it("refuses company names with characters real names do not use", () => {
    expect(errors({ ...base, phone: "0501234567", role: "EMPLOYER", companyName: "Market <b>" })).toEqual(["companyName:companyNameInvalid"]);
    expect(errors({ ...base, phone: "0501234567", role: "EMPLOYER", companyName: "x".repeat(101) })).toEqual(["companyName:companyNameLong"]);
  });

  it("refuses an email longer than 254 characters", () => {
    expect(errors({ ...base, email: `${"a".repeat(250)}@x.az` })).toEqual(["email:emailInvalid"]);
  });

  it("treats an unknown role as job seeker, so nobody can sign up as admin", () => {
    expect(registerSchema.parse({ ...base, phone: "0501234567", role: "ADMIN" }).role).toBe("SEEKER");
  });
});

describe("parseIdentifier", () => {
  it("detects email and phone", () => {
    expect(parseIdentifier("Ali@Mail.az")).toEqual({ email: "ali@mail.az" });
    expect(parseIdentifier("050 123 45 67")).toEqual({ phone: "+994501234567" });
    expect(parseIdentifier("+90 532 123 45 67")).toEqual({ phone: "+905321234567" });
    expect(parseIdentifier("hello")).toBeNull();
  });
});

describe("safeNext", () => {
  it("allows same-site paths only", () => {
    expect(safeNext("/az/jobs/1", "/az")).toBe("/az/jobs/1");
    expect(safeNext("https://evil.example", "/az")).toBe("/az");
    expect(safeNext("//evil.example", "/az")).toBe("/az");
    expect(safeNext("/\\evil.example", "/az")).toBe("/az");
    expect(safeNext(undefined, "/az")).toBe("/az");
  });

  it("refuses characters browsers strip from URLs", () => {
    // A browser reads "/\t/evil.example" as "//evil.example", another site
    expect(safeNext("/\t/evil.example", "/az")).toBe("/az");
    expect(safeNext("/\n/evil.example", "/az")).toBe("/az");
    expect(safeNext("/\r/evil.example", "/az")).toBe("/az");
    expect(safeNext("/ /evil.example", "/az")).toBe("/az");
    expect(safeNext("/az/jobs?q=sat%C4%B1%C5%9F", "/az")).toBe("/az/jobs?q=sat%C4%B1%C5%9F");
  });
});

describe("profile schemas", () => {
  it("keeps at least one contact and normalizes the phone", () => {
    expect(accountSchema.parse({ name: "Əli", email: "", phone: "055 222 33 44" })).toEqual({ name: "Əli", email: undefined, phone: "+994552223344" });
    const empty = accountSchema.safeParse({ name: "Əli", email: "", phone: "" });
    // Whether another way to log in is left is known only to the database
    expect(empty.success).toBe(true);
  });

  it("allows an empty company name and limits the description", () => {
    expect(companySchema.parse({ companyName: "", description: "", phone: "" })).toEqual({ companyName: undefined, description: undefined, phone: undefined });
    const long = companySchema.safeParse({ companyName: "", description: "x".repeat(1001), phone: "" });
    expect(long.success ? [] : long.error.issues.map((i) => i.message)).toEqual(["descriptionLong"]);
  });

  it("accepts an optional address and a complete, in-range map point", () => {
    const empty = { companyName: "", description: "", phone: "" };
    expect(companySchema.parse({ ...empty, address: "", latitude: "", longitude: "" })).toMatchObject({ address: undefined, latitude: undefined, longitude: undefined });
    expect(companySchema.parse({ ...empty, address: " Zaqatala, Car ", latitude: "41.6314", longitude: "46.6433" })).toMatchObject({
      address: "Zaqatala, Car",
      latitude: 41.6314,
      longitude: 46.6433,
    });
    const messages = (input: object) => {
      const r = companySchema.safeParse({ ...empty, ...input });
      return r.success ? [] : r.error.issues.map((i) => i.message);
    };
    expect(messages({ latitude: "41.6" })).toEqual(["locationInvalid"]);
    expect(messages({ latitude: "123", longitude: "46" })).toEqual(["locationInvalid"]);
    expect(messages({ latitude: "abc", longitude: "46" })).toEqual(["locationInvalid"]);
    expect(messages({ address: "x".repeat(201) })).toEqual(["addressLong"]);
  });

  it("requires a new password of at least 8 characters", () => {
    const short = passwordChangeSchema.safeParse({ currentPassword: "old", newPassword: "short" });
    expect(short.success ? [] : short.error.issues.map((i) => i.message)).toEqual(["passwordShort"]);
  });
});
