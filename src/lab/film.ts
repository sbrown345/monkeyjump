import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { apiHas, loadApi } from "../api/apimir.ts";
import { encodePNG } from "../gfx/canvas.ts";
import { OPUS_ASSETS, OPUS_DIR } from "../probe/audio.ts";
import { manifest, ROOT } from "../probe/gen.ts";
import { deepestBuffer, roomHeight } from "./pool.ts";
import { nnls } from "../probe/fit.ts";
import { DECODE_COST, DEFAULT_DEVICE, loadProfile, sdkPath, type Cost } from "../sim/profile.ts";
import type { Packing } from "../sim/resources.ts";
import { Session } from "../session.ts";

export const FILM_APP_DIR = join(ROOT, "out", "lab", "film-app");
export const FILM_LOG = "MJFILM";
export const FILM_APP = "MJFilm";

export const PACKINGS: readonly { id: Packing; xml: string; quantize?: boolean }[] = [
  { id: "raw", xml: 'automaticPalette="false" dithering="none"' },
  { id: "zip", xml: 'automaticPalette="false" dithering="none" compress="true"' },
  { id: "pal", xml: 'automaticPalette="true" dithering="none"', quantize: true },
  { id: "png", xml: 'packingFormat="png"' },
  { id: "jpg", xml: 'packingFormat="jpg"' },
  { id: "yuv", xml: 'packingFormat="yuv"' },
];
export const CONTENTS = ["smooth", "photo", "noise"] as const;
type Content = (typeof CONTENTS)[number];

export const filmSizes = (w: number, h: number): [number, number][] => [
  [Math.round(w / 4), Math.round(h / 4)],
  [Math.round(w / 2), Math.round(h / 2)],
  [Math.round((2 * w) / 3), Math.round((2 * h) / 3)],
  [w, h],
  [w, Math.round(h / 2)],
];

export interface FilmCell { packing: Packing; w: number; h: number; content: Content; image: string }
// Packing varies fastest, so a drift over the run spreads across every packing.
// Noise only at the two smallest sizes: it barely compresses, and the sideload
// cap is shared with every other app on the watch.
const NOISE_SIZES = 2;
export function gridCells(w: number, h: number): FilmCell[] {
  return filmSizes(w, h).flatMap(([cw, ch], s) =>
    CONTENTS.filter((c) => c !== "noise" || s < NOISE_SIZES).flatMap((content) => PACKINGS.map((p) => ({ packing: p.id, w: cw, h: ch, content, image: "" }))),
  ).map((c, i) => ({ ...c, image: `G${i}` }));
}
// Never-loaded images at the start of passes B, C and D: if their first draws
// match the grid's reused images, the reused ones were cold too.
export function freshCells(w: number, h: number, set = 0): FilmCell[] {
  const [, [cw, ch]] = filmSizes(w, h) as [[number, number], [number, number]];
  return PACKINGS.map((p, k) => ({ packing: p.id, w: cw, h: ch, content: "photo", image: `F${set * PACKINGS.length + k}` }));
}

// MJ Film's first run: the first draw of each ended the app with "Invalid Value", past its try/catch (firmware 7.22).
export const crashesWatch = (c: FilmCell): boolean => c.packing === "zip" && c.content === "noise";

export interface FilmClip { id: string; side: number; fps: number; frames: number }
export const FILM_CLIP_FRAMES = 16;
// monkeym's Y4M reader needs even sides.
export const filmClips = (w: number): FilmClip[] =>
  [2 * Math.round(w / 4), 2 * Math.floor(w / 2)].flatMap((side) => [10, 30].map((fps) => ({ id: `Mm${side}f${fps}`, side, fps, frames: FILM_CLIP_FRAMES })));

export type PoolState = "empty" | "full";
export interface FilmPass { id: "A" | "B" | "C" | "D"; music: boolean; pool: PoolState; cells: FilmCell[] }
export const FILL_COUNT = 64;
export const fillSize = (w: number, h: number): [number, number] => [w, Math.round(h / 2)];
export function filmPasses(w: number, h: number, audio: boolean): FilmPass[] {
  const grid = gridCells(w, h);
  return [
    { id: "A", music: false, pool: "empty", cells: grid },
    { id: "B", music: audio, pool: "full", cells: [...freshCells(w, h, 0), ...grid] },
    { id: "C", music: false, pool: "full", cells: [...freshCells(w, h, 1), ...grid] },
    { id: "D", music: audio, pool: "empty", cells: [...freshCells(w, h, 2), ...grid] },
  ];
}

const hash = (x: number, y: number, s: number) => {
  let v = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
};
function valueNoise(x: number, y: number, s: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number, s: number): number {
  let t = 0, amp = 0.5, f = 1;
  for (let o = 0; o < 5; o++, f *= 2, amp *= 0.5) t += amp * valueNoise(x * f, y * f, s + o * 101);
  return t / 0.96875;
}
const clamp8 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const rgb = (r: number, g: number, b: number) => (0xff000000 | (clamp8(r) << 16) | (clamp8(g) << 8) | clamp8(b)) >>> 0;

