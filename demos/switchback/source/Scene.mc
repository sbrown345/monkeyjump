import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const FOCAL = 270.0;
// The horizon on a level road, as a part of the screen from its top.
const HORIZON = 0.40;
// Nothing nearer than this is on the screen, except on a crest.
const ROAD_CUT = 2.3;
const WALL_CUT = 2.0;
const STRIPS = 9;
const LAYERS = 2;
// Sections in sight: these many of 8 m, then of 16, then of 32.
const FINE = 3;
const MIDDLING = 6;
const MOST_SECTIONS = 10;
// Farther off, the road painted on the land is enough.
const ROAD_SEEN = 118.0;
// Farther off, trees and rails are a few pixels.
const THINGS_SEEN = 90.0;
const SMALL_WALLS_FROM = 24.0;
const TURN = 6.2831853;
const DARK = 0x0C0A09;
const MOST_TWIST = 0.04;
const TREES_WIDE = 512;
const TREES_HIGH = 30;
// Metres ahead where the headlamps' pool is matched to the road.
const BEAM_AT = 13.0;
// Lamps nearer than this are mirrored no larger.
const SHEEN_MOST = 46.0;
const SHINES_FROM = 5;
const LAMPS_OFF = 0xA05858;
const BRAKE_HALF_WIDE = 44;
const BRAKE_HALF_HIGH = 28;
const NEAR_LAND = 0x23231A;
const ROOF_ACROSS = 0.825;
const ROOF_HIGH = 5.2;

typedef Look as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode };

enum { NEAR_ROAD, FAR_ROAD, ROOF }

// What the camera sees, drawn far to near. Fields are read once a frame and handed down: on the watch a field costs as much as 15 sums.
class Scene {
    var x as Float = 0.0;
    var y as Float = 0.0;
    var h as Float = 0.0;
    var heading as Float = 0.0;
    var sin as Float = 0.0;
    var cos as Float = 1.0;
    var horizon as Float = 0.0;
    var node as Number = 0;
    // For DevTools: counts of this frame, and every section and strip in the order they were drawn.
    var quads as Number = 0;
    var panels as Number = 0;
    var things as Number = 0;
    var order as Array<Number> = [] as Array<Number>;
    var sections as Number = 0;
    var nodeOf as Array<Number> = new [MOST_SECTIONS] as Array<Number>;
    private var mTrack as Track;
    private var mGround as Ground;
    private var mFamilies as Array<Family>;
    private var mWalls as Array<Panel>;
    private var mViews as Array<Views>;
    private var mCoupe as Coupe;
    private var mSky as Picture;
    private var mValley as Picture;
    private var mLights as Array<Picture>;
    private var mMiddle as Float;
    var metresSeenASidePerMetre as Float;
    private var mWide as Number;
    private var mHigh as Number;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as Look;
    private var mReach as Float = Math.ln(FARTHEST).toFloat();
    private var mStripScale as Float = (STRIPS / Math.ln(FARTHEST / NEAREST)).toFloat();
    // The road's cross section where each section begins, near to far, in metres from the camera, and the step to its right edge.
    private var mZ as Array<Float> = new [MOST_SECTIONS] as Array<Float>;
    private var mX as Array<Float> = new [MOST_SECTIONS] as Array<Float>;
    private var mH as Array<Float> = new [MOST_SECTIONS] as Array<Float>;
    private var mStepZ as Array<Float> = new [MOST_SECTIONS] as Array<Float>;
    private var mStepX as Array<Float> = new [MOST_SECTIONS] as Array<Float>;
    private var mStepH as Array<Float> = new [MOST_SECTIONS] as Array<Float>;
    // The mountain's rise there for each metre across the view, and for each metre away.
    private var mLand as Array<Float> = new [MOST_SECTIONS] as Array<Float>;
    private var mClimb as Array<Float> = new [MOST_SECTIONS] as Array<Float>;
    private var mFirst as Array<Number> = new [STRIPS] as Array<Number>;
    private var mNext as Array<Number> = new [MOST_SECTIONS] as Array<Number>;
    private var mRows as Array<Float> = new [STRIPS + 1] as Array<Float>;
    private var mLeans as Array<Float> = new [STRIPS + 1] as Array<Float>;

