import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.StringUtil;
import Toybox.System;
import Toybox.WatchUi;

class SdfHybridsApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        return opened();
    }
}

class HybridsControls extends WatchUi.InputDelegate {
    var mView as HybridsView;

    function initialize(view as HybridsView) {
        InputDelegate.initialize();
        mView = view;
    }

    function onKey(e as WatchUi.KeyEvent) as Boolean {
        var key = e.getKey();
        if (key == WatchUi.KEY_ESC) {
            System.exit();
        }
        if (key == WatchUi.KEY_ENTER || key == WatchUi.KEY_DOWN) {
            mView.stepMode(1);
            return true;
        }
        if (key == WatchUi.KEY_UP) {
            mView.stepMode(-1);
            return true;
        }
        return false;
    }

    function onTap(e as WatchUi.ClickEvent) as Boolean {
        mView.stepMode(1);
        return true;
    }
}

class HybridsView extends WatchUi.View {
    private const MODE_DIGITS = 0;
    private const MODE_BEVEL = 1;
    private const MODE_WAVE3D = 2;
    private const MODE_ARENA = 3;
    private const MODE_TRACE30 = 4;
    private const MODE_COUNT = 5;

    private var mDial as Graphics.BufferedBitmap;
    private var mBevel as Graphics.BufferedBitmap;
    private var mScene3d as Graphics.BufferedBitmap;
    private var mField3d as Graphics.BufferedBitmap;
    private var mArena as Graphics.BufferedBitmap;
    private var mOrb as Graphics.BufferedBitmap;
    private var mDigitStatic as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    private var mDigitMorph as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    private var mLabels as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;

    private var mStamp as Array<Number> = new [256] as Array<Number>;
    private var mDigitStaticPal as Array<Number> = new [256] as Array<Number>;
    private var mDigitMorphPal as Array<Number> = new [256] as Array<Number>;
    private var mDigitEdge as Array<Number> = new [13] as Array<Number>;
    private var mBevelPal as Array<Number> = new [256] as Array<Number>;
    private var mInnerBlend as Array<Number> = new [256] as Array<Number>;
    private var mOuterBlend as Array<Number> = new [256] as Array<Number>;
    private var mInteriorLut as Array<Number> = new [16] as Array<Number>;
    private var mRecessLut as Array<Number> = new [16] as Array<Number>;
    private var mCos128 as Array<Number> = new [128] as Array<Number>;
    private var mDirLit as Array<Number> = new [16] as Array<Number>;
    private var mOrbXform as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mWavePal as Array<Number> = new [256] as Array<Number>;
    private var mWaveBase as Array<Number> = new [256] as Array<Number>;
    private var mPrevWaveA as Number = -100;
    private var mPrevWaveB as Number = -100;
    private var mPrevCutA as Number = -1;
    private var mPrevCutB as Number = -1;

    private var mGrid as ByteArray = new [0]b;
    private var mPx as Float = 152.0f;
    private var mPy as Float = 233.0f;

    private var mRayCosQ as Array<Number> = new [30] as Array<Number>;
    private var mRaySinQ as Array<Number> = new [30] as Array<Number>;
    private var mZBuf as Array<Number> = new [30] as Array<Number>;
    private var mWallShade as Array<Number> = new [32] as Array<Number>;
    private var mPillarShade as Array<Number> = new [32] as Array<Number>;
    private var mCoreShade as Array<Number> = new [32] as Array<Number>;

    private var mLoadStep as Number = 0;
    private var mReady as Boolean = false;
    private var mMode as Number = 0;
    private var mLastMs as Number = 0;
    private var mPhase as Float = 0.0f;