function photoPixel(u: number, v: number, seed: number, gx: number, gy: number, grainy = true): number {
  const horizon = 0.45 + 0.15 * (fbm(u * 1.5, 0.5, seed + 7) - 0.5);
  const tex = fbm(u * 6, v * 6, seed), hue = fbm(u * 2, v * 2, seed + 31);
  const blob = Math.max(0, 1 - 4 * Math.hypot(u - 0.5 - 0.3 * (hue - 0.5), v - 0.6));
  const grain = grainy ? (hash(gx, gy, seed + 977) - 0.5) * 14 : 0;
  if (v < horizon) {
    const k = v / horizon;
    return rgb(70 + 90 * k + 50 * tex + grain, 110 + 80 * k + 40 * tex + grain, 190 + 40 * k + 20 * hue + grain);
  }
  const l = 40 + 150 * tex + 60 * blob;
  return rgb(l * (0.7 + 0.5 * hue) + grain, l * (0.9 - 0.2 * hue) + 20 * blob + grain, l * 0.5 + 30 * (1 - hue) + grain);
}

function smoothPixel(fx: number, fy: number, seed: number): number {
  const panel = Math.floor(fx * 4 + seed) % 3;
  const k = Math.floor(fy * 32) / 32;
  if (fy > 0.3 && fy < 0.7) return [rgb(220, 60, 40), rgb(40, 120, 200), rgb(240, 200, 60)][panel]!;
  return rgb(20 + 80 * k, 40 + 120 * k, 90 + 150 * k);
}

export function filmPixels(content: Content, w: number, h: number, seed: number): Uint32Array {
  const px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / h, v = y / h;
    px[y * w + x] =
      content === "smooth" ? smoothPixel(x / w, y / h, seed)
      : content === "photo" ? photoPixel(u, v, seed, x, y)
      : rgb(255 * hash(x, y, seed), 255 * hash(x, y, seed + 1), 255 * hash(x, y, seed + 2));
  }
  return px;
}

// 6 x 7 x 6 levels: 252 colours, so the resource compiler can give the bitmap an 8-bit palette.
function quantize(px: Uint32Array): Uint32Array {
  const q = (c: number, n: number) => Math.round((Math.round((c / 255) * (n - 1)) * 255) / (n - 1));
  return px.map((p) => rgb(q((p >>> 16) & 255, 6), q((p >>> 8) & 255, 7), q(p & 255, 6)));
}

function fillPixels(w: number, h: number, k: number): Uint32Array {
  const base = rgb(40 + ((k * 53) % 200), 40 + ((k * 97) % 200), 40 + ((k * 29) % 200));
  const px = new Uint32Array(w * h).fill(base);
  for (let y = 0; y < h; y++) for (let x = 0; x < 16 * ((k % 8) + 1); x++) if (x % 16 < 8) px[y * w + x] = 0xffffffff;
  return px;
}

function y4m(w: number, h: number, fps: number, frames: Uint32Array[]): Uint8Array {
  const cw = Math.ceil(w / 2), ch = Math.ceil(h / 2);
  const head = new TextEncoder().encode(`YUV4MPEG2 W${w} H${h} F${fps}:1 Ip A1:1 C420jpeg\n`);
  const frameHead = new TextEncoder().encode("FRAME\n");
  const size = w * h + 2 * cw * ch;
  const out = new Uint8Array(head.length + frames.length * (frameHead.length + size));
  out.set(head);
  let at = head.length;
  for (const px of frames) {
    out.set(frameHead, at);
    at += frameHead.length;
    const yP = at, uP = at + w * h, vP = uP + cw * ch;
    const cb = new Float64Array(cw * ch), cr = new Float64Array(cw * ch), n = new Float64Array(cw * ch);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = px[y * w + x]!, r = (p >>> 16) & 255, g = (p >>> 8) & 255, b = p & 255;
      out[yP + y * w + x] = clamp8(0.299 * r + 0.587 * g + 0.114 * b);
      const k = (y >> 1) * cw + (x >> 1);
      cb[k] = cb[k]! + 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      cr[k] = cr[k]! + 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      n[k] = n[k]! + 1;
    }
    for (let k = 0; k < cw * ch; k++) {
      out[uP + k] = clamp8(cb[k]! / n[k]!);
      out[vP + k] = clamp8(cr[k]! / n[k]!);
    }
    at += size;
  }
  return out;
}

// One wide scene panned across the frame, so every pixel changes each frame.
function clipFrames(c: FilmClip, seed: number): Uint32Array[] {
  const pan = c.side;
  const sceneW = c.side + pan;
  const scene = new Uint32Array(sceneW * c.side);
  for (let y = 0; y < c.side; y++) for (let x = 0; x < sceneW; x++) scene[y * sceneW + x] = photoPixel(x / c.side, y / c.side, seed, x, y, false);
  return Array.from({ length: c.frames }, (_, k) => {
    const dx = Math.round((k * pan) / c.frames);
    const f = new Uint32Array(c.side * c.side);
    for (let y = 0; y < c.side; y++) f.set(scene.subarray(y * sceneW + dx, y * sceneW + dx + c.side), y * c.side);
    return f;
  });
}

