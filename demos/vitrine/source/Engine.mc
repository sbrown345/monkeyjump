import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

enum VitrineMode { MODE_PERSPECTIVE, MODE_AFFINE, MODE_FLAT }

const MODE_COUNT = 3;
const LID_OPEN = 1.85;
const TINT_AMBIENT = 0x56607F;
const PEDESTAL_R = 1.08;

class ModelMesh {
    var mName as String;
    var mCellCount as Number;
    var mFloorY as Float;
    var mPedestalR as Float;
    var mShadowR as Float;
    var mDist as Float;
    var mYawBins as Number;
    var mPitchSplit as Float;

    function initialize(name as String, cellCount as Number, floorY as Float, pedestalR as Float, shadowR as Float,
                        dist as Float, yawBins as Number, pitchSplit as Float) {
        mName = name;
        mCellCount = cellCount;
        mFloorY = floorY;
        mPedestalR = pedestalR;
        mShadowR = shadowR;
        mDist = dist;
        mYawBins = yawBins;
        mPitchSplit = pitchSplit;
    }

    function cells() as Array<Number> { return [] as Array<Number>; }

    function atlases() as Array<ResourceId> { return [] as Array<ResourceId>; }

    function polys() as Array<Array<Number>?> { return [] as Array<Array<Number>?>; }

    function parts() as Array<ModelPart> { return [] as Array<ModelPart>; }
}

// The engine calls each part itself: a function between them holding these arguments again overflows the watch's stack.
class ModelPart {
    function initialize() {
    }

    function draw(e as VitrineEngine, dc as Graphics.Dc, ax as Float, ay as Float, az as Float, ad as Float,
                  bx as Float, by as Float, bz as Float, bd as Float, wx as Float, wy as Float, wz as Float, dist as Float,
                  ex as Float, ey as Float, ez as Float, lx as Float, lz as Float, bin as Number, mode as Number,
                  outlines as Boolean, clipW as Float, clipH as Float) as Void {
    }
}

class VitrineEngine extends ChestMesh {
    private var mBackdrop as Graphics.BufferedBitmap;
    private var mShadow as Graphics.BufferedBitmap;
    private var mPedestal as Graphics.BufferedBitmap;
    private var mW as Number;
    private var mH as Number;
    private var mCx as Float;
    private var mCy as Float;
    private var mFocal as Float;
    private var mMinEdge2 as Float;
    private var mMesh as ModelMesh?;
    private var mPolys as Array<Array<Number>?>?;
    private var mParts as Array<ModelPart> = [];
    private var mQuad as Array<[Numeric, Numeric]> = [[0, 0], [0, 0], [0, 0], [0, 0]] as Array<[Numeric, Numeric]>;
    private var mTri as Array<[Numeric, Numeric]> = [[0, 0], [0, 0], [0, 0]] as Array<[Numeric, Numeric]>;
    private var mFloorY as Float = CHEST_FLOOR_Y;
    private var mPedestalR as Float = PEDESTAL_R;
    private var mShadowR as Float = CHEST_HALF_W * 1.45;

