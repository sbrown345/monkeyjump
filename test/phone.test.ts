import { expect, test } from "bun:test";
import { signatureArity } from "../src/api/apimir.ts";
import { Phone, type HttpRequest, type HttpResult } from "../src/sim/phone.ts";

const req: HttpRequest = { method: "POST", url: "https://example.test/up?seq=0", headers: {}, body: null };

test("a fail route answers its code for its first `times` requests, then the next route answers", () => {
  const phone = new Phone({ routes: [{ url: "https://example.test/up", fail: -300, times: 2, delayMs: 50 }, { url: "https://example.test/up", json: { ok: true } }] });
  const results: HttpResult[] = [];
  for (let i = 0; i < 3; i++) phone.send(req, (res) => results.push(res));
  expect(results.map((r) => (r.ok ? r.status : r.failure === "code" ? r.code : r.failure))).toEqual([-300, -300, 200]);
  expect(results[0]).toMatchObject({ delayMs: 50 });
});

test("a native's arity comes from its SDK signature", () => {
  expect(signatureArity("function disableConnection(options as {:type as $.Toybox.Communications.ConnectionType} or Null) as Void")).toBe(1);
  expect(signatureArity("function makeImageRequestNative(url as String, palette as Array<Number> or Null, responseCallback as (callback(responseCode as Number, data as Null) as Void), maxWidth as Number) as Void")).toBe(4);
  expect(signatureArity("function requestUpdate() as Void")).toBe(0);
});
