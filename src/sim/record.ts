import { closeSync, mkdirSync, mkdtempSync, openSync, readSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join } from "node:path";
import { deflateSync, inflateSync } from "node:zlib";
import { Canvas, encodePNG, streamAPNG } from "../gfx/canvas.ts";
import { blit, Raster, sideBySide } from "../gfx/raster.ts";
import { fontFor } from "../toybox/graphics.ts";
import type { Simulator } from "./sim.ts";
import { decodeWav, encodeWav, mixSoundtrack, type Pcm } from "./sound.ts";
import { dynamicClipFile, dynamicClipPcm } from "../toybox/audio.ts";

const AUDIO_RATE = 22050;

export function videoFps(fps: number): number {
  if (!Number.isInteger(fps) || fps < 1 || fps > 240) throw new Error("--fps takes a whole number from 1 to 240");
  return fps;
}

export const FFMPEG_HINT = "ffmpeg isn't on PATH. Run the same command inside `nix shell nixpkgs#ffmpeg -c …`, or `brew install ffmpeg`";

export interface Recording {
  files: string[];
  frames: number;
  watchMs: number;
  capped: boolean;
  sound?: { clips: number; tones: number; mutedTones: number; undecoded: number };
  note?: string;
}

interface Frame {
  readonly px: Uint32Array;
  readonly atUs: number;
}

// Frames wait here until the recording is written, so its length doesn't matter to memory. The file loses its name as
// soon as it is open, so nothing is left behind however mj ends.
class FrameFile {
  private readonly fd: number;
  private end = 0;
  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    const holder = mkdtempSync(join(dir, ".mj-frames-"));
    this.fd = openSync(join(holder, "frames"), "wx+");
    rmSync(holder, { recursive: true });
  }

  add(px: Uint32Array, atUs: number): Frame {
    const packed = deflateSync(new Uint8Array(px.buffer, px.byteOffset, px.byteLength), { level: 1 });
    const { fd, end: at } = this, size = packed.length;
    writeAt(fd, packed, at);
    this.end += size;
    return {
      atUs,
      get px() {
        const from = new Uint8Array(size);
        readSync(fd, from, 0, size, at);
        return new Uint32Array(new Uint8Array(inflateSync(from)).buffer);
      },
    };
  }
}

function writeAt(fd: number, bytes: Uint8Array, at: number) {
  for (let done = 0; done < bytes.length; ) done += writeSync(fd, bytes, done, bytes.length - done, at + done);
}

export class Recorder {
  frames: Frame[] = [];
  capped = false;
  private cappedAtUs = 0;
  private readonly waiting: FrameFile;
  private size: { width: number; height: number };
  private detachFn: (() => void) | null = null;
  constructor(
    private sim: Simulator,
    private maxFrames = 600,
    scratchDir = tmpdir(),
  ) {
    this.size = sim.profile;
    this.waiting = new FrameFile(scratchDir);
  }

  attach() {
    const watches = this.sim.group ?? [this.sim];
    const shots = watches.map((watch) => watch.screenshot());
    const pending: { atUs: number; index: number; shot: Canvas }[] = [];
    const flush = (beforeUs: number) => {
      pending.sort((a, b) => a.atUs - b.atUs);
      while (pending.length && pending[0]!.atUs < beforeUs) {
        const { atUs, index, shot } = pending.shift()!;
        shots[index] = shot;
        if (pending[0]?.atUs === atUs) continue;
        if (this.frames.length >= this.maxFrames) {
          this.capped = true;
          this.cappedAtUs = atUs;
          return;
        }
        const frame = watches.length === 1 ? shot : sideBySide(shots);
        this.size = { width: frame.w, height: frame.h };
        this.frames.push(this.waiting.add(frame.px, atUs));
      }
    };
    const restore = watches.map((watch, index) => {
      const prev = watch.onFrame;
      watch.onFrame = (start, end) => {
        prev?.(start, end);
        if (this.capped) return;
        pending.push({ atUs: start, index, shot: watch.screenshot() });
        flush(Math.min(...watches.map((w) => w.crash ? Infinity : w.clock)));
      };
      return () => (watch.onFrame = prev);
    });
    this.detachFn = () => {
      for (const reset of restore) reset();
      if (!this.capped) flush(Infinity);
    };
    return this;
  }

  detach() {
    this.detachFn?.();
    this.detachFn = null;
  }

  get endUs(): number {
    const { sim } = this;
    return this.capped ? this.cappedAtUs : sim.group ? Math.max(...sim.group.map((w) => w.clock)) : sim.clock;
  }

