import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

typedef Picture as Graphics.BufferedBitmap;

const STRIP = 4;
const BAKED_RACE_TURN = 99.0;

// The modelled runners, copied out of their strips into a buffer for each picture.
class Cast {
    // By lane: the pictures of a stride at speed, those of the drive out of the blocks, on the marks, and set.
    var pictures as Array<Array<Picture>> = [] as Array<Array<Picture>>;
    // Width, height, and where in the picture the ground under the hips is.
    var boxes as Array<Array<Array<Number>>> = [] as Array<Array<Array<Number>>>;
    var startSin as Float = Math.sin(Math.toRadians(START_TURN)).toFloat();
    var raceSin as Float = Math.sin(Math.toRadians(BAKED_RACE_TURN)).toFloat();
    // The player at the end of a race: glad, then worn out. Loaded only when wanted.
    var after as Array<Picture> = [] as Array<Picture>;
    var afterBoxes as Array<Array<Number>>;
    private var mRuns as Array<Number> = [] as Array<Number>;
    private var mDrives as Array<Number> = [] as Array<Number>;
    private var mStrips as Array<ResourceId> = strips();
    private var mDone as Number = 0;

    function initialize() {
        var table = Application.loadResource(Rez.JsonData.cast) as Array<Dictionary>;
        for (var i = 0; i < RUNNERS; i++) {
            boxes.add(table[i]["boxes"] as Array<Array<Number>>);
            mRuns.add(table[i]["run"] as Number);
            mDrives.add(table[i]["drive"] as Number);
            pictures.add([] as Array<Picture>);
        }
        afterBoxes = table[RUNNERS]["boxes"] as Array<Array<Number>>;
    }

    function count() as Number {
        return mStrips.size();
    }

    function done() as Number {
        return mDone;
    }

    // Which picture shows a runner so far through a gait, 0 to 1.
    function at(lane as Number, kind as Number, part as Float) as Number {
        var runs = mRuns[lane];
        if (kind == GAIT_RUN) { return (part * runs).toNumber() % runs; }
        var drives = mDrives[lane];
        return kind == GAIT_DRIVE ? runs + (part * drives).toNumber() % drives : runs + drives + (kind == GAIT_SET ? 1 : 0);
    }

    // How many pictures a stride has.
    function many(lane as Number, kind as Number) as Number {
        return kind == GAIT_RUN ? mRuns[lane] : mDrives[lane];
    }

    // Copies one strip a call. True once all are there.
    function load() as Boolean {
        if (mDone >= mStrips.size()) { return true; }
        var lane = 0;
        while (pictures[lane].size() == boxes[lane].size()) { lane++; }
        copy(mStrips[mDone], pictures[lane], boxes[lane], 0);
        mDone++;
        return false;
    }

    private function copy(id as ResourceId, to as Array<Picture>, sizes as Array<Array<Number>>, first as Number) as Void {
        var strip = WatchUi.loadResource(id) as WatchUi.BitmapResource;
        var x = 0;
        for (var i = 0; i < STRIP && first + to.size() < sizes.size(); i++) {
            var box = sizes[first + to.size()];
            to.add(Stadium.cut(strip, x, box[0], box[1]));
            x += box[0];
        }
    }

    // Loads the end of the race a strip a call. How many pictures there are to show.
    function ending(glad as Boolean) as Number {
        var half = afterBoxes.size() / 2;
        if (after.size() < half) { copy(afterStrips()[(glad ? 0 : half / STRIP) + after.size() / STRIP], after, afterBoxes, glad ? 0 : half); }
        return after.size();
    }

    function forget() as Void {
        after = [] as Array<Picture>;
    }
}
