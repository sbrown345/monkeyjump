import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

const SCREEN_W = 466;
const GROUND_Y = 348;
const SUBMIT_DOTS = 13;
const HORIZON_Y = 312;
const UNDER_PIER = 110;
const LIGHT_REACH = 230;
const SIDE_SPAN = 64;
const SIDE_BUCKETS = 20;

class Stage {
    private var mSky as WatchUi.BitmapResource;
    private var mSkyline as Sprites;
    private var mCells as Array<Number> = Baked.levelCells();
    private var mCovered as Array<Number> = Baked.coveredColumns();
    private var mGround as Array<Number> = Baked.ground();
    private var mChunks as Array<Graphics.BufferedBitmap>;
    private var mChunkX as Array<Number>;
    private var mChunkY as Array<Number>;
    private var mPalettes as Array<Array<Array<Number>>>;

    // The light state each cell was asked for this frame, and the one its buffer holds.
    private var mWanted as Array<Number>;
    private var mShown as Array<Number>;
    private var mLit as Array<Number> = [];
    private var mWasLit as Array<Number> = [];

    // Which side sprites are lit from, in 32-pixel buckets across the screen.
    var side as Array<Number> = new Array<Number>[SIDE_BUCKETS];
    private var mSideUsed as Boolean = true;
    private var mCam as Number = 0;

    function initialize(art as Art) {
        mSky = art.sky as WatchUi.BitmapResource;
        mSkyline = art.skyline;
        mChunks = art.level.buffers;
        mChunkX = art.level.x;
        mChunkY = art.level.y;
        mPalettes = art.levelPalettes;
        var n = mCells.size();
        mWanted = new Array<Number>[n];
        mShown = new Array<Number>[n];
        for (var i = 0; i < n; i++) {
            mWanted[i] = 0;
            mShown[i] = 0;
        }
    }

    function groundAt(x as Number) as Number {
        return GROUND_Y - (x <= 0 ? mGround[0] : mGround[x < LEVEL_W ? x >> 4 : LEVEL_W >> 4]);
    }

    function beginLights(cam as Number) as Void {
        mCam = cam;
        if (mSideUsed) {
            var s = side;
            for (var i = 0; i < SIDE_BUCKETS; i++) { s[i] = LIT_NONE; }
            mSideUsed = false;
        }
    }

    function light(x as Number, y as Number, power as Number) as Void {
        var wanted = mWanted;
        var cells = mCells;
        var first = (x - LIGHT_REACH) / CELL_W;
        var last = (x + LIGHT_REACH) / CELL_W;
        var seen = mCam / CELL_W;
        if (first < seen) { first = seen; }
        seen = (mCam + SCREEN_W) / CELL_W;
        if (last > seen) { last = seen; }
        if (last >= COLUMNS) { last = COLUMNS - 1; }
        for (var col = first; col <= last; col++) {
            var dx = x - col * CELL_W - CELL_W / 2;
            var ax = dx < 0 ? -dx : dx;
            for (var row = 0; row < ROWS; row++) {
                var cell = row * COLUMNS + col;
                if (cells[cell] < 0) { continue; }
                var dy = y - row * CELL_H - CELL_H / 2;
                var level = (power - power * (dx * dx + dy * dy) / (LIGHT_REACH * LIGHT_REACH) + 30) / LEVEL_STEP;
                if (level <= 0) { continue; }
                if (level > LIGHT_LEVELS) { level = LIGHT_LEVELS; }
                var now = wanted[cell];
                if (now > 0) {
                    if ((now - 1) % LIGHT_LEVELS + 1 >= level) { continue; }
                } else {
                    mLit.add(cell);
                }
                var ay = dy < 0 ? -dy : dy;
                var from = 0;
                if (ax + ay < 62) { from = FROM_FRONT; }
                else if (ay * 2 < ax) { from = dx > 0 ? FROM_RIGHT : FROM_LEFT; }
                else if (ax * 2 < ay) { from = dy > 0 ? FROM_BELOW : FROM_ABOVE; }
                else if (dy > 0) { from = dx > 0 ? FROM_BELOW - 1 : FROM_BELOW + 1; }
                else { from = dx > 0 ? FROM_ABOVE + 1 : FROM_ABOVE - 1; }
                wanted[cell] = from * LIGHT_LEVELS + level;
            }
        }
        if (power < 70) { return; }
        mSideUsed = true;
        var s = side;
        var at = (x - mCam + SIDE_SPAN) >> 5;
        var strong = power > 130 ? 3 : 1;
        for (var b = at - 6; b <= at + 6; b++) {
            if (b < 0 || b >= SIDE_BUCKETS) { continue; }
            var gap = b - at;
            if (gap < 0) {
                var lit = gap >= -strong ? LIT_RIGHT : LIT_RIGHT_DIM;
                if (s[b] < lit) { s[b] = lit; }
            } else {
                var lit = gap <= strong ? LIT_LEFT : LIT_LEFT_DIM;
                if (s[b] != LIT_RIGHT && s[b] < lit) { s[b] = lit; }
            }
        }
    }

