import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

const SHELVES = 5;

const FACT_ZOOM = 0;
const FACT_DX = 1;
const FACT_DY = 2;
const FACT_FOOT_X = 3;
const FACT_FOOT_Y = 4;
const FACT_SCALE = 5;
const FACT_STARS = 6;

class Library {
    private var mSheetIds as Array<ResourceId> = pictureSheets();
    private var mBookIds as Array<ResourceId> = pictureBooks();
    private var mShelf as Array<Number> = [] as Array<Number>;
    private var mSheets as Array<WatchUi.BitmapResource?> = [] as Array<WatchUi.BitmapResource?>;
    private var mBooks as Array<Array?> = [] as Array<Array?>;
    private var mUsed as Array<Number> = [] as Array<Number>;
    private var mClock as Number = 0;
    var loads as Number = 0;

    function initialize() {
        for (var i = 0; i < SHELVES; i++) {
            mShelf.add(-1);
            mSheets.add(null);
            mBooks.add(null);
            mUsed.add(0);
        }
    }

    function sheet(picture as Number) as WatchUi.BitmapResource {
        return mSheets[fetch(picture / PER_CHUNK)] as WatchUi.BitmapResource;
    }

    function rows(picture as Number) as Array<String> {
        return ((mBooks[fetch(picture / PER_CHUNK)] as Array)[0] as Array)[picture % PER_CHUNK] as Array<String>;
    }

    function facts(picture as Number) as Array<Number> {
        return ((mBooks[fetch(picture / PER_CHUNK)] as Array)[1] as Array)[picture % PER_CHUNK] as Array<Number>;
    }

    function prepare(picture as Number, scratch as Graphics.Dc) as Boolean {
        var chunk = picture / PER_CHUNK;
        if (mShelf.indexOf(chunk) >= 0) { return false; }
        // The first draw decodes a sheet.
        scratch.drawBitmap(0, 0, mSheets[fetch(chunk)] as WatchUi.BitmapResource);
        return true;
    }

    private function fetch(chunk as Number) as Number {
        mClock++;
        var at = mShelf.indexOf(chunk);
        if (at < 0) {
            at = 0;
            for (var i = 1; i < SHELVES; i++) {
                if (mUsed[i] < mUsed[at]) { at = i; }
            }
            mSheets[at] = null;
            mBooks[at] = null;
            mSheets[at] = WatchUi.loadResource(mSheetIds[chunk]) as WatchUi.BitmapResource;
            mBooks[at] = WatchUi.loadResource(mBookIds[chunk]) as Array;
            mShelf[at] = chunk;
            loads++;
        }
        mUsed[at] = mClock;
        return at;
    }
}
