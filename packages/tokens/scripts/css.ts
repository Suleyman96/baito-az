import { categories, colors, radius, type, type ColorMode } from "../src/index.ts";

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const round = (value: number) => Number(value.toFixed(4));
const rem = (px: number) => `${round(px / 16)}rem`;

/** Every colour of one mode: name without the leading dashes, and value */
function colorEntries(mode: ColorMode): [string, string][] {
  return [
    ...Object.entries(colors[mode]).map(([name, value]): [string, string] => [`token-${kebab(name)}`, value]),
    ...Object.entries(categories).flatMap(([name, category]): [string, string][] => [
      [`token-category-${name}-background`, category[mode].background],
      [`token-category-${name}-foreground`, category[mode].foreground],
    ]),
  ];
}

function block(selector: string, lines: string[], indent = ""): string {
  return [`${indent}${selector} {`, ...lines.map((line) => `${indent}  ${line}`), `${indent}}`].join("\n");
}

const modeLines = (mode: ColorMode) => [`color-scheme: ${mode};`, ...colorEntries(mode).map(([name, value]) => `--${name}: ${value};`)];

/** The tokens as a Tailwind 4 stylesheet. Font sizes are in rem and em, so text follows the browser's font size setting */
export function tokensCss(): string {
  const theme = [
    ...colorEntries("light").map(([name]) => `--color-${name}: var(--${name});`),
    ...Object.entries(radius).map(([name, px]) => `--radius-${name}: ${px}px;`),
    ...Object.entries(type).flatMap(([name, t]) => [
      `--text-${kebab(name)}: ${rem(t.fontSize)};`,
      `--text-${kebab(name)}--line-height: ${round(t.lineHeight / t.fontSize)};`,
      `--text-${kebab(name)}--font-weight: ${t.fontWeight};`,
      `--text-${kebab(name)}--letter-spacing: ${round(t.letterSpacing / t.fontSize)}em;`,
    ]),
  ];

  return [
    "/* Generated from src/index.ts by `npm run build:css -w @baito/tokens`. Do not edit by hand. */",
    block(":root", modeLines("light")),
    "/* Dark: chosen by the user (data-theme), or the system's setting when nothing was chosen */",
    ["@media (prefers-color-scheme: dark) {", block(':root:not([data-theme="light"])', modeLines("dark"), "  "), "}"].join("\n"),
    block(':root[data-theme="dark"]', modeLines("dark")),
    "/* Utilities such as bg-token-surface-muted, rounded-card and text-title */",
    block("@theme inline", theme),
    "",
  ].join("\n\n").trimEnd() + "\n";
}
