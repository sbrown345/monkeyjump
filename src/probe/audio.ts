import { join } from "node:path";
import type { AsyncTest } from "./suites.ts";

export const PROBE_AUDIO_RATE = 16000;
export const SFX_SECONDS = 0.4;
export const MUSIC_WAV_SECONDS = 8;
export const MUSIC_OPUS_SECONDS = 90;
// WristDoom's effects run from 0.1 to 1.5 s.
export const WARM_CLIPS = [{ id: "SfxShort", seconds: 0.1 }, { id: "Sfx", seconds: SFX_SECONDS }, { id: "SfxLong", seconds: 1.5 }];
// Silences after a clip's natural end, all under facts.audioColdAfterMs.
const WARM_GAPS_MS = [50, 100, 200, 300, 500, 700, 1000, 1500];
const WARM_CUT_INS = 3;
export const OPUS_DIR = join(import.meta.dir, "audio");

export const sfxSample = (t: number) => 0.5 * Math.sin(2 * Math.PI * 880 * t) * Math.exp(-6 * t);

const NOTES = [262, 330, 392, 523, 392, 330, 294, 349];
export const musicSample = (t: number) => {
  const f = NOTES[Math.floor(t * 2) % NOTES.length]!;
  const env = 1 - ((t * 2) % 1) * 0.6;
  return 0.35 * env * (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t));
};

export interface OpusAsset { id: string; file: string; seconds: number; sample: (t: number) => number; kbps: number }
export const OPUS_ASSETS: OpusAsset[] = [
  { id: "SfxOpus24", file: "sfx24.ogg", seconds: SFX_SECONDS, sample: sfxSample, kbps: 24 },
  { id: "SfxOpus32", file: "sfx32.ogg", seconds: SFX_SECONDS, sample: sfxSample, kbps: 32 },
  { id: "MusicOpus", file: "music90.ogg", seconds: MUSIC_OPUS_SECONDS, sample: musicSample, kbps: 24 },
];

export function samplesOf(seconds: number, sample: (t: number) => number): Float32Array {
  return Float32Array.from({ length: Math.round(seconds * PROBE_AUDIO_RATE) }, (_, i) => sample(i / PROBE_AUDIO_RATE));
}

// MJ Audio's own tests: they run in a separate app so that they don't take
// heap from MJ Probe's run, and an audio crash can't end that run.
// "copy" is a second resource id made from the same WAV; "twoLoads" a second loadResource of the same id.
export const RESTART_CASES = ["same", "offset", "stopPlay", "other", "copy", "twoLoads", "ended"];

