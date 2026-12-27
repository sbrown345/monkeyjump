import { zipSync } from "fflate";
import { download, fileName } from "./capture.ts";
import { type ClockPoint, clockTime, type Launch, RECORDING_FILE, type Recording, recordingText, VOICE_FILE } from "./recording.ts";

const VOICE_HZ = 16_000;
const WAV_HEADER_BYTES = 44;
const POINT_EVERY_MS = 1000;
const FRAMES_STOPPED_MS = 200;
const LONGEST_MS = 30 * 60_000;

declare global {
  interface Window { mjRecording?: "on" | "saved" }
}

export interface VoiceHooks {
  app: string;
  device: string;
  watchMs(): number;
  inputs(file: string): { name: string; bytes: Uint8Array };
  talkedOver?: true;
  ended(): void;
}

async function toWav(sound: Blob): Promise<Uint8Array> {
  const samples = (await new OfflineAudioContext(1, 1, VOICE_HZ).decodeAudioData(await sound.arrayBuffer())).getChannelData(0);
  const bytes = new Uint8Array(WAV_HEADER_BYTES + samples.length * 2), view = new DataView(bytes.buffer);
  const word = (at: number, text: string) => bytes.set(new TextEncoder().encode(text), at);
  word(0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, VOICE_HZ, true);
  view.setUint32(28, VOICE_HZ * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (const [i, sample] of samples.entries()) view.setInt16(WAV_HEADER_BYTES + i * 2, Math.max(-1, Math.min(1, sample)) * 0x7fff, true);
  return bytes;
}

const turnOff = (microphone: MediaStream) => { for (const track of microphone.getTracks()) track.stop(); };
const beforeLeaving = (e: BeforeUnloadEvent) => e.preventDefault();

export class VoiceRecording {
  private parts: Blob[] = [];
  private startedAt = 0;
  private stoppedAt: number | null = null;
  private notPacked = "";
  private lostFromMs: number | null = null;
  private deadline?: ReturnType<typeof setTimeout>;
  private clock: ClockPoint[] = [];
  private latest: ClockPoint | null = null;
  private launches: Launch[] = [];
  private files: Record<string, Uint8Array> = {};
  private stopped: Promise<unknown>;

  static async start(hooks: VoiceHooks): Promise<VoiceRecording> {
    if (!navigator.mediaDevices) throw new Error("This browser gives the page no microphone. Open the address in Chrome, Edge, Firefox or Safari.");
    const microphone = await navigator.mediaDevices.getUserMedia({ audio: true });
    let recording: VoiceRecording;
    try {
      recording = new VoiceRecording(hooks, new MediaRecorder(microphone));
      await new Promise((started, failed) => {
        for (const [event, done] of [["start", started], ["error", failed], ["stop", failed]] as const) recording.recorder.addEventListener(event, done, { once: true });
        recording.recorder.start(1000);
      });
    } catch (e) {
      turnOff(microphone);
      throw e instanceof Event ? new Error("The microphone stopped at once.") : e;
    }
    void recording.stopped.then(() => hooks.ended());
    recording.deadline = setTimeout(() => recording.stop(), LONGEST_MS);
    recording.startedAt = performance.now();
    window.mjRecording = "on";
    addEventListener("beforeunload", beforeLeaving);
    return recording;
  }

  private constructor(private hooks: VoiceHooks, private recorder: MediaRecorder) {
    recorder.addEventListener("dataavailable", (e) => { if (e.data.size) this.parts.push(e.data); });
    this.stopped = new Promise((done) => recorder.addEventListener("stop", done, { once: true }));
    void this.stopped.then(() => {
      this.stoppedAt = performance.now();
      clearTimeout(this.deadline);
      turnOff(recorder.stream);
    });
  }

  private get voiceMs() { return (this.stoppedAt ?? performance.now()) - this.startedAt; }
  get time() { return clockTime(this.voiceMs); }

  tick() {
    const { voiceMs, latest } = this, last = this.clock.at(-1), now: ClockPoint = [voiceMs, this.hooks.watchMs()];
    if (!last || voiceMs - last[0] >= POINT_EVERY_MS || (latest && voiceMs - latest[0] >= FRAMES_STOPPED_MS)) this.add(now);
    this.latest = now;
  }

  private add(now: ClockPoint) {
    const { clock, latest } = this;
    if (latest && latest !== clock.at(-1) && now[0] - latest[0] >= FRAMES_STOPPED_MS) clock.push(latest);
    clock.push(now);
  }

  startAnotherPart() {
    if (!this.clock.length) return;
    this.add([this.voiceMs, this.hooks.watchMs()]);
    const { clock } = this;
    this.clock = [];
    this.latest = null;
    try {
      const { name, bytes } = this.hooks.inputs(`launch-${this.launches.length + 1}.zip`);
      this.files[name] = bytes;
      this.launches.push({ report: name, clock });
    } catch (e) {
      console.error(e);
      this.lostFromMs ??= clock[0]![0];
      this.notPacked = `What you pressed from ${clockTime(this.lostFromMs)} to ${clockTime(clock.at(-1)![0])} couldn't be saved: ${e instanceof Error ? e.message : String(e)}`;
      this.stop();
    }
  }

  stop() { if (this.recorder.state !== "inactive") this.recorder.stop(); }

  async save(token: string): Promise<({ path: string } | { downloaded: string }) & { missing: string }> {
    this.tick();
    this.startAnotherPart();
    const missing = this.notPacked;
    if (!this.launches.length) throw new Error(missing || "It was too short.");
    const { app, device, talkedOver } = this.hooks, recording: Recording = { mj: 1, app, device, voiceMs: this.voiceMs, launches: this.launches, ...(talkedOver && { talkedOver }) };
    const files = {
      ...this.files,
      [VOICE_FILE]: await toWav(new Blob(this.parts, { type: this.recorder.mimeType })),
      "RECORDING.md": new TextEncoder().encode(recordingText(recording)),
      [RECORDING_FILE]: new TextEncoder().encode(JSON.stringify(recording)),
    };
    const form = new FormData();
    for (const [name, bytes] of Object.entries(files)) form.append(name, new File([Uint8Array.from(bytes)], name));
    try {
      const response = await fetch(`/recording?token=${token}`, { method: "POST", body: form });
      if (!response.ok) throw new Error(await response.text());
      window.mjRecording = "saved";
      return { ...await response.json() as { path: string }, missing };
    } catch (e) {
      console.error(e);
      const name = fileName(`${app} recording`, "zip");
      download(new File([Uint8Array.from(zipSync(files, { level: 0 }))], name, { type: "application/zip" }));
      return { downloaded: name, missing };
    }
  }

  static release() {
    delete window.mjRecording;
    removeEventListener("beforeunload", beforeLeaving);
  }
}
