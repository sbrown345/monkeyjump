import Toybox.Application;
import Toybox.Audio;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

const REV_BANDS = 6;
enum { ENGINE_HOLD, ENGINE_AGAIN, ENGINE_WINDY, ENGINE_WINDY_AGAIN }
// 24 is REV_BANDS * 4. Written as a sum, Garmin's compiler would number the ones after it from 0.
enum { CUE_STALL = 24, CUE_STALL_AGAIN, CUE_GATE, CUE_MISSED, CUE_TOUCH, CUE_CRASH, CUE_SPLASH, CUE_LANDED }

// The watch has crashed after a burst of plays in heavy frames, so starts keep their distance.
const LEAST_GAP_MS = 520;
// How long the engine's clips and the stall warning last, a little less than in art/sounds.ts.
const ENGINE_MS = 4000;
const ALARM_MS = 1500;
// The speaker goes cold after about 2.3 s, and the next sound then holds up a frame.
const WARM_MS = 1700;
// How much longer than its busy time a signal may sound, under the engine's next clip.
const TAIL_MS = 200;
const WINDY = 51.0;
const SOUND_KEY = "sound";

// One clip plays at a time: the engine at six levels of revs, calm or in rushing air, and the signals.
class Sound {
    var on as Boolean = true;
    var playing as Number = -1;
    // Set by a start, which holds up the frame.
    var started as Boolean = false;
    private var mClips as Array<Audio.AudioResource>?;
    private var mSilence as Audio.AudioResource?;
    private var mAt as Number = 0;
    private var mBusyFor as Number = 0;

    function initialize() {
        var saved = Application.Storage.getValue(SOUND_KEY);
        if (saved instanceof Boolean) { on = saved; }
        if (!(Toybox has :Audio) || !(Audio has :Output)) { return; }
        var ids = clips();
        var made = [] as Array<Audio.AudioResource>;
        for (var i = 0; i < ids.size(); i++) { made.add(WatchUi.loadResource(ids[i]) as Audio.AudioResource); }
        mClips = made;
        mSilence = WatchUi.loadResource(Rez.Audios.Silence) as Audio.AudioResource;
    }

    function toggle() as Void {
        on = !on;
        Application.Storage.setValue(SOUND_KEY, on);
        if (on) {
            cue(CUE_GATE, 500);
        } else if (mClips != null) {
            try { Audio.Output.stop(); } catch (e) {}
        }
    }

    // Keeps the speaker warm while no engine runs.
    function idle() as Void {
        if (System.getTimer() - mAt > WARM_MS && mSilence != null) {
            playing = -1;
            mBusyFor = 0;
            start(mSilence as Audio.AudioResource);
        }
    }

    function engine(f as Flight) as Void {
        var past = System.getTimer() - mAt;
        if (past < (mBusyFor > LEAST_GAP_MS ? mBusyFor : LEAST_GAP_MS)) { return; }
        var want;
        if (f.state == IN_AIR && (f.warned || f.stalled)) {
            if (playing == CUE_STALL || playing == CUE_STALL_AGAIN) {
                if (past < ALARM_MS) { return; }
                want = playing == CUE_STALL ? CUE_STALL_AGAIN : CUE_STALL;
            } else {
                want = CUE_STALL;
            }
        } else {
            var band = (f.power * 0.85 + f.speed * 0.022).toNumber();
            if (band >= REV_BANDS) { band = REV_BANDS - 1; }
            var windy = f.speed > WINDY;
            if (playing >= 0 && playing < CUE_STALL && playing % REV_BANDS == band && (playing / REV_BANDS >= ENGINE_WINDY) == windy) {
                if (past < ENGINE_MS) { return; }
                // The watch stops a clip that is started again while it plays, so each has a twin.
                want = playing / REV_BANDS % 2 == 0 ? playing + REV_BANDS : playing - REV_BANDS;
            } else {
                want = (windy ? ENGINE_WINDY : ENGINE_HOLD) * REV_BANDS + band;
            }
        }
        cue(want, 0);
    }

    function cue(which as Number, busy as Number) as Void {
        var clips = mClips;
        if (clips == null) { return; }
        // Wheels that bounce touch down twice, and the watch stops a clip that is started again while it plays.
        if (which == playing && System.getTimer() - mAt < busy + TAIL_MS) { return; }
        playing = which;
        mBusyFor = busy;
        start(clips[which]);
    }

    private function start(clip as Audio.AudioResource) as Void {
        if (!on) { return; }
        started = true;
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