  startAt(us: number) {
    if (us >= this.endUs) throw new Error(`--from ${us / 1e6}s leaves nothing to record: ${this.capped ? `the recording stopped at ${(this.endUs / 1e6).toFixed(1)} s, after ${this.maxFrames} frames. Use an earlier --from, or raise --frames` : `the run ends at ${(this.endUs / 1e6).toFixed(1)} s. Use an earlier --from or a longer script`}`);
    const first = this.frames.findLastIndex((f) => f.atUs <= us);
    if (first < 0) return;
    this.frames = [{ px: this.frames[first]!.px, atUs: us }, ...this.frames.slice(first + 1)];
  }

  writeSheet(out: string, { everyMs, cols }: { everyMs?: number; cols?: number } = {}): { path: string; frames: number; cols: number; rows: number } {
    if (!this.frames.length) throw new Error("no frames were drawn: nothing to put on a sheet");
    const sim = this.sim;
    const fromUs = this.frames[0]!.atUs;
    const lastUs = this.frames[this.frames.length - 1]!.atUs;
    const picked: Frame[] = [];
    if (everyMs && everyMs > 0) {
      const stepUs = everyMs * 1000;
      let next = fromUs;
      for (const f of this.frames) {
        if (f.atUs >= next) {
          picked.push(f);
          while (next <= f.atUs) next += stepUs;
        }
      }
      if (picked[picked.length - 1] !== this.frames[this.frames.length - 1] && lastUs - (picked[picked.length - 1]?.atUs ?? fromUs) >= stepUs / 2) {
        picked.push(this.frames[this.frames.length - 1]!);
      }
    } else {
      const maxTiles = Math.min(24, this.frames.length);
      for (let i = 0; i < maxTiles; i++) {
        const idx = maxTiles === 1 ? 0 : Math.round((i * (this.frames.length - 1)) / (maxTiles - 1));
        picked.push(this.frames[idx]!);
      }
    }
    const sw = this.size.width, sh = this.size.height;
    const tw = Math.min(sw, 233), th = Math.round((sh * tw) / sw);
    const scale = tw / sw;
    const nCols = Math.max(1, cols ?? Math.min(6, Math.ceil(Math.sqrt(picked.length))));
    const nRows = Math.ceil(picked.length / nCols);
    const font = fontFor(sim, 0);
    const pad = 10, labelH = Math.max(24, font.height + 6);
    const outW = nCols * (tw + pad) + pad;
    const outH = nRows * (th + labelH + pad) + pad;
    const cv = new Canvas(outW, outH, true);
    const r = new Raster(cv);
    r.fillRect(0, 0, outW, outH, { color: 0xff14161a });
    picked.forEach((f, i) => {
      const cx = pad + (i % nCols) * (tw + pad);
      const cy = pad + Math.floor(i / nCols) * (th + labelH + pad);
      const src = new Canvas(sw, sh, true);
      src.px.set(f.px);
      blit(r, src, cx, cy, { m: [scale, 0, 0, scale, 0, 0] });
      const label = `${((f.atUs - fromUs) / 1e6).toFixed(1)}s`;
      font.draw(r, cx + Math.max(0, (tw - font.width(label)) >> 1), cy + th + 2, label, 0xffd0d4dc);
    });
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, encodePNG(outW, outH, cv.px, true));
    return { path: out, frames: picked.length, cols: nCols, rows: nRows };
  }

  async write(out: string, { audio = false, fps = 30 } = {}): Promise<Recording> {
    const sim = this.sim;
    const { endUs } = this;
    if (!this.frames.length) throw new Error("no frames were drawn: nothing to record");
    const ext = extname(out).toLowerCase();
    if (ext !== ".png" && ext !== ".mp4") throw new Error(`record writes .png (animated PNG) or .mp4, not ${ext || "no extension"}`);
    if (ext === ".mp4") videoFps(fps);
    const fromUs = this.frames[0]!.atUs;
    const result: Recording = { files: [], frames: this.frames.length, watchMs: Math.round((endUs - fromUs) / 1000), capped: this.capped };
    const base = out.slice(0, out.length - ext.length);
    const pngPath = ext === ".png" ? out : `${base}.png`;
    const wavPath = `${base}.wav`;
    const writeApng = () => {
      const frames = this.frames.map((f, i) => ({ get px() { return f.px; }, ms: ((this.frames[i + 1]?.atUs ?? endUs) - f.atUs) / 1000 }));
      const fd = openSync(pngPath, "w");
      try {
        streamAPNG(this.size.width, this.size.height, frames, (bytes, at) => writeAt(fd, bytes, at));
      } finally {
        closeSync(fd);
      }
      result.files.push(pngPath);
    };
    if (ext === ".png" && !audio) {
      writeApng();
      return result;
    }
    const { wav, sound } = this.soundtrack(fromUs, endUs);
    result.sound = sound;
    const ffmpeg = ext === ".mp4" ? Bun.which("ffmpeg") : null;
    if (ffmpeg) {
      const dir = mkdtempSync(join(tmpdir(), "mj-record-"));
      try {
        const tmpWav = join(dir, "sound.wav");
        writeFileSync(tmpWav, wav);
        await this.encodeMp4(ffmpeg, tmpWav, out, fromUs, endUs, fps);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
      result.files.push(out);
      return result;
    }
    writeApng();
    writeFileSync(wavPath, wav);
    const htmlPath = `${base}.html`;
    writeFileSync(htmlPath, playerPage(basename(pngPath), basename(wavPath), !sim.group && sim.profile.round));
    result.files.push(wavPath, htmlPath);
    if (ext === ".mp4") result.note = `${FFMPEG_HINT}. Wrote the animated PNG, the soundtrack and a page that plays them together instead.`;
    return result;
  }

  private soundtrack(fromUs: number, toUs: number) {
    const sim = this.sim;
    const decoded = new Map<number, Pcm | null>();
    let undecoded = 0;
    const clip = (sym: number) => {
      if (!decoded.has(sym)) {
        const dynamic = sim.dynamicClips.get(sym);
        const file = dynamic ? dynamicClipFile(dynamic) : sim.res.audioFile(sym);
        const pcm = (dynamic && dynamicClipPcm(dynamic)) ?? (file ? (decodeWav(file) ?? decodeWithFfmpeg(file)) : null);
        if (!pcm) undecoded++;
        decoded.set(sym, pcm);
      }
      return decoded.get(sym)!;
    };
    const events = sim.sounds.filter((e) => e.atUs < toUs);
    const samples = mixSoundtrack(events, fromUs, toUs, clip, AUDIO_RATE);
    const inRange = events.filter((e) => e.atUs >= fromUs);
    const tones = inRange.filter((e) => e.kind === "tone");
    return {
      wav: encodeWav(samples, AUDIO_RATE),
      sound: { clips: inRange.filter((e) => e.kind === "clip").length, tones: tones.length, mutedTones: tones.filter((e) => e.kind === "tone" && e.muted).length, undecoded },
    };
  }

  private async encodeMp4(ffmpeg: string, wavPath: string, out: string, fromUs: number, toUs: number, fps: number) {
    const { width: w, height: h } = this.size;
    const proc = Bun.spawn(
      [ffmpeg, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra", "-s", `${w}x${h}`, "-r", String(fps), "-i", "-", "-i", wavPath,
        "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-c:a", "aac", "-b:a", "128k", "-shortest", out],
      { stdin: "pipe", stderr: "pipe" },
    );
    const ticks = (atUs: number) => Math.round((atUs - fromUs) * fps);
    const endTicks = ticks(toUs);
    let k = 0, px = this.frames[0]!.px;
    for (let sample = 0; sample < endTicks; sample += 1_000_000) {
      const before = k;
      while (k + 1 < this.frames.length && ticks(this.frames[k + 1]!.atUs) <= sample) k++;
      if (k !== before) px = this.frames[k]!.px;
      proc.stdin.write(new Uint8Array(px.buffer, px.byteOffset, px.byteLength));
      await proc.stdin.flush();
    }
    await proc.stdin.end();
    if ((await proc.exited) !== 0) throw new Error(`ffmpeg failed: ${await new Response(proc.stderr).text()}`);
  }
}

