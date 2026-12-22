import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const HORIZON = 94;
const CORNERS_ACROSS = AROUND / WARP_WIDE;
const CELLS_ACROSS = 9;
const CELL_TILES = WARP_WIDE / TILE_SIDE;
// How much nearer than the spot's own distance a thing may get before the mesh stops growing.
const MOST_AHEAD = 0.7;
// Cells are drawn this many pixels too big, so that no line shows between them.
const OVERLAP = 0.8;
const TURN_MARGIN = 6;
const PEEL_ALL = 0;
const PEEL_COLOUR = 1;
const PEEL_INK = 2;
const PEEL_MESH = 3;
const PEELS = 4;

class Stage {
    var here as Ring;
    var next as Ring;
    var peeled as Number = PEEL_ALL;
    private var mDaylight as Daylight;
    private var mSheets as Array<ResourceId> = spotSheets();
    private var mBooks as Array<ResourceId> = spotBooks();
    private var mPaint as Graphics.BufferedBitmap;
    private var mPaintDc as Graphics.Dc;
    private var mStamp as Number = NOWHERE;
    private var mFirst as Number = 0;
    private var mSin as Array<Float> = new Array<Float>[CORNERS_ACROSS];
    private var mCos as Array<Float> = new Array<Float>[CORNERS_ACROSS];
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mBands as Array<{ :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number, :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode }>;
    private var mInkLook as { :tintColor as Graphics.ColorType };
    private var mWidth as Number;
    private var mHeight as Number;

