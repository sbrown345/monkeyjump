import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { apiDeclaration, cmpVersion, loadApi, type ApiIndex, type ApiMember } from "./apimir.ts";
import { STUBBED_APIS } from "./stubs.ts";
import { deviceApi, label, lastSegment, type DeviceApi } from "./deviceapi.ts";
import { instructionSize } from "../prg/disasm.ts";
import { parsePrg, type Prg } from "../prg/reader.ts";
import { ciqHome } from "../sim/profile.ts";
import { Simulator } from "../sim/sim.ts";
import { isFn, MClass } from "../vm/values.ts";
import { OP, type VM } from "../vm/vm.ts";

export interface HasQuery {
  scope: string;
  member: string;
}

export type ApiLevelFact = { ok: true } | { ok: false; reason: "newer" | "removed"; path: string; version: string };

export type DeviceFact =
  | { listed: "yes" }
  | { listed: "shared-name"; classes: string[] }
  | { listed: "no"; missing: string }
  | { listed: "not-recorded" }
  | { listed: "no-data" };

export type RuntimeFact =
  | { kind: "native"; owner: string }
  | { kind: "partial"; mode: "stub" | "approx"; owner: string; note: string }
  | { kind: "constant"; owner: string }
  | { kind: "namespace"; natives: number; functions: number }
  | { kind: "callback"; called: boolean; note: string }
  | { kind: "field" }
  | { kind: "missing" };

export type HasVerdict = "registered" | "partial" | "unchecked" | "not-in-mj" | "unavailable" | "unknown-member" | "unknown-scope";

export interface HasReport {
  query: HasQuery;
  target: { device: string; name: string; ciq: string; deviceCiq: string };
  sdk: { declaredIn: string; kind: ApiMember["kind"]; minSdk?: string; maxSdk?: string; signature?: string; permission?: string } | null;
  apiLevel: ApiLevelFact | null;
  device: DeviceFact | null;
  runtime: RuntimeFact;
  verdict: HasVerdict;
  suggestions: string[];
}

export const HAS_EXIT: Record<HasVerdict, number> = { registered: 0, partial: 0, unchecked: 0, "unknown-member": 2, "unknown-scope": 2, unavailable: 3, "not-in-mj": 4 };

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const HAS_USAGE = "usage: mj has <Scope.member> | <Scope> [has] :member | --app <prg|dir> [--device ID] [--ciq X.Y.Z] [--json]";

export function parseHasQuery(args: string[]): HasQuery {
  const words = args.join(" ").trim().split(/\s+/).filter(Boolean);
  if (words.length === 3 && words[1] === "has") words.splice(1, 1);
  let scope: string, member: string;
  if (words.length === 1) {
    const dot = words[0]!.lastIndexOf(".");
    scope = dot < 0 ? "Toybox" : words[0]!.slice(0, dot);
    member = words[0]!.slice(dot + 1);
  } else if (words.length === 2 && words[0] && words[1]) {
    scope = words[0];
    member = words[1];
  } else throw new Error(HAS_USAGE);
  member = member.replace(/^:/, "");
  const segments = scope.split(".");
  if (!segments.every((s) => IDENT.test(s)) || !IDENT.test(member)) throw new Error(`not a Monkey C name: ${words.join(" ")}\n${HAS_USAGE}`);
  if (segments[0] !== "Toybox") scope = `Toybox.${scope}`;
  return { scope, member };
}

function deviceFact(api: ApiIndex, dev: DeviceApi | null, q: HasQuery, declaredIn: string, kind: ApiMember["kind"]): DeviceFact {
  if (!dev) return { listed: "no-data" };
  if (!dev.labels.has(label(q.scope))) return { listed: "no", missing: q.scope };
  if (!dev.labels.has(label(declaredIn))) return { listed: "no", missing: declaredIn };
  const member = q.member;
  if (kind === "module" || kind === "class") return dev.labels.has(label(`${declaredIn}.${member}`)) ? { listed: "yes" } : { listed: "no", missing: `${declaredIn}.${member}` };
  if (kind !== "function") return { listed: "not-recorded" };
  const parent = lastSegment(declaredIn);
  if (!dev.functionsByParent.get(parent)?.has(member)) return { listed: "no", missing: `${declaredIn}.${member}` };
  const classes = (dev.labelsByName.get(parent) ?? []).filter((c) => api.scopes[c]?.[member]?.kind === "function");
  return classes.length > 1 ? { listed: "shared-name", classes } : { listed: "yes" };
}

