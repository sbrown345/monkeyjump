import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

// MJ Mesh: a spinning, flat-shaded torus drawn the way a small 3D game
// would: rotate every vertex (two axes), project, cull back faces, sort the
// rest by depth into buckets, then one fillPolygon per face with a colour
// from its normal. Each quad's points are a new array literal per frame.
// Benchmark: for each mesh size it draws 15 frames to settle, then 60, and
// logs "#B faces=N frame=ms work=ms drawn=K", then "#B done", then calls
// mOnDone if MJ Probe set it (src/lab/benches.ts).

const MESH_SIZES = [[8, 6], [12, 8], [16, 12]]; // [ring segments, tube segments]
const MESH_WARM = 15;
const MESH_N = 60;
const BUCKETS = 48;

class MeshApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var v = new MeshView();
        return [v, new MeshDelegate(v)];
    }
}

class MeshView extends WatchUi.View {
    var mOnDone = null;
    var mVx = [];  // model vertices
    var mVy = [];
    var mVz = [];
    var mPx = [];  // projected
    var mPy = [];
    var mRz = [];  // rotated z (depth)
    var mFaces = []; // [a, b, c, d] vertex indices
    var mHead = new [BUCKETS];
    var mNext = [];
    var mAngle = 0.0;
    var mSize = 0;
    var mN = 0;
    var mBase = 0;
    var mLastT = 0;
    var mSumFrame = 0;
    var mSumWork = 0;
    var mSumDrawn = 0;
    var mDone = false;

    function initialize() {
        View.initialize();
        build(MESH_SIZES[0][0], MESH_SIZES[0][1]);
    }

    function build(ring, tube) {
        mVx = []; mVy = []; mVz = []; mFaces = [];
        for (var i = 0; i < ring; i++) {
            var u = i * 6.2832 / ring;
            var cu = Math.cos(u), su = Math.sin(u);
            for (var j = 0; j < tube; j++) {
                var w = j * 6.2832 / tube;
                var r = 1.0 + 0.45 * Math.cos(w);
                mVx.add(r * cu);
                mVy.add(0.45 * Math.sin(w));
                mVz.add(r * su);
            }
        }
        for (var i = 0; i < ring; i++) {
            for (var j = 0; j < tube; j++) {
                var i2 = (i + 1) % ring, j2 = (j + 1) % tube;
                mFaces.add([i * tube + j, i2 * tube + j, i2 * tube + j2, i * tube + j2]);
            }
        }
        var n = mVx.size();
        mPx = new [n]; mPy = new [n]; mRz = new [n];
        mNext = new [mFaces.size()];
    }

    function onUpdate(dc as Dc) as Void {
        var t0 = System.getTimer();
        if (mLastT != 0) { mSumFrame += t0 - mLastT; mN++; }
        mLastT = t0;
        mAngle += 0.07;
        var ca = Math.cos(mAngle), sa = Math.sin(mAngle);
        var cb = Math.cos(mAngle * 0.6), sb = Math.sin(mAngle * 0.6);
        var n = mVx.size();
        for (var i = 0; i < n; i++) {
            // rotate about y, then about x, then push back from the camera
            var x = mVx[i] * ca + mVz[i] * sa;
            var z = mVz[i] * ca - mVx[i] * sa;
            var y = mVy[i] * cb - z * sb;
            z = mVy[i] * sb + z * cb + 3.2;
            var k = 300.0 / z;
            mPx[i] = (233 + x * k).toNumber();
            mPy[i] = (233 + y * k).toNumber();
            mRz[i] = z;
        }
        for (var b = 0; b < BUCKETS; b++) { mHead[b] = -1; }
        var nf = mFaces.size();
        for (var f = 0; f < nf; f++) {
            var q = mFaces[f];
            var a = q[0], b1 = q[1], c = q[2];
            // screen-space winding: skip faces turned away
            var cross = (mPx[b1] - mPx[a]) * (mPy[c] - mPy[a]) - (mPy[b1] - mPy[a]) * (mPx[c] - mPx[a]);
            if (cross <= 0) { continue; }
            var d = ((mRz[a] + mRz[c]) * 0.5 - 1.6) * (BUCKETS / 3.2);
            var bi = d.toNumber();
            if (bi < 0) { bi = 0; } else if (bi >= BUCKETS) { bi = BUCKETS - 1; }
            mNext[f] = mHead[bi];
            mHead[bi] = f;
        }
        dc.setColor(0x000000, 0x0A1420);
        dc.clear();
        var drawn = 0;
        for (var b = BUCKETS - 1; b >= 0; b--) {
            var f = mHead[b];
            while (f >= 0) {
                var q = mFaces[f];
                var a = q[0], b1 = q[1], c = q[2], e = q[3];
                var shade = 60 + ((BUCKETS - b) * 4);
                if (shade > 255) { shade = 255; }
                dc.setColor((shade << 16) | ((shade * 3 / 4) << 8) | (shade / 3), -1);
                dc.fillPolygon([[mPx[a], mPy[a]], [mPx[b1], mPy[b1]], [mPx[c], mPy[c]], [mPx[e], mPy[e]]]);
                drawn++;
                f = mNext[f];
            }
        }
        var t1 = System.getTimer();
        mSumWork += t1 - t0;
        mSumDrawn += drawn;
        if (!mDone) { benchStep(nf); }
        dc.setColor(0xFFFFFF, -1);
        dc.drawText(233, 420, Graphics.FONT_XTINY, mDone ? "bench done" : "mesh " + (mSize + 1) + "/" + MESH_SIZES.size(), Graphics.TEXT_JUSTIFY_CENTER);
        WatchUi.requestUpdate();
    }

    function benchStep(nf) {
        if (mN == MESH_WARM) { mSumFrame = 0; mSumWork = 0; mSumDrawn = 0; mBase = mN; }
        if (mBase > 0 && mN - mBase == MESH_N) {
            var k = (mN - mBase).toFloat();
            System.println("#B faces=" + nf + " frame=" + (mSumFrame / k).format("%.2f") + " work=" + (mSumWork / k).format("%.2f") + " drawn=" + (mSumDrawn / k).format("%.1f"));
            mSize++;
            if (mSize >= MESH_SIZES.size()) {
                mDone = true;
                System.println("#B done");
                if (mOnDone != null) { mOnDone.invoke(); }
                return;
            }
            build(MESH_SIZES[mSize][0], MESH_SIZES[mSize][1]);
            mN = 0; mBase = 0; mLastT = 0;
        }
    }
}

class MeshDelegate extends WatchUi.BehaviorDelegate {
    var mV;
    function initialize(v) { BehaviorDelegate.initialize(); mV = v; }
}
