import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

class SceneHighland {
    private var mW as Number;
    private var mH as Number;
    private var mSky as Graphics.BufferedBitmap?;
    private var mSun as Graphics.BufferedBitmap?;
    private var mLayers as Array<Graphics.BufferedBitmap?> = [null, null, null, null, null] as Array<Graphics.BufferedBitmap?>;
    private var mCar as Array<Graphics.BufferedBitmap?> = [null, null, null, null, null, null, null, null] as Array<Graphics.BufferedBitmap?>;
    private var mXf as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mOpts as Dictionary;

    private var mTime as Float = 0.0;
    private var mTrackAng as Float = 0.45;
    private var mCamMode as Number = 0;
    private var mModeBlend as Float = 0.0;
    private var mExplodeT as Float = 0.0;
    private var mSteerOff as Float = 0.0;

    function initialize(w as Number, h as Number) {
        mW = w;
        mH = h;
        mOpts = {:transform => mXf, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    function load() as Void {
        mSky = M2Util.loadBuf(Rez.Drawables.SkyHighland, 1, 128);
        mSun = M2Util.loadBuf(Rez.Drawables.AddSun96, 96, 96);
        mLayers[0] = M2Util.loadBuf(Rez.Drawables.StackH0, 160, 160);
        mLayers[1] = M2Util.loadBuf(Rez.Drawables.StackH1, 160, 160);
        mLayers[2] = M2Util.loadBuf(Rez.Drawables.StackH2, 160, 160);
        mLayers[3] = M2Util.loadBuf(Rez.Drawables.StackH3, 160, 160);
        mLayers[4] = M2Util.loadBuf(Rez.Drawables.StackH4, 160, 160);
        var carRes = [
            Rez.Drawables.CarS0, Rez.Drawables.CarS1, Rez.Drawables.CarS2, Rez.Drawables.CarS3,
            Rez.Drawables.CarS4, Rez.Drawables.CarS5, Rez.Drawables.CarS6, Rez.Drawables.CarS7
        ] as Array<ResourceId>;
        for (var i = 0; i < 8; i++) {
            mCar[i] = M2Util.loadBuf(carRes[i], 48, 48);
        }
    }

    function unload() as Void {
        mSky = null;
        mSun = null;
        for (var i = 0; i < 5; i++) { mLayers[i] = null; }
        for (var i = 0; i < 8; i++) { mCar[i] = null; }
    }

    function onSteer(dir as Float) as Void {
        mSteerOff += dir * 3.5;
        if (mSteerOff < -6.0) { mSteerOff = -6.0; }
        if (mSteerOff > 6.0) { mSteerOff = 6.0; }
    }

    function onAction() as Void {
        mCamMode = (mCamMode + 1) % 3;
    }

    function update(dt as Float) as Void {
        mTime += dt;
        mTrackAng -= 0.72 * dt;
        mSteerOff *= 0.94;
        var tgtOverview = mCamMode == 1 ? 1.0 : 0.0;
        var tgtExplode = mCamMode == 2 ? 1.0 : 0.0;
        var k = dt * 5.0;
        if (k > 1.0) { k = 1.0; }
        mModeBlend += (tgtOverview - mModeBlend) * k;
        mExplodeT += (tgtExplode - mExplodeT) * k;
    }

    function draw(dc as Graphics.Dc) as Void {
        if (mLayers[0] == null) { return; }
        var w = mW;
        var h = mH;
        var cx = w * 0.5;
        var horI = (h * (0.24 - mModeBlend * 0.14)).toNumber();

        dc.drawScaledBitmap(0, 0, w, horI + 10, mSky as Graphics.BufferedBitmap);
        dc.setColor(STACK_SEA_COLOR, STACK_SEA_COLOR);
        dc.fillRectangle(0, horI, w, h - horI);

        dc.setColor(0x3696C8, Graphics.COLOR_TRANSPARENT);
        var wShift = (mTime * 28.0).toNumber();
        for (var s = 0; s < 7; s++) {
            var wy = horI + 18 + s * 46;
            var wx = ((s * 97 + wShift) % (w + 60)) - 30;
            dc.fillRectangle(wx, wy, 36 + (s & 1) * 20, 2);
        }

        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap((cx + 70.0).toNumber() - 48, horI - 56, mSun as Graphics.BufferedBitmap);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);

        var rx = 49.0 + mSteerOff;
        var ry = 41.0 + mSteerOff * 0.8;
        var carU = 80.0 + Math.cos(mTrackAng).toFloat() * rx;
        var carV = 80.0 + Math.sin(mTrackAng).toFloat() * ry;
        var tanX = Math.sin(mTrackAng).toFloat() * rx;
        var tanY = -Math.cos(mTrackAng).toFloat() * ry;
        var carHeading = Math.atan2(tanY, tanX).toFloat();

        var camYaw = (carHeading + 1.5707963) * (1.0 - mModeBlend) + (mTime * 0.35) * mModeBlend;
        var anchorU = carU * (1.0 - mModeBlend) + 80.0 * mModeBlend;
        var anchorV = carV * (1.0 - mModeBlend) + 80.0 * mModeBlend;
        var screenAnchorY = h * (0.68 - mModeBlend * 0.11);
        var worldScale = 3.15 - mModeBlend * 0.85;
        var squashY = 0.54 + mModeBlend * 0.16;
        var stepY = (11.0 - mModeBlend * 2.5) + mExplodeT * 14.0;

        var cR = Math.cos(-camYaw).toFloat() * worldScale;
        var sR = Math.sin(-camYaw).toFloat() * worldScale;
        var a = cR;
        var b = -sR;
        var c = sR * squashY;
        var d = cR * squashY;

        var shades = [0xD6E0E6, 0xE2E8EC, 0xEEF0F2, 0xF8F8F8, 0xFFFFFF] as Array<Number>;
        var xf = mXf;
        var opts = mOpts;

        for (var li = 0; li < 2; li++) {
            var bmp = mLayers[li];
            if (bmp == null) { continue; }
            var ly = screenAnchorY - li * stepY;
            opts[:tintColor] = shades[li];
            xf.setMatrix([a, b, cx - a * anchorU - b * anchorV, c, d, ly - c * anchorU - d * anchorV]);
            dc.drawBitmap2(0, 0, bmp, opts);
        }

        var carScreenX = cx + a * (carU - anchorU) + b * (carV - anchorV);
        var carScreenY = screenAnchorY + c * (carU - anchorU) + d * (carV - anchorV) - 3.0;
        var relCarYaw = (carHeading + 1.5707963) - camYaw;
        var carScale = (1.15 - mModeBlend * 0.30);
        var cA = Math.cos(relCarYaw).toFloat() * carScale;
        var sA = Math.sin(relCarYaw).toFloat() * carScale;
        var carSliceDy = (2.2 - mModeBlend * 0.5) + mExplodeT * 3.0;
        var carShades = [0x9696A8, 0xACACBA, 0xC2C2CE, 0xD4D4DE, 0xE4E4EC, 0xF0F0F5, 0xF8F8FA, 0xFFFFFF] as Array<Number>;
        for (var cs = 0; cs < 8; cs++) {
            var cb = mCar[cs];
            if (cb == null) { continue; }
            var csy = carScreenY - cs * carSliceDy;
            opts[:tintColor] = carShades[cs];
            xf.setMatrix([cA, -sA, carScreenX - (cA - sA) * 24.0,
                          sA * squashY, cA * squashY, csy - (sA + cA) * squashY * 24.0]);
            dc.drawBitmap2(0, 0, cb, opts);
        }

        for (var li = 2; li < 5; li++) {
            var bmp = mLayers[li];
            if (bmp == null) { continue; }
            var ly = screenAnchorY - li * stepY;
            opts[:tintColor] = shades[li];
            xf.setMatrix([a, b, cx - a * anchorU - b * anchorV, c, d, ly - c * anchorU - d * anchorV]);
            dc.drawBitmap2(0, 0, bmp, opts);
        }
    }
}
