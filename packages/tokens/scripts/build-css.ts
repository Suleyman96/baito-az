import { writeFileSync } from "node:fs";
import { tokensCss } from "./css.ts";

writeFileSync(new URL("../tokens.css", import.meta.url), tokensCss());
