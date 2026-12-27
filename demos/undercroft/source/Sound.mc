import Toybox.Application;
import Toybox.Attention;
import Toybox.Audio;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// The watch's speaker goes cold after about 2.3 s, and the next sound then holds up a frame.
const WARM_MS = 1700;
const SOUND_KEY = "sound";
// Another step may cut the last one short by this much.
const OVERLAP_MS = 90;
// The watch stops a clip that is started again while it plays, so the same one waits this long after its end.
const REPEAT_REST_MS = 50;

// One sound at a time, so the most important one keeps the speaker until it is over.
class Sound {
    var on as Boolean = true;
    private var mClips as Array<Audio.AudioResource>?;
    private var mLast as Number = CUE_NONE;
    private var mAt as Number = 0;

    function initialize() {
        var saved = Application.Storage.getValue(SOUND_KEY);
        if (saved instanceof Boolean) { on = saved; }
        if (!(Toybox has :Audio) || !(Audio has :Output)) { return; }
        var ids = $.clips();
        var clips = [] as Array<Audio.AudioResource>;
        for (var i = 0; i < ids.size(); i++) { clips.add(WatchUi.loadResource(ids[i]) as Audio.AudioResource); }
        mClips = clips;
    }

    function toggle() as Void {
        on = !on;
        Application.Storage.setValue(SOUND_KEY, on);
        play(CUE_KEY);
    }

    // Called every frame, with what happened in it.
    function step(cue as Number) as Void {
        if (cue != CUE_NONE) {
            play(cue);
        } else if (System.getTimer() - mAt > WARM_MS) {
            play(CUE_SILENCE);
        }
    }

    function play(cue as Number) as Void {
        var clips = mClips;
        var now = System.getTimer();
        if (!on || clips == null || (cue <= mLast && now - mAt < CUE_MS[mLast] + (cue == mLast ? REPEAT_REST_MS : -OVERLAP_MS))) { return; }
        mLast = cue == CUE_SILENCE ? CUE_NONE : cue;
        try {
            Audio.Output.play(clips[cue], 0);
            // A cold speaker holds up the start of the clip, so its time counts from here.
            mAt = System.getTimer();
        } catch (e) {
            mClips = null;
        }
    }

    function beat(strength as Number) as Void {
        if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(strength, 60)] as Array<Attention.VibeProfile>); }
    }
}
