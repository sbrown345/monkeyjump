import { scanPrgApis } from "../api/lookup.ts";
import { SERVICE_EVENTS, type ServiceEventName } from "../sim/processes.ts";
import type { Simulator } from "../sim/sim.ts";
import type { WatchFaceConfigTable } from "../prg/watchface-config.ts";
import { faceKnobs, knobsFor } from "./knobs.ts";

const KINDS = { 0: "face", 1: "app", 2: "field" } as const;
export type AppKind = (typeof KINDS)[keyof typeof KINDS];

const TAP_HANDLERS = ["onTap", "onHold", "onRelease", "onPress", "onSelectable", "onSelect"];
const SWIPE_HANDLERS = ["onSwipe", "onFlick", "onDrag", "onNextPage", "onPreviousPage", "onBack"];

export interface AppFacts {
  kind: AppKind;
  menu: boolean;
  touch: boolean;
  glance: boolean;
  tilt: boolean;
  web: boolean;
  phone: boolean;
  phoneMessages: boolean;
  knobs: string[];
  heading: boolean;
  face?: WatchFaceConfigTable;
  service: boolean;
  // What the app asks its background service to be started for, besides the time.
  events: Exclude<ServiceEventName, "temporal">[];
  notifies: boolean;
}

export function appFacts({ prg, vm, api, profile }: Simulator): AppFacts {
  const scan = scanPrgApis(prg, api), kind = KINDS[prg.entryPoints[0]?.appType as keyof typeof KINDS] ?? "app";
  const calls = scan.calls.map(({ scope, member }) => `${scope}.${member}`.replace(/^Toybox\./, ""));
  // The watch hands a data field its Activity.Info, so it never calls the module.
  if (kind === "field") calls.push("Activity.getActivityInfo");
  const reads = (...names: string[]) => names.some((name) => scan.fields.has(name));
  const handlers = new Set([...prg.classdefs.values()].flatMap((c) => c.fields.map((f) => vm.symName(f.sym))));
  const events = (["steps", "sleep", "wake", "activity", "message", "goal", "signin"] as const).filter((event) => calls.includes(`Background.registerFor${SERVICE_EVENTS[event].named}`));
  const phoneMessages = events.includes("message") || calls.includes("Communications.registerForPhoneAppMessages");
  const web = calls.some((c) => /^(Communications\.(make\w+Request|transmit|openWebPage)|Authentication\.makeOAuthRequest)$/.test(c));
  return {
    kind,
    menu: handlers.has("onMenu"),
    touch: [...TAP_HANDLERS, ...SWIPE_HANDLERS].some((name) => handlers.has(name)),
    glance: prg.header.glanceData > 0 && !!profile.glance,
    tilt: calls.some((c) => c.startsWith("Sensor.")) && reads("accel", "accelerometerData"),
    web,
    phoneMessages,
    phone: web || phoneMessages || reads("phoneConnected", "connectionInfo", "connectionAvailable"),
    knobs: [...faceKnobs(prg.watchFaceConfig), ...knobsFor(calls, scan.fields)],
    heading: knobsFor(calls, scan.fields).includes("heading"),
    face: prg.watchFaceConfig,
    service: prg.header.backgroundData > 0,
    events,
    notifies: calls.some((c) => c.startsWith("Notifications.")),
  };
}

export function usesAnt({ prg, vm }: Simulator): boolean {
  return prg.permissions.some((sym) => vm.symName(sym) === "Toybox_Ant");
}
