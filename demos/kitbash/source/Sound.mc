import Toybox.Application;
import Toybox.Audio;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// Quieter news first: of two in one frame the later one is heard.
enum { CUE_NONE = -1, CUE_EMPTY, CUE_DOOR, CUE_SPIT, CUE_SHOT, CUE_PAIN, CUE_LOCKED, CUE_SWAP, CUE_PICKUP, CUE_KILL, CUE_HURT, CUE_ROCKETS, CUE_KEY, CUE_POWER, CUE_LAUNCH, CUE_BOOM, CUE_CLEAR, CUE_DEAD }

const CUE_HOLD_MS = 140;
// The watch's speaker goes cold after about 2.3 s, and the next sound then holds up a frame.
const WARM_MS = 1700;
const SOUND_KEY = "sound";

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
        if (clips == null || (cue < mLast && System.getTimer() - mAt < CUE_HOLD_MS)) { return; }
        mLast = cue;
        start(clips[cue]);
    }

    private function start(clip as Audio.AudioResource) as Void {
        if (!on) { return; }
        mAt = System.getTimer();
        try {
            Audio.Output.play(clip, 0);
        } catch (e) {
            mClips = null;
            mSilence = null;
        }
    }
}