function encodeClip(c: FilmClip, device: string, screenW: number, outDir: string): void {
  const tmp = join(FILM_APP_DIR, "motion-tmp");
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  writeFileSync(join(tmp, `${c.id}.y4m`), y4m(c.side, c.side, c.fps, clipFrames(c, c.side + c.fps)));
  const args = [join(sdkPath(), "bin", "monkeym"), "-v", `${c.id}.y4m`, "-d", device, "-e", c.id, "-o", "media", "-f", String(c.fps), "-s", "3", "-w"];
  if (c.side !== screenW) args.push("-r", `${c.side}x${c.side}`);
  const r = spawnSync("bash", args, { cwd: tmp, encoding: "utf8" });
  const media = join(tmp, "media");
  const mm = existsSync(media) ? readdirSync(media).filter((f) => f.endsWith(".mm")) : [];
  if (r.status !== 0 || mm.length !== 1) throw new Error(`monkeym failed on ${c.id}: ${r.stderr || r.stdout}`);
  const mmm = readFileSync(join(media, `${c.id}.mmm`), "utf8").replaceAll(tmp + "/", "").replaceAll(media + "/", "");
  writeFileSync(join(outDir, `${c.id}.mmm`), mmm);
  copyFileSync(join(media, mm[0]!), join(outDir, mm[0]!));
  rmSync(tmp, { recursive: true, force: true });
}

const FILM_SPEC_VERSION = 5;
const MUSIC = OPUS_ASSETS.find((a) => a.id === "MusicOpus")!;

