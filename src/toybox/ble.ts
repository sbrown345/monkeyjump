import { readFileSync } from "node:fs";
import type { Simulator } from "../sim/sim.ts";
import { MDict, MLong, MObj, newBytes, newStr, type Value } from "../vm/values.ts";
import { toNum, VmError, type VM } from "../vm/vm.ts";

export interface BleNotifySpec {
  atMs?: number;
  everyMs?: number;
  bytes: number[] | string;
}

export interface BleCharSpec {
  uuid: string;
  value?: number[] | string;
  descriptors?: string[];
  notifications?: BleNotifySpec[];
}

export interface BleServiceSpec {
  uuid: string;
  characteristics: BleCharSpec[];
}

export interface BleDeviceSpec {
  name: string;
  rssi?: number;
  services: BleServiceSpec[];
  manufacturerData?: Record<string, number[] | string>;
}

export interface BleSpec {
  devices?: BleDeviceSpec[];
  heartBeatIntervals?: number[];
}

const CCCD_UUID = "00002902-0000-1000-8000-00805f9b34fb";

function normUuid(u: string): string {
  const s = u.trim().toLowerCase();
  if (/^[0-9a-f]{4}$/.test(s)) return `0000${s}-0000-1000-8000-00805f9b34fb`;
  if (/^[0-9a-f]{8}$/.test(s)) return `${s}-0000-1000-8000-00805f9b34fb`;
  return s;
}

