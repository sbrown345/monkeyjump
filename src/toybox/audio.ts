// None of this is measured on the watch yet: docs/scripting.md, "Microphone and
// streamed audio", lists what mj assumes.
import { readFileSync } from "node:fs";
import type { Simulator } from "../sim/sim.ts";
import { decodeWav, oggOpusDurationUs, type Pcm } from "../sim/sound.ts";
import { VmError, type VM } from "../vm/vm.ts";
import { MDict, MObj, newBytes, type Value } from "../vm/values.ts";

const FREQ_HZ = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100] as const;
const CONTAINER = { WAV: 0, OGG: 1 } as const;
const CODEC = { LPCM: 0, OPUS: 1 } as const;
const CHANNEL = { MONO: 0, STEREO: 1 } as const;
const CAPTURE = { UNINITIALIZED: 0, STOPPED: 1, CAPTURING: 2 } as const;
const WINDOW_FILLED = { STOP: 0, CONTINUE: 1 } as const;
const FILTER_NREC = 0;
const PLAYBACK = { STOPPED: 0, PLAYING: 1 } as const;

const DEFAULT_RATE_INDEX = 3;
const DEFAULT_WINDOW_MS = 1000;
const DEFAULT_STREAM_BUFFER = 32 * 1024;
const STREAM_TICK_US = 50_000;

export interface AudioFormat {
  container: number;
  codec: number;
  hz: number;
  channels: 1 | 2;
}

export interface DynamicClip {
  format: AudioFormat | null;
  parts: Uint8Array[];
  streamed?: true;
}

interface Hooks {
  notify(state: number): void;
  startClip(source: MObj): void;
}

const bytesPerSecond = (f: AudioFormat) => f.hz * 2 * f.channels;

function wavHeader(b: Uint8Array): { length: number; format: AudioFormat } | null {
  const ascii = (at: number) => String.fromCharCode(...b.subarray(at, at + 4));
  if (b.length < 12 || ascii(0) !== "RIFF" || ascii(8) !== "WAVE") return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let format: AudioFormat | null = null;
  for (let p = 12; p + 8 <= b.length; ) {
    const id = ascii(p), size = dv.getUint32(p + 4, true);
    if (id === "fmt " && p + 16 <= b.length) format = { container: CONTAINER.WAV, codec: CODEC.LPCM, hz: dv.getUint32(p + 12, true), channels: dv.getUint16(p + 10, true) === 2 ? 2 : 1 };
    if (id === "data") return format ? { length: p + 8, format } : null;
    p += 8 + size + (size & 1);
  }
  return null;
}

function pcm16(src: Pcm, hz: number, channels: 1 | 2, fromSample: number, count: number): Uint8Array {
  const out = newBytes(count * 2 * channels);
  const dv = new DataView(out.buffer, out.byteOffset, out.byteLength);
  const step = src.rate / hz;
  for (let i = 0; i < count; i++) {
    const s = (fromSample + i) * step, k = Math.floor(s);
    const a = src.samples[k] ?? 0, b = src.samples[k + 1] ?? 0;
    const v = Math.round(Math.max(-1, Math.min(1, a + (b - a) * (s - k))) * 32767);
    for (let c = 0; c < channels; c++) dv.setInt16((i * channels + c) * 2, v, true);
  }
  return out;
}

const WAV_HEADER_BYTES = 44;

function wavWindow(pcm: Uint8Array, f: AudioFormat): Uint8Array {
  const out = newBytes(WAV_HEADER_BYTES + pcm.length);
  const dv = new DataView(out.buffer, out.byteOffset, out.byteLength);
  const tag = (at: number, text: string) => [...text].forEach((ch, i) => dv.setUint8(at + i, ch.charCodeAt(0)));
  tag(0, "RIFF");
  dv.setUint32(4, 36 + pcm.length, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, f.channels, true);
  dv.setUint32(24, f.hz, true);
  dv.setUint32(28, bytesPerSecond(f), true);
  dv.setUint16(32, 2 * f.channels, true);
  dv.setUint16(34, 16, true);
  tag(36, "data");
  dv.setUint32(40, pcm.length, true);
  out.set(pcm, WAV_HEADER_BYTES);
  return out;
}

export function dynamicClipFile(clip: DynamicClip): Uint8Array {
  const all = new Uint8Array(clip.parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of clip.parts) { all.set(p, at); at += p.length; }
  return all;
}

