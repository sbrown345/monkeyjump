// What speak() can say. barrel/source/Voice.mc turns the same values into the same words on the watch.
export const WORDS = {
  numbers: ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety", "hundred", "hundred and", "thousand", "and", "point", "minus"],
  time: ["it's", "o'clock", "oh", "second", "seconds", "minute", "minutes", "hour", "hours", "today", "tomorrow", "good morning", "good afternoon", "good evening", "good night"],
  timers: ["get ready", "go", "stop", "start", "rest", "work", "round", "set", "next", "last one", "halfway", "to go", "well done", "finished", "time's up", "is ready", "it's time", "reminder"],
  breathing: ["breathe in", "hold", "breathe out", "relax"],
  directions: ["turn left", "turn right", "keep left", "keep right", "straight on", "turn around", "north", "south", "east", "west", "metres", "kilometres", "you have arrived"],
  measures: ["heart rate", "steps", "battery", "temperature", "altitude", "distance", "speed", "percent", "degrees", "up", "down", "too high", "too low"],
  money: ["price", "dollars", "pounds", "euros", "bitcoin"],
  home: ["step", "stir", "tea", "coffee", "dinner", "the oven", "take your tablets", "drink some water", "time to move"],
  games: ["your turn", "you win", "you lose", "it's a draw", "game over", "new best", "score", "points", "player", "question", "correct", "try again", "heads", "tails"],
  joins: ["of", "in", "at", "to", "is", "yes", "no"],
} as const;

const KNOWN = new Set<string>(Object.values(WORDS).flat()), NUMBERS: readonly string[] = WORDS.numbers;
const MOST_SAID = 24, MOST_NUMBER = 999_999;

export type Said = string | number | { seconds: number } | { clock: number };

export class Unsaid extends Error {}

export const MOST_SENTENCES = 40, MOST_IN_SENTENCE = 100;
export const isSentence = (text: string): boolean => !KNOWN.has(text) && /\s\S|[.!?]$/.test(text.trim());

export const unknownWord = (word: string): string | null => (KNOWN.has(word) ? null : `speak() doesn't know "${word}". It knows numbers and ${Object.values(WORDS).slice(1).flat().map((w) => `"${w}"`).join(", ")}`);

const below = (n: number): string[] => {
  if (n >= 100) return n % 100 ? [NUMBERS[Math.floor(n / 100)]!, "hundred and", ...below(n % 100)] : [NUMBERS[n / 100]!, "hundred"];
  if (n <= 20) return [NUMBERS[n]!];
  return n % 10 ? [NUMBERS[18 + Math.floor(n / 10)]!, NUMBERS[n % 10]!] : [NUMBERS[18 + n / 10]!];
};
const whole = (n: number): string[] => {
  if (n < 1000) return below(n);
  const rest = n % 1000;
  return [...below(Math.floor(n / 1000)), "thousand", ...(rest ? [...(rest < 100 ? ["and"] : []), ...below(rest)] : [])];
};
function number(v: number): string[] {
  if (!(Math.abs(v) <= MOST_NUMBER)) throw new Unsaid(`speak() says numbers up to ${MOST_NUMBER}`);
  const tenths = Number.isInteger(v) ? Math.abs(v) * 10 : Math.floor(Math.abs(v) * 10 + 0.5);
  return [...(v < 0 && tenths ? ["minus"] : []), ...whole(Math.floor(tenths / 10)), ...(tenths % 10 ? ["point", NUMBERS[tenths % 10]!] : [])];
}
const many = (n: number, one: string): string[] => [...whole(n), n === 1 ? one : `${one}s`];
function lasting(s: number): string[] {
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return [...(h ? many(h, "hour") : []), ...(m ? many(m, "minute") : []), ...(s % 60 || s === 0 ? many(s % 60, "second") : [])];
}
function clock(at: number): string[] {
  const h = (Math.floor(at / 60) + 11) % 12 + 1, m = at % 60;
  return [NUMBERS[h]!, ...(m === 0 ? ["o'clock"] : m < 10 ? ["oh", NUMBERS[m]!] : below(m))];
}

export function spoken(values: readonly Said[], sentencesInApp: readonly string[] = []): string[] {
  const [only] = values;
  if (typeof only === "string" && values.length === 1 && sentencesInApp.includes(only)) return [only];
  const out = values.flatMap((v) => {
    if (typeof v === "number") return number(v);
    if (typeof v === "string") {
      const wrong = unknownWord(v);
      if (wrong) throw new Unsaid(wrong);
      return [v];
    }
    const [n, most, say] = "seconds" in v ? [v.seconds, 359_999, lasting] as const : [v.clock, 1439, clock] as const;
    if (!Number.isInteger(n) || n < 0 || n > most) throw new Unsaid(`speak() takes ${say === lasting ? "{ seconds }" : "{ clock }, in minutes after midnight,"} as a whole number from 0 to ${most}`);
    return say(n);
  });
  if (out.length > MOST_SAID) throw new Unsaid(`speak() says ${MOST_SAID} words at a time at most`);
  return out;
}
