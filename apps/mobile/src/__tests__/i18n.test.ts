import { dictionaries, fill, pickLanguage } from "@/i18n";

/** Every text with its path, e.g. ["job.people", "{count} nəfər"] */
function listTexts(node: object, path = ""): [string, string][] {
  return Object.entries(node).flatMap(([key, value]: [string, unknown]) =>
    typeof value === "object" && value !== null
      ? listTexts(value, `${path}${key}.`)
      : [[path + key, String(value)] as [string, string]],
  );
}

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe("pickLanguage", () => {
  it("takes the first phone language the app has", () => {
    expect(pickLanguage(["ja"])).toBe("ja");
    expect(pickLanguage(["de", "ru", "en"])).toBe("ru");
  });

  it("falls back to Azerbaijani", () => {
    expect(pickLanguage(["de"])).toBe("az");
    expect(pickLanguage([null])).toBe("az");
  });
});

it("fills placeholders and leaves unknown ones", () => {
  expect(fill("{count} km {other}", { count: 0 })).toBe("0 km {other}");
});

describe.each(["en", "ja", "ru"] as const)("the %s dictionary", (language) => {
  const source = listTexts(dictionaries.az);
  const translated = new Map(listTexts(dictionaries[language]));

  it("has the same texts as Azerbaijani, none empty", () => {
    expect([...translated.keys()]).toEqual(source.map(([path]) => path));
    expect([...translated.values()].filter((text) => !text.trim())).toEqual([]);
  });

  it("keeps the placeholders", () => {
    for (const [path, text] of source) {
      expect([path, placeholders(translated.get(path) ?? "")]).toEqual([path, placeholders(text)]);
    }
  });
});