export function writeFilmApp(device: string = DEFAULT_DEVICE, opts: { motion?: boolean } = {}): string {
  const prof = loadProfile(device);
  const W = prof.width, H = prof.height;
  const audio = apiHas(loadApi(), "Toybox", "Audio", prof.ciqVersion);
  const motion = opts.motion ?? true;
  const passes = filmPasses(W, H, audio);
  const clips = motion ? filmClips(W) : [];
  const dir = FILM_APP_DIR;
  const draw = join(dir, "resources", "drawables");
  const [fillW, fillH] = fillSize(W, H);
  const stamp = JSON.stringify({ FILM_SPEC_VERSION, device, passes, clips, FILL_COUNT, fillW, fillH });
  const stampFile = join(dir, "spec.json");
  if (!existsSync(stampFile) || readFileSync(stampFile, "utf8") !== stamp) rmSync(join(dir, "resources"), { recursive: true, force: true });
  for (const d of ["source", "resources/strings", "resources/drawables", "resources/audio", "resources/animations"]) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, "monkey.jungle"), "project.manifest = manifest.xml\nproject.typecheck = 0\n");
  writeFileSync(join(dir, "manifest.xml"), manifest("3e8a6c1f5b2d4e7a9c0f1b3d5e7a9c2f", "FilmApp", audio ? ["AudioOutput"] : [], device));
  writeFileSync(join(dir, "resources", "strings", "strings.xml"), `<strings>\n    <string id="AppName">MJ Film</string>\n</strings>\n`);
  copyFileSync(join(ROOT, "lab", "hold", "resources", "drawables", "icon.png"), join(draw, "icon.png"));
  const images = new Map<string, FilmCell>();
  for (const p of passes) for (const c of p.cells) if (!crashesWatch(c)) images.set(c.image, c);
  let seed = 0;
  for (const [name, c] of images) {
    seed++;
    const f = join(draw, `${name.toLowerCase()}.png`);
    if (existsSync(f)) continue;
    const px = filmPixels(c.content, c.w, c.h, seed);
    writeFileSync(f, encodePNG(c.w, c.h, PACKINGS.find((p) => p.id === c.packing)!.quantize ? quantize(px) : px, false));
  }
  for (let k = 0; k < FILL_COUNT; k++) {
    const f = join(draw, `k${k}.png`);
    if (!existsSync(f)) writeFileSync(f, encodePNG(fillW, fillH, fillPixels(fillW, fillH, k), false));
  }
  writeFileSync(join(draw, "drawables.xml"), `<drawables>
    <bitmap id="LauncherIcon" filename="icon.png" automaticPalette="false"/>
${[...images].map(([name, c]) => `    <bitmap id="${name}" filename="${name.toLowerCase()}.png" ${PACKINGS.find((p) => p.id === c.packing)!.xml}/>`).join("\n")}
${Array.from({ length: FILL_COUNT }, (_, k) => `    <bitmap id="K${k}" filename="k${k}.png" ${PACKINGS.find((p) => p.id === "zip")!.xml}/>`).join("\n")}
</drawables>
`);
  if (audio) {
    copyFileSync(join(OPUS_DIR, MUSIC.file), join(dir, "resources", "audio", MUSIC.file));
    writeFileSync(join(dir, "resources", "audio", "audio.xml"), `<resources>\n    <audios>\n        <audio id="Music" filename="${MUSIC.file}"/>\n    </audios>\n</resources>\n`);
  } else rmSync(join(dir, "resources", "audio"), { recursive: true, force: true });
  const anim = join(dir, "resources", "animations");
  for (const c of clips) if (!existsSync(join(anim, `${c.id}.mmm`))) encodeClip(c, device, W, anim);
  if (clips.length) writeFileSync(join(anim, "animations.xml"), `<resources>\n    <animations>\n${clips.map((c) => `        <animation id="${c.id}" filename="${c.id}.mmm"/>`).join("\n")}\n    </animations>\n</resources>\n`);
  else rmSync(anim, { recursive: true, force: true });
  writeFileSync(stampFile, stamp);

  const stages: { name: string; music: boolean; empty: boolean }[] = [];
  const add = (name: string, p?: FilmPass) => stages.push({ name, music: p?.music ?? false, empty: p?.pool === "empty" });
  for (const p of passes) {
    if (p.pool === "full") add("fill", p);
    add(`grid${p.id}`, p);
    if (clips.length && (p.id === "A" || p.id === "B")) add(p.music ? "motionMusic" : "motion", p);
  }
  add("done");
  const passOf = (s: string) => passes.find((p) => `grid${p.id}` === s);
  const cellX = (c: FilmCell) => Math.floor((W - c.w) / 2), cellY = (c: FilmCell) => Math.floor((H - c.h) / 2);
  const gridArrays = stages.filter((s) => passOf(s.name)).map(({ name: s }) => {
    const p = passOf(s)!;
    return `        mGrid.put("${s}", [[${p.cells.map((c) => (crashesWatch(c) ? "null" : `Rez.Drawables.${c.image}`)).join(", ")}], [${p.cells.map(cellX).join(", ")}], [${p.cells.map(cellY).join(", ")}]]);`;
  }).join("\n");
  const source = `// GENERATED by src/lab/film.ts. Do not edit.
import Toybox.Application;
import Toybox.Attention;
${audio ? "import Toybox.Audio;\n" : ""}import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

const STAGES = [${stages.map((s) => `"${s.name}"`).join(", ")}];
const MUSIC_AT = [${stages.map((s) => s.music).join(", ")}];
const EMPTY_AT = [${stages.map((s) => s.empty).join(", ")}];

class FilmApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new FilmView(), new WatchUi.BehaviorDelegate()]; }
}

class FilmMotion extends WatchUi.AnimationDelegate {
    var mView;
    function initialize(view) { AnimationDelegate.initialize(); mView = view; }
    function onAnimationEvent(event, options) {
        if (event == WatchUi.ANIMATION_EVENT_COMPLETE) { mView.motionDone("complete"); }
        else if (event == WatchUi.ANIMATION_EVENT_CANCELED) { mView.motionDone("canceled"); }
    }
}

class FilmView extends WatchUi.View {
    var mStage = 0;
    var mI = 0;
    var mGrid = {};
    var mClips = [${clips.map((c) => `Rez.Drawables.${c.id}`).join(", ")}];
    var mClipSide = [${clips.map((c) => c.side).join(", ")}];
    var mClipMs = [${clips.map((c) => (c.frames * 1000) / c.fps).join(", ")}];
    var mFill = [${Array.from({ length: FILL_COUNT }, (_, k) => `Rez.Drawables.K${k}`).join(", ")}];
    var mFillMs = 0;
    var mFillOk = 0;
    var mFillErr = "";
    var mFlushed = false;
    var mPending = null;
    var mEnd = 0;
    var mLayer = null;
    var mPlayT0 = 0;
    var mTimer = null;
    var mWaiting = false;
    var mMusicOn = false;
    var mMusicT0 = 0;
    var mLit = 0;

    function initialize() {
        View.initialize();
${gridArrays}
        var at = Application.Storage.getValue("mjf_at");
        if (at != null) {
            System.println("#F stopped " + STAGES[at[0]] + " " + at[1]);
            mStage = at[0];
            mI = at[1] + 1;
        } else {
            System.println("#F begin stages=" + STAGES.size() + " fw=" + System.getDeviceSettings().firmwareVersion);
        }
        mTimer = new Timer.Timer();
    }

    function guard() { Application.Storage.setValue("mjf_at", [mStage, mI]); }
    function next() { mStage++; mI = 0; }

    function musicOn() {
        mMusicOn = true;
        mMusicT0 = System.getTimer();
${audio ? `        try { Audio.Output.play(Application.loadResource(Rez.Audios.Music), 0); }
        catch (e) { System.println("#F music err " + e.getErrorMessage()); }` : ""}
    }
    function musicOff() {
        mMusicOn = false;
${audio ? `        try { Audio.Output.stop(); } catch (e) {}` : ""}
    }

    function room(say) {
        var bufs = [];
        var why = "cap";
        for (var i = 0; i < 256; i++) {
            try {
                var b = Graphics.createBufferedBitmap({ :width => 256, :height => ${roomHeight(deepestBuffer(prof.bpp))}, :colorDepth => ${deepestBuffer(prof.bpp)} }).get();
                if (b == null) { why = "null"; break; }
                bufs.add(b);
            } catch (e) { why = "err:" + e.getErrorMessage(); break; }
        }
        if (say) { System.println("#F room before=" + STAGES[mStage] + " kb=" + bufs.size() * 64 + " " + why); }
    }

    function fill(dc) {
        try {
            var t0 = System.getTimer();
            var b = WatchUi.loadResource(mFill[mI]);
            dc.drawBitmap(0, 0, b);
            mFillMs += System.getTimer() - t0;
            mFillOk++;
        } catch (e) {
            if (mFillErr.length() == 0) { mFillErr = " E " + e.getErrorMessage(); }
        }
        mI++;
        if (mI >= mFill.size()) {
            System.println("#F fill before=" + STAGES[mStage + 1] + " n=" + mFillOk + " ms=" + mFillMs + mFillErr);
            mFillMs = 0;
            mFillOk = 0;
            mFillErr = "";
            next();
        }
    }

    function motionDone(how) {
        if (!mWaiting) { return; }
        mWaiting = false;
        var ms = System.getTimer() - mPlayT0;
        mTimer.stop();
        try { mLayer.stop(); } catch (e) {}
        try { removeLayer(mLayer); } catch (e) {}
        mLayer = null;
        System.println("#M " + STAGES[mStage] + " " + mI + " ms=" + ms + " " + how);
        mI++;
        WatchUi.requestUpdate();
    }
    function motionTimeout() as Void { motionDone("timeout"); }

    function play() {
        if (!(WatchUi has :AnimationLayer)) {
            System.println("#M " + STAGES[mStage] + " " + mI + " none");
            mI++;
            return;
        }
        var at = (System.getDeviceSettings().screenWidth - mClipSide[mI]) / 2;
        try {
            mLayer = new WatchUi.AnimationLayer(mClips[mI], { :locX => at, :locY => at });
            addLayer(mLayer);
            mWaiting = true;
            mTimer.start(method(:motionTimeout), mClipMs[mI] + 8000, false);
            mPlayT0 = System.getTimer();
            if (!mLayer.play({ :delegate => new FilmMotion(self) })) { motionDone("refused"); }
        } catch (e) {
            mWaiting = false;
            System.println("#M " + STAGES[mStage] + " " + mI + " err " + e.getErrorMessage());
            mI++;
        }
    }

    function cell(dc, g) {
        var id = g[0][mI];
        if (id == null) { return; }
        var x = g[1][mI];
        var y = g[2][mI];
        try {
            var t0 = System.getTimer();
            var b = WatchUi.loadResource(id);
            var t1 = System.getTimer();
            dc.drawBitmap(x, y, b);
            var t2 = System.getTimer();
            dc.drawBitmap(x, y, b);
            var t3 = System.getTimer();
            b = null;
            b = WatchUi.loadResource(id);
            var t4 = System.getTimer();
            dc.drawBitmap(x, y, b);
            var t5 = System.getTimer();
            b = null;
            mPending = "#F " + STAGES[mStage].substring(4, 5) + mI + " " + (t1 - t0) + "," + (t2 - t1) + "," + (t3 - t2) + "," + (t4 - t3) + "," + (t5 - t4);
        } catch (e) {
            System.println("#F " + STAGES[mStage].substring(4, 5) + mI + " E " + e.getErrorMessage());
        }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var now = System.getTimer();
        if (mPending != null) {
            System.println(mPending + "," + (now - mEnd));
            mPending = null;
        }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        if (now - mLit > 5000) {
            mLit = now;
            try { Attention.backlight(true); } catch (e) {}
        }
        if (mWaiting) { return; }
        var name = STAGES[mStage];
        if (name.equals("done")) {
            Application.Storage.deleteValue("mjf_at");
            System.println("#F done");
            dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_SMALL, "done", Graphics.TEXT_JUSTIFY_CENTER);
            return;
        }
        if (MUSIC_AT[mStage] && !mMusicOn) { musicOn(); }
        else if (!MUSIC_AT[mStage] && mMusicOn) { musicOff(); }
        if (mMusicOn && now - mMusicT0 > ${(MUSIC.seconds - 5) * 1000}) {
            System.println("#F music restart");
            musicOn();
        }
        guard();
        if (name.equals("fill")) { fill(dc); }
        else if (name.substring(0, 6).equals("motion")) {
            if (mI >= mClips.size()) { next(); } else { play(); }
        } else {
            var g = mGrid[name];
            if (mI >= g[0].size()) { next(); }
            else if (EMPTY_AT[mStage] && !mFlushed) { room(mI == 0); mFlushed = true; }
            else { cell(dc, g); mI++; mFlushed = false; }
        }
        mEnd = System.getTimer();
        if (!mWaiting) { WatchUi.requestUpdate(); }
    }
}
`;
  const file = join(dir, "source", "Film.mc");
  if (!existsSync(file) || readFileSync(file, "utf8") !== source) writeFileSync(file, source);
  return dir;
}

