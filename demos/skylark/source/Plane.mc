import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

// Metres from the camera to the plane, and how far the camera is above it.
const CAMERA_BACK = 17.0;
const CAMERA_UP = 3.4;
// How much of a bank the camera follows, as in art/plane.py.
const CAMERA_LEAN = 0.6;
const KEPT = 14;
// Frames between two loads of a look: until then the one there is only turned.
const LOOK_FRAMES = 5;
const DISC = 40;
const SHADOW_WIDE = 64;
const SHADOW_HIGH = 52;
// The way from the sun, and how far the shadow is thrown for each metre of height. The low sun would throw it out of sight.
const SHADOW_EAST = 0.848;
const SHADOW_NORTH = 0.53;
const SHADOW_THROW = 1.0;
const SHADOW_HIGHEST = 130.0;
// Across and down, corner by corner. Written as points, their sums crash Garmin's compiler.
const BLADES = [18, 1, 23, 1, 21, 20, 23, 38, 18, 38, 19, 20] as Array<Number>;
const SILHOUETTE = [1, 17, 28, 12, 28, 3, 32, 0, 36, 3, 36, 12, 63, 17, 63, 23, 36, 23, 34, 40, 43, 43, 43, 48, 21, 48, 21, 43, 30, 40, 28, 23, 1, 23] as Array<Number>;

