import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const LAND_ROWS = 1024.0;
const LAND_CHUNK = 64;
const LOG_STRIPS = 22;
const LOG_RADIUS = 330.0;
const LOG_ARC = 1.35;

// The village is one long strip of land wrapped round a log, so it rolls up over the horizon.
class Village extends Curio {
    private var mLand as Array<Graphics.BufferedBitmap>;
    private var mFox as Array<Graphics.BufferedBitmap>;
    private var mSky as Graphics.BufferedBitmap;
    private var mShade as Graphics.BufferedBitmap;
    private var mClouds as Graphics.BufferedBitmap;
    private var mNight as Graphics.BufferedBitmap;
    private var mGlow as Graphics.BufferedBitmap;
    private var mLook as Looks = Kit.looks();
    private var mSlice as SliceLooks = Kit.sliceLooks();
    private var mMatrix as Graphics.AffineTransform;
    private var mAt as Float = 0.0;
    private var mDark as Boolean = false;
    private var mTops as Array<Number>;
    private var mRows as Array<Float>;
    private var mTints as Array<Number> = new Array<Number>[LOG_STRIPS];
    private var mPlaces as Array<Placing> = new Array<Placing>[LOG_STRIPS];

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mMatrix = mSlice[:transform] as Graphics.AffineTransform;
        mLand = Kit.cutouts(Baked.village(), Graphics.ALPHA_BLENDING_PARTIAL);
        mFox = Kit.cutouts(Baked.fox(), Graphics.ALPHA_BLENDING_PARTIAL);
        mSky = Kit.solid(Rez.Drawables.Dusk);
        mShade = Kit.cutout(Rez.Drawables.Shade, Graphics.ALPHA_BLENDING_FULL);
        mGlow = Kit.cutout(Rez.Drawables.Glow, Graphics.ALPHA_BLENDING_FULL);
        mClouds = Kit.solid(Rez.Drawables.Clouds);
        mNight = Kit.solid(Rez.Drawables.Night);
        mTops = new Array<Number>[LOG_STRIPS + 1];
        mRows = new Array<Float>[LOG_STRIPS + 1];
        var horizon = high * 0.2;
        for (var i = 0; i <= LOG_STRIPS; i++) {
            var angle = LOG_ARC * (1 - i / LOG_STRIPS.toFloat());
            mTops[i] = (horizon + (high - horizon) * (1 - Math.sin(angle) / Math.sin(LOG_ARC))).toNumber();
            mRows[i] = -angle * LOG_RADIUS;
        }
        var from = mLand[0].getWidth();
        for (var i = 0; i < LOG_STRIPS; i++) {
            var near = i / LOG_STRIPS.toFloat();
            var across = wide * (1.02 + 0.32 * near) / from;
            mTints[i] = Kit.mix(0xB0A0C8, 0xFFFFFF, near * 3);
            mPlaces[i] = [across, 0.0, wide / 2 - across * from / 2, 0.0, 1.0, 0.0] as Placing;
        }
    }

    function press() as Void { mDark = !mDark; }

    function update(dt as Float) as Void { mAt = Kit.wrap(mAt - dt * 62, LAND_ROWS); }

    function draw(dc as Graphics.Dc) as Void {
        Kit.put(dc, mSky, mLook, 0.0, 0.0, w.toFloat(), h * 0.3, mDark ? 0x506090 : 0xFFFFFF);
        var look = mSlice;
        var land = mLand;
        var from = land[0].getWidth();
        look[:bitmapWidth] = from;
        for (var i = 0; i < LOG_STRIPS; i++) {
            var top = mTops[i];
            var high = mTops[i + 1] - top;
            if (high < 1) { continue; }
            var row = Kit.wrap(mAt + mRows[i], LAND_ROWS);
            var chunk = (row / LAND_CHUNK).toNumber() % land.size();
            var inside = row - row.toNumber() / LAND_CHUNK * LAND_CHUNK;
            var tall = mRows[i + 1] - mRows[i];
            var down = high / tall;
            var y = inside.toNumber();
            look[:bitmapY] = y;
            look[:bitmapHeight] = tall.toNumber() + 2;
            look[:tintColor] = mTints[i];
            var place = mPlaces[i];
            place[4] = down;
            place[5] = top - inside * down;
            mMatrix.setMatrix(place);
            dc.drawBitmap2(0, 0, land[chunk], look);
        }
        var size = 104.0;
        var x = w / 2 + (Math.sin(time * 0.9) * 14).toFloat();
        var y = h * 0.66;
        Kit.put(dc, mShade, mLook, x - 26, y + size * 0.42, 60.0, 34.0, 0xFFFFFF);
        Kit.put(dc, mFox[(time * 9).toNumber() % 4], mLook, x - size / 2, y - size / 2, size, size, 0xFFFFFF);
        grade(dc, mDark ? mNight : mClouds);
        if (mDark) { Kit.put(dc, mGlow, mLook, x - 170, y - 190, 340.0, 340.0, 0x806030); }
    }

    private function grade(dc as Graphics.Dc, sheet as Graphics.BufferedBitmap) as Void {
        var side = sheet.getWidth();
        var x = -(time * 21).toNumber() % side;
        var from = (time * 13).toNumber() % side - side;
        dc.setClip(0, mTops[0], w, h - mTops[0]);
        dc.setBlendMode(Graphics.BLEND_MODE_MULTIPLY);
        for (; x < w; x += side) {
            for (var y = from; y < h; y += side) { dc.drawBitmap(x, y, sheet); }
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
        dc.clearClip();
    }
}

