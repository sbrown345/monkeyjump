import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

// RayCrawl: a grid raycaster shaped by the fenix 9 Pro's measured costs.
// - One drawBitmap2 per screen column: a 1-pixel-wide slice of a 32x32
//   texture, scaled by one reused AffineTransform (setToScale).
// - Textures are BufferedBitmaps generated at start: drawing from a
//   resource costs ~4x more per call.
// - Everything is drawn straight to the screen: drawing into a buffer adds
//   ~0.45 ms per call.
// - A slice keeps its place in the whole texture (the watch draws source
//   pixel (bx, by) at (x + bx, y + by), transform included), so each column
//   is drawn at its screen x minus its scaled slice offset.
// - One options dictionary is reused; only :bitmapX (and the slice rows for
//   close walls) change per column.
// Every 60 frames it logs "#F cols=N frame=ms work=ms fps=F".
// Benchmark: in the demo walk it times each column width in turn (30 frames
// to settle, then 240) and logs "#B w=4 cols=117 frame=ms work=ms fps=F",
// then "#B done", then calls mOnDone if MJ Probe set it (the bench runs
// inside MJ Probe for `mj lab`, src/lab/benches.ts). The walk is per frame, not per second, so the watch and
// the simulator see the same views.

const TEX = 32;
const MW = 16;
const SCR = 466;
const HALF = 233;
const BENCH_W = [4, 6, 8, 3];
const BENCH_WARM = 30;
const BENCH_N = 240;

class RayApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var v = new RayView();
        return [v, new RayDelegate(v)];
    }
}

class RayView extends WatchUi.View {
    // 16x16 cells: 0 empty, 1 brick, 2 stone, 3 wood, 4 metal.
    var mMap = [
        1,1,1,1,1,1,1,1,2,2,2,2,2,2,2,2,
        1,0,0,0,0,0,0,1,2,0,0,0,0,0,0,2,
        1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,
        1,0,0,3,3,0,0,1,2,0,0,4,4,0,0,2,
        1,0,0,3,3,0,0,1,2,0,0,4,4,0,0,2,
        1,0,0,0,0,0,0,1,2,0,0,0,0,0,0,2,
        1,1,1,0,1,1,1,1,2,2,2,0,2,2,2,2,
        3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,4,
        3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,4,
        3,3,3,0,3,3,3,3,4,4,4,0,4,4,4,4,
        3,0,0,0,0,0,0,3,4,0,0,0,0,0,0,4,
        3,0,0,2,2,0,0,0,0,0,0,1,1,0,0,4,
        3,0,0,2,2,0,0,3,4,0,0,1,1,0,0,4,
        3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,4,
        3,0,0,0,0,0,0,3,4,0,0,0,0,0,0,4,
        3,3,3,3,3,3,3,3,4,4,4,4,4,4,4,4
    ];
    var mTex = [];      // lit walls (x sides)
    var mTexDark = [];  // y sides, darker
    var mXf;
    var mOpt;
    // camera
    var mPx = 2.5;
    var mPy = 2.5;
    var mDx = 1.0;
    var mDy = 0.0;
    var mPlx = 0.0;
    var mPly = 0.66;
    // columns
    var mColW = 4;
    var mCols = 0;
    var mCam = [];
    // control
    var mDemo = true;
    var mFrame = 0;
    // stats
    var mLastT = 0;
    var mSumFrame = 0;
    var mSumWork = 0;
    var mN = 0;
    var mFps = 0.0;
    var mWorkMs = 0.0;
    var mFpsByWidth = {};
    var mBenchI = 0;          // index into BENCH_W; past the end when done
    var mBenchDone = false;
    var mOnDone = null;       // set by MJ Probe: called after "#B done"

    function initialize() {
        View.initialize();
        for (var i = 0; i < 4; i++) {
            mTex.add(makeTexture(i, false));
            mTexDark.add(makeTexture(i, true));
        }
        mXf = new Graphics.AffineTransform();
        mOpt = { :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 1, :bitmapHeight => TEX, :transform => mXf };
        setColumns(4);
    }

