import Toybox.Application;
import Toybox.Audio;
import Toybox.Lang;
import Toybox.WatchUi;

// The watch plays one sound at a time, so every clip is the whole band already mixed: one with your guitar
// in it for each note you can hit, one without for each you can miss. A tap cuts from clip to clip on the
// attack of a note, which hides the join.
class Speaker {
    private var mIds as Array<ResourceId>;
    private var mClips as Array<Audio.AudioResource?>;
    private var mLoaded as Number = 0;
    private var mHas as Boolean;

    function initialize(ids as Array<ResourceId>) {
        mIds = ids;
        mClips = new Array<Audio.AudioResource?>[ids.size()];
        mHas = (Toybox has :Audio) && (Audio has :Output);
        if (!mHas) { mLoaded = ids.size(); }
    }

    function load(count as Number) as Boolean {
        for (var i = 0; i < count && mLoaded < mIds.size(); i++) {
            mClips[mLoaded] = WatchUi.loadResource(mIds[mLoaded]) as Audio.AudioResource;
            mLoaded++;
        }
        return mLoaded == mIds.size();
    }

    function progress() as Float { return mLoaded.toFloat() / mIds.size(); }

    function play(index as Number) as Void {
        var clip = mClips[index];
        if (!mHas || clip == null) { return; }
        try { Audio.Output.play(clip, 0); } catch (e) { mHas = false; }
    }

    function stop() as Void {
        if (!mHas) { return; }
        try { Audio.Output.stop(); } catch (e) { mHas = false; }
    }
}
