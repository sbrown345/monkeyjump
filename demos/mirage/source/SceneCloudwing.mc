import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

class SceneCloudwing {
    private var mW as Number;
    private var mH as Number;
    private var mMap as Graphics.BufferedBitmap?;
    private var mFine as Graphics.BufferedBitmap?;
    private var mPlane as Graphics.BufferedBitmap?;
    private var mPlaneBank as Graphics.BufferedBitmap?;
    private var mLighthouse as Graphics.BufferedBitmap?;
    private var mSky as Graphics.BufferedBitmap?;
    private var mSun as Graphics.BufferedBitmap?;
    private var mGlowWarm as Graphics.BufferedBitmap?;
    private var mCloudShadow as Graphics.BufferedBitmap?;
    private var mContactShadow as Graphics.BufferedBitmap?;
    private var mRing as Graphics.BufferedBitmap?;
    private var mMode7 as Mode7Plane?;
    private var mXf as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mSpriteOpts as Dictionary;
    private var mTintOpts as Dictionary;

    private var mTime as Float = 0.0;
    private var mYaw as Float = -0.55;
    private var mTurnVel as Float = 0.0;
    private var mBank as Float = 0.0;
    private var mCamX as Float = 96.0;
    private var mCamY as Float = 176.0;
    private var mBoost as Float = 0.0;
    private var mSteerInput as Float = 0.0;
    private var mSteerHold as Float = 0.0;
    private var mRingFlash as Float = 0.0;
    private var mRingX as Array<Float> = [128.0, 158.0, 104.0, 74.0] as Array<Float>;
    private var mRingY as Array<Float> = [126.0, 78.0, 62.0, 118.0] as Array<Float>;
    private var mRingAlt as Array<Float> = [12.0, 14.0, 12.0, 13.0] as Array<Float>;

