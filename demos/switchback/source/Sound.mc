import Toybox.Application;
import Toybox.Audio;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

enum { ENGINE_RISE, ENGINE_HOLD, ENGINE_FALL, ENGINE_SKID, ENGINE_AGAIN }
// The clips with wind follow, for the top two bands, and those of something close going by.
enum { WIND_RISE = REV_BANDS * 5, WIND_HOLD = REV_BANDS * 5 + 2, WIND_AGAIN = REV_BANDS * 5 + 4, WHOOSH = REV_BANDS * 5 + 6 }
// 38 is REV_BANDS * 5 + 8. Written as a sum, Garmin's compiler would number the ones after it from 0.
enum { CUE_COUNT = 38, CUE_GO, CUE_CRASH, CUE_LAP, CUE_END }

const REV_BANDS = 6;
// The watch has crashed after a burst of plays in heavy frames, so starts keep their distance.
const LEAST_GAP_MS = 520;
const ENGINE_MS = 1300;
const CLIP_MS = 1500;
const CUE_MS = 430;
const WHOOSH_MS = 670;
// The speaker goes cold after about 2.3 s, and the next sound then holds up a frame.
const WARM_MS = 1700;
// Metres a second from which the wind is heard.
const WINDY = 30.0;
const WHOOSH_FROM = 22.0;
const SOUND_KEY = "sound";

// One clip plays at a time. The engine is short clips at six levels of revs, rising, steady (two of each), falling or with squealing tyres, changed as the car does.
class Sound {
    var on as Boolean = true;
    var playing as Number = -1;
    private var mClips as Array<Audio.AudioResource>?;
    private var mSilence as Audio.AudioResource?;
    private var mAt as Number = 0;
    // The engine clip that plays: its ENGINE_ or -1, and its band of revs.
    private var mKind as Number = -1;
    private var mBand as Number = 0;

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
            mKind = -1;
            start(mSilence as Audio.AudioResource);
        }
    }

    // Something close goes by.
    function whoosh(car as Car) as Void {
        var band = (car.revs * REV_BANDS / REDLINE).toNumber();
        if (car.speed < WHOOSH_FROM || band < REV_BANDS - 2 || System.getTimer() - mAt < (playing >= WHOOSH ? WHOOSH_MS : LEAST_GAP_MS)) { return; }
        cue(WHOOSH + (band >= REV_BANDS - 1 ? 1 : 0));
    }

    function engine(car as Car, gas as Boolean) as Void {
        var past = System.getTimer() - mAt;
        if (past < (playing >= WHOOSH ? CUE_MS : LEAST_GAP_MS)) { return; }
        var band = (car.revs * REV_BANDS / REDLINE).toNumber();
        if (band >= REV_BANDS) { band = REV_BANDS - 1; }
        var kind = car.speed > 7 && (car.frontUse.abs() > 0.88 || car.rearUse.abs() > 0.94 || (!gas && car.pull < -7.5)) ? ENGINE_SKID
            : !gas || car.shifting > 0 ? ENGINE_FALL : car.pull > 1.0 ? ENGINE_RISE : ENGINE_HOLD;
        var was = mBand;
        var running = mKind == ENGINE_AGAIN ? ENGINE_HOLD : mKind;
        // A rising clip climbs a band by itself.
        if (past < ENGINE_MS && kind == running && (band == was || (kind == ENGINE_RISE && band == was + 1))) { return; }
        // The watch stops a clip that is started again while it plays, so a steady engine has two of each.
        if (kind == mKind && band == was && past < CLIP_MS) {
            if (kind == ENGINE_SKID) { return; }
            kind = kind == ENGINE_HOLD ? ENGINE_AGAIN : ENGINE_HOLD;
        }
        var clip = kind * REV_BANDS + band;
        if (car.speed > WINDY && band >= REV_BANDS - 2 && kind != ENGINE_FALL && kind != ENGINE_SKID) {
            clip = (kind == ENGINE_RISE ? WIND_RISE : kind == ENGINE_HOLD ? WIND_HOLD : WIND_AGAIN) + band - (REV_BANDS - 2);
        }
        cue(clip);
        mKind = kind;
        mBand = band;
    }

    // Cars that go on rubbing sound again before the speaker goes cold.
    function crash() as Void {
        if (playing != CUE_CRASH || System.getTimer() - mAt > WARM_MS) { cue(CUE_CRASH); }
    }

    function cue(which as Number) as Void {
        var clips = mClips;
        if (clips == null) { return; }
        playing = which;
        mKind = -1;
        start(clips[which]);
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
