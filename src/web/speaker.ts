import type { Simulator } from "../sim/sim.ts";
import { decodeWav, mixSoundtrack, type Pcm, type SoundEvent } from "../sim/sound.ts";
import { type DynamicClip, dynamicClipFile, dynamicClipPcm } from "../toybox/audio.ts";

const TONE_RATE = 22050;
const FADE_S = 0.015;

// Plays what the app sends to Audio.Output and Attention. Browsers keep it silent until the first touch or key.
export class Speaker {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private sources: AudioBufferSourceNode[] = [];
  private streamed: { clip: DynamicClip; parts: number; samples: number; untilS: number } | null = null;
  private files = new Map<number, Promise<AudioBuffer | null>>();
  private generated = new WeakMap<DynamicClip, Promise<AudioBuffer | null>>();
  private latest = 0;
  private level = 1;

  wake() {
    this.ctx ??= new AudioContext();
    if (this.ctx.state !== "running") void this.ctx.resume();
  }

  // Loudness is heard roughly as the square root of the gain, so squaring makes the slider's middle sound like half.
  setVolume(volume: number) {
    this.level = volume ** 2;
    if (this.ctx && this.gain) this.gain.gain.setTargetAtTime(this.level, this.ctx.currentTime, FADE_S);
  }

  stream(): MediaStream {
    this.wake();
    const tap = this.ctx!.createMediaStreamDestination();
    this.output(this.ctx!).connect(tap);
    return tap.stream;
  }

  play(sim: Simulator) {
    for (const event of sim.sounds.splice(0)) {
      if (event.kind === "tone") this.tone(event);
      else {
        this.halt();
        if (event.kind === "clip") void this.clip(sim, event.sym, event.fromMs / 1000);
      }
    }
    this.continueStream();
  }

  pause(on: boolean) { void (on ? this.ctx?.suspend() : this.ctx?.resume()); }

  halt() {
    this.latest++;
    for (const source of this.sources.splice(0)) source.stop();
    this.streamed = null;
  }

  // A stream's clip grows as the app appends to it, so each new piece starts where the last one ends.
  private continueStream() {
    const s = this.streamed, ctx = this.ctx;
    if (!s || !ctx || s.clip.parts.length === s.parts) return;
    s.parts = s.clip.parts.length;
    const pcm = dynamicClipPcm(s.clip);
    if (!pcm || pcm.samples.length === s.samples) return;
    const buffer = this.buffer(ctx, { ...pcm, samples: pcm.samples.slice(s.samples) }), atS = Math.max(ctx.currentTime, s.untilS);
    s.samples = pcm.samples.length;
    s.untilS = atS + buffer.duration;
    this.sources.push(this.start(ctx, buffer, 0, atS));
  }

  forgetFiles() { this.files.clear(); }

  private output(ctx: AudioContext): GainNode {
    if (!this.gain) {
      this.gain = new GainNode(ctx, { gain: this.level });
      this.gain.connect(ctx.destination);
    }
    return this.gain;
  }

  private start(ctx: AudioContext, buffer: AudioBuffer, fromS = 0, atS = 0): AudioBufferSourceNode {
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(this.output(ctx));
    node.start(atS, fromS);
    return node;
  }

  private buffer(ctx: AudioContext, { rate, samples }: Pcm): AudioBuffer {
    const buffer = ctx.createBuffer(1, Math.max(1, samples.length), rate);
    buffer.copyToChannel(Float32Array.from(samples), 0);
    return buffer;
  }

  private tone(event: Extract<SoundEvent, { kind: "tone" }>) {
    const ctx = this.ctx;
    if (!ctx || event.muted) return;
    const ms = event.notes.reduce((sum, n) => sum + n.ms, 0);
    this.start(ctx, this.buffer(ctx, { rate: TONE_RATE, samples: mixSoundtrack([{ ...event, atUs: 0 }], 0, ms * 1000, () => null, TONE_RATE) }));
  }

  private async clip(sim: Simulator, sym: number, fromS: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const dynamic = sim.dynamicClips.get(sym);
    if (dynamic?.streamed) {
      const pcm = fromS > 0 ? dynamicClipPcm(dynamic) : null;
      this.streamed = { clip: dynamic, parts: 0, samples: pcm ? Math.min(pcm.samples.length, Math.round(fromS * pcm.rate)) : 0, untilS: 0 };
      return;
    }
    const turn = this.latest;
    let decoded = dynamic ? this.generated.get(dynamic) : this.files.get(sym);
    if (!decoded) {
      decoded = this.decode(ctx, sim, sym);
      if (dynamic) this.generated.set(dynamic, decoded);
      else this.files.set(sym, decoded);
    }
    const buffer = await decoded;
    if (buffer && turn === this.latest) this.sources = [this.start(ctx, buffer, fromS)];
  }

  private async decode(ctx: AudioContext, sim: Simulator, sym: number): Promise<AudioBuffer | null> {
    const dynamic = sim.dynamicClips.get(sym);
    const file = dynamic ? dynamicClipFile(dynamic) : sim.res.audioFile(sym);
    const pcm = dynamic ? dynamicClipPcm(dynamic) : file && decodeWav(file);
    if (pcm) return this.buffer(ctx, pcm);
    return file ? ctx.decodeAudioData(Uint8Array.from(file).buffer).catch(() => null) : null;
  }
}
