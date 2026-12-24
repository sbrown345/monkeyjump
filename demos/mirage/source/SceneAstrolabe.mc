import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

class SceneAstrolabe {
    private var mW as Number;
    private var mH as Number;
    private var mSea as Graphics.BufferedBitmap?;
    private var mFine as Graphics.BufferedBitmap?;
    private var mAirship as Graphics.BufferedBitmap?;
    private var mShrine as Graphics.BufferedBitmap?;
    private var mSky as Graphics.BufferedBitmap?;
    private var mOrrery as Graphics.BufferedBitmap?;
    private var mGlowWarm as Graphics.BufferedBitmap?;
    private var mGlowSun as Graphics.BufferedBitmap?;
    private var mSunbeam as Graphics.BufferedBitmap?;
    private var mCloudShadow as Graphics.BufferedBitmap?;
    private var mLanternMask as Graphics.BufferedBitmap?;
    private var mMode7 as Mode7Plane?;
    private var mXf as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mOpts as Dictionary;

    private var mTime as Float = 0.0;
    private var mInShrine as Boolean = false;
    private var mIris as Float = 0.0;
    private var mIrisDir as Float = 0.0;
    private var mYaw as Float = -0.75;
    private var mTurnVel as Float = 0.0;
    private var mSteerInput as Float = 0.0;
    private var mSteerHold as Float = 0.0;
    private var mCamX as Float = 66.0;
    private var mCamY as Float = 166.0;
    private var mShrinePan as Float = 0.0;

