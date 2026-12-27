import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

const M_LOAD = 0;
const M_TITLE = 1;
const M_HELP = 2;
const M_PLAY = 3;
const M_PAUSE = 4;
const M_DEAD = 5;
const M_WIN = 6;
const M_ENTER = 7;
const M_CTRL = 8;
const CTRL_VISIBLE = 6;

const DETAIL_W = [4, 6, 8];
const DETAIL_NAME = ["High", "Medium", "Low"];
const TITLE_WALL = 11;
const PAUSE_ITEMS = 7;
const MAX_SPRITES = 40;
const PLANE = 0.66;
const FLAT = 0.002;
const CEIL_EDGE = [0.0, 0.34, 0.6, 0.78, 0.9];
const CEIL_COL = [0x2C2216, 0x241C12, 0x1C160E, 0x14100A, 0x0C0A06];
const FLOOR_COL = [0x584226, 0x46341C, 0x342614, 0x221A0E, 0x120E08];

class DuatApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var v = new DuatView();
        return [v, new DuatDelegate(v)];
    }
}

class DuatView extends WatchUi.View {
    var mWorld = new World();
    var mCtl = new Controls();
    var mSound = new Sound();
    var mCtlSel = 0;
    var mCtlFrom = M_TITLE;
    var mDragX = -1;
    var mArt = new Art();
    var mMode = M_LOAD;
    var mW = 0;
    var mH = 0;
    var mHalf = 0;
    var mColW = 6;
    var mCols = 0;
    var mDetail = 1;
    var mCam = [];
    var mZ = [];
    var mXf = new Graphics.AffineTransform();
    var mOpt;
    var mSprXf = new Graphics.AffineTransform();
    var mSprOpt;
    var mWeapXf = new Graphics.AffineTransform();
    var mWeapOpt;
    var mWeapScale = 3.0;
    var mRimXf = new Graphics.AffineTransform();
    var mRimOpt;
    var mSK = new [MAX_SPRITES];

    var mHud = null;
    var mHudKey = -1;
    var mHudW = 0;
    var mHudH = 0;
    var mMsgBmp = null;
    var mMsgSeq = -1;
    var mMsgW = 0;

    var mLastT = 0;
    var mSel = 0;
    var mEndT = 0.0;
    var mSeenHelp = false;
    var mPressedIn = {};

    var mN = 0;
    var mSumFrame = 0;
    var mSumWork = 0;

    function initialize() {
        View.initialize();
        mOpt = { :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 1, :bitmapHeight => TEX, :transform => mXf };
        mSprOpt = { :transform => mSprXf };
        mWeapOpt = { :transform => mWeapXf };
        mRimOpt = { :transform => mRimXf, :filterMode => Graphics.FILTER_MODE_BILINEAR };
    }

    function onLayout(dc as Dc) as Void {
        mW = dc.getWidth();
        mH = dc.getHeight();
        mHalf = mH / 2;
        setDetail(mDetail);
        mWeapScale = mW / 112.0;
        mWeapXf.setToScale(mWeapScale, mWeapScale);
        mRimXf.setToScale(mW / RIM_W.toFloat(), mH / RIM_W.toFloat());
        mHudW = (mW * 0.54).toNumber();
        mHudH = (mH * 0.085).toNumber();
        mMsgW = (mW * 0.72).toNumber();
    }

    function setDetail(i) {
        mDetail = i;
        mColW = DETAIL_W[i];
        mCols = (mW + mColW - 1) / mColW;
        mCam = new [mCols];
        mZ = new [mCols];
        for (var c = 0; c < mCols; c++) {
            mCam[c] = 2.0 * (c * mColW + mColW / 2.0) / mW - 1.0;
        }
        mN = 0;
        mSumFrame = 0;
        mSumWork = 0;
        mSumStep = 0;
        mSumWalls = 0;
        mSumSprites = 0;
        mLastFrame = 0;
    }

    function startGame() {
        mLoadI = 0;
        mSound.keepWarm();
        mMode = M_ENTER;
    }
    var mLoadI = 0;

    function enterStep(dc) {
        var w = mWorld;
        if (w.loadStep(mLoadI)) {
            mHudKey = -1;
            mMsgSeq = -1;
            mLastT = 0;
            mMode = M_PLAY;
            w.setControls(mCtl.stepRad(), mCtl.mAuto);
            w.say(LEVEL_NAME);
        }
        mLoadI++;
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        center(dc, mH * 0.45, Graphics.FONT_SMALL, 0xE8B830, LEVEL_NAME);
        center(dc, mH * 0.56, Graphics.FONT_XTINY, 0x8A7A60, DIFF_NAME[w.mDiff]);
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Dc) as Void {
        var t0 = System.getTimer();
        if (mMode == M_LOAD) {
            loadStep(dc, t0);
            return;
        }
        if (mMode == M_TITLE) { drawTitle(dc); return; }
        if (mMode == M_ENTER) { enterStep(dc); return; }
        if (mMode == M_HELP) { drawHelp(dc); return; }
        if (mMode == M_CTRL) { drawControls(dc); return; }
        var dt = mLastT == 0 ? 0.03 : (t0 - mLastT) / 1000.0;
        if (dt > 0.12) { dt = 0.12; }
        mLastT = t0;
        var w = mWorld;
        if (mMode == M_PLAY) {
            w.mCue = S_NONE;
            w.step(dt);
            mSound.step(w.mCue);
            mSumStep += System.getTimer() - t0;
            if (w.mDead) { mMode = M_DEAD; mEndT = 0.0; }
            else if (w.mWon) { mMode = M_WIN; mEndT = 0.0; }
        }
        drawScene(dc);
        if (mMode == M_PLAY) {
            WatchUi.requestUpdate();
            perfLog(t0);
        } else if (mMode == M_PAUSE) {
            drawPause(dc);
        } else if (mMode == M_DEAD) {
            mEndT += dt;
            drawDead(dc);
            if (mEndT < 0.8) { WatchUi.requestUpdate(); }
        } else if (mMode == M_WIN) {
            mEndT += dt;
            drawWin(dc);
        }
    }