export interface StoredBitmap { label: string; bytes: number }

export function storedBitmaps(prgPath: string, device: string): Map<string, StoredBitmap> {
  const { sim } = new Session(prgPath, { deviceId: device });
  const out = new Map<string, StoredBitmap>();
  for (const e of sim.res.byTable.get("Drawables") ?? []) {
    const bitmap = sim.res.bitmap(e.sym);
    const f = bitmap && sim.res.format.get(bitmap);
    if (f) out.set(sim.prg.symbols.get(e.sym) ?? String(e.sym), { label: f.packing === "zip" ? `zip${f.bpp}` : f.bpp ? `${f.bpp}bit` : f.packing, bytes: f.storedBytes });
  }
  return out;
}

export interface FilmRow { pass: string; i: number; load: number; first: number; warm: number; reload: number; redraw: number; post: number; error?: string }
export interface FilmLog {
  rows: FilmRow[];
  rooms: { before: string; kb: number; why: string }[];
  fills: { before: string; n: number; ms: number; error?: string }[];
  motion: { stage: string; i: number; ms: number | null; how: string }[];
  stops: string[];
  firmware?: string;
  done: boolean;
}

export function parseFilmLog(text: string): FilmLog | null {
  const lines = text.split(/\r?\n/).map((l) => l.slice(Math.max(0, l.search(/#[FM] /))).trim());
  const begin = lines.findLastIndex((l) => l.startsWith("#F begin"));
  if (begin < 0) return null;
  const run = lines.slice(begin);
  const out: FilmLog = { rows: [], rooms: [], fills: [], motion: [], stops: [], done: run.includes("#F done") };
  const fw = /fw=\[(\d+), (\d+)\]/.exec(run[0] ?? "");
  if (fw) out.firmware = `${fw[1]}.${fw[2]!.padStart(2, "0")}`;
  for (const l of run) {
    let m: RegExpExecArray | null;
    if ((m = /^#F ([A-Z])(\d+) (\d+),(\d+),(\d+),(\d+),(\d+),(\d+)$/.exec(l))) {
      const [load, first, warm, reload, redraw, post] = m.slice(3).map(Number) as [number, number, number, number, number, number];
      out.rows.push({ pass: m[1]!, i: Number(m[2]), load, first, warm, reload, redraw, post });
    } else if ((m = /^#F ([A-Z])(\d+) E (.*)$/.exec(l))) {
      out.rows.push({ pass: m[1]!, i: Number(m[2]), load: NaN, first: NaN, warm: NaN, reload: NaN, redraw: NaN, post: NaN, error: m[3]! });
    } else if ((m = /^#F room before=(\w+) kb=(\d+) (.*)$/.exec(l))) out.rooms.push({ before: m[1]!, kb: Number(m[2]), why: m[3]! });
    else if ((m = /^#F fill before=(\w+) n=(\d+) ms=(\d+)(?: E (.*))?$/.exec(l))) out.fills.push({ before: m[1]!, n: Number(m[2]), ms: Number(m[3]), ...(m[4] ? { error: m[4] } : {}) });
    else if ((m = /^#M (\w+) (\d+) (?:ms=(\d+) )?(.*)$/.exec(l))) out.motion.push({ stage: m[1]!, i: Number(m[2]), ms: m[3] ? Number(m[3]) : null, how: m[4]! });
    else if (l.startsWith("#F stopped ")) out.stops.push(l.slice(11));
  }
  return out;
}

const avg = (xs: number[]) => {
  const ok = xs.filter((x) => Number.isFinite(x));
  return ok.length ? Math.round((ok.reduce((a, b) => a + b, 0) / ok.length) * 10) / 10 : NaN;
};
const fmt = (x: number) => (Number.isFinite(x) ? String(x) : "-");
const passLabel = (p: FilmPass) => `${p.id} (pool ${p.pool}, ${p.music ? "music" : "silent"})`;

const MUSIC_FIT_MIN_MS = 20; // the log's whole milliseconds blur the ratio of shorter draws

const median = (xs: number[]) => {
  const o = [...xs].sort((a, b) => a - b), k = o.length >> 1;
  return o.length % 2 ? o[k]! : (o[k - 1]! + o[k]!) / 2;
};
const round4 = (x: number) => Math.round(x * 1e4) / 1e4;

// Null unless every silent pass reached every cell the watch can draw.
export function fitDecode(device: string, log: FilmLog, stored: Map<string, StoredBitmap>, firmware: string): { costs: Record<string, Cost>; report: string[] } | null {
  const prof = loadProfile(device);
  const passes = filmPasses(prof.width, prof.height, apiHas(loadApi(), "Toybox", "Audio", prof.ciqVersion));
  const draws = passes.flatMap((p) => p.cells.flatMap((cell, i) => {
    const r = log.rows.find((x) => x.pass === p.id && x.i === i && !x.error);
    const bytes = stored.get(cell.image)?.bytes;
    return r && bytes !== undefined ? [{ music: p.music, pass: p.id, cell, pixels: cell.w * cell.h, bytes, ms: r.first - r.warm, cachedMs: r.redraw - r.warm }] : [];
  }));
  const silent = draws.filter((d) => !d.music);
  if (!passes.filter((p) => !p.music).every((p) => p.cells.every((c) => crashesWatch(c) || silent.some((d) => d.pass === p.id && d.cell === c)))) return null;
  const costs: Record<string, Cost> = {};
  const report: string[] = [];
  for (const { id } of PACKINGS) {
    const mine = silent.filter((d) => d.cell.packing === id && d.ms > 0);
    // A default-packed bitmap's bytes are its pixels, so they carry no cost of their own.
    const terms = (d: (typeof draws)[number]) => [1, d.pixels / 1000, id === "raw" ? 0 : d.bytes / 1000];
    const [fixed, perPixel, perByte] = nnls(mine.map((d) => terms(d).map((x) => x / d.ms)), mine.map(() => 1)) as [number, number, number];
    const off = mine.map((d) => Math.abs((fixed + perPixel * terms(d)[1]! + perByte * terms(d)[2]!) / d.ms - 1));
    const slowdowns = passes.filter((p) => p.music).flatMap((p) => p.cells.flatMap((c) => {
      const quiet = avg(mine.filter((d) => d.cell.image === c.image).map((d) => d.ms));
      const loud = draws.find((d) => d.pass === p.id && d.cell === c && d.cell.packing === id);
      return loud && quiet >= MUSIC_FIT_MIN_MS ? [loud.ms / quiet] : [];
    }));
    const playing = slowdowns.length ? Math.round(Math.max(1, median(slowdowns)) * 100) / 100 : undefined;
    const error = `${Math.round(avg(off.map((x) => x * 100)))}% on average, ${Math.round(Math.max(...off) * 100)}% at most`;
    costs[DECODE_COST[id]] = {
      us: Math.round(fixed * 1000),
      ...(perPixel ? { perPixel: round4(perPixel) } : {}), ...(perByte ? { perByte: round4(perByte) } : {}), ...(playing ? { playingFactor: playing } : {}),
      source: "watch", note: `MJ Film, firmware ${firmware}: ${mine.length} silent first draws less a warm draw, off by ${error}${playing ? `; playingFactor: the median of ${slowdowns.length} with music over without` : ""}`,
    };
    report.push(`${id}: ${fixed.toFixed(1)} ms + ${round4(perPixel)} µs a pixel + ${round4(perByte)} µs a stored byte (off by ${error})${playing ? `, x${playing} with music` : ""}`);
  }
  const [us, perPixel] = nnls(silent.map((d) => [1, d.pixels / 1000]), silent.map((d) => d.cachedMs)) as [number, number];
  costs["Resource.redecode"] = { us: Math.round(us * 1000), ...(perPixel ? { perPixel: round4(perPixel) } : {}), source: "watch", note: `MJ Film, firmware ${firmware}: ${silent.length} silent first draws of a bitmap dropped and loaded again, less a warm draw` };
  report.push(`dropped, loaded again and still in the pool: ${us.toFixed(1)} ms + ${round4(perPixel)} µs a pixel`);
  return { costs, report };
}

export function filmReport(device: string, watch: FilmLog, sim: FilmLog | null, stored: Map<string, StoredBitmap>): { text: string; json: unknown } {
  const prof = loadProfile(device);
  const audio = apiHas(loadApi(), "Toybox", "Audio", prof.ciqVersion);
  const passes = filmPasses(prof.width, prof.height, audio);
  const pick = (log: FilmLog | null, pass: string, image: string) => {
    const cells = passes.find((p) => p.id === pass)?.cells ?? [];
    return (log?.rows ?? []).filter((r) => r.pass === pass && cells[r.i]?.image === image);
  };
  const cold = (r: FilmRow) => r.load + r.first - r.warm;
  const out: string[] = [];
  out.push(`MJ Film${watch.done ? "" : " (no '#F done': partial)"}: ms, watch|mj. cold = load + first draw - warm draw. Passes: ${passes.map(passLabel).join(", ")}. reload = load + draw right after dropping it`);
  for (const s of watch.stops) out.push(`  THE APP STOPPED at ${s} (reopened and carried on; a full pass's pool state is lost)`);
  for (const r of watch.rooms) out.push(`  pool flush in ${r.before}: ${r.kb} KB of 64 KB buffers fit (then ${r.why})`);
  const [fw, fh] = fillSize(prof.width, prof.height);
  for (const f of watch.fills) out.push(`  pool fill before ${f.before}: ${f.n} of ${FILL_COUNT} compressed ${fw}x${fh} bands loaded and dropped in ${f.ms} ms${f.error ? ` (${f.error})` : ""}`);
  const grid = gridCells(prof.width, prof.height);
  const stat = (rs: FilmRow[]) => ({
    load: avg(rs.map((r) => r.load)), cold: avg(rs.map(cold)), warm: avg(rs.map((r) => r.warm)), reload: avg(rs.map((r) => r.reload + r.redraw)), post: avg(rs.map((r) => r.post)),
  });
  const rows = grid.map((c) => {
    const by = (log: FilmLog | null) => Object.fromEntries(passes.map((p) => [p.id, stat(pick(log, p.id, c.image))]));
    const errors = passes.flatMap((p) => pick(watch, p.id, c.image)).map((r) => r.error).filter(Boolean);
    return { ...c, stored: stored.get(c.image)?.label ?? "?", watch: by(watch), mj: by(sim), errors };
  });
  type Row = (typeof rows)[number];
  type Key = "load" | "cold" | "warm" | "reload";
  const order = ["A", "D", "C", "B"].filter((id) => passes.some((p) => p.id === id));
  const cols: [string, string, Key][] = [["load A", "A", "load"], ...order.map((id): [string, string, Key] => [`cold ${id}`, id, "cold"]), ["warm A", "A", "warm"], ["reload A", "A", "reload"]];
  out.push(`  ${"packing".padEnd(11)}${"size".padEnd(9)}${"content".padEnd(8)}${cols.map(([c]) => c.padStart(11)).join("")}`);
  const pair = (r: Row, pass: string, k: Key) => `${fmt(r.watch[pass]![k])}|${fmt(r.mj[pass]![k])}`.padStart(11);
  for (const r of rows) out.push(`  ${`${r.packing}/${r.stored}`.padEnd(11)}${`${r.w}x${r.h}`.padEnd(9)}${r.content.padEnd(8)}${cols.map(([, pass, k]) => pair(r, pass, k)).join("")}${r.errors.length ? `  ${r.errors[0]}` : ""}`);
  for (const pk of PACKINGS) {
    const mine = rows.filter((r) => r.packing === pk.id);
    const mean = (side: "watch" | "mj", pass: string) => avg(mine.filter((r) => Number.isFinite(r.watch[pass]!.cold)).map((r) => r[side][pass]!.cold));
    const off = passes.flatMap((p) => mine.map((r) => Math.abs(r.mj[p.id]!.cold / r.watch[p.id]!.cold - 1) * 100));
    out.push(`  ${pk.id} mean cold, watch|mj: ${order.map((id) => `${id} ${fmt(mean("watch", id))}|${fmt(mean("mj", id))}`).join(", ")}; mj off by ${fmt(avg(off))}% a cell on average`);
  }
  const firstOf = (pass: string, image: string) => avg(pick(watch, pass, image).map((r) => r.load + r.first));
  passes.forEach((p, set) => {
    if (p.id === "A") return;
    const fresh = freshCells(prof.width, prof.height, set - 1);
    const pairs = fresh.map((f) => {
      const twin = grid.find((g) => g.packing === f.packing && g.w === f.w && g.h === f.h && g.content === f.content)!;
      return `${f.packing} ${fmt(firstOf(p.id, f.image))} vs ${fmt(firstOf(p.id, twin.image))}`;
    });
    out.push(`  cold check, pass ${passLabel(p)} load + first draw: a never-loaded ${fresh[0]!.w}x${fresh[0]!.h} photo vs the grid's reused one: ${pairs.join(", ")} (equal: reused frames were cold)`);
  });
  const clips = filmClips(prof.width);
  for (const [k, c] of clips.entries()) {
    const of = (log: FilmLog | null, stage: string) => log?.motion.find((x) => x.stage === stage && x.i === k);
    const say = (x: { ms: number | null; how: string } | undefined) => (!x ? "-" : x.ms === null ? x.how : `${x.ms} ms (${((c.frames * 1000) / x.ms).toFixed(1)} fps${x.how === "complete" ? "" : `, ${x.how}`})`);
    out.push(`  Monkey Motion ${c.side}x${c.side}, ${c.frames} frames at ${c.fps} fps (${Math.round((c.frames * 1000) / c.fps)} ms): silent ${say(of(watch, "motion"))}, music ${say(of(watch, "motionMusic"))}; mj ${say(of(sim, "motion"))}`);
  }
  return { text: out.join("\n"), json: { device, passes: passes.map(({ cells: _, ...p }) => p), rows, rooms: watch.rooms, fills: watch.fills, motion: watch.motion, clips, mjMotion: sim?.motion ?? [], stops: watch.stops } };
}

export function simFilmLog(prgPath: string, device: string): FilmLog | null {
  const s = new Session(prgPath, { deviceId: device });
  s.start();
  const text = () => s.sim.log.map((l) => l.text).join("\n");
  s.sim.runUntil(s.sim.clock + 1800e6, () => s.sim.crash !== null || text().includes("#F done"));
  return parseFilmLog(text());
}
