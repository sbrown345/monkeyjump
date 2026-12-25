import Toybox.Lang;
import Toybox.Math;

enum { LEFT, RIGHT }

const RACE_M = 100.0;
const TOP_SPEED = 11.7;
// Seconds to get most of the way to the speed that the steps are worth.
const PUSH_S = 1.3;
const COAST_S = 1.8;
const COAST_DRAG = 0.8;
const TICK_MS = 20;
// Landings on one side closer than this are one finger bouncing.
const BOUNCE_MS = 60;
const PACE_GAPS = 4;
const JOG_STEP_M = 1.6;
// A tap is heard up to a picture after the finger lands: about this part of a step.
const HEARD_LATE = 0.15;

// The body of the runner whose steps are the player's taps. It knows nothing of screens or fingers.
class Stride {
    var at as Float = 0.0;
    var speed as Float = 0.0;
    var topSpeed as Float = 0.0;
    var clock as Number = 0;
    var steps as Number = 0;
    // What the last few steps were worth together. Above 1 for steps quicker than the runner's own.
    var power as Float = 0.0;
    // Pace tapped as a part of the pace the runner can take. 0 until there are two steps.
    var ratio as Float = 0.0;
    var worth as Float = 0.0;
    // Counts the runner's own strides. Whole numbers are foot falls, which the lane shows.
    var beat as Float = 0.0;
    // How far the legs have got, in steps.
    var leg as Float = 0.0;
    var lastSide as Number = LEFT;
    var lastAt as Number = 0;
    var reaction as Number = -1;
    var finish as Number = -1;
    private var mGaps as Array<Float> = [0.0, 0.0, 0.0, 0.0] as Array<Float>;
    private var mGapCount as Number = 0;
    // Falls while steps come on the wrong side, and mends as they alternate again.
    private var mTrust as Float = 1.0;
    private var mTrail as Float = 0.0;

    // Steps a second that suit the runner here: short and strong out of the blocks, quickest in the last 40 m.
    static function paceAt(metres as Float) as Float {
        if (metres < 30) { return 3.4 + metres * 0.055; }
        return metres < 60 ? 5.05 + (metres - 30) * 0.0217 : 5.7;
    }

    // Moves the runner on to a time, in milliseconds after the gun.
    function advance(now as Number) as Void {
        var from = clock;
        if (now <= from) { return; }
        var began = from;
        clock = now;
        if (steps == 0) { return; }
        var v = speed;
        var x = at;
        var pace = paceAt(x);
        var hold = lastAt + (1350 / pace).toNumber();
        var before = x;
        while (from < now) {
            var ms = now - from > TICK_MS ? TICK_MS : now - from;
            var dt = ms * 0.001;
            var part = from < hold ? 1.0 : 1 - (from - hold) * 0.003;
            if (part > 0) {
                v += (TOP_SPEED * power * part - v) / PUSH_S * dt;
            } else {
                v -= (v / COAST_S + COAST_DRAG) * dt;
                if (v < 0) { v = 0.0; }
            }
            x += v * dt;
            from += ms;
            if (finish < 0 && x >= RACE_M) {
                finish = from - ((x - RACE_M) / v * 1000).toNumber();
            }
        }
        speed = v;
        at = x;
        if (v > topSpeed) { topSpeed = v; }
        var s = (now - began) * 0.001;
        beat += pace * s;
        var due = steps + mTrail;
        if (now > hold) {
            mTrail += (x - before) / JOG_STEP_M;
            leg += (x - before) / JOG_STEP_M;
        } else if (leg < due) {
            leg += pace * s * (1 + (due - leg > 1 ? 0.35 : 0.15));
            if (leg > due) { leg = due; }
        }
    }

    // A foot falls. False if it was only a finger bouncing.
    function step(now as Number, side as Number) as Boolean {
        advance(now);
        if (finish >= 0) { return false; }
        if (steps == 0) {
            reaction = now;
            steps = 1;
            speed = 2.4 + (now < 350 ? (350 - now) * 0.0024 : 0.0);
            power = 1.0;
            worth = 1.0;
            beat = 0.0;
            // The legs' halves of the cycle belong to the sides.
            mTrail = side == LEFT ? 0.0 : 1.0;
            leg = mTrail;
            lastSide = side;
            lastAt = now;
            return true;
        }
        var gap = now - lastAt;
        if (side == lastSide && gap < BOUNCE_MS) { return false; }
        var due = 1000 / paceAt(at);
        var many = 1;
        var good = 1.0;
        if (gap > 3 * due) {
            mGapCount = 0;
            good = 0.7;
            mTrust = 1.0;
        } else if (side != lastSide) {
            mTrust += 0.2;
            if (mTrust > 1) { mTrust = 1.0; }
        } else if (gap > 1.5 * due) {
            // The watch or the hand lost the landing in between.
            many = 2;
            good = mTrust;
            mTrust = mTrust > 0.9 ? mTrust - 0.05 : mTrust < 0.85 ? mTrust : 0.85;
        } else {
            return false;
        }
        if (gap <= 3 * due) {
            for (var i = 0; i < many; i++) {
                mGaps[mGapCount % PACE_GAPS] = gap.toFloat() / many;
                mGapCount++;
            }
            good *= rhythm(due);
        }
        worth = good;
        power += (good - power) * 0.5;
        var early = beat - HEARD_LATE;
        early -= Math.floor(early + 0.5).toFloat();
        beat -= 0.15 * early;
        steps += many;
        // Legs can't keep up with the quickest fingers, so they leave out whole strides.
        if (steps + mTrail - leg > 2.5) { mTrail -= 2; }
        lastSide = side;
        lastAt = now;
        return true;
    }

    // What the pace and evenness of the last few steps are worth.
    private function rhythm(due as Float) as Float {
        var n = mGapCount < PACE_GAPS ? mGapCount : PACE_GAPS;
        var sum = 0.0;
        for (var i = 0; i < n; i++) { sum += mGaps[i]; }
        var mean = sum / n;
        var off = 0.0;
        for (var i = 0; i < n; i++) { off += (mGaps[i] - mean).abs(); }
        ratio = due / mean;
        var r = ratio;
        var good = 1.0;
        if (r < 0.92) {
            good = 1 - (0.92 - r) * 0.7;
        } else if (r > 1) {
            return r > 2 ? 1.06 : 1 + (r - 1) * 0.06;
        }
        var uneven = off / sum - 0.2;
        return uneven > 0 ? good * (1 - 0.6 * uneven) : good;
    }
}
