import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const POSE_IDLE = PIP_STEPS;
const POSE_LEAP = PIP_STEPS + 1;
const POSE_FLY = PIP_STEPS + 2;
const STEP_METRES = 0.36;
const VIEWS = 8;
const HERO_KEPT = 15;
const STAR_SIDE = 88;
const STAR_POSES = 6;
const STAR_FOOT = 84;
const SPARK_MS = 420;
// The stars that fly round Pip in the end: metres from the middle, metres above the feet, and their size.
const RING_WIDE = 1.15;
const RING_HIGH = 0.75;
const RING_WAVE = 0.5;
const RING_SCALE = 0.4;
const KEPT_HIGH = 1.55;

class Pip {
    var x as Float = START_X;
    var y as Float = START_Y;
    var z as Float = 0.0;
    var floor as Float = 0.0;
    var facing as Float = 0.0;
    private var mShop as Shop;
    private var mIds as Array<ResourceId> = $.heroes();
    private var mPictures as Dictionary<Number, Picture> = {} as Dictionary<Number, Picture>;
    private var mUsed as Array<Number> = [] as Array<Number>;
    private var mStars as Array<Picture> = [] as Array<Picture>;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode };
    private var mStarMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mStarLook as { :transform as Graphics.AffineTransform };
    private var mStride as Float = 0.0;
    private var mClock as Number = 0;
    private var mPose as Number = POSE_IDLE;
    private var mSpark as Number = SPARK_MS;
    private var mRing as Number = 0;
    private var mOpen as Float = 0.0;
    private var mKept as Boolean = false;

    function initialize(shop as Shop) {
        mShop = shop;
        mLook = {:transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        mStarLook = {:transform => mStarMatrix};
        var ids = $.starPictures();
        for (var i = 0; i < STAR_POSES; i++) { mStars.add(copy(ids[i], STAR_SIDE, STAR_SIDE)); }
    }

    private function copy(id as ResourceId, wide as Number, high as Number) as Picture {
        var out = newPicture(wide, high);
        out.getDc().drawBitmap(0, 0, WatchUi.loadResource(id) as WatchUi.BitmapResource);
        return out;
    }

    function sparkle() as Void {
        mSpark = 0;
    }

    function stars(finale as Finale) as Void {
        mRing = finale.ring();
        mOpen = finale.open();
        mKept = finale.won && mRing == 0;
    }

    function advance(ms as Number, speed as Float, up as Boolean, flying as Boolean) as Void {
        mClock += ms;
        mSpark += ms;
        if (flying) {
            mPose = POSE_FLY + mClock / 170 % 2;
        } else if (up) {
            mPose = POSE_LEAP;
        } else if (speed > 0.3) {
            mStride += speed * ms / 1000 / STEP_METRES;
            if (mStride >= PIP_STEPS) { mStride -= PIP_STEPS; }
            mPose = mStride.toNumber() % PIP_STEPS;
        } else {
            mPose = POSE_IDLE;
        }
    }

    private function picture(which as Number) as Picture {
        var out = mPictures[which];
        if (out == null) {
            if (mUsed.size() >= HERO_KEPT) {
                mPictures.remove(mUsed[0]);
                mUsed.remove(mUsed[0]);
            }
            out = copy(mIds[which], PIP_WIDE, PIP_CELL);
            mPictures[which] = out;
            mUsed.add(which);
        }
        return out;
    }

    function draw(dc as Graphics.Dc, eye as Eye) as Void {
        var dx = x - eye.x;
        var dy = y - eye.y;
        var ahead = dx * eye.sin + dy * eye.cos;
        if (ahead < 0.5) { return; }
        var metre = FOCAL / ahead;
        var across = dc.getWidth() / 2 + (dx * eye.cos - dy * eye.sin) * metre;
        var wide = 0.34 - (z - floor) * 0.03;
        dc.setFill(0x60101828);
        dc.fillEllipse(across, eye.horizon + (eye.z - floor) * metre, wide * metre, wide * metre * (eye.z - floor) / ahead);
        var turn = Math.round((facing - eye.heading) / FULL_TURN * VIEWS).toNumber() % VIEWS;
        if (turn < 0) { turn += VIEWS; }
        var mirrored = turn > VIEWS / 2;
        if (mirrored) { turn = VIEWS - turn; }
        var scale = (metre / FOCAL * PIP_AWAY).toFloat();
        mMatrix.setMatrix([mirrored ? -scale : scale, 0.0, across + (mirrored ? scale : -scale) * PIP_WIDE / 2, 0.0, scale, eye.horizon + (eye.z - z) * metre - PIP_FOOT * scale]);
        mLook[:tintColor] = mShop.tint;
        if (mRing > 0) { drawRing(dc, eye, ahead, across, true); }
        dc.drawBitmap2(0, 0, picture(turn * HERO_POSES + mPose), mLook);
        if (mRing > 0) { drawRing(dc, eye, ahead, across, false); }
        if (mKept) { drawSmall(dc, eye, ahead, across, 0.0, 0.0, KEPT_HIGH, mClock / 110); }
        if (mSpark < SPARK_MS) { drawSparks(dc, across, eye.horizon + (eye.z - z - 0.6) * metre); }
    }

    function drawStar(dc as Graphics.Dc, x as Float, y as Float, z as Float, s as Float, c as Float, horizon as Float, middle as Number, which as Number) as Void {
        var at = STARS[which];
        var dx = at[0] - x;
        var dy = at[1] - y;
        var ahead = dx * s + dy * c;
        if (ahead < 0.8) { return; }
        var metre = FOCAL / ahead;
        var scale = PIP_AWAY / ahead;
        var clock = mClock;
        var up = at[2] - 0.4 + Math.sin(clock / 260.0 + which) * 0.1;
        mStarMatrix.setMatrix([scale, 0.0, middle + (dx * c - dy * s) * metre - STAR_SIDE / 2 * scale, 0.0, scale, (horizon + (z - up) * metre - STAR_FOOT * scale).toFloat()]);
        dc.drawBitmap2(0, 0, mStars[(clock / 110 + which) % STAR_POSES], mStarLook);
    }

    // The half of the ring behind Pip, or the one before.
    private function drawRing(dc as Graphics.Dc, eye as Eye, ahead as Float, across as Numeric, behind as Boolean) as Void {
        var count = mRing;
        var step = FULL_TURN / count;
        var stepSin = Math.sin(step).toFloat();
        var stepCos = Math.cos(step).toFloat();
        var s = Math.sin(mClock / 700.0).toFloat();
        var c = Math.cos(mClock / 700.0).toFloat();
        var wide = RING_WIDE * mOpen;
        var turn = mClock / 110;
        for (var i = 0; i < count; i++) {
            if (c > 0 == behind) { drawSmall(dc, eye, ahead, across, s * wide, c * wide, RING_HIGH + s * c * RING_WAVE, turn + i); }
            var next = s * stepCos + c * stepSin;
            c = c * stepCos - s * stepSin;
            s = next;
        }
    }

    // `across` is where Pip is on the screen, and the star is moved over by how much nearer or farther it is.
    private function drawSmall(dc as Graphics.Dc, eye as Eye, ahead as Float, across as Numeric, right as Float, back as Float, up as Float, turn as Number) as Void {
        var far = ahead + back;
        if (far < 0.8) { return; }
        var scale = PIP_AWAY * RING_SCALE / far;
        var half = STAR_SIDE / 2 * scale;
        var metre = FOCAL / far;
        var middle = dc.getWidth() / 2;
        mStarMatrix.setMatrix([scale, 0.0, middle + (across - middle) * ahead / far + right * metre - half, 0.0, scale, eye.horizon + (eye.z - z - up) * metre - half] as Six);
        dc.drawBitmap2(0, 0, mStars[turn % STAR_POSES], mStarLook);
    }

    private function drawSparks(dc as Graphics.Dc, across as Numeric, down as Numeric) as Void {
        var u = mSpark.toFloat() / SPARK_MS;
        dc.setColor(0xFFF2A0, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < 8; i++) {
            var a = i * HALF_TURN / 4 + 0.3;
            var far = 24 + 78 * u;
            dc.fillCircle(across + Math.cos(a) * far, down + Math.sin(a) * far, 7 * (1 - u) + 1);
        }
    }
}
