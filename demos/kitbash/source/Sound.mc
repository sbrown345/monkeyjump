import Toybox.Application;
import Toybox.Attention;
import Toybox.Audio;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// Quieter news first: of two in one frame the later one is heard.
enum { CUE_NONE = -1, CUE_EMPTY, CUE_DOOR, CUE_SPIT, CUE_SHOT, CUE_PAIN, CUE_LOCKED, CUE_SWAP, CUE_PICKUP, CUE_KILL, CUE_HURT, CUE_ROCKETS, CUE_KEY, CUE_POWER, CUE_LAUNCH, CUE_BOOM, CUE_CLEAR, CUE_DEAD }

// How long each lasts, as in art/sounds.ts.
const CUE_MS = [90, 600, 280, 260, 200, 300, 240, 240, 500, 240, 420, 550, 1000, 750, 1000, 1100, 1100] as Array<Number>;

const CUE_HOLD_MS = 140;
// The watch stops a clip that is started again while it plays, so the same one waits this long after its end.
const REPEAT_REST_MS = 50;
// The watch's speaker goes cold after about 2.3 s, and the next sound then holds up a frame.
const WARM_MS = 1700;
const SOUND_KEY = "sound";

(:roomy)
class Sound {
    var on as Boolean = true;
    private var mClips as Array<Audio.AudioResource>?;
    private var mSilence as Audio.AudioResource?;
    private var mLast as Number = CUE_NONE;
    private var mAt as Number = 0;

    function initialize() {
        var saved = Application.Storage.getValue(SOUND_KEY);
        if (saved instanceof Boolean) { on = saved; }
        if (!(Toybox has :Audio) || !(Audio has :Output)) { return; }
        var ids = [
            Rez.Audios.Empty, Rez.Audios.Door, Rez.Audios.Spit, Rez.Audios.Shot, Rez.Audios.Pain, Rez.Audios.Locked, Rez.Audios.Swap,
            Rez.Audios.Pickup, Rez.Audios.Kill, Rez.Audios.Hurt, Rez.Audios.Rockets, Rez.Audios.Key, Rez.Audios.Power, Rez.Audios.Launch, Rez.Audios.Boom, Rez.Audios.Clear, Rez.Audios.Dead
        ] as Array<ResourceId>;
        var clips = [] as Array<Audio.AudioResource>;
        for (var i = 0; i < ids.size(); i++) { clips.add(WatchUi.loadResource(ids[i]) as Audio.AudioResource); }
        mClips = clips;
        mSilence = WatchUi.loadResource(Rez.Audios.Silence) as Audio.AudioResource;
    }

    function toggle() as Void {
        on = !on;
        Application.Storage.setValue(SOUND_KEY, on);
        play(CUE_PICKUP);
    }

    // Called every frame, with what happened in it.
    function step(cue as Number) as Void {
        if (cue != CUE_NONE) {
            play(cue);
        } else if (System.getTimer() - mAt > WARM_MS && mSilence != null) {
            mLast = CUE_NONE;
            start(mSilence as Audio.AudioResource);
        }
    }

    function play(cue as Number) as Void {
        var clips = mClips;
        if (clips == null || (cue <= mLast && System.getTimer() - mAt < (cue == mLast ? CUE_MS[cue] + REPEAT_REST_MS : CUE_HOLD_MS))) { return; }
        mLast = cue;
        start(clips[cue]);
    }

    private function start(clip as Audio.AudioResource) as Void {
        if (!on) { return; }
        try {
            Audio.Output.play(clip, 0);
            // A cold speaker holds up the start of the clip, so its time counts from here.
            mAt = System.getTimer();
        } catch (e) {
            mClips = null;
            mSilence = null;
        }
    }
}

// For a watch without a speaker: a beep for what matters most, and none until the player asks.
(:tight)
class Sound {
    var on as Boolean = false;

    function initialize() {}

    function toggle() as Void {
        on = !on;
        step(CUE_PICKUP);
    }

    function step(cue as Number) as Void {
        if (!on || !(Attention has :playTone)) { return; }
        if (cue == CUE_SHOT || cue == CUE_DOOR || cue == CUE_LAUNCH) {
            Attention.playTone(Attention.TONE_KEY);
        } else if (cue == CUE_HURT || cue == CUE_LOCKED || cue == CUE_DEAD) {
            Attention.playTone(Attention.TONE_ALERT_LO);
        } else if (cue == CUE_PICKUP || cue == CUE_KEY || cue == CUE_ROCKETS || cue == CUE_CLEAR) {
            Attention.playTone(Attention.TONE_ALERT_HI);
        }
    }
}
