import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { signatureArity } from "../src/api/apimir.ts";
import { Session } from "../src/session.ts";
import { loadRoutesFile, Phone, routeFilePath, type HttpRequest, type HttpResult } from "../src/sim/phone.ts";
import { sdkPath } from "../src/sim/profile.ts";
import { sharedPrg } from "./fixtures.ts";

let sdk: string | undefined;
try { sdk = sdkPath(); } catch {}

const req: HttpRequest = { method: "POST", url: "https://example.test/up?seq=0", headers: {}, body: null };

test("a fail route answers its code for its first `times` requests, then the next route answers", () => {
  const phone = new Phone({ routes: [{ url: "https://example.test/up", fail: -300, times: 2, delayMs: 50 }, { url: "https://example.test/up", json: { ok: true } }] });
  const results: HttpResult[] = [];
  for (let i = 0; i < 3; i++) phone.send(req, (res) => results.push(res));
  expect(results.map((r) => (r.ok ? r.status : r.failure === "code" ? r.code : r.failure))).toEqual([-300, -300, 200]);
  expect(results[0]).toMatchObject({ delayMs: 50 });
});

test("routes files cannot enable live networking or read files outside their directory", () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-phone-test-"));
  const outside = join(tmpdir(), `mj-phone-outside-${process.pid}.txt`);
  try {
    writeFileSync(outside, "secret");
    const liveFile = join(dir, "live.json");
    writeFileSync(liveFile, JSON.stringify({ live: true, routes: [] }));
    expect(() => loadRoutesFile(liveFile)).toThrow("live and allowHttp aren't allowed");

    const httpFile = join(dir, "http.json");
    writeFileSync(httpFile, JSON.stringify({ allowHttp: true, routes: [] }));
    expect(() => loadRoutesFile(httpFile)).toThrow("live and allowHttp aren't allowed");

    expect(() => routeFilePath(dir, outside)).toThrow("is outside");
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(outside, { force: true });
  }
});

test("live fetch blocks cloud-metadata and link-local addresses", () => {
  const phone = new Phone({ live: true, allowHttp: true });
  for (const url of [
    "http://169.254.169.254/latest/meta-data/",
    "http://[::ffff:169.254.169.254]/latest/meta-data/",
    "http://[::ffff:a9fe:a9fe]/latest/meta-data/",
    "http://[fd00:ec2::254]/latest/meta-data/",
    "http://metadata.google.internal/",
  ]) {
    let got: HttpResult | undefined;
    phone.send({ method: "GET", url, headers: {}, body: null }, (res) => { got = res; });
    expect(got).toMatchObject({ ok: false, failure: "unreachable" });
    expect(!got?.ok && got?.detail).toContain("blocked host");
  }
  let v6Loopback: HttpResult | undefined;
  phone.send({ method: "GET", url: "http://[::1]:1/", headers: {}, body: null }, (res) => { v6Loopback = res; });
  expect(!v6Loopback?.ok && v6Loopback?.detail).not.toContain("blocked host");
});

test("a native's arity comes from its SDK signature", () => {
  expect(signatureArity("function disableConnection(options as {:type as $.Toybox.Communications.ConnectionType} or Null) as Void")).toBe(1);
  expect(signatureArity("function makeImageRequestNative(url as String, palette as Array<Number> or Null, responseCallback as (callback(responseCode as Number, data as Null) as Void), maxWidth as Number) as Void")).toBe(4);
  expect(signatureArity("function requestUpdate() as Void")).toBe(0);
});

test.skipIf(!sdk)("a phone taken away stays away when the app is opened again, until it is brought back", () => {
  const s = new Session(sharedPrg("fixtures/cases"), { phone: {} }).start();
  const connected = () => s.sim.phone !== null;
  s.run("phone off; relaunch");
  expect(connected()).toBe(false);
  const away = s.checkpoint();
  s.run("phone on; relaunch");
  expect(connected()).toBe(true);
  s.restore(away);
  expect(connected()).toBe(false);
}, 60_000);
