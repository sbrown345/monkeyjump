import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodeWav } from "../sim/sound.ts";

// MJ Risk's audioBurst: does WristDoom's way of playing sound take the watch
// down? WristDoom's session of 2026-11-23 died with an RTL trap (0x028)
// during a burst of effects under 100-250 ms frames of drawBitmap2 strips.
// Each cell runs CELL_MS; the log names the cell before it starts, so the
// last line before a crash says which one did it.

export const BURST_CELL_MS = 40000;
export const BURST_LOAD_MS = 150;
const KEEP_AWAKE_IDLE_MS = 1500;
// Plays owed when a slow frame ends are made back to back, as WristDoom does
// with a shot and a door in one frame.
const MAX_PLAYS_PER_FRAME = 3;
const MUSIC_RESTART_AFTER_MS = 400;
const KEEP_AWAKE_GAPS_MS = [250, 1800, 400, 2500, 150, 900];

const MODES = ["effects", "music", "keepAwake"] as const;
interface BurstCell { rate: number; same: boolean; stopFirst: boolean; load: boolean; mode: (typeof MODES)[number]; handler: boolean }

const cellName = (c: BurstCell) =>
  c.mode === "effects" ? `${c.load ? "loaded" : "idle"} ${c.rate}/s ${c.same ? "same" : "diff"}${c.stopFirst ? " stop" : ""}${c.handler ? "" : " nohandler"}` : `${c.load ? "loaded" : "idle"} ${c.mode}${c.handler ? "" : " nohandler"}`;

export const BURST_CELLS: BurstCell[] = (() => {
  const cells: BurstCell[] = [];
  for (const load of [true, false])
    for (const rate of [5, 10, 2, 20])
      for (const same of [false, true])
        for (const stopFirst of [false, true]) cells.push({ rate, same, stopFirst, load, mode: "effects", handler: true });
  for (const mode of ["music", "keepAwake"] as const) for (const load of [true, false]) cells.push({ rate: 2, same: false, stopFirst: false, load, mode, handler: true });
  cells.push({ rate: 10, same: false, stopFirst: false, load: true, mode: "effects", handler: false });
  cells.push({ rate: 2, same: false, stopFirst: false, load: true, mode: "music", handler: false });
  return cells;
})();

export const burstCellNames = () => BURST_CELLS.map(cellName);

const SYNTH_RATE = 11025;
const noiseBurst = (seconds: number, seed: number) => {
  let x = seed;
  return Float32Array.from({ length: Math.round(seconds * SYNTH_RATE) }, (_, i) => {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    return ((x / 2 ** 32) * 2 - 1) * 0.4 * Math.exp((-4 * i) / (seconds * SYNTH_RATE));
  });
};

const suppliedClips = (audioDir: string) => readdirSync(audioDir).filter((f) => /^ds.*\.wav$/.test(f)).sort();

function checkSuppliedAudio(audioDir: string): void {
  const missing = ["music.wav", "silence.wav"].filter((f) => !existsSync(join(audioDir, f)));
  if (existsSync(audioDir) && suppliedClips(audioDir).length === 0) missing.push("ds*.wav clips");
  if (missing.length) throw new Error(`MJ_RISK_AUDIO_DIR (${audioDir}) has no ${missing.join(" or ")}. Fix the folder, or unset MJ_RISK_AUDIO_DIR to use generated sounds`);
}

export type BurstSounds = "generated" | "supplied";
export interface BurstAudio { clips: number; sounds: BurstSounds }

export function writeBurstAudio(dir: string, audioDir = process.env.MJ_RISK_AUDIO_DIR): BurstAudio {
  if (audioDir) checkSuppliedAudio(audioDir);
  const out = join(dir, "resources", "audio");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  let clips: string[];
  if (audioDir) {
    clips = suppliedClips(audioDir);
    for (const f of [...clips, "music.wav", "silence.wav"]) copyFileSync(join(audioDir, f), join(out, f));
  } else {
    clips = Array.from({ length: 6 }, (_, i) => `clip${i}.wav`);
    clips.forEach((f, i) => writeFileSync(join(out, f), encodeWav(noiseBurst(0.2 + 0.25 * i, i + 1), SYNTH_RATE)));
    writeFileSync(join(out, "music.wav"), encodeWav(noiseBurst(17, 99).map((v, i) => v * 0.3 + 0.2 * Math.sin(i / 20)), SYNTH_RATE));
    writeFileSync(join(out, "silence.wav"), encodeWav(new Float32Array(2 * SYNTH_RATE), SYNTH_RATE));
  }
  writeFileSync(join(out, "audio.xml"), `<resources>
    <audios>
${clips.map((f, i) => `        <audio id="Ab${i}" filename="${f}"/>`).join("\n")}
        <audio id="AbMusic" filename="music.wav"/>
        <audio id="AbSilence" filename="silence.wav"/>
    </audios>
</resources>
`);
  return { clips: clips.length, sounds: audioDir ? "supplied" : "generated" };
}

