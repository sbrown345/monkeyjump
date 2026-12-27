import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newApp } from "../src/app/new.ts";
import { buildAsync, buildCold } from "../src/build/build.ts";
import { lint } from "../src/lint/lint.ts";
import { parsePrg } from "../src/prg/reader.ts";
import { enrichPrg } from "../src/prg/debugxml.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { Session } from "../src/session.ts";
import type { PhoneOptions } from "../src/sim/phone.ts";
import { WEB_FIXTURE_PORT } from "./web-server.ts";
import { sharedPrg } from "./fixtures.ts";

const DIR = join(import.meta.dir, "..", "fixtures", "web");
let PRG = "";
const BASE = `http://127.0.0.1:${WEB_FIXTURE_PORT}`;
let server: ReturnType<typeof Bun.spawn> | null = null;

const serving = async () => {
  try {
    return (await fetch(`${BASE}/json`)).ok;
  } catch {
    return false;
  }
};

beforeAll(async () => {
  PRG = sharedPrg("fixtures/web");
  // Its own process: a live request blocks this one until the reply is in.
  if (await serving()) return;
  server = Bun.spawn([process.execPath, join(import.meta.dir, "web-server.ts")], { stdout: "ignore", stderr: "inherit" });
  for (let i = 0; i < 50 && !(await serving()); i++) await Bun.sleep(100);
}, 120_000);
afterAll(() => server?.kill());

const run = (phone: PhoneOptions | undefined) => {
  const s = new Session(PRG, { phone });
  s.start();
  // A live request's real wait counts as watch time, so a busy machine takes longer to get here.
  s.sim.runUntil(s.sim.clock + 600e6, () => s.sim.log.some((l) => l.text === "done"));
  return { s, lines: s.sim.log.map((l) => l.text).join("\n").split("\n") };
};
const line = (lines: string[], name: string) => lines.find((l) => l.startsWith(name + " "));

test("requests are still reported after a relaunch and after a restore", () => {
  const s = new Session(PRG, { logFile: false, phone: { routes: [{ url: "*", json: { ok: true } }] } }).start(), heard: string[] = [];
  const cp = s.checkpoint();
  s.sim.onWeb = (r) => heard.push(r.url);
  const next = () => { heard.length = 0; s.run("wait 5s"); return heard.length; };
  expect(next()).toBeGreaterThan(0);
  s.relaunch();
  expect(next()).toBeGreaterThan(0);
  s.restore(cp);
  expect(next()).toBeGreaterThan(0);
});

describe("web fixture", () => {
  // Recorded from Garmin's simulator with "Use Device HTTPS Requirements"
  // off, the server running and nothing else in flight.
  test("matches Garmin's simulator line for line", () => {
    const { s, lines } = run({ live: true, allowHttp: true });
    const expected = readFileSync(join(DIR, "expected-garmin.txt"), "utf8").trim().split("\n");
    expect(lines).toEqual(expected);
    expect(s.sim.crash).toBeNull();
    expect(s.sim.webLog.find((r) => r.url === `${BASE}/json`)?.from).toBe("live");
  }, 60_000);

  test("image requests, openWebPage, OAuth, connection checks and transmit", () => {
    const { s } = run({ live: true, allowHttp: true, oauth: { code: "abc123" } });
    const n = s.sim.log.length;
    s.run("press enter; wait 30s");
    expect(s.sim.log.slice(n).map((l) => l.text)).toEqual([
      "settings = true true 2",
      "image = 200 bitmap 20x10",
      "image.small = 200 bitmap 40x20",
      "image.404 = 404 null",
      "image.notimage = -1006 null",
      'oauth = 200 {"myCode":"abc123"}',
      "check = Bfalsenull 2",
      "check = nullBfalse 0",
      "transmit = complete",
    ]);
    expect(s.sim.webLog.some((r) => r.op === "openWebPage" && r.url === `${BASE}/page?q=a%20b`)).toBe(true);
    expect(s.sim.warnings.some((w) => w.text.includes("api.gcs.garmin.com"))).toBe(true);
  }, 60_000);

  test("phone off fails requests with -104, even ones already on their way; phone on brings it back", () => {
    const s = new Session(PRG, { phone: { allowHttp: true, routes: [{ url: `${BASE}/json`, json: { i: 1 } }, { url: `${BASE}/text`, text: "routed" }] } });
    s.start();
    expect(s.step("phone off")).toEqual({ phone: false });
    s.sim.runFor(120_000);
    const lines = s.sim.log.map((l) => l.text).join("\n").split("\n");
    expect(line(lines, "json.auto")).toStartWith("json.auto = -104");
    expect(s.step("phone on")).toEqual({ phone: true });
    expect(() => new Session(PRG, {}).step("phone on")).toThrow("this run has no phone");
  }, 60_000);

  test("a routes file answers without the network", () => {
    const { s, lines } = run({ allowHttp: true, routes: [{ url: `${BASE}/json`, json: { i: 1, big: 3000000000, f: 2.0 } }, { url: `${BASE}/text`, text: "routed" }] });
    expect(line(lines, "json.auto")).toBe('json.auto = 200 {"big":L3000000000,"f":N2,"i":N1}');
    expect(line(lines, "text.auto")).toBe('text.auto = 200 "routed"');
    expect(line(lines, "status.404")).toBe("status.404 = 404 null");
    expect(s.sim.webLog.find((r) => r.url === `${BASE}/json`)?.from).toBe("route");
    expect(s.sim.warnings.some((w) => w.text.includes("no route for GET"))).toBe(true);
  }, 60_000);

  test("without a phone requests fail with -104", () => {
    const { s, lines } = run(undefined);
    expect(line(lines, "json.auto")).toBe("json.auto = -104 null");
    s.run("press enter");
    expect(s.sim.log.some((l) => l.text === "settings = false false 1")).toBe(true);
  }, 60_000);

  test("plain http fails with -1001 unless allowed, after header and URL checks", () => {
    const { lines } = run({ live: true });
    expect(line(lines, "json.auto")).toBe("json.auto = -1001 null");
    expect(line(lines, "header.number")).toBe("header.number = -200 null");
    expect(line(lines, "badurl")).toBe("badurl = -300 null");
  }, 60_000);
});