function apiLevelFact(api: ApiIndex, q: HasQuery, decl: { scope: string; member: ApiMember }, ciq: string): ApiLevelFact {
  const paths = new Map([[`${decl.scope}.${q.member}`, decl.member]]);
  for (let path of [q.scope, decl.scope]) {
    for (let dot = path.lastIndexOf("."); dot >= 0; dot = path.lastIndexOf(".")) {
      const parent = path.slice(0, dot);
      const member = api.scopes[parent]?.[path.slice(dot + 1)];
      if (member) paths.set(path, member);
      path = parent;
    }
  }
  for (const [path, m] of paths) {
    if (m.minSdk && cmpVersion(m.minSdk, ciq) > 0) return { ok: false, reason: "newer", path, version: m.minSdk };
    if (m.maxSdk && cmpVersion(m.maxSdk, ciq) < 0) return { ok: false, reason: "removed", path, version: m.maxSdk };
  }
  return { ok: true };
}

function registered(vm: VM, scope: string, member: string): RuntimeFact {
  const owner = vm.native.get(scope);
  const id = vm.idOf(member);
  const v = owner && id >= 0 ? (owner instanceof MClass ? owner.lookup(id) : owner.members.get(id)) : undefined;
  if (v === undefined) return { kind: "missing" };
  if (isFn(v)) {
    if (!v.native) return { kind: "missing" };
    const ownPath = v.owner?.path ?? scope;
    const stub = STUBBED_APIS[`${scope}.${member}`] ?? STUBBED_APIS[`${ownPath}.${member}`];
    if (stub) return { kind: "partial", mode: stub.mode, owner: ownPath, note: stub.note };
    return { kind: "native", owner: ownPath };
  }
  return { kind: "constant", owner: scope };
}

export const MODULE_PERMISSION: Record<string, string> = {
  "Toybox.Sensor": "Sensor",
  "Toybox.SensorHistory": "SensorHistory",
  "Toybox.Position": "Positioning",
  "Toybox.Communications": "Communications",
  "Toybox.UserProfile": "UserProfile",
  "Toybox.Background": "Background",
  "Toybox.Notifications": "Notifications",
  "Toybox.Complications": "ComplicationSubscriber (or ComplicationPublisher)",
  "Toybox.BluetoothLowEnergy": "BluetoothLowEnergy",
  "Toybox.Ant": "Ant",
  "Toybox.Audio": "AudioOutput",
  "Toybox.Audio.Output": "AudioOutput",
  "Toybox.Audio.Capture": "AudioInput",
  "Toybox.ActivityRecording": "Fit",
  "Toybox.FitContributor": "FitContributor",
};

function permissionFor(scope: string): string | undefined {
  for (let s = scope; s; s = s.includes(".") ? s.slice(0, s.lastIndexOf(".")) : "") {
    if (MODULE_PERMISSION[s]) return MODULE_PERMISSION[s];
  }
  return undefined;
}

