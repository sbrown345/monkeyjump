import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

class SceneDragon {
    private var mW as Number;
    private var mH as Number;
    private var mBg as Graphics.BufferedBitmap?;
    private var mTorso as Graphics.BufferedBitmap?;
    private var mWing as Graphics.BufferedBitmap?;
    private var mHead as Graphics.BufferedBitmap?;
    private var mJaw as Graphics.BufferedBitmap?;
    private var mSeg as Graphics.BufferedBitmap?;
    private var mWarm as Graphics.BufferedBitmap?;
    private var mFire as Graphics.BufferedBitmap?;
    private var mXf as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mOpts as Dictionary;

    private var mTime as Float = 0.0;
    private var mLean as Float = 0.0;
    private var mBreath as Float = 0.0;

    function initialize(w as Number, h as Number) {
        mW = w;
        mH = h;
        mOpts = {:transform => mXf, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    function load() as Void {
        mBg = M2Util.loadBuf(Rez.Drawables.DragonBg, 233, 233);
        mTorso = M2Util.loadBuf(Rez.Drawables.DrgTorso, 64, 64);
        mWing = M2Util.loadBuf(Rez.Drawables.DrgWing, 64, 64);
        mHead = M2Util.loadBuf(Rez.Drawables.DrgHead, 64, 48);
        mJaw = M2Util.loadBuf(Rez.Drawables.DrgJaw, 48, 28);
        mSeg = M2Util.loadBuf(Rez.Drawables.DrgSeg, 36, 36);
        mWarm = M2Util.loadBuf(Rez.Drawables.AddWarm80, 80, 80);
        mFire = M2Util.loadBuf(Rez.Drawables.AddFire96, 96, 96);
    }

    function unload() as Void {
        mBg = null;
        mTorso = null;
        mWing = null;
        mHead = null;
        mJaw = null;
        mSeg = null;
        mWarm = null;
        mFire = null;
    }

    function onSteer(dir as Float) as Void {
        mLean += dir * 24.0;
        if (mLean < -46.0) { mLean = -46.0; }
        if (mLean > 46.0) { mLean = 46.0; }
    }

    function onAction() as Void {
        mBreath = 1.0;
    }

    function update(dt as Float) as Void {
        mTime += dt;
        mLean *= 0.96;
        if (mBreath > 0.0) {
            mBreath -= dt * 0.72;
            if (mBreath < 0.0) { mBreath = 0.0; }
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        var bg = mBg;
        var torso = mTorso;
        var wing = mWing;
        var head = mHead;
        var jaw = mJaw;
        var seg = mSeg;
        if (bg == null || torso == null || wing == null || head == null || jaw == null || seg == null) { return; }
        var w = mW;
        var h = mH;
        var shakeX = mBreath > 0.1 ? Math.sin(mTime * 48.0).toFloat() * 5.0 * mBreath : 0.0;
        var shakeY = mBreath > 0.1 ? Math.cos(mTime * 56.0).toFloat() * 4.0 * mBreath : 0.0;

        dc.drawScaledBitmap((-12.0 + shakeX).toNumber(), (-12.0 + shakeY).toNumber(), w + 24, h + 24, bg);

        var cx = w * 0.5 + mLean + shakeX + Math.sin(mTime * 1.4).toFloat() * 14.0;
        var cy = h * 0.54 + shakeY + Math.sin(mTime * 2.6).toFloat() * 10.0;
        var xf = mXf;
        var opts = mOpts;

        for (var t = 0; t < 3; t++) {
            var tx = cx + Math.sin(mTime * 2.2 - t * 0.85).toFloat() * (28.0 + t * 18.0);
            var ty = cy + 48.0 + t * 28.0;
            var ts = 1.65 - t * 0.22;
            xf.setMatrix([ts, 0.0, tx - ts * 18.0, 0.0, ts, ty - ts * 18.0]);
            dc.drawBitmap2(0, 0, seg, opts);
        }

        var flap = Math.sin(mTime * 3.8).toFloat();
        var wAng = -0.35 + flap * 0.42;
        var wShear = flap * 0.34;
        var wSc = 2.45;
        var cw = Math.cos(wAng).toFloat() * wSc;
        var sw = Math.sin(wAng).toFloat() * wSc;

        xf.setMatrix([cw, -sw + wShear, cx + 22.0 - (-sw + wShear) * 32.0,
                      sw, cw, cy - 18.0 - cw * 32.0]);
        dc.drawBitmap2(0, 0, wing, opts);

        xf.setMatrix([-cw, sw - wShear, cx - 22.0 - (sw - wShear) * 32.0,
                      sw, cw, cy - 18.0 - cw * 32.0]);
        dc.drawBitmap2(0, 0, wing, opts);

        var torsoSc = 2.2;
        xf.setMatrix([torsoSc, 0.0, cx - torsoSc * 32.0, 0.0, torsoSc, cy - torsoSc * 32.0]);
        dc.drawBitmap2(0, 0, torso, opts);

        var neckX = cx + Math.sin(mTime * 2.1).toFloat() * 12.0;
        var neckY = cy - 58.0;
        xf.setMatrix([1.7, 0.0, neckX - 30.6, 0.0, 1.7, neckY - 30.6]);
        dc.drawBitmap2(0, 0, seg, opts);

        var headX = cx + Math.sin(mTime * 2.1 + 0.5).toFloat() * 18.0;
        var headY = cy - 96.0 + Math.cos(mTime * 2.6).toFloat() * 6.0;
        var jawWave = Math.sin(mTime * 1.9).toFloat();
        if (jawWave < 0.0) { jawWave = -jawWave; }
        var jawDrop = 14.0 + mBreath * 22.0 + jawWave * 6.0;
        var jSc = 1.95;
        xf.setMatrix([jSc, 0.0, headX - jSc * 24.0, 0.0, jSc, headY + jawDrop - jSc * 14.0]);
        dc.drawBitmap2(0, 0, jaw, opts);

        var hTilt = Math.sin(mTime * 1.8).toFloat() * 0.14;
        var hSc = 2.15;
        var ch = Math.cos(hTilt).toFloat() * hSc;
        var sh = Math.sin(hTilt).toFloat() * hSc;
        xf.setMatrix([ch, -sh, headX - ch * 32.0 + sh * 24.0,
                      sh, ch, headY - sh * 32.0 - ch * 24.0]);
        dc.drawBitmap2(0, 0, head, opts);

        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(cx.toNumber() - 40, (cy + 4.0).toNumber() - 40, mWarm as Graphics.BufferedBitmap);
        if (mBreath > 0.05) {
            for (var b = 0; b < 3; b++) {
                var bt = (1.0 - mBreath) + b * 0.22;
                var bx = (headX + Math.sin(mTime * 9.0 + b).toFloat() * 16.0).toNumber();
                var by = (headY + 34.0 + bt * 155.0).toNumber();
                dc.drawBitmap(bx - 48, by - 48, mFire as Graphics.BufferedBitmap);
            }
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }
}
