import Toybox.Lang;
import Toybox.Math;

const GRAVITY = 9.8;
// What a held side asks of the tyres and what they can give, in metres a second squared.
const TURN_PULL = 10.5;
const GRIP = 19.0;
// The most the car turns, in radians a second, and the tightest circle it drives, in metres.
const QUICKEST_TURN = 1.0;
const TIGHTEST = 5.0;
// A press bites harder as it lands, by this much, and for about this many milliseconds.
const FIRST_BITE = 0.3;
const BITE_MS = 250.0;
// How fast the front wheels follow a finger, in parts of the whole for each millisecond.
const WHEELS = 0.013;
// Seconds the car goes on sliding the way it went after its nose has turned.
const SLIDES = 0.13;
const SLIDES_BRAKING = 0.30;
// The share of the turning force that also slows the car, so that holding a side too fast comes out wide and slow.
const SCRUB = 0.4;
const GRASS = 0.85;
const NOSE_LOAD = 0.52;
const DIVE = 0.15;
const BRAKES = 13.0;
const COASTING = 1.6;
const GRASS_DRAG = 3.4;
const DRAG = 0.0009;
const ROLLING = 0.25;
const GEARS = 5;
const REDLINE = 7600.0;
const IDLE = 1300.0;
const SHIFT_MS = 170;
// Metres a second squared lost while a wall is touched, down to a speed from which the car can still pull away.
const SCRAPE = 5.0;
const CRAWL = 14.0;

// The player's car. A held side turns the nose at a rate that depends on speed alone, never on the road, and the tyres then pull the car round to where the nose points.
class Car {
    var x as Float = 0.0;
    var y as Float = 0.0;
    var heading as Float = 0.0;
    // Metres a second forwards and to the right, and radians a second to the right.
    var speed as Float = 0.0;
    var slide as Float = 0.0;
    var spin as Float = 0.0;
    // The front wheels: -1 to 1.
    var steer as Float = 0.0;
    private var mFirstBite as Float = 0.0;
    // Where it is on the circuit: the node behind it, how far past it, and metres right of the middle.
    var node as Number = 0;
    var past as Float = 0.0;
    var across as Float = 0.0;
    // Nodes driven since the start line, over all laps.
    var total as Number = 0;
    var gear as Number = 0;
    var revs as Float = IDLE;
    var shifting as Number = 0;
    // What the tyres do, for the picture, the sound and DevTools: metres a second squared, and how much of each axle's grip is used.
    var pull as Float = 0.0;
    var swing as Float = 0.0;
    var frontUse as Float = 0.0;
    var rearUse as Float = 0.0;
    var frontLoad as Float = NOSE_LOAD;
    var onGrass as Boolean = false;
    // How hard it last hit something, in metres a second. Whoever reads it sets it back.
    var hit as Float = 0.0;
    // The side that rubs along a wall: -1, 0 or 1.
    var rubs as Number = 0;
    private var mTops as Array<Float> = [15.0, 23.0, 32.0, 42.0, 55.0] as Array<Float>;
    private var mPulls as Array<Float> = [10.5, 8.6, 6.8, 5.5, 4.4] as Array<Float>;
    private var mTrack as Track;

    function initialize(track as Track) {
        mTrack = track;
    }

    function put(at as Number, across_ as Float) as Void {
        node = (at + NODES) % NODES;
        total = at;
        past = 0.0;
        across = across_;
        var t = mTrack;
        x = t.xs[node] + across * t.acrossX[node];
        y = t.ys[node] + across * t.acrossY[node];
        heading = t.headings[node];
        speed = 0.0;
        slide = 0.0;
        spin = 0.0;
        steer = 0.0;
        gear = 0;
    }

    // `turn` is -1 for a finger on the left and 1 for one on the right. `gas` and `brake` are 0 to 1.
    function drive(ms as Number, turn as Float, gas as Float, brake as Float) as Void {
        var t = mTrack;
        var u = speed;
        var w = slide;
        var dt = ms / 1000.0;
        shifting -= ms;
        engine();
        onGrass = across.abs() > ROAD_HALF + 0.3;
        var grip = onGrass ? GRASS : 1.0;

        var ease = ms * WHEELS;
        var wheels = steer;
        wheels = turn > wheels + ease ? wheels + ease : turn < wheels - ease ? wheels - ease : turn;
        steer = wheels;
        if (turn == 0.0 || turn * wheels < 0) {
            mFirstBite = 1.0;
        } else {
            mFirstBite -= mFirstBite * ms / BITE_MS;
        }
        var rate = u > 1 ? TURN_PULL * grip / u : TURN_PULL;
        if (rate > QUICKEST_TURN) { rate = QUICKEST_TURN; }
        if (turn != 0.0) { rate *= 1 + FIRST_BITE * mFirstBite; }
        if (rate > u / TIGHTEST) { rate = u / TIGHTEST; }
        var r = wheels * rate;
        spin = r;
        var turned = r * dt;
        heading += turned;

        // The car goes on the way it went, and the tyres pull that round to the nose.
        var was = u;
        u += w * turned;
        w -= was * turned;
        var caught = w * dt / (dt + SLIDES + (SLIDES_BRAKING - SLIDES) * brake);
        var most = GRIP * grip * (1 - 0.3 * brake) * dt;
        if (caught > most) { caught = most; }
        if (caught < -most) { caught = -most; }
        w -= caught;
        swing = r * was;

        var next = (node + 1) % NODES;
        var climb = (t.hs[next] - t.hs[node]) / NODE_STEP * GRAVITY;
        var along = (shifting > 0 ? 0.0 : mPulls[gear] * power() * gas) - climb;
        if (u > 0.3) { along -= brake * BRAKES * grip + COASTING * (1 - gas) + ROLLING + DRAG * u * u + SCRUB * swing.abs() + (onGrass ? GRASS_DRAG : 0.0); }
        u += along * dt;
        if (u < 0) { u = 0.0; }
        pull = along;
        speed = u;
        slide = w;
        frontUse = swing / 16;
        rearUse = -w / 4;
        frontLoad += (NOSE_LOAD - DIVE * along / GRAVITY - frontLoad) * 0.4;
        var s = Math.sin(heading).toFloat();
        var c = Math.cos(heading).toFloat();
        x += (u * s + w * c) * dt;
        y += (u * c - w * s) * dt;
        locate();
        lean(ms);
    }