describe("replies and messages", () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-web-"));
  let prg = "";
  beforeAll(async () => {
    const dir = join(tmp, "talk");
    newApp(dir, { name: "Talk", devices: [DEFAULT_DEVICE] });
    for (const name of ["manifest.xml", "manifest-debug.xml"]) {
      const file = join(dir, name);
      writeFileSync(file, readFileSync(file, "utf8").replace("<iq:permissions/>", '<iq:permissions><iq:uses-permission id="Communications"/></iq:permissions>'));
    }
    writeFileSync(join(dir, "source", "TalkView.mc"), `import Toybox.Communications;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;
class Sent extends Communications.ConnectionListener {
    function initialize() { ConnectionListener.initialize(); }
    function onComplete() as Void { System.println("sent"); }
    function onError() as Void { System.println("failed"); }
}
class TalkView extends WatchUi.View {
    function initialize() { View.initialize(); }
    function fractions() as Void { Communications.makeWebRequest("https://talk.test/fractions", null, {}, method(:onFractions)); }
    function onFractions(code as Number, data as Dictionary or String or Null) as Void {
        var d = data as Dictionary;
        System.println(d["tenth"] == 0.1f);
        System.println((d["big"] as Float).toNumber());
    }
    function hearOne() as Void { Communications.registerForPhoneAppMessages(method(:onOne)); }
    function onOne(msg as Communications.PhoneAppMessage) as Void {
        System.println("heard " + msg.data);
        Communications.registerForPhoneAppMessages(null);
    }
    function send() as Void { Communications.transmit("hi", null, new Sent()); }
    function ask() as Void { Communications.makeWebRequest("https://talk.test/ask", null, {}, method(:onCode)); }
    function onCode(code as Number, data as Dictionary or String or Null) as Void { System.println("code " + code); }
    function hearAll() as Void { Communications.registerForPhoneAppMessages(method(:onMessage)); }
    function onMessage(msg as Communications.PhoneAppMessage) as Void { System.println("heard " + msg.data); }
    function signIn() as Void {
        Communications.registerForOAuthMessages(method(:onSignIn));
        Communications.makeOAuthRequest("https://talk.test/in", {}, "https://talk.test/done", Communications.OAUTH_RESULT_TYPE_URL, {"code" => "code"});
    }
    function onSignIn(msg as Communications.OAuthMessage) as Void { System.println("signed in"); }
    function form() as Void { Communications.makeWebRequest("https://talk.test/form", null, {:responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_URL_ENCODED}, method(:onForm)); }
    function onForm(code as Number, data as Dictionary or String or Null) as Void {
        var d = data as Dictionary;
        System.println(code + " " + d["rate"] + " " + d["name"] + " " + d["odd"]);
    }
    function sendOdd() as Void { Communications.transmit(['"', Math.sqrt(-1.0), 2.5, {'"' => 'a'}], null, new Sent()); }
    function lteOn() as Void { Communications.enableConnection({:type => Communications.CONNECTION_TYPE_LTE, :updateCallback => method(:onLte)}); }
    function lteOff() as Void { Communications.disableConnection(null); }
    function onLte(info as {:type as Communications.ConnectionType, :connected as Boolean, :errorCode as Communications.LteConnectionStatus or Null}) as Void { if (info[:connected] == true) { System.println(System.getTimer()); } }
    function press() as Void {}
}
`);
    const built = await buildAsync(dir, {});
    if (!built.ok) throw new Error(built.raw);
    prg = built.prg;
  }, 120_000);
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  const talk = (script: string, options: { phone?: PhoneOptions; lte?: PhoneOptions } = { phone: { routes: [] } }) => {
    const s = new Session(prg, { logFile: false, ...options }), sent: string[] = [];
    s.sim.onTransmit = (json) => sent.push(json);
    s.start().run(script);
    expect(s.sim.crash).toBeNull();
    return { s, sent, said: s.sim.log.map((l) => l.text) };
  };

  test("a fraction in a JSON reply has a Float's 32 bits", () => {
    const routes = [{ url: "https://talk.test/fractions", contentType: "application/json", text: '{"tenth": 0.1, "big": 16777217.0}' }];
    expect(talk("call view.fractions; wait 3s", { phone: { routes } }).said).toEqual(["true", "16777216"]);
  });

  test("a message waits when the one before it made the app stop listening", () => {
    expect(talk("message 1; message 2; wait 2s; call view.hearOne; wait 1s").said).toEqual(["heard 1"]);
    expect(talk("message 1; message 2; wait 2s; call view.hearOne; wait 1s; message 3; wait 2s; call view.hearOne; wait 1s; call view.hearOne; wait 1s").said).toEqual(["heard 1", "heard 2", "heard 3"]);
  });

  test("phone off loses what is on its way to the phone or from it", () => {
    const sending = talk("call view.send; phone off; wait 3s");
    expect(sending.said).toEqual(["failed"]);
    expect(sending.sent).toEqual([]);
    expect(talk("call view.send; wait 3s; phone off; wait 3s").said).toEqual(["sent"]);
    const hearing = talk("call view.hearAll; message 1; phone off; wait 3s; phone on; message 2; wait 3s");
    expect(hearing.said).toEqual(["heard 2"]);
    expect(hearing.s.sim.warnings.some((w) => w.text.includes("lost"))).toBe(true);
    const back = talk("call view.hearAll; message 1; call view.send; phone off; wait 1ms; phone on; wait 3s");
    expect(back.said).toEqual(["failed"]);
    expect(back.sent).toEqual([]);
    const phone = { routes: [], oauth: { code: "abc" } };
    expect(talk("call view.signIn; phone off; phone on; wait 3s", { phone }).said).toEqual([]);
    expect(talk("call view.ask; phone off; phone on; wait 3s", { phone: { routes: [{ url: "*", json: {} }] } }).said).toEqual(["code -104"]);
    expect(talk("call view.ask; wait 3s", { phone: { routes: [{ url: "*", json: {} }] } }).said).toEqual(["code 200"]);
    expect(talk("call view.signIn; phone off; wait 3s", { phone }).said).toEqual([]);
    expect(talk("call view.signIn; wait 3s", { phone }).said).toEqual(["signed in"]);
  });

  test("a % that starts no escape in a form reply stays as it is", () => {
    const routes = [{ url: "https://talk.test/form", contentType: "application/x-www-form-urlencoded", text: "rate=100%&name=caf%C3%A9%21&odd=%zz%2" }];
    expect(talk("call view.form; wait 3s", { phone: { routes } }).said).toEqual(["200 100% café! %zz%2"]);
  });

  test("what transmit sends is always JSON", () => {
    const { sent } = talk("call view.sendOdd; wait 3s");
    expect(sent.map((json) => JSON.parse(json))).toEqual([['"', null, 2.5, { '"': "a" }]]);
  });

  test("LTE turned off and on while searching starts its search again", () => {
    const connectedMs = (script: string) => talk(`${script}; wait 20s`, { lte: { routes: [] } }).said.map(Number);
    const [alone] = connectedMs("call view.lteOn");
    const again = connectedMs("call view.lteOn; wait 2s; call view.lteOff; call view.lteOn");
    expect(again.length).toBe(1);
    expect(again[0]! - alone!).toBeGreaterThanOrEqual(2000);
    expect(again[0]! - alone!).toBeLessThan(2100);
  });
});

