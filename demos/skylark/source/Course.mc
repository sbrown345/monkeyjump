import Toybox.Lang;
import Toybox.Math;

// Metres outside its ring at which a gate still counts, as a finger can't fly to a metre.
const GATE_ROUND = 8.0;
// Metres past a gate, and to its side, at which it counts as missed.
const PAST = 25.0;
const BESIDE = 260.0;
const GATE_POINTS = 50;
const LANDING_POINTS = 5;

enum { NOTHING, GATE_TAKEN, GATE_MISSED, LANDED, TOUCHED }

// The round of gates, and what the flight has earned.
class Course {
    // East, north, up, the way through and half the width: metres and radians.
    var gates as Array<Array<Float> > = [
        [1800.0, 1590.0, 55.0, 0.72, 14.0],
        [2478.0, 2010.0, 17.0, 0.78, 9.0],
        [2990.0, 2470.0, 22.0, 0.80, 14.0],
        [3270.0, 2960.0, 60.0, -0.55, 14.0],
        [2640.0, 2790.0, 125.0, -1.30, 14.0],
        [2230.0, 3050.0, 215.0, -1.05, 14.0],
        [1600.0, 3310.0, 262.0, -1.55, 14.0],
        [1070.0, 3030.0, 312.0, -2.75, 14.0],
        [1100.0, 2490.0, 200.0, 2.95, 14.0],
        [1010.0, 1780.0, 75.0, -2.75, 14.0]
    ] as Array<Array<Float> >;
    var next as Number = 0;
    var taken as Number = 0;
    var started as Float = 0.0;
    var ms as Number = 0;
    // The last landing: marks out of 100, metres a second downwards, degrees off straight, and metres off the middle.
    var marks as Number = 0;
    var sink as Float = 0.0;
    var askew as Number = 0;
    var aside as Number = 0;
    var onRunway as Boolean = false;
    var landed as Boolean = false;
    private var mBefore as Float = 0.0;
    private var mX as Float = 0.0;
    private var mY as Float = 0.0;

    function restart() as Void {
        next = 0;
        taken = 0;
        landed = false;
        marks = 0;
        ms = 0;
        mBefore = 0.0;
    }

    function done() as Boolean {
        return next >= gates.size();
    }

    function score() as Number {
        return taken * GATE_POINTS + marks * LANDING_POINTS;
    }

    function check(f as Flight) as Number {
        if (next >= gates.size()) { return NOTHING; }
        var g = gates[next];
        var s = Math.sin(g[3]).toFloat();
        var c = Math.cos(g[3]).toFloat();
        var dx = f.x - g[0];
        var dy = f.y - g[1];
        var past = dx * s + dy * c;
        var before = mBefore;
        mBefore = past;
        var aside = dx * c - dy * s;
        if (before < 0 && past >= 0) {
            // Where between the two frames the plane went through.
            var part = past / (past - before);
            var up = f.h - g[2];
            aside -= (aside - ((mX - g[0]) * c - (mY - g[1]) * s)) * part;
            var reach = g[4] + GATE_ROUND;
            if (aside * aside + up * up < reach * reach) {
                advance();
                taken++;
                return GATE_TAKEN;
            }
        }
        mX = f.x;
        mY = f.y;
        if (past > PAST && past < PAST * 6 && aside.abs() < BESIDE) {
            advance();
            return GATE_MISSED;
        }
        return NOTHING;
    }

    private function advance() as Void {
        next++;
        mBefore = 0.0;
    }

    // Marks a landing by how gently, how straight and how near the middle it was.
    function touch(f as Flight) as Void {
        var off = wrapped(f.heading - RUNWAY_WAY).abs();
        if (off > WAY_ROUND / 4) { off = WAY_ROUND / 2 - off; }
        var dx = f.x - RUNWAY_X;
        var dy = f.y - RUNWAY_Y;
        var across = (dx * Math.cos(RUNWAY_WAY).toFloat() - dy * Math.sin(RUNWAY_WAY).toFloat()).abs();
        onRunway = across < 18 && (dx * Math.sin(RUNWAY_WAY).toFloat() + dy * Math.cos(RUNWAY_WAY).toFloat()).abs() < RUNWAY_HALF;
        sink = f.sink;
        askew = Math.toDegrees(off).toNumber();
        aside = across.toNumber();
        var got = 100 - (sink > 0.8 ? (sink - 0.8) * 20 : 0.0) - askew * 2 - aside * 2;
        marks = !onRunway || got < 0 ? 0 : got.toNumber();
        landed = true;
    }
}
