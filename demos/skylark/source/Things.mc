import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const SIDES = 8;
const BRIDGE_SPANS = 12;
const BRIDGE_NEAREST = 7.0;
const BRIDGE_SEEN = 1150.0;
const BRIDGE_TALL = 35.0;
// Farther than this, four arches are drawn as one.
const BRIDGE_FAR = 330.0;
const FOUR_WIDE = 128;
const FOUR_TALL = 32;
const DECK_TOP = 34.0;
const DECK_FOOT = 30.0;
const ARCH_FOOT = 9.0;
const ARCH_HALF = 18.8;
const LAMPS = 9;
const LAMPS_SEEN = 1100.0;

// What stands in the valley, drawn over the land from far to near: trees, houses, the viaduct, balloons and gates.
class Things {
    var drawn as Number = 0;
    // By kind, then by the side it is seen from.
    private var mPictures as Array<Array<Picture> > = [] as Array<Array<Picture> >;
    // The viaduct's sunny and shaded sides: one arch, and four small ones.
    private var mSpans as Array<Picture> = [] as Array<Picture>;
    private var mGate as Picture?;
    private var mLand as Land;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode };
    private var mTinted as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode, :tintColor as Graphics.ColorType };
    private var mHalf as Float;
    private var mHidden as Array<Boolean> = new [64] as Array<Boolean>;
    private var mFrom as Array<Number> = [] as Array<Number>;
    private var mTurn as Number = 0;
    private var mBridgeHidden as Boolean = false;
    private var mBalloonHidden as Array<Boolean> = [false, false, false] as Array<Boolean>;
    private var mGateHidden as Boolean = false;

    function initialize(land as Land, width as Number) {
        mLand = land;
        mHalf = width / 2.0;
        mLook = {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        mTinted = {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR, :tintColor => 0xFFFFFF};
    }

    function steps() as Number {
        return KIND_SIZES.size() + 1;
    }

    function load(i as Number) as Void {
        if (i < KIND_SIZES.size()) {
            var sheet = WatchUi.loadResource(kindIds()[i]) as WatchUi.BitmapResource;
            var size = KIND_SIZES[i];
            var made = [] as Array<Picture>;
            for (var k = 0; k < SIDES; k++) {
                var one = blank(size[0], size[1]);
                one.getDc().drawBitmap(-k * size[0], 0, sheet);
                made.add(one);
            }
            mPictures.add(made);
            return;
        }
        var ids = [Rez.Drawables.span_lit, Rez.Drawables.span_dark];
        for (var k = 0; k < 2; k++) {
            var from = WatchUi.loadResource(ids[k]) as WatchUi.BitmapResource;
            var one = blank(from.getWidth(), from.getHeight());
            one.getDc().drawBitmap(0, 0, from);
            mSpans.add(one);
        }
        for (var k = 0; k < 2; k++) {
            var four = blank(FOUR_WIDE, FOUR_TALL);
            var one = mSpans[k];
            var dc = four.getDc();
            var part = FOUR_WIDE / 4.0 / one.getWidth();
            for (var j = 0; j < 4; j++) {
                mMatrix.setMatrix([part, 0.0, j * FOUR_WIDE / 4.0, 0.0, FOUR_TALL / one.getHeight().toFloat(), 0.0]);
                dc.drawBitmap2(0, 0, one, mLook);
            }
            mSpans.add(four);
        }
        var ring = WatchUi.loadResource(Rez.Drawables.gate) as WatchUi.BitmapResource;
        var gate = Graphics.createBufferedBitmap({:width => ring.getWidth(), :height => ring.getHeight(), :alphaBlending => Graphics.ALPHA_BLENDING_FULL}).get() as Picture;
        gate.getDc().drawBitmap(0, 0, ring);
        mGate = gate;
    }

    function draw(dc as Graphics.Dc, s as Scene, x as Float, y as Float, h as Float, heading as Float, course as Course) as Void {
        drawn = 0;
        mTurn++;
        if (mLand.things != mFrom) {
            mFrom = mLand.things;
            for (var i = 0; i < mHidden.size(); i++) { mHidden[i] = false; }
        }
        lamps(dc, s, x, y, h);
        bridge(dc, s, x, y, h);
        small(dc, s, x, y, h, heading);
        balloons(dc, s, x, y, h, heading);
        gates(dc, s, x, y, h, course);
    }

    private function small(dc as Graphics.Dc, sc as Scene, ex as Float, ey as Float, eh as Float, heading as Float) as Void {
        var things = mFrom;
        var behind = mHidden;
        var many = things.size() / 2;
        var s = sc.sin;
        var c = sc.cos;
        var cr = sc.rollCos;
        var sr = sc.rollSin;
        var level = sc.level;
        var half = mHalf;
        var side = heading * SIDES / WAY_ROUND + 0.5 + SIDES * 2;
        var land = mLand;
        // One of them a turn, every other frame.
        if (mTurn % 2 == 0 && many > 0) {
            var n = mTurn / 2 % many;
            var at = things[2 * n];
            behind[n] = land.hides(ex, ey, eh, (at & 4095).toFloat(), ((at >> 12) & 4095).toFloat(), (things[2 * n + 1] & 8191) * 0.1 + 9, 3);
        }
        for (var n = 0; n < many; n++) {
            var at = things[2 * n];
            var dx = (at & 4095) - ex;
            var dy = ((at >> 12) & 4095) - ey;
            var z = dx * s + dy * c;
            if (z < 9 || z > 360) { continue; }
            var across = dx * c - dy * s;
            var out = SPREAD * z + 12;
            if (across > out || across < -out || behind[n]) { continue; }
            var kind = (at >> 24) & 15;
            var size = KIND_SIZES[kind];
            var more = things[2 * n + 1];
            var q = FOCAL / z;
            var scale = size[2] * 0.1 / size[0] * q;
            var px = across * q - size[0] * scale / 2;
            var py = level + (eh - (more & 8191) * 0.1 + 0.8) * q - size[1] * scale;
            if (py > half) { continue; }
            var k = (side - ((more >> 13) & 255) * SIDES / 256.0).toNumber() % SIDES;
            mMatrix.setMatrix([cr * scale, -sr * scale, half + cr * px - sr * py, sr * scale, cr * scale, half + sr * px + cr * py]);
            dc.drawBitmap2(0, 0, mPictures[kind][k], mLook);
            drawn++;
        }
    }

    private function balloons(dc as Graphics.Dc, sc as Scene, ex as Float, ey as Float, eh as Float, heading as Float) as Void {
        var which = mTurn % 3;
        var b = BALLOONS[which];
        if (mTurn % 4 == 0) { mBalloonHidden[which] = mLand.hides(ex, ey, eh, b[0], b[1], b[2], 5); }
        var size = KIND_SIZES[KIND_BALLOON];
        var k = (heading * SIDES / WAY_ROUND + 0.5 + SIDES * 2).toNumber() % SIDES;
        for (var i = 0; i < 3; i++) {
            if (mBalloonHidden[i]) { continue; }
            b = BALLOONS[i];
            var dx = b[0] - ex;
            var dy = b[1] - ey;
            var z = dx * sc.sin + dy * sc.cos;
            if (z < 12 || z > 2200) { continue; }
            var across = dx * sc.cos - dy * sc.sin;
            if (across.abs() > SPREAD * z + 10) { continue; }
            var q = FOCAL / z;
            var scale = size[2] * 0.1 / size[0] * q;
            var px = across * q - size[0] * scale / 2;
            var py = sc.level + (eh - b[2]) * q - size[1] * scale;
            mTinted[:tintColor] = BALLOON_COLOURS[i];
            mMatrix.setMatrix([sc.rollCos * scale, -sc.rollSin * scale, mHalf + sc.rollCos * px - sc.rollSin * py, sc.rollSin * scale, sc.rollCos * scale, mHalf + sc.rollSin * px + sc.rollCos * py]);
            dc.drawBitmap2(0, 0, mPictures[KIND_BALLOON][k], mTinted);
            drawn++;
        }
    }

    private function gates(dc as Graphics.Dc, sc as Scene, ex as Float, ey as Float, eh as Float, course as Course) as Void {
        var all = course.gates;
        for (var i = course.next + 1; i >= course.next; i--) {
            if (i >= all.size()) { continue; }
            var g = all[i];
            var first = i == course.next;
            var dx = g[0] - ex;
            var dy = g[1] - ey;
            var z = dx * sc.sin + dy * sc.cos;
            if (first && mTurn % 4 == 2) { mGateHidden = mLand.hides(ex, ey, eh, g[0], g[1], g[2], 6); }
            if (z < 13 || z > 1500 || (first ? mGateHidden : z > 700)) { continue; }
            var x = dx * sc.cos - dy * sc.sin;
            if (x.abs() > SPREAD * z + 12) { continue; }
            var turn = Math.atan2(sc.sin, sc.cos).toFloat() - g[3];
            var wide = g[4] * 1.144;
            var ux = Math.cos(turn).toFloat() * wide;
            var uz = Math.sin(turn).toFloat() * wide;
            var qa = FOCAL / (z - uz);
            var qb = FOCAL / (z + uz);
            var up = eh - g[2];
            // From the middle of its left edge to that of its right, and from its middle down.
            var ax = (x - ux) * qa;
            var ay = up * qa;
            var bx = (x + ux) * qb;
            var by = up * qb;
            var tall = wide * FOCAL / z / 48;
            var ex_ = (bx - ax) / 96;
            var ey_ = (by - ay) / 96;
            var px = (ax + bx) / 2 - ex_ * 48;
            var py = (ay + by) / 2 - ey_ * 48 - tall * 48 + sc.level;
            var cr = sc.rollCos;
            var sr = sc.rollSin;
            mMatrix.setMatrix([cr * ex_ - sr * ey_, -sr * tall, mHalf + cr * px - sr * py, sr * ex_ + cr * ey_, cr * tall, mHalf + sr * px + cr * py]);
            mTinted[:tintColor] = first ? 0xFFFFFF : 0x909AB0;
            dc.drawBitmap2(0, 0, mGate as Picture, mTinted);
            drawn++;
        }
    }

    // Twelve arches, each a picture laid between its two ends.
    private function bridge(dc as Graphics.Dc, sc as Scene, ex as Float, ey as Float, eh as Float) as Void {
        var s = sc.sin;
        var c = sc.cos;
        var dx = BRIDGE_X - ex;
        var dy = BRIDGE_Y - ey;
        var z0 = dx * s + dy * c;
        var x0 = dx * c - dy * s;
        var ax = BRIDGE_EAST;
        var ay = BRIDGE_NORTH;
        var zs = (ax * s + ay * c) * BRIDGE_SPAN;
        var xs = (ax * c - ay * s) * BRIDGE_SPAN;
        var zn = z0 + zs * BRIDGE_SPANS;
        if ((z0 < BRIDGE_NEAREST && zn < BRIDGE_NEAREST) || (z0 > BRIDGE_SEEN && zn > BRIDGE_SEEN)) { return; }
        if (mTurn % 8 == 3) {
            mBridgeHidden = mLand.hides(ex, ey, eh, BRIDGE_X + ax * BRIDGE_SPAN * 5, BRIDGE_Y + ay * BRIDGE_SPAN * 5, DECK_TOP, 6)
                && mLand.hides(ex, ey, eh, BRIDGE_X + ax * BRIDGE_SPAN * 9, BRIDGE_Y + ay * BRIDGE_SPAN * 9, DECK_TOP, 6);
        }
        if (mBridgeHidden) { return; }
        // The sunny side faces south-west.
        var sunny = (ex - BRIDGE_X) * ay - (ey - BRIDGE_Y) * ax < 0;
        var many = (z0 < zn ? z0 : zn) > BRIDGE_FAR ? 4 : 1;
        var picture = mSpans[(sunny ? 0 : 1) + (many > 1 ? 2 : 0)];
        zs *= many;
        xs *= many;
        many = BRIDGE_SPANS / many;
        var from = zs > 0 ? many - 1 : 0;
        var by = zs > 0 ? -1 : 1;
        var level = sc.level;
        var cr = sc.rollCos;
        var sr = sc.rollSin;
        var half = mHalf;
        var wide = picture.getWidth().toFloat();
        var high = picture.getHeight();
        for (var n = 0; n < many; n++) {
            var i = from + by * n;
            var za = z0 + zs * i;
            var zb = za + zs;
            if (za < BRIDGE_NEAREST || zb < BRIDGE_NEAREST) { continue; }
            var qa = FOCAL / za;
            var qb = FOCAL / zb;
            var pa = (x0 + xs * i) * qa;
            var pb = (x0 + xs * (i + 1)) * qb;
            var left = pa;
            if ((pa > half && pb > half) || (pa < -half && pb < -half)) { continue; }
            // Leans with both its edges; upright by their middle.
            var topA = (eh - BRIDGE_TALL) * qa;
            var topB = (eh - BRIDGE_TALL) * qb;
            var tall = BRIDGE_TALL * (qa + qb) / 2;
            var middle = ((topA + topB) + (eh * qa + eh * qb)) / 4;
            var lean = ((topB - topA) * 0.7 + (eh * qb - eh * qa) * 0.3) / wide;
            var a = (pb - pa) * 1.01 / wide;
            var e = tall / high;
            var fy = level + middle - tall / 2 - lean * wide / 2;
            mMatrix.setMatrix([cr * a - sr * lean, -sr * e, half + cr * left - sr * fy, sr * a + cr * lean, cr * e, half + sr * left + cr * fy]);
            dc.drawBitmap2(0, 0, picture, mLook);
            drawn++;
        }
    }

    private function lamps(dc as Graphics.Dc, sc as Scene, ex as Float, ey as Float, eh as Float) as Void {
        var s = sc.sin;
        var c = sc.cos;
        var rs = Math.sin(RUNWAY_WAY).toFloat();
        var rc = Math.cos(RUNWAY_WAY).toFloat();
        var dx = RUNWAY_X - RUNWAY_HALF * rs - ex;
        var dy = RUNWAY_Y - RUNWAY_HALF * rc - ey;
        var z0 = dx * s + dy * c;
        var x0 = dx * c - dy * s;
        var step = RUNWAY_HALF * 2 / (LAMPS - 1);
        var zs = (rs * s + rc * c) * step;
        var xs = (rs * c - rc * s) * step;
        var last = z0 + zs * (LAMPS - 1);
        if ((z0 < 5 && last < 5) || (z0 > LAMPS_SEEN && last > LAMPS_SEEN)) { return; }
        var zw = (rc * s - rs * c) * 17;
        var xw = (rc * c + rs * s) * 17;
        var cr = sc.rollCos;
        var sr = sc.rollSin;
        var half = mHalf;
        var level = sc.level;
        for (var k = -1; k <= 1; k += 2) {
            for (var i = 0; i < LAMPS; i++) {
                var z = z0 + zs * i + zw * k;
                if (z < 5) { continue; }
                var q = FOCAL / z;
                var px = (x0 + xs * i + xw * k) * q;
                if (px > half || px < -half) { continue; }
                var py = level + (eh - 0.6) * q;
                var size = q > 5 ? 6 : q > 1 ? 4 : 2;
                dc.setColor(i == 0 || i == LAMPS - 1 ? 0x58FFB0 : 0xFFE9A8, Graphics.COLOR_TRANSPARENT);
                dc.fillRectangle(half + cr * px - sr * py - size / 2, half + sr * px + cr * py - size / 2, size, size);
            }
        }
    }
}

function meetsBridge(x0 as Float, y0 as Float, x1 as Float, y1 as Float, h as Float) as Boolean {
    var a = (x0 - BRIDGE_X) * BRIDGE_NORTH - (y0 - BRIDGE_Y) * BRIDGE_EAST;
    var b = (x1 - BRIDGE_X) * BRIDGE_NORTH - (y1 - BRIDGE_Y) * BRIDGE_EAST;
    if (h > DECK_TOP + 0.5 || (a > 3 && b > 3) || (a < -3 && b < -3)) { return false; }
    var along = (x1 - BRIDGE_X) * BRIDGE_EAST + (y1 - BRIDGE_Y) * BRIDGE_NORTH;
    if (along < 0 || along > BRIDGE_SPAN * BRIDGE_SPANS) { return false; }
    if (h > DECK_FOOT) { return true; }
    var off = along - (along / BRIDGE_SPAN).toNumber() * BRIDGE_SPAN - BRIDGE_SPAN / 2;
    if (off < 0) { off = -off; }
    if (off > ARCH_HALF - 2.5) { return true; }
    return h + 1 > ARCH_FOOT + ARCH_HALF * Math.sqrt(1 - off * off / (ARCH_HALF * ARCH_HALF)).toFloat();
}
