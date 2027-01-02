type SameKeys<Texts> = Texts extends string ? string : { [Key in keyof Texts]: SameKeys<Texts[Key]> };

/** The texts of one part of the app in every language. Azerbaijani is the source: the others need exactly the same keys */
export const translated = <Texts extends object>(texts: { az: Texts; en: NoInfer<SameKeys<Texts>>; ja: NoInfer<SameKeys<Texts>>; ru: NoInfer<SameKeys<Texts>> }) =>
  texts as unknown as Record<"az" | "en" | "ja" | "ru", SameKeys<Texts>>;