const APP_CALLBACKS: Record<string, { called: boolean; note: string }> = {
  "Toybox.WatchUi.View.onLayout": { called: true, note: "called when the view is shown" },
  "Toybox.WatchUi.View.onShow": { called: true, note: "called when the view is shown" },
  "Toybox.WatchUi.View.onUpdate": { called: true, note: "called on each frame or tick" },
  "Toybox.WatchUi.View.onHide": { called: true, note: "called when the view is hidden or closed" },
  "Toybox.WatchUi.WatchFace.onEnterSleep": { called: true, note: "called by the `sleep` script step" },
  "Toybox.WatchUi.WatchFace.onExitSleep": { called: true, note: "called by the `wake` script step" },
  "Toybox.WatchUi.WatchFace.onPartialUpdate": { called: false, note: "not called by mj (1 Hz MIP partial updates aren't scheduled)" },
  "Toybox.WatchUi.WatchFaceDelegate.onPowerBudgetExceeded": { called: false, note: "not called by mj (watch-face power budget isn't modelled)" },
  "Toybox.WatchUi.DataField.compute": { called: true, note: "called at 1 Hz during a run (drive with --activity or --state)" },
  "Toybox.WatchUi.DataField.onTimerStart": { called: true, note: "called by `timer start` or --activity" },
  "Toybox.WatchUi.DataField.onTimerStop": { called: true, note: "called by `timer stop`" },
  "Toybox.WatchUi.DataField.onTimerPause": { called: true, note: "called by `timer pause`" },
  "Toybox.WatchUi.DataField.onTimerResume": { called: true, note: "called by `timer resume`" },
  "Toybox.WatchUi.DataField.onTimerLap": { called: true, note: "called by `timer lap`" },
  "Toybox.WatchUi.DataField.onTimerReset": { called: true, note: "called by `timer reset`" },
  "Toybox.WatchUi.SimpleDataField.compute": { called: true, note: "called at 1 Hz during a run (drive with --activity or --state)" },
  "Toybox.WatchUi.BehaviorDelegate.onSelect": { called: true, note: "called on `press enter` or tap" },
  "Toybox.WatchUi.BehaviorDelegate.onBack": { called: true, note: "called on `press back`" },
  "Toybox.WatchUi.BehaviorDelegate.onMenu": { called: true, note: "called on `press menu` or holding the device's menu button" },
  "Toybox.WatchUi.BehaviorDelegate.onNextPage": { called: true, note: "called on `press down` or swipe up" },
  "Toybox.WatchUi.BehaviorDelegate.onPreviousPage": { called: true, note: "called on `press up` or swipe down" },
  "Toybox.WatchUi.InputDelegate.onKey": { called: true, note: "called on unhandled button presses" },
  "Toybox.WatchUi.InputDelegate.onKeyPressed": { called: true, note: "called when a button goes down" },
  "Toybox.WatchUi.InputDelegate.onKeyReleased": { called: true, note: "called when a button comes up" },
  "Toybox.WatchUi.InputDelegate.onTap": { called: true, note: "called on `tap X Y`" },
  "Toybox.WatchUi.InputDelegate.onSwipe": { called: true, note: "called on `swipe`" },
  "Toybox.WatchUi.InputDelegate.onDrag": { called: true, note: "called on `drag`" },
  "Toybox.Application.AppBase.getInitialView": { called: true, note: "called at app start" },
  "Toybox.Application.AppBase.getGlanceView": { called: true, note: "called on `glance` or `--glance`" },
  "Toybox.Application.AppBase.getServiceDelegate": { called: true, note: "called on `background` or temporal events" },
  "Toybox.Application.AppBase.onBackgroundData": { called: true, note: "called when background data arrives" },
  "Toybox.Application.AppBase.onStart": { called: true, note: "called at app start" },
  "Toybox.Application.AppBase.onStop": { called: true, note: "called at app stop" },
  "Toybox.System.ServiceDelegate.onTemporalEvent": { called: true, note: "called on `background` or when a registered temporal event fires" },
  "Toybox.Application.AppBase.getSyncDelegate": { called: true, note: "called when the app calls Communications.startSync" },
  "Toybox.Communications.SyncDelegate.isSyncNeeded": { called: true, note: "called when the app starts in sync mode" },
  "Toybox.Communications.SyncDelegate.onStartSync": { called: true, note: "called when isSyncNeeded() returns true" },
  "Toybox.Communications.SyncDelegate.onStopSync": { called: true, note: "called on `sync stop`" },
  "Toybox.System.ServiceDelegate.onSteps": { called: true, note: "called on `background steps`, or when `state steps` passes a multiple of 1000" },
  "Toybox.System.ServiceDelegate.onSleepTime": { called: true, note: "called on `background sleep`, or at the profile's sleepTime" },
  "Toybox.System.ServiceDelegate.onWakeTime": { called: true, note: "called on `background wake`, or at the profile's wakeTime" },
  "Toybox.System.ServiceDelegate.onActivityCompleted": { called: true, note: "called on `background activity`, or when an activity is saved" },
  "Toybox.System.ServiceDelegate.onGoalReached": { called: true, note: "called on `background goal steps`, or when `state steps` or `state floorsClimbed` reaches its goal" },
  "Toybox.System.ServiceDelegate.onOAuthResponse": { called: true, note: "called on `background signin`, or on `signin` while the app is closed" },
  "Toybox.System.ServiceDelegate.onPhoneAppMessage": { called: true, note: "called on `background message`, or on `message` while the app is closed" },
  "Toybox.BluetoothLowEnergy.BleDelegate.onScanResults": { called: true, note: "called when scanning with --ble <spec.json>" },
  "Toybox.BluetoothLowEnergy.BleDelegate.onConnectedStateChanged": { called: true, note: "called on pair/unpair with --ble <spec.json>" },
  "Toybox.BluetoothLowEnergy.BleDelegate.onCharacteristicChanged": { called: true, note: "called on notifications with --ble <spec.json>" },
  "Toybox.BluetoothLowEnergy.BleDelegate.onDescriptorWrite": { called: true, note: "called on descriptor writes with --ble <spec.json>" },
  "Toybox.BluetoothLowEnergy.BleDelegate.onCharacteristicRead": { called: true, note: "called on characteristic reads with --ble <spec.json>" },
  "Toybox.BluetoothLowEnergy.BleDelegate.onCharacteristicWrite": { called: true, note: "called on characteristic writes with --ble <spec.json>" },
};

