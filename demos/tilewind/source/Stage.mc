import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const CANVASES = 3;
const ROWS = VIEW_SIDE / TILE_HIGH;
// Text in a bitmap font lands one pixel below the place it is given.
const TEXT_TOP = -1;
const PIXEL = 2;
const PEEL_ALL = 0;
const PEEL_COLOUR = 1;
const PEEL_INK = 2;
const PEELS = 3;

class Canvas {
    var picture as Number = -1;
    var row as Number = 0;
    var stamp as Number = 0;
    var colour as Graphics.BufferedBitmap;
    var ink as Graphics.BufferedBitmap;
    var colourDc as Graphics.Dc;
    var inkDc as Graphics.Dc;

    function initialize(indexColours as Array<Number>) {
        // Full alpha: in a partial one the tiles' two middle levels of ink turn solid.
        colour = Graphics.createBufferedBitmap({:width => COLOUR_SIDE, :height => COLOUR_SIDE, :palette => indexColours}).get() as Graphics.BufferedBitmap;
        ink = Graphics.createBufferedBitmap({:width => VIEW_SIDE, :height => VIEW_SIDE}).get() as Graphics.BufferedBitmap;
        colourDc = colour.getDc();
        inkDc = ink.getDc();
    }

    function ready() as Boolean {
        return row >= ROWS;
    }
}

class Stage {
    var library as Library = new Library();
    private var mDaylight as Daylight;
    private var mTiles as Graphics.FontType;
    private var mIndexColours as Array<Number> = new Array<Number>[256];
    private var mCanvases as Array<Canvas> = [] as Array<Canvas>;
    private var mScratch as Graphics.BufferedBitmap;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mInkLook as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode };
    private var mWidth as Number;
    private var mHeight as Number;
    var peeled as Number = PEEL_ALL;

    function initialize(width as Number, height as Number, daylight as Daylight) {
        mWidth = width;
        mHeight = height;
        mDaylight = daylight;
        var font = WatchUi.loadResource(Rez.Fonts.Tiles);
        if (font has :get) { font = (font as Graphics.FontReference).get(); }
        mTiles = font as Graphics.FontType;
        for (var i = 0; i < 256; i++) {
            mIndexColours[i] = ((i >> 5) << 21) | (((i >> 2) & 7) << 13) | ((i & 3) << 6);
        }
        for (var i = 0; i < CANVASES; i++) { mCanvases.add(new Canvas(mIndexColours)); }
        mScratch = Graphics.createBufferedBitmap({:width => 8, :height => 8, :palette => mIndexColours}).get() as Graphics.BufferedBitmap;
        mInkLook = {:transform => mMatrix, :tintColor => 0, :filterMode => Graphics.FILTER_MODE_POINT};
    }

    function peel() as Void {
        peeled = (peeled + 1) % PEELS;
    }

    function ready(picture as Number) as Boolean {
        var c = find(picture);
        return c != null && c.ready();
    }

    function preload(picture as Number) as Boolean {
        return library.prepare(picture, mScratch.getDc());
    }

    function build(picture as Number, rows as Number, keep as Array<Number>) as Void {
        var c = find(picture);
        var fresh = c == null;
        if (c == null) {
            for (var i = 0; i < CANVASES; i++) {
                if (keep.indexOf(mCanvases[i].picture) < 0) { c = mCanvases[i]; }
            }
            c = c as Canvas;
            c.picture = picture;
        }
        // Garmin's simulator forgets colours set in an update that drew nothing into the buffer.
        c.inkDc.setColor(0xFFFFFF, Graphics.COLOR_TRANSPARENT);
        if (fresh) { start(c, picture); }
        var text = library.rows(picture);
        var row = c.row;
        var end = row + rows;
        if (end > ROWS) { end = ROWS; }
        var dc = c.inkDc;
        while (row < end) {
            var line = text[row];
            var length = line.length();
            if (length > 0) {
                dc.drawText(((line.substring(0, 1) as String).toCharArray()[0].toNumber() - 65) * TILE_WIDE, row * TILE_HIGH + TEXT_TOP, mTiles, line.substring(1, length) as String, Graphics.TEXT_JUSTIFY_LEFT);
            }
            row++;
        }
        c.row = row;
    }

    private function start(c as Canvas, picture as Number) as Void {
        var k = picture % PER_CHUNK;
        c.row = 0;
        // The colours of the sheet are its entry numbers, so they only match while the canvas has that palette too.
        c.colour.setPalette(mIndexColours);
        c.stamp = -1;
        c.colourDc.drawBitmap(-(k % SHEET_COLUMNS) * COLOUR_SIDE, -(k / SHEET_COLUMNS) * COLOUR_SIDE, library.sheet(picture));
        c.inkDc.clear();
    }

    private function find(picture as Number) as Canvas? {
        for (var i = 0; i < CANVASES; i++) {
            if (mCanvases[i].picture == picture) { return mCanvases[i]; }
        }
        return null;
    }

    function show(dc as Graphics.Dc, picture as Number, zoom as Float, dx as Float, dy as Float) as Void {
        var c = find(picture);
        if (c == null) { return; }
        var side = Math.round(VIEW_SIDE * PIXEL * zoom).toNumber();
        var x = Math.round(mWidth / 2 + PIXEL * dx - side / 2.0).toNumber();
        var y = Math.round(mHeight / 2 + PIXEL * dy - side / 2.0).toNumber();
        if (c.stamp != mDaylight.stamp) {
            c.colour.setPalette(mDaylight.palette);
            c.stamp = mDaylight.stamp;
        }
        if (peeled == PEEL_INK) {
            dc.setColor(0xF4EBD8, 0xF4EBD8);
            dc.fillRectangle(0, 0, mWidth, mHeight);
        } else {
            dc.drawScaledBitmap(x, y, side, side, c.colour);
        }
        if (peeled != PEEL_COLOUR) {
            var scale = side / VIEW_SIDE.toFloat();
            mMatrix.setMatrix([scale, 0.0, 0.0, 0.0, scale, 0.0]);
            mInkLook[:tintColor] = mDaylight.ink;
            dc.drawBitmap2(x, y, c.ink, mInkLook);
        }
        if (peeled == PEEL_INK) { drawGrid(dc, x, y, side); }
    }

    // Two pictures side by side, `dx` apart. Each is drawn up to the line halfway between their centres, where both still reach the edge of a round screen.
    function slide(dc as Graphics.Dc, from as Number, to as Number, dx as Float, dy as Float, u as Float) as Void {
        var seam = Math.round(mWidth / 2 + PIXEL * dx * (u - 0.5)).toNumber();
        if (seam < 0) { seam = 0; }
        if (seam > mWidth) { seam = mWidth; }
        var left = dx < 0 ? from : to;
        var leftU = dx < 0 ? u : u - 1;
        var rightU = dx < 0 ? u - 1 : u;
        if (seam > 0) {
            dc.setClip(0, 0, seam, mHeight);
            show(dc, left, 1.0, dx * leftU, dy * leftU);
        }
        if (seam < mWidth) {
            dc.setClip(seam, 0, mWidth - seam, mHeight);
            show(dc, left == from ? to : from, 1.0, dx * rightU, dy * rightU);
        }
        dc.clearClip();
    }

    private function drawGrid(dc as Graphics.Dc, x as Number, y as Number, side as Number) as Void {
        dc.setColor(0xE0A090, Graphics.COLOR_TRANSPARENT);
        for (var k = 0; k <= ROWS; k++) {
            var at = k * side / ROWS;
            dc.drawLine(x + at, 0, x + at, mHeight);
            dc.drawLine(0, y + at, mWidth, y + at);
        }
    }
}
