import type { Simulator } from "../sim/sim.ts";
import type { Profile } from "../sim/profile.ts";
import type { VM } from "../vm/vm.ts";
import { MObj } from "../vm/values.ts";
import { type DcState, drawTextAt, fontMetricsFor, wrapTextToArea } from "./graphics.ts";

const CONFIRM_NO = 0, CONFIRM_YES = 1;
const FONT_TINY = 1;
const JUSTIFY_CENTER = 1;
const MESSAGE = { width: 0.6, height: 0.5 };
const TAP_RADIUS = 0.2;

interface Answer { label: string; response: number; color: number }
const YES: Answer = { label: "Yes", response: CONFIRM_YES, color: 0xff55dd66 };
const NO: Answer = { label: "No", response: CONFIRM_NO, color: 0xffff6655 };

// As the devices' personality.mss files place them: beside START and DOWN, or bottom and top on a watch with no DOWN.
function answerSpots(profile: Profile): (Answer & { x: number; y: number })[] {
  const [yes, no] = profile.buttons.some((b) => b.id === "down") ? [[0.83, 0.21], [0.12, 0.69]] as const : [[0.5, 0.88], [0.5, 0.1]] as const;
  const at = ([x, y]: readonly [number, number]) => ({ x: Math.round(profile.width * x), y: Math.round(profile.height * y) });
  return [{ ...YES, ...at(yes) }, { ...NO, ...at(no) }];
}

export function installConfirmation(vm: VM) {
  vm.defFns(vm.nativeClass("Toybox.WatchUi.Confirmation", "Toybox.WatchUi.View"), {
    initialize: (vm, self, a) => {
      (self as MObj).nat = { menu: true, confirmation: true, title: vm.str(a[0] ?? ""), items: [YES, NO].map(({ label }) => ({ nat: { label } })), focus: 0 };
      return null;
    },
  });
  vm.defFns(vm.nativeClass("Toybox.WatchUi.ConfirmationDelegate"), { initialize: () => null, onResponse: () => false });
}

export function drawConfirmation(sim: Simulator, dialog: MObj, dc: MObj) {
  const st = dc.nat as DcState, { w, h } = st.cv, font = fontMetricsFor(sim, FONT_TINY);
  st.r.fillRect(0, 0, w, h, { color: 0xff000000 });
  const write = (text: string, x: number, middle: number, color: number) => drawTextAt(sim, st, x, Math.round(middle - font.height / 2), FONT_TINY, text, JUSTIFY_CENTER, color, null);
  const lines = (wrapTextToArea(dialog.nat.title, font, w * MESSAGE.width, h * MESSAGE.height, true) ?? "").split("\n");
  lines.forEach((line, i) => write(line, w >> 1, h / 2 + (i - (lines.length - 1) / 2) * font.height, 0xffffffff));
  for (const { label, x, y, color } of answerSpots(sim.profile)) write(label, x, y, color);
}

export function confirmationKey(sim: Simulator, { view, delegate }: { view: MObj; delegate: MObj | null }, code: number) {
  // Garmin's 8.2.0 release notes: BACK closes the dialog without sending CONFIRM_NO.
  if (code === 5) return sim.popView();
  const answer = code === 8 ? NO : code === 4 ? [YES, NO][view.nat.focus as number] : undefined;
  view.nat.focus = 0;
  if (answer) respond(sim, delegate, answer);
}

export function confirmationTap(sim: Simulator, delegate: MObj | null, x: number, y: number) {
  const reach = TAP_RADIUS * Math.min(sim.profile.width, sim.profile.height);
  const answer = answerSpots(sim.profile).find((spot) => Math.hypot(x - spot.x, y - spot.y) <= reach);
  if (answer) respond(sim, delegate, answer);
}

function respond(sim: Simulator, delegate: MObj | null, { response }: Answer) {
  sim.popView();
  if (delegate) sim.callback("onResponse", () => sim.invoke(delegate, "onResponse", [response]));
}