function runtimeFact(api: ApiIndex, vm: VM, q: HasQuery, sdk: HasReport["sdk"]): RuntimeFact {
  if (sdk?.kind === "module" || sdk?.kind === "class") {
    const path = `${sdk.declaredIn}.${q.member}`;
    if (path === "Toybox.Lang.Rez") return { kind: "constant", owner: "the app's compiled resources" };
    if (!vm.native.has(path)) return { kind: "missing" };
    const functions = Object.entries(api.scopes[path] ?? {}).filter(([, m]) => m.kind === "function");
    return { kind: "namespace", functions: functions.length, natives: functions.filter(([n]) => registered(vm, path, n).kind === "native").length };
  }
  if (sdk?.kind === "var") return { kind: "field" };
  const cb = APP_CALLBACKS[`${q.scope}.${q.member}`] ?? (sdk ? APP_CALLBACKS[`${sdk.declaredIn}.${q.member}`] : undefined);
  if (cb) return { kind: "callback", called: cb.called, note: cb.note };
  const own = registered(vm, q.scope, q.member);
  return own.kind === "missing" && sdk ? registered(vm, sdk.declaredIn, q.member) : own;
}

function suggest(api: ApiIndex, q: HasQuery, scopeKnown: boolean): string[] {
  const near = (a: string, b: string) => a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase());
  if (!scopeKnown) return Object.keys(api.scopes).filter((s) => s.toLowerCase() === q.scope.toLowerCase() || lastSegment(s).toLowerCase() === lastSegment(q.scope).toLowerCase()).slice(0, 5);
  const names = new Set<string>();
  for (let s: string | undefined = q.scope; s; s = api.extends[s]) for (const n of Object.keys(api.scopes[s] ?? {})) if (near(n, q.member)) names.add(`${s}.${n}`);
  return [...names].slice(0, 8);
}

