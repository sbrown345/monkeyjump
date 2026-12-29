import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

// The nearest anything of a step is drawn, in squares.
const STEP_NEAREST = 0.12;
// How many pixels one picture may stray from a step's true corners before it is cut.
const MOST_BEND = 10.0;
const MOST_CUTS = 3;
// How many pixels a step may be deeper or taller at one end than at the other before it is drawn as its exact shape instead, in one shade.
const MOST_SKEW = 45.0;
const RISER_LIGHT = 0.5;
// From this far off two steps are one picture.
const PAIRS_FROM = 3.6;
const RAIL_HIGH = 0.44;
const RAIL_THICK = 0.055;
const POST_WIDE = 0.04;
const END_WIDE = 0.09;
const END_HIGH = 0.48;
const STEPS_A_POST = 3;
const RAIL_NEAREST = 0.16;
const IRON = 0.42;
const IRON_LIT = 0.8;

// A flight of steps in the place of a level's ramp. Each step is two pictures as wide as the flight: its top and its front.
(:extendedCode)
class Stairs {
    private var mTread as Graphics.BufferedBitmap;
    private var mRiser as Graphics.BufferedBitmap;
    private var mRisers as Graphics.BufferedBitmap;
    private var mWest as Number;
    private var mEast as Number;
    private var mFoot as Number;
    private var mTall as Boolean;
    // How far each step goes, and how high.
    private var mRun as Float;
    private var mRise as Float;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as Strip;

