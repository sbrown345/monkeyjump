import { afterAll, beforeAll, expect, test } from "bun:test";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import { loadProfile, type Profile } from "../src/sim/profile.ts";
import { sharedPrg } from "./fixtures.ts";

let PRG = "", ASKS = "";
const tmp = mkdtempSync(join(tmpdir(), "mj-confirm-"));
beforeAll(async () => {
  PRG = sharedPrg("fixtures/textpicker");
  cpSync(join(import.meta.dir, "..", "fixtures", "textpicker"), tmp, { recursive: true, filter: (from) => !/bin$/.test(from) });
  writeFileSync(join(tmp, "source", "TextApp.mc"), `import Toybox.Application;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;
class TextApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new Shown("first"), new Asks()]; }
}
class Shown extends WatchUi.View {
    var mName as String;
    function initialize(name as String) { View.initialize(); mName = name; }
    function onShow() as Void { System.println(mName + " shown"); }
}
class Asks extends WatchUi.BehaviorDelegate {
    function initialize() { BehaviorDelegate.initialize(); }
    function onSelect() as Boolean {
        WatchUi.pushView(new WatchUi.Confirmation("Remove everything the app has saved?"), new Answered(), WatchUi.SLIDE_IMMEDIATE);
        return true;
    }
}
class Answered extends WatchUi.ConfirmationDelegate {
    function initialize() { ConfirmationDelegate.initialize(); }
    function onResponse(response as WatchUi.Confirm) as Boolean {
        System.println(response == WatchUi.CONFIRM_YES ? "yes" : "no");
        if (response == WatchUi.CONFIRM_YES) { WatchUi.pushView(new Shown("next"), null, WatchUi.SLIDE_IMMEDIATE); }
        return true;
    }
}
`);
  const built = await buildAsync(tmp, {});
  if (!built.ok) throw new Error(built.raw);
  ASKS = built.prg;
}, 120_000);
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function asked(answer: string, profile?: Profile) {
  const s = new Session(ASKS, { profile }).start();
  s.run(`wait 500ms; press enter; wait 300ms; ${answer}; wait 300ms`);
  expect(s.sim.crash).toBeNull();
  return { said: s.sim.log.map((l) => l.text).slice(1), views: s.sim.views.length };
}
const YES = { said: ["first shown", "yes", "next shown"], views: 2 }, NO = { said: ["first shown", "no"], views: 1 };

test("an old-style Menu shows the text of a string resource", () => {
  const s = new Session(sharedPrg("fixtures/cases"), { storage: { case: "old menu" } }).start();
  s.run("wait 500ms; press enter; wait 300ms");
  expect(s.sim.menuState()).toMatchObject({ title: "Cases", items: [{ label: "Runs" }, { label: "Walks" }] });
  s.run("select Runs; wait 300ms");
  expect(s.sim.log.map((l) => l.text)).toContain("runs chosen");
});

test("a Confirmation closes, then tells its delegate yes or no", () => {
  expect(asked("press enter")).toEqual(YES);
  expect(asked("press down")).toEqual(NO);
  expect(asked("select yes")).toEqual(YES);
  expect(asked("select no")).toEqual(NO);
  expect(asked("press back")).toEqual({ said: ["first shown"], views: 1 });
  expect(asked("press up")).toEqual({ said: [], views: 2 });
});

