import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const GRID = 32.0;
const GRID_ROW = 129;

// The valley's heights and pictures, and which squares of mountain show from where the plane is.
class Land {
    // Four corners' heights a Number, in steps of HEIGHT_STEP.
    var heights as Array<Number> = [] as Array<Number>;
    // By place, for each eighth of a turn: 8 metres to the nearest rising ground in view, a byte each.
    var open as Array<Number> = [] as Array<Number>;
    var clear as Number = 0;
    // Each mountain square's middle, rise to the east and rise to the north, packed by art/bake.py.
    var shapes as Array<Number> = [] as Array<Number>;
    var squares as Array<Picture?> = new [FAR_ACROSS * FAR_ACROSS] as Array<Picture?>;
    var photos as Array<Photo> = [] as Array<Photo>;
    // Squares in sight all round, far to near: those of the far land, and those of the mountains nearby.
    var far as Array<Number> = [] as Array<Number>;
    var near as Array<Number> = [] as Array<Number>;
    // What stands near here, far to near: two Numbers each, packed by art/bake.py.
    var things as Array<Number> = [] as Array<Number>;
    var done as Number = 0;
    var lists as Number = 0;
    private var mSheets as Array<ResourceId> = sheetIds();
    private var mSeen as Array<ResourceId> = seenIds();
    private var mBands as Array = [];
    // By square of the height grid, a bit: water, or trees too thick to land among.
    private var mWet as Array<Number> = [] as Array<Number>;
    private var mPlace as Number = -1;
    private var mBand as Number = -1;

    function steps() as Number {
        return mSheets.size() + 3;
    }

    function load() as Void {
        var i = done;
        if (i == 0) {
            var all = WatchUi.loadResource(Rez.JsonData.land) as Dictionary<String, Array<Number> >;
            heights = all["heights"] as Array<Number>;
            shapes = all["shapes"] as Array<Number>;
            open = all["open"] as Array<Number>;
            mWet = all["wet"] as Array<Number>;
        } else if (i <= mSheets.size()) {
            cut(i - 1);
        } else {
            photos.add(new Photo(i == mSheets.size() + 1 ? fineTiles() : middleTiles(), squares as Array<Picture>));
        }
        done++;
    }

    function forget() as Void {
        photos = [] as Array<Photo>;
        squares = new [FAR_ACROSS * FAR_ACROSS] as Array<Picture?>;
        done = 0;
        mPlace = -1;
    }

    private function cut(row as Number) as Void {
        var sheet = WatchUi.loadResource(mSheets[row]) as WatchUi.BitmapResource;
        for (var i = 0; i < FAR_ACROSS; i++) {
            var made = blank(FAR_PX, FAR_PX);
            made.getDc().drawBitmap(-i * FAR_PX, 0, sheet);
            squares[row * FAR_ACROSS + i] = made;
        }
    }

    function height(x as Float, y as Float) as Float {
        var u = x / GRID;
        var v = y / GRID;
        if (u < 0) { u = 0.0; }
        if (v < 0) { v = 0.0; }
        if (u > 127.9) { u = 127.9; }
        if (v > 127.9) { v = 127.9; }
        var i = u.toNumber();
        var j = v.toNumber();
        u -= i;
        v -= j;
        var p = heights[j * GRID_ROW + i];
        var a = p & 255;
        var b = (p >> 16) & 255;
        a += (((p >> 8) & 255) - a) * u;
        b += (((p >> 24) & 255) - b) * u;
        return (a + (b - a) * v) * HEIGHT_STEP;
    }

    function hides(x0 as Float, y0 as Float, h0 as Float, x1 as Float, y1 as Float, h1 as Float, looks as Number) as Boolean {
        var part = 1.0 / (looks + 1);
        var t = part;
        for (var i = 0; i < looks; i++) {
            if (height(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t) > h0 + (h1 - h0) * t + 4) { return true; }
            t += part;
        }
        return false;
    }

    function wet(x as Float, y as Float) as Boolean {
        var i = (x / 16).toNumber();
        var j = (y / 16).toNumber();
        if (i < 0 || j < 0 || i > 255 || j > 255) { return false; }
        return ((mWet[j * 8 + (i >> 5)] >> (i & 31)) & 1) != 0;
    }

    function onRunway(x as Float, y as Float) as Boolean {
        var s = Math.sin(RUNWAY_WAY).toFloat();
        var c = Math.cos(RUNWAY_WAY).toFloat();
        x -= RUNWAY_X;
        y -= RUNWAY_Y;
        return (x * c - y * s).abs() < 18 && (x * s + y * c).abs() < RUNWAY_HALF + 10;
    }

    // Brings in what a camera here needs: at most one slow thing a call. Returns whether there was one.
    function follow(x as Float, y as Float, h as Float, s as Float, c as Float, may as Boolean) as Boolean {
        var i = (x / PLACE).toNumber();
        var j = (y / PLACE).toNumber();
        if (i < 0) { i = 0; }
        if (j < 0) { j = 0; }
        if (i >= PLACES) { i = PLACES - 1; }
        if (j >= PLACES) { j = PLACES - 1; }
        var place = j * PLACES + i;
        var band = 0;
        while (band < BANDS.size() && h > BANDS[band]) { band++; }
        var busy = false;
        if (place != mPlace) {
            mBands = WatchUi.loadResource(mSeen[place]) as Array;
            things = mBands[mBands.size() - 1] as Array<Number>;
            mPlace = place;
            mBand = -1;
            lists++;
            busy = true;
        }
        if (band != mBand) {
            var lists_ = mBands[band] as Array<Array<Number> >;
            far = lists_[0];
            near = lists_[1];
            mBand = band;
        }
        var eighth = Math.floor(Math.atan2(s, c) * 8 / TURN + 0.5).toNumber() & 7;
        clear = ((open[place * 2 + (eighth >> 2)] >> (8 * (eighth & 3))) & 255) * 8;
        if (photos[0].follow(x + 190 * s, y + 190 * c, may && !busy)) { busy = true; }
        return photos[1].follow(x + 430 * s, y + 430 * c, may && !busy) || busy;
    }
}
