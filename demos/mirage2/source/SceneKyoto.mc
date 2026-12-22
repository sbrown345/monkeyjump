import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const WATER_BESIDE_REFLECTION = 0x264866;

class SceneKyoto {
    private var mW as Number;
    private var mH as Number;
    private var mTop as Graphics.BufferedBitmap?;
    private var mBoat as Graphics.BufferedBitmap?;
    private var mWarm as Graphics.BufferedBitmap?;
    private var mXf as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mRefOpts as Dictionary;
    private var mBoatOpts as Dictionary;

    private var mTime as Float = 0.0;
    private var mBoatX as Float = 0.5;
    private var mBoatDir as Float = 1.0;
    private var mRippleBoost as Float = 0.0;
    private var mManualHold as Float = 0.0;

    function initialize(w as Number, h as Number) {
        mW = w;
        mH = h;
        mRefOpts = {:transform => mXf, :tintColor => 0x80AAC8, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        mBoatOpts = {:transform => mXf, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    function load() as Void {
        mTop = M2Util.loadBuf(Rez.Drawables.KyotoTop, 233, 136);
        mBoat = M2Util.loadBuf(Rez.Drawables.KyotoBoat, 64, 40);
        mWarm = M2Util.loadBuf(Rez.Drawables.AddWarm80, 80, 80);
    }

    function unload() as Void {
        mTop = null;
        mBoat = null;
        mWarm = null;
    }

    function onSteer(dir as Float) as Void {
        mManualHold = 3.0;
        mBoatDir = dir >= 0.0 ? 1.0 : -1.0;
        mBoatX += dir * 0.14;
        if (mBoatX < 0.20) { mBoatX = 0.20; }
        if (mBoatX > 0.80) { mBoatX = 0.80; }
    }

    function onAction() as Void {
        mRippleBoost = 1.0;
    }

    function update(dt as Float) as Void {
        mTime += dt;
        if (mManualHold > 0.0) {
            mManualHold -= dt;
        } else {
            var next = 0.5 + Math.sin(mTime * 0.42).toFloat() * 0.28;
            mBoatDir = next >= mBoatX ? 1.0 : -1.0;
            mBoatX = next;
        }
        if (mRippleBoost > 0.0) {
            mRippleBoost -= dt * 0.9;
            if (mRippleBoost < 0.0) { mRippleBoost = 0.0; }
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        var top = mTop;
        var boat = mBoat;
        if (top == null || boat == null) { return; }
        var w = mW;
        var h = mH;
        var waterY = (h * 0.56).toNumber();
        var topScaleX = w / 233.0;
        var topScaleY = waterY / 136.0;

        dc.drawScaledBitmap(0, 0, w, waterY, top);

        var bx = mBoatX * w;
        var by = waterY - 22.0 + Math.sin(mTime * 2.4).toFloat() * 2.5;
        var bScale = 1.55;
        var bsx = bScale * mBoatDir;
        mXf.setMatrix([bsx, 0.0, bx - bsx * 32.0, 0.0, bScale, by - bScale * 20.0]);
        dc.drawBitmap2(0, 0, boat, mBoatOpts);

        var lanX = bx + mBoatDir * 28.0;
        var lanY = by - 4.0;
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(lanX.toNumber() - 40, lanY.toNumber() - 40, mWarm as Graphics.BufferedBitmap);
        dc.drawBitmap((w * 0.35).toNumber() - 40, (waterY * 0.68).toNumber() - 40, mWarm as Graphics.BufferedBitmap);
        dc.drawBitmap((w * 0.65).toNumber() - 40, (waterY * 0.68).toNumber() - 40, mWarm as Graphics.BufferedBitmap);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);

        dc.setColor(WATER_BESIDE_REFLECTION, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, waterY, w, h - waterY);

        var strips = 10;
        var refH = h - waterY;
        var amp = 4.5 + mRippleBoost * 9.0;
        var xf = mXf;
        var rOpts = mRefOpts;
        for (var i = 0; i < strips; i++) {
            var y0 = waterY + (refH * i) / strips;
            var y1 = waterY + (refH * (i + 1)) / strips;
            var depth = (i + 0.5) / strips.toFloat();
            var wave = Math.sin(mTime * 3.8 + i * 0.95).toFloat() * amp * (0.4 + depth);
            var shear = Math.cos(mTime * 3.8 + i * 0.95).toFloat() * 0.06 * (1.0 + mRippleBoost);
            rOpts[:tintColor] = M2Util.lerpColor(0x8BB2CE, 0x264866, depth);
            dc.setClip(0, y0, w, y1 - y0);
            xf.setMatrix([topScaleX, shear, wave, 0.0, -topScaleY * 0.88, waterY + topScaleY * 0.88 * 136.0]);
            dc.drawBitmap2(0, 0, top, rOpts);
            if (i < 4) {
                var rby = waterY + (waterY - by) * 0.85;
                xf.setMatrix([bsx, shear, bx + wave * 1.2 - bsx * 32.0, 0.0, -bScale * 0.85, rby + bScale * 0.85 * 20.0]);
                dc.drawBitmap2(0, 0, boat, rOpts);
            }
        }
        dc.clearClip();

        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        var refLanX = (lanX + Math.sin(mTime * 4.2).toFloat() * 7.0).toNumber();
        dc.drawBitmap(refLanX - 40, waterY + 28 - 40, mWarm as Graphics.BufferedBitmap);
        for (var f = 0; f < 4; f++) {
            var fx = (w * (0.22 + f * 0.19) + Math.sin(mTime * (1.3 + f * 0.3) + f * 2.0).toFloat() * 24.0).toNumber();
            var fy = (waterY - 54 + Math.cos(mTime * (1.7 + f * 0.25) + f).toFloat() * 34.0).toNumber();
            dc.setColor(0xFFE6A0, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(fx, fy, 2);
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);

        dc.setColor(0xFFB8D2, Graphics.COLOR_TRANSPARENT);
        var pPhase = mTime * 55.0;
        for (var p = 0; p < 7; p++) {
            var px = (((p * 73 + pPhase * 0.7).toNumber() % w) + Math.sin(mTime * 2.5 + p).toFloat() * 14.0).toNumber();
            var py = ((p * 61 + pPhase).toNumber()) % (h - 20);
            dc.fillRectangle(px, py, 4, 2);
        }
    }
}
