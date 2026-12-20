import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

class SceneLoom {
    private var mW as Number;
    private var mH as Number;
    private var mCavern as Graphics.BufferedBitmap?;
    private var mMask as Graphics.BufferedBitmap?;
    private var mWarm as Graphics.BufferedBitmap?;
    private var mCyan as Graphics.BufferedBitmap?;
    private var mPal as Array<Number> = new Array<Number>[32];
    private var mWaterPal as Array<Array<Number>>;
    private var mPoolPal as Array<Array<Number>>;
    private var mFirePal as Array<Number> = [0xB84214, 0xE87822, 0xFFB842, 0xFFF098] as Array<Number>;
    private var mTheme as Number = 0;
    private var mTime as Float = 0.0;
    private var mTorchX as Float = 0.5;
    private var mManualHold as Float = 0.0;

    function initialize(w as Number, h as Number) {
        mW = w;
        mH = h;
        mWaterPal = [
            [0x123C74, 0x1A549C, 0x2472C4, 0x3A98E4, 0x66C0FA, 0xA8E2FF, 0xE6F8FF, 0x4EAEE8] as Array<Number>,
            [0x6A180C, 0x9C2810, 0xCC4216, 0xF0681C, 0xFF9828, 0xFFCE54, 0xFFF2AA, 0xE45418] as Array<Number>,
            [0x0E4A36, 0x166A4E, 0x22926C, 0x38BA8A, 0x64E2B0, 0xA6FAD6, 0xE4FFF4, 0x48CC9A] as Array<Number>
        ] as Array<Array<Number>>;
        mPoolPal = [
            [0x0E2A56, 0x16407C, 0x205CA4, 0x307EC8, 0x4CA2E4, 0x2268B2] as Array<Number>,
            [0x4A120A, 0x701E0E, 0x9E3214, 0xC8521A, 0xEA7C24, 0x922A12] as Array<Number>,
            [0x0A3428, 0x124E3C, 0x1C7258, 0x2C9A78, 0x44C498, 0x207E62] as Array<Number>
        ] as Array<Array<Number>>;
    }

    function load() as Void {
        var initPal = [
            0x0C1220, 0x141E32, 0x1E2A44, 0x2A3854, 0x3A4A68, 0x4E5E7C, 0x6A7A96, 0x8A98B0,
            0x16382E, 0x225442, 0x347458, 0x4E9670,
            0x123C74, 0x1A549C, 0x2472C4, 0x3A98E4, 0x66C0FA, 0xA8E2FF, 0xE6F8FF, 0x4EAEE8,
            0x0E2A56, 0x16407C, 0x205CA4, 0x307EC8, 0x4CA2E4, 0x2268B2,
            0xB84214, 0xE87822, 0xFFB842, 0xFFF098,
            0x785C24, 0xD8AA4A
        ] as Array<Number>;
        for (var i = 0; i < 32; i++) { mPal[i] = initPal[i]; }
        var bmp = Application.loadResource(Rez.Drawables.LoomCavern) as WatchUi.BitmapResource;
        var buf = Graphics.createBufferedBitmap({:width => 116, :height => 116, :palette => initPal}).get() as Graphics.BufferedBitmap;
        buf.getDc().drawBitmap(0, 0, bmp);
        mCavern = buf;
        mMask = M2Util.loadBuf(Rez.Drawables.LanternMask, 116, 116);
        mWarm = M2Util.loadBuf(Rez.Drawables.AddWarm80, 80, 80);
        mCyan = M2Util.loadBuf(Rez.Drawables.AddCyan80, 80, 80);
    }

    function unload() as Void {
        mCavern = null;
        mMask = null;
        mWarm = null;
        mCyan = null;
    }

    function onSteer(dir as Float) as Void {
        mManualHold = 3.0;
        mTorchX += dir * 0.14;
        if (mTorchX < 0.18) { mTorchX = 0.18; }
        if (mTorchX > 0.82) { mTorchX = 0.82; }
    }

    function onAction() as Void {
        mTheme = (mTheme + 1) % 3;
    }

    function update(dt as Float) as Void {
        mTime += dt;
        if (mManualHold > 0.0) {
            mManualHold -= dt;
        } else {
            mTorchX = 0.5 + Math.sin(mTime * 0.75).toFloat() * 0.28;
        }
        var pal = mPal;
        var wShift = (mTime * 11.0).toNumber();
        var pShift = (mTime * 6.5).toNumber();
        var fShift = (mTime * 9.0).toNumber();
        var wSrc = mWaterPal[mTheme];
        var pSrc = mPoolPal[mTheme];
        for (var i = 0; i < 8; i++) {
            pal[12 + i] = wSrc[(i - (wShift & 7) + 8) & 7];
        }
        for (var i = 0; i < 6; i++) {
            pal[20 + i] = pSrc[(i - (pShift % 6) + 6) % 6];
        }
        for (var i = 0; i < 4; i++) {
            pal[26 + i] = mFirePal[(i + fShift) & 3];
        }
        var runePulse = 0.5 + Math.sin(mTime * 3.2).toFloat() * 0.5;
        pal[30] = M2Util.lerpColor(0x523C16, 0xD8A438, runePulse);
        pal[31] = M2Util.lerpColor(0xA67C28, 0xFFF29C, runePulse);
    }

    function draw(dc as Graphics.Dc) as Void {
        var cav = mCavern;
        if (cav == null) { return; }
        var w = mW;
        var h = mH;
        cav.setPalette(mPal);
        dc.drawScaledBitmap(0, 0, w, h, cav);

        var tx = (mTorchX * w).toNumber();
        var ty = (h * 0.56 + Math.cos(mTime * 1.4).toFloat() * 24.0).toNumber();
        var mSize = (w * 1.75).toNumber();
        dc.drawScaledBitmap(tx - mSize / 2, ty - mSize / 2, mSize, mSize, mMask as Graphics.BufferedBitmap);

        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        var glow = mTheme == 2 ? (mCyan as Graphics.BufferedBitmap) : (mWarm as Graphics.BufferedBitmap);
        dc.drawBitmap(tx - 40, ty - 40, glow);
        dc.drawBitmap((w * 0.24).toNumber() - 40, (h * 0.58).toNumber() - 40, mWarm as Graphics.BufferedBitmap);
        dc.drawBitmap((w * 0.76).toNumber() - 40, (h * 0.58).toNumber() - 40, mWarm as Graphics.BufferedBitmap);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }
}