    function setColumns(w) {
        mColW = w;
        mCols = (SCR + w - 1) / w;
        mCam = new [mCols];
        for (var c = 0; c < mCols; c++) {
            mCam[c] = 2.0 * (c * w + w / 2.0) / SCR - 1.0;
        }
        mSumFrame = 0;
        mSumWork = 0;
        mN = 0;
        mBase = 0;
        mFps = 0.0;
    }

    function cycleColumns() {
        setColumns(mColW == 4 ? 6 : mColW == 6 ? 8 : mColW == 8 ? 3 : 4);
    }

    // ------------------------------------------------------------ textures
    function shade(c, dark) {
        if (!dark) { return c; }
        var r = ((c >> 16) & 0xFF) * 6 / 10;
        var g = ((c >> 8) & 0xFF) * 6 / 10;
        var b = (c & 0xFF) * 6 / 10;
        return (r << 16) | (g << 8) | b;
    }

    function makeTexture(kind, dark) {
        var bmp = Graphics.createBufferedBitmap({ :width => TEX, :height => TEX }).get();
        var d = bmp.getDc();
        var seed = 12345 + kind * 777;
        if (kind == 0) {
            // brick: red bricks, grey mortar, staggered rows of 8 px
            d.setColor(shade(0x8A8A80, dark), shade(0x8A8A80, dark));
            d.clear();
            for (var row = 0; row < 4; row++) {
                var off = (row % 2) * 8;
                for (var bx = -8; bx < TEX; bx += 16) {
                    seed = (seed * 1103515245 + 12345) & 0x7FFFFFFF;
                    var red = 0x9A2A1E + ((seed >> 8) % 3) * 0x0F0500;
                    d.setColor(shade(red, dark), -1);
                    d.fillRectangle(bx + off + 1, row * 8 + 1, 14, 6);
                }
            }
        } else if (kind == 1) {
            // stone: 8x8 blocks in random greys with dark seams
            d.setColor(shade(0x3A3A3A, dark), shade(0x3A3A3A, dark));
            d.clear();
            for (var by = 0; by < TEX; by += 8) {
                for (var bx = 0; bx < TEX; bx += 8) {
                    seed = (seed * 1103515245 + 12345) & 0x7FFFFFFF;
                    var g = 0x70 + (seed >> 10) % 0x30;
                    d.setColor(shade((g << 16) | (g << 8) | g, dark), -1);
                    d.fillRectangle(bx + 1, by + 1, 7, 7);
                }
            }
        } else if (kind == 2) {
            // wood: vertical planks with grain
            for (var px = 0; px < TEX; px += 8) {
                seed = (seed * 1103515245 + 12345) & 0x7FFFFFFF;
                d.setColor(shade(0x7A4B22 + ((seed >> 9) % 3) * 0x080400, dark), -1);
                d.fillRectangle(px, 0, 8, TEX);
                d.setColor(shade(0x4A2A10, dark), -1);
                d.fillRectangle(px, 0, 1, TEX);
                for (var gy = 3; gy < TEX; gy += 7) {
                    d.fillRectangle(px + 2 + (gy % 4), gy, 3, 1);
                }
            }
        } else {
            // metal: blue-grey panels with rivets
            d.setColor(shade(0x4E6272, dark), shade(0x4E6272, dark));
            d.clear();
            d.setColor(shade(0x2C3842, dark), -1);
            d.fillRectangle(0, 15, TEX, 2);
            d.fillRectangle(15, 0, 2, TEX);
            d.setColor(shade(0xA8B8C4, dark), -1);
            for (var ry = 4; ry < TEX; ry += 16) {
                for (var rx = 4; rx < TEX; rx += 16) {
                    d.fillRectangle(rx, ry, 2, 2);
                    d.fillRectangle(rx + 7, ry + 7, 2, 2);
                }
            }
        }
        return bmp;
    }

    // ------------------------------------------------------------ movement
    function cell(x, y) {
        var cx = x.toNumber();
        var cy = y.toNumber();
        if (cx < 0 || cy < 0 || cx >= MW || cy >= MW) { return 1; }
        return mMap[cy * MW + cx];
    }

    function turn(a) {
        var c = Math.cos(a);
        var s = Math.sin(a);
        var dx = mDx;
        mDx = dx * c - mDy * s;
        mDy = dx * s + mDy * c;
        var px = mPlx;
        mPlx = px * c - mPly * s;
        mPly = px * s + mPly * c;
    }

