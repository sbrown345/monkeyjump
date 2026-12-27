import { expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { helperFailure } from "../src/device/controller.ts";
import { Controller, type ControllerEvent, type Hand, readPacket } from "../src/web/controller.ts";
import { readManifest } from "../src/app/project.ts";
import type { Watches } from "../tools/watches.ts";
import { bridge } from "../src/web/bridge.ts";
import { Session } from "../src/session.ts";
import type { Finger, Simulator } from "../src/sim/sim.ts";
import { sharedPrg } from "./fixtures.ts";

setDefaultTimeout(60_000);

const Client = WebSocket as typeof WebSocket & (new (url: string, options: Bun.WebSocketOptions) => WebSocket);
const INPUT = "6d6a0002-6c69-4e6b-8000-00805f9b34fb";
const computer = join(mkdtempSync(join(tmpdir(), "mj-controller-")), "computer.json");
writeFileSync(computer, JSON.stringify({ devices: [{ name: "mj", services: [{ uuid: "6d6a0001-6c69-4e6b-8000-00805f9b34fb", characteristics: [{ uuid: INPUT }] }] }] }));

interface Sent { atUs: number; bytes: Uint8Array }

function link(play: (sim: Simulator) => void) {
  const sent: Sent[] = [], { sim } = new Session(sharedPrg("controller"), { bleFile: computer }).start();
  sim.onBleWrite = (_, bytes) => sent.push({ atUs: sim.clock, bytes });
  sim.runFor(200);
  expect(sent).toEqual([]);
  sim.pressKey("enter");
  sim.runFor(1000);
  play(sim);
  sim.runFor(1000);
  expect(sim.crash).toBeNull();
  return { sim, sent };
}

const eventsOf = (sent: Sent[]): ControllerEvent[] => sent.flatMap((s) => readPacket(s.bytes).events.map(({ atMs: _, ...event }) => event));
const kinds = (sent: Sent[]) => eventsOf(sent).map((e) => ("button" in e ? `${e.kind} ${e.button}` : e.kind));

function handOn(sim: Simulator): Hand {
  const held = new Map<string, () => void>();
  let finger: Finger | null = null;
  return {
    press: (button) => void held.set(button, sim.keyDown(button)),
    release: (button) => held.get(button)!(),
    land: (x, y) => { finger = sim.touchDown(x, y); },
    move: (x, y) => finger!.move(x, y),
    lift: () => finger!.lift(),
  };
}

function replay(sent: Sent[]) {
  return (sim: Simulator) => {
    const { width, height } = sim.profile, controller = new Controller(handOn(sim), { width, height }), start = sim.clock - sent[0]!.atUs;
    for (const { atUs, bytes } of sent) {
      sim.runUntil(start + atUs);
      controller.hear(readPacket(bytes).events);
    }
  };
}

const busy = (sim: Simulator) => {
  for (const button of ["enter", "up", "down", "back"]) { sim.pressKey(button); sim.runFor(300); }
  sim.tap(130, 330);
  sim.runFor(300);
  sim.dragPath([[60, 230], [400, 230]], 400);
  sim.runFor(700);
};

test("MJ Link sends every press and release, and a finger landing, moving and lifting", () => {
  const { sim, sent } = link(busy), all = eventsOf(sent);
  expect(kinds(sent).filter((kind, i, list) => kind !== "move" || list[i - 1] !== "move")).toEqual([
    "screen", "press enter", "release enter", "press up", "release up", "press down", "release down", "press back", "release back",
    "land", "lift", "land", "move", "lift",
  ]);
  expect(sent.every((s) => s.bytes.length <= 20)).toBe(true);
  expect(sent.map((s) => readPacket(s.bytes).count)).toEqual(sent.map((_, i) => i));
  const tap = all.find((e): e is ControllerEvent & { kind: "land" } => e.kind === "land"), end = all.findLast((e) => e.kind === "move");
  expect(Math.hypot(tap!.x - 130, tap!.y - 330)).toBeLessThan(sim.profile.width / 8);
  expect(end).toEqual({ kind: "move", x: 400, y: 230 });
  expect(sim.exited).toBe(false);
});

test("a second watch played by those packets gets the same input", () => {
  const first = link(busy), second = link(replay(first.sent));
  const shape = (sent: Sent[]) => kinds(sent).filter((kind) => kind !== "move");
  expect(shape(second.sent)).toEqual(shape(first.sent));
  expect(eventsOf(second.sent).findLast((e) => e.kind === "move")).toEqual({ kind: "move", x: 400, y: 230 });
});

test("places are scaled to a simulated watch with another screen", () => {
  const seen: string[] = [], note = (name: string) => (...at: unknown[]) => void seen.push([name, ...at].join(" "));
  const hand: Hand = { press: note("press"), release: note("release"), land: note("land"), move: note("move"), lift: note("lift") };
  const controller = new Controller(hand, { width: 280, height: 280 });
  controller.hear(readPacket(new Uint8Array([0, 0, 0, 0, 210, 33, 29])).events);
  controller.hear(readPacket(new Uint8Array([1, 3, 0, 0, 233, 64, 7, 4, 0, 0, 209, 17, 29])).events);
  expect(seen).toEqual(["land 140 69", "move 279 279"]);
});

test("a dropped link lets go of what was held", () => {
  const { sent } = link((sim) => { sim.keyDown("up"); sim.runFor(200); sim.touchDown(100, 100); sim.runFor(200); });
  const seen: string[] = [], note = (name: string) => (...at: unknown[]) => void seen.push(name + (name === "press" || name === "release" ? ` ${at[0]}` : ""));
  const controller = new Controller({ press: note("press"), release: note("release"), land: note("land"), move: note("move"), lift: note("lift") }, { width: 100, height: 100 });
  for (const s of sent) controller.hear(readPacket(s.bytes).events);
  controller.lost();
  controller.lost();
  expect(seen).toEqual(["press up", "land", "release up", "lift"]);
});

test("a long UP, which the watch ends with KEY_MENU, lets go of UP", () => {
  const event = (kind: number, key: number) => readPacket(new Uint8Array([0, kind, 0, 0, key, 0, 0])).events[0];
  expect(event(1, 13)).toMatchObject({ kind: "press", button: "up" });
  expect(event(2, 7)).toMatchObject({ kind: "release", button: "up" });
});

test("holding BACK quits MJ Link, and a back swipe doesn't", () => {
  expect(link((sim) => { sim.swipe("right"); sim.runFor(1000); }).sim.exited).toBe(false);
  expect(link((sim) => { sim.pressKey("back", 2500); sim.runFor(3000); }).sim.exited).toBe(true);
});

test("mj serve gives the controller to the tab that came into view last", async () => {
  const { server, browserToken, controller, cleanup } = bridge(0, () => "", {});
  const open = async (name: string) => {
    const socket = new Client(`ws://127.0.0.1:${server.port}/watch?token=${browserToken}`, { headers: { Origin: `http://127.0.0.1:${server.port}` } });
    await new Promise((done) => { socket.onmessage = done; });
    socket.onmessage = ({ data }) => void got.push([name, JSON.parse(String(data)).controller]);
    return { close: () => socket.close(), show: (visible: boolean) => socket.send(JSON.stringify({ visible })) };
  };
  const got: [string, ControllerEvent[] | null][] = [], screen: ControllerEvent = { kind: "screen", width: 454, height: 454 }, press: ControllerEvent = { kind: "press", button: "up" };
  const heard = async (...wanted: typeof got) => {
    for (const end = Date.now() + 5000; got.length < wanted.length && Date.now() < end;) await Bun.sleep(5);
    // Two tabs' messages can arrive in either order.
    expect(got.splice(0).sort()).toEqual(wanted.sort());
  };
  try {
    const first = await open("first"), second = await open("second");
    controller.hear([screen]);
    first.show(true);
    await heard(["first", [screen]]);
    controller.hear([press]);
    await heard(["first", [press]]);
    second.show(true);
    await heard(["first", null], ["second", [screen]]);
    second.show(false);
    await heard(["second", null], ["first", [screen]]);
    second.show(true);
    await heard(["first", null], ["second", [screen]]);
    second.close();
    await heard(["first", [screen]]);
    controller.lost();
    await heard(["first", null]);
  } finally { cleanup(); server.stop(true); }
});

test("MJ Link is offered to exactly the watches it was checked on", () => {
  const { watches } = JSON.parse(readFileSync(join(import.meta.dir, "../profiles/watches.json"), "utf8")) as Watches;
  expect(readManifest(join(import.meta.dir, "../controller/manifest.xml"))!.products).toEqual(watches.filter((w) => w.link === "ok").map((w) => w.id));
});

test("a packet from another version is refused", () => {
  expect(() => readPacket(new Uint8Array(4))).toThrow("isn't a whole packet");
  expect(() => readPacket(new Uint8Array([0, 9, 0, 0, 0, 0, 0]))).toThrow("event 9");
});

test("macOS helper failures report missing CLT, TCC aborts and Swift errors", () => {
  expect(helperFailure("xcode-select: note: No developer tools were found, requesting install.\nSee `man xcode-select` for more details.\n", null, "darwin")).toContain("xcode-select --install");
  expect(helperFailure("", "SIGABRT", "darwin")).toContain("Privacy & Security > Bluetooth");
  expect(helperFailure("tools/controller.swift:10:5: error: cannot find 'foo'\n    foo\n    ^~~\n", null, "darwin")).toBe("tools/controller.swift:10:5: error: cannot find 'foo'");
  expect(helperFailure("Traceback:\nImportError: No module named dbus\n", null, "linux")).toBe("ImportError: No module named dbus");
});
