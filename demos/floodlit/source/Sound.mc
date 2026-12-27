import Toybox.Application;
import Toybox.Audio;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// The watch has crashed after a burst of plays in heavy frames, so starts keep their distance.
const LEAST_GAP_MS = 520;
// The speaker goes cold after about 2.3 s, and the next sound then holds up a frame.
const WARM_MS = 1700;
// Longer than the clips, as the watch stops one that is started again while it plays.
const CROWD_MS = 1850;
const CHEER_MS = 2900;
const SOUND_KEY = "sound";

// One clip plays at a time. A clip of running is three foot falls at the pace of the taps, over the crowd, begun on a step.
class Sound {
    var on as Boolean = true;
    private var mSteps as Array<Audio.AudioResource> = [] as Array<Audio.AudioResource>;
    private var mGun as Audio.AudioResource?;
    private var mCheer as Audio.AudioResource?;
    private var mCrowd as Audio.AudioResource?;
    private var mSilence as Audio.AudioResource?;
    private var mAt as Number = 0;
    private var mGapMs as Number = 0;
    private var mTurn as Number = 0;

    function initialize() {
        var saved = Application.Storage.getValue(SOUND_KEY);
        if (saved instanceof Boolean) { on = saved; }
        if (!(Toybox has :Audio) || !(Audio has :Output)) { return; }
        // By pace, then two of each, as the watch stops a clip that is started again while it plays. The later half has a louder crowd.
        var ids = [Rez.Audios.Steps0, Rez.Audios.Steps1, Rez.Audios.Steps2, Rez.Audios.Steps3, Rez.Audios.Steps4, Rez.Audios.Steps5, Rez.Audios.Steps6, Rez.Audios.Steps7,
            Rez.Audios.Steps8, Rez.Audios.Steps9, Rez.Audios.Steps10, Rez.Audios.Steps11, Rez.Audios.Steps12, Rez.Audios.Steps13, Rez.Audios.Steps14, Rez.Audios.Steps15] as Array<ResourceId>;
        for (var i = 0; i < ids.size(); i++) { mSteps.add(clip(ids[i])); }
        mGun = clip(Rez.Audios.Gun);
        mCheer = clip(Rez.Audios.Cheer);
        mCrowd = clip(Rez.Audios.Crowd);
        mSilence = clip(Rez.Audios.Silence);
    }

    private function clip(id as ResourceId) as Audio.AudioResource {
        return WatchUi.loadResource(id) as Audio.AudioResource;
    }

    function toggle() as Void {
        on = !on;
        Application.Storage.setValue(SOUND_KEY, on);
        if (!on) {
            try { Audio.Output.stop(); } catch (e) {}
        }
    }

    function gun() as Void {
        start(mGun, LEAST_GAP_MS);
    }

    function cheer() as Void {
        start(mCheer, CHEER_MS);
    }

    function step(own as Stride) as Void {
        if (System.getTimer() - mAt < mGapMs || own.steps < 2) { return; }
        var pace = own.ratio * Stride.paceAt(own.at);
        var kind = pace < 3.9 ? 0 : pace < 4.9 ? 1 : pace < 6 ? 2 : 3;
        mTurn = 1 - mTurn;
        if (mSteps.size() > 0) { start(mSteps[(own.at > 55 ? 8 : 0) + 2 * kind + mTurn], LEAST_GAP_MS); }
    }

    // Keeps the speaker warm for the gun, with the crowd's murmur after a race.
    function wait(crowd as Boolean) as Void {
        if (System.getTimer() - mAt > (crowd && mGapMs > LEAST_GAP_MS ? mGapMs : WARM_MS)) { start(crowd ? mCrowd : mSilence, crowd ? CROWD_MS : WARM_MS); }
    }

    private function start(clip as Audio.AudioResource?, gap as Number) as Void {
        if (!on || clip == null) { return; }
        mGapMs = gap;
        try {
            Audio.Output.play(clip, 0);
            // A cold speaker holds up the start of the clip, so its time counts from here.
            mAt = System.getTimer();
        } catch (e) {
            on = false;
        }
    }
}