    function initialize(width as Number, height as Number) {
        ChestMesh.initialize();
        mW = width;
        mH = height;
        mWf = width.toFloat();
        mHf = height.toFloat();
        mCx = width * 0.5;
        mCy = height * 0.52;
        mFocal = width * 1.1;
        var ex = mCx < width - mCx ? mCx : width - mCx;
        var ey = mCy < height - mCy ? mCy : height - mCy;
        var edge = ex < ey ? ex : ey;
        mMinEdge2 = edge * edge;
        mBackdrop = Graphics.createBufferedBitmap({:width => width, :height => height}).get() as Graphics.BufferedBitmap;
        var strip = Application.loadResource(Rez.Drawables.Backdrop) as WatchUi.BitmapResource;
        for (var x = 0; x < width; x += BACKDROP_W) { mBackdrop.getDc().drawScaledBitmap(x, 0, BACKDROP_W, height, strip); }
        mShadow = copy(Rez.Drawables.Shadow, SHADOW_W, SHADOW_H);
        mPedestal = copy(Rez.Drawables.Pedestal, PEDESTAL_W, PEDESTAL_H);
        mPlain = {:transform => mXf, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        mUPlain = {:transform => mXf, :filterMode => Graphics.FILTER_MODE_BILINEAR,
                   :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 1, :bitmapHeight => 1};
        mVPlain = {:transform => mXf, :filterMode => Graphics.FILTER_MODE_BILINEAR,
                   :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 1, :bitmapHeight => 1};
        for (var i = 0; i < 32; i++) {
            var l = i / 31.0;
            mTint[i] = (channel(0.34 + 0.86 * l) << 16) | (channel(0.38 + 0.66 * l) << 8) | channel(0.50 + 0.42 * l);
        }
        mFull = {:transform => mXf, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        mUSlice = {:transform => mXf, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR,
                   :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 1, :bitmapHeight => 1};
        mVSlice = {:transform => mXf, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR,
                   :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 1, :bitmapHeight => 1};
        load(0);
    }

    function unload() as Void {
        mCells = [] as Array<Graphics.BufferedBitmap>;
        mMesh = null;
        mPolys = null;
    }

    // Loads one atlas at a time and drops it once its cells are copied, so the graphics pool peaks at the cells plus one atlas.
    function load(index as Number) as ModelMesh? {
        unload();
        var atlases;
        var cells;
        var count;
        var mesh = null;
        if (index == 0) {
            atlases = chestAtlases();
            cells = chestCells();
            count = CHEST_CELLS;
            mFloorY = CHEST_FLOOR_Y;
            mPedestalR = PEDESTAL_R;
            mShadowR = CHEST_HALF_W * 1.45;
        } else {
            mesh = modelMesh(index);
            atlases = mesh.atlases();
            cells = mesh.cells();
            count = mesh.mCellCount;
            mFloorY = mesh.mFloorY;
            mPedestalR = mesh.mPedestalR;
            mShadowR = mesh.mShadowR;
        }
        var buffers = new [count] as Array<Graphics.BufferedBitmap>;
        for (var a = 0; a < atlases.size(); a++) {
            var sheet = Application.loadResource(atlases[a]) as WatchUi.BitmapResource;
            for (var i = 0; i < count; i++) {
                var b = i * 6;
                if (cells[b] != a) { continue; }
                var w = cells[b + 3];
                var h = cells[b + 4];
                var opts = cells[b + 5] == 1 ? {:width => w, :height => h} : {:width => w, :height => h, :colorDepth => 16};
                var buffer = Graphics.createBufferedBitmap(opts).get() as Graphics.BufferedBitmap;
                var dc = buffer.getDc();
                dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
                dc.clear();
                dc.drawBitmap(-cells[b + 1], -cells[b + 2], sheet);
                buffers[i] = buffer;
            }
            sheet = null;
        }
        mCells = buffers;
        mMesh = mesh;
        mPolys = mesh == null ? null : mesh.polys();
        mParts = mesh == null ? [] as Array<ModelPart> : mesh.parts();
        return mesh;
    }

    function drawBackdrop(dc as Graphics.Dc) as Void {
        dc.drawBitmap(0, 0, mBackdrop);
    }

    private function copy(id as ResourceId, w as Number, h as Number) as Graphics.BufferedBitmap {
        var buffer = Graphics.createBufferedBitmap({:width => w, :height => h}).get() as Graphics.BufferedBitmap;
        var dc = buffer.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.drawBitmap(0, 0, Application.loadResource(id) as WatchUi.BitmapResource);
        return buffer;
    }

    private function channel(v as Float) as Number {
        return v >= 1.0 ? 255 : (v * 255).toNumber();
    }

    function drawModel(dc as Graphics.Dc, yaw as Float, pitch as Float, dist as Float, lightAz as Float, mode as Number,
                       outlines as Boolean) as Void {
        dc.drawBitmap(0, 0, mBackdrop);
        var mesh = mMesh as ModelMesh;
        var f = mFocal;
        var sy = Math.sin(yaw).toFloat();
        var cyw = Math.cos(yaw).toFloat();
        var sp = Math.sin(pitch).toFloat();
        var cp = Math.cos(pitch).toFloat();
        var ax = f * cyw;
        var az = -f * sy;
        var bx = f * sy * sp;
        var by = -f * cp;
        var bz = f * cyw * sp;
        var wx = -sy * cp;
        var wy = -sp;
        var wz = -cyw * cp;
        var lx = LIGHT_COS * Math.sin(lightAz).toFloat();
        var lz = LIGHT_COS * Math.cos(lightAz).toFloat();
        var cx = mCx;
        var cy = mCy;
        ground(dc, cx, cy, f, ax, az, bx, by, bz, wx, wy, wz, dist, lx, lz);
        if (DIAGNOSTICS) {
            mVisible = 0;
            mDraws = 0;
        }
        var clip = f * f >= mMinEdge2 * (dist * dist - 1.0);
        var bins = mesh.mYawBins;
        var yn = yaw - 6.2831853 * (yaw / 6.2831853).toNumber();
        if (yn < 0.0) { yn += 6.2831853; }
        var yb = (yn * bins / 6.2831853).toNumber();
        if (yb >= bins) { yb = bins - 1; }
        if (pitch >= mesh.mPitchSplit) { yb += bins; }
        if (mode == MODE_FLAT) { dc.setAntiAlias(true); }
        ax += cx * wx;
        az += cx * wz;
        bx += cy * wx;
        by += cy * wy;
        bz += cy * wz;
        var parts = mParts;
        for (var i = 0; i < parts.size(); i++) {
            parts[i].draw(self, dc, ax, cx * wy, az, cx * dist, bx, by, bz, cy * dist, wx, wy, wz, dist,
                          dist * sy * cp, dist * sp, dist * cyw * cp, lx, lz, 1 << yb, mode, outlines, clip ? mWf : 0.0, clip ? mHf : 0.0);
        }
        if (mode == MODE_FLAT) { dc.setAntiAlias(false); }
    }

    function hasModel() as Boolean {
        return mMesh != null;
    }

    function draw(dc as Graphics.Dc, yaw as Float, pitch as Float, dist as Float, lid as Float,
                  lightAz as Float, mode as Number, outlines as Boolean) as Void {
        dc.drawBitmap(0, 0, mBackdrop);
        var f = mFocal;
        var sy = Math.sin(yaw).toFloat();
        var cyw = Math.cos(yaw).toFloat();
        var sp = Math.sin(pitch).toFloat();
        var cp = Math.cos(pitch).toFloat();
        var ax = f * cyw;
        var az = -f * sy;
        var bx = f * sy * sp;
        var by = -f * cp;
        var bz = f * cyw * sp;
        var wx = -sy * cp;
        var wy = -sp;
        var wz = -cyw * cp;
        var ex = dist * sy * cp;
        var ey = dist * sp;
        var ez = dist * cyw * cp;
        var lx = LIGHT_COS * Math.sin(lightAz).toFloat();
        var lz = LIGHT_COS * Math.cos(lightAz).toFloat();
        var cx = mCx;
        var cy = mCy;

        ground(dc, cx, cy, f, ax, az, bx, by, bz, wx, wy, wz, dist, lx, lz);

        var ay = cx * wy;
        var ad = cx * dist;
        var bd = cy * dist;

        if (DIAGNOSTICS) {
            mVisible = 0;
            mDraws = 0;
        }
        var f2 = f * f;
        var d2 = dist * dist;
        var minE2 = mMinEdge2;
        if (mode == MODE_FLAT) { dc.setAntiAlias(true); }
        if (lid <= 0.001) {
            var clipLid = f2 >= minE2 * (d2 - 1.0);
            ax += cx * wx;
            az += cx * wz;
            bx += cy * wx;
            by += cy * wy;
            bz += cy * wz;
            if (ey >= CHEST_HINGE_Y) {
                drawBody(dc, ax, ay, az, ad, bx, by, bz, bd, wx, wy, wz, dist, ex, ey, ez, lx, lz, BODY_OUTER, mode, outlines);
                drawLid(dc, ax, ay, az, ad, bx, by, bz, bd, wx, wy, wz, dist, ex, ey, ez, lx, LIGHT_SIN, lz, false, mode, outlines, clipLid);
            } else {
                drawLid(dc, ax, ay, az, ad, bx, by, bz, bd, wx, wy, wz, dist, ex, ey, ez, lx, LIGHT_SIN, lz, false, mode, outlines, clipLid);
                drawBody(dc, ax, ay, az, ad, bx, by, bz, bd, wx, wy, wz, dist, ex, ey, ez, lx, lz, BODY_OUTER, mode, outlines);
            }
        } else {
            var clipLid = f2 * 1.98 >= minE2 * (d2 - 1.98);
            var ca = Math.cos(lid).toFloat();
            var sa = Math.sin(lid).toFloat();
            var hy = CHEST_HINGE_Y;
            var hz = CHEST_HINGE_Z;
            var ry = ey - hy;
            var rz = ez - hz;
            var ryL = ry * ca - rz * sa;
            var fy = ryL + hy;
            var fz = ry * sa + rz * ca + hz;
            var my = LIGHT_SIN * ca - lz * sa;
            var mz = LIGHT_SIN * sa + lz * ca;
            var lwy = wy * ca - wz * sa;
            var lwz = wy * sa + wz * ca;
            var dy = hy - hy * ca - hz * sa;
            var dz = hz + hy * sa - hz * ca;
            var law = wy * dy + wz * dz + dist;
            var lby = by * ca - bz * sa + cy * lwy;
            var lbz = by * sa + bz * ca + cy * lwz;
            var lax = az * dz + cx * law;
            var lay = by * dy + bz * dz + cy * law;
            var lay2 = -az * sa + cx * lwy;
            var laz2 = az * ca + cx * lwz;
            ax += cx * wx;
            az += cx * wz;
            bx += cy * wx;
            by += cy * wy;
            bz += cy * wz;
            if (ry + ryL >= 0.0) {
                drawBody(dc, ax, ay, az, ad, bx, by, bz, bd, wx, wy, wz, dist, ex, ey, ez, lx, lz, BODY_ALL, mode, outlines);
                drawLid(dc, ax, lay2, laz2, lax, bx, lby, lbz, lay, wx, lwy, lwz, law, ex, fy, fz, lx, my, mz, true, mode, outlines, clipLid);
            } else {
                // From this side the lid can cover the inner walls but never the reverse; drawing them under it keeps lidPanel's hinge band from being overdrawn.
                drawBody(dc, ax, ay, az, ad, bx, by, bz, bd, wx, wy, wz, dist, ex, ey, ez, lx, lz, BODY_INNER, mode, outlines);
                drawLid(dc, ax, lay2, laz2, lax, bx, lby, lbz, lay, wx, lwy, lwz, law, ex, fy, fz, lx, my, mz, true, mode, outlines, clipLid);
                drawBody(dc, ax, ay, az, ad, bx, by, bz, bd, wx, wy, wz, dist, ex, ey, ez, lx, lz, BODY_OUTER, mode, outlines);
            }
        }
        if (mode == MODE_FLAT) { dc.setAntiAlias(false); }
    }

    function otherModeAt(dc as Graphics.Dc, mode as Number, ax as Float, ay as Float, az as Float, ad as Float,
                         bx as Float, by as Float, bz as Float, bd as Float, wx as Float, wy as Float, wz as Float, dist as Float,
                         c0 as Float, c1 as Float, c2 as Float, u0 as Float, u1 as Float, u2 as Float, v0 as Float, v1 as Float, v2 as Float,
                         layout as Number, avg as Number, tint as Number, outlines as Boolean) as Void {
        otherMode(dc, mode, ax * c0 + ay * c1 + az * c2 + ad, bx * c0 + by * c1 + bz * c2 + bd, wx * c0 + wy * c1 + wz * c2 + dist,
                  ax * u0 + ay * u1 + az * u2, bx * u0 + by * u1 + bz * u2, wx * u0 + wy * u1 + wz * u2,
                  ax * v0 + ay * v1 + az * v2, bx * v0 + by * v1 + bz * v2, wx * v0 + wy * v1 + wz * v2, layout, avg, tint, outlines);
    }

    function otherMode(dc as Graphics.Dc, mode as Number, X as Float, Y as Float, Z as Float, Ux as Float, Uy as Float, Uz as Float,
                                 Vx as Float, Vy as Float, Vz as Float, layout as Number, avg as Number, tint as Number,
                                 outlines as Boolean) as Void {
        if (mode == MODE_FLAT) {
            flat(dc, X, Y, Z, Ux, Uy, Uz, Vx, Vy, Vz, layout, avg, tint, outlines);
            if (DIAGNOSTICS) { mDraws++; }
        } else {
            var d = affine(dc, X, Y, Z, Ux, Uy, Uz, Vx, Vy, Vz, layout, tint, outlines);
            if (DIAGNOSTICS) { mDraws += d; }
        }
    }

    private function affine(dc as Graphics.Dc, X as Float, Y as Float, Z as Float, Ux as Float, Uy as Float, Uz as Float,
                            Vx as Float, Vy as Float, Vz as Float, layout as Number, tint as Number,
                            outlines as Boolean) as Number {
        var cw = layout & 0xFF;
        var ch = (layout >> 8) & 0xFF;
        var m = ((layout >> 16) & 3) + 1;
        var n = ((layout >> 18) & 3) + 1;
        var cell = layout >> 22;
        var hu = cw * (m - 1) * 0.5;
        var hv = ch * (n - 1) * 0.5;
        var gx = X + Ux * hu + Vx * hv;
        var gy = Y + Uy * hu + Vy * hv;
        var iz = 1.0 / (Z + Uz * hu + Vz * hv);
        var sX = gx * iz;
        var sY = gy * iz;
        var wu = Uz * iz;
        var wv = Vz * iz;
        var a = Ux * iz - sX * wu;
        var c = Uy * iz - sY * wu;
        var b = Vx * iz - sX * wv;
        var d = Vy * iz - sY * wv;
        var full = mFull;
        full[:tintColor] = tint;
        for (var j = 0; j < n; j++) {
            var ov = (j - (n - 1) * 0.5) * ch - 1 - ch * 0.5;
            for (var i = 0; i < m; i++) {
                var ou = (i - (m - 1) * 0.5) * cw - 1 - cw * 0.5;
                mXf.setMatrix([a, b, sX + a * ou + b * ov, c, d, sY + c * ou + d * ov]);
                dc.drawBitmap2(0, 0, mCells[cell], full);
                if (outlines) {
                    var mu = ou + 1 + cw * 0.5;
                    var mv = ov + 1 + ch * 0.5;
                    outline(dc, sX + a * mu + b * mv, sY + c * mu + d * mv, a * cw * 0.5, c * cw * 0.5, b * ch * 0.5, d * ch * 0.5);
                }
                cell++;
            }
        }
        return m * n;
    }

    function cells(dc as Graphics.Dc, bitmaps as Array<Graphics.BufferedBitmap>, xf as Graphics.AffineTransform,
                             full as Dictionary, uSlice as Dictionary, vSlice as Dictionary, X as Float, Y as Float, Z as Float, Ux as Float, Uy as Float, Uz as Float,
                             Vx as Float, Vy as Float, Vz as Float, layout as Number, tint as Number,
                             outlines as Boolean) as Void {
        var cw = layout & 0xFF;
        var ch = (layout >> 8) & 0xFF;
        var m = ((layout >> 16) & 3) + 1;
        var count = m * (((layout >> 18) & 3) + 1);
        var tol = ((layout >> 20) & 3) * 4;
        var cell = layout >> 22;
        var col = 1;
        var fSet = false;
        var uSet = false;
        var vSet = false;
        var pW = -1;
        var pH = -1;
        var hw = 1 + cw * 0.5;
        var hh = 1 + ch * 0.5;
        var qu = cw * cw * 0.125;
        var qv = ch * ch * 0.125;
        var c4 = cw * ch * 0.25;
        var sux = Ux * cw;
        var suy = Uy * cw;
        var suz = Uz * cw;
        var bmp;
        var ou;
        var ov;
        var P;
        var K;
        var st;
        var last;
        var mid;
        var half;
        var spx;
        var spy;
        var spz;
        var dpx;
        var dpy;
        var dpz;
        var k1;
        var k2;
        var s0;
        var jz;
        var jz2;
        var tX;
        var tY;
        var a2;
        var b2;
        var c2;
        var d2;
        for (var i = 0; i < count; i++) {
            var iz = 1.0 / Z;
            var sX = X * iz;
            var sY = Y * iz;
            var wu = Uz * iz;
            var wv = Vz * iz;
            var a = Ux * iz - sX * wu;
            var c = Uy * iz - sY * wu;
            var b = Vx * iz - sX * wv;
            var d = Vy * iz - sY * wv;
            var eu = ((a < 0 ? -a : a) + (c < 0 ? -c : c)) * (wu < 0 ? -wu : wu) * qu;
            var ev = ((b < 0 ? -b : b) + (d < 0 ? -d : d)) * (wv < 0 ? -wv : wv) * qv;
            tX = (a * wv + b * wu) * c4;
            tY = (c * wv + d * wu) * c4;
            var tw = (tX < 0 ? -tX : tX) + (tY < 0 ? -tY : tY);
            bmp = bitmaps[cell];
            if (eu + ev + tw <= tol) {
                if (!fSet) {
                    if (tint != 0) { full[:tintColor] = tint; }
                    fSet = true;
                }
                ou = hw + wu * qu;
                ov = hh + wv * qv;
                xf.setMatrix([a, b, sX - a * ou - b * ov, c, d, sY - c * ou - d * ov]);
                dc.drawBitmap2(0, 0, bmp, full);
                if (outlines) { outline(dc, sX, sY, a * cw * 0.5, c * cw * 0.5, b * ch * 0.5, d * ch * 0.5); }
                if (DIAGNOSTICS) { mDraws++; }
            } else if ((wu < 0 ? -wu : wu) * cw >= (wv < 0 ? -wv : wv) * ch) {
                P = tol - ev;
                if (P < tol * 0.25) { P = tol * 0.25; }
                if (eu + 2.0 * tw < 4.0 * P) { K = 2; }
                else if (eu + 3.0 * tw < 9.0 * P) { K = 3; }
                else if (eu + 4.0 * tw < 16.0 * P) { K = 4; }
                else { K = 5; }
                st = (cw + K - 1) / K;
                last = cw - st;
                mid = (st - cw) * 0.5;
                half = 1 + st * 0.5;
                ov = hh + wv * qv;
                if (!uSet) {
                    if (tint != 0) { uSlice[:tintColor] = tint; }
                    uSlice[:bitmapHeight] = ch + 2;
                    uSet = true;
                }
                if (pW != st) { uSlice[:bitmapWidth] = st + 2; pW = st; }
                k1 = a * Z * Z;
                k2 = c * Z * Z;
                spx = X + Ux * mid;
                spy = Y + Uy * mid;
                spz = Z + Uz * mid;
                dpx = Ux * st;
                dpy = Uy * st;
                dpz = Uz * st;
                ou = half;
                s0 = 0;
                while (true) {
                    jz = 1.0 / spz;
                    jz2 = jz * jz;
                    tX = spx * jz;
                    tY = spy * jz;
                    a2 = k1 * jz2;
                    c2 = k2 * jz2;
                    b2 = (Vx - tX * Vz) * jz;
                    d2 = (Vy - tY * Vz) * jz;
                    uSlice[:bitmapX] = s0;
                    // mj warns about this literal, but on the fenix 9 Pro one op.alloc plus six op.arrayInit cost less than six op.array stores into a kept array.
                    xf.setMatrix([a2, b2, tX - a2 * ou - b2 * ov, c2, d2, tY - c2 * ou - d2 * ov]);
                    dc.drawBitmap2(0, 0, bmp, uSlice);
                    if (outlines) { outline(dc, tX, tY, a2 * st * 0.5, c2 * st * 0.5, b2 * ch * 0.5, d2 * ch * 0.5); }
                    if (DIAGNOSTICS) { mDraws++; }
                    s0 += st;
                    if (s0 >= cw) { break; }
                    if (s0 > last) {
                        s0 = last;
                        jz = last + mid;
                        spx = X + Ux * jz;
                        spy = Y + Uy * jz;
                        spz = Z + Uz * jz;
                        ou = last + half;
                    } else {
                        spx += dpx;
                        spy += dpy;
                        spz += dpz;
                        ou += st;
                    }
                }
            } else {
                P = tol - eu;
                if (P < tol * 0.25) { P = tol * 0.25; }
                if (ev + 2.0 * tw < 4.0 * P) { K = 2; }
                else if (ev + 3.0 * tw < 9.0 * P) { K = 3; }
                else if (ev + 4.0 * tw < 16.0 * P) { K = 4; }
                else { K = 5; }
                st = (ch + K - 1) / K;
                last = ch - st;
                mid = (st - ch) * 0.5;
                half = 1 + st * 0.5;
                ou = hw + wu * qu;
                if (!vSet) {
                    if (tint != 0) { vSlice[:tintColor] = tint; }
                    vSlice[:bitmapWidth] = cw + 2;
                    vSet = true;
                }
                if (pH != st) { vSlice[:bitmapHeight] = st + 2; pH = st; }
                k1 = b * Z * Z;
                k2 = d * Z * Z;
                spx = X + Vx * mid;
                spy = Y + Vy * mid;
                spz = Z + Vz * mid;
                dpx = Vx * st;
                dpy = Vy * st;
                dpz = Vz * st;
                ov = half;
                s0 = 0;
                while (true) {
                    jz = 1.0 / spz;
                    jz2 = jz * jz;
                    tX = spx * jz;
                    tY = spy * jz;
                    a2 = (Ux - tX * Uz) * jz;
                    c2 = (Uy - tY * Uz) * jz;
                    b2 = k1 * jz2;
                    d2 = k2 * jz2;
                    vSlice[:bitmapY] = s0;
                    xf.setMatrix([a2, b2, tX - a2 * ou - b2 * ov, c2, d2, tY - c2 * ou - d2 * ov]);
                    dc.drawBitmap2(0, 0, bmp, vSlice);
                    if (outlines) { outline(dc, tX, tY, a2 * cw * 0.5, c2 * cw * 0.5, b2 * st * 0.5, d2 * st * 0.5); }
                    if (DIAGNOSTICS) { mDraws++; }
                    s0 += st;
                    if (s0 >= ch) { break; }
                    if (s0 > last) {
                        s0 = last;
                        jz = last + mid;
                        spx = X + Vx * jz;
                        spy = Y + Vy * jz;
                        spz = Z + Vz * jz;
                        ov = last + half;
                    } else {
                        spx += dpx;
                        spy += dpy;
                        spz += dpz;
                        ov += st;
                    }
                }
            }
            if (col < m) {
                X += sux;
                Y += suy;
                Z += suz;
                col++;
            } else if (i + 1 < count) {
                X += Vx * ch - sux * (m - 1);
                Y += Vy * ch - suy * (m - 1);
                Z += Vz * ch - suz * (m - 1);
                col = 1;
            }
            cell++;
        }
    }

    function cells1(dc as Graphics.Dc, xf as Graphics.AffineTransform,
                              full as Dictionary, uSlice as Dictionary, vSlice as Dictionary, X as Float, Y as Float, Z as Float, Ux as Float, Uy as Float, Uz as Float,
                              Vx as Float, Vy as Float, Vz as Float, bmp as Graphics.BufferedBitmap, cw as Number, ch as Number, tol as Number, tint as Number,
                              outlines as Boolean, clipW as Float, clipH as Float) as Void {
        var iz = 1.0 / Z;
        var sX = X * iz;
        var sY = Y * iz;
        if (clipW > 0.0 && (sY < 0.0 || sY > clipH || sX < 0.0 || sX > clipW)) {
            var hu0 = cw * 0.5 + 2.0;
            var hv0 = ch * 0.5 + 2.0;
            var dz0 = (Uz < 0 ? -Uz : Uz) * hu0 + (Vz < 0 ? -Vz : Vz) * hv0;
            if (Z - dz0 > 0.01) {
                var zp = Z + dz0;
                if (sY < 0.0) {
                    if (Y + (Uy < 0 ? -Uy : Uy) * hu0 + (Vy < 0 ? -Vy : Vy) * hv0 < -16.0 * zp) { return; }
                } else if (sY > clipH) {
                    if (Y - (Uy < 0 ? -Uy : Uy) * hu0 - (Vy < 0 ? -Vy : Vy) * hv0 > (clipH + 16.0) * zp) { return; }
                }
                if (sX < 0.0) {
                    if (X + (Ux < 0 ? -Ux : Ux) * hu0 + (Vx < 0 ? -Vx : Vx) * hv0 < -16.0 * zp) { return; }
                } else if (sX > clipW) {
                    if (X - (Ux < 0 ? -Ux : Ux) * hu0 - (Vx < 0 ? -Vx : Vx) * hv0 > (clipW + 16.0) * zp) { return; }
                }
            }
        }
        var hw = 1 + cw * 0.5;
        var hh = 1 + ch * 0.5;
        var qu = cw * cw * 0.125;
        var qv = ch * ch * 0.125;
        var c4 = cw * ch * 0.25;
        var wu = Uz * iz;
        var wv = Vz * iz;
        var a = Ux * iz - sX * wu;
        var c = Uy * iz - sY * wu;
        var b = Vx * iz - sX * wv;
        var d = Vy * iz - sY * wv;
        var eu = ((a < 0 ? -a : a) + (c < 0 ? -c : c)) * (wu < 0 ? -wu : wu) * qu;
        var ev = ((b < 0 ? -b : b) + (d < 0 ? -d : d)) * (wv < 0 ? -wv : wv) * qv;
        var tX = (a * wv + b * wu) * c4;
        var tY = (c * wv + d * wu) * c4;
        var tw = (tX < 0 ? -tX : tX) + (tY < 0 ? -tY : tY);
        var ou;
        var ov;
        if (eu + ev + tw <= tol) {
            ou = hw + wu * qu;
            ov = hh + wv * qv;
            full[:tintColor] = tint;
            xf.setMatrix([a, b, sX - a * ou - b * ov, c, d, sY - c * ou - d * ov]);
            dc.drawBitmap2(0, 0, bmp, full);
            if (outlines) { outline(dc, sX, sY, a * cw * 0.5, c * cw * 0.5, b * ch * 0.5, d * ch * 0.5); }
            if (DIAGNOSTICS) { mDraws++; }
            return;
        }
        var P;
        var K;
        var st;
        var last;
        var mid;
        var half;
        var spx;
        var spy;
        var spz;
        var dpx;
        var dpy;
        var dpz;
        var k1;
        var k2;
        var s0;
        var jz;
        var jz2;
        var a2;
        var b2;
        var c2;
        var d2;
        if ((wu < 0 ? -wu : wu) * cw >= (wv < 0 ? -wv : wv) * ch) {
            P = tol - ev;
            if (P < tol * 0.25) { P = tol * 0.25; }
            if (eu + 2.0 * tw < 4.0 * P) { K = 2; }
            else if (eu + 3.0 * tw < 9.0 * P) { K = 3; }
            else if (eu + 4.0 * tw < 16.0 * P) { K = 4; }
            else { K = 5; }
            st = (cw + K - 1) / K;
            last = cw - st;
            mid = (st - cw) * 0.5;
            half = 1 + st * 0.5;
            ov = hh + wv * qv;
            uSlice[:tintColor] = tint;
            uSlice[:bitmapHeight] = ch + 2;
            uSlice[:bitmapWidth] = st + 2;
            k1 = a * Z * Z;
            k2 = c * Z * Z;
            spx = X + Ux * mid;
            spy = Y + Uy * mid;
            spz = Z + Uz * mid;
            dpx = Ux * st;
            dpy = Uy * st;
            dpz = Uz * st;
            ou = half;
            s0 = 0;
            if (clipW > 0.0) {
                var hu = st * 0.5 + 2.0;
                var hv = ov > ch + 2.0 - ov ? ov + 1.0 : ch + 3.0 - ov;
                while (true) {
                    jz = 1.0 / spz;
                    jz2 = jz * jz;
                    tX = spx * jz;
                    tY = spy * jz;
                    c2 = k2 * jz2;
                    d2 = (Vy - tY * Vz) * jz;
                    var vis = true;
                    if (tY < 0.0) {
                        if (tY + (c2 < 0 ? -c2 : c2) * hu + (d2 < 0 ? -d2 : d2) * hv < 0.0) { vis = false; }
                    } else if (tY > clipH) {
                        if (tY - (c2 < 0 ? -c2 : c2) * hu - (d2 < 0 ? -d2 : d2) * hv > clipH) { vis = false; }
                    }
                    if (vis) {
                        a2 = k1 * jz2;
                        b2 = (Vx - tX * Vz) * jz;
                        if (tX < 0.0) {
                            if (tX + (a2 < 0 ? -a2 : a2) * hu + (b2 < 0 ? -b2 : b2) * hv < 0.0) { vis = false; }
                        } else if (tX > clipW) {
                            if (tX - (a2 < 0 ? -a2 : a2) * hu - (b2 < 0 ? -b2 : b2) * hv > clipW) { vis = false; }
                        }
                        if (vis) {
                            uSlice[:bitmapX] = s0;
                            xf.setMatrix([a2, b2, tX - a2 * ou - b2 * ov, c2, d2, tY - c2 * ou - d2 * ov]);
                            dc.drawBitmap2(0, 0, bmp, uSlice);
                            if (outlines) { outline(dc, tX, tY, a2 * st * 0.5, c2 * st * 0.5, b2 * ch * 0.5, d2 * ch * 0.5); }
                            if (DIAGNOSTICS) { mDraws++; }
                        }
                    }
                    s0 += st;
                    if (s0 >= cw) { break; }
                    if (s0 > last) {
                        s0 = last;
                        jz = last + mid;
                        spx = X + Ux * jz;
                        spy = Y + Uy * jz;
                        spz = Z + Uz * jz;
                        ou = last + half;
                    } else {
                        spx += dpx;
                        spy += dpy;
                        spz += dpz;
                        ou += st;
                    }
                }
            } else {
                while (true) {
                    jz = 1.0 / spz;
                    jz2 = jz * jz;
                    tX = spx * jz;
                    tY = spy * jz;
                    a2 = k1 * jz2;
                    c2 = k2 * jz2;
                    b2 = (Vx - tX * Vz) * jz;
                    d2 = (Vy - tY * Vz) * jz;
                    uSlice[:bitmapX] = s0;
                    xf.setMatrix([a2, b2, tX - a2 * ou - b2 * ov, c2, d2, tY - c2 * ou - d2 * ov]);
                    dc.drawBitmap2(0, 0, bmp, uSlice);
                    if (outlines) { outline(dc, tX, tY, a2 * st * 0.5, c2 * st * 0.5, b2 * ch * 0.5, d2 * ch * 0.5); }
                    if (DIAGNOSTICS) { mDraws++; }
                    s0 += st;
                    if (s0 >= cw) { break; }
                    if (s0 > last) {
                        s0 = last;
                        jz = last + mid;
                        spx = X + Ux * jz;
                        spy = Y + Uy * jz;
                        spz = Z + Uz * jz;
                        ou = last + half;
                    } else {
                        spx += dpx;
                        spy += dpy;
                        spz += dpz;
                        ou += st;
                    }
                }
            }
        } else {
            P = tol - eu;
            if (P < tol * 0.25) { P = tol * 0.25; }
            if (ev + 2.0 * tw < 4.0 * P) { K = 2; }
            else if (ev + 3.0 * tw < 9.0 * P) { K = 3; }
            else if (ev + 4.0 * tw < 16.0 * P) { K = 4; }
            else { K = 5; }
            st = (ch + K - 1) / K;
            last = ch - st;
            mid = (st - ch) * 0.5;
            half = 1 + st * 0.5;
            ou = hw + wu * qu;
            vSlice[:tintColor] = tint;
            vSlice[:bitmapWidth] = cw + 2;
            vSlice[:bitmapHeight] = st + 2;
            k1 = b * Z * Z;
            k2 = d * Z * Z;
            spx = X + Vx * mid;
            spy = Y + Vy * mid;
            spz = Z + Vz * mid;
            dpx = Vx * st;
            dpy = Vy * st;
            dpz = Vz * st;
            ov = half;
            s0 = 0;
            while (true) {
                jz = 1.0 / spz;
                jz2 = jz * jz;
                tX = spx * jz;
                tY = spy * jz;
                a2 = (Ux - tX * Uz) * jz;
                c2 = (Uy - tY * Uz) * jz;
                b2 = k1 * jz2;
                d2 = k2 * jz2;
                vSlice[:bitmapY] = s0;
                xf.setMatrix([a2, b2, tX - a2 * ou - b2 * ov, c2, d2, tY - c2 * ou - d2 * ov]);
                dc.drawBitmap2(0, 0, bmp, vSlice);
                if (outlines) { outline(dc, tX, tY, a2 * cw * 0.5, c2 * cw * 0.5, b2 * st * 0.5, d2 * st * 0.5); }
                if (DIAGNOSTICS) { mDraws++; }
                s0 += st;
                if (s0 >= ch) { break; }
                if (s0 > last) {
                    s0 = last;
                    jz = last + mid;
                    spx = X + Vx * jz;
                    spy = Y + Vy * jz;
                    spz = Z + Vz * jz;
                    ov = last + half;
                } else {
                    spx += dpx;
                    spy += dpy;
                    spz += dpz;
                    ov += st;
                }
            }
        }
    }

    private function outline(dc as Graphics.Dc, x as Float, y as Float, ax as Float, ay as Float, bx as Float, by as Float) as Void {
        dc.setColor(0x7FFFD4, Graphics.COLOR_TRANSPARENT);
        var x0 = x - ax - bx;
        var y0 = y - ay - by;
        var x1 = x + ax - bx;
        var y1 = y + ay - by;
        var x2 = x + ax + bx;
        var y2 = y + ay + by;
        var x3 = x - ax + bx;
        var y3 = y - ay + by;
        dc.drawLine(x0, y0, x1, y1);
        dc.drawLine(x1, y1, x2, y2);
        dc.drawLine(x2, y2, x3, y3);
        dc.drawLine(x3, y3, x0, y0);
    }

    private function flat(dc as Graphics.Dc, X as Float, Y as Float, Z as Float, Ux as Float, Uy as Float, Uz as Float,
                          Vx as Float, Vy as Float, Vz as Float, layout as Number, colour as Number, tint as Number,
                          outlines as Boolean) as Void {
        var cw = layout & 0xFF;
        var ch = (layout >> 8) & 0xFF;
        var W = cw * (((layout >> 16) & 3) + 1);
        var H = ch * (((layout >> 18) & 3) + 1);
        var x0 = X - (Ux * cw + Vx * ch) * 0.5;
        var y0 = Y - (Uy * cw + Vy * ch) * 0.5;
        var z0 = Z - (Uz * cw + Vz * ch) * 0.5;
        var pts = mQuad;
        for (var i = 0; i < 4; i++) {
            var t = i == 1 || i == 2 ? W : 0;
            var s = i >= 2 ? H : 0;
            var iz = 1.0 / (z0 + Uz * t + Vz * s);
            pts[i][0] = (x0 + Ux * t + Vx * s) * iz;
            pts[i][1] = (y0 + Uy * t + Vy * s) * iz;
        }
        var r = (((colour >> 16) & 0xFF) * ((tint >> 16) & 0xFF)) / 255;
        var g = (((colour >> 8) & 0xFF) * ((tint >> 8) & 0xFF)) / 255;
        var bl = ((colour & 0xFF) * (tint & 0xFF)) / 255;
        dc.setColor((r << 16) | (g << 8) | bl, Graphics.COLOR_TRANSPARENT);
        var polys = mPolys;
        var poly = polys == null ? null : polys[layout >> 22];
        if (poly == null) {
            dc.fillPolygon(pts);
        } else {
            var tri = mTri;
            var kw = W / 1023.0;
            var kh = H / 1023.0;
            for (var k = 0; k < poly.size(); k += 3) {
                for (var v = 0; v < 3; v++) {
                    var t = (poly[k + v] & 1023) * kw;
                    var s = (poly[k + v] >> 10) * kh;
                    var iz = 1.0 / (z0 + Uz * t + Vz * s);
                    tri[v][0] = (x0 + Ux * t + Vx * s) * iz;
                    tri[v][1] = (y0 + Uy * t + Vy * s) * iz;
                }
                dc.fillPolygon(tri);
            }
        }
        if (outlines) {
            dc.setColor(0x7FFFD4, Graphics.COLOR_TRANSPARENT);
            for (var i = 0; i < 4; i++) {
                var e = pts[(i + 1) % 4];
                dc.drawLine(pts[i][0], pts[i][1], e[0], e[1]);
            }
        }
    }

    private function ground(dc as Graphics.Dc, cx as Float, cy as Float, f as Float,
                            ax as Float, az as Float, bx as Float, by as Float, bz as Float,
                            wx as Float, wy as Float, wz as Float, dist as Float, lx as Float, lz as Float) as Void {
        var fy = mFloorY;
        var iz = 1.0 / (wy * fy + dist);
        var gy = cy + by * fy * iz;
        var rx = f * mPedestalR * iz;
        var ry = rx * -wy;
        var xf = mXf;
        var plain = mPlain;
        xf.setMatrix([2 * rx / PEDESTAL_W, 0.0, cx - rx, 0.0, 2 * ry / PEDESTAL_TOP, gy - ry]);
        dc.drawBitmap2(0, 0, mPedestal, plain);
        var sx = -lx * 0.22;
        var sz = -lz * 0.22;
        var sIz = 1.0 / (wx * sx + wy * fy + wz * sz + dist);
        var shx = cx + (ax * sx + az * sz) * sIz;
        var shy = cy + (bx * sx + by * fy + bz * sz) * sIz;
        var srx = f * mShadowR * sIz;
        var sry = srx * -wy;
        xf.setMatrix([2 * srx / SHADOW_W, 0.0, shx - srx, 0.0, 2 * sry / SHADOW_H, shy - sry]);
        dc.drawBitmap2(0, 0, mShadow, plain);
    }
}
