import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

class SceneOutrun {
    private var mW as Number;
    private var mH as Number;
    private var mSky as Graphics.BufferedBitmap?;
    private var mPalm as Graphics.BufferedBitmap?;
    private var mRedGlow as Graphics.BufferedBitmap?;
    private var mFireGlow as Graphics.BufferedBitmap?;
    private var mCar as Array<Graphics.BufferedBitmap?> = [null, null, null, null, null, null] as Array<Graphics.BufferedBitmap?>;
    private var mXf as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mOpts as Dictionary;
    private var mQuad as Array<[Numeric, Numeric]> = [[0, 0], [0, 0], [0, 0], [0, 0]] as Array<[Numeric, Numeric]>;

    private var mTime as Float = 0.0;
    private var mPosZ as Float = 0.0;
    private var mSteer as Float = 0.0;
    private var mSteerHold as Float = 0.0;
    private var mPlayerX as Float = 0.0;
    private var mTurbo as Float = 0.0;

    function initialize(w as Number, h as Number) {
        mW = w;
        mH = h;
        mOpts = {:transform => mXf, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    function load() as Void {
        mSky = M2Util.loadBuf(Rez.Drawables.OutrunSky, 233, 120);
        mPalm = M2Util.loadBuf(Rez.Drawables.OutrunPalm, 64, 64);
        mRedGlow = M2Util.loadBuf(Rez.Drawables.AddRed64, 64, 64);
        mFireGlow = M2Util.loadBuf(Rez.Drawables.AddFire96, 96, 96);
        var res = [
            Rez.Drawables.CarS0, Rez.Drawables.CarS1, Rez.Drawables.CarS2,
            Rez.Drawables.CarS3, Rez.Drawables.CarS4, Rez.Drawables.CarS5
        ] as Array<ResourceId>;
        for (var i = 0; i < 6; i++) {
            mCar[i] = M2Util.loadBuf(res[i], 48, 48);
        }
    }

    function unload() as Void {
        mSky = null;
        mPalm = null;
        mRedGlow = null;
        mFireGlow = null;
        for (var i = 0; i < 6; i++) { mCar[i] = null; }
    }

    function onSteer(dir as Float) as Void {
        mSteer = dir;
        mSteerHold = 0.7;
    }

    function onAction() as Void {
        mTurbo = 1.0;
    }

    function update(dt as Float) as Void {
        mTime += dt;
        if (mSteerHold > 0.0) {
            mSteerHold -= dt;
            if (mSteerHold <= 0.0) { mSteer = 0.0; }
        }
        if (mTurbo > 0.0) {
            mTurbo -= dt * 0.7;
            if (mTurbo < 0.0) { mTurbo = 0.0; }
        }
        var speed = 14.0 + mTurbo * 14.0;
        mPosZ += speed * dt;
        var tgtX = mSteerHold > 0.0 ? mPlayerX + mSteer * dt * 1.4 : Math.sin(mPosZ * 0.14).toFloat() * 0.42;
        if (tgtX < -0.68) { tgtX = -0.68; }
        if (tgtX > 0.68) { tgtX = 0.68; }
        mPlayerX += (tgtX - mPlayerX) * (dt * 6.0 > 1.0 ? 1.0 : dt * 6.0);
    }

    function draw(dc as Graphics.Dc) as Void {
        var sky = mSky;
        var palm = mPalm;
        if (sky == null || palm == null) { return; }
        var w = mW;
        var h = mH;
        var cx = w * 0.5;
        var curve = Math.sin(mPosZ * 0.08).toFloat() * 1.45;
        var hill = Math.sin(mPosZ * 0.11 + 1.0).toFloat() * 34.0;
        var horY = h * 0.44 + hill;
        var horI = horY.toNumber();

        var skyOff = (-curve * 22.0).toNumber();
        dc.drawScaledBitmap(skyOff - 32, 0, w + 64, horI + 24, sky);
        dc.setColor(0x281B46, 0x281B46);
        dc.fillRectangle(0, horI, w, h - horI);

        var segs = 11;
        var baseSeg = mPosZ.toNumber();
        var frac = mPosZ - baseSeg;
        var prevX = 0.0;
        var prevY = 0.0;
        var prevW = 0.0;
        var prevValid = false;
        var q = mQuad;
        var q0 = q[0];
        var q1 = q[1];
        var q2 = q[2];
        var q3 = q[3];

        dc.setAntiAlias(true);
        for (var i = segs; i >= 0; i--) {
            var z = i.toFloat() * 1.35 + (1.0 - frac) * 1.35;
            if (z < 0.35) { z = 0.35; }
            var scale = 1.15 / z;
            var worldCurve = curve * z * z * 0.065;
            var zNorm = z / 16.0;
            if (zNorm > 1.0) { zNorm = 1.0; }
            var worldHill = Math.sin((mPosZ + z) * 0.14).toFloat() * 12.0 * (1.0 - zNorm);
            var sx = cx + (worldCurve - mPlayerX * 1.4) * scale * w * 0.45;
            var sy = horY + (1.0 / (z * 0.14 + 0.18)) * (h * 0.14) + worldHill;
            var rw = w * 0.72 * scale;
            if (sy > h + 20.0) { sy = h + 20.0; }

            if (prevValid && sy > prevY) {
                var band = (baseSeg + i) & 1;
                var grassCol = band == 0 ? 0x2D1A4C : 0x3A215E;
                var curbCol = band == 0 ? 0xEE3C58 : 0xF5EFE6;
                var roadCol = band == 0 ? 0x242236 : 0x2C2A42;
                var py0 = prevY.toNumber();
                var py1 = sy.toNumber() + 1;

                dc.setColor(grassCol, grassCol);
                dc.fillRectangle(0, py0, w, py1 - py0 + 1);

                var c0 = prevW * 1.18;
                var c1 = rw * 1.18;
                q0[0] = (prevX - c0).toNumber(); q0[1] = py0;
                q1[0] = (prevX + c0).toNumber(); q1[1] = py0;
                q2[0] = (sx + c1).toNumber(); q2[1] = py1;
                q3[0] = (sx - c1).toNumber(); q3[1] = py1;
                dc.setColor(curbCol, curbCol);
                dc.fillPolygon(q);

                q0[0] = (prevX - prevW).toNumber();
                q1[0] = (prevX + prevW).toNumber();
                q2[0] = (sx + rw).toNumber();
                q3[0] = (sx - rw).toNumber();
                dc.setColor(roadCol, roadCol);
                dc.fillPolygon(q);

                if (band == 0) {
                    var dw0 = prevW * 0.05;
                    var dw1 = rw * 0.05;
                    q0[0] = (prevX - dw0).toNumber();
                    q1[0] = (prevX + dw0).toNumber();
                    q2[0] = (sx + dw1).toNumber();
                    q3[0] = (sx - dw1).toNumber();
                    dc.setColor(0x52D8FF, 0x52D8FF);
                    dc.fillPolygon(q);
                }

                if (((baseSeg + i) % 3) == 0 && scale > 0.09) {
                    var pSc = scale * 3.1;
                    if (pSc > 2.6) { pSc = 2.6; }
                    var fog = z / 18.0;
                    if (fog > 0.65) { fog = 0.65; }
                    mOpts[:tintColor] = M2Util.lerpColor(0xFFFFFF, 0x9C6CB0, fog);
                    var side = (((baseSeg + i) / 3) & 1) == 0 ? -1.0 : 1.0;
                    var px = sx + side * (rw * 1.48);
                    mXf.setMatrix([pSc, 0.0, px - pSc * 32.0, 0.0, pSc, sy - pSc * 58.0]);
                    dc.drawBitmap2(0, 0, palm, mOpts);
                }
            }
            prevX = sx;
            prevY = sy;
            prevW = rw;
            prevValid = true;
        }
        dc.setAntiAlias(false);

        var carX = cx + mPlayerX * 68.0;
        var carY = h * 0.78 + Math.sin(mPosZ * 3.5).toFloat() * 1.8;
        var carYaw = (curve * 0.16 - mPlayerX * 0.25);
        var cScale = 2.35;
        var cA = Math.cos(carYaw).toFloat() * cScale;
        var sA = Math.sin(carYaw).toFloat() * cScale;
        var shades = [0x928CA8, 0xAAA4BE, 0xC4BED6, 0xDCD6E8, 0xF0ECF8, 0xFFFFFF] as Array<Number>;
        for (var s = 0; s < 6; s++) {
            var cb = mCar[s];
            if (cb == null) { continue; }
            var sy = carY - s * 3.8;
            mOpts[:tintColor] = shades[s];
            mXf.setMatrix([cA, -sA, carX - (cA - sA) * 24.0,
                           sA * 0.56, cA * 0.56, sy - (sA + cA) * 0.56 * 24.0]);
            dc.drawBitmap2(0, 0, cb, mOpts);
        }

        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap((carX - 24.0).toNumber() - 32, (carY + 4.0).toNumber() - 32, mRedGlow as Graphics.BufferedBitmap);
        dc.drawBitmap((carX + 24.0).toNumber() - 32, (carY + 4.0).toNumber() - 32, mRedGlow as Graphics.BufferedBitmap);
        if (mTurbo > 0.05) {
            dc.drawBitmap(carX.toNumber() - 48, (carY + 12.0).toNumber() - 48, mFireGlow as Graphics.BufferedBitmap);
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }
}
