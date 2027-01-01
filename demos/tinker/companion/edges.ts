export interface Screen { width: number; height: number; round: boolean }

// Advance widths of Roboto from the space to ~, in thousandths of the size, as mj measures the fenix 9 Pro's letters.
const LETTERS = [247, 257, 320, 616, 561, 732, 622, 174, 342, 348, 431, 567, 196, 276, 263, 412, 561, 561, 561, 561, 561, 561, 561, 561, 561, 561, 242, 211, 508, 549, 522, 472, 898, 652, 622, 651, 656, 568, 553, 681, 713, 272, 552, 627, 538, 873, 713, 688, 631, 688, 616, 593, 597, 649, 636, 887, 627, 601, 598, 265, 410, 265, 418, 451, 309, 544, 561, 524, 564, 530, 347, 561, 551, 243, 239, 507, 243, 876, 552, 570, 561, 568, 338, 516, 327, 551, 484, 751, 496, 473, 496, 338, 244, 338, 680];
const OTHER_LETTER = 561, NUMBER_FONT_DIGIT = 500, NUMBER_FONT_SIGN = 194, NUMBER_FONT_MINUS = 312;
// TINY to HUGE as shares of the screen's width, and of that how tall a capital or a digit is.
const SIZES = [0.0658, 0.0834, 0.0952, 0.1275], NUMBER_FONT = 0.2904, CAPITAL = 0.71;
const RIGHT = 0, LEFT = 2;

export function sizeOf(words: string, size: number, { width }: Screen): { w: number; h: number } {
  const digits = size > 3 && /^[\d:.-]*$/.test(words), em = width * (digits ? NUMBER_FONT : SIZES[Math.min(size, 3)] ?? SIZES[2]!);
  const wide = [...words].reduce((sum, c) => sum + (digits ? (/\d/.test(c) ? NUMBER_FONT_DIGIT : c === "-" ? NUMBER_FONT_MINUS : NUMBER_FONT_SIGN) : LETTERS[c.charCodeAt(0) - 32] ?? OTHER_LETTER), 0);
  return { w: (wide / 1000) * em, h: em * CAPITAL };
}

// How far a corner lies past the edge of the glass, in pixels.
export function pastEdge(x: number, y: number, w: number, h: number, { width, height, round }: Screen): number {
  if (!round) return Math.max(-x, -y, x + w - width, y + h - height, 0);
  const r = width / 2;
  return Math.max(Math.hypot(Math.max(r - x, x + w - r), Math.max(r - y, y + h - r)) - r, 0);
}

export function textPastEdge(words: string, x: number, y: number, size: number, align: number, screen: Screen): number {
  if (!words.trim()) return 0;
  const { w, h } = sizeOf(words, size, screen);
  return pastEdge(align === LEFT ? x : align === RIGHT ? x - w : x - w / 2, y - h / 2, w, h, screen);
}

// What barrel/source/Fit.mc does with words that are too wide even for the smallest letters.
export const SMALLEST_LINE = 0.079;
const LINE_GAP = 0.0065;
export function cutShort(words: string, w: number, h: number, screen: Screen): boolean {
  const wide = (s: string) => sizeOf(s, 0, screen).w, most = Math.max(1, Math.floor((h / screen.width + LINE_GAP) / (SMALLEST_LINE + LINE_GAP)));
  let lines = 0;
  for (const paragraph of words.trimEnd().split("\n")) {
    let line = "";
    lines++;
    for (const word of paragraph.split(" ")) {
      if (wide(word) > w) return true;
      const longer = line ? `${line} ${word}` : word;
      if (wide(longer) <= w) { line = longer; continue; }
      line = word;
      lines++;
    }
  }
  return lines > most;
}
