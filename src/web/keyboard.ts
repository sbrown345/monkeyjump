import { hasButton, type Profile } from "../sim/profile.ts";
import { h } from "./debug/dom.ts";
import { capOf, isButton, isSwipe, type KeyMap, type KeyTarget, placeOf, SIDES } from "./keys.ts";

export interface KeyLabel {
  text: string;
  icon?: string;
  main?: true;
}

export type KeyLabels = Record<string, KeyLabel>;

const QUARTERS = 4;
const one = (keys: string): [string, number][] => [...keys].map((key) => [key, 1]);
const ROWS: [key: string, width: number][][] = [
  [["escape", 1], ...one("1234567890-="), ["backspace", 2]],
  [["tab", 1.5], ...one("qwertyuiop[]"), ["\\", 1.5]],
  [["caps", 1.75], ...one("asdfghjkl;'"), ["enter", 2.25]],
  [["shift", 2.25], ...one("zxcvbnm,./"), ["shift", 2.75]],
  [["control", 1.5], ["alt", 1.5], [" ", 9], ["alt", 1.5], ["control", 1.5]],
];
const WIDE = 15, BESIDE = WIDE + 0.5;
const ARROW_WIDE = 1.5;
const ARROWS: [key: string, place: number, row: number][] = [["arrowup", 1, 3], ["arrowleft", 0, 4], ["arrowdown", 1, 4], ["arrowright", 2, 4]];
const BLANK = ["tab", "caps", "alt"];
const SHIFTED: Record<string, string> = { _: "-", "+": "=" };
const BUTTONS: Record<string, string> = { light: "Light", up: "Up", down: "Down", enter: "Start", back: "Back" };

function plainName(target: KeyTarget, place: string): string {
  if (isButton(target)) return BUTTONS[place] ?? place;
  if (isSwipe(target)) return `Swipe ${target.swipe}`;
  return place in SIDES ? `Touch ${place}` : "Touch";
}

export function keyLabels(profile: Profile, keys: KeyMap, controls: Record<string, string>, icons: Record<string, string>, highlight: string[] = []): KeyLabels {
  const works = (target: KeyTarget) => (isButton(target) ? hasButton(profile, target.button) : profile.touch);
  return Object.fromEntries(Object.entries(keys).filter(([, target]) => works(target)).map(([key, target]) => {
    const place = placeOf(target), icon = icons[place];
    return [key, { text: controls[place] ?? plainName(target, place), ...(icon && { icon }), ...(highlight.includes(place) && { main: true }) }];
  }));
}

export class Keyboard {
  readonly root = h("div", { id: "keyboard" });

  show(game: KeyLabels, page: Record<string, string>) {
    const key = (name: string, width: number, column: number, row: number) => {
      const used = game[name], text = used?.text ?? page[name], cap = BLANK.includes(name) ? "" : capOf(name);
      const element = h("div", { className: used ? `used${used.main ? " main" : ""}` : text ? "page" : "", title: text ?? "" }, h("kbd", { textContent: cap }), used?.icon && h("img", { src: used.icon, alt: "" }), text && h("span", { textContent: text }));
      element.dataset.name = name;
      element.style.gridArea = `${row + 1} / ${column * QUARTERS + 1} / auto / span ${width * QUARTERS}`;
      return element;
    };
    this.root.replaceChildren(
      ...ROWS.flatMap((keys, row) => {
        let column = 0;
        return keys.map(([name, width]) => key(name, width, (column += width) - width, row));
      }),
      ...ARROWS.map(([name, place, row]) => key(name, ARROW_WIDE, BESIDE + place * ARROW_WIDE, row)),
    );
  }

  press(key: string, down: boolean) {
    const name = SHIFTED[key] ?? key;
    for (const element of this.root.querySelectorAll<HTMLElement>("[data-name]")) if (element.dataset.name === name) element.classList.toggle("down", down);
  }

  releaseAll() { for (const element of this.root.querySelectorAll(".down")) element.classList.remove("down"); }
}
