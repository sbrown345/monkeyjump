// Puts a line with Hebrew or Arabic in it in the order its letters are drawn, left to right, with Arabic letters
// joined: the Unicode bidirectional algorithm (UAX #9) for a line that reads left to right, without explicit marks or paired brackets.

const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const MARK = /\p{Mn}/u, LETTER = /\p{L}/u, DIGIT = /\p{Nd}/u, BETWEEN_DIGITS = /[.,:/]/, BESIDE_DIGITS = /[%$£€#°+-]/;
const MIRRORED = new Map(["()", "[]", "{}", "<>", "«»"].flatMap(([a, b]) => [[a!, b!], [b!, a!]]));

interface Forms {
  isolated: string;
  final: string;
  initial?: string;
  medial?: string;
}

// Unicode lists the shapes of each Arabic letter, and of lam-alef, in this order, each of them compatible with the plain letter.
const FORMS = new Map<string, Forms>();
for (const [from, to] of [[0xfb50, 0xfbff], [0xfe80, 0xfefc]] as const)
  for (let cp = from; cp <= to; ) {
    const plain = String.fromCodePoint(cp).normalize("NFKC"), shapes: string[] = [];
    while (cp <= to && String.fromCodePoint(cp).normalize("NFKC") === plain) shapes.push(String.fromCodePoint(cp++));
    const [isolated, final = isolated, initial, medial] = shapes;
    if (plain !== isolated && !FORMS.has(plain)) FORMS.set(plain, { isolated: isolated!, final: final!, initial, medial });
  }
const TATWEEL = "\u0640", LAM = "\u0644";

const joinsNext = (letter: string | undefined) => letter !== undefined && (letter === TATWEEL || !!FORMS.get(letter)?.initial);
const joinsPrevious = (letter: string | undefined) => letter !== undefined && (letter === TATWEEL || (FORMS.has(letter) && FORMS.get(letter)!.final !== FORMS.get(letter)!.isolated));

function joined(letters: string[], hasLetter: (letter: string) => boolean): string[] {
  const out: string[] = [];
  const unmarked = (from: number, step: 1 | -1) => {
    let i = from + step;
    while (MARK.test(letters[i] ?? "")) i += step;
    return letters[i];
  };
  for (let i = 0; i < letters.length; i++) {
    let letter = letters[i]!, last = i;
    if (letter === LAM && FORMS.has(letter + letters[i + 1])) letter += letters[++last]!;
    const forms = FORMS.get(letter);
    if (!forms) {
      out.push(letter);
      continue;
    }
    const before = joinsNext(unmarked(i, -1)) && joinsPrevious(letters[i]), after = letter.length === 1 && !!forms.initial && joinsPrevious(unmarked(last, 1));
    const shape = before ? (after ? forms.medial : forms.final) : after ? forms.initial : forms.isolated;
    if (shape && hasLetter(shape)) {
      out.push(shape);
      i = last;
    } else out.push(letters[i]!);
  }
  return out;
}

const enum Level { Left = 0, Right = 1, NumberInRight = 2 }

function levelsOf(letters: string[]): Level[] {
  const levels: (Level | null)[] = [];
  let isRight = false;
  letters.forEach((letter, i) => {
    if (RIGHT_TO_LEFT.test(letter) && !DIGIT.test(letter)) isRight = !MARK.test(letter) || isRight;
    else if (LETTER.test(letter)) isRight = false;
    const isNumber = DIGIT.test(letter) || (BETWEEN_DIGITS.test(letter) && DIGIT.test(letters[i - 1] ?? "") && DIGIT.test(letters[i + 1] ?? "")) || (BESIDE_DIGITS.test(letter) && (DIGIT.test(letters[i - 1] ?? "") || DIGIT.test(letters[i + 1] ?? "")));
    if (isNumber) levels.push(isRight ? Level.NumberInRight : Level.Left);
    else if (MARK.test(letter)) levels.push(levels.at(-1) ?? Level.Left);
    else if (LETTER.test(letter) || RIGHT_TO_LEFT.test(letter)) levels.push(isRight ? Level.Right : Level.Left);
    else levels.push(null);
  });
  const neighbour = (from: number, step: 1 | -1) => {
    let i = from;
    while (levels[i] === null) i += step;
    return levels[i] ?? Level.Left;
  };
  return levels.map((level, i) => level ?? (neighbour(i, -1) !== Level.Left && neighbour(i, 1) !== Level.Left ? Level.Right : Level.Left));
}

export function asDrawn(line: string, hasLetter: (letter: string) => boolean): string {
  if (!RIGHT_TO_LEFT.test(line)) return line;
  const letters = joined(Array.from(line), hasLetter), levels = levelsOf(letters);
  const order = letters.map((_, i) => i);
  for (const level of [Level.NumberInRight, Level.Right])
    for (let i = 0; i < order.length; i++) {
      let end = i;
      while (end < order.length && levels[order[end]!]! >= level) end++;
      if (end > i) order.splice(i, end - i, ...order.slice(i, end).reverse());
      i = end;
    }
  return order.map((i) => (levels[i] === Level.Right ? (MIRRORED.get(letters[i]!) ?? letters[i]!) : letters[i]!)).join("");
}