const RIDGES_DEEP = 12;
const CARD_LONG = 512;
const CARD_ROWS = 128;
const TRAIL = 12;
const WING = 0.66;

// Slices of a real height field, each a card. Flying forward only makes them bigger.
class Ridges extends Curio {
    private var mCards as Array<Graphics.BufferedBitmap>;
    private var mPlane as Array<Graphics.BufferedBitmap>;
    private var mSky as Graphics.BufferedBitmap;
    private var mLook as Looks = Kit.looks();
    private var mSlice as SliceLooks = Kit.sliceLooks();
    private var mAt as Float = 0.0;
    private var mX as Float = 0.0;
    private var mSpeed as Float = 0.0;
    private var mRoll as Float = 0.0;
    private var mTrailAt as Array<Float> = new Array<Float>[TRAIL];
    private var mTrailX as Array<Array<Float>> = new Array<Array<Float>>[TRAIL];

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mCards = Kit.cutouts(Baked.ridge(), Graphics.ALPHA_BLENDING_PARTIAL);
        mPlane = Kit.cutouts(Baked.plane(), Graphics.ALPHA_BLENDING_PARTIAL);
        mSky = Kit.solid(Rez.Drawables.Dusk);
        for (var i = 0; i < TRAIL; i++) {
            mTrailAt[i] = -i * 0.08;
            mTrailX[i] = [0.0, 0.0, 0.0, 0.0] as Array<Float>;
        }
    }

    function press() as Void {
        if (mRoll <= 0) { mRoll = TURN; }
    }

    private function bank() as Float { return (mSpeed * 0.95 + (mRoll > 0 ? mRoll : 0.0)).toFloat(); }

    function update(dt as Float) as Void {
        mAt += dt * 1.9;
        var x = Math.sin(time * 0.8).toFloat() * 0.75;
        mSpeed = (x - mX) / dt;
        mX = x;
        if (mRoll > 0) { mRoll -= dt * 5; }
        if (mAt - mTrailAt[0] > 0.11) {
            var last = mTrailX[TRAIL - 1];
            for (var i = TRAIL - 1; i > 0; i--) {
                mTrailAt[i] = mTrailAt[i - 1];
                mTrailX[i] = mTrailX[i - 1];
            }
            var lean = bank();
            last[0] = (mX - Math.cos(lean) * WING).toFloat();
            last[1] = (0.62 - Math.sin(lean) * WING).toFloat();
            last[2] = (mX + Math.cos(lean) * WING).toFloat();
            last[3] = (0.62 + Math.sin(lean) * WING).toFloat();
            mTrailAt[0] = mAt;
            mTrailX[0] = last;
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.setColor(0x2C4428, 0x2C4428);
        dc.clear();
        var horizon = h * 0.40;
        Kit.put(dc, mSky, mLook, 0.0, 0.0, w.toFloat(), h * 0.5, 0xFFFFFF);
        var focal = w * 0.62;
        var middle = w / 2;
        var first = mAt.toNumber();
        var part = mAt - first;
        var look = mSlice;
        var matrix = look[:transform] as Graphics.AffineTransform;
        look[:bitmapWidth] = CARD_LONG;
        for (var i = RIDGES_DEEP; i >= 1; i--) {
            var away = i - part + 0.12;
            var card = mCards[((first + i) * 5) % mCards.size()];
            var unit = focal / away;
            var wide = unit * 6;
            var high = unit * 1.95;
            var x = middle - mX * unit * 0.8 - wide / 2;
            var y = horizon + unit * 1.5 - high;
            var tint = Kit.mix(0xFFFFFF, 0xB07898, (away - 1.5) / 9.0);
            // The next card hides the foot of this one, more of it the further away they are.
            var rows = away < 1.2 ? CARD_ROWS : (CARD_ROWS * (1 - (1.5 - 0.75 * away / (away - 1)) / 1.95)).toNumber() + 5;
            look[:bitmapHeight] = rows > CARD_ROWS ? CARD_ROWS : rows;
            // Smoothing costs the GPU most of a millisecond a card, and only the stretched ones need it.
            look[:filterMode] = away > 2.2 ? Graphics.FILTER_MODE_POINT : Graphics.FILTER_MODE_BILINEAR;
            look[:tintColor] = tint;
            matrix.setMatrix([wide / CARD_LONG, 0.0, x, 0.0, high / CARD_ROWS, y]);
            dc.drawBitmap2(0, 0, card, look);
        }
        ribbon(dc, 0);
        ribbon(dc, 2);
        var x = middle + mX * 40;
        var y = horizon + 60 + Math.sin(time * 1.7).toFloat() * 8;
        if (mRoll > 0) {
            Kit.spin(dc, mPlane[4], mLook, x, y, 1.5, bank(), 0xFFFFFF);
        } else {
            var lean = (bank() * 5.73 + 4.5).toNumber();
            lean = lean < 0 ? 0 : lean > 8 ? 8 : lean;
            Kit.spin(dc, mPlane[lean], mLook, x, y, 1.5, 0.0, 0xFFFFFF);
        }
    }

    // The trail comes towards the camera behind the plane, so its old end is the wide one. It fades in two pieces.
    private function ribbon(dc as Graphics.Dc, tip as Number) as Void {
        var middle = w / 2;
        var horizon = h * 0.40;
        var over = [] as Array<Array<Float>>;
        var under = [] as Array<Array<Float>>;
        for (var i = 0; i < TRAIL; i++) {
            var away = 2.0 - (mAt - mTrailAt[i]);
            if (away < 0.55) { break; }
            var at = mTrailX[i];
            var unit = 250 / away;
            var x = middle + (at[tip] - mX * 0.68) * unit;
            var y = horizon + (at[tip + 1] - 0.14) * unit;
            var wide = 4.0 / away;
            over.add([x, y - wide] as Array<Float>);
            under.add([x, y + wide] as Array<Float>);
        }
        var half = over.size() / 2;
        band(dc, over.slice(0, half + 1), under.slice(0, half + 1), 0xC0FFE8D0);
        band(dc, over.slice(half, null), under.slice(half, null), 0x60FFE8D0);
    }

    private function band(dc as Graphics.Dc, over as Array<Array<Float>>, under as Array<Array<Float>>, colour as Number) as Void {
        if (over.size() < 2) { return; }
        dc.setFill(colour);
        dc.fillPolygon(over.addAll(under.reverse()) as Array<[Numeric, Numeric]>);
    }
}