test("a Confirmation shows its message, Yes and No on each watch's screen, and a tap on either answers", () => {
  const five = loadProfile(), two = { ...five, buttons: five.buttons.filter((b) => b.id === "enter" || b.id === "esc") };
  for (const profile of [five, two, { ...five, width: 280, height: 280 }, { ...two, width: 320, height: 360, round: false }]) {
    const s = new Session(ASKS, { profile }).start();
    s.run("wait 500ms; press enter; wait 300ms");
    expect(s.sim.menuState()).toMatchObject({ title: "Remove everything the app has saved?", items: [{ label: "Yes" }, { label: "No" }] });
    const { w, h, px } = s.sim.screenshot();
    const middleOf = (is: (r: number, g: number, b: number) => boolean) => {
      const at = Array.from(px.keys()).filter((i) => is((px[i]! >> 16) & 255, (px[i]! >> 8) & 255, px[i]! & 255));
      expect(at.length, `${w}x${h}`).toBeGreaterThan(20);
      const mean = (of: (i: number) => number) => Math.round(at.reduce((sum, i) => sum + of(i), 0) / at.length);
      return [mean((i) => i % w), mean((i) => Math.floor(i / w))] as const;
    };
    const message = middleOf((r, g, b) => Math.min(r, g, b) > 200);
    expect(Math.abs(message[0] - w / 2) / w).toBeLessThan(0.05);
    expect(Math.abs(message[1] - h / 2) / h).toBeLessThan(0.05);
    expect(asked(`tap ${middleOf((r, g) => g > r + 60).join(" ")}`, profile)).toEqual(YES);
    expect(asked(`tap ${middleOf((r, g) => r > g + 60).join(" ")}`, profile)).toEqual(NO);
    expect(asked(`tap ${message.join(" ")}`, profile).said).toEqual([]);
  }
});

test("a script types into a TextPicker, and BACK cancels one", () => {
  const s = new Session(PRG, {});
  s.start();
  for (const step of ["wait 500ms", "press enter", "wait 300ms", "type what's the weather", "wait 300ms", "press enter", "wait 300ms", "type hi", "press enter", "wait 300ms", "press back", "wait 300ms"]) s.step(step);
  const lines = s.sim.log.map((l) => l.text);
  expect(s.sim.crash).toBeNull();
  expect(lines).toEqual(["entered what's the weather changed true", "entered hi changed false", "cancelled"]);
  expect(s.sim.views.length).toBe(1);
});

test("holding UP opens the menu without moving its focus", () => {
  const s = new Session(PRG, {});
  s.start();
  for (const step of ["wait 500ms", "hold up 1s", "wait 300ms", "press enter", "wait 300ms"]) s.step(step);
  expect(s.sim.log.map((l) => l.text)).toEqual(["menu first"]);
});

test("a frame showing a TextPicker charges no app callback's costs", () => {
  const s = new Session(PRG, {});
  s.start();
  for (const step of ["wait 500ms", "press enter", "wait 300ms"]) s.step(step);
  expect(s.sim.views.at(-1)!.view.nat?.textPicker).toBe(true);
  const f = s.sim.frames.at(-1)!;
  expect(f.bytecodeUs).toBe(0);
  expect(Object.keys(f.nativeUs)).toEqual(["Gpu.afterUpdate", "framePresent"]);
});

test("a ViewLoop pages with UP and DOWN, and a Picker draws itself and returns its columns' values", () => {
  const s = new Session(PRG, {});
  s.start();
  for (const step of ["wait 500ms", "press down", "wait 300ms", "press down", "wait 300ms", "press down", "wait 300ms", "press down", "wait 300ms", "press up", "wait 300ms", "press back", "wait 300ms"]) s.step(step);
  expect(s.sim.log.map((l) => l.text)).toEqual(["page 0", "page 1", "page 2", "page 0", "page 2"]);
  expect(s.sim.views.length).toBe(1);
  for (const step of ["press up", "wait 300ms", "press down", "wait 300ms", "press enter", "wait 300ms", "press down", "press down", "wait 300ms"]) s.step(step);
  const shot = s.sim.screenshot();
  let lit = 0;
  for (let y = 0; y < shot.h; y += 3) for (let x = 0; x < shot.w; x += 3) if (shot.get(x, y) & 0xffffff) lit++;
  expect(lit).toBeGreaterThan(50);
  for (const step of ["press enter", "wait 300ms", "press up", "wait 300ms", "press back", "wait 300ms"]) s.step(step);
  expect(s.sim.log.slice(5).map((l) => l.text)).toEqual(["picked 12", "picker cancelled"]);
  expect(s.sim.crash).toBeNull();
  expect(s.sim.views.length).toBe(1);
});
