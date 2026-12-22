import { scanPrgApis } from "../api/lookup.ts";
import type { Simulator } from "../sim/sim.ts";
import type { WatchFaceConfigTable } from "../prg/watchface-config.ts";
import { faceKnobs, knobsFor } from "./knobs.ts";

const KINDS = { 0: "face", 1: "app", 2: "field" } as const;
export type AppKind = (typeof KINDS)[keyof typeof KINDS];

export interface AppFacts {
  kind: AppKind;
  menu: boolean;
  glance: boolean;
  tilt: boolean;
  web: boolean;
  phone: boolean;
  knobs: string[];
  heading: boolean;
  face?: WatchFaceConfigTable;
  service: boolean;
  notifies: boolean;
}

export function appFacts({ prg, vm, api, profile }: Simulator): AppFacts {
  const scan = scanPrgApis(prg, api), kind = KINDS[prg.entryPoints[0]?.appType as keyof typeof KINDS] ?? "app";
  const calls = scan.calls.map(({ scope, member }) => `${scope}.${member}`.replace(/^Toybox\./, ""));
  // The watch hands a data field its Activity.Info, so it never calls the module.
  if (kind === "field") calls.push("Activity.getActivityInfo");
  const reads = (...names: string[]) => names.some((name) => scan.fields.has(name));
  const web = calls.some((c) => /^Communications\.(make\w+Request|transmit|openWebPage)$/.test(c));
  return {
    kind,
    menu: [...prg.classdefs.values()].some((c) => c.fields.some((f) => vm.symName(f.sym) === "onMenu")),
    glance: prg.header.glanceData > 0 && !!profile.glance,
    tilt: calls.some((c) => c.startsWith("Sensor.")) && reads("accel", "accelerometerData"),
    web,
    phone: web || reads("phoneConnected", "connectionInfo", "connectionAvailable"),
    knobs: [...faceKnobs(prg.watchFaceConfig), ...knobsFor(calls, scan.fields)],
    heading: knobsFor(calls, scan.fields).includes("heading"),
    face: prg.watchFaceConfig,
    service: prg.header.backgroundData > 0,
    notifies: calls.some((c) => c.startsWith("Notifications.")),
  };
}

export function usesAnt({ prg, vm }: Simulator): boolean {
  return prg.permissions.some((sym) => vm.symName(sym) === "Toybox_Ant");
}
