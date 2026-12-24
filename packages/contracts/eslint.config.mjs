import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.ts"],
    rules: {
      // The mobile app and the website both load this code, so zod is the only package it may use
      "no-restricted-imports": ["error", { patterns: [{ regex: "^(?!\\.{1,2}/|zod$)", message: "Only zod and files of this package may be imported here." }] }],
    },
  },
]);