    function initialize(w as Number, h as Number) {
        mW = w;
        mH = h;
        mSpriteOpts = {:transform => mXf, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        mTintOpts = {:transform => mXf, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    function load() as Void {
        mMap = MirageUtil.loadBuf(Rez.Drawables.CwMap, 224, 224);
        mFine = MirageUtil.loadBuf(Rez.Drawables.CwMapFine, 224 * FINE_TIMES, 224 * FINE_TIMES);
        mPlane = MirageUtil.loadBuf(Rez.Drawables.CwPlane, 64, 64);
        mPlaneBank = MirageUtil.loadBuf(Rez.Drawables.CwPlaneBank, 64, 64);
        mLighthouse = MirageUtil.loadBuf(Rez.Drawables.CwLighthouse, 64, 64);
        mSky = MirageUtil.loadBuf(Rez.Drawables.SkyCloudwing, 1, 128);
        mSun = MirageUtil.loadBuf(Rez.Drawables.GlowSun, 64, 64);
        mGlowWarm = MirageUtil.loadBuf(Rez.Drawables.GlowWarm, 64, 64);
        mCloudShadow = MirageUtil.loadBuf(Rez.Drawables.CloudShadow, 64, 64);
        mContactShadow = MirageUtil.loadBuf(Rez.Drawables.ContactShadow, 64, 32);
        mRing = MirageUtil.loadBuf(Rez.Drawables.SkyRing, 64, 64);
        var horY = (mH * 0.36).toNumber();
        mMode7 = new Mode7Plane(22, horY, mH, 0xD8EEFF, 0.52);
    }

    function unload() as Void {
        mMap = null;
        mFine = null;
        mPlane = null;
        mPlaneBank = null;
        mLighthouse = null;
        mSky = null;
        mSun = null;
        mGlowWarm = null;
        mCloudShadow = null;
        mContactShadow = null;
        mRing = null;
        mMode7 = null;
    }

    function onSteer(dir as Float) as Void {
        mSteerInput = dir;
        mSteerHold = 0.75;
    }

    function onAction() as Void {
        mBoost = 1.0;
    }

    function update(dt as Float) as Void {
        mTime += dt;
        if (mSteerHold > 0.0) {
            mSteerHold -= dt;
            if (mSteerHold <= 0.0) { mSteerInput = 0.0; }
        }
        if (mBoost > 0.0) {
            mBoost -= dt * 0.65;
            if (mBoost < 0.0) { mBoost = 0.0; }
        }
        if (mRingFlash > 0.0) {
            mRingFlash -= dt * 2.2;
            if (mRingFlash < 0.0) { mRingFlash = 0.0; }
        }

        var targetTurn = mSteerInput * 1.15;
        if (mSteerHold <= 0.0) {
            var dx = 116.0 - mCamX;
            var dy = 110.0 - mCamY;
            var desired = Math.atan2(dy, dx).toFloat() + 0.65 + Math.sin(mTime * 0.45).toFloat() * 0.3;
            var diff = desired - mYaw;
            while (diff > 3.1415926) { diff -= 6.2831853; }
            while (diff < -3.1415926) { diff += 6.2831853; }
            targetTurn = diff * 0.82;
            if (targetTurn > 0.7) { targetTurn = 0.7; }
            if (targetTurn < -0.7) { targetTurn = -0.7; }
        }

        var k = dt * 4.5;
        if (k > 1.0) { k = 1.0; }
        mTurnVel += (targetTurn - mTurnVel) * k;
        mYaw += mTurnVel * dt;
        var targetBank = -mTurnVel * 0.24;
        mBank += (targetBank - mBank) * k;

        var speed = 20.0 + mBoost * 20.0;
        mCamX += Math.cos(mYaw).toFloat() * speed * dt;
        mCamY += Math.sin(mYaw).toFloat() * speed * dt;
        if (mCamX < 24.0) { mCamX = 24.0; }
        if (mCamX > 200.0) { mCamX = 200.0; }
        if (mCamY < 24.0) { mCamY = 24.0; }
        if (mCamY > 200.0) { mCamY = 200.0; }

        for (var i = 0; i < 4; i++) {
            var rx = mRingX[i] - mCamX;
            var ry = mRingY[i] - mCamY;
            if (rx * rx + ry * ry < 110.0) { mRingFlash = 0.85; }
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        var map = mMap;
        var mode7 = mMode7;
        if (map == null || mode7 == null) { return; }
        var w = mW;
        var h = mH;
        var cx = w * 0.5;
        var horY = h * 0.36;
        var horI = horY.toNumber();
        var focal = w * 0.78;
        var camH = 19.0 + Math.sin(mTime * 1.1).toFloat() * 1.6 - mBoost * 2.5;

        dc.drawScaledBitmap(0, 0, w, horI + 10, mSky as Graphics.BufferedBitmap);
        dc.setColor(CW_SEA_COLOR, CW_SEA_COLOR);
        dc.fillRectangle(0, horI, w, h - horI);

        var sunAngle = mYaw + 0.65;
        while (sunAngle > 3.1415926) { sunAngle -= 6.2831853; }
        while (sunAngle < -3.1415926) { sunAngle += 6.2831853; }
        var sunX = (cx - sunAngle * w * 0.42).toNumber();
        if (sunX > -90 && sunX < w + 90) {
            dc.drawScaledBitmap(sunX - 54, horI - 62, 108, 108, mSun as Graphics.BufferedBitmap);
        }

        mode7.draw(dc, map, mFine, w, horY, mCamX, mCamY, camH, mYaw, focal, 0.0);

        var sh1x = (cx + Math.sin(mTime * 0.37 - mYaw).toFloat() * w * 0.36).toNumber();
        var sh1y = (horY + h * 0.24 + Math.cos(mTime * 0.29).toFloat() * 28.0).toNumber();
        dc.drawScaledBitmap(sh1x - 68, sh1y - 26, 136, 52, mCloudShadow as Graphics.BufferedBitmap);
        var sh2x = (cx + Math.cos(mTime * 0.31 - mYaw * 1.2).toFloat() * w * 0.34).toNumber();
        var sh2y = (horY + h * 0.42 + Math.sin(mTime * 0.41).toFloat() * 26.0).toNumber();
        dc.drawScaledBitmap(sh2x - 84, sh2y - 32, 168, 64, mCloudShadow as Graphics.BufferedBitmap);

        var fwdX = Math.cos(mYaw).toFloat();
        var fwdY = Math.sin(mYaw).toFloat();
        var rightX = -fwdY;
        var rightY = fwdX;

        drawBillboard(dc, mLighthouse as Graphics.BufferedBitmap, 172.0, 53.0, 0.0, 34.0,
                      camH, fwdX, fwdY, rightX, rightY, cx, horY, focal, true);

        for (var i = 0; i < 4; i++) {
            drawBillboard(dc, mRing as Graphics.BufferedBitmap, mRingX[i], mRingY[i], mRingAlt[i], 16.0,
                          camH, fwdX, fwdY, rightX, rightY, cx, horY, focal, false);
        }

        var bob = Math.sin(mTime * 4.2).toFloat() * 5.0;
        var planeY = h * 0.68 + bob;
        var planeX = cx + mTurnVel * 24.0;
        var planeScale = 2.05 + mBoost * 0.16;

        var pshW = (92.0 * (1.0 - bob * 0.01)).toNumber();
        var pshH = (32.0 * (1.0 - bob * 0.01)).toNumber();
        dc.drawScaledBitmap(planeX.toNumber() - pshW / 2, (planeY + 62.0).toNumber() - pshH / 2,
                            pshW, pshH, mContactShadow as Graphics.BufferedBitmap);

        var useBank = mBank > 0.17 || mBank < -0.17;
        var pBmp = useBank ? (mPlaneBank as Graphics.BufferedBitmap) : (mPlane as Graphics.BufferedBitmap);
        var flipX = useBank && mBank < 0.0 ? -1.0 : 1.0;
        var roll = useBank ? mBank * 0.45 : mBank * 1.1;
        var c = Math.cos(roll).toFloat() * planeScale;
        var s = Math.sin(roll).toFloat() * planeScale;
        var ax = c * flipX;
        var bx = -s;
        var cy = s * flipX;
        var dy = c;
        mXf.setMatrix([ax, bx, planeX - ax * 32.0 - bx * 32.0, cy, dy, planeY - cy * 32.0 - dy * 32.0]);
        dc.drawBitmap2(0, 0, pBmp, mSpriteOpts);

        if (mBoost > 0.04 || mRingFlash > 0.04) {
            var gSize = (36.0 + mBoost * 42.0 + mRingFlash * 44.0).toNumber();
            dc.drawScaledBitmap(planeX.toNumber() - gSize / 2, (planeY + 26.0).toNumber() - gSize / 2,
                                gSize, gSize, mGlowWarm as Graphics.BufferedBitmap);
        }
    }

    private function drawBillboard(dc as Graphics.Dc, bmp as Graphics.BufferedBitmap,
                                   wx as Float, wy as Float, alt as Float, worldSize as Float,
                                   camH as Float, fwdX as Float, fwdY as Float, rightX as Float, rightY as Float,
                                   cx as Float, horY as Float, focal as Float, isLighthouse as Boolean) as Void {
        var dx = wx - mCamX;
        var dy = wy - mCamY;
        var z = dx * fwdX + dy * fwdY;
        if (z < 10.0 || z > 195.0) { return; }
        var lat = dx * rightX + dy * rightY;
        var invZ = focal / z;
        var sx = cx + lat * invZ;
        var baseSy = horY + (camH - alt) * invZ;
        var pxSize = worldSize * invZ;
        if (pxSize < 8.0 || sx + pxSize < 0.0 || sx - pxSize > mW) { return; }
        var sc = pxSize / 64.0;
        var fog = (z - 25.0) / 110.0;
        if (fog < 0.0) { fog = 0.0; }
        if (fog > 0.65) { fog = 0.65; }
        mTintOpts[:tintColor] = MirageUtil.lerpColor(0xFFFFFF, 0xD8EEFF, fog);
        mXf.setMatrix([sc, 0.0, sx - sc * 32.0, 0.0, sc, baseSy - sc * 54.0]);
        dc.drawBitmap2(0, 0, bmp, mTintOpts);

        if (isLighthouse) {
            var pulse = 0.72 + Math.sin(mTime * 3.8).toFloat() * 0.28;
            var glowS = (pxSize * 0.75 * pulse).toNumber();
            if (glowS > 6) {
                dc.drawScaledBitmap(sx.toNumber() - glowS / 2, (baseSy - pxSize * 0.76).toNumber() - glowS / 2,
                                    glowS, glowS, mSun as Graphics.BufferedBitmap);
            }
        }
    }
}
