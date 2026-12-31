import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

class SdfLabApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        return opened();
    }
}

class SdfControls extends WatchUi.InputDelegate {
    var mView as SdfView;

    function initialize(view as SdfView) {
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

class SdfView extends WatchUi.View {
    private const MODE_NEON = 0;
    private const MODE_MORPH = 1;
    private const MODE_BLOOM = 2;
    private const MODE_TRACE = 3;
    private const MODE_COUNT = 4;

    private var mNeon as Graphics.BufferedBitmap;
    private var mMorph as Graphics.BufferedBitmap;
    private var mStone as Graphics.BufferedBitmap;
    private var mBloom as Graphics.BufferedBitmap;
    private var mLabels as Array<Graphics.BufferedBitmap> = [];

    private var mPal as Array<Number> = new [256] as Array<Number>;
    private var mMorphPal as Array<Number> = new [256] as Array<Number>;
    private var mBloomPal as Array<Number> = new [256] as Array<Number>;
    private var mStamp as Array<Number> = new [256] as Array<Number>;
    private var mNeonIn as Array<Number> = new [64] as Array<Number>;
    private var mNeonEdge as Array<Number> = new [20] as Array<Number>;
    private var mNeonWave as Array<Number> = new [24] as Array<Number>;
    private var mMorphEdge as Array<Number> = new [13] as Array<Number>;
    private var mMorphIn as Array<Number> = new [64] as Array<Number>;
    private var mBloomBase as Array<Number> = new [256] as Array<Number>;
    private var mWallShade as Array<Number> = new [32] as Array<Number>;
    private var mPillarShade as Array<Number> = new [32] as Array<Number>;
    private var mCoreShade as Array<Number> = new [32] as Array<Number>;
    private var mRayCosQ as Array<Number> = new [58] as Array<Number>;
    private var mRaySinQ as Array<Number> = new [58] as Array<Number>;
    private var mPrevPulse as Number = -100;
    private var mPrevCutA as Number = -1;
    private var mPrevCutB as Number = -1;

    private var mLoadStep as Number = 0;
    private var mReady as Boolean = false;
    private var mMode as Number = 0;
    private var mLastMs as Number = 0;
    private var mPhase as Float = 0.0f;

    function initialize() {
        View.initialize();
        mNeon = Graphics.createBufferedBitmap({:width => 466, :height => 466, :palette => KEYS}).get() as Graphics.BufferedBitmap;
        mMorph = Graphics.createBufferedBitmap({:width => 466, :height => 466, :palette => KEYS}).get() as Graphics.BufferedBitmap;
        mStone = Graphics.createBufferedBitmap({:width => 466, :height => 466, :colorDepth => 16}).get() as Graphics.BufferedBitmap;
        mBloom = Graphics.createBufferedBitmap({:width => 466, :height => 466, :palette => KEYS}).get() as Graphics.BufferedBitmap;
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
        var pal = mPal;
        for (var i = 0; i < 256; i++) {

            var s = ((i >> 5) << 16) | (((i >> 3) & 3) << 8) | (i & 7);
            st[i] = s;
            pal[i] = s;
        }

        var neonIn = mNeonIn;
        for (var i = 0; i < 64; i++) {
            neonIn[i] = pack565(8 + i / 3, 30 + i, 72 + i * 2);
        }
        var edgeR = [255, 224, 152, 88, 48, 24, 16, 12, 10, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8];
        var edgeG = [255, 252, 244, 220, 176, 132, 96, 68, 52, 40, 32, 26, 22, 20, 18, 16, 14, 14, 12, 12];
        var edgeB = [255, 255, 255, 255, 248, 224, 192, 156, 128, 108, 92, 80, 72, 64, 58, 52, 48, 44, 42, 40];
        var neonEdge = mNeonEdge;
        for (var i = 0; i < 20; i++) {
            neonEdge[i] = pack565(edgeR[i], edgeG[i], edgeB[i]);
        }
        var neonWave = mNeonWave;
        for (var i = 0; i < 24; i++) {
            var peak = 0;
            if (i < 5) {
                peak = 5 - i;
            } else if (i > 20) {
                peak = i - 20;
            }
            neonWave[i] = pack565(8 + peak * 14, 18 + peak * 42, 44 + peak * 42);
        }

        var mR = [24, 72, 152, 224, 255, 255, 255, 255, 240, 184, 112, 64, 40];
        var mG = [16, 28, 60, 120, 196, 244, 255, 232, 168, 104, 60, 36, 28];
        var mB = [40, 48, 40, 40, 72, 168, 232, 184, 112, 80, 88, 96, 104];
        var morphEdge = mMorphEdge;
        for (var i = 0; i < 13; i++) {
            morphEdge[i] = pack565(mR[i], mG[i], mB[i]);
        }
        var morphIn = mMorphIn;
        for (var i = 0; i < 64; i++) {
            morphIn[i] = pack565(32 + i, 24 + i / 2, 88 + i * 2);
        }

        var bloomBase = mBloomBase;
        var bloomPal = mBloomPal;
        var morphPal = mMorphPal;
        var bg = 0x080C20;
        for (var i = 0; i < 256; i++) {
            var bc = 0;
            if (i < 6) {
                bc = pack565(200 - i * 16, 248 - i * 8, 255);
            } else if (i < 44) {
                var k = 44 - i;
                var q = (k * k) / 14;
                bc = pack565(q / 3, q + k, q * 2 + k * 2);
            }
            bloomBase[i] = bc;
            bloomPal[i] = bc | st[i];
            morphPal[i] = bg | st[i];
        }
        morphPal[127] = morphIn[63] | st[127];

        var wallShade = mWallShade;
        var pillarShade = mPillarShade;
        var coreShade = mCoreShade;
        for (var i = 0; i < 32; i++) {
            var b = 31 - i;
            wallShade[i] = pack565(18 + b * 4, 30 + b * 5, 58 + b * 6);
            pillarShade[i] = pack565(12 + b * 3, 52 + b * 6, 48 + b * 6);
            coreShade[i] = pack565(48 + b * 7, 36 + b * 6, 16 + b * 4);
        }
        var rayCosQ = mRayCosQ;
        var raySinQ = mRaySinQ;
        for (var i = 0; i < 58; i++) {
            var ang = ((i - 28.5d) / 29.0d) * 0.62d;
            rayCosQ[i] = (Math.cos(ang) * 256.0d).toNumber();
            raySinQ[i] = (Math.sin(ang) * 256.0d).toNumber();
        }
    }

    private function makeLabel(text as String) as Void {
        var w = mStone.getDc().getTextWidthInPixels(text, Graphics.FONT_XTINY) / 2 + 16;
        var img = Graphics.createBufferedBitmap({:width => 2 * w, :height => 38}).get() as Graphics.BufferedBitmap;
        var dc = img.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.setFill(0xc8081224);
        dc.fillRoundedRectangle(0, 0, 2 * w, 38, 19);
        dc.setColor(0xd8f6ff, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w, 19, Graphics.FONT_XTINY, text, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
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
            makeLabel("1. Neon SDF");
            makeLabel("2. SDF Morph");
            makeLabel("3. Additive SDF");
            makeLabel("4. Sphere-Trace");
        }
        var group = mLoadStep / 6;
        var idx = mLoadStep % 6;
        var y = idx * 78;
        if (group == 0) {
            mNeon.getDc().drawBitmap(0, y, decoded(NEON_IDS[idx]));
        } else if (group == 1) {

            if (idx > 0 && idx < 5) {
                mMorph.getDc().drawBitmap(0, y, decoded(MORPH_IDS[idx]));
            }
        } else if (group == 2) {
            mStone.getDc().drawBitmap(0, y, decoded(STONE_IDS[idx]));
        } else {
            mBloom.getDc().drawBitmap(0, y, decoded(BLOOM_IDS[idx]));
        }
        mLoadStep++;
        if (mLoadStep >= 24) {
            mReady = true;
            mLastMs = System.getTimer();
        }
    }

    private function renderNeon(dc as Graphics.Dc) as Void {
        var pal = mPal;
        var st = mStamp;
        var inLut = mNeonIn;
        var edgeLut = mNeonEdge;
        var waveLut = mNeonWave;

        var thresh = 64 + (Math.sin(mPhase * 1.4f) * 20.0f).toNumber();
        var waveOff = ((mPhase * 46.0f).toNumber()) % 24;
        if (waveOff < 0) { waveOff += 24; }

        var i = 0;
        var deepEnd = thresh - 63;
        var deepCol = inLut[63];
        while (i < deepEnd) {
            pal[i] = deepCol | st[i];
            i++;
        }
        while (i < thresh) {
            pal[i] = inLut[thresh - i] | st[i];
            i++;
        }
        var edgeEnd = thresh + 20;
        if (edgeEnd > 256) { edgeEnd = 256; }
        var e = 0;
        while (i < edgeEnd) {
            pal[i] = edgeLut[e] | st[i];
            i++;
            e++;
        }
        var w = (20 - waveOff) % 24;
        if (w < 0) { w += 24; }
        while (i < 256) {
            pal[i] = waveLut[w] | st[i];
            i++;
            w++;
            if (w == 24) { w = 0; }
        }
        mNeon.setPalette(pal);
        dc.drawBitmap(0, 0, mNeon);
    }

    private function renderMorph(dc as Graphics.Dc) as Void {
        var pal = mMorphPal;
        var st = mStamp;
        var edgeLut = mMorphEdge;
        var inLut = mMorphIn;

        var u = 0.5f - 0.5f * Math.cos(mPhase * 1.55f).toFloat();
        var cutA = 1 + (u * 125.0f).toNumber();
        var cutB = 128 + (u * 126.0f).toNumber();
        var bg = 0x080C20;

        var loA = 1;
        var hiA = 126;
        var loB = 128;
        var hiB = 254;
        if (mPrevCutA >= 0) {
            var minA = cutA < mPrevCutA ? cutA : mPrevCutA;
            var maxA = cutA > mPrevCutA ? cutA : mPrevCutA;
            loA = minA - 8;
            hiA = maxA + 70;
            if (loA < 1) { loA = 1; }
            if (hiA > 126) { hiA = 126; }

            var minB = cutB < mPrevCutB ? cutB : mPrevCutB;
            var maxB = cutB > mPrevCutB ? cutB : mPrevCutB;
            loB = minB - 70;
            hiB = maxB + 8;
            if (loB < 128) { loB = 128; }
            if (hiB > 254) { hiB = 254; }
        }
        mPrevCutA = cutA;
        mPrevCutB = cutB;

        for (var i = loA; i <= hiA; i++) {
            var d = i - cutA;
            var col = bg;
            if (d >= -6 && d <= 6) {
                col = edgeLut[d + 6];
            } else if (d > 6) {
                var k = d - 6;
                if (k > 63) { k = 63; }
                col = inLut[k];
            }
            pal[i] = col | st[i];
        }
        for (var i = loB; i <= hiB; i++) {
            var d = cutB - i;
            var col = bg;
            if (d >= -6 && d <= 6) {
                col = edgeLut[d + 6];
            } else if (d > 6) {
                var k = d - 6;
                if (k > 63) { k = 63; }
                col = inLut[k];
            }
            pal[i] = col | st[i];
        }

        mMorph.setPalette(pal);
        dc.drawBitmap(0, 0, mMorph);
    }

    private function renderBloom(dc as Graphics.Dc) as Void {
        var pal = mBloomPal;
        var st = mStamp;
        var baseLut = mBloomBase;

        var pulse = ((mPhase * 92.0f).toNumber()) % 220;
        if (pulse < 0) { pulse += 220; }

        var prev = mPrevPulse;
        if (prev >= 0) {
            var r0 = prev - 15;
            var r1 = prev + 15;
            if (r0 < 0) { r0 = 0; }
            if (r1 > 255) { r1 = 255; }
            for (var i = r0; i <= r1; i++) {
                pal[i] = baseLut[i] | st[i];
            }
        }
        mPrevPulse = pulse;

        var p0 = pulse - 15;
        var p1 = pulse + 15;
        if (p0 < 0) { p0 = 0; }
        if (p1 > 255) { p1 = 255; }
        for (var i = p0; i <= p1; i++) {
            var col = baseLut[i];
            var dp = i - pulse;
            if (dp < 0) { dp = -dp; }
            var boost = 16 - dp;
            var r = ((col >> 16) & 0xFF) + boost * 10;
            var g = ((col >> 8) & 0xFF) + boost * 7;
            var b = (col & 0xFF) + boost * 14;
            if (r > 255) { r = 255; }
            if (g > 255) { g = 255; }
            if (b > 255) { b = 255; }
            pal[i] = (((r << 16) | (g << 8) | b) & 0xF8FCF8) | st[i];
        }

        dc.drawBitmap(0, 0, mStone);
        mBloom.setPalette(pal);
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(0, 0, mBloom);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    private function renderSphereTrace(dc as Graphics.Dc) as Void {

        dc.setColor(0x091326, 0x091326);
        dc.fillRectangle(0, 0, 466, 233);
        dc.setColor(0x161e2e, 0x161e2e);
        dc.fillRectangle(0, 233, 466, 233);

        var orbit = mPhase * 0.45f;
        var camX = (Math.cos(orbit) * 1165.0f).toNumber();
        var camY = (Math.sin(orbit) * 1165.0f).toNumber();
        var yaw = orbit + 3.04f;
        var fwdX = (Math.cos(yaw) * 256.0f).toNumber();
        var fwdY = (Math.sin(yaw) * 256.0f).toNumber();
        var coreR = 184 + (Math.sin(mPhase * 2.4f) * 56.0f).toNumber();

        var rayCos = mRayCosQ;
        var raySin = mRaySinQ;
        var wallLut = mWallShade;
        var pillarLut = mPillarShade;
        var coreLut = mCoreShade;

        for (var col = 0; col < 58; col++) {
            var rc = rayCos[col];
            var rs = raySin[col];
            var dirX = (fwdX * rc - fwdY * rs) >> 8;
            var dirY = (fwdX * rs + fwdY * rc) >> 8;

            var t = 52;
            var mat = 0;
            for (var step = 0; step < 14; step++) {
                var px = camX + ((dirX * t) >> 8);
                var py = camY + ((dirY * t) >> 8);

                var ax = px < 0 ? -px : px;
                var ay = py < 0 ? -py : py;

                var r0 = ax > ay ? ((ax * 30 + ay * 13) >> 5) : ((ay * 30 + ax * 13) >> 5);
                var dWall = 1485 - r0;
                var dCore = r0 - coreR;

                var dx = ax - 550;
                if (dx < 0) { dx = -dx; }
                var dy = ay - 550;
                if (dy < 0) { dy = -dy; }
                var rP = dx > dy ? ((dx * 30 + dy * 13) >> 5) : ((dy * 30 + dx * 13) >> 5);
                var dPillar = rP - 159;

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
                if (d < 12) {
                    break;
                }

                t += (d * 15) >> 4;
                if (t > 2816) {
                    break;
                }
            }

            var perp = (t * rc) >> 8;
            if (perp < 90) { perp = 90; }
            var h = 107520 / perp;
            if (h > 466) { h = 466; }
            var y0 = 233 - (h >> 1);

            var fog = (t * 27) >> 11;
            if (fog < 0) { fog = 0; } else if (fog > 31) { fog = 31; }
            var shade = mat == 0 ? wallLut[fog] : (mat == 1 ? pillarLut[fog] : coreLut[fog]);
            dc.setColor(shade, shade);
            dc.fillRectangle(col * 8, y0, 8, h);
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
            dc.drawArc(233, 233, 42, Graphics.ARC_CLOCKWISE, 90, 90 - (mLoadStep * 360) / 24);
            WatchUi.requestUpdate();
            return;
        }

        var dt = now - mLastMs;
        if (dt < 0) { dt = 0; } else if (dt > 80) { dt = 80; }
        mLastMs = now;
        mPhase += dt * 0.001f;

        if (mMode == MODE_NEON) {
            renderNeon(dc);
        } else if (mMode == MODE_MORPH) {
            renderMorph(dc);
        } else if (mMode == MODE_BLOOM) {
            renderBloom(dc);
        } else if (mMode == MODE_TRACE) {
            renderSphereTrace(dc);
        }

        var tag = mLabels[mMode];
        dc.drawBitmap(233 - tag.getWidth() / 2, 24, tag);
        WatchUi.requestUpdate();
    }
}
