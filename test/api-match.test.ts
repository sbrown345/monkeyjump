import { beforeAll, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { apiMember, loadApi, signatureArity } from "../src/api/apimir.ts";
import { lint } from "../src/lint/lint.ts";
import { enrichPrg } from "../src/prg/debugxml.ts";
import { parsePrg } from "../src/prg/reader.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { Simulator } from "../src/sim/sim.ts";
import { VM } from "../src/vm/vm.ts";

// Members Garmin's VM has although api.mir doesn't declare them, each
// confirmed in Garmin's simulator.
const UNDECLARED_ON_GARMIN = new Set(["Char", "Boolean", "Symbol", "String", "Array", "Dictionary"].map((c) => `Toybox.Lang.${c}.format`));
const ANY_ARITY = new Set(["Toybox.Lang.Method.invoke"]);

const fixture = join(import.meta.dir, "..", "fixtures", "basic");
const prg = join(fixture, "bin", "Basic.prg");

function nativesMjDefines(): string[] {
  const defined: string[] = [];
  const defNative = VM.prototype.defNative;
  VM.prototype.defNative = function (this: VM, ...args: Parameters<VM["defNative"]>) {
    defined.push(`${args[0].path}.${args[1]}`);
    return defNative.apply(this, args);
  };
  try {
    new Simulator(new Uint8Array(readFileSync(prg)));
  } finally {
    VM.prototype.defNative = defNative;
  }
  return defined;
}

const api = loadApi();
let natives: string[] = [];
beforeAll(() => {
  if (!existsSync(prg)) {
    const r = buildCold(fixture, { out: prg });
    if (!r.ok) throw new Error(r.raw);
  }
  natives = nativesMjDefines();
}, 120_000);
const declaration = (path: string) => {
  const dot = path.lastIndexOf(".");
  return apiMember(api, path.slice(0, dot), path.slice(dot + 1));
};

test("every native mj defines is a function the SDK declares on that class or a parent", () => {
  expect(natives.length).toBeGreaterThan(400);
  const invented = natives.filter((p) => !UNDECLARED_ON_GARMIN.has(p) && declaration(p)?.kind !== "function");
  expect(invented).toEqual([]);
});

test("every declared native gets the SDK's argument count", () => {
  const unchecked = natives.filter((p) => !UNDECLARED_ON_GARMIN.has(p) && !ANY_ARITY.has(p) && signatureArity(declaration(p)?.signature ?? "") === undefined);
  expect(unchecked).toEqual([]);
});

const arityFixture = join(import.meta.dir, "..", "fixtures", "arity");
const arityPrg = join(arityFixture, "bin", "Arity.prg");

test("a wrong argument count stops the app, and lint finds every one, run or not", () => {
  const r = buildCold(arityFixture, { out: arityPrg });
  if (!r.ok) throw new Error(r.raw);
  const s = new Session(arityPrg).start();
  s.run("wait 1s");
  expect(s.sim.crash).toMatchObject({ kind: "Too Many Arguments Error", during: "onUpdate" });
  expect(s.sim.crash?.stack[0]).toContain("ArityApp.mc:22");

  const prg = parsePrg(new Uint8Array(readFileSync(arityPrg)));
  enrichPrg(prg, arityPrg, DEFAULT_DEVICE);
  const found = lint(prg, { ciq: "6.0.3" }).filter((f) => f.rule === "arity").map((f) => f.at?.split(":")[1]);
  expect(found.sort()).toEqual(["13", "22", "23"]);
}, 120_000);