function parseBytes(raw: number[] | string | undefined): Uint8Array {
  if (!raw) return new Uint8Array(0);
  if (Array.isArray(raw)) return new Uint8Array(raw.map((n) => n & 0xff));
  const hex = raw.replace(/[\s:-]/g, "");
  const out = new Uint8Array(Math.floor(hex.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16) & 0xff;
  return out;
}

function extractHrRr(uuid: string, bytes: Uint8Array): number[] {
  if (normUuid(uuid) !== normUuid("2a37") || bytes.length < 4) return [];
  const flags = bytes[0]!;
  if ((flags & 0x10) === 0) return [];
  let p = (flags & 0x01) ? 3 : 2;
  if (flags & 0x08) p += 2;
  const rr: number[] = [];
  while (p + 1 < bytes.length) {
    const raw = bytes[p]! | (bytes[p + 1]! << 8);
    rr.push(Math.round((raw * 1000) / 1024));
    p += 2;
  }
  return rr;
}

function loadBleSpec(path: string | undefined): BleSpec | null {
  if (!path) return null;
  const raw = JSON.parse(readFileSync(path, "utf8")) as BleSpec | BleDeviceSpec;
  if ("services" in raw && Array.isArray(raw.services)) return { devices: [raw] };
  return raw as BleSpec;
}

export function installBle(vm: VM, sim: Simulator, specPath?: string) {
  const spec = loadBleSpec(specPath);
  if (spec?.heartBeatIntervals?.length) sim.bleHeartBeatIntervals = [...spec.heartBeatIntervals];

  const B = vm.nativeModule("Toybox.BluetoothLowEnergy");
  const P = "Toybox.BluetoothLowEnergy.";
  const UuidCls = vm.nativeClass(P + "Uuid");
  const IterCls = vm.nativeClass(P + "Iterator");
  const ScanResultCls = vm.nativeClass(P + "ScanResult");
  const DeviceCls = vm.nativeClass(P + "Device");
  const ServiceCls = vm.nativeClass(P + "Service");
  const CharCls = vm.nativeClass(P + "Characteristic");
  const DescCls = vm.nativeClass(P + "Descriptor");
  const DelCls = vm.nativeClass(P + "BleDelegate");

  const app = sim.keep({ delegate: null as MObj | null });
  sim.nativeHolders.push(() => [app.delegate]);
  const paired: MObj[] = sim.keep([]);
  const devicesBySpec = sim.keep(new Map<BleDeviceSpec, MObj>());

  const makeUuid = (s: string): MObj => {
    const o = vm.newObject(UuidCls);
    o.nat = { uuid: normUuid(s) };
    return o;
  };
  const uuidStr = (v: Value): string => (v instanceof MObj && typeof v.nat?.uuid === "string" ? v.nat.uuid : normUuid(vm.str(v)));
  const makeIter = (items: Value[]): MObj => {
    const o = vm.newObject(IterCls);
    o.nat = { items, i: 0 };
    return o;
  };

  const makeDevice = (ds: BleDeviceSpec): MObj => {
    const existing = devicesBySpec.get(ds);
    if (existing) return existing;
    const dev = vm.newObject(DeviceCls);
    const services: MObj[] = [];
    for (const ss of ds.services) {
      const svc = vm.newObject(ServiceCls);
      const chars: MObj[] = [];
      for (const cs of ss.characteristics) {
        const ch = vm.newObject(CharCls);
        const descUuids = cs.descriptors?.length ? cs.descriptors : cs.notifications?.length ? [CCCD_UUID] : [];
        const descs = descUuids.map((du) => {
          const d = vm.newObject(DescCls);
          d.nat = { uuid: normUuid(du), char: ch, value: new Uint8Array(2) };
          return d;
        });
        ch.nat = {
          uuid: normUuid(cs.uuid),
          service: svc,
          device: dev,
          value: parseBytes(cs.value),
          descs,
          notifications: cs.notifications ?? [],
          subscribed: false,
          subscriptions: 0,
        };
        chars.push(ch);
      }
      svc.nat = { uuid: normUuid(ss.uuid), device: dev, chars };
      services.push(svc);
    }
    dev.nat = { spec: ds, name: ds.name, connected: false, unpairings: 0, services };
    devicesBySpec.set(ds, dev);
    return dev;
  };

  const makeScanResult = (ds: BleDeviceSpec): MObj => {
    const sr = vm.newObject(ScanResultCls);
    sr.nat = { spec: ds };
    return sr;
  };

  const scheduleNotifications = (ch: MObj) => {
    const notifs = ch.nat.notifications as BleNotifySpec[];
    const dev = ch.nat.device as MObj;
    const chUuid = ch.nat.uuid as string;
    const subscription = ++ch.nat.subscriptions;
    for (const n of notifs) {
      const data = parseBytes(n.bytes);
      const fire = () => {
        if (!ch.nat.subscribed || subscription !== ch.nat.subscriptions || !dev.nat.connected || sim.exited || sim.crash) return;
        ch.nat.value = data;
        const rr = extractHrRr(chUuid, data);
        if (rr.length) (sim.bleHeartBeatIntervals ??= []).push(...rr);
        if (app.delegate) {
          const copy = new Uint8Array(data);
          sim.callback("onCharacteristicChanged", () => sim.invoke(app.delegate!, "onCharacteristicChanged", [ch, newBytes(copy)]));
        }
        if (n.everyMs && n.everyMs > 0) sim.schedule(sim.now() + n.everyMs * 1000, "ble notify", fire);
      };
      const delayMs = n.atMs ?? n.everyMs ?? 100;
      sim.schedule(sim.now() + delayMs * 1000, "ble notify", fire);
    }
  };

  vm.defFns(UuidCls, {
    toString: (_vm: VM, self: Value) => newStr((self as MObj).nat.uuid.toUpperCase()),
    toByteArray: (_vm, self) => newBytes(Buffer.from((self as MObj).nat.uuid.replace(/-/g, ""), "hex").reverse()),
    equals: (_vm, self, a) => uuidStr(self) === uuidStr(a[0] ?? null),
  });

  vm.defFns(IterCls, {
    next: (_vm, self) => {
      const nat = (self as MObj).nat as { items: Value[]; i: number };
      return nat.i < nat.items.length ? nat.items[nat.i++]! : null;
    },
  });

  vm.defFns(ScanResultCls, {
    getDeviceName: (_vm, self) => newStr(((self as MObj).nat.spec as BleDeviceSpec).name),
    getRssi: (_vm, self) => ((self as MObj).nat.spec as BleDeviceSpec).rssi ?? -55,
    getServiceUuids: (_vm, self) => makeIter(((self as MObj).nat.spec as BleDeviceSpec).services.map((s) => makeUuid(s.uuid))),
    getManufacturerSpecificData: (_vm, self, a) => {
      const id = String(toNum(a[0] ?? 0));
      const m = ((self as MObj).nat.spec as BleDeviceSpec).manufacturerData;
      return m && m[id] !== undefined ? newBytes(parseBytes(m[id])) : null;
    },
    getRawData: () => newBytes(new Uint8Array(0)),
    isSameDevice: (_vm, self, a) => a[0] instanceof MObj && a[0].nat?.spec === (self as MObj).nat.spec,
  });

  vm.defFns(DeviceCls, {
    getName: (_vm, self) => newStr((self as MObj).nat.name),
    isConnected: (_vm, self) => !!(self as MObj).nat.connected,
    getServices: (_vm, self) => makeIter((self as MObj).nat.services),
    getService: (_vm, self, a) => {
      const want = uuidStr(a[0] ?? null);
      return ((self as MObj).nat.services as MObj[]).find((s) => s.nat.uuid === want) ?? null;
    },
  });

  vm.defFns(ServiceCls, {
    getUuid: (_vm, self) => makeUuid((self as MObj).nat.uuid),
    getCharacteristics: (_vm, self) => makeIter((self as MObj).nat.chars),
    getCharacteristic: (_vm, self, a) => {
      const want = uuidStr(a[0] ?? null);
      return ((self as MObj).nat.chars as MObj[]).find((c) => c.nat.uuid === want) ?? null;
    },
  });

  vm.defFns(CharCls, {
    getUuid: (_vm, self) => makeUuid((self as MObj).nat.uuid),
    getService: (_vm, self) => (self as MObj).nat.service,
    getDescriptors: (_vm, self) => makeIter((self as MObj).nat.descs),
    getDescriptor: (_vm, self, a) => {
      const want = uuidStr(a[0] ?? null);
      return ((self as MObj).nat.descs as MObj[]).find((d) => d.nat.uuid === want) ?? null;
    },
    requestRead: (_vm, self) => {
      const ch = self as MObj;
      sim.schedule(sim.now() + 20_000, "ble read", () => {
        if (app.delegate) sim.callback("onCharacteristicRead", () => sim.invoke(app.delegate!, "onCharacteristicRead", [ch, 0, newBytes(new Uint8Array(ch.nat.value))]));
      });
      return null;
    },
    requestWrite: (_vm, self, a) => {
      const ch = self as MObj;
      if (a[0] instanceof Uint8Array) {
        ch.nat.value = new Uint8Array(a[0]);
        sim.onBleWrite?.(ch.nat.uuid, new Uint8Array(a[0]));
      }
      sim.schedule(sim.now() + 20_000, "ble write", () => {
        if (app.delegate) sim.callback("onCharacteristicWrite", () => sim.invoke(app.delegate!, "onCharacteristicWrite", [ch, 0]));
      });
      return null;
    },
  });

  vm.defFns(DescCls, {
    getUuid: (_vm, self) => makeUuid((self as MObj).nat.uuid),
    getCharacteristic: (_vm, self) => (self as MObj).nat.char,
    requestRead: (_vm, self) => {
      const d = self as MObj;
      sim.schedule(sim.now() + 20_000, "ble desc read", () => {
        if (app.delegate) sim.callback("onDescriptorRead", () => sim.invoke(app.delegate!, "onDescriptorRead", [d, 0, newBytes(new Uint8Array(d.nat.value))]));
      });
      return null;
    },
    requestWrite: (_vm, self, a) => {
      const d = self as MObj;
      const bytes = a[0] instanceof Uint8Array ? new Uint8Array(a[0]) : new Uint8Array(0);
      d.nat.value = bytes;
      const ch = d.nat.char as MObj;
      const enable = d.nat.uuid === CCCD_UUID && bytes.length >= 1 && (bytes[0]! & 0x03) !== 0;
      sim.schedule(sim.now() + 20_000, "ble desc write", () => {
        if (app.delegate) sim.callback("onDescriptorWrite", () => sim.invoke(app.delegate!, "onDescriptorWrite", [d, 0]));
        if (d.nat.uuid === CCCD_UUID) {
          const was = !!ch.nat.subscribed;
          ch.nat.subscribed = enable && ch.nat.device.nat.connected;
          if (ch.nat.subscribed && !was) scheduleNotifications(ch);
        }
      });
      return null;
    },
  });

  vm.defFns(DelCls, {
    initialize: () => null,
    onScanResults: () => null,
    onScanStateChange: () => null,
    onConnectedStateChanged: () => null,
    onCharacteristicChanged: () => null,
    onCharacteristicRead: () => null,
    onCharacteristicWrite: () => null,
    onDescriptorRead: () => null,
    onDescriptorWrite: () => null,
    onProfileRegister: () => null,
  });

  const needs = (cls: string) => vm.throwException("Toybox.Lang.UnexpectedTypeException", `UnexpectedTypeException: Expected an object of type Toybox.BluetoothLowEnergy.${cls}`);
  vm.defFns(B, {
    setDelegate: (_vm, _self, a) => {
      app.delegate = a[0] instanceof MObj ? a[0] : null;
      return null;
    },
    registerProfile: (vm, _self, a) => {
      const uuid = a[0] instanceof MDict ? a[0].get(vm.sym(vm.idOf("uuid"))) : null;
      if (!vm.isA(uuid, UuidCls)) needs("Uuid");
      if (app.delegate) {
        sim.schedule(sim.now() + 10_000, "ble profile", () => {
          if (app.delegate) sim.callback("onProfileRegister", () => sim.invoke(app.delegate!, "onProfileRegister", [uuid, 0]));
        });
      }
      return null;
    },
    stringToUuid: (vm, _self, a) => {
      const text = vm.str(a[0] ?? null);
      if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(text)) vm.throwException("Toybox.BluetoothLowEnergy.UuidFormatException", "UuidFormatException: Invalid String format");
      return makeUuid(text);
    },
    longToUuid: (_vm, _self, a) => {
      const hex = (v: Value) => ((v instanceof MLong ? v.v : BigInt(toNum(v))) & 0xffffffffffffffffn).toString(16).padStart(16, "0");
      const h = hex(a[0] ?? 0) + hex(a[1] ?? 0);
      return makeUuid(`${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`);
    },
    cccdUuid: () => makeUuid(CCCD_UUID),
    setScanState: (_vm, _self, a) => {
      const state = toNum(a[0] ?? 0);
      if (state !== 0 && state !== 1) throw new VmError("Invalid Value", `setScanState(${state}): not one of BluetoothLowEnergy.SCAN_STATE_*`);
      sim.schedule(sim.now() + 20_000, "ble scan state", () => {
        if (app.delegate) sim.callback("onScanStateChange", () => sim.invoke(app.delegate!, "onScanStateChange", [state, 0]));
        if (state === 1) {
          if (!spec?.devices?.length) {
            sim.warn("ble", "BluetoothLowEnergy.setScanState(SCAN_STATE_SCANNING) with no --ble <spec.json> peripheral: no devices will be found");
            return;
          }
          const results = spec.devices.map(makeScanResult);
          if (app.delegate) sim.callback("onScanResults", () => sim.invoke(app.delegate!, "onScanResults", [makeIter(results)]));
        }
      });
      return null;
    },
    pairDevice: (_vm, _self, a) => {
      if (!vm.isA(a[0] ?? null, ScanResultCls)) needs("ScanResult");
      const sr = a[0] instanceof MObj ? a[0] : null;
      const ds = sr?.nat?.spec as BleDeviceSpec | undefined;
      if (!ds) return null;
      const dev = makeDevice(ds);
      if (!paired.includes(dev)) paired.push(dev);
      const { unpairings } = dev.nat;
      sim.schedule(sim.now() + 50_000, "ble connect", () => {
        if (unpairings !== dev.nat.unpairings) return;
        dev.nat.connected = true;
        if (app.delegate) sim.callback("onConnectedStateChanged", () => sim.invoke(app.delegate!, "onConnectedStateChanged", [dev, 1]));
      });
      return dev;
    },
    unpairDevice: (_vm, _self, a) => {
      if (!vm.isA(a[0] ?? null, DeviceCls)) needs("Device");
      const dev = a[0] as MObj;
      const idx = paired.indexOf(dev);
      if (idx >= 0) paired.splice(idx, 1);
      dev.nat.connected = false;
      dev.nat.unpairings++;
      for (const service of dev.nat.services as MObj[]) for (const ch of service.nat.chars as MObj[]) {
        ch.nat.subscribed = false;
        for (const d of ch.nat.descs as MObj[]) if (d.nat.uuid === CCCD_UUID) d.nat.value = new Uint8Array(2);
      }
      sim.schedule(sim.now() + 20_000, "ble disconnect", () => {
        if (app.delegate) sim.callback("onConnectedStateChanged", () => sim.invoke(app.delegate!, "onConnectedStateChanged", [dev, 0]));
      });
      return null;
    },
    getPairedDevices: () => makeIter(paired.slice()),
  });
}
