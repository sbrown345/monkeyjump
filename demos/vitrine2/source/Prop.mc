import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const NOWHERE = -1;
const FULL_TURN = 6.2831853;
const TURN_STEP = FULL_TURN / YAWS;
// A neighbouring view has to be this much nearer, in parts of a step, before it takes over.
const STICKY = 0.08;
// A picture bent further than this many steps falls apart, so until a nearer one is ready it stops here.
const MOST_BENT = 0.8;
// Neighbouring cells of a mesh don't quite meet, so each also draws this many pixels of the ones round it.
const OVERLAP = 3;

typedef CellLook as {
    :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number,
    :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode, :tintColor as Graphics.ColorType
};

// One thing on the table: the nearest picture of it, relit by its palette and bent towards the camera.
class Prop {
    var kind as Kind;
    var x as Float;
    var y as Float;
    var z as Float;
    var size as Float;
    var depth as Float = 0.0;
    var screenX as Float = 0.0;
    var screenY as Float = 0.0;
    // How far the picture on show is from the best one, in steps between pictures.
    var stale as Float = 99.0;
    // The left and back corner of the shadow on the table, and how much of the table a pixel of it covers.
    var shadowX as Float = 0.0;
    var shadowY as Float = 0.0;
    var shadowPart as Float;
    private var mLampStep as Number = 0;
    private var mSpin as Float;
    private var mScale as Float = 1.0;
    private var mUnit as Float;
    private var mWanted as Number = 0;
    private var mShown as Number = NOWHERE;
    private var mTable as Array<Number>?;
    private var mYaw as Float = 0.0;
    private var mPitch as Float = 0.0;
    private var mTurn as Float = 0.0;
    private var mTilt as Float = 0.0;
    private var mShownYaw as Float = 0.0;
    private var mShownPitch as Float = 0.0;
    private var mNumbers as Graphics.BufferedBitmap;
    private var mPaint as Graphics.BufferedBitmap;
    private var mIndexColours as Array<Number>;
    private var mPlain as Array<Number>;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode, :tintColor as Graphics.ColorType };
    private var mCellLook as CellLook;
    private var mAcross as Array<Float>;
    private var mDown as Array<Float>;

    function initialize(shared as Kind, place as Place, indexColours as Array<Number>) {
        kind = shared;
        x = place[1];
        y = place[2];
        size = place[3];
        mSpin = place[4];
        z = kind.height * size;
        mUnit = size * kind.half * 2 / kind.side;
        shadowPart = 2 * kind.half * size * SHADOW_GROWTH / SHADOW_SIDE;
        mIndexColours = indexColours;
        mPlain = indexColours.slice(null, null);
        mPlain[0] = Graphics.COLOR_TRANSPARENT;
        var wide = kind.box[2];
        var high = kind.box[3];
        mNumbers = Graphics.createBufferedBitmap({:width => wide, :height => high, :palette => indexColours}).get() as Graphics.BufferedBitmap;
        mPaint = Graphics.createBufferedBitmap({:width => wide, :height => high, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        var many = (kind.cells + 1) * (kind.cells + 1);
        mAcross = new Array<Float>[many];
        mDown = new Array<Float>[many];
        mLook = {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR, :tintColor => Graphics.COLOR_WHITE};
        mCellLook = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => 0, :bitmapHeight => 0, :transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR, :tintColor => Graphics.COLOR_WHITE};
    }

    // Puts the prop on the screen, seen from this yaw and pitch, and finds the picture nearest to that.
    function place(atX as Float, atY as Float, perUnit as Float, yaw as Float, pitch as Float) as Void {
        screenX = atX;
        screenY = atY;
        mScale = mUnit * perUnit;
        yaw -= mSpin;
        mYaw = yaw;
        mPitch = pitch;
        bend();
        var turn = mTurn;
        var tilt = mTilt;
        if (mShown == NOWHERE) {
            stale = 99.0;
        } else {
            var off = (turn < 0 ? -turn : turn) / TURN_STEP;
            var also = (tilt < 0 ? -tilt : tilt) / TILT_STEP;
            // Past the first and last rows there is no nearer picture to change to.
            if (also > off && pitch >= PITCHES[0] && pitch <= PITCHES[PITCHES.size() - 1]) { off = also; }
            stale = off - 0.5 - STICKY;
            if (stale <= 0) { return; }
        }
        var row = ((pitch - PITCHES[0]) / TILT_STEP + 0.5).toNumber();
        if (row < 0) { row = 0; }
        if (row >= PITCHES.size()) { row = PITCHES.size() - 1; }
        var column = Math.floor(yaw / TURN_STEP + 0.5).toNumber() % YAWS;
        if (column < 0) { column += YAWS; }
        mWanted = row * YAWS + column;
        if (mWanted == mShown) { stale = 0.0; }
    }

    private function bend() as Void {
        var turn = mYaw - mShownYaw;
        if (turn > TURN_STEP || turn < -TURN_STEP) {
            turn /= FULL_TURN;
            turn = ((turn - Math.floor(turn + 0.5)) * FULL_TURN).toFloat();
        }
        mTurn = turn;
        mTilt = mPitch - mShownPitch;
    }

    function swap() as Void {
        copy(mWanted);
        stale = 0.0;
        bend();
    }

    private function within(value as Float, most as Float) as Float {
        return value > most ? most : value < -most ? -most : value;
    }

    // Copies a picture's numbers. They are its colours, so they only match while the buffer has that palette too.
    // The first copy of a picture also decodes it, and later ones find it decoded.
    function copy(view as Number) as Void {
        mShown = view;
        mShownYaw = (view % YAWS) * TURN_STEP;
        mShownPitch = PITCHES[view / YAWS];
        mNumbers.setPalette(mIndexColours);
        mNumbers.getDc().drawBitmap(0, 0, kind.sheet(view));
        mTable = null;
    }

    // Turns the lamp this way round the prop, and dims it.
    function aim(lamp as Float, tint as Graphics.ColorType) as Void {
        var reach = shadowPart * SHADOW_SIDE / 2;
        shadowX = (x - Math.sin(lamp) * SHADOW_REACH * size - reach).toFloat();
        shadowY = (y + Math.cos(lamp) * SHADOW_REACH * size + reach).toFloat();
        mLook[:tintColor] = tint;
        mCellLook[:tintColor] = tint;
        var part = (lamp - mSpin) / FULL_TURN;
        mLampStep = ((part - Math.floor(part)) * STEPS).toNumber() % STEPS;
    }

    // Repaints under the lamp. False when that changes nothing.
    function light(plain as Boolean) as Boolean {
        var table = plain ? mPlain : kind.tables[mLampStep];
        if (table == mTable || mShown == NOWHERE) { return false; }
        mTable = table;
        mNumbers.setPalette(table);
        var dc = mPaint.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.drawBitmap(0, 0, mNumbers);
        return true;
    }

    function hit(atX as Number, atY as Number) as Boolean {
        return (atX - screenX).abs() < kind.box[2] * mScale / 2 && (atY - screenY).abs() < kind.box[3] * mScale / 2;
    }

    function draw(dc as Graphics.Dc, lines as Boolean) as Void {
        if (mShown == NOWHERE) { return; }
        if (kind.cells == 1) {
            drawWhole(dc, lines);
        } else {
            drawCells(dc, lines);
        }
    }

    private function drawWhole(dc as Graphics.Dc, lines as Boolean) as Void {
        var zoom = mScale;
        var pull = kind.pulls[mShown];
        var box = kind.box;
        var middle = kind.side / 2;
        var turn = within(mTurn, TURN_STEP * MOST_BENT) * zoom;
        var tilt = within(mTilt, TILT_STEP * MOST_BENT) * zoom;
        var a = zoom + turn * pull[0] + tilt * pull[6];
        var b = turn * pull[1] + tilt * pull[7];
        var c = turn * pull[3] + tilt * pull[9];
        var d = zoom + turn * pull[4] + tilt * pull[10];
        var u = box[0] - middle;
        var v = box[1] - middle;
        var left = screenX + turn * pull[2] + tilt * pull[8] + a * u + b * v;
        var top = screenY + turn * pull[5] + tilt * pull[11] + c * u + d * v;
        mMatrix.setMatrix([a, b, left, c, d, top]);
        dc.drawBitmap2(0, 0, mPaint, mLook);
        if (lines) {
            var wide = box[2];
            var high = box[3];
            outline(dc, left, top, left + a * wide, top + c * wide, left + b * high, top + d * high, left + a * wide + b * high, top + c * wide + d * high);
        }
    }

    private function outline(dc as Graphics.Dc, x0 as Float, y0 as Float, x1 as Float, y1 as Float, x2 as Float, y2 as Float, x3 as Float, y3 as Float) as Void {
        dc.drawLine(x0, y0, x1, y1);
        dc.drawLine(x0, y0, x2, y2);
        dc.drawLine(x1, y1, x3, y3);
        dc.drawLine(x2, y2, x3, y3);
    }

    private function drawCells(dc as Graphics.Dc, lines as Boolean) as Void {
        var pull = kind.pulls[mShown];
        var box = kind.box;
        var across = mAcross;
        var down = mDown;
        var cells = kind.cells;
        var wide = box[2] / cells;
        var high = box[3] / cells;
        var zoom = mScale;
        var stepX = wide * zoom;
        var stepY = high * zoom;
        var turn = within(mTurn, TURN_STEP * MOST_BENT) * zoom;
        var tilt = within(mTilt, TILT_STEP * MOST_BENT) * zoom;
        var middle = kind.side / 2;
        var left = screenX + (box[0] - middle) * zoom;
        var atY = screenY + (box[1] - middle) * zoom;
        var n = 0;
        var p = 0;
        for (var j = 0; j <= cells; j++) {
            var atX = left;
            for (var i = 0; i <= cells; i++) {
                across[n] = atX + pull[p] * turn + pull[p + 2] * tilt;
                down[n] = atY + pull[p + 1] * turn + pull[p + 3] * tilt;
                n++;
                p += 4;
                atX += stepX;
            }
            atY += stepY;
        }
        var look = mCellLook;
        var matrix = mMatrix;
        var paint = mPaint;
        var partX = 0.5 / wide;
        var partY = 0.5 / high;
        var below = cells + 1;
        n = 0;
        for (var j = 0; j < cells; j++) {
            var top = j * high;
            var v = top + high / 2.0;
            var above = j == 0 ? 0 : OVERLAP;
            look[:bitmapY] = top - above;
            look[:bitmapHeight] = high + above + (j == cells - 1 ? 0 : OVERLAP);
            var x0 = across[n];
            var y0 = down[n];
            var x2 = across[n + below];
            var y2 = down[n + below];
            for (var i = 0; i < cells; i++) {
                n++;
                var x1 = across[n];
                var y1 = down[n];
                var x3 = across[n + below];
                var y3 = down[n + below];
                var from = i * wide;
                var u = from + wide / 2.0;
                var a = (x1 + x3 - x0 - x2) * partX;
                var b = (x2 + x3 - x0 - x1) * partY;
                var c = (y1 + y3 - y0 - y2) * partX;
                var d = (y2 + y3 - y0 - y1) * partY;
                matrix.setMatrix([a, b, (x0 + x1 + x2 + x3) * 0.25 - a * u - b * v, c, d, (y0 + y1 + y2 + y3) * 0.25 - c * u - d * v]);
                var before = i == 0 ? 0 : OVERLAP;
                look[:bitmapX] = from - before;
                look[:bitmapWidth] = wide + before + (i == cells - 1 ? 0 : OVERLAP);
                dc.drawBitmap2(0, 0, paint, look);
                if (lines) { outline(dc, x0, y0, x1, y1, x2, y2, x3, y3); }
                x0 = x1;
                y0 = y1;
                x2 = x3;
                y2 = y3;
            }
            n++;
        }
    }
}
