import Toybox.Application;
import Toybox.Audio;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

enum { ENGINE_RISE, ENGINE_HOLD, ENGINE_FALL, ENGINE_SKID, ENGINE_AGAIN }
enum { CUE_COUNT = REV_BANDS * 5, CUE_GO, CUE_CRASH, CUE_LAP, CUE_END }

const REV_BANDS = 6;
// The watch has crashed after a burst of plays in heavy frames, so starts keep their distance.
const LEAST_GAP_MS = 520;
const ENGINE_MS = 1300;
const CLIP_MS = 1500;
const CUE_MS = 430;
// The speaker goes cold after about 2.3 s, and the next sound then holds up a frame.
const WARM_MS = 1700;
const SOUND_KEY = "sound";

// One clip plays at a time. The engine is short clips at six levels of revs, rising, steady (two of each), falling or with squealing tyres, changed as the car does.
class Sound {
    var on as Boolean = true;
    var playing as Number = -1;
    private var mClips as Array<Audio.AudioResource>?;
    private var mSilence as Audio.AudioResource?;
    private var mAt as Number = 0;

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
            cue(CUE_LAP);
        } else if (mClips != null) {
            try { Audio.Output.stop(); } catch (e) {}
        }
    }

    // Keeps the speaker warm while no engine runs.
    function idle() as Void {
        if (System.getTimer() - mAt > WARM_MS && mSilence != null) {
            playing = -1;
            start(mSilence as Audio.AudioResource);
        }
    }

    function engine(car as Car, gas as Boolean) as Void {
        var past = System.getTimer() - mAt;
        if (past < (playing >= CUE_COUNT ? CUE_MS : LEAST_GAP_MS)) { return; }
        var band = (car.revs * REV_BANDS / REDLINE).toNumber();
        if (band >= REV_BANDS) { band = REV_BANDS - 1; }
        var kind = car.speed > 7 && (car.frontUse.abs() > 0.88 || car.rearUse.abs() > 0.94 || (!gas && car.pull < -7.5)) ? ENGINE_SKID
            : !gas || car.shifting > 0 ? ENGINE_FALL : car.pull > 1.0 ? ENGINE_RISE : ENGINE_HOLD;
        var was = playing % REV_BANDS;
        var running = playing / REV_BANDS;
        if (running == ENGINE_AGAIN) { running = ENGINE_HOLD; }
        // A rising clip climbs a band by itself.
        if (past < ENGINE_MS && playing >= 0 && kind == running && (band == was || (kind == ENGINE_RISE && band == was + 1))) { return; }
        var want = kind * REV_BANDS + band;
        // The watch stops a clip that is started again while it plays, so a steady engine has two of each.
        if (want == playing && past < CLIP_MS) {
            if (kind == ENGINE_SKID) { return; }
            want = (kind == ENGINE_HOLD ? ENGINE_AGAIN : ENGINE_HOLD) * REV_BANDS + band;
        }
        cue(want);
    }

    // Cars that go on rubbing sound again before the speaker goes cold.
    function crash() as Void {
        if (playing != CUE_CRASH || System.getTimer() - mAt > WARM_MS) { cue(CUE_CRASH); }
    }

    function cue(which as Number) as Void {
        var clips = mClips;
        if (clips == null) { return; }
        playing = which;
        start(clips[which]);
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