    function initialize(track as Track, kit as Kit, width as Number, height as Number) {
        mTrack = track;
        mFamilies = kit.families;
        mWalls = kit.walls;
        mViews = kit.views;
        mCoupe = kit.coupe;
        mSky = kit.sky as Picture;
        mValley = kit.valley as Picture;
        mLights = kit.lights;
        mWide = width;
        mHigh = height;
        mMiddle = width / 2.0;
        metresSeenASidePerMetre = mMiddle / FOCAL;
        mGround = new Ground(kit.ground as Picture, STRIPS, LAYERS, FOCAL, width);
        mLook = {:transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    // Which piece of road in sight a node lies on, or -1.
    function pieceOf(at as Number) as Number {
        var nodes = nodeOf;
        var from = nodes[0];
        var ahead = (at - from + NODES) % NODES;
        var last = sections - 1;
        if (ahead >= (nodes[last] - from + NODES) % NODES) { return -1; }
        for (var j = last - 1; j > 0; j--) {
            if (ahead >= (nodes[j] - from + NODES) % NODES) { return j; }
        }
        return 0;
    }

    private function walk(t as Track) as Number {
        var xs = t.xs;
        var ys = t.ys;
        var hs = t.hs;
        var ax = t.acrossX;
        var ay = t.acrossY;
        var banks = t.banks;
        var outZ = mZ;
        var outX = mX;
        var outH = mH;
        var stepZ = mStepZ;
        var stepX = mStepX;
        var stepH = mStepH;
        var lands = t.lands;
        var outLand = mLand;
        var outClimb = mClimb;
        var nodes = nodeOf;
        var s = sin;
        var c = cos;
        var px = x;
        var py = y;
        var ph = h;
        var at = (node / 2 * 2 + NODES - 2) % NODES;
        var j = 0;
        while (j < MOST_SECTIONS) {
            var dx = xs[at] - px;
            var dy = ys[at] - py;
            var z = dx * s + dy * c;
            outZ[j] = z;
            outX[j] = dx * c - dy * s;
            outH[j] = hs[at] - ph;
            dx = ax[at];
            dy = ay[at];
            var away = dx * s + dy * c;
            var across = dx * c - dy * s;
            stepZ[j] = away * RIBBON_HALF;
            stepX[j] = across * RIBBON_HALF;
            stepH[j] = banks[at] * RIBBON_HALF;
            var land = lands[at];
            outLand[j] = land * across;
            outClimb[j] = land * away;
            nodes[j] = at;
            j++;
            if (z > ROAD_SEEN) { break; }
            if (j < FINE) {
                at += 2;
            } else if (j < MIDDLING) {
                at = (at / 4 + 1) * 4;
            } else {
                at = (at / 8 + 1) * 8;
            }
            at %= NODES;
        }
        sections = j;
        return j;
    }

    // `cars` are hung on the pieces of road they stand on.
    function draw(dc as Graphics.Dc, cars as Cars, from as Number) as Void {
        if (DIAGNOSTICS) {
            quads = 0;
            panels = 0;
            things = 0;
            order = [] as Array<Number>;
        }
        var track = mTrack;
        var many = walk(track);
        cars.place(self, track, from);
        backdrop(dc);
        var zs = mZ;
        var hs = mH;
        var xs = mX;
        var steps = mStepH;
        var stepXs = mStepX;
        var stepZs = mStepZ;
        var ground = mGround;
        var edges = ground.edges;
        var rows = mRows;
        var leans = mLeans;
        var lands = mLand;
        var climbs = mClimb;
        var level = horizon;
        var middle = mMiddle;
        // How high the land lies where strips meet, taken from the road until it turns back.
        var at = 0;
        var zNear = zs[0];
        var zFar = zs[1];
        for (var i = STRIPS; i >= 0; i--) {
            var z = edges[i];
            while (zFar < z && at < many - 2) {
                var beyond = zs[at + 2];
                if (beyond <= zFar) { break; }
                at++;
                zNear = zFar;
                zFar = beyond;
            }
            var part = (z - zNear) / (zFar - zNear);
            var more = 0.0;
            if (part > 1) {
                // Past the end of the road in sight, the mountain goes on up or down.
                more = climbs[at + 1] * (z - zFar);
                part = 1.0;
            }
            if (part < 0) { part = 0.0; }
            var lean = lands[at] + (lands[at + 1] - lands[at]) * part;
            // Neighbouring strips can't lean very differently, or sky shows between them.
            if (i < STRIPS) {
                var near = -leans[i + 1];
                if (lean > near + MOST_TWIST) { lean = near + MOST_TWIST; }
                if (lean < near - MOST_TWIST) { lean = near - MOST_TWIST; }
            }
            var rise = hs[at] + more - (lean < 0 ? -lean : lean) * RIBBON_HALF;
            var off = xs[at];
            rows[i] = level - FOCAL * (rise + (hs[at + 1] - hs[at]) * part - lean * (off + (xs[at + 1] - off) * part)) / z;
            leans[i] = -lean;
        }
        // A piece of road and all on it is drawn right after the strip its near end stands on, so that crests hide what is behind them.
        var first = mFirst;
        var next = mNext;
        for (var i = 0; i < STRIPS; i++) { first[i] = -1; }
        var reach = mReach;
        var scale = mStripScale;
        zNear = zs[0];
        for (var i = 0; i < many - 1; i++) {
            var z = zNear;
            zNear = zs[i + 1];
            if (z < 1.0 && zNear < 1.0 && i > 0) { continue; }
            if (zNear < z) { z = zNear; }
            var strip = z <= NEAREST ? STRIPS - 1 : ((reach - Math.ln(z)) * scale).toNumber();
            if (strip < 0) { strip = 0; }
            next[i] = first[strip];
            first[strip] = i;
        }
        var c = cos;
        var s = sin;
        var flagsOf = track.flags;
        var nodes = nodeOf;
        // Under a roof there is no land to see, up to where the roof ends.
        var under = 0.0;
        for (var i = 1; i < many && (flagsOf[nodes[i] / 2] & ROOFED) != 0; i++) { under = zs[i + 1 < many ? i + 1 : i]; }
        if (under < zs[many - 1]) { ground.turn(x, y, s, c); } else { under = FARTHEST; }
        var plan = ground.plan;
        var looks = ground.looks;
        var turns = ground.turns;
        var sizes = ground.sizes;
        var high = mHigh;
        var tints = track.tints;
        var wallsOf = track.walls;
        var thingsOf = track.things;
        var headings = track.headings;
        var panes = mWalls;
        var views = mViews;
        var carsOn = cars.first;
        var ways = heading;
        var families = mFamilies;
        var nearRoad = families[NEAR_ROAD];
        var farRoad = families[FAR_ROAD];
        var look = mLook;
        var matrix = mMatrix;
        // The near end of the last piece drawn, which is most often the far end of the next.
        var had = -1;
        var x0 = 0.0;
        var z0 = 0.0;
        var h0 = 0.0;
        var sx0 = 0.0;
        var sz0 = 0.0;
        var sh0 = 0.0;
        var x1 = 0.0;
        var z1 = 0.0;
        var h1 = 0.0;
        var sx1 = 0.0;
        var sz1 = 0.0;
        var sh1 = 0.0;
        var foot = rows[0];
        for (var n = 0; n < STRIPS; n++) {
            var row = foot;
            foot = rows[n + 1];
            if (foot > row && row < high && edges[n] > under) {
                var size = sizes[n];
                var wide = size[0];
                var tall = (foot - row) * size[1];
                var lean = leans[n] * wide;
                turns[n].setMatrix([wide, 0.0, size[3], lean, tall, row - size[2] * tall - lean * (PLAN_WIDE / 2)]);
                dc.drawBitmap2(0, 0, plan, looks[n]);
                if (n == 0) {
                    // The wood on the skyline, which turns with the view and leans with the land.
                    var trees = mLights[LIGHT_TREES];
                    var slide = (heading * SKY_WIDE / Math.PI).toNumber() % TREES_WIDE;
                    if (slide < 0) { slide += TREES_WIDE; }
                    var skew = leans[0];
                    matrix.setMatrix([1.0, 0.0, -slide.toFloat(), skew, 1.0, row - TREES_HIGH + 4 - skew * (slide + middle)]);
                    look[:tintColor] = 0xFFFFFF;
                    dc.drawBitmap2(0, 0, trees, look);
                    if (slide > TREES_WIDE - mWide) {
                        matrix.setMatrix([1.0, 0.0, (TREES_WIDE - slide).toFloat(), skew, 1.0, row - TREES_HIGH + 4 + skew * (TREES_WIDE - slide - middle)]);
                        dc.drawBitmap2(0, 0, trees, look);
                    }
                }
                if (DIAGNOSTICS) { order.add(-1 - n); }
            }
            var i = first[n];
            while (i >= 0) {
                if (DIAGNOSTICS) { order.add(i); }
                var j = i + 1;
                if (j == had) {
                    x1 = x0;
                    z1 = z0;
                    h1 = h0;
                    sx1 = sx0;
                    sz1 = sz0;
                    sh1 = sh0;
                } else {
                    x1 = xs[j];
                    z1 = zs[j];
                    h1 = hs[j];
                    sx1 = stepXs[j];
                    sz1 = stepZs[j];
                    sh1 = steps[j];
                }
                had = i;
                x0 = xs[i];
                z0 = zs[i];
                h0 = hs[i];
                sx0 = stepXs[i];
                sz0 = stepZs[i];
                sh0 = steps[i];
                var number = nodes[i] / 2;
                var tint = tints[number];
                look[:tintColor] = tint;
                if (i >= FINE && z0 - sz0 > ROAD_CUT && z0 + sz0 > ROAD_CUT && z1 - sz1 > ROAD_CUT && z1 + sz1 > ROAD_CUT) {
                    var a = FOCAL / (z0 - sz0);
                    var b = FOCAL / (z0 + sz0);
                    var d = FOCAL / (z1 - sz1);
                    var e = FOCAL / (z1 + sz1);
                    var ay = level - (h0 - sh0) * a;
                    var by = level - (h0 + sh0) * b;
                    var dy = level - (h1 - sh1) * d;
                    var ey = level - (h1 + sh1) * e;
                    if (dy < ay || ey < by) {
                        quad(dc, farRoad, matrix, look, middle + (x0 - sx0) * a, ay, middle + (x0 + sx0) * b, by, middle + (x1 - sx1) * d, dy, middle + (x1 + sx1) * e, ey);
                    }
                } else {
                    half(dc, nearRoad, matrix, look, level, middle, high, x0, z0, h0, x0 - sx0, z0 - sz0, h0 - sh0, x1, z1, h1, x1 - sx1, z1 - sz1, h1 - sh1);
                    half(dc, nearRoad, matrix, look, level, middle, high, x0, z0, h0, x0 + sx0, z0 + sz0, h0 + sh0, x1, z1, h1, x1 + sx1, z1 + sz1, h1 + sh1);
                }
                if ((flagsOf[number] & ROOFED) != 0) {
                    look[:tintColor] = 0xFFFFFF;
                    roof(dc, families[ROOF], matrix, look, level, middle,
                        x0 - ROOF_ACROSS * sx0, z0 - ROOF_ACROSS * sz0, x0 + ROOF_ACROSS * sx0, z0 + ROOF_ACROSS * sz0, h0 + ROOF_HIGH,
                        x1 - ROOF_ACROSS * sx1, z1 - ROOF_ACROSS * sz1, x1 + ROOF_ACROSS * sx1, z1 + ROOF_ACROSS * sz1, h1 + ROOF_HIGH);
                }
                var walls = wallsOf[number];
                var most = walls.size();
                var gate = -1;
                for (var k = 0; k < most; k += 4) {
                    var kind = walls[k] as Number;
                    if (kind >= FIRST_GATE) {
                        gate = kind;
                        break;
                    }
                    if (z0 > THINGS_SEEN && (kind == RAIL_WALL || kind == STONES_WALL)) { continue; }
                    var q = walls[k + 1] as Float;
                    var over = walls[k + 2] as Float;
                    look[:tintColor] = walls[k + 3] as Number;
                    wall(dc, panes, matrix, look, level, middle, kind, x0 + q * sx0, z0 + q * sz0, h0 + q * sh0 + over, x1 + q * sx1, z1 + q * sz1, h1 + q * sh1 + over);
                }
                look[:tintColor] = tint;
                var some = thingsOf[number];
                most = some.size();
                for (var k = 0; k < most; k += 4) {
                    var q = some[k + 1] as Float;
                    var z = z0 + q * sz0;
                    if (z < WALL_CUT || z > THINGS_SEEN) { continue; }
                    var size = FOCAL / z;
                    var across = x0 + q * sx0;
                    var left = middle + across * size;
                    if (left < -160 || left > 2 * middle + 160) { continue; }
                    var kind = views[some[k] as Number];
                    var top = level - (h0 + q * sh0 + (some[k + 3] as Float)) * size;
                    if (kind.card) {
                        view(dc, kind.shots[size > kind.near ? 0 : 1], matrix, look, left, top, size, 0.0);
                    } else {
                        view(dc, kind.shots[size > kind.near ? 0 : 1], matrix, look, left, top, size, headings[2 * number] - ways + (some[k + 2] as Float) - Math.atan2(across, z).toFloat());
                    }
                }
                if (carsOn[i] >= 0) { cars.drawOn(dc, self, i); }
                if (gate >= 0) {
                    var q = GATE_HALF[gate - FIRST_GATE] / RIBBON_HALF;
                    if (z0 - q * sz0 > ROAD_CUT && z0 + q * sz0 > ROAD_CUT) {
                        look[:tintColor] = 0xFFFFFF;
                        wall(dc, panes, matrix, look, level, middle, gate, x0 - q * sx0, z0 - q * sz0, h0, x0 + q * sx0, z0 + q * sz0, h0);
                    }
                }
                i = next[i];
            }
        }
    }

    private function backdrop(dc as Graphics.Dc) as Void {
        var level = horizon.toNumber();
        var flags = mTrack.flags;
        var nodes = nodeOf;
        var inside = (flags[nodes[1] / 2] & ROOFED) != 0;
        // The sky, the land and the road paint every pixel, so nothing is cleared first.
        if (inside) {
            dc.setColor(DARK, DARK);
            dc.clear();
            if ((flags[nodes[sections - 2] / 2] & ROOFED) != 0) { return; }
        } else if (level > SKY_TALL - SKY_BELOW) {
            dc.setColor(SKY, SKY);
            dc.fillRectangle(0, 0, mWide, level + SKY_BELOW - SKY_TALL);
        }
        // Under everything, for where the land falls away or doesn't reach.
        dc.setColor(NEAR_LAND, NEAR_LAND);
        dc.fillRectangle(0, level + SKY_BELOW + VALLEY_TALL - 1, mWide, mHigh);
        var pan = (heading * SKY_WIDE / Math.PI).toNumber() % SKY_WIDE;
        if (pan < 0) { pan += SKY_WIDE; }
        dc.drawBitmap(-pan, level + SKY_BELOW - SKY_TALL, mSky);
        dc.drawBitmap(-pan, level + SKY_BELOW, mValley);
        if (pan > SKY_WIDE - mWide) {
            dc.drawBitmap(SKY_WIDE - pan, level + SKY_BELOW - SKY_TALL, mSky);
            dc.drawBitmap(SKY_WIDE - pan, level + SKY_BELOW, mValley);
        }
    }

    // Half of a piece of road near the camera, given its middle and its edge at both ends. A corner behind the camera moves along its own edge until it's ahead, or towards the middle if that edge is all behind.
    private function half(dc as Graphics.Dc, family as Family, matrix as Graphics.AffineTransform, look as Look, level as Float, m as Float, high as Number,
            ax as Float, az as Float, ah as Float, bx as Float, bz as Float, bh as Float, dx as Float, dz as Float, dh as Float, ex as Float, ez as Float, eh as Float) as Void {
        if (dz < ROAD_CUT) {
            if (ez < ROAD_CUT) { return; }
            corner(dc, family, matrix, look, level, m, true, bx, bz, bh, ex, ez, eh, dx, dz, dh);
            return;
        }
        if (ez < ROAD_CUT) {
            corner(dc, family, matrix, look, level, m, false, ax, az, ah, dx, dz, dh, ex, ez, eh);
            return;
        }
        if (az < ROAD_CUT) {
            var k = (ROAD_CUT - az) / (dz - az);
            ax += (dx - ax) * k;
            ah += (dh - ah) * k;
            az = ROAD_CUT;
        }
        if (bz < ROAD_CUT) {
            var k = (ROAD_CUT - bz) / (ez - bz);
            bx += (ex - bx) * k;
            bh += (eh - bh) * k;
            bz = ROAD_CUT;
        }
        az = FOCAL / az;
        bz = FOCAL / bz;
        dz = FOCAL / dz;
        ez = FOCAL / ez;
        ax = m + ax * az;
        bx = m + bx * bz;
        dx = m + dx * dz;
        ex = m + ex * ez;
        var wide = 2 * m;
        if ((ax < 0 && bx < 0 && dx < 0 && ex < 0) || (ax > wide && bx > wide && dx > wide && ex > wide)) { return; }
        ah = level - ah * az;
        bh = level - bh * bz;
        dh = level - dh * dz;
        eh = level - eh * ez;
        if ((ah < dh && bh < eh) || (dh > high && eh > high)) { return; }
        quad(dc, family, matrix, look, ax, ah, bx, bh, dx, dh, ex, eh);
    }

    // The corner of a piece of road that is still ahead when a whole side has gone behind the camera: a triangle, drawn as half of a parallelogram.
    private function corner(dc as Graphics.Dc, family as Family, matrix as Graphics.AffineTransform, look as Look, level as Float, m as Float, outer as Boolean,
            ax as Float, az as Float, ah as Float, dx as Float, dz as Float, dh as Float, ex as Float, ez as Float, eh as Float) as Void {
        if (az < ROAD_CUT) {
            var k = (ROAD_CUT - az) / (dz - az);
            ax += (dx - ax) * k;
            ah += (dh - ah) * k;
            az = ROAD_CUT;
        }
        var k = (ROAD_CUT - ez) / (dz - ez);
        ex = m + (ex + (dx - ex) * k) * FOCAL / ROAD_CUT;
        eh = level - (eh + (dh - eh) * k) * FOCAL / ROAD_CUT;
        ax = m + ax * FOCAL / az;
        ah = level - ah * FOCAL / az;
        dx = m + dx * FOCAL / dz;
        dh = level - dh * FOCAL / dz;
        var bx = ax + ex - dx;
        var by = ah + eh - dh;
        if (outer) {
            quad(dc, family, matrix, look, bx, by, ax, ah, ex, eh, dx, dh);
        } else {
            quad(dc, family, matrix, look, ax, ah, bx, by, dx, dh, ex, eh);
        }
    }

    private function roof(dc as Graphics.Dc, family as Family, matrix as Graphics.AffineTransform, look as Look, level as Float, m as Float,
            xl as Float, zl as Float, xr as Float, zr as Float, near as Float, gl as Float, fl as Float, gr as Float, fr as Float, far as Float) as Void {
        if (fl < ROAD_CUT || fr < ROAD_CUT) { return; }
        if (zl < ROAD_CUT) {
            xl += (gl - xl) * (ROAD_CUT - zl) / (fl - zl);
            zl = ROAD_CUT;
        }
        if (zr < ROAD_CUT) {
            xr += (gr - xr) * (ROAD_CUT - zr) / (fr - zr);
            zr = ROAD_CUT;
        }
        zl = FOCAL / zl;
        zr = FOCAL / zr;
        fl = FOCAL / fl;
        fr = FOCAL / fr;
        quad(dc, family, matrix, look, m + xl * zl, level - near * zl, m + xr * zr, level - near * zr, m + gl * fl, level - far * fl, m + gr * fr, level - far * fr);
    }

    // Lays a square texture on four corners of the screen, in perspective: near left, near right, far left, far right.
    private function quad(dc as Graphics.Dc, family as Family, matrix as Graphics.AffineTransform, look as Look, ax as Float, ay as Float, bx as Float, by as Float,
            dx as Float, dy as Float, ex as Float, ey as Float) as Void {
        var x1 = bx - ex;
        var y1 = by - ey;
        var x2 = dx - ex;
        var y2 = dy - ey;
        var sx = ax - bx + ex - dx;
        var sy = ay - by + ey - dy;
        var den = x1 * y2 - x2 * y1;
        if (den == 0) { return; }
        var g = 1 + (sx * y2 - x2 * sy) / den;
        var h = 1 + (x1 * sy - sx * y1) / den;
        if (h < 0.05 || g < 0.05) { return; }
        if (h < 1) {
            // Its far end is the nearer one. The textures look the same from both ends.
            var t = ax; ax = dx; dx = t;
            t = ay; ay = dy; dy = t;
            t = bx; bx = ex; ex = t;
            t = by; by = ey; ey = t;
            g = (g + h - 1) / h;
            h = 1 / h;
            if (g < 0.05) { return; }
        }
        var gi = (Math.ln(g) / QUAD_STEP + 100.5).toNumber() - 100 + QUAD_G;
        var hi = (Math.ln(h) / QUAD_STEP + 0.5).toNumber();
        if (hi > QUAD_H) { hi = QUAD_H; }
        if (gi > 2 * QUAD_G) { gi = 2 * QUAD_G; }
        if (gi < 0) { gi = 0; }
        var p = family.shots[gi * (QUAD_H + 1) + hi];
        x1 = p[1] as Float;
        y1 = p[2] as Float;
        x2 = p[3] as Float;
        y2 = p[4] as Float;
        sx = p[5] as Float;
        sy = p[6] as Float;
        g = p[7] as Float;
        h = p[8] as Float;
        var p8 = p[9] as Float;
        var p9 = p[10] as Float;
        var p10 = p[11] as Float;
        var p11 = p[12] as Float;
        matrix.setMatrix([
            x1 * ax + y1 * bx + x2 * dx + y2 * ex, sx * ax + sy * bx + g * dx + h * ex, p8 * ax + p9 * bx + p10 * dx + p11 * ex,
            x1 * ay + y1 * by + x2 * dy + y2 * ey, sx * ay + sy * by + g * dy + h * ey, p8 * ay + p9 * by + p10 * dy + p11 * ey
        ]);
        if (DIAGNOSTICS) { quads++; }
        dc.drawBitmap2(0, 0, p[0] as Picture, look);
    }

    // An upright wall between two places on the ground.
    private function wall(dc as Graphics.Dc, panes as Array<Panel>, matrix as Graphics.AffineTransform, look as Look, level as Float, middle as Float, kind as Number,
            x0 as Float, z0 as Float, h0 as Float, x1 as Float, z1 as Float, h1 as Float) as Void {
        if (z0 < WALL_CUT) {
            if (z1 < WALL_CUT + 0.5) { return; }
            var k = (WALL_CUT - z0) / (z1 - z0);
            x0 += (x1 - x0) * k;
            h0 += (h1 - h0) * k;
            z0 = WALL_CUT;
        } else if (z1 < WALL_CUT) {
            if (z0 < WALL_CUT + 0.5) { return; }
            var k = (WALL_CUT - z1) / (z0 - z1);
            x1 += (x0 - x1) * k;
            h1 += (h0 - h1) * k;
            z1 = WALL_CUT;
        }
        var s0 = FOCAL / z0;
        var s1 = FOCAL / z1;
        x0 = middle + x0 * s0;
        x1 = middle + x1 * s1;
        if (x0 > x1) {
            var t = x0; x0 = x1; x1 = t;
            t = s0; s0 = s1; s1 = t;
            t = h0; h0 = h1; h1 = t;
            t = z0; z0 = z1; z1 = t;
        }
        var across = x1 - x0;
        if (x1 < 0 || x0 > 2 * middle || across < 1) { return; }
        h0 = level - h0 * s0;
        h1 = level - h1 * s1;
        var pane = panes[z0 > SMALL_WALLS_FROM && z1 > SMALL_WALLS_FROM ? kind + WALL_KINDS : kind];
        var most = pane[0] as Number;
        var g = (Math.ln(z1 / z0) / SLANT_STEP + 100.5).toNumber() - 100;
        if (g > most) { g = most; }
        if (g < -most) { g = -most; }
        var wide = pane[1] as Float;
        var high = pane[2] as Float;
        if (s1 > s0) { s0 = s1; }
        matrix.setMatrix([(across + 0.8) * wide, 0.0, x0, (h1 - h0) * wide, s0 * (pane[3] as Float), h0 - s0 * high + 1]);
        if (DIAGNOSTICS) { panels++; }
        dc.drawBitmap2(0, 0, pane[4 + g + most] as Picture, look);
    }

    function shadow(dc as Graphics.Dc, cx as Float, cz as Float, ch as Float) as Void {
        var scale = FOCAL / cz;
        dc.setFill(0xC0060508);
        dc.fillEllipse(mMiddle + cx * scale, horizon - ch * scale, 1.25 * scale, 2.3 * -ch * scale / cz + 1);
    }

    function rival(dc as Graphics.Dc, car as Rival, paint as Number, cx as Float, cz as Float, ch as Float) as Void {
        var scale = FOCAL / cz;
        var look = mLook;
        var light = look[:tintColor] as Number;
        var turn = car.heading - heading - Math.atan2(cx, cz).toFloat();
        var set = mCoupe.setFor(cz, car.shownSet);
        car.shownSet = set;
        if (DIAGNOSTICS) { things++; }
        mCoupe.draw(dc, look, set, mMiddle + cx * scale, horizon - ch * scale, scale, cz, turn, car.climb * Math.cos(turn).toFloat() - ch / cz, 0.0, Coupe.under(light, paint), 0xFFFFFF);
        look[:transform] = mMatrix;
        look[:tintColor] = light;
    }

    // The lamps mirrored in the road and the player's headlamps on it, over all but the player's car. `turn` is how far that points to the right of the view.
    function glow(dc as Graphics.Dc, turn as Float) as Void {
        var track = mTrack;
        var nodes = nodeOf;
        var shines = track.shines;
        var level = horizon;
        var middle = mMiddle;
        var look = mLook;
        var many = sections - 1;
        var sheen = mLights[LIGHT_SHEEN];
        look[:tintColor] = 0xFFFFFF;
        for (var i = many < SHINES_FROM ? many : SHINES_FROM; i > 0; i--) {
            var some = shines[nodes[i] / 2];
            for (var k = 0; k < some.size(); k++) {
                var q = some[k];
                var z = mZ[i] + q * mStepZ[i];
                if (z < 4.5) { continue; }
                var size = FOCAL / z;
                var x = middle + (mX[i] + q * mStepX[i]) * size;
                var y = level - (mH[i] + q * mStepH[i]) * size;
                if (size > SHEEN_MOST) { size = SHEEN_MOST; }
                mMatrix.setMatrix([size * 0.05, 0.0, x - size * 0.8, 0.0, size * 0.05, y - size * 0.9]);
                dc.drawBitmap2(0, 0, sheen, look);
            }
        }
        // Follows the road's height where the light falls.
        var i = 1;
        while (i < many - 1 && mZ[i + 1] < BEAM_AT) { i++; }
        var part = (BEAM_AT - mZ[i]) / (mZ[i + 1] - mZ[i]);
        if (part > 1 || part < 0) { part = 1.0; }
        var lift = (mH[i] + (mH[i + 1] - mH[i]) * part + CAMERA_HIGH) * FOCAL / BEAM_AT;
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(middle - BEAM_HALF + turn * FOCAL * 0.7, level + BEAM_TOP - lift, mLights[LIGHT_BEAM]);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    // `sweep` is how far a lamp's light has passed over the car, from 0 at the nose to 1 at the tail, or less than 0.
    function player(dc as Graphics.Dc, down as Float, turn as Float, tilt as Float, roll as Float, tint as Number, brake as Boolean, sweep as Float) as Void {
        var foot = horizon + down * FOCAL / CAMERA_BACK;
        var scale = FOCAL / CAMERA_BACK;
        var lights = mLights;
        var middle = mMiddle;
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        var glow = lights[brake ? LIGHT_TAIL_BRAKE : LIGHT_TAIL];
        // On the road behind the bumper, which is nearer than the middle of the car.
        dc.drawBitmap(middle - glow.getWidth() / 2 - turn * 90, foot + 58 - glow.getHeight() / 2, glow);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
        var coupe = mCoupe;
        var look = mLook;
        coupe.draw(dc, look, CLOSE_VIEWS, middle, foot, scale, CAMERA_BACK, turn, tilt, roll, Coupe.under(tint, PAINTS[0]), LAMPS_OFF);
        look[:transform] = mMatrix;
        if (DIAGNOSTICS) { things++; }
        var lamps = coupe.spots[coupe.viewAt(CLOSE_VIEWS, turn)];
        var way = turn < 0 ? -scale : scale;
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        if (brake) {
            glow = lights[LIGHT_BRAKE];
            for (var i = 0; i < lamps.size(); i += 2) {
                var x = lamps[i] * way;
                dc.drawBitmap(middle + x - BRAKE_HALF_WIDE, foot - lamps[i + 1] * scale + roll * x - BRAKE_HALF_HIGH, glow);
            }
        }
        if (sweep >= 0) { dc.drawBitmap(middle - 60 + turn * 30 * (1 - 2 * sweep), foot - scale * (2.35 - 1.1 * sweep) - 22, lights[LIGHT_SWEEP]); }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    // Draws the photograph nearest to how the model is turned from the line of sight, with its foot at this place on the screen.
    private function view(dc as Graphics.Dc, shots as Array, matrix as Graphics.AffineTransform, look as Look, px as Float, py as Float, scale as Float, turn as Float) as Void {
        var nearest = shots[1] as Array<Number>?;
        var i = 2;
        var flip = false;
        if (nearest != null) {
            var part = turn / TURN + 100.5;
            part -= part.toNumber();
            i = nearest[(part * LOOKUPS_A_TURN).toNumber()];
            flip = part < 0.5;
        }
        var k = scale / (shots[0] as Float);
        var fx = shots[i + 1] as Float;
        var fy = shots[i + 2] as Float;
        var across = flip ? -k : k;
        matrix.setMatrix([across, 0.0, px - across * fx, 0.0, k, py - k * fy]);
        if (DIAGNOSTICS) { things++; }
        dc.drawBitmap2(0, 0, shots[i] as Picture, look);
    }
}
