import { readFileSync } from "node:fs";
import { compiledFiles, withoutCommentsAndStrings } from "./slow.ts";

export interface MisnumberedEnum {
  line: number;
  message: string;
}

const PLAIN_NUMBER = /^(-?)\s*(0[xX][\da-fA-F]+|\d+)$/;

// Garmin's compiler counts on only from a plain number. `A = 5, B = A + 3, C` makes C 6.
// fixtures/semantics (enum.*) has the cases.
export function misnumberedEnums(source: string): MisnumberedEnum[] {
  const code = withoutCommentsAndStrings(source);
  const found: MisnumberedEnum[] = [];
  for (const { index, 0: whole, 1: body } of code.matchAll(/\benum\b\s*\w*\s*\{([^{}]*)\}/g)) {
    let at = index + whole.indexOf("{") + 1, next = 0, computed: string | undefined;
    for (const member of body!.split(",")) {
      const name = /^\s*(\w+)/.exec(member)?.[1], equals = member.indexOf("=");
      if (name && equals < 0) {
        if (computed) {
          const line = code.slice(0, at + member.search(/\S/)).split("\n").length;
          found.push({ line, message: `[enum-numbering] ${name} is ${next}, whatever ${computed} is: Garmin's compiler counts on only from a plain number such as 24, not from a sum or a named constant. Give ${name} its own value, or write ${computed}'s as a plain number.` });
          computed = undefined;
        }
        next++;
      } else if (name) {
        const [, minus, digits] = PLAIN_NUMBER.exec(member.slice(equals + 1).trim()) ?? [];
        computed = digits ? undefined : name;
        if (digits) next = (minus ? -1 : 1) * (/^0\d/.test(digits) ? parseInt(digits, 8) : Number(digits)) + 1;
      }
      at += member.length + 1;
    }
  }
  return found;
}

export const misnumberedEnumsIn = (dir: string, jungle: string) =>
  compiledFiles(dir, jungle).flatMap((file) => misnumberedEnums(readFileSync(file, "utf8")).map((found) => ({ file, ...found })));
