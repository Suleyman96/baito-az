// The letters people leave out when they type: "FƏHLƏ", "fəhlə" and "fehle" all become "fehle". No database here; the
// same change is made in SQL by src/server/services/text-search.ts

/** Letters by position: each one of `from` becomes the one of `to` */
export const FOLDED_LETTERS = { from: "ƏəIİıŞşÇçĞğÖöÜüЁё", to: "eeiiissccggoouuее" };
/** Two Latin letters that stand for one Azerbaijani letter: "ishchi" is "işçi" */
export const FOLDED_PAIRS = [["sh", "s"], ["ch", "c"]] as const;

const letters = new Map([...FOLDED_LETTERS.from].map((letter, i) => [letter, FOLDED_LETTERS.to[i]]));

/** A text as the search compares it: small letters, without the Azerbaijani ones */
export function fold(text: string) {
  const plain = [...text.normalize("NFC")].map((letter) => letters.get(letter) ?? letter).join("").toLowerCase();
  return FOLDED_PAIRS.reduce((folded, [pair, letter]) => folded.replaceAll(pair, letter), plain);
}