    private function engine() as Void {
        var now = gear;
        var turns = REDLINE * speed / mTops[now];
        if (shifting <= 0) {
            if (turns > REDLINE * 0.97 && now < GEARS - 1) {
                gear = now + 1;
                shifting = SHIFT_MS;
            } else if (now > 0 && speed < mTops[now - 1] * 0.72) {
                gear = now - 1;
                shifting = SHIFT_MS / 2;
            }
        }
        revs = turns < IDLE ? IDLE : turns > REDLINE ? REDLINE : turns;
    }

    // How much of its best pull the engine gives at these revs.
    private function power() as Float {
        var part = revs / REDLINE;
        return part < 0.35 ? 0.72 + part * 0.4 : part > 0.97 ? 0.25 : 1.0 - (part - 0.68) * (part - 0.68) * 1.3;
    }

    private function locate() as Void {
        var t = mTrack;
        var i = node;
        var px = x;
        var py = y;
        var ax = t.acrossX;
        var ay = t.acrossY;
        for (var tries = 0; tries < 6; tries++) {
            var dx = px - t.xs[i];
            var dy = py - t.ys[i];
            var rx = ax[i];
            var ry = ay[i];
            // The road's way is a quarter turn left of the way across it.
            var along = dy * rx - dx * ry;
            var side = dx * rx + dy * ry;
            across = side;
            // Nodes bunch on the inside of a bend and spread on the outside.
            var length = NODE_STEP * (1 - side * t.bends[i]);
            if (length < 0.5) { length = 0.5; }
            if (along > length) {
                i = (i + 1) % NODES;
                node = i;
                total++;
            } else if (along < 0) {
                i = (i + NODES - 1) % NODES;
                node = i;
                total--;
                if (tries > 2) { return; }
            } else {
                past = along / length;
                return;
            }
        }
    }

    // Walls and barriers push the car back, take its speed into them and scrape some of the rest.
    private function lean(ms as Number) as Void {
        var t = mTrack;
        var side = across;
        var left = -t.roomLeft[node / 2];
        if (side >= left && side <= t.roomRight[node / 2]) {
            rubs = 0;
            return;
        }
        rubs = side < left ? -1 : 1;
        var right = t.roomRight[node / 2];
        var to = across < left ? left : right;
        var move = to - across;
        x += move * t.acrossX[node];
        y += move * t.acrossY[node];
        across = to;
        var s = Math.sin(heading).toFloat();
        var c = Math.cos(heading).toFloat();
        var vx = speed * s + slide * c;
        var vy = speed * c - slide * s;
        var into = vx * t.acrossX[node] + vy * t.acrossY[node];
        if (into * move >= 0) { return; }
        var hard = into.abs();
        if (hard > hit) { hit = hard; }
        into *= 1.25;
        vx -= into * t.acrossX[node];
        vy -= into * t.acrossY[node];
        // The wall turns the nose along the road. By the touch and not the millisecond: a shorter step touches as hard, and loses the same speed.
        var off = t.headings[node] - heading;
        off -= Math.floor(off / TURN + 0.5).toFloat() * TURN;
        heading += off * 0.6;
        s = Math.sin(heading).toFloat();
        c = Math.cos(heading).toFloat();
        var keep = 1 - 0.015 * hard;
        if (keep < 0.45) { keep = 0.45; }
        speed = (vx * s + vy * c) * keep;
        if (speed > CRAWL) { speed -= SCRAPE * ms / 1000; }
        slide = (vx * c - vy * s) * 0.5;
        spin *= 0.4;
        if (speed < 0) { speed = 0.0; }
    }

    // Metres a second to the right across the road.
    function drift() as Float {
        var off = heading - mTrack.headings[node];
        return speed * Math.sin(off).toFloat() + slide;
    }

    // How far the car points away from the road, from 0 to half a turn.
    function astray() as Float {
        var off = heading - mTrack.headings[node];
        return (off - Math.floor(off / TURN + 0.5).toFloat() * TURN).abs();
    }

    function height() as Float {
        var t = mTrack;
        var i = node;
        var hs = t.hs;
        var from = hs[i];
        return from + (hs[(i + 1) % NODES] - from) * past + across * t.banks[i];
    }
}