function decodeWithFfmpeg(file: Uint8Array): Pcm | null {
  const ffmpeg = Bun.which("ffmpeg");
  if (!ffmpeg) return null;
  const r = Bun.spawnSync([ffmpeg, "-loglevel", "error", "-i", "pipe:0", "-f", "wav", "-ac", "1", "-ar", String(AUDIO_RATE), "pipe:1"], { stdin: file });
  return r.exitCode === 0 ? decodeWav(new Uint8Array(r.stdout)) : null;
}

const escapeAttr = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function playerPage(png: string, wav: string, round: boolean): string {
  const safePng = escapeAttr(png), safeWav = escapeAttr(wav), jsPng = JSON.stringify(png);
  return `<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safePng}</title>
<style>
  body { margin: 0; padding: 16px; background: #111; color: #ddd; font: 14px system-ui, sans-serif; display: grid; justify-items: center; gap: 12px; }
  img { max-width: 100%; ${round ? "border-radius: 50%;" : ""} background: #000; }
  button { font: inherit; padding: 8px 16px; }
</style>
<img id="video" alt="recording" src="${safePng}">
<button id="play">Play with sound</button>
<audio id="sound" src="${safeWav}"></audio>
<script>
  document.getElementById("play").onclick = () => {
    const sound = document.getElementById("sound");
    document.getElementById("video").src = ${jsPng} + "?" + Date.now();
    sound.currentTime = 0;
    sound.play();
  };
</script>
`;
}