    function initialize(width as Number, height as Number, daylight as Daylight) {
        mWidth = width;
        mHeight = height;
        mDaylight = daylight;
        var font = WatchUi.loadResource(Rez.Fonts.Tiles);
        if (font has :get) { font = (font as Graphics.FontReference).get(); }
        var indexColours = new Array<Number>[256];
        for (var i = 0; i < 256; i++) {
            indexColours[i] = ((i >> 5) << 21) | (((i >> 2) & 7) << 13) | ((i & 3) << 6);
        }
        here = new Ring(indexColours, font as Graphics.FontType);
        next = new Ring(indexColours, font as Graphics.FontType);
        mPaint = Graphics.createBufferedBitmap({:width => RING_WIDE, :height => TALL, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        mPaintDc = mPaint.getDc();
        for (var i = 0; i < CORNERS_ACROSS; i++) {
            var a = i * WARP_WIDE / FOCAL;
            mSin[i] = Math.sin(a).toFloat();
            mCos[i] = Math.cos(a).toFloat();
        }
        mBands = [band(0, WARP_1), band(WARP_1, WARP_2), band(WARP_2, TALL)];
        mInkLook = {:tintColor => 0};
    }

    private function band(top as Number, foot as Number) as { :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number, :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode } {
        return {:bitmapX => 0, :bitmapY => top, :bitmapWidth => WARP_WIDE, :bitmapHeight => foot - top, :transform => mMatrix, :filterMode => Graphics.FILTER_MODE_POINT};
    }

    function peel() as Void {
        peeled = (peeled + 1) % PEELS;
        mStamp = NOWHERE;
    }

    // Chooses the columns of the panorama that a camera with this heading sees.
    function look(heading as Float) as Void {
        mFirst = Math.floor(heading * FOCAL / WARP_WIDE - CELLS_ACROSS / 2.0 + 0.5).toNumber();
    }

    function ready(ring as Ring) as Boolean {
        return ring.covers(mFirst * CELL_TILES, (mFirst + CELLS_ACROSS) * CELL_TILES);
    }

    // One piece of work a frame: what is on screen first, then the spot ahead, then the columns a turn would show.
    function build(turning as Number) as Void {
        var first = mFirst * CELL_TILES;
        var last = first + CELLS_ACROSS * CELL_TILES;
        if (!here.covers(first, last)) {
            grow(first, last);
        } else if (next.spot != NOWHERE && !next.covers(first, last)) {
            // Going on a little that way at once costs less than coming back for it.
            if (next.from == next.to) {
                if (turning > 0) { last += TURN_MARGIN; }
                if (turning < 0) { first -= TURN_MARGIN; }
            }
            next.build(first, last, mSheets, mBooks);
        } else if (turning != 0) {
            first += turning * GROWTH;
            last += turning * GROWTH;
            if (!here.covers(first, last)) { grow(first, last); }
        }
    }

    private function grow(first as Number, last as Number) as Void {
        if (here.build(first, last, mSheets, mBooks)) { paint(here.newFrom, here.newTo); }
    }

    function swap() as Void {
        var old = here;
        here = next;
        next = old;
        next.aim(NOWHERE, 0.0, 0.0);
        mStamp = NOWHERE;
    }

    // Lays the ink of these columns over their colours, in pieces that are whole both in the ink and in the panorama.
    private function paint(from as Number, to as Number) as Void {
        var dc = mPaintDc;
        mInkLook[:tintColor] = mDaylight.ink;
        while (from < to) {
            var place = here.place(from);
            var start = around(from);
            var many = to - from;
            if (many > RING_TILES - place) { many = RING_TILES - place; }
            if (many > AROUND_TILES - start) { many = AROUND_TILES - start; }
            dc.setClip(place * TILE_SIDE, 0, many * TILE_SIDE, TALL);
            if (peeled == PEEL_INK) {
                dc.setColor(0xF4EBD8, 0xF4EBD8);
                dc.clear();
            } else {
                dc.drawScaledBitmap((place - start) * TILE_SIDE, 0, AROUND, TALL, here.colour);
            }
            if (peeled != PEEL_COLOUR) { dc.drawBitmap2(0, 0, here.ink, mInkLook); }
            from += many;
        }
        dc.clearClip();
    }

    private function repaint() as Void {
        if (mDaylight.stamp == mStamp) { return; }
        mStamp = mDaylight.stamp;
        here.colour.setPalette(mDaylight.palette);
        paint(here.from, here.to);
    }

    // Bends the panorama for a camera `east` and `north` of its spot. Goes from left to right, a column of corners at a time.
    function show(dc as Graphics.Dc, heading as Float, east as Float, north as Float) as Void {
        repaint();
        var near = (here.book as Array)[BOOK_NEAR] as Array<Number>;
        var top = mBands[0];
        var middle = mBands[1];
        var foot = mBands[2];
        var width = mWidth;
        var height = mHeight.toFloat();
        var horizon = mHeight / 2 + PIXEL * (HORIZON - 120);
        var column = (mFirst % CORNERS_ACROSS + CORNERS_ACROSS) % CORNERS_ACROSS;
        var from = here.place(mFirst * CELL_TILES) * TILE_SIDE;
        var straight = mWidth / 2 + PIXEL * (mFirst * WARP_WIDE - heading * FOCAL);
        var x0 = 0.0;
        var x1 = 0.0;
        var x2 = 0.0;
        var x3 = 0.0;
        var y0 = 0.0;
        var y1 = 0.0;
        var y2 = 0.0;
        var y3 = 0.0;
        for (var i = 0; i <= CELLS_ACROSS; i++) {
            var s = mSin[column];
            var c = mCos[column];
            var ahead = (east * s + north * c) / NEAR_UNITS;
            var aside = (east * c - north * s) * (PIXEL * FOCAL / NEAR_UNITS);

            var n = near[column];
            var share = ahead * n;
            var grow = 1 / (1 - (share > MOST_AHEAD ? MOST_AHEAD : share));
            var a0 = straight - aside * n * grow;
            // The first and last rows always reach the edge of the screen.
            var b0 = horizon - PIXEL * ABOVE * grow;
            if (b0 > 0) { b0 = 0.0; }

            n = near[column + CORNERS_ACROSS];
            share = ahead * n;
            grow = 1 / (1 - (share > MOST_AHEAD ? MOST_AHEAD : share));
            var a1 = straight - aside * n * grow;
            var b1 = horizon + PIXEL * (WARP_1 - ABOVE) * grow;

            n = near[column + 2 * CORNERS_ACROSS];
            share = ahead * n;
            grow = 1 / (1 - (share > MOST_AHEAD ? MOST_AHEAD : share));
            var a2 = straight - aside * n * grow;
            var b2 = horizon + PIXEL * (WARP_2 - ABOVE) * grow;

            n = near[column + 3 * CORNERS_ACROSS];
            share = ahead * n;
            grow = 1 / (1 - (share > MOST_AHEAD ? MOST_AHEAD : share));
            var a3 = straight - aside * n * grow;
            var b3 = horizon + PIXEL * (TALL - ABOVE) * grow;
            if (b3 < height) { b3 = height; }

            if (i == 0) {
                if (a0 > 0) { a0 = 0.0; }
                if (a1 > 0) { a1 = 0.0; }
                if (a2 > 0) { a2 = 0.0; }
                if (a3 > 0) { a3 = 0.0; }
            } else if (i == CELLS_ACROSS) {
                if (a0 < width) { a0 = width.toFloat(); }
                if (a1 < width) { a1 = width.toFloat(); }
                if (a2 < width) { a2 = width.toFloat(); }
                if (a3 < width) { a3 = width.toFloat(); }
            }

            if (i > 0) {
                if ((a0 > 0 || a1 > 0) && (x0 < width || x1 < width)) { cell(dc, top, from, 0, WARP_1 - OVERLAP, x0, y0, a0, b0, x1, y1, a1, b1); }
                if ((a1 > 0 || a2 > 0) && (x1 < width || x2 < width)) { cell(dc, middle, from, WARP_1, WARP_2 - WARP_1 - OVERLAP, x1, y1, a1, b1, x2, y2, a2, b2); }
                if ((a2 > 0 || a3 > 0) && (x2 < width || x3 < width)) { cell(dc, foot, from, WARP_2, TALL - WARP_2 - OVERLAP, x2, y2, a2, b2, x3, y3, a3, b3); }
                from += WARP_WIDE;
                if (from == RING_WIDE) { from = 0; }
            }
            x0 = a0;
            x1 = a1;
            x2 = a2;
            x3 = a3;
            y0 = b0;
            y1 = b1;
            y2 = b2;
            y3 = b3;
            straight += PIXEL * WARP_WIDE;
            column++;
            if (column == CORNERS_ACROSS) { column = 0; }
        }
    }

    // A cell of the mesh goes to the parallelogram with these three corners: top left, top right, bottom left.
    // The fourth corner should be at far. Where the parallelogram stops short of that, it is stretched to close the gap.
    private function cell(dc as Graphics.Dc, look as { :bitmapX as Number }, from as Number, top as Number, tall as Float, x as Float, y as Float, rightX as Float, rightY as Float, lowX as Float, lowY as Float, farX as Float, farY as Float) as Void {
        var gap = farX - rightX - lowX + x;
        var wide = WARP_WIDE - OVERLAP;
        if (gap > 1) {
            wide -= gap / PIXEL;
            if (wide < WARP_WIDE / 2) { wide = WARP_WIDE / 2; }
        }
        gap = farY - rightY - lowY + y;
        if (gap > 1) {
            var least = tall / 2;
            tall -= gap / PIXEL;
            if (tall < least) { tall = least; }
        }
        var a = (rightX - x) / wide;
        var b = (lowX - x) / tall;
        var c = (rightY - y) / wide;
        var d = (lowY - y) / tall;
        mMatrix.setMatrix([a, b, x - a * from - b * top, c, d, y - c * from - d * top]);
        look[:bitmapX] = from;
        dc.drawBitmap2(0, 0, mPaint, look);
        if (peeled == PEEL_MESH) {
            dc.setColor(0xFF4060, Graphics.COLOR_TRANSPARENT);
            dc.drawLine(x, y, rightX, rightY);
            dc.drawLine(x, y, lowX, lowY);
        }
    }
}
