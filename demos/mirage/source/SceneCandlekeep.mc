import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

class SceneCandlekeep {
    private var mW as Number;
    private var mH as Number;
    private var mFloor as Graphics.BufferedBitmap?;
    private var mWall as Graphics.BufferedBitmap?;
    private var mHero as Graphics.BufferedBitmap?;
    private var mSky as Graphics.BufferedBitmap?;
    private var mGlowWarm as Graphics.BufferedBitmap?;
    private var mGlowCyan as Graphics.BufferedBitmap?;
    private var mRuneBurst as Graphics.BufferedBitmap?;
    private var mContactShadow as Graphics.BufferedBitmap?;
    private var mVignette as Graphics.BufferedBitmap?;
    private var mMode7 as Mode7Plane?;
    private var mXf as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mOpts as Dictionary;

    private var mTime as Float = 0.0;
    private var mOrbit as Float = 0.0;
    private var mTargetOrbit as Float = 0.0;
    private var mAutoOrbit as Boolean = true;
    private var mManualHold as Float = 0.0;
    private var mSpell as Float = 0.0;

    function initialize(w as Number, h as Number) {
        mW = w;
        mH = h;
        mOpts = {:transform => mXf, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    function load() as Void {
        mFloor = MirageUtil.loadBuf(Rez.Drawables.DioFloor, 128, 128);
        mWall = MirageUtil.loadBuf(Rez.Drawables.DioWall, 128, 96);
        mHero = MirageUtil.loadBuf(Rez.Drawables.DioHero, 64, 64);
        mSky = MirageUtil.loadBuf(Rez.Drawables.SkyCandlekeep, 1, 128);
        mGlowWarm = MirageUtil.loadBuf(Rez.Drawables.GlowWarm, 64, 64);
        mGlowCyan = MirageUtil.loadBuf(Rez.Drawables.GlowCyan, 64, 64);
        mRuneBurst = MirageUtil.loadBuf(Rez.Drawables.RuneBurst, 64, 64);
        mContactShadow = MirageUtil.loadBuf(Rez.Drawables.ContactShadow, 64, 32);
        mVignette = MirageUtil.loadBuf(Rez.Drawables.VignetteArch, 116, 116);
        var horY = (mH * 0.47).toNumber();
        mMode7 = new Mode7Plane(14, horY, mH, 0x16202A, 0.58);
    }

    function unload() as Void {
        mFloor = null;
        mWall = null;
        mHero = null;
        mSky = null;
        mGlowWarm = null;
        mGlowCyan = null;
        mRuneBurst = null;
        mContactShadow = null;
        mVignette = null;
        mMode7 = null;
    }

    function onSteer(dir as Float) as Void {
        mAutoOrbit = false;
        mManualHold = 3.5;
        mTargetOrbit += dir * 0.22;
        if (mTargetOrbit < -0.52) { mTargetOrbit = -0.52; }
        if (mTargetOrbit > 0.52) { mTargetOrbit = 0.52; }
    }

    function onAction() as Void {
        mSpell = 1.0;
    }

    function update(dt as Float) as Void {
        mTime += dt;
        if (mManualHold > 0.0) {
            mManualHold -= dt;
            if (mManualHold <= 0.0) { mAutoOrbit = true; }
        }
        if (mAutoOrbit) {
            mTargetOrbit = Math.sin(mTime * 0.55).toFloat() * 0.42;
        }
        var k = dt * 5.0;
        if (k > 1.0) { k = 1.0; }
        mOrbit += (mTargetOrbit - mOrbit) * k;
        if (mSpell > 0.0) {
            mSpell -= dt * 0.72;
            if (mSpell < 0.0) { mSpell = 0.0; }
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        var floor = mFloor;
        var mode7 = mMode7;
        if (floor == null || mode7 == null) { return; }
        var w = mW;
        var h = mH;
        var cx = w * 0.5;
        var horY = h * 0.47;
        var focal = w * 0.85;

        dc.drawScaledBitmap(0, 0, w, h, mSky as Graphics.BufferedBitmap);

        var orbitDist = 66.0;
        var yaw = -1.5707963 + mOrbit;
        var camX = 64.0 - Math.cos(yaw).toFloat() * orbitDist;
        var camY = 64.0 - Math.sin(yaw).toFloat() * orbitDist;
        mode7.draw(dc, floor, null, w, horY, camX, camY, 24.0, yaw, focal, 0.0);

        var wallShift = -Math.sin(mOrbit).toFloat() * w * 0.24;
        var wallScaleX = 2.65 * Math.cos(mOrbit).toFloat();
        var wallScaleY = 2.38;
        var wallShear = Math.sin(mOrbit).toFloat() * 0.14;
        var wx = cx + wallShift;
        var wy = h * 0.42;
        mOpts[:tintColor] = mSpell > 0.05 ? MirageUtil.lerpColor(0xF0E6DC, 0xB8E4FF, mSpell * 0.5) : 0xF0E6DC;
        mXf.setMatrix([wallScaleX, 0.0, wx - wallScaleX * 64.0,
                       wallShear, wallScaleY, wy - wallShear * 64.0 - wallScaleY * 48.0]);
        dc.drawBitmap2(0, 0, mWall as Graphics.BufferedBitmap, mOpts);

        var flicker = 1.0 + Math.sin(mTime * 9.5).toFloat() * 0.09;
        var winDx = (74.0 * Math.cos(mOrbit).toFloat()).toNumber();
        var winS = (84.0 * flicker).toNumber();
        dc.drawScaledBitmap(wx.toNumber() - winDx - winS / 2, (wy + 16.0).toNumber() - winS / 2,
                            winS, winS, mGlowWarm as Graphics.BufferedBitmap);
        dc.drawScaledBitmap(wx.toNumber() + winDx - winS / 2, (wy + 16.0).toNumber() - winS / 2,
                            winS, winS, mGlowWarm as Graphics.BufferedBitmap);

        var runeAngle = mTime * 0.7;
        var rScale = 2.15 + mSpell * 2.1;
        var rc = Math.cos(runeAngle).toFloat() * rScale;
        var rs = Math.sin(runeAngle).toFloat() * rScale;
        var floorCy = h * 0.72;
        mOpts[:tintColor] = 0xFFFFFF;
        mXf.setMatrix([rc, -rs, cx - (rc - rs) * 32.0,
                       rs * 0.42, rc * 0.42, floorCy - (rs + rc) * 0.42 * 32.0]);
        dc.drawBitmap2(0, 0, mRuneBurst as Graphics.BufferedBitmap, mOpts);

        dc.drawScaledBitmap(cx.toNumber() - 56, (floorCy - 14.0).toNumber(), 112, 34, mContactShadow as Graphics.BufferedBitmap);

        var heroBob = Math.sin(mTime * 2.8).toFloat() * 3.0;
        var heroY = floorCy - 56.0 + heroBob;
        var heroScale = 2.35;
        mOpts[:tintColor] = mSpell > 0.05 ? MirageUtil.lerpColor(0xFFF2E2, 0xBCE8FF, mSpell * 0.65) : 0xFFF2E2;
        mXf.setMatrix([heroScale, 0.0, cx - heroScale * 32.0, 0.0, heroScale, heroY - heroScale * 32.0]);
        dc.drawBitmap2(0, 0, mHero as Graphics.BufferedBitmap, mOpts);

        var staffS = (64.0 + Math.sin(mTime * 4.5).toFloat() * 12.0 + mSpell * 110.0).toNumber();
        dc.drawScaledBitmap((cx + 34.0).toNumber() - staffS / 2, (heroY - 46.0).toNumber() - staffS / 2,
                            staffS, staffS, mGlowCyan as Graphics.BufferedBitmap);

        var bzOff = Math.cos(mOrbit).toFloat() * 118.0;
        var bzY = (floorCy - 24.0).toNumber();
        var bzS = (74.0 * flicker).toNumber();
        dc.drawScaledBitmap((cx - bzOff).toNumber() - bzS / 2, bzY - bzS / 2, bzS, bzS, mGlowWarm as Graphics.BufferedBitmap);
        dc.drawScaledBitmap((cx + bzOff).toNumber() - bzS / 2, bzY - bzS / 2, bzS, bzS, mGlowWarm as Graphics.BufferedBitmap);

        dc.drawScaledBitmap(0, 0, w, h, mVignette as Graphics.BufferedBitmap);
    }
}