function evaluateHas(api: ApiIndex, sim: Simulator, devApi: DeviceApi | null, q: HasQuery): HasReport {
  const ciq = sim.ciq;
  const decl = apiDeclaration(api, q.scope, q.member);
  const perm = decl ? permissionFor(decl.member.kind === "module" || decl.member.kind === "class" ? `${decl.scope}.${q.member}` : decl.scope) : undefined;
  const sdk = decl ? { declaredIn: decl.scope, kind: decl.member.kind, minSdk: decl.member.minSdk, maxSdk: decl.member.maxSdk, signature: decl.member.signature, ...(perm ? { permission: perm } : {}) } : null;
  const apiLevel = decl ? apiLevelFact(api, q, decl, ciq) : null;
  const device = decl ? deviceFact(api, devApi, q, decl.scope, decl.member.kind) : null;
  const runtime = runtimeFact(api, sim.vm, q, sdk);
  const scopeKnown = Object.hasOwn(api.scopes, q.scope);
  const verdict: HasVerdict = !sdk
    ? scopeKnown ? "unknown-member" : "unknown-scope"
    : !apiLevel!.ok || device!.listed === "no"
      ? "unavailable"
      : runtime.kind === "missing" || (runtime.kind === "namespace" && runtime.functions > 0 && runtime.natives === 0) || (runtime.kind === "callback" && !runtime.called)
        ? "not-in-mj"
        : runtime.kind === "partial"
          ? "partial"
          : runtime.kind === "field" ? "unchecked" : "registered";
  return {
    query: q,
    target: { device: sim.profile.id, name: sim.profile.name, ciq, deviceCiq: sim.profile.ciqVersion },
    sdk,
    apiLevel,
    device,
    runtime,
    verdict,
    suggestions: sdk ? [] : suggest(api, q, scopeKnown),
  };
}

export function hasReport(q: HasQuery, opts: { device: string; ciq?: string }): HasReport {
  const compilerJson = join(ciqHome(), "Devices", opts.device, "compiler.json");
  if (!existsSync(compilerJson)) throw new Error(`no SDK device ${opts.device} (no ${compilerJson})`);
  const api = loadApi();
  const sim = new Simulator(new Uint8Array(), { deviceId: opts.device, ciq: opts.ciq });
  return evaluateHas(api, sim, deviceApi(opts.device), q);
}

export interface AppHasItem {
  api: string;
  verdict: HasVerdict;
  detail: string;
  permission?: string;
}

export interface AppHasReport {
  target: { device: string; name: string; ciq: string; deviceCiq: string };
  total: number;
  supported: number;
  partial: AppHasItem[];
  missingInMj: AppHasItem[];
  unavailable: AppHasItem[];
  permissions: string[];
}

export function scanPrgApis(prg: Prg, api: ApiIndex): { calls: HasQuery[]; fields: Set<string> } {
  const code = prg.code;
  const dv = new DataView(code.buffer, code.byteOffset, code.byteLength);
  const sym = (id: number) => prg.symbols.get(id) ?? "";
  const seen = new Map<string, HasQuery>();
  const add = (scope: string, member: string) => {
    const key = `${scope}.${member}`;
    if (!seen.has(key)) seen.set(key, { scope, member });
  };
  const modPath = (name: string): string | null => {
    if (!name.startsWith("Toybox_")) return null;
    const p = name.replace(/_/g, ".");
    return api.scopes[p] ? p : null;
  };
  const usedScopes = new Set<string>();
  const fieldNames = new Set<string>();
  for (let pc = 0; pc < code.length; ) {
    const op = code[pc]!;
    if (op === OP.FINDFIELD) {
      const mod = modPath(sym(dv.getUint32(pc + 1)));
      const member = sym(dv.getUint32(pc + 5));
      if (mod && member) {
        usedScopes.add(mod);
        add(mod, member);
      }
    } else if (op === OP.GETMODULE) {
      const name = sym(dv.getUint32(pc + 1));
      if (name.startsWith("Toybox_")) {
        const p = name.replace(/_/g, ".");
        const dot = p.lastIndexOf(".");
        if (dot > 0 && api.scopes[p]) {
          usedScopes.add(p);
          add(p.slice(0, dot), p.slice(dot + 1));
        }
      }
    } else if (op === OP.GETFIELDK || op === OP.GETLOCALFIELD) {
      const member = sym(dv.getUint32(pc + (op === OP.GETLOCALFIELD ? 2 : 1)));
      if (member) fieldNames.add(member);
    }
    pc += instructionSize(op);
  }
  for (const path of Object.keys(STUBBED_APIS)) {
    const dot = path.lastIndexOf(".");
    const scope = path.slice(0, dot);
    const member = path.slice(dot + 1);
    const topMod = scope.split(".").slice(0, 2).join(".");
    if (fieldNames.has(member) && (usedScopes.has(scope) || usedScopes.has(topMod))) add(scope, member);
  }
  return { calls: [...seen.values()].sort((a, b) => `${a.scope}.${a.member}`.localeCompare(`${b.scope}.${b.member}`)), fields: fieldNames };
}