// The player's plane: one of the pictures from art/plane.py, turned the last few degrees, over its propeller and shadow.
class Plane {
    var look as Number = -1;
    var loads as Number = 0;
    private var mIds as Array<ResourceId> = lookIds();
    // The looks used last, and which place is filled next.
    private var mHeld as Array<Number> = new [KEPT] as Array<Number>;
    private var mPictures as Array<WatchUi.BitmapResource?> = new [KEPT] as Array<WatchUi.BitmapResource?>;
    private var mNext as Number = 0;
    private var mSince as Number = 0;
    private var mDisc as Picture;
    private var mShadow as Picture;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mTurned as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode };
    private var mSpin as Float = 0.0;
    private var mPicture as WatchUi.BitmapResource?;
    // Radians of the plane's top that the camera sees.
    private var mTop as Float = 0.0;

    function initialize() {
        mTurned = {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        for (var i = 0; i < KEPT; i++) { mHeld[i] = -1; }
        mDisc = veil(DISC, DISC);
        var dc = mDisc.getDc();
        var r = DISC / 2;
        dc.setFill(Graphics.createColor(56, 235, 230, 215));
        dc.fillCircle(r, r, r - 1);
        dc.setFill(Graphics.createColor(130, 50, 46, 44));
        dc.fillPolygon(outline(BLADES));
        mShadow = veil(SHADOW_WIDE, SHADOW_HIGH);
        dc = mShadow.getDc();
        dc.setFill(Graphics.createColor(120, 8, 12, 22));
        dc.fillPolygon(outline(SILHOUETTE));
    }

    private function outline(all as Array<Number>) as Array<Graphics.Point2D> {
        var points = [] as Array<Graphics.Point2D>;
        for (var i = 0; i < all.size(); i += 2) { points.add([all[i], all[i + 1]]); }
        return points;
    }

    private function veil(wide as Number, high as Number) as Picture {
        return Graphics.createBufferedBitmap({:width => wide, :height => high, :alphaBlending => Graphics.ALPHA_BLENDING_FULL}).get() as Picture;
    }

    function shadow(dc as Graphics.Dc, sc as Scene, f as Flight, land as Land, eh as Float, ex as Float, ey as Float) as Void {
        var above = f.above;
        if (above > SHADOW_HIGHEST) { return; }
        var x = f.x + above * SHADOW_EAST * SHADOW_THROW;
        var y = f.y + above * SHADOW_NORTH * SHADOW_THROW;
        var h = eh - land.height(x, y) - 0.1;
        var s = sc.sin;
        var c = sc.cos;
        x -= ex;
        y -= ey;
        var z = x * s + y * c;
        var across = x * c - y * s;
        if (z < 6) { return; }
        var fs = Math.sin(f.heading).toFloat();
        var fc = Math.cos(f.heading).toFloat();
        // Metres on the ground for each pixel of its picture.
        var wide = 8.6 / SHADOW_WIDE * Math.cos(f.bank).toFloat();
        var long = 6.8 / SHADOW_HIGH;
        var q = FOCAL / z;
        var px = across * q;
        var py = sc.level + h * q;
        var rz = fc * s - fs * c;
        var rx = fc * c + fs * s;
        var fz = fs * s + fc * c;
        var fx = fs * c - fc * s;
        var a = (rx - across * rz / z) * q * wide;
        var d = -h * rz / z * q * wide;
        var b = -(fx - across * fz / z) * q * long;
        var e = h * fz / z * q * long;
        px -= a * SHADOW_WIDE / 2 + b * 20;
        py -= d * SHADOW_WIDE / 2 + e * 20;
        var cr = sc.rollCos;
        var sr = sc.rollSin;
        var half = dc.getWidth() / 2;
        mMatrix.setMatrix([cr * a - sr * d, cr * b - sr * e, half + cr * px - sr * py, sr * a + cr * d, sr * b + cr * e, half + sr * px + cr * py]);
        dc.drawBitmap2(0, 0, mShadow, mTurned);
    }

    // Picks the look for this frame. `lean` is the camera's, and `down` how far the camera is above the plane. Returns whether it had to be loaded.
    function choose(f as Flight, lean as Float, down as Float) as Boolean {
        var i = Math.round((Math.toDegrees(f.bank) - LOOK_BANK) / LOOK_BANK_STEP).toNumber();
        if (i < 0) { i = 0; }
        if (i >= LOOK_BANKS) { i = LOOK_BANKS - 1; }
        mTop = (Math.atan2(down, CAMERA_BACK) + f.climb + f.angle).toFloat();
        var j = Math.round((Math.toDegrees(mTop) - LOOK_TOP) / LOOK_TOP_STEP).toNumber();
        if (j < 0) { j = 0; }
        if (j >= LOOK_TOPS) { j = LOOK_TOPS - 1; }
        var want = i * LOOK_TOPS + j;
        mSince++;
        if (mHeld.indexOf(want) < 0 && mSince < LOOK_FRAMES && look >= 0) { return false; }
        look = want;
        var before = loads;
        mPicture = held(want);
        if (loads == before) { return false; }
        mSince = 0;
        return true;
    }

    function draw(dc as Graphics.Dc, sc as Scene, f as Flight, lean as Float, down as Float, ms as Number) as Void {
        var half = dc.getWidth() / 2;
        var py = sc.level + FOCAL * down / CAMERA_BACK;
        var px = 0.0;
        if (f.stalled || (f.warned && f.state == IN_AIR)) {
            var much = f.stalled ? 7 : 3;
            px += Math.rand() % much - much / 2;
            py += Math.rand() % much - much / 2;
        }
        var cx = half - sc.rollSin * py + px;
        var cy = half + sc.rollCos * py;
        var turn = f.bank - lean;
        var ahead = 2.6 * FOCAL / (CAMERA_BACK + 2.6) * Math.sin(mTop).toFloat();
        mSpin += f.state == CRASHED ? 0.0 : ms * (0.011 + 0.003 * f.power);
        if (mSpin > WAY_ROUND) { mSpin -= WAY_ROUND * (mSpin / WAY_ROUND).toNumber(); }
        var s = Math.sin(mSpin).toFloat();
        var c = Math.cos(mSpin).toFloat();
        var nx = cx + Math.sin(turn).toFloat() * ahead;
        var ny = cy - Math.cos(turn).toFloat() * ahead;
        mMatrix.setMatrix([c, -s, nx - (c - s) * DISC / 2, s, c, ny - (s + c) * DISC / 2]);
        dc.drawBitmap2(0, 0, mDisc, mTurned);
        turn -= Math.toRadians((1 - CAMERA_LEAN) * (LOOK_BANK + look / LOOK_TOPS * LOOK_BANK_STEP)).toFloat();
        s = Math.sin(turn).toFloat();
        c = Math.cos(turn).toFloat();
        var edge = LOOK_EDGES[look];
        var u = (edge & 255) - LOOK_WIDE / 2;
        var v = (edge >> 8) - LOOK_HIGH / 2;
        mMatrix.setMatrix([c, -s, cx + c * u - s * v, s, c, cy + s * u + c * v]);
        dc.drawBitmap2(0, 0, mPicture as WatchUi.BitmapResource, mTurned);
    }

    private function held(k as Number) as WatchUi.BitmapResource {
        for (var i = 0; i < KEPT; i++) {
            if (mHeld[i] == k) { return mPictures[i] as WatchUi.BitmapResource; }
        }
        var got = WatchUi.loadResource(mIds[k]) as WatchUi.BitmapResource;
        mPictures[mNext] = got;
        mHeld[mNext] = k;
        mNext = (mNext + 1) % KEPT;
        loads++;
        return got;
    }
}
