import { stubWarning } from "../api/stubs.ts";
import type { Simulator } from "../sim/sim.ts";
import { toNum, VmError, type VM } from "../vm/vm.ts";
import { MDict, MObj, type Value } from "../vm/values.ts";

const MSG_ID_RF_EVENT = 1;
const MSG_ID_CHANNEL_RESPONSE_EVENT = 64;
const MSG_ID_BROADCAST_DATA = 78;
const MSG_ID_ACKNOWLEDGED_DATA = 79;
const EVENT_RX_SEARCH_TIMEOUT = 1;
const EVENT_RX_FAIL = 2;
const EVENT_TX = 3;
const EVENT_TRANSFER_TX_COMPLETED = 5;
const EVENT_TRANSFER_TX_FAILED = 6;
const EVENT_CHANNEL_CLOSED = 7;
const EVENT_RX_FAIL_GO_TO_SEARCH = 8;
const CHANNEL_TYPE_RX_NOT_TX = 0;
const CHANNEL_TYPE_TX_NOT_RX = 16;
const CHANNEL_TYPE_RX_ONLY = 64;
const BURST_ERROR_RF_FAIL = 2;

// ANT's own defaults (the ANT message protocol), not measured on a watch.
const DEFAULT_PERIOD = 8192;
const DEFAULT_FREQUENCY = 10;
const SEARCH_TIMEOUT_UNIT_US = 2_500_000;
const DEFAULT_SEARCH_LOW = 6;
const DEFAULT_SEARCH_HIGH = 0;
const DEFAULT_DEVICE_NUMBER = 123;
const DEFAULT_DEVICE_TYPE = 1;
const MISSES_BEFORE_SEARCH = 8;
const PAYLOAD_BYTES = 8;

interface ChannelId {
  deviceNumber: number;
  deviceType: number;
  transmissionType: number;
}

interface Config extends ChannelId {
  messagePeriod: number;
  radioFrequency: number;
  searchLow: number;
  searchHigh: number;
}

type Packet = { bytes: number[]; ack: boolean; sentUs: number };

export interface AntChannel {
  sim: Simulator;
  obj: MObj;
  listener: Value;
  burstListener: MObj | null;
  type: number;
  network: number;
  cfg: Config;
  open: boolean;
  generation: number;
  master: AntChannel | null;
  heard: boolean;
  misses: number;
  broadcast: number[];
  outbox: Packet[];
  burstOut: number[][] | null;
  message: (messageId: number, from: ChannelId, bytes: number[]) => MObj;
  burst: (packets: number[][]) => MObj;
}

// The radio between the watches of one run: every mj sim in a --peer group
// shares one, and a run without peers has one to itself.
export class AntAir {
  channels: AntChannel[] = [];

  leave(sim: Simulator) {
    for (const c of this.channels) {
      if (c.sim !== sim) continue;
      c.open = false;
      c.generation++;
    }
    this.channels = this.channels.filter((c) => c.sim !== sim);
  }
}

const periodUs = (c: Config) => Math.round((c.messagePeriod / 32768) * 1e6);
const matches = (want: ChannelId, have: ChannelId) =>
  (!want.deviceNumber || want.deviceNumber === have.deviceNumber) && (!want.deviceType || want.deviceType === have.deviceType) && (!want.transmissionType || want.transmissionType === have.transmissionType);
const isMaster = (c: AntChannel) => c.type === CHANNEL_TYPE_TX_NOT_RX;
const bytesOf = (v: Value): number[] => {
  const src = v instanceof Uint8Array ? [...v] : Array.isArray(v) ? v.map((x) => toNum(x)) : [];
  return Array.from({ length: PAYLOAD_BYTES }, (_, i) => (src[i] ?? 0) & 0xff);
};

const isWholePayload = (v: Value): boolean => (Array.isArray(v) || v instanceof Uint8Array) && v.length === PAYLOAD_BYTES;