export function hasAppReport(prgPath: string, opts: { device: string; ciq?: string }): AppHasReport {
  const compilerJson = join(ciqHome(), "Devices", opts.device, "compiler.json");
  if (!existsSync(compilerJson)) throw new Error(`no SDK device ${opts.device} (no ${compilerJson})`);
  const prg = parsePrg(new Uint8Array(readFileSync(prgPath)));
  const api = loadApi();
  const sim = new Simulator(new Uint8Array(), { deviceId: opts.device, ciq: opts.ciq });
  const devApi = deviceApi(opts.device);
  const queries = scanPrgApis(prg, api).calls;
  const partial: AppHasItem[] = [];
  const missingInMj: AppHasItem[] = [];
  const unavailable: AppHasItem[] = [];
  const perms = new Set<string>();
  let supported = 0;
  for (const q of queries) {
    const r = evaluateHas(api, sim, devApi, q);
    if (r.sdk?.permission) perms.add(r.sdk.permission);
    const apiName = `${q.scope}.${q.member}`;
    if (r.verdict === "not-in-mj") {
      missingInMj.push({ api: apiName, verdict: r.verdict, detail: runtimeText(r.runtime, r), permission: r.sdk?.permission });
    } else if (r.verdict === "unavailable") {
      const why = r.apiLevel && !r.apiLevel.ok ? `needs Connect IQ ${r.apiLevel.version}` : r.device ? deviceText(r.device, r.sdk!, q, sim.profile.id) : "unavailable";
      unavailable.push({ api: apiName, verdict: r.verdict, detail: why, permission: r.sdk?.permission });
    } else if (r.verdict === "partial") {
      partial.push({ api: apiName, verdict: r.verdict, detail: runtimeText(r.runtime, r), permission: r.sdk?.permission });
    } else if (r.verdict === "registered" || r.verdict === "unchecked") {
      supported++;
    }
  }
  return {
    target: { device: sim.profile.id, name: sim.profile.name, ciq: sim.ciq, deviceCiq: sim.profile.ciqVersion },
    total: queries.length,
    supported,
    partial,
    missingInMj,
    unavailable,
    permissions: [...perms].sort(),
  };
}

export function formatAppHasReport(r: AppHasReport): string {
  const t = r.target;
  const out = [`${r.total} Toybox APIs referenced on ${t.name} (${t.device}), API level ${t.ciq}: ${r.supported} supported, ${r.partial.length} stubbed/approx, ${r.missingInMj.length} missing in mj, ${r.unavailable.length} unavailable on target`];
  if (r.missingInMj.length) {
    out.push("\nmissing in mj (exit 4 at runtime):");
    for (const x of r.missingInMj) out.push(`  ${x.api}  — ${x.detail}`);
  }
  if (r.unavailable.length) {
    out.push("\nunavailable on target watch:");
    for (const x of r.unavailable) out.push(`  ${x.api}  — ${x.detail}`);
  }
  if (r.partial.length) {
    out.push("\nstubbed or approximated in mj:");
    for (const x of r.partial) out.push(`  ${x.api}  — ${x.detail}`);
  }
  if (r.permissions.length) out.push(`\npermissions used: ${r.permissions.join(", ")}`);
  return out.join("\n");
}

