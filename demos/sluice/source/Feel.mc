import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;

// How many radians of a step's swing there are for each square walked. As fast as the gun's, a swing would get only four or five frames.
const STEP_SWING = 3.6;
// These three are pixels that the view goes down by, at the most.
const STEP_NODS = 5.0;
const STEP_ASIDE = 0.018;
const STEP_SETTLES_MS = 180.0;
// In radians.
const HIT_TURNS = 0.07;
const HIT_NODS = 7.0;
const SHAKE_MS = 420.0;
const SHAKE_REACH = 7.0;
const SHAKE_TURNS = 0.05;
const SHAKE_NODS = 6.0;
const DEATH_MS = 700.0;
// Lower than this the floor has no picture right in front of the player.
const DEATH_DIP = 0.19;
const DEATH_TURNS = 0.35;

// How the camera moves on the player's shoulders. It never moves the player.
class Feel {
    // From 0, at rest, to 1, walking.
    private var mWalks as Float = 0.0;
    private var mStride as Float = 0.0;
    private var mShake as Float = 0.0;
    private var mShakeFor as Float = 0.0;
    private var mBlasts as Number = 0;
    private var mDiedAt as Number = 0;

    function pass(w as World, ms as Number) as Void {
        var goes = w.stride > mStride + 0.0005 * ms;
        mStride = w.stride;
        mWalks += (goes ? ms : -ms) / STEP_SETTLES_MS;
        mWalks = mWalks > 1 ? 1.0 : mWalks < 0 ? 0.0 : mWalks;
        mShakeFor -= ms;
        var blasts = w.blasts.size();
        if (blasts > mBlasts) {
            var last = w.blasts[blasts - 1];
            var near = 1 - ((last.x - w.x).abs() + (last.y - w.y).abs()) / SHAKE_REACH;
            if (near > 0) {
                mShake = near;
                mShakeFor = SHAKE_MS;
            }
        }
        mBlasts = blasts;
        var movers = w.script == null ? null : (w.script as Rooms).movers;
        if (movers != null && movers.thump > 0) {
            mShake = 0.7 * movers.thump;
            mShakeFor = SHAKE_MS;
            movers.thump = 0.0;
        }
    }

    function move(made as Walls, w as World) as Void {
        var turned = 0.0;
        var nods = 0.0;
        if (w.over == OVER_DEAD) {
            if (mDiedAt == 0) { mDiedAt = System.getTimer(); }
            var part = (System.getTimer() - mDiedAt) / DEATH_MS;
            part = part > 1 ? 1.0 : part * part;
            turned = DEATH_TURNS * part;
            made.eye -= DEATH_DIP * part;
        } else {
            if (mWalks > 0) {
                var swing = w.stride * STEP_SWING;
                nods = STEP_NODS * mWalks * Math.sin(swing).toFloat();
                var aside = STEP_ASIDE * mWalks * Math.sin(swing / 2).toFloat();
                shift(made, w, aside * Math.cos(w.heading).toFloat(), -aside * Math.sin(w.heading).toFloat());
            }
            var way = w.hurtWay;
            if (w.hurtFor > 0 && way != null) {
                var left = w.hurtFor.toFloat() / HURT_MS;
                turned += HIT_TURNS * left * Math.sin(way - w.heading).toFloat();
                nods -= HIT_NODS * left;
            }
            if (mShakeFor > 0) {
                var much = mShake * mShakeFor / SHAKE_MS;
                turned += SHAKE_TURNS * much * Math.sin(mShakeFor / 17).toFloat();
                nods += SHAKE_NODS * much * Math.sin(mShakeFor / 13).toFloat();
            }
        }
        made.pixelsDown = nods;
        turned += w.heading;
        made.heading = turned < 0 ? turned + TURN : turned >= TURN ? turned - TURN : turned;
    }

    // What is drawn goes by the square that the player is in.
    private function shift(made as Walls, w as World, dx as Float, dy as Float) as Void {
        if ((w.x + dx).toNumber() == w.x.toNumber()) { made.x = w.x + dx; }
        if ((w.y + dy).toNumber() == w.y.toNumber()) { made.y = w.y + dy; }
    }
}

const BUBBLE_MS = 2600;
const BUBBLE_FAR = 5.0;
const BUBBLE_NEAR = 0.7;
const BUBBLE_WIDE = 0.13;
// After this it has burst and is a ring that spreads.
const BUBBLE_BURSTS_MS = 1820;

// Those that can be in reach from the square that the player is in, each with how far ahead of the others in time it is.
var bubblesNear as Array<Array<Float> > = [] as Array<Array<Float> >;
var bubblesFrom as Number = -1;

// Bubbles that swell and burst on the coolant, before the walls, which hide those behind them.
function bubble(dc as Graphics.Dc, made as Walls, ms as Number) as Void {
    var x = made.x;
    if (x < PASSAGE[0]) { return; }
    var y = made.y;
    var s = made.sin;
    var c = made.cos;
    var square = y.toNumber() * LEVEL_WIDE + x.toNumber();
    if (square != bubblesFrom) {
        bubblesFrom = square;
        bubblesNear = [] as Array<Array<Float> >;
        for (var i = 0; i < BUBBLES.size(); i++) {
            var at = BUBBLES[i];
            if ((at[0] - x).abs() < BUBBLE_FAR + 1 && (at[1] - y).abs() < BUBBLE_FAR + 1) { bubblesNear.add([at[0], at[1], i * 977.0] as Array<Float>); }
        }
    }
    var all = bubblesNear;
    for (var i = all.size() - 1; i >= 0; i--) {
        var at = all[i];
        var dx = at[0] - x;
        var dy = at[1] - y;
        var ahead = dx * s + dy * c;
        if (ahead < BUBBLE_NEAR || ahead > BUBBLE_FAR) { continue; }
        dx = dx * c - dy * s;
        if (dx > ahead || dx < -ahead) { continue; }
        dy = (ms + at[2].toNumber()) % BUBBLE_MS;
        var scale = made.focal / ahead;
        var wide = scale * BUBBLE_WIDE * dy / BUBBLE_MS;
        dc.setColor(dy < BUBBLE_BURSTS_MS ? 0x58D8E8 : 0xA8F4F8, Graphics.COLOR_TRANSPARENT);
        dx = made.middle + dx * scale;
        scale = made.horizon + made.eye * scale;
        if (dy < BUBBLE_BURSTS_MS) {
            dc.fillEllipse(dx, scale, wide + 1, wide * made.eye / ahead + 1);
        } else {
            dc.drawEllipse(dx, scale, 1.6 * wide + 1, 1.6 * wide * made.eye / ahead + 1);
        }
    }
}
