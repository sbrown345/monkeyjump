import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

// Screen pixels to a pixel of the art.
const PIXEL = 2;
const CELL = 64;
const CELLS = 24;
const POSE_RUN = 0;
const POSE_IDLE = 8;
const POSE_JUMP = 10;
const POSE_LEFT = 12;
const POSE_LEVEL = 14;
const POSE_RIGHT = 16;
const POSE_STAR = 18;
const STAR_POSES = 6;
const FOOT_ROW = 58;
const STAR_ROW = 39;
const STAR_PIXELS = 39.0;
const SPRITE_SCALE = 43.0;
const LANE_WIDTH = 1.3;
const STEP_MS = 62;
const SPARK_MS = 420;

class Pip {
    private var mCells as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode };
    private var mClock as Number = 0;
    private var mPose as Number = POSE_IDLE;
    private var mFlying as Boolean = false;
    private var mSpark as Number = SPARK_MS;

    function initialize() {
        var sheet = WatchUi.loadResource(Rez.Drawables.Sprites) as WatchUi.BitmapResource;
        for (var i = 0; i < CELLS; i++) {
            var cell = Graphics.createBufferedBitmap({:width => CELL, :height => CELL, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
            cell.getDc().drawBitmap(-(i % SPRITE_COLUMNS) * CELL, -(i / SPRITE_COLUMNS) * CELL, sheet);
            mCells.add(cell);
        }
        mLook = {:transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_POINT};
    }

    function sparkle() as Void {
        mSpark = 0;
    }

    function advance(ms as Number, moving as Boolean, flying as Boolean, jumping as Boolean, drift as Float) as Void {
        mClock += ms;
        mSpark += ms;
        mFlying = flying;
        if (flying) {
            var pose = drift < -0.05 ? POSE_LEFT : drift > 0.05 ? POSE_RIGHT : POSE_LEVEL;
            mPose = pose + mClock / 180 % 2;
        } else if (jumping) {
            mPose = POSE_JUMP + mClock / 140 % 2;
        } else if (moving) {
            mPose = POSE_RUN + mClock / STEP_MS % 8;
        } else {
            mPose = POSE_IDLE + mClock / 500 % 2;
        }
    }

    function draw(dc as Graphics.Dc, x as Numeric, y as Numeric, size as Numeric, lift as Float, lane as Float, light as Number, ink as Number) as Void {
        var pixel = (PIXEL * size / SPRITE_SCALE).toFloat();
        x += lane * LANE_WIDTH * PIXEL * size;
        if (!mFlying) {
            dc.setFill(0x70000000 | ink);
            var wide = (0.30 - 0.08 * lift) * PIXEL * size;
            dc.fillEllipse(x, y, wide, wide * 0.36);
        }
        var bob = mFlying ? Math.sin(mClock / 400.0) * 5 : 0;
        y -= lift * PIXEL * size + bob;
        put(dc, mPose, x, y, FOOT_ROW, pixel, light);
        if (mSpark < SPARK_MS) { drawSparks(dc, x, y - size); }
    }

    function drawStar(dc as Graphics.Dc, x as Numeric, y as Numeric, size as Numeric, which as Number) as Void {
        put(dc, POSE_STAR + (mClock / 110 + which) % STAR_POSES, x, y + Math.sin(mClock / 260.0 + which) * size * 0.12, STAR_ROW, (PIXEL * size / STAR_PIXELS).toFloat(), 0xFFFFFF);
    }

    private function put(dc as Graphics.Dc, cell as Number, x as Numeric, y as Numeric, row as Number, pixel as Float, tint as Number) as Void {
        mMatrix.setMatrix([pixel, 0.0, 0.0, 0.0, pixel, 0.0]);
        mLook[:tintColor] = tint;
        dc.drawBitmap2(x - CELL / 2 * pixel, y - row * pixel, mCells[cell], mLook);
    }

    private function drawSparks(dc as Graphics.Dc, x as Numeric, y as Numeric) as Void {
        var u = mSpark.toFloat() / SPARK_MS;
        dc.setColor(0xFFF2A0, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < 8; i++) {
            var a = i * Math.PI / 4 + 0.3;
            var far = 24 + 78 * u;
            dc.fillCircle(x + Math.cos(a) * far, y + Math.sin(a) * far, 7 * (1 - u) + 1);
        }
    }
}