    function move(d) {
        var nx = mPx + mDx * d;
        var ny = mPy + mDy * d;
        if (cell(nx, mPy) == 0) { mPx = nx; }
        if (cell(mPx, ny) == 0) { mPy = ny; }
    }

    // Scripted walk: forward, turning away from walls, with a slow sway.
    function demoStep() {
        if (cell(mPx + mDx * 0.7, mPy + mDy * 0.7) != 0) {
            turn(0.09);
        } else {
            move(0.09);
            turn(0.012 * Math.sin(mFrame * 0.021));
        }
    }

    // ------------------------------------------------------------ bench
    function benchStep() {
        if (mN == BENCH_WARM) {
            // settled: start timing from here
            mSumFrame = 0;
            mSumWork = 0;
            mBase = mN;
        }
        if (mN - mBase == BENCH_N && mBase > 0) {
            var n = (mN - mBase).toFloat();
            var fr = mSumFrame / n;
            var wk = mSumWork / n;
            System.println("#B w=" + mColW + " cols=" + mCols + " frame=" + fr.format("%.2f") + " work=" + wk.format("%.2f") + " fps=" + (1000.0 / fr).format("%.2f"));
            mFpsByWidth.put(mColW, 1000.0 / fr);
            mBenchI++;
            if (mBenchI >= BENCH_W.size()) {
                mBenchDone = true;
                System.println("#B done");
                if (mOnDone != null) { mOnDone.invoke(); }
            } else {
                setColumns(BENCH_W[mBenchI]);
                // keep the screen on; this frame is in the untimed warm-up
                if (Attention has :backlight) { try { Attention.backlight(true); } catch (e) {} }
            }
        }
    }
    var mBase = 0;

    // ------------------------------------------------------------ frame
    function onUpdate(dc as Dc) as Void {
        var t0 = System.getTimer();
        if (mLastT != 0 && mN < 100000) {
            mSumFrame += t0 - mLastT;
            mN++;
        }
        mLastT = t0;
        mFrame++;
        if (mDemo) { demoStep(); }

        // ceiling and floor bands
        dc.setColor(0x202430, 0x202430);
        dc.fillRectangle(0, 0, SCR, 120);
        dc.setColor(0x2C3140, -1);
        dc.fillRectangle(0, 120, SCR, HALF - 120);
        dc.setColor(0x3A3226, -1);
        dc.fillRectangle(0, HALF, SCR, 113);
        dc.setColor(0x4A4030, -1);
        dc.fillRectangle(0, HALF + 113, SCR, SCR - HALF - 113);

        var map = mMap;
        var px = mPx, py = mPy, dx = mDx, dy = mDy, plx = mPlx, ply = mPly;
        var colW = mColW;
        var cw = colW.toFloat();
        var opt = mOpt;
        var xf = mXf;
        for (var c = 0; c < mCols; c++) {
            var cam = mCam[c];
            var rdx = dx + plx * cam;
            var rdy = dy + ply * cam;
            var mx = px.toNumber();
            var my = py.toNumber();
            var ddx = rdx == 0.0 ? 1000000.0 : 1.0 / rdx;
            if (ddx < 0) { ddx = -ddx; }
            var ddy = rdy == 0.0 ? 1000000.0 : 1.0 / rdy;
            if (ddy < 0) { ddy = -ddy; }
            var stepX = 1, stepY = 1;
            var sdx, sdy;
            if (rdx < 0) { stepX = -1; sdx = (px - mx) * ddx; } else { sdx = (mx + 1.0 - px) * ddx; }
            if (rdy < 0) { stepY = -1; sdy = (py - my) * ddy; } else { sdy = (my + 1.0 - py) * ddy; }
            var hit = 0, side = 0, guard = 0;
            while (hit == 0 && guard < 40) {
                if (sdx < sdy) { sdx += ddx; mx += stepX; side = 0; } else { sdy += ddy; my += stepY; side = 1; }
                hit = map[my * MW + mx];
                guard++;
            }
            if (hit == 0) { continue; }
            var perp = side == 0 ? sdx - ddx : sdy - ddy;
            if (perp < 0.05) { perp = 0.05; }
            var h = SCR / perp;
            var wx = side == 0 ? py + perp * rdy : px + perp * rdx;
            wx -= wx.toNumber();
            var tx = (wx * TEX).toNumber();
            if ((side == 0 && rdx > 0) || (side == 1 && rdy < 0)) { tx = TEX - 1 - tx; }
            var scale = h / TEX;
            opt[:bitmapX] = tx;
            var y;
            var top = 0;
            if (h > SCR) {
                // Close wall: draw only the rows that reach the screen.
                var rows = (TEX * SCR / h).toNumber() + 2;
                if (rows > TEX) { rows = TEX; }
                top = (TEX - rows) / 2;
                opt[:bitmapY] = top;
                opt[:bitmapHeight] = rows;
                y = HALF - rows * scale / 2;
            } else {
                opt[:bitmapY] = 0;
                opt[:bitmapHeight] = TEX;
                y = HALF - h / 2;
            }
            xf.setToScale(cw, scale);
            // A slice keeps its place in the whole texture: source pixel
            // (tx, top) lands at (x + cw * tx, y + scale * top), so take the
            // slice offset back out.
            dc.drawBitmap2(c * colW - cw * tx, y - scale * top, side == 0 ? mTex[hit - 1] : mTexDark[hit - 1], opt);
        }

        var t1 = System.getTimer();
        mSumWork += t1 - t0;
        if (mDemo && !mBenchDone) { benchStep(); }
        if (mN > 0 && mN % 60 == 0) {
            var fr = mSumFrame.toFloat() / (mN - mBase);
            mWorkMs = mSumWork.toFloat() / (mN - mBase);
            mFps = fr > 0 ? 1000.0 / fr : 0.0;
            System.println("#F cols=" + mCols + " frame=" + fr.format("%.1f") + " work=" + mWorkMs.format("%.1f") + " fps=" + mFps.format("%.1f"));
        }
        drawLabels(dc);
        WatchUi.requestUpdate();
    }

