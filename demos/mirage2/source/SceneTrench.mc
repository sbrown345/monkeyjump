import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

class SceneTrench {
    private var mW as Number;
    private var mH as Number;
    private var mFloor as Graphics.BufferedBitmap?;
    private var mCeil as Graphics.BufferedBitmap?;
    private var mShip as Graphics.BufferedBitmap?;
    private var mSun as Graphics.BufferedBitmap?;
    private var mBolt as Graphics.BufferedBitmap?;
    private var mCyan as Graphics.BufferedBitmap?;
    private var mFloorBand as Mode7Band?;
    private var mCeilBand as Mode7Band?;
    private var mXf as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mShipOpts as Dictionary;

    private var mTime as Float = 0.0;
    private var mYaw as Float = 0.0;
    private var mBank as Float = 0.0;
    private var mSteer as Float = 0.0;
    private var mSteerHold as Float = 0.0;
    private var mCamX as Float = 80.0;
    private var mCamY as Float = 80.0;
    private var mBoltT as Float = 1.0;

    function initialize(w as Number, h as Number) {
        mW = w;
        mH = h;
        mShipOpts = {:transform => mXf, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    function load() as Void {
        mFloor = M2Util.loadBuf(Rez.Drawables.TrenchFloor, 160, 160);
        mCeil = M2Util.loadBuf(Rez.Drawables.TrenchCeil, 160, 160);
        mShip = M2Util.loadBuf(Rez.Drawables.TrenchShip, 64, 64);
        mSun = M2Util.loadBuf(Rez.Drawables.AddSun96, 96, 96);
        mBolt = M2Util.loadBuf(Rez.Drawables.AddBolt48, 48, 48);
        mCyan = M2Util.loadBuf(Rez.Drawables.AddCyan80, 80, 80);
        var horY = mH / 2;
        mFloorBand = new Mode7Band(10, horY + 4, mH, 0xFFD2A4, 0.55, false, true);
        mCeilBand = new Mode7Band(10, 0, horY - 4, 0xB898FF, 0.55, true, true);
    }

    function unload() as Void {
        mFloor = null;
        mCeil = null;
        mShip = null;
        mSun = null;
        mBolt = null;
        mCyan = null;
        mFloorBand = null;
        mCeilBand = null;
    }

    function onSteer(dir as Float) as Void {
        mSteer = dir;
        mSteerHold = 0.7;
    }

    function onAction() as Void {
        mBoltT = 0.0;
    }

    function update(dt as Float) as Void {
        mTime += dt;
        if (mSteerHold > 0.0) {
            mSteerHold -= dt;
            if (mSteerHold <= 0.0) { mSteer = 0.0; }
        }
        var turn = mSteerHold > 0.0 ? mSteer * 1.1 : Math.sin(mTime * 0.55).toFloat() * 0.45;
        mYaw += turn * dt;
        var k = dt * 5.0;
        if (k > 1.0) { k = 1.0; }
        mBank += (-turn * 0.35 - mBank) * k;
        mCamX = 80.0 - Math.cos(mYaw).toFloat() * 26.0 + Math.sin(mTime * 0.9).toFloat() * 8.0;
        mCamY = 80.0 - Math.sin(mYaw).toFloat() * 26.0 + Math.cos(mTime * 0.7).toFloat() * 8.0;
        if (mBoltT < 1.0) {
            mBoltT += dt * 1.7;
            if (mBoltT > 1.0) { mBoltT = 1.0; }
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        var fl = mFloor;
        var cl = mCeil;
        var fb = mFloorBand;
        var cb = mCeilBand;
        if (fl == null || cl == null || fb == null || cb == null) { return; }
        var w = mW;
        var h = mH;
        var cx = w * 0.5;
        var horY = h * 0.5;
        var focal = w * 0.78;
        var alt = 9.5 + Math.sin(mTime * 1.4).toFloat() * 1.8;

        dc.setColor(0x281E44, 0x281E44);
        dc.fillRectangle(0, 0, w, horY.toNumber());
        dc.setColor(TRENCH_SEA_COLOR, TRENCH_SEA_COLOR);
        dc.fillRectangle(0, horY.toNumber(), w, h - horY.toNumber());

        fb.draw(dc, fl, w, horY, mCamX, mCamY, alt, mYaw, focal);
        cb.draw(dc, cl, w, horY, mCamX, mCamY, 19.0 - alt, mYaw, focal);

        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(cx.toNumber() - 48, horY.toNumber() - 48, mSun as Graphics.BufferedBitmap);

        if (mBoltT < 1.0) {
            var spread = (1.0 - mBoltT) * 76.0 + 12.0;
            var by = (h * 0.68 - mBoltT * (h * 0.18)).toNumber();
            dc.drawBitmap((cx - spread).toNumber() - 24, by - 24, mBolt as Graphics.BufferedBitmap);
            dc.drawBitmap((cx + spread).toNumber() - 24, by - 24, mBolt as Graphics.BufferedBitmap);
        }

        var shipX = cx - mBank * 58.0;
        var shipY = h * 0.66 + Math.sin(mTime * 4.2).toFloat() * 6.0;
        dc.drawBitmap(shipX.toNumber() - 40, (shipY + 14.0).toNumber() - 40, mCyan as Graphics.BufferedBitmap);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);

        var sc = 1.85;
        var c = Math.cos(mBank).toFloat() * sc;
        var s = Math.sin(mBank).toFloat() * sc;
        mXf.setMatrix([c, -s, shipX - (c - s) * 32.0, s, c, shipY - (s + c) * 32.0]);
        dc.drawBitmap2(0, 0, mShip as Graphics.BufferedBitmap, mShipOpts);
    }
}
