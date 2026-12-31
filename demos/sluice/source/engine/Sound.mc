import Toybox.Application;
import Toybox.Audio;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// Quieter news first: of two in one frame the later one is heard.
enum { CUE_NONE = -1, CUE_EMPTY, CUE_DOOR, CUE_SPIT, CUE_SHOT, CUE_PAIN, CUE_LOCKED, CUE_SWAP, CUE_PICKUP, CUE_KILL, CUE_HURT, CUE_ROCKETS, CUE_KEY, CUE_POWER, CUE_LAUNCH, CUE_BOOM, CUE_CLEAR, CUE_DEAD, CUE_MORE }

// How long each clip lasts. The watch stops a clip that is started again while it plays, so the same one waits for its end and a little more.
const CUE_MS = [90, 600, 280, 260, 200, 300, 240, 240, 500, 240, 420, 550, 1000, 750, 1000, 1100, 1100] as Array<Number>;
const REPEAT_REST_MS = 50;
const CUE_HOLD_MS = 140;
// The watch's speaker goes cold after about 2.3 s, and the next sound then holds up a frame. A long silence keeps it warm,
// and one that starts this soon after the last sound costs a third of a later one. Started while it still plays, it would stop.
const SILENCE_MS = 10000;
const GAP_MS = 100;
const LONGEST_CUE_MS = 1100;
const SOUND_KEY = "sound";

class Sound {
    var on as Boolean = true;
    private var mClips as Array<Audio.AudioResource>?;
    private var mSilence as Audio.AudioResource?;
    private var mQuiet as ResourceId = Rez.Audios.Silence;
    private var mLast as Number = CUE_NONE;
    private var mAt as Number = 0;
    private var mQuietAt as Number = 0;
    // The watch plays one sound at a time. Until then that is speech, which only the player's end cuts off.
    private var mSpeaksUntil as Number = 0;

    function initialize() {
        var saved = Application.Storage.getValue(SOUND_KEY);
        if (saved instanceof Boolean) { on = saved; }
        if (!(Toybox has :Audio) || !(Audio has :Output)) { return; }
        var ids = [
            Rez.Audios.Empty, Rez.Audios.Door, Rez.Audios.Spit, Rez.Audios.Shot, Rez.Audios.Pain, Rez.Audios.Locked, Rez.Audios.Swap,
            Rez.Audios.Pickup, Rez.Audios.Kill, Rez.Audios.Hurt, Rez.Audios.Rockets, Rez.Audios.Key, Rez.Audios.Power, Rez.Audios.Launch, Rez.Audios.Boom, Rez.Audios.Clear, Rez.Audios.Dead
        ] as Array<ResourceId>;
        ids.addAll(moreCues());
        var clips = [] as Array<Audio.AudioResource>;
        for (var i = 0; i < ids.size(); i++) { clips.add(WatchUi.loadResource(ids[i]) as Audio.AudioResource); }
        mClips = clips;
        mSilence = WatchUi.loadResource(Rez.Audios.Silence) as Audio.AudioResource;
    }

    protected function plays() as Boolean {
        return mClips != null;
    }

    function toggle() as Void {
        on = !on;
        if (!on && mClips != null) { Audio.Output.stop(); }
        Application.Storage.setValue(SOUND_KEY, on);
        play(CUE_PICKUP);
    }

    // Called every frame, with what happened in it.
    function step(cue as Number) as Void {
        if (cue != CUE_NONE) {
            play(cue);
        } else if (System.getTimer() > mQuietAt && mSilence != null) {
            mLast = CUE_NONE;
            start(mSilence as Audio.AudioResource, quietLasts());
        }
    }

    // What plays between sounds, until this is called again.
    function quiet(bed as ResourceId) as Void {
        // Starting the clip that plays would stop it.
        if (mClips == null || bed.equals(mQuiet)) { return; }
        mQuiet = bed;
        mSilence = WatchUi.loadResource(bed) as Audio.AudioResource;
        if (mLast == CUE_NONE && System.getTimer() >= mSpeaksUntil) { mQuietAt = 0; }
    }

    protected function quietLasts() as Number {
        return SILENCE_MS;
    }

    protected function clip(cue as Number) as Audio.AudioResource {
        return (mClips as Array<Audio.AudioResource>)[cue];
    }

    protected function lasts(cue as Number) as Number {
        return LONGEST_CUE_MS;
    }

    function play(cue as Number) as Void {
        var clips = mClips;
        if (clips == null || System.getTimer() < mSpeaksUntil && cue != CUE_DEAD || (cue < mLast && System.getTimer() - mAt < CUE_HOLD_MS)) { return; }
        if (cue == mLast && System.getTimer() - mAt < REPEAT_REST_MS + (cue < CUE_MS.size() ? CUE_MS[cue] : lasts(cue))) { return; }
        mLast = cue;
        start(clip(cue), lasts(cue));
    }

    function speak(line as ResourceId, lasts as Number) as Void {
        if (mClips == null || !on) { return; }
        start(WatchUi.loadResource(line) as Audio.AudioResource, lasts);
        mSpeaksUntil = mAt + lasts;
    }

    private function start(clip as Audio.AudioResource, lasts as Number) as Void {
        if (!on) { return; }
        try {
            Audio.Output.play(clip, 0);
        } catch (e) {
            mClips = null;
            mSilence = null;
        }
        // Only now, as a cold speaker holds up play() for longer than GAP_MS, and the clip ends that much later.
        mAt = System.getTimer();
        mQuietAt = mAt + lasts + GAP_MS;
    }
}
