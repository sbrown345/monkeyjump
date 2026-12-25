import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

// The middle of each row of pillars or tombs, nearest first. Each row has a layer of its own, after an empty first one.
const CRYPT_ROWS = [1.2, 2.7, 4.2, 5.7, 7.2] as Array<Float>;
const FALSE_COLOURS = 24;
const WALKER_TALL = 1.75;
// Where Blender's camera stood, and the view it had: its height, distance back, tilt and half its angle.
const EYE_BACK = -3.6;
const EYE_HIGH = 3.3;
const TILT_COS = 0.9597;
const TILT_SIN = 0.2809;
const HALF_VIEW_TAN = 0.5543;
const WALK = [[-3.1, 0.2], [0.0, 0.2], [0.0, 1.95], [3.2, 1.95], [3.2, 3.45], [-3.2, 3.45], [-3.2, 4.95], [1.15, 4.95], [1.15, 8.4], [0.0, 8.4], [0.0, 6.45], [3.1, 6.45], [3.1, 0.2], [-3.1, 0.2]] as Array<Array<Float>>;

// One picture in eight layers of depth. Whatever is nearer than the walker is drawn again over them, by a palette that hides the rest.
class Crypt extends Curio {
    private var mBack as Graphics.BufferedBitmap;
    private var mFront as Graphics.BufferedBitmap;
    private var mTables as Array<Array<Number>>;
    private var mWalker as Graphics.BufferedBitmap;
    private var mShade as Graphics.BufferedBitmap;
    private var mEmber as Graphics.BufferedBitmap;
    private var mEmberLight as Array<Array<Number>>;
    private var mLook as Looks = Kit.looks();
    private var mFocal as Float;
    private var mLeg as Number = 0;
    private var mX as Float = WALK[0][0];
    private var mY as Float = WALK[0][1];
    private var mShow as Boolean = false;

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mTables = Kit.tables(Rez.JsonData.CryptTables);
        mBack = Kit.numbered(Rez.Drawables.Crypt, mTables[0]);
        mFront = Kit.numbered(Rez.Drawables.Crypt, mTables[1]);
        mWalker = Kit.cutout(Rez.Drawables.Walker, Graphics.ALPHA_BLENDING_PARTIAL);
        mShade = Kit.cutout(Rez.Drawables.Shade, Graphics.ALPHA_BLENDING_FULL);
        mEmberLight = Kit.tables(Rez.JsonData.EmberTables);
        mEmber = Kit.numbered(Rez.Drawables.Ember, mEmberLight[0]);
        mFocal = (high / 2 / HALF_VIEW_TAN).toFloat();
    }

    function press() as Void { mShow = !mShow; }

    function update(dt as Float) as Void {
        var goal = WALK[mLeg + 1];
        var dx = goal[0] - mX;
        var dy = goal[1] - mY;
        var far = Math.sqrt(dx * dx + dy * dy).toFloat();
        var step = dt * 1.5;
        if (far <= step) {
            mX = goal[0];
            mY = goal[1];
            mLeg = (mLeg + 1) % (WALK.size() - 1);
        } else {
            mX += dx / far * step;
            mY += dy / far * step;
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        var flicker = (Math.sin(time * 11) + Math.sin(time * 17.3) + 2) * 0.74;
        var light = flicker.toNumber() * BANDS;
        mBack.setPalette(mTables[mShow ? FALSE_COLOURS : light]);
        dc.drawBitmap(0, 0, mBack);

        var back = mY - EYE_BACK;
        var deep = back * TILT_COS + EYE_HIGH * TILT_SIN;
        var up = back * TILT_SIN - EYE_HIGH * TILT_COS;
        var unit = mFocal / deep;
        var x = w / 2 + mX * unit;
        var foot = h / 2 - up * unit;
        var high = WALKER_TALL * unit;
        var wide = high / 3;
        var bob = (Math.sin(time * 9).abs() * high * 0.02).toFloat();
        Kit.put(dc, mShade, mLook, x - wide * 0.6, foot - wide * 0.22, wide * 1.2, wide * 0.4, 0xFFFFFF);
        Kit.put(dc, mWalker, mLook, x - wide / 2, foot - high - bob, wide, high, 0xFFFFFF);

        var near = 0;
        while (near < CRYPT_ROWS.size() && CRYPT_ROWS[near] < mY) { near++; }
        if (near > 0) {
            mFront.setPalette(mTables[light + 1 + near]);
            dc.drawBitmap(0, 0, mFront);
        }
        mEmber.setPalette(mEmberLight[(time * 18).toNumber() % mEmberLight.size()]);
        dc.drawScaledBitmap(0, 0, w, h, mEmber);
    }
}