    function initialize() {
        View.initialize();
        mDial = Graphics.createBufferedBitmap({:width => 466, :height => 466, :colorDepth => 16}).get() as Graphics.BufferedBitmap;
        mBevel = Graphics.createBufferedBitmap({:width => 466, :height => 466, :palette => KEYS}).get() as Graphics.BufferedBitmap;
        mScene3d = Graphics.createBufferedBitmap({:width => 466, :height => 466, :colorDepth => 16}).get() as Graphics.BufferedBitmap;
        mField3d = Graphics.createBufferedBitmap({:width => 466, :height => 466, :palette => KEYS}).get() as Graphics.BufferedBitmap;
        mArena = Graphics.createBufferedBitmap({:width => 466, :height => 466, :colorDepth => 16}).get() as Graphics.BufferedBitmap;
        mOrb = Graphics.createBufferedBitmap({:width => 64, :height => 64, :colorDepth => 16}).get() as Graphics.BufferedBitmap;
        for (var d = 0; d < 11; d++) {
            if (d < 10) {
                mDigitStatic.add(Graphics.createBufferedBitmap({:width => 80, :height => 120, :palette => KEYS}).get() as Graphics.BufferedBitmap);
            }
            mDigitMorph.add(Graphics.createBufferedBitmap({:width => 80, :height => 120, :palette => KEYS}).get() as Graphics.BufferedBitmap);
        }
        initTables();
    }

    private function pack565(r as Number, g as Number, b as Number) as Number {
        if (r < 0) { r = 0; } else if (r > 255) { r = 255; }
        if (g < 0) { g = 0; } else if (g > 255) { g = 255; }
        if (b < 0) { b = 0; } else if (b > 255) { b = 255; }
        return ((r << 16) | (g << 8) | b) & 0xF8FCF8;
    }

    private function initTables() as Void {
        var st = mStamp;
        var dStatic = mDigitStaticPal;
        var dMorph = mDigitMorphPal;
        var bPal = mBevelPal;
        var wPal = mWavePal;
        var wBase = mWaveBase;

        for (var i = 0; i < 256; i++) {
            var s = ((i >> 5) << 16) | (((i >> 3) & 3) << 8) | (i & 7);
            st[i] = s;
            bPal[i] = s;

            var sc = (i >= 1 && i <= 127) ? pack565(56, 224, 255) : 0;
            dStatic[i] = sc | s;
            dMorph[i] = (i == 127 ? pack565(56, 224, 255) : 0) | s;

            var wc = 0;
            if (i < 22) {
                var k = 22 - i;
                wc = pack565(k * 3, k * 8, k * 11);
            }
            wBase[i] = wc;
            wPal[i] = wc | s;
        }

        var eR = [0, 32, 96, 176, 240, 255, 255, 255, 240, 176, 112, 72, 56];
        var eG = [0, 48, 128, 192, 232, 252, 255, 248, 228, 224, 224, 224, 224];
        var eB = [0, 88, 144, 152, 168, 216, 255, 255, 255, 255, 255, 255, 255];
        var dEdge = mDigitEdge;
        for (var i = 0; i < 13; i++) {
            dEdge[i] = pack565(eR[i], eG[i], eB[i]);
        }

        var innerBlend = mInnerBlend;
        var outerBlend = mOuterBlend;
        for (var w = 0; w < 8; w++) {

            var row = w << 5;
            for (var lit = 0; lit < 32; lit++) {
                var spec = lit > 21 ? (lit - 21) * 17 : 0;
                var mr = 30 + lit * 6 + spec;
                var mg = 32 + lit * 5 + spec;
                var mb = 42 + lit * 4 + spec;
                if (mr > 255) { mr = 255; }
                if (mg > 255) { mg = 255; }
                if (mb > 255) { mb = 255; }
                var ir = (26 * (7 - w) + mr * w) / 7;
                var ig = (52 * (7 - w) + mg * w) / 7;
                var ib = (86 * (7 - w) + mb * w) / 7;
                innerBlend[row + lit] = pack565(ir, ig, ib);

                var or2 = (8 * (7 - w) + mr * w) / 7;
                var og2 = (14 * (7 - w) + mg * w) / 7;
                var ob2 = (30 * (7 - w) + mb * w) / 7;
                outerBlend[row + lit] = pack565(or2, og2, ob2);
            }
        }
        var inter = mInteriorLut;
        var recess = mRecessLut;
        for (var i = 0; i < 16; i++) {
            inter[i] = pack565(26 + i * 2, 52 + i * 2, 86 + i * 3);
            recess[i] = pack565(8 + (15 - i) / 2, 14 + (15 - i) / 2, 30 + (15 - i));
        }
        var cos128 = mCos128;
        for (var i = 0; i < 128; i++) {
            cos128[i] = (Math.cos((i * 6.2831853d) / 128.0d) * 15.0d + 16.0d).toNumber();
        }

        var wall = mWallShade;
        var pil = mPillarShade;
        var core = mCoreShade;
        for (var i = 0; i < 32; i++) {
            wall[i] = pack565(12 + i * 4, 22 + i * 5, 44 + i * 6);
            pil[i] = pack565(10 + i * 4, 34 + i * 7, 36 + i * 7);
            core[i] = pack565(36 + i * 7, 24 + i * 6, 10 + i * 4);
        }
        var rayCos = mRayCosQ;
        var raySin = mRaySinQ;
        var zBuf = mZBuf;
        for (var i = 0; i < 30; i++) {
            var ang = ((i - 14.5d) / 15.0d) * 0.62d;
            rayCos[i] = (Math.cos(ang) * 256.0d).toNumber();
            raySin[i] = (Math.sin(ang) * 256.0d).toNumber();
            zBuf[i] = 2816;
        }
    }

