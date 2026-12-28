const SAME_THING = [
  ["save", "store", "storage", "persist"],
  ["image", "bitmap", "picture"],
  ["sound", "audio", "tone"],
  ["rotate", "rotation", "turn"],
  ["curve", "radial"],
  ["random", "rand"],
  ["center", "centre", "middle"],
  ["color", "colour"],
  ["screen", "display"],
];
const FILLER = new Set("a an and are be can do does for from get how i in is it my of on or the to use what when with".split(" "));

function stem(word: string): string {
  if (word.length <= 3) return word;
  const singular = word.replace(/(?<!s)s$/, "");
  const root = singular.replace(/(?<=[a-z]{4})(?:ed|ing)$/, "");
  return root === singular ? root : root.replace(/([b-df-hj-km-np-rtv-z])\1$/, "$1");
}

export const words = (text: string) => text.replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z\d]+/).filter(Boolean).map(stem);

const GROUPS = SAME_THING.map((group) => group.map(stem));

export function searchTerms(query: string): string[][] {
  const all = [...new Set(words(query))], telling = all.filter((w) => !FILLER.has(w));
  return (telling.length ? telling : all).map((w) => [w, ...(GROUPS.find((group) => group.includes(w)) ?? []).filter((other) => other !== w)]);
}

export const alike = (word: string) => GROUPS.find((group) => group.includes(word))?.[0] ?? word;

export function withMostTerms<T extends { matched: number }>(found: T[], terms: number): T[] {
  const most = Math.max(0, ...found.map((f) => f.matched));
  return most * 2 < terms || !most ? [] : found.filter((f) => f.matched === most);
}
