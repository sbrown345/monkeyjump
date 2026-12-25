import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const RAY_ROWS = 40;
const LEVEL_LONG = 32;
const FLOORS = [2, 2, 3, 3, 3, 2, 1, 1, 1, 2, 4, 4, 5, 5, 4, 4, 3, 2, 1, 1, 2, 3, 3, 3, 4, 5, 5, 4, 3, 2, 2, 2] as Array<Number>;
const GAP = 4;
const RAY_LIMIT = 9.0;

// A raycaster turned on its side. Each ray belongs to a row, so the level is a cross-section and the camera can loop the loop.
class Shaft extends Curio {
    private var mSlab as Graphics.BufferedBitmap;
    private var mLook as SliceLooks = Kit.sliceLooks();
    private var mMatrix as Graphics.AffineTransform;
    private var mPlace as Placing = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0];
    private var mFloors as Array<Number> = [] as Array<Number>;
    private var mTops as Array<Number> = new Array<Number>[RAY_ROWS];
    private var mZ as Float = 1.5;
    private var mY as Float = 4.5;
    private var mPitch as Float = 0.0;
    private var mLoop as Float = 0.0;

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mSlab = Kit.solid(Rez.Drawables.Slab);
        mMatrix = mLook[:transform] as Graphics.AffineTransform;
        mLook[:bitmapWidth] = mSlab.getWidth();
        mLook[:bitmapHeight] = 2;
        // Three levels in a row, so a ray can run off either end without a remainder on every step.
        for (var i = 0; i < 3; i++) { mFloors.addAll(FLOORS); }
        for (var i = 0; i < RAY_ROWS; i++) { mTops[i] = (i + 1) * high / RAY_ROWS; }
    }

    function press() as Void {
        if (mLoop <= 0) { mLoop = TURN; }
    }

    private function middle(z as Float) as Float {
        var cell = z.toNumber();
        var part = z - cell;
        part = part * part * (3 - 2 * part);
        return FLOORS[cell % LEVEL_LONG] * (1 - part) + FLOORS[(cell + 1) % LEVEL_LONG] * part + GAP / 2.0;
    }

    function update(dt as Float) as Void {
        mZ += dt * 2.4;
        if (mZ >= LEVEL_LONG) { mZ -= LEVEL_LONG; }
        mY = middle(mZ);
        var slope = Math.atan2(middle(mZ + 1.4) - mY, 1.4);
        mPitch += ((slope - mPitch) * dt * 4).toFloat();
        if (mLoop > 0) { mLoop -= dt * 2.6; }
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.setColor(0x0C1224, 0x0C1224);
        dc.clear();
        var pitch = mPitch + (mLoop > 0 ? TURN - mLoop : 0.0);
        var fz = Math.cos(pitch).toFloat();
        var fy = Math.sin(pitch).toFloat();
        var look = mLook;
        var slab = mSlab;
        var matrix = mMatrix;
        var place = mPlace;
        var texels = slab.getHeight() - 2;
        var perPixel = 2.0 / slab.getWidth();
        var floors = mFloors;
        var tops = mTops;
        var middle = w / 2;
        var widest = middle * 1.7;
        var y = mY;
        var z = mZ;
        var startZ = z.toNumber();
        var startY = y.toNumber();
        var top = 0;
        for (var row = 0; row < RAY_ROWS; row++) {
            var tilt = 1 - (2 * row + 1.0) / RAY_ROWS;
            var rz = fz - fy * tilt;
            var ry = fy + fz * tilt;
            var cz = startZ + LEVEL_LONG;
            var cy = startY;
            var sz = 1;
            var sy = 1;
            var dz = 999.0;
            var dy = 999.0;
            var nz = 999.0;
            var ny = 999.0;
            if (rz > 0.001) {
                dz = 1 / rz;
                nz = (startZ + 1 - z) * dz;
            } else if (rz < -0.001) {
                dz = -1 / rz;
                nz = (z - startZ) * dz;
                sz = -1;
            }
            if (ry > 0.001) {
                dy = 1 / ry;
                ny = (startY + 1 - y) * dy;
            } else if (ry < -0.001) {
                dy = -1 / ry;
                ny = (y - startY) * dy;
                sy = -1;
            }
            var away = 0.0;
            var flat = false;
            var over = 0;
            do {
                flat = ny <= nz;
                if (flat) {
                    away = ny;
                    ny += dy;
                    cy += sy;
                } else {
                    away = nz;
                    nz += dz;
                    cz += sz;
                }
                over = cy - floors[cz];
            } while (over >= 0 && over < GAP && away < RAY_LIMIT);
            var bottom = tops[row];
            if (away < RAY_LIMIT) {
                if (away < 0.05) { away = 0.05; }
                var hit = LEVEL_LONG + (flat ? z + rz * away : y + ry * away);
                var half = middle * 1.25 / away;
                if (half > widest) { half = widest; }
                var texel = ((hit - hit.toNumber()) * texels).toNumber();
                var v = (300 / (1 + away * away * 0.045)).toNumber();
                if (v > 255) { v = 255; }
                var stretch = (bottom - top) / 2.0;
                look[:bitmapY] = texel;
                look[:tintColor] = flat ? v << 16 | ((v * 225) >> 8) << 8 | ((v * 190) >> 8) : ((v * 150) >> 8) << 16 | ((v * 165) >> 8) << 8 | ((v * 230) >> 8);
                place[0] = half * perPixel;
                place[2] = middle - half;
                place[4] = stretch;
                place[5] = top - texel * stretch;
                matrix.setMatrix(place);
                dc.drawBitmap2(0, 0, slab, look);
            }
            top = bottom;
        }
    }
}