    function initialize(w as Number, h as Number) {
        mW = w;
        mH = h;
        mOpts = {:transform => mXf, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    function load() as Void {
        mSea = MirageUtil.loadBuf(Rez.Drawables.AstroSea, 224, 224);
        mFine = MirageUtil.loadBuf(Rez.Drawables.AstroSeaFine, 224 * FINE_TIMES, 224 * FINE_TIMES);
        mAirship = MirageUtil.loadBuf(Rez.Drawables.AstroAirship, 64, 64);
        mShrine = MirageUtil.loadBuf(Rez.Drawables.AstroShrine, 233, 233);
        mSky = MirageUtil.loadBuf(Rez.Drawables.SkyAstrolabe, 1, 128);
        mOrrery = MirageUtil.loadBuf(Rez.Drawables.OrreryRing, 64, 64);
        mGlowWarm = MirageUtil.loadBuf(Rez.Drawables.GlowWarm, 64, 64);
        mGlowSun = MirageUtil.loadBuf(Rez.Drawables.GlowSun, 64, 64);
        mSunbeam = MirageUtil.loadBuf(Rez.Drawables.Sunbeam, 64, 128);
        mCloudShadow = MirageUtil.loadBuf(Rez.Drawables.CloudShadow, 64, 64);
        mLanternMask = MirageUtil.loadBuf(Rez.Drawables.LanternMask, 116, 116);
        var horY = (mH * 0.36).toNumber();
        mMode7 = new Mode7Plane(22, horY, mH, 0xFFD2A6, 0.50);
    }

    function unload() as Void {
        mSea = null;
        mFine = null;
        mAirship = null;
        mShrine = null;
        mSky = null;
        mOrrery = null;
        mGlowWarm = null;
        mGlowSun = null;
        mSunbeam = null;
        mCloudShadow = null;
        mLanternMask = null;
        mMode7 = null;
    }

    function onSteer(dir as Float) as Void {
        if (mInShrine) {
            mShrinePan += dir * 18.0;
            if (mShrinePan < -28.0) { mShrinePan = -28.0; }
            if (mShrinePan > 28.0) { mShrinePan = 28.0; }
        } else {
            mSteerInput = dir;
            mSteerHold = 0.8;
        }
    }

    function onAction() as Void {
        if (mIrisDir == 0.0) { mIrisDir = 1.0; }
    }

    function update(dt as Float) as Void {
        mTime += dt;
        if (mIrisDir != 0.0) {
            mIris += mIrisDir * dt * 2.8;
            if (mIris >= 1.0) {
                mIris = 1.0;
                mInShrine = !mInShrine;
                mIrisDir = -1.0;
            } else if (mIris <= 0.0) {
                mIris = 0.0;
                mIrisDir = 0.0;
            }
        }
        if (mSteerHold > 0.0) {
            mSteerHold -= dt;
            if (mSteerHold <= 0.0) { mSteerInput = 0.0; }
        }
        if (!mInShrine) {
            var targetTurn = mSteerInput * 1.05;
            if (mSteerHold <= 0.0) {
                var dx = 108.0 - mCamX;
                var dy = 106.0 - mCamY;
                var desired = Math.atan2(dy, dx).toFloat() + 0.65;
                var diff = desired - mYaw;
                while (diff > 3.1415926) { diff -= 6.2831853; }
                while (diff < -3.1415926) { diff += 6.2831853; }
                targetTurn = diff * 0.75;
            }
            var k = dt * 4.0;
            if (k > 1.0) { k = 1.0; }
            mTurnVel += (targetTurn - mTurnVel) * k;
            mYaw += mTurnVel * dt;
            mCamX += Math.cos(mYaw).toFloat() * 15.0 * dt;
            mCamY += Math.sin(mYaw).toFloat() * 15.0 * dt;
            if (mCamX < 26.0) { mCamX = 26.0; }
            if (mCamX > 198.0) { mCamX = 198.0; }
            if (mCamY < 26.0) { mCamY = 26.0; }
            if (mCamY > 198.0) { mCamY = 198.0; }
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        if (mInShrine) {
            drawShrine(dc);
        } else {
            drawOverworld(dc);
        }
        if (mIris > 0.02) {
            var r = (mW * 0.56 * (1.0 - mIris)).toNumber();
            dc.setFill(Graphics.createColor((235 * mIris).toNumber(), 18, 20, 38));
            dc.fillRectangle(0, 0, mW, mH);
            if (r > 12) {
                dc.drawScaledBitmap(mW / 2 - r, mH / 2 - r, r * 2, r * 2, mGlowWarm as Graphics.BufferedBitmap);
            }
        }
    }

    private function drawOverworld(dc as Graphics.Dc) as Void {
        var sea = mSea;
        var mode7 = mMode7;
        if (sea == null || mode7 == null) { return; }
        var w = mW;
        var h = mH;
        var cx = w * 0.5;
        var horY = h * 0.36;
        var horI = horY.toNumber();
        var focal = w * 0.78;
        var camH = 22.0 + Math.sin(mTime * 0.9).toFloat() * 1.8;

        dc.drawScaledBitmap(0, 0, w, horI + 10, mSky as Graphics.BufferedBitmap);
        dc.setColor(ASTRO_SEA_COLOR, ASTRO_SEA_COLOR);
        dc.fillRectangle(0, horI, w, h - horI);

        dc.drawScaledBitmap(cx.toNumber() - 64, horI - 62, 128, 128, mGlowSun as Graphics.BufferedBitmap);

        mode7.draw(dc, sea, mFine, w, horY, mCamX, mCamY, camH, mYaw, focal, 0.0);

        dc.drawScaledBitmap(-24, horI - 24, w + 48, 64, mGlowWarm as Graphics.BufferedBitmap);

        var cx1 = (cx + Math.sin(mTime * 0.33 - mYaw).toFloat() * w * 0.32).toNumber();
        var cy1 = (horY + h * 0.30).toNumber();
        dc.drawScaledBitmap(cx1 - 76, cy1 - 30, 152, 60, mCloudShadow as Graphics.BufferedBitmap);

        var fwdX = Math.cos(mYaw).toFloat();
        var fwdY = Math.sin(mYaw).toFloat();
        var rightX = -fwdY;
        var rightY = fwdX;
        var dx = 92.0 - mCamX;
        var dy = 94.0 - mCamY;
        var bz = dx * fwdX + dy * fwdY;
        if (bz > 12.0 && bz < 185.0) {
            var invZ = focal / bz;
            var bx = (cx + (dx * rightX + dy * rightY) * invZ).toNumber();
            var by = (horY + (camH - 6.0) * invZ).toNumber();
            var bs = (28.0 * invZ).toNumber();
            if (bs > 16) {
                dc.drawScaledBitmap(bx - bs / 2, by - bs, bs, bs * 2, mGlowWarm as Graphics.BufferedBitmap);
            }
        }

        var shipX = cx + mTurnVel * 18.0;
        var shipY = h * 0.67 + Math.sin(mTime * 2.6).toFloat() * 7.0;
        var tilt = -mTurnVel * 0.22;
        var sc = 2.25;
        var c = Math.cos(tilt).toFloat() * sc;
        var s = Math.sin(tilt).toFloat() * sc;
        mXf.setMatrix([c, -s, shipX - c * 32.0 + s * 32.0, s, c, shipY - s * 32.0 - c * 32.0]);
        dc.drawBitmap2(0, 0, mAirship as Graphics.BufferedBitmap, mOpts);

        var th = (54.0 + Math.sin(mTime * 9.0).toFloat() * 10.0).toNumber();
        dc.drawScaledBitmap((shipX - 30.0).toNumber() - th / 2, (shipY + 28.0).toNumber() - th / 2,
                            th, th, mGlowWarm as Graphics.BufferedBitmap);
    }

    private function drawShrine(dc as Graphics.Dc) as Void {
        var shrine = mShrine;
        if (shrine == null) { return; }
        var w = mW;
        var h = mH;
        var pan = mShrinePan + Math.sin(mTime * 0.55).toFloat() * 14.0;
        var bgW = w + 64;
        var bgH = h + 64;
        dc.drawScaledBitmap((-32.0 + pan).toNumber(), -32, bgW, bgH, shrine);

        var ox = w * 0.5 + pan * 1.18;
        var oy = h * 0.48 + Math.sin(mTime * 1.9).toFloat() * 8.0;

        var mSize = (w * 1.55).toNumber();
        dc.drawScaledBitmap(ox.toNumber() - mSize / 2, oy.toNumber() - mSize / 2,
                            mSize, mSize, mLanternMask as Graphics.BufferedBitmap);

        dc.drawScaledBitmap((ox - 120.0).toNumber(), (h * 0.14).toNumber(), 180, (h * 0.56).toNumber(),
                            mSunbeam as Graphics.BufferedBitmap);

        var a1 = mTime * 0.85;
        var c1 = Math.cos(a1).toFloat();
        var s1 = Math.sin(a1).toFloat();
        var sc1 = 2.65;
        mXf.setMatrix([c1 * sc1, -s1 * sc1, ox - (c1 - s1) * sc1 * 32.0,
                       s1 * sc1 * 0.56, c1 * sc1 * 0.56, oy - (s1 + c1) * sc1 * 0.56 * 32.0]);
        dc.drawBitmap2(0, 0, mOrrery as Graphics.BufferedBitmap, mOpts);

        var a2 = -mTime * 1.25;
        var c2 = Math.cos(a2).toFloat();
        var s2 = Math.sin(a2).toFloat();
        var sc2 = 1.95;
        mXf.setMatrix([c2 * sc2 * 0.72, -s2 * sc2, ox - (c2 * 0.72 - s2) * sc2 * 32.0,
                       s2 * sc2, c2 * sc2, oy - (s2 + c2) * sc2 * 32.0]);
        dc.drawBitmap2(0, 0, mOrrery as Graphics.BufferedBitmap, mOpts);

        var core = (108.0 + Math.sin(mTime * 3.4).toFloat() * 18.0).toNumber();
        dc.drawScaledBitmap(ox.toNumber() - core / 2, oy.toNumber() - core / 2,
                            core, core, mGlowWarm as Graphics.BufferedBitmap);
    }
}