export const AUDIO_TESTS: AsyncTest[] = [
  {
    // Does the audio output go cold after a silence, so the next play pays the
    // first-play cost again? Plays the effect after each silence (since a stop)
    // and logs actualGap:playMs.
    name: "audioCold",
    timeoutMs: 90000,
    fields: "var mAcGaps = [10000, 1000, 5000, 2000, 3000, 2500, 1500, 2500, 3000, 2000, 5000, 1000, 10000];\n    var mAcI = 0;\n    var mAcPhase = 0;\n    var mAcT = 0;\n    var mAcRes = [];",
    start: `mAcI = 0; mAcPhase = 0; mAcRes = [];
        if (!(Toybox has :Audio) || !(Audio has :Output)) { mAcPhase = -1; return; }
        if (mSfx == null) { mSfx = Application.loadResource(Rez.Audios.Sfx); }
        Audio.Output.play(mSfx, 0);
        mAcT = System.getTimer();
        mAcPhase = 1;`,
    poll: `if (mAcPhase < 0) { System.println("#A audioCold noAudio"); return true; }
        var now = System.getTimer();
        if (mAcPhase == 1 && now - mAcT > 300) {
            Audio.Output.stop();
            mAcT = System.getTimer();
            if (mAcI >= mAcGaps.size()) { System.println("#A audioCold gaps=" + join(mAcRes)); return true; }
            mAcPhase = 2;
        } else if (mAcPhase == 2 && now - mAcT >= mAcGaps[mAcI]) {
            var gap = now - mAcT;
            var t0 = System.getTimer();
            Audio.Output.play(mSfx, 0);
            mAcRes.add(gap + ":" + (System.getTimer() - t0));
            mAcI++;
            mAcT = System.getTimer();
            mAcPhase = 1;
        }
        return false;`,
  },
  {
    name: "audioOpus",
    timeoutMs: 60000,
    fields: "var mAoI = 0;\n    var mAoPhase = 0;\n    var mAoT = 0;\n    var mAoRes = \"\";\n    var mAoClip = null;\n    var mAoStates = [];",
    start: `mAoI = 0; mAoPhase = 0;
        if (!(Toybox has :Audio) || !(Audio has :Output)) { mAoPhase = -1; return; }
        Audio.Output.registerStateChangeHandler(method(:onAoState));
        Audio.Output.stop();
        mAoT = System.getTimer();`,
    poll: `if (mAoPhase < 0) { System.println("#A audioOpus noAudio"); return true; }
        var now = System.getTimer();
        var ids = [Rez.Audios.Sfx, Rez.Audios.SfxOpus24, Rez.Audios.SfxOpus32];
        var names = ["wav", "opus24", "opus32"];
        if (mAoPhase == 0 && now - mAoT >= 11000) {
            if (mAoI >= ids.size()) { return true; }
            var u0 = System.getSystemStats().usedMemory;
            var t0 = System.getTimer();
            try { mAoClip = Application.loadResource(ids[mAoI]); } catch (e) { System.println("#A audioOpus f=" + names[mAoI] + " loadError " + e.getErrorMessage()); mAoI++; mAoT = System.getTimer(); return false; }
            var t1 = System.getTimer();
            mAoRes = "f=" + names[mAoI] + " load=" + (t1 - t0) + " heap=" + (System.getSystemStats().usedMemory - u0);
            mAoStates = [];
            mAoT = System.getTimer();
            try { Audio.Output.play(mAoClip, 0); } catch (e) { mAoRes += " playError " + e.getErrorMessage(); }
            mAoRes += " cold=" + (System.getTimer() - mAoT);
            mAoPhase = 1;
        } else if (mAoPhase == 1 && now - mAoT >= 200) {
            mAoRes += " pos200=" + Audio.Output.getPosition() + " state=" + Audio.Output.getState();
            mAoPhase = 2;
        } else if ((mAoPhase == 2 && now - mAoT >= 800) || (mAoPhase == 3 && now - mAoT >= 1400) || (mAoPhase == 4 && now - mAoT >= 1600)) {
            var t0 = System.getTimer();
            try { Audio.Output.play(mAoClip, 0); } catch (e) { mAoRes += " playError " + e.getErrorMessage(); }
            mAoRes += (mAoPhase == 4 ? " cutIn=" : " warm=") + (System.getTimer() - t0);
            mAoPhase++;
        } else if (mAoPhase == 5 && now - mAoT >= 2600) {
            Audio.Output.stop();
            System.println("#A audioOpus " + mAoRes + " states=" + join(mAoStates));
            mAoClip = null;
            mAoI++;
            mAoT = System.getTimer();
            mAoPhase = 0;
        }
        return false;`,
    methods: "function onAoState(state) as Void { mAoStates.add((System.getTimer() - mAoT) + \":\" + state); }",
  },
  {
    name: "audioOpusMusic",
    timeoutMs: 15000,
    fields: "var mOmT0 = 0;\n    var mOmStep = 0;\n    var mOmRes = \"\";\n    var mOm = null;",
    start: `mOmStep = 0; mOmRes = "";
        if (!(Toybox has :Audio) || !(Audio has :Output)) { mOmT0 = -1; return; }
        var u0 = System.getSystemStats().usedMemory;
        var t0 = System.getTimer();
        try { mOm = Application.loadResource(Rez.Audios.MusicOpus); } catch (e) { mOmRes = "loadError " + e.getErrorMessage(); mOmT0 = -2; return; }
        mOmRes += "load=" + (System.getTimer() - t0) + " heap=" + (System.getSystemStats().usedMemory - u0);
        mOmRes += " silent=" + benchLoop();
        mOmT0 = System.getTimer();
        try { Audio.Output.play(mOm, 0); } catch (e) { mOmRes += " playError " + e.getErrorMessage(); }
        mOmRes += " play=" + (System.getTimer() - mOmT0);`,
    poll: `if (mOmT0 == -1) { System.println("#A audioOpusMusic noAudio"); return true; }
        if (mOmT0 == -2) { System.println("#A audioOpusMusic " + mOmRes); return true; }
        var t = System.getTimer() - mOmT0;
        if (mOmStep == 0 && t > 1000) { mOmRes += " pos1000=" + Audio.Output.getPosition() + " playing=" + benchLoop(); mOmStep = 1; }
        if (mOmStep == 1 && t > 2000) { var a = System.getTimer(); Audio.Output.play(mOm, 30000); mOmRes += " resume30000=" + (System.getTimer() - a); mOmT0 = System.getTimer() - 2000; mOmStep = 2; }
        if (mOmStep == 2 && t > 3000) { mOmRes += " posAfter1000=" + Audio.Output.getPosition() + " playing2=" + benchLoop(); mOmStep = 3; }
        if (mOmStep == 3 && t > 4000) { var a = System.getTimer(); Audio.Output.play(mSfx != null ? mSfx : mOm, 0); mOmRes += " cutIn=" + (System.getTimer() - a); mOmStep = 4; }
        if (mOmStep == 4 && t > 4800) { var a = System.getTimer(); Audio.Output.stop(); mOmRes += " stop=" + (System.getTimer() - a); mOmStep = 5; }
        if (mOmStep == 5 && t > 5500) { mOmRes += " after=" + benchLoop(); mOm = null; System.println("#A audioOpusMusic " + mOmRes); return true; }
        return false;`,
  },
  {
    // In MJ Audio's first run, playing the effect again while it played cost
    // 1 ms and the state went to stopped with no new start, and getPosition
    // read 0 one second into the Opus track. For WAV and Opus music: where
    // getPosition is mid-play, and what replaying the same resource does.
    name: "audioReplay",
    timeoutMs: 15000,
    fields: "var mRpI = 0;\n    var mRpPhase = 0;\n    var mRpT = 0;\n    var mRpRes = \"\";\n    var mRpClip = null;\n    var mRpStates = [];",
    start: `mRpI = 0; mRpPhase = 0;
        if (!(Toybox has :Audio) || !(Audio has :Output)) { mRpPhase = -1; return; }
        Audio.Output.registerStateChangeHandler(method(:onRpState));`,
    poll: `if (mRpPhase < 0) { System.println("#A audioReplay noAudio"); return true; }
        var now = System.getTimer();
        if (mRpPhase == 0) {
            if (mRpI >= 2) { return true; }
            mRpClip = Application.loadResource(mRpI == 0 ? Rez.Audios.Music : Rez.Audios.MusicOpus);
            mRpStates = [];
            mRpT = System.getTimer();
            Audio.Output.play(mRpClip, 0);
            mRpRes = "f=" + (mRpI == 0 ? "wav" : "opus") + " play=" + (System.getTimer() - mRpT);
            mRpPhase = 1;
        } else if (mRpPhase == 1 && now - mRpT >= 1500) {
            mRpRes += " pos1500=" + Audio.Output.getPosition() + " state=" + Audio.Output.getState();
            var t0 = System.getTimer();
            Audio.Output.play(mRpClip, 0);
            mRpRes += " replay=" + (System.getTimer() - t0);
            mRpPhase = 2;
        } else if (mRpPhase == 2 && now - mRpT >= 1700) {
            mRpRes += " state200=" + Audio.Output.getState() + " pos200=" + Audio.Output.getPosition();
            mRpPhase = 3;
        } else if (mRpPhase == 3 && now - mRpT >= 2500) {
            mRpRes += " state1000=" + Audio.Output.getState() + " pos1000=" + Audio.Output.getPosition();
            Audio.Output.stop();
            System.println("#A audioReplay " + mRpRes + " states=" + join(mRpStates));
            mRpClip = null;
            mRpI++;
            mRpPhase = 0;
        }
        return false;`,
    methods: "function onRpState(state) as Void { mRpStates.add((System.getTimer() - mRpT) + \":\" + state); }",
  },
  {
    // On firmware 7.22 a warm play cost 5 ms about 200 ms after a clip ended
    // and 16-18 ms 1-2 s after stop(): sweeps the silence before a play, for
    // three clip lengths, then cuts in on a playing clip.
    name: "audioWarm",
    timeoutMs: 90000,
    fields: "var mAwC = 0;\n    var mAwG = 0;\n    var mAwPhase = 0;\n    var mAwT = 0;\n    var mAwEnd = 0;\n    var mAwClip = null;\n    var mAwOther = null;\n    var mAwRes = [];",
    start: `mAwC = 0; mAwG = -1; mAwPhase = 0; mAwEnd = 0; mAwRes = [];
        if (!(Toybox has :Audio) || !(Audio has :Output)) { mAwPhase = -1; return; }
        Audio.Output.registerStateChangeHandler(method(:onAwState));`,
    poll: `if (mAwPhase < 0) { System.println("#A audioWarm noAudio"); return true; }
        var gaps = ${JSON.stringify(WARM_GAPS_MS)};
        var lens = [${WARM_CLIPS.map((c) => Math.round(c.seconds * 1000)).join(", ")}];
        var now = System.getTimer();
        if (mAwC >= lens.size()) { return true; }
        if (mAwClip == null) { mAwClip = Application.loadResource(${`[${WARM_CLIPS.map((c) => `Rez.Audios.${c.id}`).join(", ")}]`}[mAwC]); }
        if (mAwPhase == 0) {
            // mAwG -1 is the clip's first play here, which only starts the sweep.
            if (mAwG >= 0 && (mAwEnd == 0 || now - mAwEnd < gaps[mAwG])) { return false; }
            var gap = mAwG >= 0 ? now - mAwEnd : -1;
            mAwEnd = 0;
            var t0 = System.getTimer();
            Audio.Output.play(mAwClip, 0);
            if (gap >= 0) { mAwRes.add(gap + ":" + (System.getTimer() - t0)); }
            mAwG++;
            if (mAwG >= gaps.size()) { mAwPhase = 1; mAwG = 0; }
        } else if (mAwPhase == 1) {
            // A cut-in starts another clip: replaying the playing one stops it,
            // so the first waits for the sweep's last play to end.
            if (mAwG == 0 && mAwEnd == 0) { return false; }
            if (mAwOther == null) { mAwOther = Application.loadResource(Rez.Audios.Music); }
            Audio.Output.play(mAwClip, 0);
            mAwT = System.getTimer();
            mAwPhase = 2;
        } else if (mAwPhase == 2 && now - mAwT >= lens[mAwC] / 2) {
            var t0 = System.getTimer();
            Audio.Output.play(mAwOther, 0);
            mAwRes.add("cut:" + (System.getTimer() - t0));
            mAwPhase = 1;
            mAwG++;
            if (mAwG >= ${WARM_CUT_INS}) {
                System.println("#A audioWarm clip=" + lens[mAwC] + " plays=" + join(mAwRes));
                mAwRes = [];
                mAwC++;
                mAwG = -1;
                mAwPhase = 0;
                mAwClip = null;
                mAwEnd = 0;
            }
        }
        return false;`,
    methods: "function onAwState(state) as Void { if (state == 0) { mAwEnd = System.getTimer(); } }",
  },
  {
    // WristDoom restarts a repeated sound with stop() then play(same) (e8361b6).
    // Each case plays the 8 s WAV and acts at 1500 ms: a restart plays to
    // 9500 ms, so state8700 tells it from playing on (8000) or stopping. "offset"
    // replays from 3000 ms in, which ends at 6500.
    name: "audioRestart",
    timeoutMs: 70000,
    fields: "var mRsI = 0;\n    var mRsPhase = 0;\n    var mRsT = 0;\n    var mRsNext = 0;\n    var mRsRes = \"\";\n    var mRsA = null;\n    var mRsB = null;\n    var mRsStates = [];",
    start: `mRsI = 0; mRsPhase = 0; mRsNext = 0;
        if (!(Toybox has :Audio) || !(Audio has :Output)) { mRsPhase = -1; return; }
        Audio.Output.registerStateChangeHandler(method(:onRsState));`,
    poll: `if (mRsPhase < 0) { System.println("#A audioRestart noAudio"); return true; }
        var cases = ${JSON.stringify(RESTART_CASES)};
        var now = System.getTimer();
        if (mRsPhase == 0) {
            if (mRsI >= cases.size()) { return true; }
            if (now < mRsNext) { return false; }
            var c = cases[mRsI];
            mRsA = Application.loadResource(c.equals("ended") ? Rez.Audios.Sfx : Rez.Audios.Music);
            mRsB = c.equals("other") ? Application.loadResource(Rez.Audios.Sfx) : c.equals("copy") ? Application.loadResource(Rez.Audios.MusicB) : c.equals("twoLoads") ? Application.loadResource(Rez.Audios.Music) : mRsA;
            mRsStates = [];
            mRsT = System.getTimer();
            Audio.Output.play(mRsA, 0);
            mRsRes = "c=" + c + " sameObj=" + (mRsA == mRsB);
            mRsPhase = 1;
        } else if (mRsPhase == 1 && now - mRsT >= 1500) {
            var c = cases[mRsI];
            var t0 = System.getTimer();
            if (c.equals("stopPlay")) { Audio.Output.stop(); Audio.Output.play(mRsA, 0); }
            else if (c.equals("other")) { Audio.Output.play(mRsB, 0); Audio.Output.play(mRsA, 0); }
            else if (c.equals("offset")) { Audio.Output.play(mRsA, 3000); }
            else { Audio.Output.play(mRsB, 0); }
            mRsRes += " act=" + (System.getTimer() - t0) + " state0=" + Audio.Output.getState();
            mRsPhase = 2;
        } else if (mRsPhase == 2 && now - mRsT >= 1700) {
            mRsRes += " state200=" + Audio.Output.getState();
            mRsPhase = 3;
        } else if (mRsPhase == 3 && now - mRsT >= 2500) {
            mRsRes += " state1000=" + Audio.Output.getState();
            mRsPhase = cases[mRsI].equals("ended") ? 5 : 4;
        } else if (mRsPhase == 4 && now - mRsT >= 8700) {
            mRsRes += " state8700=" + Audio.Output.getState();
            mRsPhase = 5;
        }
        if (mRsPhase == 5) {
            Audio.Output.stop();
            System.println("#A audioRestart " + mRsRes + " states=" + join(mRsStates));
            mRsA = null;
            mRsB = null;
            mRsI++;
            mRsNext = System.getTimer() + 500;
            mRsPhase = 0;
        }
        return false;`,
    methods: "function onRsState(state) as Void { mRsStates.add((System.getTimer() - mRsT) + \":\" + state); }",
  },];
