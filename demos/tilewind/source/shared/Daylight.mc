import Toybox.Lang;
import Toybox.WatchUi;

const DAY_MS = 240000;
const SKIP_HOURS = 8;
const SKIP_SPEED = 12;
const MORNING = 7;

class Daylight {
    var palette as Array<Number>;
    var stamp as Number = 0;
    var ink as Number = 0;
    var light as Number = 0xFFFFFF;
    var hour as Float = MORNING.toFloat();
    private var mTables as Array<Array<Number>>;
    private var mInk as Array<Number>;
    private var mLight as Array<Number>;
    private var mSkip as Float = 0.0;
    private var mClock as Number = 0;
    private var mCycleMs as Number;
    private var mBeat as Number = 0;

    // The colours that move take a step every cycleMs.
    function initialize(cycleMs as Number) {
        mCycleMs = cycleMs;
        var book = WatchUi.loadResource(Rez.JsonData.Hours) as Dictionary;
        mTables = book["tables"] as Array<Array<Number>>;
        mInk = book["ink"] as Array<Number>;
        mLight = book["light"] as Array<Number>;
        palette = mTables[0];
        mix();
    }

    function skip(way as Number) as Void {
        mSkip += way * SKIP_HOURS;
    }

    function advance(ms as Number) as Void {
        var move = ms * HOURS.toFloat() / DAY_MS;
        if (mSkip != 0.0) {
            var glide = ms * SKIP_SPEED / 1000.0;
            if (glide > mSkip.abs()) { glide = mSkip.abs(); }
            if (mSkip < 0) { glide = -glide; }
            mSkip -= glide;
            move += glide;
        }
        hour += move;
        if (hour >= HOURS) { hour -= HOURS; }
        if (hour < 0) { hour += HOURS; }
        mClock += ms;
        if (mClock < mCycleMs) { return; }
        mClock = mClock % mCycleMs;
        mBeat++;
        mix();
    }

    private function mix() as Void {
        var h = hour.toNumber() % HOURS;
        var table = mTables[h];
        var out = table.slice(null, null);
        for (var c = 0; c < PALETTE_CYCLES.size(); c++) {
            var first = PALETTE_CYCLES[c][0];
            var length = PALETTE_CYCLES[c][1];
            var turn = length - mBeat % length;
            for (var k = 0; k < length; k++) {
                out[first + k] = table[first + (k + turn) % length];
            }
        }
        palette = out;
        ink = mInk[h];
        light = mLight[h];
        stamp++;
    }
}
