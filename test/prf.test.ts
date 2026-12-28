import { expect, test } from "bun:test";
import { Session } from "../src/session.ts";
import { functionName } from "../src/sim/prof.ts";
import { readPrf, watchProfile } from "../src/tools/prf.ts";
import { sharedPrg } from "./fixtures.ts";

const CODE = 0x10000000, NATIVE = 0x40050001, UNKNOWN_NATIVE = 0x40050002;
const NATIVE_CALL = 1, APP_CALL = 2, RETURN = 3;

function varint(value: number): number[] {
  return value < 128 ? [value] : [value % 128 + 128, ...varint(Math.floor(value / 128))];
}
function record(...fields: number[]): number[] {
  const body = fields.flatMap((value, i) => [(i + 1) << 3, ...varint(value)]);
  return [...varint(body.length), ...body];
}
const HEADER = record(4954, 826, 1000000, 2);
const file = (...records: number[][]) => Uint8Array.from([...HEADER, ...records.flat()]);

function ran() {
  const s = new Session(sharedPrg("demos/steps"), { profileCode: true }).start();
  s.run("wait 1s");
  const profile = s.sim.vm.codeProfile!;
  const entry = [...profile.functions.keys()].find((pc) => functionName(profile, pc)!.endsWith(".onUpdate"))!;
  const [site, native] = [...profile.nativeSites].find(([pc]) => profile.functionPc[pc] === entry)!;
  return { prg: s.sim.prg, profile, entry, site, native, view: functionName(profile, entry)! };
}

test("a watch's profile gives each function its own time per frame, and names built-ins by where mj calls them", () => {
  const { prg, profile, entry, site, native, view } = ran();
  const frame = (at: number) => [
    record(at, CODE + entry, APP_CALL, 0),
    record(at + 100, NATIVE, NATIVE_CALL, CODE + site + 2),
    record(at + 400, NATIVE, RETURN, CODE + site + 2),
    record(at + 500, UNKNOWN_NATIVE, NATIVE_CALL, 0),
    record(at + 550, UNKNOWN_NATIVE, RETURN, 0),
    record(at + 1000, CODE + entry, RETURN, 0),
  ];
  const cutShort = [record(9000, CODE + entry, APP_CALL, 0), record(9100, NATIVE, NATIVE_CALL, CODE + site + 2)];
  const watch = watchProfile(readPrf(file(...frame(1000), ...frame(3000), ...cutShort)), prg, profile);
  expect(watch).toMatchObject({ part: "B4954", firmware: "8.26", full: false, frames: 2 });
  expect(watch.totalMs).toBeCloseTo(1);
  expect(watch.functions).toHaveLength(1);
  expect(watch.functions[0]!.key).toBe(view);
  expect(watch.functions[0]!.codeMs).toBeCloseTo(0.65);
  expect(watch.functions[0]!.nativeMs).toBeCloseTo(0.35);
  expect(watch.natives.map(({ key, usPerCall }) => [key, usPerCall])).toEqual([[native, 300], ["built-in 0x40050002", 50]]);
});

test("a file cut off inside a record keeps the records before it, and other files are refused", () => {
  const cut = file(record(1000, CODE, APP_CALL, 0), record(2000, CODE, RETURN, 0)).slice(0, -3);
  expect(readPrf(cut).events).toEqual([{ us: 1000, target: CODE, kind: APP_CALL, caller: 0 }]);
  expect(() => readPrf(new Uint8Array())).toThrow("not a profile from a watch");
  expect(() => readPrf(new TextEncoder().encode("println log\n"))).toThrow("not a profile from a watch");
});
