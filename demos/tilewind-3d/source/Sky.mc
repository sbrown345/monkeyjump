import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const FULL_TURN = 6.2831855;
const HALF_TURN = 3.1415927;
const HALVES = 2;
const PETALS_BEHIND = 8;
const PETALS_ALL = 17;
const PETAL_ROUND = 480;
const NIGHTS = [2, 3];

class Sky {
    private var mShop as Shop;
    private var mHalves as Array<Picture> = [] as Array<Picture>;
    private var mDcs as Array<Graphics.Dc> = [] as Array<Graphics.Dc>;
    private var mStamps as Array<Number> = new Array<Number>[FAR_PIECES];
    private var mStamp as Number = 0;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode };
    private var mClock as Number = 0;
    private var mWidth as Number;

    function initialize(width as Number, height as Number, shop as Shop) {
        mShop = shop;
        mWidth = width;
        for (var i = 0; i < HALVES; i++) {
            var half = newPicture(FAR_WIDE / HALVES, FAR_HIGH);
            mHalves.add(half);
            mDcs.add(half.getDc());
        }
        for (var i = 0; i < FAR_PIECES; i++) { mStamps[i] = 0; }
        mLook = {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    function hang(piece as Number) as Void {
        var each = FAR_PIECES / HALVES;
        var wide = FAR_WIDE / FAR_PIECES;
        var x = piece % each * wide;
        var dc = mDcs[piece / each];
        dc.setClip(x, 0, wide, FAR_HIGH);
        mShop.paintFar(dc, x, piece);
        dc.clearClip();
        mStamps[piece] = mShop.stamp;
    }

    function rehang() as Boolean {
        if (mStamp == mShop.stamp) { return false; }
        for (var k = 0; k < FAR_PIECES; k++) {
            if (mStamps[k] != mShop.stamp) {
                hang(k);
                return true;
            }
        }
        mStamp = mShop.stamp;
        return false;
    }

    function draw(dc as Graphics.Dc, eye as Eye) as Void {
        // A step to the side moves what is far off by an angle.
        var way = eye.heading - (eye.x * eye.cos - eye.y * eye.sin) / FAR_AWAY;
        var scale = FOCAL / FAR_FOCAL;
        var half = FAR_WIDE / HALVES * scale;
        var left = mWidth / 2 - way * FOCAL;
        var round = half * HALVES;
        left = (left - Math.floor(left / round) * round).toFloat();
        var top = eye.horizon - FAR_ABOVE * scale + eye.z * FOCAL / FAR_AWAY;
        for (var k = -HALVES; k < HALVES; k++) {
            var x = left + k * half;
            if (x >= mWidth || x + half <= 0) { continue; }
            mMatrix.setMatrix([scale, 0.0, x, 0.0, scale, top]);
            dc.drawBitmap2(0, 0, mHalves[(k + HALVES) % HALVES], mLook);
        }
    }

    // Petals by day and fireflies by night. They also fill up the GPU's list of things to draw, so that it starts on
    // what is in there while the app still works. A list holds ten of these, or 143 bitmaps (Gpu.*, perList).
    function drift(dc as Graphics.Dc, heading as Float, from as Number, to as Number) as Void {
        mClock++;
        var night = NIGHTS.indexOf(mShop.hour) >= 0;
        dc.setAntiAlias(true);
        dc.setColor(night ? 0xFFF08C : 0xFFE4EE, Graphics.COLOR_TRANSPARENT);
        var clock = mClock;
        var turn = heading * FOCAL;
        for (var i = from; i < to; i++) {
            var x = (i * 97 + clock * (1 + i % 3) / 4 - turn).toNumber() % PETAL_ROUND;
            if (x < 0) { x += PETAL_ROUND; }
            dc.fillCircle(x, 60 + (i * 53 + clock * (2 + i % 2) / 6) % 190, 2);
        }
        dc.setAntiAlias(false);
    }
}
