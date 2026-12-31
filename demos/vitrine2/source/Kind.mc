import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// The pictures, their pulls and the palettes of one prop, shared by every place it stands.
class Kind {
    var side as Number;
    var cells as Number;
    var half as Float;
    var height as Float;
    var box as Array<Number>;
    var pulls as Array<Array<Float>>;
    var tables as Array<Array<Number>>;
    private var mKind as Number;
    private var mSheets as Array<ResourceId>;
    private var mHeld as Array<WatchUi.BitmapResource?>;

    function initialize(kind as Number, mood as Number) {
        mKind = kind;
        side = SIDES[kind];
        cells = CELLS[kind];
        half = HALVES[kind];
        height = HEIGHTS[kind];
        box = BOXES[kind];
        pulls = WatchUi.loadResource(pullBook(kind)) as Array<Array<Float>>;
        tables = WatchUi.loadResource(moodBook(kind, mood)) as Array<Array<Number>>;
        mSheets = sheets(kind);
        mHeld = new Array<WatchUi.BitmapResource?>[mSheets.size()];
    }

    function closeBook() as Void { tables = [] as Array<Array<Number>>; }

    // Every prop has its own copy of what it shows, so these are only read again when one turns.
    function letGoOfSheets() as Void { mHeld = new Array<WatchUi.BitmapResource?>[mSheets.size()]; }

    function loadMood(mood as Number) as Void {
        tables = WatchUi.loadResource(moodBook(mKind, mood)) as Array<Array<Number>>;
    }

    function sheet(view as Number) as WatchUi.BitmapResource {
        var held = mHeld[view];
        if (held == null) {
            held = WatchUi.loadResource(mSheets[view]) as WatchUi.BitmapResource;
            mHeld[view] = held;
        }
        return held;
    }
}