export function dynamicClipPcm(clip: DynamicClip): Pcm | null {
  const all = dynamicClipFile(clip);
  const wav = decodeWav(all);
  if (wav) return wav;
  const f = clip.format;
  if (!f || f.codec !== CODEC.LPCM) return null;
  const dv = new DataView(all.buffer);
  const n = Math.floor(all.length / (2 * f.channels));
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let c = 0; c < f.channels; c++) sum += dv.getInt16((i * f.channels + c) * 2, true) / 32768;
    samples[i] = sum / f.channels;
  }
  return { rate: f.hz, samples };
}

export function installAudioIo(vm: VM, sim: Simulator, hooks: Hooks) {
  const sym = (name: string) => vm.sym(vm.idOf(name));
  const get = (d: Value, name: string): Value => (d instanceof MDict && vm.idOf(name) >= 0 ? d.get(sym(name)) : null);
  const put = (d: MDict, name: string, v: Value) => { if (vm.idOf(name) >= 0) d.put(sym(name), v); };
  const once = sim.keep(new Set<string>());
  const warnOnce = (key: string, text: string) => {
    if (once.has(key)) return;
    once.add(key);
    sim.warn("audio", text);
  };

  const parseFormat = (v: Value, what: string): AudioFormat | null => {
    if (v === null) return null;
    if (!(v instanceof MDict)) vm.throwException("Toybox.Lang.InvalidOptionsException", `${what}: the format must be a Dictionary`);
    const num = (name: string, fallback: number) => { const x = get(v, name); return typeof x === "number" ? x : fallback; };
    const hz = FREQ_HZ[num("frequency", DEFAULT_RATE_INDEX)];
    if (hz === undefined) vm.throwException("Toybox.Lang.InvalidOptionsException", `${what}: :frequency must be an Audio.FREQ_* value`);
    return { container: num("containerFormat", CONTAINER.WAV), codec: num("codec", CODEC.LPCM), hz, channels: num("channels", CHANNEL.MONO) === CHANNEL.STEREO ? 2 : 1 };
  };
  const formatDict = (f: AudioFormat) => {
    const d = new MDict();
    put(d, "containerFormat", f.container);
    put(d, "codec", f.codec);
    put(d, "frequency", FREQ_HZ.indexOf(f.hz as (typeof FREQ_HZ)[number]));
    put(d, "channels", f.channels === 2 ? CHANNEL.STEREO : CHANNEL.MONO);
    return d;
  };
  const facts = sim.profile.facts;
  const opusGap = (what: string): never => {
    throw new VmError("Unsupported", `${what}: mj plays Ogg Opus from a resource or a DynamicAudioSource only. Use CODEC_LPCM here in the simulator.`);
  };

  const heard = sim.keep({ mic: undefined as Pcm | null | undefined });
  const micPcm = (): Pcm | null => {
    if (heard.mic !== undefined) return heard.mic;
    if (!sim.micFile) {
      warnOnce("mic-silent", "Audio.Capture records silence: pass --mic voice.wav to give the microphone something to hear");
      return (heard.mic = null);
    }
    heard.mic = decodeWav(new Uint8Array(readFileSync(sim.micFile)));
    if (!heard.mic) throw new VmError("Unsupported", `--mic ${sim.micFile}: not a PCM WAV file mj can read (8 or 16-bit)`);
    return heard.mic;
  };

  const cap = sim.keep({
    state: CAPTURE.UNINITIALIZED as number,
    callbacks: null as Value,
    format: null as AudioFormat | null,
    windowBytes: 0,
    continue: false,
    startedUs: 0,
    sentSamples: 0,
    session: 0,
  });

  sim.nativeHolders.push(() => [cap.callbacks]);

  const deliver = (samples: number, last: boolean) => {
    const f = cap.format!;
    const src = micPcm() ?? { rate: f.hz, samples: new Float32Array(0) };
    const bytes = samples > 0 ? wavWindow(pcm16(src, f.hz, f.channels, cap.sentSamples, samples), f) : newBytes(0);
    cap.sentSamples += samples;
    const cb = cap.callbacks;
    sim.schedule(sim.now(), "audio capture", () => {
      if (bytes.length) sim.callback("onData", () => sim.invoke(cb, "onData", [bytes]));
      if (last) sim.callback("onComplete", () => sim.invoke(cb, "onComplete", []));
    });
  };

  const scheduleWindow = (session: number) => {
    const f = cap.format!;
    const samples = (cap.windowBytes - WAV_HEADER_BYTES) / (2 * f.channels);
    const atUs = cap.startedUs + ((cap.sentSamples + samples) / f.hz) * 1e6;
    sim.schedule(atUs, "audio capture window", () => {
      if (session !== cap.session || cap.state !== CAPTURE.CAPTURING) return;
      if (cap.continue) {
        deliver(samples, false);
        scheduleWindow(session);
      } else {
        cap.state = CAPTURE.STOPPED;
        cap.session++;
        deliver(samples, true);
      }
    });
  };

  const Capture = vm.nativeModule("Toybox.Audio.Capture");
  vm.defFns(Capture, {
    initializeAudioCapture: (_vm, _s, a) => {
      sim.requirePermission("AudioInput", "Audio.Capture.initializeAudioCapture");
      const [callbacks, settings] = [a[0] ?? null, a[1] ?? null];
      if (!(settings instanceof MDict)) vm.throwException("Toybox.Lang.InvalidOptionsException", "initializeAudioCapture: settings must be a Dictionary");
      const fmtV = get(settings, "format");
      const format = parseFormat(fmtV, "initializeAudioCapture") ?? { container: CONTAINER.WAV, codec: CODEC.LPCM, hz: FREQ_HZ[DEFAULT_RATE_INDEX], channels: 1 };
      if (format.codec === CODEC.OPUS) opusGap("Audio.Capture with CODEC_OPUS");
      const win = get(settings, "windowSize");
      if (typeof win !== "number") warnOnce("window-default", `Audio.Capture: no :windowSize, so mj delivers ${DEFAULT_WINDOW_MS} ms windows; the watch's default isn't measured`);
      const windowBytes = typeof win === "number" && win > 0 ? win : WAV_HEADER_BYTES + (bytesPerSecond(format) * DEFAULT_WINDOW_MS) / 1000;
      if (windowBytes <= WAV_HEADER_BYTES || (windowBytes - WAV_HEADER_BYTES) % (2 * format.channels)) vm.throwException("Toybox.Lang.InvalidOptionsException", "initializeAudioCapture: :windowSize must hold a 44-byte WAV header and whole samples");
      warnOnce("capture-model", "Audio.Capture in mj: as on a fenix 9 Pro at 8 kHz mono, each onData is a WAV file of its own (44-byte header, then 16-bit PCM), :windowSize bytes with the header, and the rest comes on stop(). Other formats aren't measured");
      cap.session++;
      Object.assign(cap, { state: CAPTURE.STOPPED, callbacks, format, windowBytes, continue: get(settings, "windowFilledBehavior") === WINDOW_FILLED.CONTINUE });
      const out = new MDict();
      put(out, "format", formatDict(format));
      put(out, "windowSize", windowBytes);
      put(out, "windowFilledBehavior", cap.continue ? WINDOW_FILLED.CONTINUE : WINDOW_FILLED.STOP);
      put(out, "filters", get(settings, "filters") ?? []);
      return out;
    },
    start: () => {
      if (cap.state === CAPTURE.UNINITIALIZED) vm.throwException("Toybox.Lang.InvalidValueException", "Audio.Capture.start: call initializeAudioCapture first");
      if (cap.state === CAPTURE.CAPTURING) return null;
      cap.state = CAPTURE.CAPTURING;
      cap.startedUs = sim.now();
      cap.sentSamples = 0;
      sim.note(`[audio] capture ${cap.format!.hz} Hz${sim.micFile ? ` from ${sim.micFile}` : " (silence)"}`);
      scheduleWindow(cap.session);
      return null;
    },
    stop: () => {
      if (cap.state !== CAPTURE.CAPTURING) return null;
      const f = cap.format!;
      const heard = Math.floor(((sim.now() - cap.startedUs) / 1e6) * f.hz);
      cap.state = CAPTURE.STOPPED;
      cap.session++;
      deliver(Math.max(0, heard - cap.sentSamples), true);
      return null;
    },
    getState: () => cap.state,
    isFormatSupported: (_vm, _s, a) => {
      const f = parseFormat(a[0] ?? null, "isFormatSupported");
      return f !== null && (f.codec === CODEC.LPCM ? f.container === CONTAINER.WAV : f.container === CONTAINER.OGG);
    },
    getSupportedFilters: () => [FILTER_NREC],
  });

  const Out = "Toybox.Audio.Output.";

  const Stream = vm.nativeClass(Out + "StreamingAudioSource");
  vm.defFns(Stream, {
    initialize: (_vm, self, a) => {
      const o = a[0] ?? null;
      const format = parseFormat(get(o, "format"), "StreamingAudioSource");
      if (format?.codec === CODEC.OPUS) opusGap("StreamingAudioSource with CODEC_OPUS");
      const size = get(o, "bufferSize");
      if (typeof size !== "number") warnOnce("stream-buffer", `StreamingAudioSource: no :bufferSize, so mj uses ${DEFAULT_STREAM_BUFFER} bytes; the watch's default isn't measured`);
      (self as MObj).nat = { stream: { format, size: typeof size === "number" && size > 0 ? size : DEFAULT_STREAM_BUFFER, buffered: 0, ended: false, asked: false, head: 0, headPlayed: 0, drainedUs: 0, dry: false, clip: { format, parts: [], streamed: true } as DynamicClip } };
      return null;
    },
    getBufferSize: (_vm, self) => streamOf(self).size,
    append: (_vm, self, a) => {
      const st = streamOf(self);
      const b = a[0];
      if (!(b instanceof Uint8Array)) vm.throwException("Toybox.Lang.UnexpectedTypeException", "StreamingAudioSource.append takes a ByteArray");
      if (st.ended) return 0;
      const take = Math.min(b.length, st.size - st.buffered);
      if (take <= 0) return 0;
      const part = b.slice(0, take);
      st.clip.parts.push(part);
      if (st.format === null && st.head === 0) {
        const h = wavHeader(st.clip.parts[0]!);
        if (h) { st.format = h.format; st.head = h.length; }
      }
      st.buffered += take;
      st.asked = false;
      return take;
    },
    end: (_vm, self) => {
      streamOf(self).ended = true;
      return null;
    },
    onReadyForData: () => null,
    onError: () => null,
  });
  type StreamState = { format: AudioFormat | null; size: number; buffered: number; ended: boolean; asked: boolean; head: number; headPlayed: number; drainedUs: number; dry: boolean; clip: DynamicClip };
  const streamOf = (self: Value): StreamState => {
    const st = (self as MObj).nat?.stream as StreamState | undefined;
    if (!st) throw new VmError("Unexpected Type Error", "StreamingAudioSource: initialize wasn't called (call StreamingAudioSource.initialize from your initialize)");
    return st;
  };

  const Builder = vm.nativeClass(Out + "DynamicAudioSourceBuilder");
  const Dynamic = vm.nativeClass(Out + "DynamicAudioSource");
  vm.defFns(Builder, {
    initialize: (_vm, self, a) => {
      const format = parseFormat(get(a[0] ?? null, "format"), "DynamicAudioSourceBuilder");
      (self as MObj).nat = { builder: { format, parts: [] } as DynamicClip };
      return null;
    },
    append: (_vm, self, a) => {
      const b = a[0];
      if (!(b instanceof Uint8Array)) vm.throwException("Toybox.Lang.UnexpectedTypeException", "DynamicAudioSourceBuilder.append takes a ByteArray");
      ((self as MObj).nat!.builder as DynamicClip).parts.push(b.slice());
      return null;
    },
    complete: (_vm, self) => {
      const clip = (self as MObj).nat!.builder as DynamicClip;
      const o = vm.newObject(Dynamic);
      if (clip.format?.codec === CODEC.OPUS) {
        const file = dynamicClipFile(clip), durUs = oggOpusDurationUs(file);
        if (durUs === undefined) throw new VmError("Unsupported", "DynamicAudioSourceBuilder.complete: CODEC_OPUS, and the bytes aren't an Ogg Opus file mj can read");
        o.nat = { audio: sim.addDynamicClip(clip), bytes: file.length, durUs, opus: true };
        return o;
      }
      const first = clip.parts[0];
      const h = first ? wavHeader(first) : null;
      if (!h && facts?.bareSoundRefused === true) {
        sim.warn("audio", `DynamicAudioSourceBuilder.complete() gives no source for sound without a WAV header on the ${sim.profile.name} (${String(facts.bareSoundRefusedFrom ?? "")})`);
        return null;
      }
      const format = clip.format ?? h?.format ?? null;
      if (!format) throw new VmError("Unsupported", "DynamicAudioSourceBuilder.complete: no :format and the first buffer isn't a WAV header mj can read");
      const bytes = clip.parts.reduce((n, p) => n + p.length, 0) - (h?.length ?? 0);
      const id = sim.addDynamicClip({ format, parts: clip.parts });
      o.nat = { audio: id, bytes, durUs: (bytes / bytesPerSecond(format)) * 1e6 };
      return o;
    },
  });

  const drain = (st: StreamState, us: number) => {
    st.drainedUs = sim.now();
    if (st.headPlayed < st.head) {
      const h = Math.min(st.head - st.headPlayed, st.buffered);
      st.headPlayed += h;
      st.buffered -= h;
    }
    if (st.format) st.buffered = Math.max(0, st.buffered - Math.round((bytesPerSecond(st.format) * us) / 1e6));
  };
  const heardMs = (st: StreamState) => {
    const appended = st.clip.parts.reduce((n, p) => n + p.length, 0);
    return st.format ? Math.max(0, ((appended - st.head - st.buffered) / bytesPerSecond(st.format)) * 1000) : 0;
  };

  // Plays at the format's byte rate from what the app has appended, asking
  // for more each time the buffer falls under half.
  const playStream = (src: MObj, paused?: { id: number; atMs: number }) => {
    sim.requirePermission("AudioOutput", "Audio.Output.play");
    const st = streamOf(src);
    const id = paused?.id ?? sim.addDynamicClip(st.clip), fromMs = Math.round(paused?.atMs ?? 0);
    const rec = { id, startedAt: sim.now(), lenUs: Number.POSITIVE_INFINITY, fromMs, clip: src };
    sim.audio.paused = null;
    sim.setPlaying(rec);
    if (facts?.streamsSilent === true) warnOnce("stream-silent", `a StreamingAudioSource makes no sound on the ${sim.profile.name}, with no error: build the whole sound with a DynamicAudioSourceBuilder (${String(facts.streamsSilentFrom ?? "")})`);
    else sim.sounds.push({ atUs: sim.now(), kind: "clip", sym: id, fromMs });
    sim.charge("Audio.play", sim.cost("Audio.play"), true);
    sim.schedule(sim.now(), "audio playing", () => hooks.notify(PLAYBACK.PLAYING));
    st.drainedUs = sim.now();
    if (!paused) Object.assign(st, { headPlayed: 0, dry: false });
    const ask = () => {
      st.asked = true;
      sim.callback("onReadyForData", () => sim.invoke(src, "onReadyForData", [st.size - st.buffered]));
    };
    if (!paused) sim.schedule(sim.now(), "audio stream", ask, src);
    const tick = () => {
      if (sim.audio.playing !== rec) return;
      if (st.format === null && st.buffered > 0 && st.head === 0) throw new VmError("Unsupported", "StreamingAudioSource: no :format and the stream doesn't start with a WAV header mj can read");
      drain(st, STREAM_TICK_US);
      if (st.buffered === 0 && st.ended) {
        sim.audio.playing = null;
        sim.audio.quietSinceUs = sim.now();
        rec.lenUs = sim.now() - rec.startedAt + fromMs * 1000;
        hooks.notify(PLAYBACK.STOPPED);
        return;
      }
      if (st.buffered === 0 && !st.dry) {
        st.dry = true;
        sim.note("[audio] stream ran dry: playback waits for append");
      } else if (st.buffered > 0) st.dry = false;
      if (!st.ended && !st.asked && st.buffered <= st.size / 2) ask();
      sim.schedule(sim.now() + STREAM_TICK_US, "audio stream", tick, src);
    };
    sim.schedule(sim.now() + STREAM_TICK_US, "audio stream", tick, src);
    sim.note(`[audio] play stream (${st.size} B buffer)${fromMs ? ` from ${fromMs} ms` : ""}`);
  };

  return {
    play(src: Value): boolean {
      if (!(src instanceof MObj)) return false;
      if (src.nat?.stream) { playStream(src); return true; }
      if (src.cls === Dynamic) { hooks.startClip(src); return true; }
      return false;
    },
    pausedAtMs(src: object | undefined): number | null {
      if (!(src instanceof MObj && src.nat?.stream)) return null;
      const st = streamOf(src);
      drain(st, Math.min(STREAM_TICK_US, sim.now() - st.drainedUs));
      return heardMs(st);
    },
    resume(paused: { id: number; atMs: number; clip?: object }): boolean {
      if (!(paused.clip instanceof MObj && paused.clip.nat?.stream)) return false;
      playStream(paused.clip, paused);
      return true;
    },
  };
}
