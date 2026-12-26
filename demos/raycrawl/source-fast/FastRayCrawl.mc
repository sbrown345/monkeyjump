import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class FastRayApp extends RayApp {
    function initialize() { RayApp.initialize(); }
    function getInitialView() {
        var v = new FastRayView();
        return [v, new RayDelegate(v)];
    }
}

class FastRayView extends RayView {
    function initialize() { RayView.initialize(); }

    function onUpdate(dc as Dc) as Void {
        var t0 = System.getTimer();
        if (mLastT != 0 && mN < 100000) {
            mSumFrame += t0 - mLastT;
            mN++;
        }
        mLastT = t0;
        mFrame++;
        if (mDemo) { demoStep(); }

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
        var cams = mCam, tex = mTex, texDark = mTexDark;
        var mx = px.toNumber(), my = py.toNumber();
        var start = my * MW + mx;
        var west = px - mx, east = mx + 1.0 - px, north = py - my, south = my + 1.0 - py;
        var whole = false;
        var sx = 0;
        var hit = 0, perp = 0.0, tx = 0, pic = tex[0];
        for (var c = 0, cols = mCols; c < cols; c++) {
            var cam = cams[c];
            var rdx = dx + plx * cam;
            var rdy = dy + ply * cam;
            var stepX = 1, stepY = MW;
            var ddx, ddy, sdx, sdy;
            if (rdx < 0) { stepX = -1; ddx = -1.0 / rdx; sdx = west * ddx; } else { ddx = rdx == 0.0 ? 1000000.0 : 1.0 / rdx; sdx = east * ddx; }
            if (rdy < 0) { stepY = -MW; ddy = -1.0 / rdy; sdy = north * ddy; } else { ddy = rdy == 0.0 ? 1000000.0 : 1.0 / rdy; sdy = south * ddy; }
            // The map has a wall all round, so every ray ends.
            var at = start;
            while (true) {
                if (sdx < sdy) {
                    at += stepX;
                    hit = map[at];
                    if (hit != 0) {
                        perp = sdx + ddx - ddx;
                        if (perp < 0.05) { perp = 0.05; }
                        var wx = py + perp * rdy;
                        tx = ((wx - wx.toNumber()) * TEX).toNumber();
                        if (rdx > 0) { tx = TEX - 1 - tx; }
                        pic = tex[hit - 1];
                        break;
                    }
                    sdx += ddx;
                } else {
                    at += stepY;
                    hit = map[at];
                    if (hit != 0) {
                        perp = sdy + ddy - ddy;
                        if (perp < 0.05) { perp = 0.05; }
                        var wx = px + perp * rdx;
                        tx = ((wx - wx.toNumber()) * TEX).toNumber();
                        if (rdy < 0) { tx = TEX - 1 - tx; }
                        pic = texDark[hit - 1];
                        break;
                    }
                    sdy += ddy;
                }
            }
            var h = SCR / perp;
            var scale = h / TEX;
            opt[:bitmapX] = tx;
            xf.setToScale(cw, scale);
            if (h > SCR) {
                var rows = (TEX * SCR / h).toNumber() + 2;
                if (rows > TEX) { rows = TEX; }
                var top = (TEX - rows) / 2;
                opt[:bitmapY] = top;
                opt[:bitmapHeight] = rows;
                whole = false;
                dc.drawBitmap2(sx - cw * tx, HALF - rows * scale / 2 - scale * top, pic, opt);
            } else {
                if (!whole) { opt[:bitmapY] = 0; opt[:bitmapHeight] = TEX; whole = true; }
                dc.drawBitmap2(sx - cw * tx, HALF - h / 2, pic, opt);
            }
            sx += colW;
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
}
