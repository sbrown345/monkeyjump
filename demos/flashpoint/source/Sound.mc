import Toybox.Application;
import Toybox.Audio;
import Toybox.Lang;

const SOUND_SHOT = 1;
const SOUND_BOOM = 2;
const SOUND_MEGA = 3;

const KEEP_WARM_MS = 1500;

// Playing the clip that is already playing stops it on the fenix 9 Pro (profile facts.audioReplayStops),
// so shots and booms each alternate between two clips.
class Sound {
    private var mShots as Array<Audio.AudioResource> = [];
    private var mBooms as Array<Audio.AudioResource> = [];
    private var mMega as Audio.AudioResource?;
    private var mFlip as Number = 0;
    private var mRank as Number = 0;
    private var mSilence as Audio.AudioResource?;
    private var mBusyMs as Number = 0;
    private var mQuietMs as Number = 0;

    function initialize() {
        if (!(Toybox has :Audio) || !(Audio has :Output)) { return; }
        mShots = [clip(Rez.Audios.SfxBurstA), clip(Rez.Audios.SfxBurstB)];
        mBooms = [clip(Rez.Audios.SfxBoomA), clip(Rez.Audios.SfxBoomB)];
        mMega = clip(Rez.Audios.SfxMega);
        mSilence = clip(Rez.Audios.SfxSilence);
        keepWarm();
    }

    private function clip(id as ResourceId) as Audio.AudioResource {
        return Application.loadResource(id) as Audio.AudioResource;
    }

    function tick(ms as Number) as Void {
        if (mBusyMs > 0) { mBusyMs -= ms; }
        mQuietMs += ms;
        if (mQuietMs > KEEP_WARM_MS) { keepWarm(); }
    }

    // Starting a sound after a silence longer than facts.audioColdAfterMs stops the app for
    // Audio.play.first. The first of these runs while the loading bar is up.
    private function keepWarm() as Void {
        mQuietMs = 0;
        var silence = mSilence;
        if (silence != null && mMega != null) { start(silence); }
    }

    private function start(clip as Audio.AudioResource) as Void {
        try {
            Audio.Output.play(clip, 0);
        } catch (e) {
            mMega = null;
        }
    }

    function play(rank as Number) as Void {
        var mega = mMega;
        if (mega == null || (mBusyMs > 0 && rank <= mRank)) { return; }
        mFlip = 1 - mFlip;
        mRank = rank;
        mBusyMs = rank == SOUND_SHOT ? 330 : rank == SOUND_BOOM ? 420 : 1200;
        mQuietMs = 0;
        start(rank == SOUND_SHOT ? mShots[mFlip] : rank == SOUND_BOOM ? mBooms[mFlip] : mega);
    }

    function stop() as Void {
        if (mMega == null) { return; }
        try {
            Audio.Output.stop();
        } catch (e) {
            mMega = null;
        }
    }
}
