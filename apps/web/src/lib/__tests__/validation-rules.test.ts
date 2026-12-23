import { describe, expect, it } from "vitest";
import { registerSchema } from "../auth/validation";
import { EMAIL } from "../validation-rules";

// The rules themselves are tested in packages/contracts
const form = { role: "SEEKER", name: "Əli Məmmədov", phone: "", password: "secret123", companyName: "", acceptTerms: "on" };

describe("EMAIL (same rule in the browser and on the server)", () => {
  it.each(["ali@mail.az", "a.b+c@sub.mail.com", "o'neil@x.io"])("accepts %s on both sides", (email) => {
    expect(EMAIL.test(email)).toBe(true);
    expect(registerSchema.safeParse({ ...form, email }).success).toBe(true);
  });
  it.each(["ali@mail", "ali@", "@mail.az", "ali mail@x.az", "ali@@x.az", "ali@x.a"])("refuses %s on both sides", (email) => {
    expect(EMAIL.test(email)).toBe(false);
    expect(registerSchema.safeParse({ ...form, email }).success).toBe(false);
  });
});
