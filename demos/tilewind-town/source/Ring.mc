import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

const RING_TILES = AROUND_TILES / 2;
const RING_WIDE = RING_TILES * TILE_SIDE;
const COLOUR_WIDE = AROUND / BLOCK;
const COLOUR_TALL = TALL / BLOCK;
// The first and last rows of tiles are colour alone. They only show, and hardly, while the camera backs away from its spot.
const FIRST_ROW = 1;
const ROWS = TALL / TILE_SIDE - 1;
// Text in a bitmap font lands one pixel below the place it is given.
const TEXT_TOP = -1;
const NOWHERE = -1;
const GROWTH = 9;
const ROWS_FRESH = 5;
const ROWS_GROWING = 6;

const BOOK_ROWS = 0;
const BOOK_NEAR = 1;
const BOOK_REACH = 2;
const BOOK_SIGHTS = 3;

function around(tile as Number) as Number {
    return (tile % AROUND_TILES + AROUND_TILES) % AROUND_TILES;
}

// The panorama of one spot, from tile column `from` up to `to`. Its ink fits half the way round. The columns count on past a full turn.
class Ring {
    var spot as Number = NOWHERE;
    var x as Float = 0.0;
    var y as Float = 0.0;
    var book as Array? = null;
    var things as Array<Number> = [] as Array<Number>;
    var from as Number = 0;
    var to as Number = 0;
    var colour as Graphics.BufferedBitmap;
    var ink as Graphics.BufferedBitmap;
    private var mBase as Number = 0;
    var newFrom as Number = 0;
    var newTo as Number = 0;
    private var mRow as Number = ROWS;
    private var mColourDc as Graphics.Dc;
    private var mInkDc as Graphics.Dc;
    private var mIndexColours as Array<Number>;
    private var mTiles as Graphics.FontType;

    function initialize(indexColours as Array<Number>, tiles as Graphics.FontType) {
        mIndexColours = indexColours;
        mTiles = tiles;
        colour = Graphics.createBufferedBitmap({:width => COLOUR_WIDE, :height => COLOUR_TALL, :palette => indexColours}).get() as Graphics.BufferedBitmap;
        // Full alpha: in a partial one the tiles' two middle levels of ink turn solid.
        ink = Graphics.createBufferedBitmap({:width => RING_WIDE, :height => TALL}).get() as Graphics.BufferedBitmap;
        mColourDc = colour.getDc();
        mInkDc = ink.getDc();
    }

    function aim(at as Number, east as Float, north as Float) as Void {
        spot = at;
        x = east;
        y = north;
        book = null;
        from = 0;
        to = 0;
        mRow = ROWS;
    }

    function covers(first as Number, last as Number) as Boolean {
        return from <= first && last <= to && from < to;
    }

    // Where a column goes in the ink.
    function place(tile as Number) as Number {
        return ((tile - mBase) % RING_TILES + RING_TILES) % RING_TILES;
    }

    // One frame's work towards covering these columns. True when newFrom to newTo have just been finished.
    function build(first as Number, last as Number, sheets as Array<ResourceId>, books as Array<ResourceId>) as Boolean {
        if (book == null) {
            var read = WatchUi.loadResource(books[spot]) as Array;
            book = read;
            things = visible(read[BOOK_SIGHTS] as Number);
            // The colours of the sheet are its entry numbers, so they only match while the buffer has that palette too.
            colour.setPalette(mIndexColours);
            mColourDc.drawBitmap(0, 0, WatchUi.loadResource(sheets[spot]) as WatchUi.BitmapResource);
            return false;
        }
        if (mRow >= ROWS) { begin(first, last); }
        write();
        if (mRow < ROWS) { return false; }
        if (newFrom == to) { to = newTo; } else { from = newFrom; }
        return true;
    }

    private function begin(first as Number, last as Number) as Void {
        if (from == to || first > to || last < from) {
            mBase = first;
            from = first;
            to = first;
            newFrom = first;
            newTo = last;
        } else if (last > to) {
            newFrom = to;
            newTo = to + GROWTH;
            if (from < newTo - RING_TILES) { from = newTo - RING_TILES; }
        } else {
            newTo = from;
            newFrom = from - GROWTH;
            if (to > newFrom + RING_TILES) { to = newFrom + RING_TILES; }
        }
        mRow = FIRST_ROW;
    }

    private function visible(sights as Number) as Array<Number> {
        var out = [] as Array<Number>;
        for (var i = 0; sights != 0; i++) {
            if (sights & 1 == 1) { out.add(i); }
            sights = sights >> 1;
        }
        return out;
    }

    private function write() as Void {
        var rows = (book as Array)[BOOK_ROWS] as Array<String>;
        var many = newTo - newFrom;
        var left = place(newFrom) * TILE_SIDE;
        var start = around(newFrom);
        var stop = start + many;
        var dc = mInkDc;
        // Garmin's simulator forgets colours set in an update that drew nothing into the buffer.
        dc.setColor(0xFFFFFF, Graphics.COLOR_TRANSPARENT);
        if (mRow == FIRST_ROW) {
            dc.setClip(left, 0, many * TILE_SIDE, TALL);
            dc.clear();
            dc.clearClip();
        }
        var end = mRow + (many > GROWTH ? ROWS_FRESH : ROWS_GROWING);
        if (end > ROWS) { end = ROWS; }
        while (mRow < end) {
            var row = rows[mRow];
            var text = stop <= AROUND_TILES ? row.substring(start, stop) as String : (row.substring(start, AROUND_TILES) as String) + row.substring(0, stop - AROUND_TILES);
            dc.drawText(left, mRow * TILE_SIDE + TEXT_TOP, mTiles, text, Graphics.TEXT_JUSTIFY_LEFT);
            mRow++;
        }
    }
}
