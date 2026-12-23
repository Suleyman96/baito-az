import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { tokensCss } from "./css.ts";

test("tokens.css is up to date (run `npm run build:css -w @baito/tokens`)", () => {
  expect(readFileSync(new URL("../tokens.css", import.meta.url), "utf8")).toBe(tokensCss());
});