    function drawLabels(dc as Dc) as Void {
        var center = Graphics.TEXT_JUSTIFY_CENTER;
        if (mDemo && mBenchDone) {
            dc.setColor(0x101218, -1);
            dc.fillRectangle(0, 118, SCR, 230);
            dc.setColor(0xFFD070, -1);
            dc.drawText(HALF, 126, Graphics.FONT_XTINY, "Thin columns: sharp, slow", center);
            dc.setColor(0xFFFFFF, -1);
            var y = 170;
            for (var w = 3; w <= 8; w++) {
                var fps = mFpsByWidth[w];
                if (fps == null) { continue; }
                dc.drawText(HALF, y, Graphics.FONT_XTINY, w + " px wide: " + fps.format("%.1f") + " fps", center);
                y += 42;
            }
            dc.drawText(HALF, 390, Graphics.FONT_XTINY, "UP or DOWN: walk", center);
            return;
        }
        dc.setColor(0xFFFFFF, -1);
        dc.drawText(HALF, 48, Graphics.FONT_XTINY, mColW + " px columns " + (mFps > 0 ? mFps.format("%.1f") + " fps" : "timing"), center);
        dc.drawText(HALF, 390, Graphics.FONT_XTINY, mDemo ? "Test " + (mBenchI + 1) + " of " + BENCH_W.size() : "MENU: demo", center);
    }
}

class RayDelegate extends WatchUi.BehaviorDelegate {
    var mV;
    function initialize(v) { BehaviorDelegate.initialize(); mV = v; }
    function drive() { mV.mDemo = false; mV.mBenchDone = true; }
    function onPreviousPage() as Boolean { drive(); mV.move(0.35); return true; }
    function onNextPage() as Boolean { drive(); mV.move(-0.35); return true; }
    function onSelect() as Boolean { drive(); mV.turn(0.25); return true; }
    function onBack() as Boolean {
        if (mV.mDemo) { return false; } // exit
        mV.turn(-0.25);
        return true;
    }
    function onMenu() as Boolean {
        if (mV.mDemo) { mV.cycleColumns(); } else { mV.mDemo = true; }
        return true;
    }
}