export interface BurstResult { cellsOk: number; of: number; crashedIn: string[]; survived: boolean }

// Surviving one set of sounds says nothing about the other, and the watch
// keeps one log across pushes, so each set gets its own result.
export function burstResults(lines: string[]): Partial<Record<BurstSounds | "not logged", BurstResult>> {
  const runs = new Map<BurstSounds | "not logged", string[]>();
  let sounds: BurstSounds | "not logged" = "not logged";
  for (const l of lines) {
    if (!l.startsWith("#R audioBurst ")) continue;
    if (l.startsWith("#R audioBurst clips=")) sounds = (/ sounds=(generated|supplied)\b/.exec(l)?.[1] as BurstSounds | undefined) ?? "not logged";
    if (/^#R audioBurst (cell|reached|survived)/.test(l)) runs.set(sounds, [...(runs.get(sounds) ?? []), l]);
  }
  const names = burstCellNames();
  return Object.fromEntries([...runs].map(([from, run]) => {
    const cells = (re: RegExp) => run.flatMap((l) => { const m = re.exec(l); return m ? [Number(m[1])] : []; });
    const begun = cells(/^#R audioBurst cell (\d+) begin/), ok = new Set(cells(/^#R audioBurst cell (\d+) ok/));
    const crashed = [...new Set([...cells(/^#R audioBurst reached (\d+)/), ...begun.filter((c) => !ok.has(c) && c !== begun.at(-1))])];
    return [from, { cellsOk: ok.size, of: names.length, crashedIn: crashed.map((c) => `${c} ${names[c]}`), survived: run.some((l) => l.startsWith("#R audioBurst survived")) }];
  }));
}

// Members of MJ Risk's RiskView.
export function burstSource({ clips, sounds }: BurstAudio): string {
  const col = <K extends keyof BurstCell>(k: K, f: (v: BurstCell[K]) => string) => `[${BURST_CELLS.map((c) => f(c[k])).join(", ")}]`;
  return `
    var mAb = false;
    var mAbCell = 0;
    var mAbStart = 0;
    var mAbNext = 0;
    var mAbPlays = 0;
    var mAbClip = 0;
    var mAbClips = [];
    var mAbMusic = null;
    var mAbSilence = null;
    var mAbStrip = null;
    var mAbLast = 0;
    var mAbGap = 0;
    var mAbMusicFrom = 0;
    var mAbRestartAt = -1;
    var mAbErr = 0;
    var mAbStates = 0;
    var mAbNames = [${burstCellNames().map((n) => `"${n}"`).join(", ")}];
    var mAbRate = ${col("rate", String)};
    var mAbSame = ${col("same", String)};
    var mAbStop = ${col("stopFirst", String)};
    var mAbLoad = ${col("load", String)};
    var mAbMode = ${col("mode", (m) => String(MODES.indexOf(m)))};
    var mAbHandler = ${col("handler", String)};
    var mAbGaps = ${JSON.stringify(KEEP_AWAKE_GAPS_MS)};
    function audioBurst(from) {
        var ids = [${Array.from({ length: clips }, (_, i) => `Rez.Audios.Ab${i}`).join(", ")}];
        for (var i = 0; i < ids.size(); i++) { mAbClips.add(Application.loadResource(ids[i])); }
        mAbMusic = Application.loadResource(Rez.Audios.AbMusic);
        mAbSilence = Application.loadResource(Rez.Audios.AbSilence);
        mAbStrip = Graphics.createBufferedBitmap({ :width => 64, :height => 128 }).get();
        var sdc = mAbStrip.getDc();
        for (var y = 0; y < 128; y += 8) { sdc.setColor(0x604020 + y * 0x010101, 0x000000); sdc.fillRectangle(0, y, 64, 4); }
        System.println("#R audioBurst clips=" + mAbClips.size() + " cells=" + mAbNames.size() + " cellMs=${BURST_CELL_MS} sounds=${sounds} from=" + from);
        mAbCell = from;
        abBegin();
        mAb = true;
        WatchUi.requestUpdate();
    }
    function abBegin() as Void {
        Application.Storage.setValue("mjr_progress", mAbCell);
        System.println("#R audioBurst cell " + mAbCell + " begin " + mAbNames[mAbCell]);
        Audio.Output.registerStateChangeHandler(mAbHandler[mAbCell] ? method(:onAbState) : null);
        mAbStart = System.getTimer();
        mAbNext = mAbStart;
        mAbLast = mAbStart;
        mAbPlays = 0;
        mAbErr = 0;
        mAbStates = 0;
        mAbGap = 0;
        mAbRestartAt = -1;
        if (mAbMode[mAbCell] == 1) { mAbMusicFrom = mAbStart; Audio.Output.play(mAbMusic, 0); }
    }
    function onAbState(state as Audio.Output.PlaybackState) as Void {
        mAbStates++;
        Audio.Output.getState();
        var e = Audio.Output.getError();
        if (e != null && e != 0) { mAbErr = e; }
    }
    function abPlay(clip) as Void {
        if (mAbStop[mAbCell]) { Audio.Output.stop(); }
        Audio.Output.play(clip, 0);
        mAbPlays++;
        mAbLast = System.getTimer();
    }
    function abFrame(dc as Dc) as Void {
        var now = System.getTimer();
        if (now - mAbStart >= ${BURST_CELL_MS}) {
            Audio.Output.stop();
            System.println("#R audioBurst cell " + mAbCell + " ok plays=" + mAbPlays + " states=" + mAbStates + " err=" + mAbErr);
            mAbCell++;
            if (mAbCell >= mAbNames.size()) {
                mAb = false;
                Audio.Output.registerStateChangeHandler(null);
                finish("audioBurst");
                return;
            }
            abBegin();
            now = System.getTimer();
        }
        var mode = mAbMode[mAbCell];
        if (mode == 2) {
            if (now >= mAbNext) {
                abPlay(mAbClips[mAbClip % mAbClips.size()]);
                mAbClip++;
                mAbNext = now + mAbGaps[mAbGap % mAbGaps.size()];
                mAbGap++;
            } else if (now - mAbLast >= ${KEEP_AWAKE_IDLE_MS}) {
                abPlay(mAbSilence);
            }
        } else if (now >= mAbNext) {
            var due = 0;
            while (now >= mAbNext && due < ${MAX_PLAYS_PER_FRAME}) {
                abPlay(mAbSame[mAbCell] ? mAbClips[0] : mAbClips[mAbClip % mAbClips.size()]);
                mAbClip++;
                mAbNext += 1000 / mAbRate[mAbCell];
                due++;
            }
            if (now >= mAbNext) { mAbNext = now + 1000 / mAbRate[mAbCell]; }
            if (mode == 1) { mAbRestartAt = now + ${MUSIC_RESTART_AFTER_MS}; }
        } else if (mode == 1 && mAbRestartAt >= 0 && now >= mAbRestartAt) {
            mAbRestartAt = -1;
            Audio.Output.play(mAbMusic, (now - mAbMusicFrom) % 15000);
        }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        if (mAbLoad[mAbCell]) {
            var t0 = System.getTimer();
            var x = 0;
            while (System.getTimer() - t0 < ${BURST_LOAD_MS}) {
                dc.drawBitmap2(40 + (x % 386), 120, mAbStrip, { :bitmapX => x % 64, :bitmapY => 0, :bitmapWidth => 1, :bitmapHeight => 128 });
                x++;
            }
        }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(233, 60, Graphics.FONT_XTINY, "audioBurst " + (mAbCell + 1) + "/" + mAbNames.size(), Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(233, 300, Graphics.FONT_XTINY, mAbNames[mAbCell], Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(233, 330, Graphics.FONT_XTINY, "plays " + mAbPlays + "  " + ((now - mAbStart) / 1000) + " s", Graphics.TEXT_JUSTIFY_CENTER);
        WatchUi.requestUpdate();
    }`;
}