    function perfLog(t0) {
        var t1 = System.getTimer();
        if (mN > 0) { mSumWork += t1 - t0; }
        if (mLastFrame != 0) { mSumFrame += t0 - mLastFrame; }
        mLastFrame = t0;
        mN++;
        if (mN % 60 == 0) {
            var fr = mSumFrame.toFloat() / (mN - 1);
            var n = mN.toFloat();
            System.println("#F cols=" + mCols + " frame=" + fr.format("%.1f") + " work=" + (mSumWork.toFloat() / (mN - 1)).format("%.1f") + " fps=" + (1000.0 / fr).format("%.1f")
                + " step=" + (mSumStep / n).format("%.1f") + " walls=" + (mSumWalls / n).format("%.1f") + " sprites=" + (mSumSprites / n).format("%.1f"));
        }
    }
    var mLastFrame = 0;
    var mSumStep = 0;
    var mSumWalls = 0;
    var mSumSprites = 0;

    function loadStep(dc, t0) {
        var a = mArt;
        while (!a.done() && System.getTimer() - t0 < 150) { a.step(); }
        dc.setColor(0x0A0806, 0x0A0806);
        dc.clear();
        dc.setColor(0xE8B830, -1);
        dc.drawText(mW / 2, mH * 0.36, Graphics.FONT_MEDIUM, "DUAT", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.setColor(0x8A7A60, -1);
        dc.drawText(mW / 2, mH * 0.5, Graphics.FONT_XTINY, "Descending into the tomb", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        var bw = mW * 0.5;
        dc.setColor(0x3A2A18, -1);
        dc.fillRectangle(mW / 2 - bw / 2, mH * 0.6, bw, 8);
        dc.setColor(0xC8902A, -1);
        dc.fillRectangle(mW / 2 - bw / 2, mH * 0.6, bw * a.mStep / ART_STEPS, 8);
        if (a.done()) { mMode = M_TITLE; }
        WatchUi.requestUpdate();
    }

    function drawScene(dc) {
        var H = mH;
        var half = mHalf;
        var prev = 0;
        for (var i = 0; i < 5; i++) {
            var e = i < 4 ? (CEIL_EDGE[i + 1] * half).toNumber() : half;
            dc.setColor(CEIL_COL[i], -1);
            dc.fillRectangle(0, prev, mW, e - prev);
            dc.setColor(FLOOR_COL[i], -1);
            dc.fillRectangle(0, H - e, mW, e - prev);
            prev = e;
        }
        var ta = System.getTimer();
        drawWalls(dc);
        var tb = System.getTimer();
        drawSprites(dc);
        var tc = System.getTimer();
        mSumWalls += tb - ta;
        mSumSprites += tc - tb;
        drawWeapon(dc);
        var w = mWorld;
        if (w.mHurt > 0 || w.mGlow > 0) {
            dc.drawBitmap2(0, 0, mArt.mRim[w.mHurt > 0 ? 0 : 1], mRimOpt);
        }
        drawHud(dc);
    }

    function drawWalls(dc) {
        var w = mWorld;
        var grid = w.mGrid;
        var dOpen = w.mDOpen;
        var dVert = w.mDVert;
        var dKey = w.mDKey;
        var pKind = w.mPKind;
        var px = w.mPx;
        var py = w.mPy;
        var dx = w.mDx;
        var dy = w.mDy;
        var plx = w.mPlx;
        var ply = w.mPly;
        var pwX = w.mPwBX;
        var pwY = w.mPwBY;
        var pwKind = w.mPwKind;
        var tex = mArt.mWall;
        var cam = mCam;
        var zb = mZ;
        var opt = mOpt;
        var xf = mXf;
        var colW = mColW;
        var cw = colW.toFloat();
        var H = mH;
        var half = mHalf;
        var halfW = mW / 2.0;
        var camStep = colW / halfW;
        var invDet = 1.0 / (plx * dy - dx * ply);
        var flatX = plx < FLAT && plx > -FLAT;
        var flatY = ply < FLAT && ply > -FLAT;
        var mx0 = px.toNumber();
        var my0 = py.toNumber();
        var ci0 = my0 * MW + mx0;
        var fx = px - mx0;
        var fy = py - my0;
        var cols = mCols;
        var whole = false;

        var first = -1;
        var last = 0;
        var miss = 0;
        var c = 0;
        var wall = 0;
        var wallKind = 0;
        var wallAt = 0.0;
        var wallCell = 0;
        var wallSide = 0;
        var open = 0.0;
        var rising = false;
        while (c < cols) {
            var cm = cam[c];
            var rdx = dx + plx * cm;
            var rdy = dy + ply * cm;
            var ddx = rdx == 0.0 ? 1000000.0 : 1.0 / rdx;
            var ddy = rdy == 0.0 ? 1000000.0 : 1.0 / rdy;
            var cx = 1;
            var cy = MW;
            var sdx;
            var sdy;
            if (rdx < 0) { cx = -1; ddx = -ddx; sdx = fx * ddx; } else { sdx = (1.0 - fx) * ddx; }
            if (rdy < 0) { cy = -MW; ddy = -ddy; sdy = fy * ddy; } else { sdy = (1.0 - fy) * ddy; }
            var ci = ci0;
            var side = 0;
            var kind = -1;
            var perp = 0.0;
            var op = 0.0;
            var code = 0;
            while (kind < 0) {
                code = 0;
                while (code == 0) {
                    if (sdx < sdy) { sdx += ddx; ci += cx; } else { sdy += ddy; ci += cy; }
                    code = grid[ci];
                }
                var lx = sdx - ddx;
                var ly = sdy - ddy;
                side = lx > ly ? 0 : 1;
                if (code < DOOR0 || code >= PUSH0 && code < MOVING) {
                    perp = side == 0 ? lx : ly;
                    if (code >= PUSH0) {
                        kind = pKind[code - PUSH0];
                    } else {
                        var back = grid[ci - (side == 0 ? cx : cy)];
                        kind = back >= DOOR0 && back < PUSH0 ? K_JAMB : code - 1;
                    }
                } else if (code < PUSH0) {
                    var di = code - DOOR0;
                    var mx = ci % MW;
                    var my = ci / MW;
                    var t = -1.0;
                    var f = 0.0;
                    var vert = dVert[di];
                    if (vert) {
                        if (rdx != 0.0) { t = (mx + 0.5 - px) / rdx; f = py + t * rdy - my; }
                    } else if (rdy != 0.0) {
                        t = (my + 0.5 - py) / rdy;
                        f = px + t * rdx - mx;
                    }
                    if (t > 0 && f >= 0.0 && f < 1.0) {
                        op = dOpen[di];
                        if (f >= op) {
                            perp = t;
                            side = vert ? 0 : 1;
                            kind = K_DOOR + dKey[di];
                        }
                    }
                } else {
                    var tx0 = rdx == 0.0 ? -1000000.0 : (pwX - px) / rdx;
                    var tx1 = rdx == 0.0 ? 1000000.0 : (pwX + 1.0 - px) / rdx;
                    if (tx0 > tx1) { var sw = tx0; tx0 = tx1; tx1 = sw; }
                    var ty0 = rdy == 0.0 ? -1000000.0 : (pwY - py) / rdy;
                    var ty1 = rdy == 0.0 ? 1000000.0 : (pwY + 1.0 - py) / rdy;
                    if (ty0 > ty1) { var sw2 = ty0; ty0 = ty1; ty1 = sw2; }
                    var tmin = tx0 > ty0 ? tx0 : ty0;
                    var tmax = tx1 < ty1 ? tx1 : ty1;
                    if (tmax >= tmin && tmin > 0) {
                        perp = tmin;
                        side = tx0 > ty0 ? 0 : 1;
                        kind = pwKind;
                    }
                }
            }
            var hit = ci * 2 + side;

            if (first < 0) {
                first = c;
                last = c;
                miss = c + 1;
                wall = hit;
                wallKind = kind;
                wallSide = side;
                open = op;
                if (side == 0) {
                    wallAt = px + perp * rdx;
                    rising = rdx > 0;
                    wallCell = (code == MOVING ? py + perp * rdy : ci / MW).toNumber();
                } else {
                    wallAt = py + perp * rdy;
                    rising = rdy < 0;
                    wallCell = (code == MOVING ? px + perp * rdx : ci % MW).toNumber();
                }
                if (code != MOVING) {
                    var end = rising ? wallCell + 1 : wallCell;
                    var ex = (side == 0 ? wallAt : end) - px;
                    var ey = (side == 0 ? end : wallAt) - py;
                    var ez = invDet * (-ply * ex + plx * ey);
                    var e = cols - 1;
                    if (ez > 0.01) {
                        var ec = halfW * (1.0 + invDet * (dy * ex - dx * ey) / ez) / colW - 0.501;
                        if (ec < e) { e = ec.toNumber(); }
                    }
                    if (e > c) {
                        miss = e + 1;
                        c = e;
                        continue;
                    }
                }
            } else {
                if (hit == wall) { last = c; } else { miss = c; }
                if (last + 1 < miss) {
                    c = (last + miss) / 2;
                    continue;
                }
            }

            var pos = wallSide == 0 ? py : px;
            var dir = wallSide == 0 ? dy : dx;
            var pl = wallSide == 0 ? ply : plx;
            var away = wallSide == 0 ? wallAt - px : wallAt - py;
            var h = H * (wallSide == 0 ? dx + plx * cam[first] : dy + ply * cam[first]) / away;
            var hStep = H * (wallSide == 0 ? plx : ply) * camStep / away;
            var door = wallKind >= K_DOOR && wallKind < K_JAMB;
            var mirror = !door && rising;
            c = first;
            if (last > first && (wallSide == 0 ? flatX : flatY) && h < H * 10) {
                var z = H / h;
                var shade = z < 2.5 ? 0 : z < 5.0 ? 1 : z < 8.5 ? 2 : 3;
                var from = wallCell + (door ? open : mirror ? 1.0 : 0.0);
                var scale = h / TEX;
                opt[:bitmapX] = 0;
                opt[:bitmapWidth] = TEX;
                if (!whole) { opt[:bitmapY] = 0; opt[:bitmapHeight] = TEX; whole = true; }
                var wide = halfW / (z * PLANE);
                var left = halfW * (1.0 + ((from - pos) / z - dir) / pl);
                var forward = door && rising;
                if (!forward) { left -= wide; }
                var right = left + wide;
                var clipL = first * colW;
                var clipR = (last + 1) * colW;
                if (left > clipL) { left = clipL; }
                if (right < clipR) { right = clipR; }
                xf.setToScale((forward ? right - left : left - right) / TEX.toFloat(), scale);
                dc.setClip(clipL, 0, clipR - clipL, H);
                dc.drawBitmap2(forward ? left : right, half - h / 2, tex[wallKind * 8 + shade * 2 + wallSide], opt);
                dc.clearClip();
                opt[:bitmapWidth] = 1;
                while (c <= last) { zb[c] = z; c++; }
            }
            var ray = dir + pl * cam[first];
            var rayStep = pl * camStep;
            var off = pos - wallCell - (door ? open : 0.0);
            var face = wallKind * 8 + wallSide;
            while (c <= last) {
                var z = H / h;
                zb[c] = z;
                var tx = ((off + z * ray) * TEX).toNumber();
                if (tx > TEX - 1) { tx = TEX - 1; } else if (tx < 0) { tx = 0; }
                if (mirror) { tx = TEX - 1 - tx; }
                var tall = z < 0.05 ? H * 20.0 : h;
                var scale = tall / TEX;
                opt[:bitmapX] = tx;
                if (tall > H) {
                    var rows = (TEX * H / tall).toNumber() + 2;
                    if (rows > TEX) { rows = TEX; }
                    opt[:bitmapY] = (TEX - rows) / 2;
                    opt[:bitmapHeight] = rows;
                    whole = false;
                } else if (!whole) {
                    opt[:bitmapY] = 0;
                    opt[:bitmapHeight] = TEX;
                    whole = true;
                }
                xf.setToScale(cw, scale);
                dc.drawBitmap2(c * colW - cw * tx, half - tall / 2, tex[face + (z < 2.5 ? 0 : z < 5.0 ? 2 : z < 8.5 ? 4 : 6)], opt);
                h += hStep;
                ray += rayStep;
                c++;
            }
            first = -1;
        }
    }

    function drawSprites(dc) {
        var w = mWorld;
        var X = w.mTX;
        var Y = w.mTY;
        var px = w.mPx;
        var py = w.mPy;
        var dx = w.mDx;
        var dy = w.mDy;
        var plx = w.mPlx;
        var ply = w.mPly;
        var invDet = 1.0 / (plx * dy - dx * ply);
        var zb = mZ;
        var colW = mColW;
        var last = mCols - 1;
        var H = mH;
        var halfW = mW / 2.0;
        var keys = mSK;
        var cnt = 0;
        var nr = w.visibleRooms();
        var vis = w.mVisRooms;
        var rt = w.mRoomThings;
        for (var ri = 0; ri <= nr; ri++) {
            var list = ri < nr ? rt[vis[ri]] : w.mDyn;
            var m = list.size();
            for (var j = 0; j < m; j++) {
                var i = list[j];
                var sx = X[i] - px;
                var sy = Y[i] - py;
                var ty = invDet * (-ply * sx + plx * sy);
                if (ty < 0.3 || ty > 18.0) { continue; }
                var h = H / ty;
                var x0 = halfW * (1.0 + invDet * (dy * sx - dx * sy) / ty) - h / 2;
                if (x0 + h < 0) { continue; }
                var c0 = x0 < 0 ? 0 : (x0 / colW).toNumber();
                var c1 = ((x0 + h) / colW).toNumber();
                if (c1 > last) { c1 = last; }
                while (c0 <= c1 && ty >= zb[c0]) { c0++; }
                if (c0 > c1 || cnt == MAX_SPRITES) { continue; }
                keys[cnt] = (ty * 64).toNumber() * 256 + i;
                cnt++;
            }
        }
        for (var a = 1; a < cnt; a++) {
            var k = keys[a];
            var b = a - 1;
            while (b >= 0 && keys[b] < k) {
                keys[b + 1] = keys[b];
                b--;
            }
            keys[b + 1] = k;
        }
        var things = w.mThings;
        var spr = mArt.mSpr;
        var half = mHalf;
        var xf = mSprXf;
        var opt = mSprOpt;
        var flick = (w.mTime * 6).toNumber() % 2;
        for (var k = 0; k < cnt; k++) {
            var i = keys[k] % 256;
            var sx = X[i] - px;
            var sy = Y[i] - py;
            var ty = invDet * (-ply * sx + plx * sy);
            var h = H / ty;
            var x0 = halfW * (1.0 + invDet * (dy * sx - dx * sy) / ty) - h / 2;
            var c0 = x0 < 0 ? 0 : (x0 / colW).toNumber();
            var c1 = ((x0 + h) / colW).toNumber();
            if (c1 > last) { c1 = last; }
            var s = things[i].spr;
            if (s == SP_BRAZIER) { s += flick; }
            var bmp = spr[s * 3 + (ty < 3.0 ? 0 : ty < 6.5 ? 1 : 2)];
            var scale = h / TEX;
            xf.setToScale(scale, scale);
            var y0 = half - h / 2;
            var run = -1;
            var full = true;
            for (var c = c0; c <= c1; c++) {
                if (ty < zb[c]) {
                    if (run < 0) { run = c; }
                } else {
                    full = false;
                    if (run >= 0) {
                        dc.setClip(run * colW, 0, (c - run) * colW, H);
                        dc.drawBitmap2(x0, y0, bmp, opt);
                        dc.clearClip();
                        run = -1;
                    }
                }
            }
            if (run < 0) { continue; }
            if (full) {
                dc.drawBitmap2(x0, y0, bmp, opt);
            } else {
                dc.setClip(run * colW, 0, (c1 + 1 - run) * colW, H);
                dc.drawBitmap2(x0, y0, bmp, opt);
                dc.clearClip();
            }
        }
    }

    function drawWeapon(dc) {
        var w = mWorld;
        var f = w.mWeap * 2 + (w.mAtk > 0 ? 1 : 0);
        var s = mWeapScale;
        var bx = 0.0;
        var by = 0.0;
        if (w.mWalkDir != 0) {
            bx = Math.sin(w.mBob) * mW * 0.02;
            by = Math.cos(w.mBob * 2) * mH * 0.008 + mH * 0.008;
        }
        if (w.mAtk > 0) { by -= mH * 0.02; }
        dc.drawBitmap2(mW / 2 - WEAP_W * s / 2 + bx, mH * 0.9 - TEX * s + by, mArt.mWeap[f], mWeapOpt);
    }

    function drawHud(dc) {
        var w = mWorld;
        var key = (((w.mHp * 128 + w.mAmmo) * 4 + w.mKeys) * 4 + w.mWeap) * 3 + w.mWalkDir + 1;
        if (key != mHudKey) {
            mHudKey = key;
            buildHud();
        }
        dc.drawBitmap(mW / 2 - mHudW / 2, mH * 0.815, mHud);
        if (w.mMsgT > 0 && mMode == M_PLAY) {
            if (w.mMsgSeq != mMsgSeq) {
                mMsgSeq = w.mMsgSeq;
                buildMsg(w.mMsg);
            }
            dc.drawBitmap(mW / 2 - mMsgW / 2, mH * 0.13, mMsgBmp);
        }
    }

    function buildHud() {
        var w = mWorld;
        if (mHud == null) { mHud = Graphics.createBufferedBitmap({ :width => mHudW, :height => mHudH }).get(); }
        var d = mHud.getDc();
        var hw = mHudW;
        var hh = mHudH;
        var cy = hh / 2;
        d.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        d.clear();
        d.setColor(0x1A120A, -1);
        d.fillRoundedRectangle(0, 0, hw, hh, hh / 2);
        d.setColor(0x9A6A18, -1);
        d.setPenWidth(2);
        d.drawRoundedRectangle(1, 1, hw - 2, hh - 2, hh / 2);
        d.setPenWidth(1);
        var low = w.mHp < 30;
        d.setColor(low ? 0xFF3020 : 0xC01020, -1);
        d.fillCircle(hh * 0.62, cy - hh * 0.14, hh * 0.13);
        d.fillRectangle(hh * 0.55, cy - hh * 0.02, hh * 0.15, hh * 0.32);
        d.fillRectangle(hh * 0.4, cy + 0.0, hh * 0.45, hh * 0.1);
        d.setColor(low ? 0xFF5040 : 0xF0E0C0, -1);
        d.drawText(hh * 0.95, cy, Graphics.FONT_TINY, w.mHp.format("%d"), Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        var ks = hh * 0.34;
        var kx = hw / 2 - ks - 3 + hh * 0.2;
        if (w.mWalkDir != 0) {
            d.setColor(w.mWalkDir > 0 ? 0x60D060 : 0xE0A040, -1);
            var ax0 = kx + 2 * (ks + 6);
            var tip = w.mWalkDir > 0 ? cy - ks / 2 : cy + ks / 2;
            var base = w.mWalkDir > 0 ? cy + ks / 2 : cy - ks / 2;
            d.fillPolygon([[ax0, base], [ax0 + ks / 2, tip], [ax0 + ks, base]]);
        }
        for (var i = 0; i < 2; i++) {
            var got = (w.mKeys & (1 << i)) != 0;
            d.setColor(i == 0 ? 0xE8B830 : 0x3A6AE0, -1);
            if (got) { d.fillRoundedRectangle(kx + i * (ks + 6), cy - ks / 2, ks, ks, 3); }
            else { d.drawRoundedRectangle(kx + i * (ks + 6), cy - ks / 2, ks, ks, 3); }
        }
        var ax = hw - hh * 0.62;
        d.setColor(0xFFC830, -1);
        d.fillCircle(ax, cy, hh * 0.15);
        d.setColor(w.mWeap == W_KHOPESH ? 0x8A7A60 : 0xF0E0C0, -1);
        d.drawText(ax - hh * 0.3, cy, Graphics.FONT_TINY, w.mWeap == W_KHOPESH && w.mAmmo == 0 ? "-" : w.mAmmo.format("%d"), Graphics.TEXT_JUSTIFY_RIGHT | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    function buildMsg(s) {
        var mh = (mH * 0.075).toNumber();
        if (mMsgBmp == null) { mMsgBmp = Graphics.createBufferedBitmap({ :width => mMsgW, :height => mh }).get(); }
        var d = mMsgBmp.getDc();
        d.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        d.clear();
        d.setColor(0x000000, -1);
        d.drawText(mMsgW / 2 + 2, mh / 2 + 2, Graphics.FONT_XTINY, s, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        d.setColor(0xF0C850, -1);
        d.drawText(mMsgW / 2, mh / 2, Graphics.FONT_XTINY, s, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    function center(dc, y, font, color, s) {
        dc.setColor(color, -1);
        dc.drawText(mW / 2, y, font, s, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    function drawTitle(dc) {
        var W = mW;
        var H = mH;
        var a = mArt;
        var tile = W / 3.0;
        var top = H * 0.33;
        var floor = top + tile;
        dc.setColor(0x07040A, 0x07040A);
        dc.clear();
        for (var i = 4; i > 1; i--) {
            var y = floor + H * 0.05 * (4 - i);
            dc.setColor(FLOOR_COL[i], -1);
            dc.fillRectangle(0, y, W, H - y);
        }
        var left = (W - tile) / 2;
        picture(dc, a.mWall[TITLE_WALL * 8], left - tile, top, tile);
        picture(dc, a.mWall[TITLE_WALL * 8], left + tile * 2, top, -tile);
        dc.setColor(0x000000, -1);
        dc.fillRectangle(left, top, tile, tile);
        picture(dc, a.mSpr[(SP_DAMNED + 2) * 3], left, top, tile);
        dc.setColor(GOLD_D, -1);
        dc.fillRectangle(0, top - H * 0.02, W, H * 0.02);
        dc.setColor(GOLD, -1);
        dc.fillRectangle(0, top - H * 0.02, W, H * 0.008);
        picture(dc, a.mSpr[SP_BRAZIER * 3], left - tile * 0.5, floor - tile * 0.72, tile * 0.8);
        picture(dc, a.mSpr[(SP_BRAZIER + 1) * 3], left + tile * 1.5, floor - tile * 0.72, -tile * 0.8);
        center(dc, H * 0.155, Graphics.FONT_LARGE, 0xE8B830, "DUAT");
        center(dc, H * 0.26, Graphics.FONT_XTINY, 0xC03020, "TOMB OF THE DAMNED");
        center(dc, H * 0.725, Graphics.FONT_XTINY, 0xF0E0C0, "START to descend");
        center(dc, H * 0.81, Graphics.FONT_XTINY, 0xB8A888, "DOWN: " + DIFF_NAME[mWorld.mDiff]);
        center(dc, H * 0.895, Graphics.FONT_XTINY, 0xB8A888, "UP: controls");
    }

    function picture(dc, bmp, x, y, w) {
        var s = w / TEX;
        var xf = new Graphics.AffineTransform();
        xf.setToScale(s, s < 0 ? -s : s);
        dc.drawBitmap2(x, y, bmp, { :transform => xf });
    }

    function drawHelp(dc) {
        var H = mH;
        var c = mCtl;
        dc.setColor(0x0A0806, 0x0A0806);
        dc.clear();
        center(dc, H * 0.15, Graphics.FONT_SMALL, 0xE8B830, "CONTROLS");
        var acts = [A_FWD, A_BACK, A_LEFT, A_RIGHT, A_STRIKE, A_PAUSE];
        var y = H * 0.27;
        for (var i = 0; i < acts.size(); i++) {
            var ins = c.inputsFor(acts[i]);
            if (acts[i] == A_STRIKE && c.mAuto) { ins = ins.length() > 0 ? ins + ", auto" : "automatic"; }
            if (acts[i] == A_PAUSE) { ins = ins.length() > 0 ? ins + ", hold UP" : "hold UP"; }
            if (ins.length() == 0) { continue; }
            center(dc, y, Graphics.FONT_XTINY, 0xF0E0C0, ACTION_NAME[acts[i]] + ": " + ins);
            y += H * 0.075;
        }
        if (c.mDrag) {
            center(dc, y, Graphics.FONT_XTINY, 0x8A7A60, "Drag sideways to turn");
            y += H * 0.075;
        }
        center(dc, y, Graphics.FONT_XTINY, 0x8A7A60, "Walk into doors to open");
        center(dc, H * 0.88, Graphics.FONT_XTINY, 0xE8B830, "START");
    }

    function drawControls(dc) {
        var H = mH;
        var W = mW;
        dc.setColor(0x0A0806, 0x0A0806);
        dc.clear();
        center(dc, H * 0.13, Graphics.FONT_SMALL, 0xE8B830, "CONTROLS");
        var first = mCtlSel - CTRL_VISIBLE / 2;
        if (first > NROWS - CTRL_VISIBLE) { first = NROWS - CTRL_VISIBLE; }
        if (first < 0) { first = 0; }
        for (var i = 0; i < CTRL_VISIBLE; i++) {
            var row = first + i;
            var y = H * (0.25 + i * 0.085);
            if (row == mCtlSel) {
                dc.setColor(0x4A3010, -1);
                dc.fillRoundedRectangle(W * 0.1, y - H * 0.037, W * 0.8, H * 0.074, 8);
            }
            center(dc, y, Graphics.FONT_XTINY, row == mCtlSel ? 0xFFE080 : 0xB8A888, mCtl.rowText(row));
        }
        center(dc, H * 0.82, Graphics.FONT_XTINY, 0x8A7A60, "START edit  BACK ok");
    }

    function openControls() {
        mCtlFrom = mMode;
        mCtlSel = 0;
        mMode = M_CTRL;
        WatchUi.requestUpdate();
    }

    function closeControls() {
        mCtl.save();
        mWorld.setControls(mCtl.stepRad(), mCtl.mAuto);
        mMode = mCtlFrom;
        WatchUi.requestUpdate();
    }

    function drawPause(dc) {
        var W = mW;
        var H = mH;
        dc.setFill(Graphics.createColor(170, 0, 0, 0));
        dc.fillRectangle(0, 0, W, H);
        center(dc, H * 0.17, Graphics.FONT_SMALL, 0xE8B830, "PAUSED");
        var w = mWorld;
        var items = ["Resume", "Exit game", "Controls", "Detail: " + DETAIL_NAME[mDetail], "Vibration: " + (w.mVibe ? "On" : "Off"), "Sound: " + (mSound.mOn ? "On" : "Off"), "Restart level"];
        for (var i = 0; i < PAUSE_ITEMS; i++) {
            var y = H * (0.265 + i * 0.082);
            if (i == mSel) {
                dc.setColor(0x4A3010, -1);
                dc.fillRoundedRectangle(W * 0.18, y - H * 0.04, W * 0.64, H * 0.08, 8);
            }
            center(dc, y, Graphics.FONT_XTINY, i == mSel ? 0xFFE080 : 0xB8A888, items[i]);
        }
    }

    function drawDead(dc) {
        var a = (mEndT / 0.8 * 150).toNumber();
        if (a > 150) { a = 150; }
        dc.setFill(Graphics.createColor(a, 90, 0, 0));
        dc.fillRectangle(0, 0, mW, mH);
        if (mEndT < 0.8) { return; }
        center(dc, mH * 0.36, Graphics.FONT_SMALL, 0xFFD0B0, "SLAIN IN THE DUAT");
        center(dc, mH * 0.48, Graphics.FONT_XTINY, 0xF0E0C0, "Score " + mWorld.mScore);
        center(dc, mH * 0.62, Graphics.FONT_XTINY, 0xFFE080, "START  rise again");
        center(dc, mH * 0.71, Graphics.FONT_XTINY, 0xB8A888, "BACK  title");
    }

    function pct(a, b) {
        return b == 0 ? 100 : a * 100 / b;
    }

    function clock(s) {
        var n = s.toNumber();
        return (n / 60) + ":" + (n % 60).format("%02d");
    }

    function drawWin(dc) {
        var w = mWorld;
        var H = mH;
        dc.setColor(0x0A0806, 0x0A0806);
        dc.clear();
        dc.setColor(0xE8B830, -1);
        dc.fillCircle(mW / 2, H * 0.17, H * 0.05);
        dc.setColor(0xFFF0A0, -1);
        dc.fillCircle(mW / 2, H * 0.17, H * 0.025);
        center(dc, H * 0.28, Graphics.FONT_SMALL, 0xE8B830, "PORTAL OF RA");
        center(dc, H * 0.38, Graphics.FONT_XTINY, 0xF0E0C0, "Kills " + w.mKills + "/" + w.mTotalKills + "  " + pct(w.mKills, w.mTotalKills) + "%");
        center(dc, H * 0.46, Graphics.FONT_XTINY, 0xF0E0C0, "Secrets " + w.mSecrets + "/" + w.mTotalSecrets + "  " + pct(w.mSecrets, w.mTotalSecrets) + "%");
        center(dc, H * 0.54, Graphics.FONT_XTINY, 0xF0E0C0, "Treasure " + w.mTreasure + "/" + w.mTotalTreasure + "  " + pct(w.mTreasure, w.mTotalTreasure) + "%");
        center(dc, H * 0.62, Graphics.FONT_XTINY, 0xF0E0C0, "Time " + clock(w.mTime) + "  Par " + clock(LEVEL_PAR_S));
        center(dc, H * 0.71, Graphics.FONT_SMALL, 0xFFE080, "" + w.mScore);
        center(dc, H * 0.82, Graphics.FONT_XTINY, 0xB8A888, "START again  BACK title");
    }

    function inputOf(k) {
        if (k == WatchUi.KEY_UP) { return IN_UP; }
        if (k == WatchUi.KEY_DOWN) { return IN_DOWN; }
        if (k == WatchUi.KEY_ENTER) { return IN_START; }
        if (k == WatchUi.KEY_ESC) { return IN_BACK; }
        return -1;
    }

    function act(a) {
        var w = mWorld;
        if (a == A_FWD) { w.mWalkDir = w.mWalkDir == 0 ? 1 : 0; w.mStuckT = 0.0; }
        else if (a == A_BACK) { w.mWalkDir = w.mWalkDir == 0 ? -1 : 0; w.mStuckT = 0.0; }
        else if (a == A_LEFT) { w.mTurnLeft -= w.mTurnStep; }
        else if (a == A_RIGHT) { w.mTurnLeft += w.mTurnStep; }
        else if (a == A_STRIKE) { if (w.mFireQ < 2) { w.mFireQ++; } }
        else if (a == A_PAUSE) { menu(); }
    }

    function tap(x) {
        if (mMode != M_PLAY) {
            keyDown(WatchUi.KEY_ENTER);
            return;
        }
        act(mCtl.mMap[x < mW / 3 ? IN_TAPL : x > mW * 2 / 3 ? IN_TAPR : IN_TAPM]);
    }

    function drag(x, type) {
        if (mMode != M_PLAY || !mCtl.mDrag) { return; }
        if (type == WatchUi.DRAG_TYPE_START || mDragX < 0) { mDragX = x; return; }
        mWorld.turn((x - mDragX) * 3.1416 / mW);
        mDragX = type == WatchUi.DRAG_TYPE_STOP ? -1 : x;
    }

    function pressChangedScreen(k) {
        return mPressedIn.hasKey(k) && mPressedIn[k] != mMode;
    }

    function keyDown(k) {
        var w = mWorld;
        if (mMode == M_PLAY) { return true; }
        if (mMode == M_CTRL) {
            if (k == WatchUi.KEY_DOWN) { mCtlSel = (mCtlSel + 1) % NROWS; }
            else if (k == WatchUi.KEY_UP) { mCtlSel = (mCtlSel + NROWS - 1) % NROWS; }
            else if (k == WatchUi.KEY_ENTER) {
                if (mCtlSel == ROW_DONE) { closeControls(); } else { mCtl.change(mCtlSel); }
            }
            WatchUi.requestUpdate();
            return true;
        }
        if (mMode == M_PAUSE) {
            if (k == WatchUi.KEY_DOWN) { mSel = (mSel + 1) % PAUSE_ITEMS; }
            else if (k == WatchUi.KEY_UP) { mSel = (mSel + PAUSE_ITEMS - 1) % PAUSE_ITEMS; }
            else if (k == WatchUi.KEY_ENTER) { pauseSelect(); }
            WatchUi.requestUpdate();
            return true;
        }
        if (mMode == M_TITLE) {
            if (k == WatchUi.KEY_DOWN) { w.mDiff = (w.mDiff + 1) % 3; }
            else if (k == WatchUi.KEY_UP) { openControls(); }
            else if (k == WatchUi.KEY_ENTER) {
                if (mSeenHelp) { startGame(); } else { mMode = M_HELP; }
            }
            WatchUi.requestUpdate();
            return k != WatchUi.KEY_ESC;
        }
        if (mMode == M_HELP) {
            if (k == WatchUi.KEY_ENTER) { mSeenHelp = true; startGame(); WatchUi.requestUpdate(); }
            return k != WatchUi.KEY_ESC;
        }
        if (mMode == M_DEAD || mMode == M_WIN) {
            if (mMode == M_DEAD && mEndT < 0.8) { return true; }
            if (k == WatchUi.KEY_ENTER) { startGame(); }
            else if (k == WatchUi.KEY_ESC) { mMode = M_TITLE; }
            WatchUi.requestUpdate();
            return true;
        }
        return false;
    }

    function keyUp(k) {
        if (pressChangedScreen(k)) { return true; }
        if (mMode == M_PLAY) {
            var i = inputOf(k);
            if (i >= 0) { act(mCtl.mMap[i]); }
            return true;
        }
        if (mMode == M_PAUSE && k == WatchUi.KEY_ESC) { resume(); return true; }
        if (mMode == M_CTRL && k == WatchUi.KEY_ESC) { closeControls(); return true; }
        return mMode != M_TITLE && mMode != M_HELP;
    }

    function menu() {
        if (mMode == M_PLAY) {
            mWorld.mWalkDir = 0;
            mSel = 0;
            mMode = M_PAUSE;
            WatchUi.requestUpdate();
        }
        return true;
    }

    function resume() {
        mSound.keepWarm();
        mMode = M_PLAY;
        mLastT = 0;
        WatchUi.requestUpdate();
    }

    function pauseSelect() {
        var w = mWorld;
        if (mSel == 0) { resume(); }
        else if (mSel == 1) { System.exit(); }
        else if (mSel == 2) { openControls(); }
        else if (mSel == 3) { setDetail((mDetail + 1) % 3); }
        else if (mSel == 4) { w.mVibe = !w.mVibe; }
        else if (mSel == 5) { mSound.toggle(); }
        else { startGame(); }
    }

    function swallow(k) {
        if (pressChangedScreen(k)) { return true; }
        if (mMode == M_TITLE || mMode == M_HELP) { return k != WatchUi.KEY_ESC; }
        return true;
    }
}

class DuatDelegate extends WatchUi.InputDelegate {
    var mV;

    function initialize(v) {
        InputDelegate.initialize();
        mV = v;
    }

    function onKeyPressed(evt) {
        var k = evt.getKey();
        mV.mPressedIn[k] = mV.mMode;
        return mV.keyDown(k);
    }
    function onKeyReleased(evt) { return mV.keyUp(evt.getKey()); }
    function onKey(evt) {
        var k = evt.getKey();
        if (k == WatchUi.KEY_MENU) { return mV.menu(); }
        return mV.swallow(k);
    }

    function onTap(evt) {
        mV.tap(evt.getCoordinates()[0]);
        return true;
    }

    function onDrag(evt) {
        mV.drag(evt.getCoordinates()[0], evt.getType());
        return true;
    }

    function onSwipe(evt) {
        return mV.mMode == M_PLAY || mV.mMode == M_PAUSE;
    }
}