const DUST = 10;

// Two round pictures turning at different speeds: the ground, and the hills a long way behind it.
class Planet extends Curio {
    private var mGround as Graphics.BufferedBitmap;
    private var mHills as Graphics.BufferedBitmap;
    private var mFox as Array<Graphics.BufferedBitmap>;
    private var mStars as WatchUi.BitmapResource;
    private var mLook as Looks = Kit.looks();
    private var mTurn as Float = 0.0;
    private var mUp as Float = 0.0;
    private var mRise as Float = 0.0;

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mGround = Kit.cutout(Rez.Drawables.Planet, Graphics.ALPHA_BLENDING_PARTIAL);
        mHills = Kit.cutout(Rez.Drawables.Hills, Graphics.ALPHA_BLENDING_PARTIAL);
        mFox = Kit.cutouts(Baked.runner(), Graphics.ALPHA_BLENDING_PARTIAL);
        mStars = Kit.stock(Rez.Drawables.Stars);
    }

    function press() as Void {
        if (mUp <= 0) { mRise = 330.0; }
    }

    function update(dt as Float) as Void {
        mTurn -= dt * 0.42;
        mUp += mRise * dt;
        mRise -= 560 * dt;
        if (mUp < 0) {
            mUp = 0.0;
            mRise = 0.0;
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.drawScaledBitmap(0, 0, w, h, mStars);
        var middle = w * 0.5;
        var zoom = w / 466.0;
        var under = h * 1.02;
        Kit.spin(dc, mHills, mLook, middle, under, 2.9 * zoom, mTurn * 0.4, 0xD0D0FF);
        Kit.spin(dc, mGround, mLook, middle, under, 1.72 * zoom, mTurn, 0xFFFFFF);
        var top = under - 145 * 1.72 * zoom;
        if (mUp <= 0) {
            for (var i = 0; i < DUST; i++) {
                var age = Kit.wrap(time * 2 + i / DUST.toFloat(), 1.0);
                dc.setFill((110 * (1 - age)).toNumber() << 24 | 0xE8D0A0);
                dc.fillCircle(middle - 22 - age * 60, top + 3 + age * 9 - (i % 3) * 6 * age, 3 + age * 7);
            }
        }
        var size = 86 * zoom;
        Kit.put(dc, mFox[mUp > 0 ? 1 : (time * 11).toNumber() % 4], mLook, middle - size / 2, top - size * 0.8 - mUp, size, size, 0xFFFFFF);
    }
}
