import Toybox.Application;
import Toybox.Audio;
import Toybox.Lang;
import Toybox.System;

const S_NONE = -1;
const S_SWING = 0;
const S_SHOT = 1;
const S_DOOR = 2;
const S_KILL = 3;
const S_PICKUP = 4;
const S_HURT = 5;

const SOUND_MS = [160, 200, 600, 340, 260, 220];
const SOUND_HOLD_MS = 150;
const SOUND_WARM_MS = 1700;
const SOUND_KEY = "sound";

class Sound {
    var mOn = true;
    var mClips = null;
    var mShotB;
    var mSilence;
    var mFlip = false;
    var mLast = S_NONE;
    var mAt = 0;

    function initialize() {
        var saved = Application.Storage.getValue(SOUND_KEY);
        if (saved != null) { mOn = saved; }
        if (!(Toybox has :Audio) || !(Audio has :Output)) { return; }
        mShotB = Application.loadResource(Rez.Audios.ShotB);
        mSilence = Application.loadResource(Rez.Audios.Silence);
        mClips = [
            Application.loadResource(Rez.Audios.Swing), Application.loadResource(Rez.Audios.ShotA),
            Application.loadResource(Rez.Audios.Door), Application.loadResource(Rez.Audios.Kill),
            Application.loadResource(Rez.Audios.Pickup), Application.loadResource(Rez.Audios.Hurt)
        ];
    }

    function toggle() {
        mOn = !mOn;
        Application.Storage.setValue(SOUND_KEY, mOn);
        if (mOn) { play(S_PICKUP); }
    }

    function keepWarm() {
        mLast = S_NONE;
        start(mSilence);
    }

    function step(cue) {
        if (cue != S_NONE) { play(cue); }
        else if (System.getTimer() - mAt > SOUND_WARM_MS) { keepWarm(); }
    }

    function play(cue) {
        var ago = System.getTimer() - mAt;
        if (cue < mLast && ago < SOUND_HOLD_MS) { return; }
        if (cue == S_SHOT) { mFlip = !mFlip; }
        else if (cue == mLast && ago < SOUND_MS[cue]) { return; }
        if (mClips == null) { return; }
        mLast = cue;
        start(cue == S_SHOT && mFlip ? mShotB : mClips[cue]);
    }

    function start(clip) {
        if (!mOn || mClips == null) { return; }
        mAt = System.getTimer();
        try { Audio.Output.play(clip, 0); } catch (e) { mClips = null; }
    }
}
