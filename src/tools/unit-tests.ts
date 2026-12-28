import type { Simulator } from "../sim/sim.ts";
import type { Value } from "../vm/values.ts";

export interface TestResult {
  index: number;
  name: string;
  status: "PASS" | "FAIL" | "ERROR";
  assertion?: boolean; // an ERROR from a failed assert
  detail?: string;
  where?: string;
  watchMs: number; // watch time the test took
  ops: number; // bytecodes in its callback
  log: string[];
}

export class NoTestsError extends Error {}

// The compiler generates a harness (UnitTests.mcgen): getTestObject()
// returns a RunNoEvil with getNumberOfTests(), getTestName(i) and runTest(i).
function harness(sim: Simulator): Value {
  const { vm } = sim;
  if (!sim.startForTests()) return null;
  const id = vm.idOf("getTestObject");
  const fn = id >= 0 ? vm.globals.members.get(id) : undefined;
  if (!fn || typeof fn !== "object" || !("pc" in fn)) throw new NoTestsError("no getTestObject(): build the project with --unit-test (mj test does) and add (:test) functions");
  return sim.callback("getTestObject", () => vm.call(fn as Parameters<typeof vm.call>[0], vm.globals, []));
}

export function testNames(sim: Simulator): string[] {
  const suite = harness(sim);
  if (sim.crash) throw new Error(`the app crashed before its tests could run: ${sim.crash.kind}: ${sim.crash.detail}`);
  const count = Number(sim.callback("count", () => sim.invoke(suite, "getNumberOfTests", [])) ?? 0);
  return Array.from({ length: count }, (_, i) => String(sim.callback("name", () => sim.invoke(suite, "getTestName", [i]))));
}

// Read after a callback (TypeScript keeps the earlier null check).
const crashOf = (sim: Simulator) => sim.crash as Simulator["crash"];

export function runTest(sim: Simulator, index: number, name: string): TestResult {
  const suite = harness(sim);
  const base: TestResult = { index, name, status: "ERROR", watchMs: 0, ops: 0, log: [] };
  if (sim.crash) return { ...base, detail: `before the test: ${sim.crash.kind}: ${sim.crash.detail}`, where: sim.crash.stack[0] };
  const logFrom = sim.log.length, startedUs = sim.clock;
  const returned = sim.callback(`test ${name}`, () => sim.invoke(suite, "runTest", [index]));
  const out: TestResult = { ...base, watchMs: (sim.clock - startedUs) / 1000, ops: sim.lastCb?.ops ?? 0, log: sim.log.slice(logFrom).map((l) => l.text) };
  const crash = crashOf(sim);
  if (crash) {
    // The crash report's own lines aren't test output.
    out.log = out.log.filter((l) => !l.startsWith(`${crash.kind}: `) && !l.startsWith("  at "));
    const assert = crash.kind === "Unhandled Exception" && /^AssertException\b/.test(crash.detail);
    return { ...out, status: "ERROR", assertion: assert, detail: assert ? crash.detail.replace(/^AssertException:?\s*/, "") : `${crash.kind}: ${crash.detail}`, where: crash.stack.find((f) => !/RunNoEvil|UnitTests\.mcgen/.test(f)) ?? crash.stack[0] };
  }
  if (sim.exited) return { ...out, status: "ERROR", detail: "the test exited the app (System.exit) before returning" };
  if (returned === true) return { ...out, status: "PASS" };
  if (returned === false) return { ...out, status: "FAIL", detail: "returned false" };
  return { ...out, status: "ERROR", detail: `the test returned no result (${sim.vm.str(returned)})` };
}