describe("web lint rules", () => {
  test("lint finishes on an app whose class extends a native class at its own offset", () => {
    const prg = parsePrg(new Uint8Array(readFileSync(PRG)));
    enrichPrg(prg, PRG, DEFAULT_DEVICE);
    const delegate = [...prg.classdefs].find(([off, cd]) => (cd.extendsRef & 0xffffff) === off);
    expect(delegate).toBeDefined();
    expect(lint(prg, { ciq: "6.0.3" }).some((f) => f.rule.startsWith("web-"))).toBe(true);
  }, 10_000);

  test("each mistake in fixtures/weblint is caught at its line, and the correct call isn't", () => {
    const dir = join(import.meta.dir, "..", "fixtures", "weblint");
    const out = join(dir, "bin", "Lint.prg");
    const r = buildCold(dir, { out });
    if (!r.ok) throw new Error(r.raw);
    const prg = parsePrg(new Uint8Array(readFileSync(out)));
    enrichPrg(prg, out, DEFAULT_DEVICE);
    const found = lint(prg, { ciq: "6.0.3" }).filter((f) => f.rule.startsWith("web-")).map((f) => `${f.rule} ${f.at?.split(":")[1]}`);
    expect(found.sort()).toEqual(["web-callback-context 20", "web-header 17", "web-header 18", "web-http 21", "web-image-service 22", "web-null-options 16", "web-raw-params 19"]);
  }, 120_000);
});