    function initialize(kit as Kit, level as Level) {
        var ramp = level.ramp;
        mTall = level.tall;
        mTread = kit.steps[0];
        mRiser = kit.steps[1];
        mRisers = kit.steps[2];
        mWest = ramp[0];
        mEast = ramp[2];
        mFoot = ramp[1];
        mRun = (ramp[3] - ramp[1]).toFloat() / STEPS;
        mRise = level.raised / STEPS;
        mLook = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => 0, :bitmapHeight => 0, :transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_POINT};
    }

    // Those behind the viewer's line across the flight can't hide those before it, nor the other way round, so each lot goes far to near by itself.
    function draw(dc as Graphics.Dc, walls as Walls, lights as Lights) as Void {
        var run = mRun;
        var s = walls.sin;
        var c = walls.cos;
        // The steps from this one on have their fronts to the viewer.
        var ahead = Math.ceil((walls.y - mFoot) / run - 0.5).toNumber();
        if (ahead < 0) { ahead = 0; }
        if (ahead > STEPS) { ahead = STEPS; }
        var dx = mWest - walls.x;
        var dy = mFoot + run / 2 - walls.y;
        var x = dx * c - dy * s;
        var z = dx * s + dy * c;
        var wideX = (mEast - mWest) * c;
        var wideZ = (mEast - mWest) * s;
        var longX = -s * run * STEPS;
        var longZ = c * run * STEPS;
        // How far inside each side of the view its corners are, at the most.
        var turn = wideZ - wideX;
        var climb = longZ - longX;
        if (z - x + (turn > 0 ? turn : 0) + (climb > 0 ? climb : 0) < 0) { return; }
        turn = wideZ + wideX;
        climb = longZ + longX;
        if (z + x + (turn > 0 ? turn : 0) + (climb > 0 ? climb : 0) < 0) { return; }
        if (ahead == 0 && z + (wideZ < 0 ? wideZ : 0) + (longZ < 0 ? longZ : 0) > PAIRS_FROM) {
            far(dc, walls, lights, x, z);
        } else {
            near(dc, walls, lights, x, z, ahead);
        }
        // From the east it is in the picture of the steps' side.
        if (!mTall) { return; }
        if (walls.x < mEast) { rail(dc, walls); }
        post(dc, walls);
    }

    // The whole flight from its foot's side and far off. The first front begins at x, z.
    private function far(dc as Graphics.Dc, walls as Walls, lights as Lights, x as Float, z as Float) as Void {
        var s = walls.sin * mRun;
        var c = walls.cos * mRun;
        var wideX = (mEast - mWest) * walls.cos;
        var wideZ = (mEast - mWest) * walls.sin;
        var focal = walls.focal;
        var middle = walls.middle;
        var horizon = walls.horizon;
        var rise = mRise;
        var matrix = mMatrix;
        var look = mLook;
        look[:bitmapX] = 0;
        look[:bitmapY] = 0;
        look[:bitmapWidth] = RISER_WIDE;
        look[:bitmapHeight] = 2 * RISER_TALL;
        var isLit = lights.touches(mWest, mFoot, mEast, mFoot + STEPS);
        for (var i = STEPS - 1; i > 0; i -= 2) {
            var drop = walls.eye - (i + 1) * rise;
            var ax = x - i * s;
            var az = z + i * c;
            var tint = (walls.glimmer as Lantern).at(az + wideZ / 2);
            look[:tintColor] = isLit ? lights.on(tint, (mWest + mEast) / 2.0, mFoot + (i + 0.5) * mRun) : tint;
            var scale = focal / az;
            var end = focal / (az + wideZ);
            var sx = middle + ax * scale;
            var foot = (drop + 2 * rise) * focal / (az + wideZ / 2 - c) - drop * focal / (az + wideZ / 2);
            matrix.setMatrix([(middle + (ax + wideX) * end - sx + SLIVER) / RISER_WIDE, 0.0, sx, drop * (end - scale) / RISER_WIDE, (foot + SLIVER) / (2 * RISER_TALL), horizon + drop * scale]);
            dc.drawBitmap2(0, 0, mRisers, look);
        }
    }

    // The corners of a top on the screen, but for what is behind the viewer.
    private function outline(walls as Walls, x0 as Float, z0 as Float, bx as Float, bz as Float, wideX as Float, wideZ as Float, drop as Float) as Array<Graphics.Point2D> {
        var xs = [x0, x0 + wideX, x0 + wideX + bx, x0 + bx] as Array<Float>;
        var zs = [z0, z0 + wideZ, z0 + wideZ + bz, z0 + bz] as Array<Float>;
        var focal = walls.focal;
        var middle = walls.middle;
        var low = walls.horizon;
        var out = [] as Array<Graphics.Point2D>;
        for (var n = 0; n < 4; n++) {
            var x = xs[n];
            var z = zs[n];
            var next = (n + 1) % 4;
            if (z >= STEP_NEAREST) { out.add([middle + x * focal / z, low + drop * focal / z] as Graphics.Point2D); }
            if ((z >= STEP_NEAREST) != (zs[next] >= STEP_NEAREST)) {
                x += (xs[next] - x) * (STEP_NEAREST - z) / (zs[next] - z);
                out.add([middle + x * focal / STEP_NEAREST, low + drop * focal / STEP_NEAREST] as Graphics.Point2D);
            }
        }
        return out;
    }

    // Which part of a line as wide as the flight is in view and no nearer than `least`, or null.
    private function view(x as Float, z as Float, ax as Float, az as Float, least as Float) as Array<Float>? {
        var from = 0.0;
        var to = 1.0;
        var in0 = z - least;
        var turn = az;
        for (var n = 0; n < 3; n++) {
            if (in0 < 0) {
                if (in0 + turn <= 0) { return null; }
                in0 = -in0 / turn;
                if (in0 > from) { from = in0; }
            } else if (in0 + turn < 0) {
                in0 = -in0 / turn;
                if (in0 < to) { to = in0; }
            }
            in0 = n == 0 ? z - x : z + x;
            turn = n == 0 ? az - ax : az + ax;
        }
        return from < to ? [from, to] as Array<Float> : null;
    }

    // Every step from its nearer edge on, which its top and its front share.
    private function near(dc as Graphics.Dc, walls as Walls, lights as Lights, footX as Float, footZ as Float, ahead as Number) as Void {
        var focal = walls.focal;
        var eye = walls.eye;
        var middle = walls.middle;
        var horizon = walls.horizon;
        var wideX = (mEast - mWest) * walls.cos;
        var wideZ = (mEast - mWest) * walls.sin;
        var runX = -walls.sin * mRun;
        var runZ = walls.cos * mRun;
        var lantern = walls.glimmer as Lantern;
        var tints = lantern.tints;
        var fade = lantern.scale;
        var last = lantern.last;
        var isLit = lights.touches(mWest, mFoot, mEast, mFoot + STEPS);
        var look = mLook;
        var rise = mRise;
        var matrix = mMatrix;
        var tread = mTread;
        var riser = mRiser;
        look[:bitmapY] = 0;
        for (var n = 0; n < STEPS; n++) {
            // First those the viewer is above and past, which show only their tops.
            var i = n < ahead ? n : STEPS - 1 - (n - ahead);
            var drop = eye - (i + 1) * rise;
            // From a hall's gallery the last top is in the picture of that.
            if (n < ahead && (drop <= 0 || mTall && i == STEPS - 1)) { continue; }
            // The last top is half as deep, as the landing goes on from there.
            var deep = i == STEPS - 1 ? 0.5 : 1.0;
            var x = footX + i * runX;
            var z = footZ + i * runZ;
            var bx = runX * deep;
            var bz = runZ * deep;
            var flip = false;
            if (n < ahead) {
                // Seen from above, its nearer edge is the one at the back.
                x += bx;
                z += bz;
                bx = -bx;
                bz = -bz;
                flip = true;
            }
            var x1 = x + wideX;
            var z1 = z + wideZ;
            var from = 0.0;
            var to = 1.0;
            // Nearer than this it is below the screen, or above it.
            var least = (drop > 0 ? drop : -drop - rise) * 0.97;
            if (least < STEP_NEAREST) { least = STEP_NEAREST; }
            if (z < least || z1 < least || x > z || -x > z || x1 > z1 || -x1 > z1) {
                from = 1.0;
                to = 0.0;
                var part = view(x, z, wideX, wideZ, least);
                if (part != null) {
                    from = part[0];
                    to = part[1];
                }
                if (drop > 0 && (from > 0 || to < 1)) {
                    part = view(x + bx, z + bz, wideX, wideZ, least);
                    if (part != null) {
                        if (part[0] < from) { from = part[0]; }
                        if (part[1] > to) { to = part[1]; }
                    }
                }
                if (to - from < 0.01) { continue; }
            }
            var away = ((z + (from + to) / 2 * wideZ + bz / 2) * fade).toNumber();
            var tint = tints[away < 0 ? 0 : away > last ? last : away];
            if (isLit) { tint = lights.on(tint, (mWest + mEast) / 2.0, mFoot + (i + 0.5) * mRun); }
            look[:tintColor] = tint;
            var cornerX = x;
            var cornerZ = z;
            x1 = x + to * wideX;
            z1 = z + to * wideZ;
            x += from * wideX;
            z += from * wideZ;
            if (drop > 0) {
                var farthest = z > z1 ? z : z1;
                // From where the first of the top comes into view.
                var skip = farthest < least && bz > 0 ? (least - farthest) / bz : 0.0;
                var skew = MOST_SKEW;
                if (skip > 0.95) { skip = 0.0; }
                var za = z + skip * bz;
                var zb = z1 + skip * bz;
                var farA = z + bz;
                var farB = z1 + bz;
                var whole = za > STEP_NEAREST && zb > STEP_NEAREST && farA > STEP_NEAREST && farB > STEP_NEAREST;
                if (whole) {
                    var a = focal / za;
                    var b = focal / zb;
                    var ax = middle + (x + skip * bx) * a;
                    var ay = horizon + drop * a;
                    var ex = middle + (x1 + skip * bx) * b - ax;
                    var ey = horizon + drop * b - ay;
                    a = focal / farA;
                    b = focal / farB;
                    var ux = middle + (x + bx) * a - ax;
                    var uy = horizon + drop * a - ay;
                    var vx = middle + (x1 + bx) * b - ax - ex;
                    var vy = horizon + drop * b - ay - ey;
                    skew = (ex * (uy - vy) - ey * (ux - vx)).abs() / ((ex.abs() > ey.abs() ? ex.abs() : ey.abs()) + 1);
                    if (skew < MOST_SKEW) {
                        var tall = 1 / ((1 - skip) * TREAD_TALL);
                        plate(dc, matrix, look, tread, TREAD_WIDE, TREAD_TALL, flip, from, to, za, zb, ax, ay, ex, ey, ux * tall, uy * tall, vx * tall, vy * tall, skip * TREAD_TALL, skew);
                    }
                }
                if (skew >= MOST_SKEW) {
                    dc.setColor(dimmed(tint, TREAD_LIGHT), Graphics.COLOR_TRANSPARENT);
                    dc.fillPolygon(outline(walls, cornerX, cornerZ, bx, bz, wideX, wideZ, drop));
                }
            }
            if (n < ahead) { continue; }
            if (z < STEP_NEAREST) { z = STEP_NEAREST; }
            if (z1 < STEP_NEAREST) { z1 = STEP_NEAREST; }
            var left = focal / z;
            var right = focal / z1;
            var sx = middle + x * left;
            var sy = horizon + drop * left;
            if ((left - right).abs() * rise > MOST_SKEW) {
                var ex = middle + x1 * right;
                dc.setColor(dimmed(tint, RISER_LIGHT), Graphics.COLOR_TRANSPARENT);
                dc.fillPolygon([[sx, sy], [ex, horizon + drop * right], [ex, horizon + (drop + rise) * right + 1], [sx, sy + rise * left + 1]] as Array<Graphics.Point2D>);
                continue;
            }
            // A little over, as the top below is drawn after it.
            plate(dc, matrix, look, riser, RISER_WIDE, RISER_TALL, false, from, to, z, z1, sx, sy, middle + x1 * right - sx, horizon + drop * right - sy,
                0.0, (rise * left + 1.5) / RISER_TALL, 0.0, (rise * right + 1.5) / RISER_TALL, 0.0, (left - right).abs() * rise);
        }
    }

    // One picture from `from` to `to` of its width, laid from ax, ay along ex, ey. Each of its rows is ux, uy farther at the left end and vx, vy at the right one. That is `skew` pixels more at one end than at the other, across the edge, and each of its pieces keeps to its own middle. If it differs only along the edge, each half keeps to its own end.
    private function plate(dc as Graphics.Dc, matrix as Graphics.AffineTransform, look as Strip, picture as Graphics.BufferedBitmap, wide as Number, tall as Number, flip as Boolean, from as Float, to as Float, za as Float, zb as Float, ax as Float, ay as Float, ex as Float, ey as Float, ux as Float, uy as Float, vx as Float, vy as Float, row as Float, skew as Float) as Void {
        look[:bitmapHeight] = tall;
        var many = (skew / MOST_BEND).toNumber() + 1;
        if (many > MOST_CUTS) { many = MOST_CUTS; }
        var ends = many == 1 && (ux - vx).abs() * tall > MOST_BEND;
        if (ends) { many = 2; }
        var part = 1.0 / many;
        var p = from * wide;
        var full = (to - from) * wide;
        var start = p;
        for (var m = 0; m < many; m++) {
            // Evenly spaced on the screen.
            var at = (m + 1) * part;
            var q = m == many - 1 ? to * wide : start + full * at * za / (zb + at * (za - zb));
            var hold = ends ? m.toFloat() : (m + 0.5) * part;
            var wx = ux + hold * (vx - ux);
            var wy = uy + hold * (vy - uy);
            var across = ex * part / (q - p);
            var lean = ey * part / (q - p);
            var sx = ax + ex * m * part - p * across;
            var sy = ay + ey * m * part - p * lean;
            var first = p.toNumber();
            var last = Math.ceil(q).toNumber();
            look[:bitmapX] = first;
            look[:bitmapWidth] = (last > wide ? wide : last) - first;
            if (flip) {
                matrix.setMatrix([across, -wx, sx + (tall - row) * wx, lean, -wy, sy + (tall - row) * wy]);
            } else {
                matrix.setMatrix([across, wx, sx - row * wx, lean, wy, sy - row * wy]);
            }
            dc.drawBitmap2(0, 0, picture, look);
            p = q;
        }
    }

    // Where the railing beside the last of the steps ends, which without it runs out to a point.
    private function post(dc as Graphics.Dc, walls as Walls) as Void {
        var dx = mEast - walls.x;
        var dy = mFoot + STEPS * mRun - 1 - walls.y;
        var z = dx * walls.sin + dy * walls.cos;
        var x = dx * walls.cos - dy * walls.sin;
        if (z < RAIL_NEAREST || x > z + END_WIDE || -x > z + END_WIDE) { return; }
        var scale = walls.focal / z;
        dc.setColor(dimmed((walls.glimmer as Lantern).at(z / 2), IRON), Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(walls.middle + (x - END_WIDE / 2) * scale, walls.horizon + (walls.eye - STEPS * mRise - END_HIGH) * scale, END_WIDE * scale + 1, END_HIGH * scale + 1);
    }

    function rail(dc as Graphics.Dc, walls as Walls) as Void {
        var s = walls.sin;
        var c = walls.cos;
        var lantern = walls.glimmer as Lantern;
        var focal = walls.focal;
        var middle = walls.middle;
        var horizon = walls.horizon;
        var eye = walls.eye;
        var dx = mEast - walls.x;
        var dy = mFoot - walls.y;
        // Of the foot of the flight, and what each square north adds.
        var x0 = dx * c - dy * s;
        var z0 = dx * s + dy * c;
        var rise = mRise / mRun;
        var near = z0 + STEPS * mRun * c;
        var end = x0 - STEPS * mRun * s;
        if (x0 > z0 && end > near || -x0 > z0 && -end > near) { return; }
        if (z0 < near) { near = z0; }
        var tint = lantern.at(near < 0.5 ? 0.5 : near);
        dc.setColor(dimmed(tint, IRON), Graphics.COLOR_TRANSPARENT);
        var long = mTall ? (STEPS * mRise - RAIL_HIGH) / rise : STEPS * mRun;
        for (var i = 1; (i + 1) * mRun <= long; i += STEPS_A_POST) {
            var along = (i + 1) * mRun;
            var z = z0 + along * c;
            var x = x0 - along * s;
            if (z < RAIL_NEAREST || x > z + POST_WIDE || -x > z + POST_WIDE) { continue; }
            var scale = focal / z;
            var foot = eye - (i + 1) * mRise;
            dc.fillRectangle(middle + (x - POST_WIDE / 2) * scale, horizon + (foot - RAIL_HIGH) * scale, POST_WIDE * scale + 1, RAIL_HIGH * scale + 1);
        }
        var from = 0.1;
        var to = long;
        if (z0 + from * c < RAIL_NEAREST) { from = c > 0 ? (RAIL_NEAREST - z0) / c : to; }
        if (z0 + to * c < RAIL_NEAREST) { to = c < 0 ? (RAIL_NEAREST - z0) / c : from; }
        if (to - from < 0.02) { return; }
        var za = z0 + from * c;
        var zb = z0 + to * c;
        var xa = middle + focal * (x0 - from * s) / za;
        var xb = middle + focal * (x0 - to * s) / zb;
        var ya = horizon + focal * (eye - from * rise - RAIL_HIGH) / za;
        var yb = horizon + focal * (eye - to * rise - RAIL_HIGH) / zb;
        var thickA = RAIL_THICK * focal / za + 1;
        var thickB = RAIL_THICK * focal / zb + 1;
        dc.fillPolygon([[xa, ya], [xb, yb], [xb, yb + thickB], [xa, ya + thickA]] as Array<Graphics.Point2D>);
        if (near > 1) { return; }
        dc.setColor(dimmed(tint, IRON_LIT), Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon([[xa, ya], [xb, yb], [xb, yb + thickB * 0.35], [xa, ya + thickA * 0.35]] as Array<Graphics.Point2D>);
    }
}