export function installAnt(vm: VM, sim: Simulator) {
  const A = "Toybox.Ant.";
  vm.nativeModule("Toybox.Ant");
  const Message = vm.nativeClass(A + "Message");
  const Assignment = vm.nativeClass(A + "ChannelAssignment");
  const DeviceConfig = vm.nativeClass(A + "DeviceConfig");
  const Generic = vm.nativeClass(A + "GenericChannel");
  const BurstPayload = vm.nativeClass(A + "BurstPayload");
  const BurstIterator = vm.nativeClass(A + "BurstPayloadIterator");
  vm.defFns(vm.nativeClass(A + "BurstListener"), { initialize: () => null, onTransmitComplete: () => null, onTransmitFail: () => null, onReceiveComplete: () => null, onReceiveFail: () => null });
  const told = sim.keep({ warned: false });

  const id = (k: string) => vm.idOf(k);
  const set = (o: MObj, k: string, v: Value) => {
    if (id(k) >= 0) o.f.set(id(k), v);
  };
  const get = (o: Value, k: string): Value => (o instanceof MObj && id(k) >= 0 ? (o.f.get(id(k)) ?? null) : null);
  const opt = <D extends number | null>(o: MDict, k: string, dflt: D): number | D => {
    const v = id(k) >= 0 ? o.get(vm.sym(id(k))) : null;
    return v === null || v === undefined ? dflt : toNum(v);
  };
  const chan = (self: Value) => (self as MObj).nat?.ant as AntChannel | undefined;

  const newMessage = (messageId: number, from: ChannelId, bytes: number[]) => {
    const m = vm.newObject(Message);
    m.nat = { payload: [...bytes] };
    set(m, "messageId", messageId);
    set(m, "deviceNumber", from.deviceNumber);
    set(m, "deviceType", from.deviceType);
    set(m, "transmissionType", from.transmissionType);
    set(m, "length", PAYLOAD_BYTES);
    return m;
  };

  // Every delivery runs on the receiving channel's own sim, at the radio slot
  // or, when that sim already ran past it in the lockstep slice, at once.
  const deliver = (c: AntChannel, atUs: number, run: () => void) => {
    const gen = c.generation;
    c.sim.schedule(Math.max(atUs, c.sim.clock), "ant", () => {
      if (c.generation !== gen || c.sim.crash || c.sim.exited) return;
      run();
    });
  };
  const event = (c: AntChannel, atUs: number, code: number) =>
    deliver(c, atUs, () => {
      const m = c.message(MSG_ID_CHANNEL_RESPONSE_EVENT, c.cfg, [MSG_ID_RF_EVENT, code, 0, 0, 0, 0, 0, 0]);
      c.sim.callback("ant", () => c.sim.vm.callValue(c.listener, [m]));
    });
  const data = (c: AntChannel, atUs: number, from: ChannelId, p: Packet) =>
    deliver(c, atUs, () => {
      const m = c.message(p.ack ? MSG_ID_ACKNOWLEDGED_DATA : MSG_ID_BROADCAST_DATA, from, p.bytes);
      c.heard = true;
      c.sim.callback("ant", () => c.sim.vm.callValue(c.listener, [m]));
    });
  const burstDone = (c: AntChannel, atUs: number, ok: boolean) =>
    deliver(c, atUs, () => {
      if (c.burstListener) c.sim.callback("ant", () => c.sim.invoke(c.burstListener!, ok ? "onTransmitComplete" : "onTransmitFail", ok ? [] : [BURST_ERROR_RF_FAIL]));
    });
  const burstIn = (c: AntChannel, atUs: number, packets: number[][]) =>
    deliver(c, atUs, () => {
      if (!c.burstListener) return;
      const p = c.burst(packets);
      c.sim.callback("ant", () => c.sim.invoke(c.burstListener!, "onReceiveComplete", [p]));
    });

  const air = () => sim.air;
  const slavesOf = (m: AntChannel) =>
    air().channels.filter((s) => s !== m && s.open && !isMaster(s) && s.network === m.network && s.cfg.radioFrequency === m.cfg.radioFrequency && (s.master === m || (s.master === null && matches(s.cfg, m.cfg))));

  const masterSlot = (m: AntChannel, gen: number) => {
    if (m.generation !== gen || !m.open || m.sim.crash || m.sim.exited) return;
    const t = m.sim.clock;
    const slaves = slavesOf(m);
    for (const s of slaves) {
      if (s.master === null) {
        s.master = m;
        s.cfg = { ...s.cfg, deviceNumber: m.cfg.deviceNumber, deviceType: m.cfg.deviceType, transmissionType: m.cfg.transmissionType };
        s.misses = 0;
        startSlaveTicks(s);
      }
    }
    if (m.burstOut) {
      const packets = m.burstOut;
      m.burstOut = null;
      for (const s of slaves) burstIn(s, t, packets);
      burstDone(m, t, slaves.length > 0);
    }
    const out = m.outbox.shift() ?? { bytes: m.broadcast, ack: false, sentUs: t };
    for (const s of slaves) data(s, t, m.cfg, out);
    if (out.ack) event(m, t, slaves.length ? EVENT_TRANSFER_TX_COMPLETED : EVENT_TRANSFER_TX_FAILED);
    else event(m, t, EVENT_TX);
    for (const s of slaves) {
      if (s.type === CHANNEL_TYPE_RX_ONLY) continue;
      if (s.burstOut) {
        burstIn(m, t, s.burstOut);
        burstDone(s, t, true);
        s.burstOut = null;
      }
      if (!s.outbox.length || s.outbox[0]!.sentUs > t) continue;
      const reply = s.outbox.shift()!;
      data(m, t, m.cfg, reply);
      if (reply.ack) event(s, t, EVENT_TRANSFER_TX_COMPLETED);
    }
    m.sim.schedule(t + periodUs(m.cfg), "ant", () => masterSlot(m, gen));
  };

  const startSearch = (s: AntChannel) => {
    const gen = s.generation;
    const until = s.sim.clock + (s.cfg.searchLow + s.cfg.searchHigh) * SEARCH_TIMEOUT_UNIT_US;
    s.sim.schedule(until, "ant", () => {
      if (s.generation !== gen || !s.open || s.master) return;
      s.open = false;
      s.generation++;
      event(s, s.sim.clock, EVENT_RX_SEARCH_TIMEOUT);
      event(s, s.sim.clock, EVENT_CHANNEL_CLOSED);
    });
  };

  // A tracking slave expects its master each period; a run of misses sends it
  // back to search, as ANT does when the master goes away.
  const startSlaveTicks = (s: AntChannel) => {
    const gen = s.generation;
    const period = periodUs(s.master!.cfg);
    s.heard = true;
    const tick = () => {
      if (s.generation !== gen || !s.open || !s.master) return;
      if (s.heard) s.misses = 0;
      else if (++s.misses >= MISSES_BEFORE_SEARCH) {
        s.master = null;
        s.misses = 0;
        s.generation++;
        event(s, s.sim.clock, EVENT_RX_FAIL_GO_TO_SEARCH);
        startSearch(s);
        return;
      } else event(s, s.sim.clock, EVENT_RX_FAIL);
      s.heard = false;
      s.sim.schedule(s.sim.clock + period, "ant", tick);
    };
    s.sim.schedule(s.sim.clock + period + period / 2, "ant", tick);
  };

  const stop = (c: AntChannel) => {
    c.open = false;
    c.generation++;
    c.master = null;
    c.outbox = [];
    c.burstOut = null;
  };

  vm.defFns(Message, {
    initialize: (_vm, self) => {
      (self as MObj).nat = { payload: new Array(PAYLOAD_BYTES).fill(0) };
      set(self as MObj, "length", PAYLOAD_BYTES);
      return null;
    },
    getPayload: (_vm, self) => [...(((self as MObj).nat?.payload as number[]) ?? new Array(PAYLOAD_BYTES).fill(0))],
    setPayload: (_vm, self, a) => {
      if (isWholePayload(a[0] ?? null)) (self as MObj).nat = { payload: bytesOf(a[0]!) };
      return null;
    },
  });
  vm.defFns(Assignment, {
    initialize: (_vm, self, a) => {
      set(self as MObj, "channelType", a[0] ?? CHANNEL_TYPE_RX_NOT_TX);
      set(self as MObj, "network", a[1] ?? 0);
      set(self as MObj, "backgroundScanEnabled", false);
      return null;
    },
    setBackgroundScan: (_vm, self, a) => (set(self as MObj, "backgroundScanEnabled", a[0] === true), true),
    isBackgroundScanEnabled: (_vm, self) => get(self, "backgroundScanEnabled") === true,
  });
  vm.defFns(DeviceConfig, {
    initialize: (_vm, self, a) => {
      const o = a[0] instanceof MDict ? a[0] : new MDict();
      const d = self as MObj;
      set(d, "deviceNumber", opt(o, "deviceNumber", DEFAULT_DEVICE_NUMBER));
      set(d, "deviceType", opt(o, "deviceType", DEFAULT_DEVICE_TYPE));
      set(d, "transmissionType", opt(o, "transmissionType", 0));
      set(d, "messagePeriod", opt(o, "messagePeriod", DEFAULT_PERIOD));
      set(d, "radioFrequency", opt(o, "radioFrequency", DEFAULT_FREQUENCY));
      set(d, "searchTimeoutLowPriority", opt(o, "searchTimeoutLowPriority", DEFAULT_SEARCH_LOW));
      set(d, "searchTimeoutHighPriority", opt(o, "searchTimeoutHighPriority", DEFAULT_SEARCH_HIGH));
      set(d, "searchThreshold", opt(o, "searchThreshold", 0));
      set(d, "networkKey64Bit", opt(o, "networkKey64Bit", null));
      return null;
    },
  });
  const configOf = (d: Value): Config => {
    const n = (k: string, dflt: number) => {
      const v = get(d, k);
      return v === null ? dflt : toNum(v);
    };
    return {
      deviceNumber: n("deviceNumber", 0),
      deviceType: n("deviceType", 0),
      transmissionType: n("transmissionType", 0),
      messagePeriod: Math.max(1, n("messagePeriod", DEFAULT_PERIOD)),
      radioFrequency: n("radioFrequency", DEFAULT_FREQUENCY),
      searchLow: n("searchTimeoutLowPriority", DEFAULT_SEARCH_LOW),
      searchHigh: n("searchTimeoutHighPriority", DEFAULT_SEARCH_HIGH),
    };
  };

  sim.nativeHolders.push(() => air().channels.filter((c) => c.sim === sim).flatMap((c) => [c.obj, c.listener, c.burstListener]));
  vm.defFns(Generic, {
    initialize: (_vm, self, a) => {
      sim.requirePermission("Ant", "Ant.GenericChannel");
      if (!told.warned) {
        told.warned = true;
        sim.warn("ant", "ANT is simulated: a channel reaches only the other watches of this run (--peer), not real sensors");
      }
      const assign = a[1] ?? null;
      const c: AntChannel = {
        sim,
        obj: self as MObj,
        listener: a[0] ?? null,
        burstListener: null,
        type: toNum(get(assign, "channelType") ?? CHANNEL_TYPE_RX_NOT_TX),
        network: toNum(get(assign, "network") ?? 0),
        cfg: configOf(null),
        open: false,
        generation: 0,
        master: null,
        heard: false,
        misses: 0,
        broadcast: new Array(PAYLOAD_BYTES).fill(0),
        outbox: [],
        burstOut: null,
        message: newMessage,
        burst: (packets) => {
          const p = vm.newObject(BurstPayload);
          p.nat = { packets: packets.map((x) => [...x]) };
          return p;
        },
      };
      (self as MObj).nat = { ant: c };
      sim.keep(c);
      air().channels.push(c);
      return null;
    },
    setDeviceConfig: (_vm, self, a) => {
      const c = chan(self);
      if (!c) return false;
      c.cfg = configOf(a[0] ?? null);
      return true;
    },
    getDeviceConfig: (_vm, self) => {
      const c = chan(self);
      const d = vm.newObject(DeviceConfig);
      if (!c) return d;
      set(d, "deviceNumber", c.cfg.deviceNumber);
      set(d, "deviceType", c.cfg.deviceType);
      set(d, "transmissionType", c.cfg.transmissionType);
      set(d, "messagePeriod", c.cfg.messagePeriod);
      set(d, "radioFrequency", c.cfg.radioFrequency);
      set(d, "searchTimeoutLowPriority", c.cfg.searchLow);
      set(d, "searchTimeoutHighPriority", c.cfg.searchHigh);
      return d;
    },
    setBurstListener: (_vm, self, a) => {
      const c = chan(self);
      if (c) c.burstListener = a[0] instanceof MObj ? a[0] : null;
      return null;
    },
    open: (_vm, self) => {
      const c = chan(self);
      if (!c) return false;
      if (c.open) return true;
      c.open = true;
      c.generation++;
      if (isMaster(c)) {
        const gen = c.generation;
        c.sim.schedule(c.sim.clock + periodUs(c.cfg), "ant", () => masterSlot(c, gen));
      } else startSearch(c);
      return true;
    },
    close: (_vm, self) => {
      const c = chan(self);
      if (!c || !c.open) return false;
      stop(c);
      event(c, c.sim.clock, EVENT_CHANNEL_CLOSED);
      return true;
    },
    release: (_vm, self) => {
      const c = chan(self);
      if (!c) return false;
      stop(c);
      air().channels = air().channels.filter((other) => other !== c);
      return true;
    },
    sendBroadcast: (_vm, self, a) => {
      const c = chan(self);
      if (!c) return false;
      const bytes = bytesOf(a[0] instanceof MObj ? ((a[0].nat?.payload as Value[]) ?? null) : null);
      if (isMaster(c)) c.broadcast = bytes;
      else c.outbox.push({ bytes, ack: false, sentUs: c.sim.now() });
      return true;
    },
    sendAcknowledge: (_vm, self, a) => {
      const c = chan(self);
      if (!c) return false;
      c.outbox.push({ bytes: bytesOf(a[0] instanceof MObj ? ((a[0].nat?.payload as Value[]) ?? null) : null), ack: true, sentUs: c.sim.now() });
      return true;
    },
    sendBurst: (_vm, self, a) => {
      const c = chan(self);
      if (!c) return null;
      c.burstOut = a[0] instanceof MObj ? ((a[0].nat?.packets as number[][]) ?? []).map((p) => [...p]) : [];
      return null;
    },
    enableEncryption: () => {
      stubWarning(sim, "Toybox.Ant.GenericChannel.enableEncryption");
      return false;
    },
    disableEncryption: () => true,
  });

  vm.defFns(BurstPayload, {
    initialize: (_vm, self) => (((self as MObj).nat = { packets: [] }), null),
    add: (_vm, self, a) => {
      if (!isWholePayload(a[0] ?? null)) throw new VmError("System Error", `BurstPayload.add takes ${PAYLOAD_BYTES} bytes`);
      ((self as MObj).nat!.packets as number[][]).push(bytesOf(a[0]!));
      return null;
    },
    getSize: (_vm, self) => ((self as MObj).nat?.packets as number[][] | undefined)?.length ?? 0,
  });
  vm.defFns(BurstIterator, {
    initialize: (_vm, self, a) => (((self as MObj).nat = { packets: (a[0] instanceof MObj ? (a[0].nat?.packets as number[][]) : null) ?? [], at: 0 }), null),
    next: (_vm, self) => {
      const st = (self as MObj).nat as { packets: number[][]; at: number };
      const p = st.packets[st.at++];
      return p ? [...p] : null;
    },
  });
}