    // Hands the cells whose light changed a new palette. No buffer changes palette twice in a frame.
    function applyLights() as Void {
        var wanted = mWanted;
        var shown = mShown;
        var was = mWasLit;
        for (var i = was.size() - 1; i >= 0; i--) {
            var cell = was[i];
            if (wanted[cell] == 0) { show(cell, 0); }
        }
        var lit = mLit;
        for (var i = lit.size() - 1; i >= 0; i--) {
            var cell = lit[i];
            if (wanted[cell] != shown[cell]) { show(cell, wanted[cell]); }
            wanted[cell] = 0;
        }
        mWasLit = lit;
        mLit = [];
    }

    private function show(cell as Number, state as Number) as Void {
        var chunk = mCells[cell];
        mShown[cell] = state;
        mChunks[chunk].setPalette(mPalettes[chunk < BOOK_SPLIT ? 0 : 1][state]);
    }

    function draw(dc as Graphics.Dc, cam as Number, shake as Number) as Void {
        var first = cam / CELL_W;
        var last = (cam + SCREEN_W - 1) / CELL_W;
        if (last >= COLUMNS) { last = COLUMNS - 1; }
        var covered = mCovered;
        var open = false;
        for (var col = first; col <= last; col++) {
            if (covered[col] == 0) {
                open = true;
                break;
            }
        }
        if (open) {
            dc.drawBitmap(-(cam >> 5), 0, mSky);
            dc.setColor(0x101828, Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(0, HORIZON_Y, SCREEN_W, UNDER_PIER);
            var far = cam * 3 >> 3;
            var line = mSkyline;
            var count = line.buffers.size();
            for (var i = far / 200; i < count; i++) {
                var x = line.x[i] - far;
                if (x >= SCREEN_W) { break; }
                dc.drawBitmap(x, HORIZON_Y - SKYLINE_H + line.y[i], line.buffers[i]);
            }
        }
        var cells = mCells;
        var chunks = mChunks;
        var xs = mChunkX;
        var ys = mChunkY;
        for (var row = 0; row < ROWS; row++) {
            var at = row * COLUMNS;
            // The round screen hides this much of either side of the top and bottom rows.
            var margin = row == 0 ? 15 : row == 1 ? 0 : 8;
            var most = (cam + SCREEN_W - 1 - margin) / CELL_W;
            if (most > last) { most = last; }
            for (var col = (cam + margin) / CELL_W; col <= most; col++) {
                var c = cells[at + col];
                if (c >= 0) { dc.drawBitmap(xs[c] - cam, ys[c] + shake, chunks[c]); }
            }
            // The next column's faded edge reaches back over the last few pixels of this one.
            if (most + 1 < COLUMNS) {
                var c = cells[at + most + 1];
                if (c >= 0 && xs[c] - cam < SCREEN_W - margin) { dc.drawBitmap(xs[c] - cam, ys[c] + shake, chunks[c]); }
            }
        }
    }

    // The GPU starts on a command list once the list is full, and a list has room for 187 bitmaps but
    // only 13 circles (profile key Gpu.outline). These dots fill it. The hearts are drawn over them.
    function submit(dc as Graphics.Dc) as Void {
        dc.setColor(0xFF5030, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < SUBMIT_DOTS; i++) { dc.drawCircle(196, 35, 1); }
    }
}
