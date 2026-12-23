import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { API_BASE_PATH, endpoints } from "@baito/contracts";
import { expect, it } from "vitest";

const app = fileURLToPath(new URL("../../../app", import.meta.url));

it("every endpoint of the contract has its route, and no route is missing in the contract", () => {
  const wanted = Object.entries(endpoints).map(([key, { method, path }]) => `${method} ${path.replace(/\{(\w+)\}/g, "[$1]")} ${key}`);
  const built = readdirSync(app + API_BASE_PATH, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith("route.ts"))
    .flatMap((file) =>
      [...readFileSync(`${app}${API_BASE_PATH}/${file}`, "utf8").matchAll(/^\s*(?:export const \{.*route\(\{ )?(GET|POST|PUT|PATCH|DELETE): endpoint\(\s*"(\w+)"/gm)].map(([, method, key]) => `${method} /${file.replace(/\/route\.ts$/, "")} ${key}`),
    );
  expect(built.sort()).toEqual(wanted.sort());
});