function deviceText(d: DeviceFact, sdk: NonNullable<HasReport["sdk"]>, q: HasQuery, device: string): string {
  const file = `${device}.api.debug.xml`;
  switch (d.listed) {
    case "yes":
      return `listed in the SDK's ${file}`;
    case "shared-name":
      return `listed in ${file} under the short name ${lastSegment(sdk.declaredIn)}, which ${d.classes.join(", ")} share: likely, not proven`;
    case "no":
      return `not in the SDK's ${file}${d.missing === `${sdk.declaredIn}.${q.member}` ? "" : ` (it has no ${d.missing})`}: the watch lacks it`;
    case "not-recorded":
      return `${file} doesn't list ${sdk.kind}s; ${sdk.declaredIn} is listed`;
    case "no-data":
      return `no ${file} in the SDK: API level only`;
  }
}

export function runtimeText(rt: RuntimeFact, r: HasReport): string {
  switch (rt.kind) {
    case "native":
      return `registered: a native on ${rt.owner} (registration only, not a fidelity check)`;
    case "partial":
      return `${rt.mode === "approx" ? "approximated" : "stubbed"} on ${rt.owner}: ${rt.note}`;
    case "constant":
      return `registered: a value on ${rt.owner}`;
    case "namespace":
      return `registered ${r.sdk?.kind ?? "namespace"}: natives for ${rt.natives} of its ${rt.functions} functions${rt.functions > 0 && rt.natives === 0 ? " (constants only)" : ""}`;
    case "callback":
      return `app callback (firmware calls it): ${rt.note}`;
    case "field":
      return "not checked: mj sets fields per object";
    case "missing":
      return "not registered: mj has no native for it";
  }
}

const RESULT: Record<HasVerdict, string> = {
  registered: "registered",
  partial: "registered in mj, but stubbed or approximated (see mj line above)",
  unchecked: "in the SDK for this target; mj's side not checked",
  "not-in-mj": "the SDK has it for this target, mj doesn't implement it",
  unavailable: "the SDK declares it, but not for this target",
  "unknown-member": "unknown member",
  "unknown-scope": "unknown scope",
};

export const verdictText = (v: HasVerdict) => RESULT[v];

export function formatHasReport(r: HasReport): string {
  const { query: q, target: t } = r;
  const ciqNote = t.ciq === t.deviceCiq ? "" : ` (--ciq; the device's SDK level is ${t.deviceCiq})`;
  const out = [`${q.scope}.${q.member} on ${t.name} (${t.device}), API level ${t.ciq}${ciqNote}`];
  const row = (k: string, v: string) => out.push(`  ${k.padEnd(10)} ${v}`);
  if (!r.sdk) {
    row("SDK", r.verdict === "unknown-scope" ? `api.mir declares no ${q.scope}` : `${q.scope} declares no ${q.member}, nor does any class it extends`);
    if (r.suggestions.length) row("", `did you mean ${r.suggestions.join(", ")}?`);
  } else {
    const range = [r.sdk.minSdk && `since ${r.sdk.minSdk}`, r.sdk.maxSdk && `until ${r.sdk.maxSdk}`].filter(Boolean).join(", ");
    const inherited = r.sdk.declaredIn === q.scope ? `in ${q.scope}` : `in ${r.sdk.declaredIn}, inherited`;
    row("SDK", `${r.sdk.kind} declared ${inherited}${range ? `, ${range}` : ""}`);
    if (r.sdk.signature) row("", r.sdk.signature);
    if (r.sdk.permission) row("permission", `<iq:uses-permission id="${r.sdk.permission}"/>`);
    const level = r.apiLevel!;
    row("API level", level.ok
      ? `in range at ${t.ciq}`
      : level.reason === "newer" ? `${level.path} needs ${level.version}, the target has ${t.ciq}` : `${level.path} was removed after ${level.version}`);
    row("device", deviceText(r.device!, r.sdk, q, t.device));
  }
  row("mj", runtimeText(r.runtime, r));
  out.push(`result: ${RESULT[r.verdict]} (exit ${HAS_EXIT[r.verdict]})`);
  return out.join("\n");
}