    private function makeLabel(text as String) as Void {
        var w = mDial.getDc().getTextWidthInPixels(text, Graphics.FONT_XTINY) / 2 + 14;
        var img = Graphics.createBufferedBitmap({:width => 2 * w, :height => 36}).get() as Graphics.BufferedBitmap;
        var dc = img.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.setFill(0xc8071022);
        dc.fillRoundedRectangle(0, 0, 2 * w, 36, 18);
        dc.setColor(0xd8f6ff, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w, 18, Graphics.FONT_XTINY, text, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        mLabels.add(img);
    }

    function stepMode(delta as Number) as Void {
        mMode = (mMode + delta + MODE_COUNT) % MODE_COUNT;
        mPhase = 0.0f;
        mPrevCutA = -1;
        mPrevCutB = -1;
        mLastMs = System.getTimer();
        WatchUi.requestUpdate();
    }

    private function loadNext() as Void {
        if (mLoadStep == 0) {
            makeLabel("1. Morph Digits");
            makeLabel("2. Lit Bevel 16x16");
            makeLabel("3. 3D SDF Wave");
            makeLabel("4. ByteArray SDF");
            makeLabel("5. Lit 30-Col 3D");
            mOrb.getDc().drawBitmap(0, 0, decoded(Rez.Drawables.Orb));

            var chunks = ARENA_SDF_HEX;
            var grid = mGrid;
            for (var c = 0; c < chunks.size(); c++) {
                var part = StringUtil.convertEncodedString(chunks[c], {
                    :fromRepresentation => StringUtil.REPRESENTATION_STRING_HEX,
                    :toRepresentation => StringUtil.REPRESENTATION_BYTE_ARRAY,
                }) as ByteArray;
                grid.addAll(part);
            }
        }

        if (mLoadStep < 30) {
            var group = mLoadStep / 6;
            var idx = mLoadStep % 6;
            var y = idx * 78;
            if (group == 0) {
                mDial.getDc().drawBitmap(0, y, decoded(DIAL_IDS[idx]));
            } else if (group == 1) {
                mBevel.getDc().drawBitmap(0, y, decoded(BEVEL_IDS[idx]));
            } else if (group == 2) {
                mScene3d.getDc().drawBitmap(0, y, decoded(SCENE3D_IDS[idx]));
            } else if (group == 3) {
                mField3d.getDc().drawBitmap(0, y, decoded(FIELD3D_IDS[idx]));
            } else {
                mArena.getDc().drawBitmap(0, y, decoded(ARENA_IDS[idx]));
            }
        } else {
            var d = mLoadStep - 30;
            var tile = decoded(DIGIT_IDS[d]);
            if (d < 10) {
                mDigitStatic[d].getDc().drawBitmap(0, 0, tile);
                mDigitStatic[d].setPalette(mDigitStaticPal);
            }
            mDigitMorph[d].getDc().drawBitmap(0, 0, tile);
        }
        mLoadStep++;
        if (mLoadStep >= 41) {
            mReady = true;
            mLastMs = System.getTimer();
        }
    }

    private function updateDigitMorphPal(u as Float) as Void {
        var pal = mDigitMorphPal;
        var st = mStamp;
        var edge = mDigitEdge;
        var fillCol = 0x38E0F8;

        var cutA = 1 + (u * 125.0f).toNumber();
        var cutB = 128 + (u * 126.0f).toNumber();

        var loA = 1;
        var hiA = 126;
        var loB = 128;
        var hiB = 254;
        if (mPrevCutA >= 0) {
            var minA = cutA < mPrevCutA ? cutA : mPrevCutA;
            var maxA = cutA > mPrevCutA ? cutA : mPrevCutA;
            loA = minA - 8;
            hiA = maxA + 8;
            if (loA < 1) { loA = 1; }
            if (hiA > 126) { hiA = 126; }

            var minB = cutB < mPrevCutB ? cutB : mPrevCutB;
            var maxB = cutB > mPrevCutB ? cutB : mPrevCutB;
            loB = minB - 8;
            hiB = maxB + 8;
            if (loB < 128) { loB = 128; }
            if (hiB > 254) { hiB = 254; }
        }
        mPrevCutA = cutA;
        mPrevCutB = cutB;

        for (var i = loA; i <= hiA; i++) {
            var d = i - cutA;
            var col = 0;
            if (d >= -6 && d <= 6) {
                col = edge[d + 6];
            } else if (d > 6) {
                col = fillCol;
            }
            pal[i] = col | st[i];
        }
        for (var i = loB; i <= hiB; i++) {
            var d = cutB - i;
            var col = 0;
            if (d >= -6 && d <= 6) {
                col = edge[d + 6];
            } else if (d > 6) {
                col = fillCol;
            }
            pal[i] = col | st[i];
        }
    }

    private function renderDigits(dc as Graphics.Dc) as Void {
        dc.drawBitmap(0, 0, mDial);

        var ticks = mPhase / 1.1f;
        var secTotal = 58 + ticks.toNumber();
        var frac = ticks - ticks.toNumber();

        var u = 0.0f;
        if (frac > 0.28f) {
            var t = (frac - 0.28f) / 0.72f;
            u = t * t * (3.0f - 2.0f * t);
        }

        var mins = (12 + (secTotal / 60)) % 60;
        var secs = secTotal % 60;
        var m0 = mins / 10;
        var m1 = mins % 10;
        var s0 = secs / 10;
        var s1 = secs % 10;

        var morphing = u > 0.005f;
        var morphS0 = morphing && (s1 == 9);
        var morphM1 = morphing && (secs == 59);
        if (morphing) {
            updateDigitMorphPal(u);
        }

        var statics = mDigitStatic;
        var morphs = mDigitMorph;
        var pal = mDigitMorphPal;
        var y = 173;

        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(58, y, statics[m0]);
        if (morphM1 && m1 != s1 && m1 != s0) {
            morphs[m1].setPalette(pal);
            dc.drawBitmap(142, y, morphs[m1]);
        } else {
            dc.drawBitmap(142, y, statics[m1]);
        }
        if (morphS0) {
            var s0Idx = s0 == 5 ? 10 : s0;
            morphs[s0Idx].setPalette(pal);
            dc.drawBitmap(244, y, morphs[s0Idx]);
        } else {
            dc.drawBitmap(244, y, statics[s0]);
        }
        if (morphing) {
            morphs[s1].setPalette(pal);
            dc.drawBitmap(328, y, morphs[s1]);
        } else {
            dc.drawBitmap(328, y, statics[s1]);
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);

        var dotCol = frac < 0.5f ? 0x60f0ff : 0x1a5a78;
        dc.setColor(dotCol, dotCol);
        dc.fillCircle(233, 212, 6);
        dc.fillCircle(233, 254, 6);
        dc.setPenWidth(4);
        dc.setColor(0x48e0ff, 0x000000);
        var sweep = (frac * 360.0f).toNumber();
        if (sweep > 2) {
            dc.drawArc(233, 233, 218, Graphics.ARC_CLOCKWISE, 90, 90 - sweep);
        }
    }

    private function renderBevel(dc as Graphics.Dc) as Void {
        var pal = mBevelPal;
        var st = mStamp;
        var innerBlend = mInnerBlend;
        var outerBlend = mOuterBlend;
        var inter = mInteriorLut;
        var recess = mRecessLut;
        var cos128 = mCos128;
        var dirLit = mDirLit;

        var lightIdx = ((mPhase * 22.0f).toNumber()) & 127;
        var cutQ = 60 + (Math.sin(mPhase * 0.9f) * 18.0f).toNumber();

        for (var a = 0; a < 16; a++) {
            dirLit[a] = cos128[(a * 8 - lightIdx + 128) & 127];
        }

        for (var r = 0; r < 16; r++) {
            var base = r << 4;
            var uQ = (r << 3) - cutQ;
            if (uQ <= -16) {
                var k = (-uQ - 16) >> 3;
                if (k > 15) { k = 15; }
                var flat = inter[k];
                for (var a = 0; a < 16; a++) {
                    pal[base + a] = flat | st[base + a];
                }
            } else if (uQ < 0) {
                var row = ((16 + uQ) >> 1) << 5;
                for (var a = 0; a < 16; a++) {
                    pal[base + a] = innerBlend[row + dirLit[a]] | st[base + a];
                }
            } else if (uQ < 16) {
                var row = ((15 - uQ) >> 1) << 5;
                for (var a = 0; a < 16; a++) {
                    pal[base + a] = outerBlend[row + dirLit[a]] | st[base + a];
                }
            } else {
                var k = (uQ - 16) >> 3;
                if (k > 15) { k = 15; }
                var flat = recess[k];
                for (var a = 0; a < 16; a++) {
                    pal[base + a] = flat | st[base + a];
                }
            }
        }

        mBevel.setPalette(pal);
        dc.drawBitmap(0, 0, mBevel);

        var ang = (mPhase * 22.0f * 6.2831853f) / 128.0f;
        var lx = 233 + (Math.cos(ang) * 212.0f).toNumber();
        var ly = 233 + (Math.sin(ang) * 212.0f).toNumber();
        dc.setColor(0xffd060, 0xffd060);
        dc.fillCircle(lx, ly, 10);
        dc.setColor(0xffffff, 0xffffff);
        dc.fillCircle(lx, ly, 5);
    }

    private function paintWaveBand(pal as Array<Number>, st as Array<Number>, base as Array<Number>, center as Number, rMul as Number, gMul as Number, bMul as Number) as Void {
        var lo = center - 14;
        var hi = center + 14;
        if (lo < 0) { lo = 0; }
        if (hi > 254) { hi = 254; }
        for (var i = lo; i <= hi; i++) {
            var d = i - center;
            if (d < 0) { d = -d; }
            var k = 15 - d;
            var col = base[i];
            var r = ((col >> 16) & 0xFF) + k * rMul;
            var g = ((col >> 8) & 0xFF) + k * gMul;
            var b = (col & 0xFF) + k * bMul;
            if (r > 255) { r = 255; }
            if (g > 255) { g = 255; }
            if (b > 255) { b = 255; }
            pal[i] = (((r << 16) | (g << 8) | b) & 0xF8FCF8) | st[i];
        }
    }

    private function restoreWaveBand(pal as Array<Number>, st as Array<Number>, base as Array<Number>, center as Number) as Void {
        if (center < 0) { return; }
        var lo = center - 14;
        var hi = center + 14;
        if (lo < 0) { lo = 0; }
        if (hi > 254) { hi = 254; }
        for (var i = lo; i <= hi; i++) {
            pal[i] = base[i] | st[i];
        }
    }

    private function renderWave3d(dc as Graphics.Dc) as Void {
        var pal = mWavePal;
        var st = mStamp;
        var base = mWaveBase;

        var waveA = ((mPhase * 92.0f).toNumber()) % 250;
        var waveB = (waveA + 125) % 250;

        restoreWaveBand(pal, st, base, mPrevWaveA);
        restoreWaveBand(pal, st, base, mPrevWaveB);
        mPrevWaveA = waveA;
        mPrevWaveB = waveB;

        paintWaveBand(pal, st, base, waveA, 6, 15, 17);
        paintWaveBand(pal, st, base, waveB, 14, 5, 17);

        dc.drawBitmap(0, 0, mScene3d);
        mField3d.setPalette(pal);
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(0, 0, mField3d);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    private function renderArena(dc as Graphics.Dc) as Void {
        dc.drawBitmap(0, 0, mArena);

        var grid = mGrid;

        var pAng = mPhase * 0.85f;
        var goalX = 233.0f + Math.cos(pAng).toFloat() * 116.0f + Math.sin(pAng * 2.0f).toFloat() * 34.0f;
        var goalY = 233.0f + Math.sin(pAng).toFloat() * 116.0f;
        var px = mPx + (goalX - mPx) * 0.14f;
        var py = mPy + (goalY - mPy) * 0.14f;

        var gx = ((px * 64.0f) / 466.0f).toNumber();
        var gy = ((py * 64.0f) / 466.0f).toNumber();
        if (gx < 1) { gx = 1; } else if (gx > 62) { gx = 62; }
        if (gy < 1) { gy = 1; } else if (gy > 62) { gy = 62; }
        var cell = gy * 64 + gx;
        var dPx = ((grid[cell] - 128) * 4) / 3;
        if (dPx < 16) {
            var nx = grid[cell + 1] - grid[cell - 1];
            var ny = grid[cell + 64] - grid[cell - 64];
            var nLen = Math.sqrt((nx * nx + ny * ny).toFloat()).toFloat();
            if (nLen > 0.5f) {
                var push = (16 - dPx).toFloat();
                px += (nx / nLen) * push;
                py += (ny / nLen) * push;
                dPx = 16;
            }
        }
        mPx = px;
        mPy = py;

        var tAng = -mPhase * 0.55f + 0.9f;
        var tx = 233.0f + Math.cos(tAng).toFloat() * 68.0f;
        var ty = 233.0f + Math.sin(tAng).toFloat() * 68.0f;

        var rdx = px - tx;
        var rdy = py - ty;
        var distToPlayer = Math.sqrt(rdx * rdx + rdy * rdy).toFloat();
        var lit = true;
        var hitX = px;
        var hitY = py;
        if (distToPlayer > 2.0f) {
            var invD = 1.0f / distToPlayer;
            var ux = rdx * invD;
            var uy = rdy * invD;
            var march = 8.0f;
            for (var s = 0; s < 18; s++) {
                if (march >= distToPlayer - 10.0f) {
                    break;
                }
                var rx = tx + ux * march;
                var ry = ty + uy * march;
                var cgx = ((rx * 64.0f) / 466.0f).toNumber();
                var cgy = ((ry * 64.0f) / 466.0f).toNumber();
                if (cgx < 0 || cgx > 63 || cgy < 0 || cgy > 63) {
                    lit = false;
                    hitX = rx;
                    hitY = ry;
                    break;
                }
                var stepPx = ((grid[cgy * 64 + cgx] - 128) * 4) / 3;
                if (stepPx < 3) {
                    lit = false;
                    hitX = rx;
                    hitY = ry;
                    break;
                }
                march += stepPx;
            }
        }

        var ipx = px.toNumber();
        var ipy = py.toNumber();
        var itx = tx.toNumber();
        var ity = ty.toNumber();

        if (dPx > 4) {
            dc.setPenWidth(2);
            dc.setColor(0x3098c8, 0x000000);
            dc.drawCircle(ipx, ipy, dPx);
        }

        dc.setPenWidth(3);
        dc.setColor(lit ? 0xffd868 : 0xc83850, 0x000000);
        dc.drawLine(itx, ity, hitX.toNumber(), hitY.toNumber());
        if (!lit) {
            dc.setColor(0xff5068, 0xff5068);
            dc.fillCircle(hitX.toNumber(), hitY.toNumber(), 6);
        }

        dc.setColor(0xd87020, 0xd87020);
        dc.fillCircle(itx, ity, 14);
        dc.setColor(0xfff0a0, 0xfff0a0);
        dc.fillCircle(itx, ity, 7);

        dc.setColor(lit ? 0xffb838 : 0x385898, lit ? 0xffb838 : 0x385898);
        dc.fillCircle(ipx, ipy, 13);
        dc.setColor(lit ? 0xfff6c0 : 0x80b0e8, lit ? 0xfff6c0 : 0x80b0e8);
        dc.fillCircle(ipx, ipy, 6);
    }

    private function renderTrace30(dc as Graphics.Dc) as Void {
        dc.setColor(0x091326, 0x091326);
        dc.fillRectangle(0, 0, 466, 233);
        dc.setColor(0x161e2e, 0x161e2e);
        dc.fillRectangle(0, 233, 466, 233);

        var orbit = mPhase * 0.45f;
        var camX = (Math.cos(orbit) * 1267.0f).toNumber();
        var camY = (Math.sin(orbit) * 1267.0f).toNumber();
        var yaw = orbit + 3.04f;
        var fwdX = (Math.cos(yaw) * 256.0f).toNumber();
        var fwdY = (Math.sin(yaw) * 256.0f).toNumber();
        var coreR = 184 + (Math.sin(mPhase * 2.4f) * 52.0f).toNumber();

        var lightX = 181;
        var lightY = 181;

        var rayCos = mRayCosQ;
        var raySin = mRaySinQ;
        var zBuf = mZBuf;
        var wallLut = mWallShade;
        var pillarLut = mPillarShade;
        var coreLut = mCoreShade;

        for (var col = 0; col < 30; col++) {
            var rc = rayCos[col];
            var rs = raySin[col];
            var dirX = (fwdX * rc - fwdY * rs) >> 8;
            var dirY = (fwdX * rs + fwdY * rc) >> 8;

            var t = 52;
            var mat = 0;
            var hitX = camX;
            var hitY = camY;
            for (var step = 0; step < 12; step++) {
                hitX = camX + ((dirX * t) >> 8);
                hitY = camY + ((dirY * t) >> 8);

                var ax = hitX < 0 ? -hitX : hitX;
                var ay = hitY < 0 ? -hitY : hitY;
                var r0 = ax > ay ? ((ax * 30 + ay * 13) >> 5) : ((ay * 30 + ax * 13) >> 5);
                var dWall = 1587 - r0;
                var dCore = r0 - coreR;

                var dx = ax - 550;
                if (dx < 0) { dx = -dx; }
                var dy = ay - 550;
                if (dy < 0) { dy = -dy; }
                var rP = dx > dy ? ((dx * 30 + dy * 13) >> 5) : ((dy * 30 + dx * 13) >> 5);
                var dPillar = rP - 154;

                var d = dWall;
                mat = 0;
                if (dPillar < d) {
                    d = dPillar;
                    mat = 1;
                }
                if (dCore < d) {
                    d = dCore;
                    mat = 2;
                }
                if (d < 14) {
                    break;
                }
                t += (d * 15) >> 4;
                if (t > 2816) {
                    break;
                }
            }

            var perp = (t * rc) >> 8;
            if (perp < 90) { perp = 90; }
            zBuf[col] = perp;

            var nx = 0;
            var ny = 0;
            if (mat == 0) {
                nx = -hitX >> 3;
                ny = -hitY >> 3;
            } else if (mat == 2) {
                nx = hitX;
                ny = hitY;
            } else {
                var cx = hitX >= 0 ? 550 : -550;
                var cy = hitY >= 0 ? 550 : -550;
                nx = hitX - cx;
                ny = hitY - cy;
            }
            var nAx = nx < 0 ? -nx : nx;
            var nAy = ny < 0 ? -ny : ny;
            var nLen = nAx > nAy ? ((nAx * 30 + nAy * 13) >> 5) : ((nAy * 30 + nAx * 13) >> 5);
            if (nLen < 1) { nLen = 1; }
            var ndotl = (nx * lightX + ny * lightY) / nLen;
            var diffuse = ((ndotl + 256) * 20) >> 9;
            var fog = 12 - ((t * 12) >> 11);
            if (fog < 0) { fog = 0; }
            var level = diffuse + fog;
            if (level < 0) { level = 0; } else if (level > 31) { level = 31; }

            var h = 107520 / perp;
            if (h > 466) { h = 466; }
            var y0 = 233 - (h >> 1);
            var shade = mat == 0 ? wallLut[level] : (mat == 1 ? pillarLut[level] : coreLut[level]);
            dc.setColor(shade, shade);
            dc.fillRectangle(col * 16, y0, 16, h);
        }

        var orbAng = -mPhase * 1.15f + 0.5f;
        var orbX = (Math.cos(orbAng) * 704.0f).toNumber();
        var orbY = (Math.sin(orbAng) * 704.0f).toNumber();
        var relX = orbX - camX;
        var relY = orbY - camY;
        var depth = (relX * fwdX + relY * fwdY) >> 8;
        if (depth > 140) {
            var side = (relY * fwdX - relX * fwdY) >> 8;

            var screenX = 233 + (side * 326) / depth;
            var size = 46080 / depth;
            if (size > 220) { size = 220; }
            if (size >= 14) {
                var sx0 = screenX - (size >> 1);
                var sy0 = 233 - (size >> 1) + (Math.sin(mPhase * 3.0f) * 18.0f).toNumber();
                var c0 = sx0 >> 4;
                var c1 = (sx0 + size - 1) >> 4;
                if (c0 < 0) { c0 = 0; }
                if (c1 > 29) { c1 = 29; }

                var xform = mOrbXform;
                var sc = size / 64.0f;
                xform.setToScale(sc, sc);
                var drawOpts = {:transform => xform};
                dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
                var col = c0;
                while (col <= c1) {
                    if (depth < zBuf[col]) {
                        var spanStart = col;
                        while (col <= c1 && depth < zBuf[col]) {
                            col++;
                        }
                        var clipX = spanStart * 16;
                        var clipW = (col - spanStart) * 16;
                        dc.setClip(clipX, sy0, clipW, size);
                        dc.drawBitmap2(sx0, sy0, mOrb, drawOpts);
                    } else {
                        col++;
                    }
                }
                dc.clearClip();
                dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
            }
        }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        try {
            frame(dc);
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            new Waiting().takeOver();
        }
    }

    private function frame(dc as Graphics.Dc) as Void {
        var now = System.getTimer();
        if (!mReady) {
            loadNext();
            dc.setColor(0x70f0ff, 0x071022);
            dc.clear();
            dc.setPenWidth(5);
            dc.drawArc(233, 233, 42, Graphics.ARC_CLOCKWISE, 90, 90 - (mLoadStep * 360) / 41);
            WatchUi.requestUpdate();
            return;
        }

        var dt = now - mLastMs;
        if (dt < 0) { dt = 0; } else if (dt > 80) { dt = 80; }
        mLastMs = now;
        mPhase += dt * 0.001f;

        if (mMode == MODE_DIGITS) {
            renderDigits(dc);
        } else if (mMode == MODE_BEVEL) {
            renderBevel(dc);
        } else if (mMode == MODE_WAVE3D) {
            renderWave3d(dc);
        } else if (mMode == MODE_ARENA) {
            renderArena(dc);
        } else if (mMode == MODE_TRACE30) {
            renderTrace30(dc);
        }

        var tag = mLabels[mMode];
        dc.drawBitmap(233 - tag.getWidth() / 2, 22, tag);
        WatchUi.requestUpdate();
    }
}
