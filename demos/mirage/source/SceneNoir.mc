import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

class SceneNoir {
    private var mW as Number;
    private var mH as Number;
    private var mRoom as Graphics.BufferedBitmap?;
    private var mFgLeft as Graphics.BufferedBitmap?;
    private var mFgRight as Graphics.BufferedBitmap?;
    private var mDetective as Graphics.BufferedBitmap?;
    private var mPortrait as Graphics.BufferedBitmap?;
    private var mSign as Graphics.BufferedBitmap?;
    private var mLanternMask as Graphics.BufferedBitmap?;
    private var mGlowWarm as Graphics.BufferedBitmap?;
    private var mSunbeam as Graphics.BufferedBitmap?;
    private var mContactShadow as Graphics.BufferedBitmap?;
    private var mCaptionBuf as Graphics.BufferedBitmap?;
    private var mXf as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mOpts as Dictionary;

    private var mTime as Float = 0.0;
    private var mWorldX as Float = 0.42;
    private var mTargetX as Float = 0.78;
    private var mFacing as Float = 1.0;
    private var mShowWheel as Boolean = false;
    private var mWheelAnim as Float = 0.0;
    private var mAutoMode as Boolean = true;
    private var mManualHold as Float = 0.0;

    function initialize(w as Number, h as Number) {
        mW = w;
        mH = h;
        mOpts = {:transform => mXf, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    function load() as Void {
        mRoom = MirageUtil.loadBuf(Rez.Drawables.NoirRoom, 360, 233);
        mFgLeft = MirageUtil.loadBuf(Rez.Drawables.NoirFgLeft, 64, 140);
        mFgRight = MirageUtil.loadBuf(Rez.Drawables.NoirFgRight, 64, 96);
        mDetective = MirageUtil.loadBuf(Rez.Drawables.NoirDetective, 64, 64);
        mPortrait = MirageUtil.loadBuf(Rez.Drawables.NoirPortrait, 64, 64);
        mSign = MirageUtil.loadBuf(Rez.Drawables.NoirSign, 48, 48);
        mLanternMask = MirageUtil.loadBuf(Rez.Drawables.LanternMask, 116, 116);
        mGlowWarm = MirageUtil.loadBuf(Rez.Drawables.GlowWarm, 64, 64);
        mSunbeam = MirageUtil.loadBuf(Rez.Drawables.Sunbeam, 64, 128);
        mContactShadow = MirageUtil.loadBuf(Rez.Drawables.ContactShadow, 64, 32);
        var cap = Graphics.createBufferedBitmap({:width => 280, :height => 34}).get() as Graphics.BufferedBitmap;
        var cdc = cap.getDc();
        cdc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        cdc.clear();
        cdc.setFill(Graphics.createColor(195, 14, 18, 30));
        cdc.fillRoundedRectangle(0, 0, 280, 34, 14);
        cdc.setColor(0xE8C882, Graphics.COLOR_TRANSPARENT);
        cdc.drawText(140, 17, Graphics.FONT_XTINY, "A light inside...",
                     Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        mCaptionBuf = cap;
    }

    function unload() as Void {
        mRoom = null;
        mFgLeft = null;
        mFgRight = null;
        mDetective = null;
        mPortrait = null;
        mSign = null;
        mLanternMask = null;
        mGlowWarm = null;
        mSunbeam = null;
        mContactShadow = null;
        mCaptionBuf = null;
    }

    function onSteer(dir as Float) as Void {
        mAutoMode = false;
        mManualHold = 3.5;
        mTargetX += dir * 0.24;
        if (mTargetX < 0.14) { mTargetX = 0.14; }
        if (mTargetX > 0.86) { mTargetX = 0.86; }
    }

    function onAction() as Void {
        mShowWheel = !mShowWheel;
    }

    function update(dt as Float) as Void {
        mTime += dt;
        if (mManualHold > 0.0) {
            mManualHold -= dt;
            if (mManualHold <= 0.0) { mAutoMode = true; }
        }
        if (mAutoMode) {
            var wave = 0.5 + Math.sin(mTime * 0.42).toFloat() * 0.34;
            mTargetX = wave;
        }
        var dx = mTargetX - mWorldX;
        if (dx > 0.008 || dx < -0.008) {
            var step = dt * 0.22;
            if (dx > 0.0) {
                mFacing = 1.0;
                mWorldX += dx < step ? dx : step;
            } else {
                mFacing = -1.0;
                mWorldX += -dx < step ? dx : -step;
            }
        }
        var targetW = mShowWheel ? 1.0 : 0.0;
        var wk = dt * 7.0;
        if (wk > 1.0) { wk = 1.0; }
        mWheelAnim += (targetW - mWheelAnim) * wk;
    }

    function draw(dc as Graphics.Dc) as Void {
        var room = mRoom;
        if (room == null) { return; }
        var w = mW;
        var h = mH;
        var bgScale = h / 233.0;
        var roomPxW = 360.0 * bgScale;
        var maxPan = roomPxW - w;
        var pan = (mWorldX - 0.12) / 0.76;
        if (pan < 0.0) { pan = 0.0; }
        if (pan > 1.0) { pan = 1.0; }
        var camOffX = -pan * maxPan;

        dc.drawScaledBitmap(camOffX.toNumber(), 0, roomPxW.toNumber(), h, room);

        var signX = camOffX + roomPxW * 0.465;
        var signY = h * 0.325;
        var sway = Math.sin(mTime * 2.1).toFloat() * 0.22 + Math.sin(mTime * 3.7).toFloat() * 0.07;
        mOpts[:tintColor] = 0xE6D8C2;
        mXf.setMatrix([1.25, sway, signX - 30.0 - sway * 4.0, 0.0, 1.25, signY]);
        dc.drawBitmap2(0, 0, mSign as Graphics.BufferedBitmap, mOpts);

        var beamX = (camOffX + roomPxW * 0.56).toNumber();
        dc.drawScaledBitmap(beamX, (h * 0.36).toNumber(), 196, (h * 0.52).toNumber(), mSunbeam as Graphics.BufferedBitmap);

        var detWorldPx = roomPxW * (0.14 + mWorldX * 0.72);
        var detX = camOffX + detWorldPx;
        var stride = Math.sin(mTime * 7.5).toFloat();
        var detY = h * 0.67 + (stride > 0.0 ? -stride : stride) * 4.0;

        dc.drawScaledBitmap(detX.toNumber() - 48, (detY + 62.0).toNumber(), 96, 30, mContactShadow as Graphics.BufferedBitmap);

        var lightZone = (mWorldX - 0.28) / 0.48;
        if (lightZone < 0.0) { lightZone = 0.0; }
        if (lightZone > 1.0) { lightZone = 1.0; }
        mOpts[:tintColor] = MirageUtil.lerpColor(0x9CB8DE, 0xFFE6BE, lightZone);
        var detScale = 2.45;
        var walkShear = stride * 0.05;
        var sx = detScale * mFacing;
        mXf.setMatrix([sx, walkShear, detX - sx * 32.0 - walkShear * 32.0, 0.0, detScale, detY - detScale * 32.0]);
        dc.drawBitmap2(0, 0, mDetective as Graphics.BufferedBitmap, mOpts);

        var fgShift = -pan * maxPan * 1.26;
        dc.drawScaledBitmap((fgShift - 6.0).toNumber(), (h * 0.10).toNumber(),
                            (w * 0.36).toNumber(), (h * 0.86).toNumber(), mFgLeft as Graphics.BufferedBitmap);
        dc.drawScaledBitmap((fgShift + roomPxW * 0.88).toNumber(), (h * 0.56).toNumber(),
                            (w * 0.34).toNumber(), (h * 0.44).toNumber(), mFgRight as Graphics.BufferedBitmap);

        var lanternX = detX + mFacing * 42.0;
        var lanternY = detY - 22.0;
        var flicker = 1.0 + Math.sin(mTime * 11.3).toFloat() * 0.05 + Math.sin(mTime * 19.7).toFloat() * 0.03;

        var maskS = (w * 1.95 * flicker).toNumber();
        dc.drawScaledBitmap(lanternX.toNumber() - maskS / 2, lanternY.toNumber() - maskS / 2,
                            maskS, maskS, mLanternMask as Graphics.BufferedBitmap);

        var glowS = (132.0 * flicker).toNumber();
        dc.drawScaledBitmap(lanternX.toNumber() - glowS / 2, lanternY.toNumber() - glowS / 2,
                            glowS, glowS, mGlowWarm as Graphics.BufferedBitmap);
        var lampX = (fgShift + w * 0.22).toNumber();
        var lampY = (h * 0.21).toNumber();
        dc.drawScaledBitmap(lampX - 44, lampY - 44, 88, 88, mGlowWarm as Graphics.BufferedBitmap);

        dc.setPenWidth(1);
        dc.setColor(0x88A8CC, Graphics.COLOR_TRANSPARENT);
        var phase = (mTime * 290.0).toNumber();
        for (var i = 0; i < 12; i++) {
            var rx = ((i * 89 + phase / 3) % (w + 80)) - 40;
            var ry = ((i * 137 + phase) % (h + 40)) - 20;
            dc.drawLine(rx, ry, rx - 8, ry + 24);
        }

        if (mWheelAnim > 0.04) {
            drawRadialUi(dc, w, h, mWheelAnim);
        }
    }

    private function drawRadialUi(dc as Graphics.Dc, w as Number, h as Number, a as Float) as Void {
        var cx = w * 0.5;
        var cy = h * 0.5;
        var rad = (w * 0.36) * a;
        var colors = [0xE6B85C, 0x7EC8E3, 0xD87856, 0x9BD484, 0xC8A4E6] as Array<Number>;
        dc.setAntiAlias(true);
        for (var i = 0; i < 5; i++) {
            var ang = -1.5707963 + (i - 2) * 0.55;
            var bx = (cx + Math.cos(ang).toFloat() * rad).toNumber();
            var by = (cy + Math.sin(ang).toFloat() * rad).toNumber();
            dc.setFill(Graphics.createColor((200 * a).toNumber(), 18, 24, 38));
            dc.fillCircle(bx, by, 24);
            dc.setPenWidth(2);
            dc.setColor(colors[i], Graphics.COLOR_TRANSPARENT);
            dc.drawCircle(bx, by, 23);
            dc.fillCircle(bx, by, 8);
        }
        dc.setAntiAlias(false);

        var pSize = (78.0 * a).toNumber();
        if (pSize > 8) {
            dc.drawScaledBitmap(cx.toNumber() - pSize / 2, (h * 0.67).toNumber() - pSize / 2,
                                pSize, pSize, mPortrait as Graphics.BufferedBitmap);
            dc.drawBitmap(cx.toNumber() - 140, (h * 0.78).toNumber(), mCaptionBuf as Graphics.BufferedBitmap);
        }
    }
}
