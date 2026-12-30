import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const SLANTS = 2 * MOST + 1;
const SHEETS = 3;
const SHEET_SLANTS = SLANTS / SHEETS;
// The steepest slant kept of the smallest pictures: a wall far enough off to be one picture is never drawn with a steeper one.
const SMALL_MOST = 4;
const SMALLEST = 2;
const LIT_SLANTS = MOST / LIT_EVERY * 2 + 1;

// The pictures one level needs, in buffers, which the watch draws several times faster than resources.
class Kit {
    // By size, then part, then slant. The largest are whole sheets of seven slants, as rows are padded to 64 bytes and a sheet wastes less.
    var pictures as Array<Array<Array<Graphics.BufferedBitmap?> > > = [] as Array<Array<Array<Graphics.BufferedBitmap?> > >;
    // For each slant, how many times farther its right edge is than its left one.
    var slants as Array<Float> = [] as Array<Float>;
    // By part, then slant: what light from the left catches, then from the right.
    var lit as Array<Array<Graphics.BufferedBitmap> > = [] as Array<Array<Graphics.BufferedBitmap> >;
    var planes as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    var sky as Graphics.BufferedBitmap?;
    var sprites as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    // The top of a step, its front, and the fronts of two.
    var steps as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    private var mHasSky as Boolean = false;
    private var mSteps as Boolean = false;
    private var mSprites as Number = 0;
    var done as Number = 0;
    private var mSheets as Array<ResourceId?> = sheets();
    private var mLitSheets as Array<ResourceId?> = litSheets();
    private var mWanted as Array<Number> = [] as Array<Number>;
    private var mAhead as Number = 0;
    // The level it holds, or is loading.
    var wanted as Number = -1;

    function initialize() {
        for (var k = -MOST; k <= MOST; k++) { slants.add(Math.pow(Math.E, k * STEP).toFloat()); }
        for (var size = 0; size < SHEET_WIDE.size(); size++) {
            var parts = [] as Array<Array<Graphics.BufferedBitmap?> >;
            for (var p = 0; p < TALLNESS.size(); p++) { parts.add([] as Array<Graphics.BufferedBitmap?>); }
            pictures.add(parts);
        }
        for (var p = 0; p < TALLNESS.size(); p++) { lit.add([] as Array<Graphics.BufferedBitmap>); }
    }

    // Lets go of what this level doesn't use, and lists what it still lacks.
    function want(n as Number, level as Level) as Void {
        wanted = n;
        done = 0;
        mWanted = [] as Array<Number>;
        planes = [] as Array<Graphics.BufferedBitmap>;
        mSteps = level.cellar || level.tall;
        mHasSky = !level.flat && !mSteps;
        if (!mHasSky) { sky = null; }
        if (!mSteps) { steps = [] as Array<Graphics.BufferedBitmap>; }
        mSprites = level.tall ? $.sprites().size() : level.flames.size() > 0 ? SPRITE_LAMP : SPRITE_BRAZIER0;
        if (sprites.size() > mSprites) { sprites = sprites.slice(0, mSprites); }
        mAhead = grounds()[n].size() + (mHasSky ? 1 : 0);
        for (var size = 0; size < pictures.size(); size++) {
            for (var p = 0; p < TALLNESS.size(); p++) {
                if ((size == 0 ? level.close : level.parts).indexOf(p) < 0) {
                    pictures[size][p] = [] as Array<Graphics.BufferedBitmap?>;
                } else {
                    for (var sheet = pictures[size][p].size() / SHEET_SLANTS; sheet < SHEETS; sheet++) {
                        var i = (size * TALLNESS.size() + p) * SHEETS + sheet;
                        if (mSheets[i] != null) { mWanted.add(i); }
                    }
                }
            }
        }
        for (var p = 0; p < TALLNESS.size(); p++) {
            if (level.close.indexOf(p) < 0) {
                lit[p] = [] as Array<Graphics.BufferedBitmap>;
            } else if (lit[p].size() == 0 && mLitSheets[p] != null) {
                mWanted.add(mSheets.size() + p);
            }
        }
    }

    function many() as Number {
        return mWanted.size() + mAhead + 1;
    }

    // Copies one more sheet, the floors and ceilings first, as those need the most room while they are copied. A step that runs out of memory can be tried again.
    function load() as Void {
        var many = mWanted.size();
        if (done < grounds()[wanted].size()) {
            planes.add(whole(grounds()[wanted][done]));
        } else if (done < mAhead) {
            if (sky == null) { sky = whole(Rez.Drawables.sky); }
        } else if (done < many + mAhead) {
            var i = mWanted[done - mAhead];
            if (i >= mSheets.size()) {
                shine(i - mSheets.size());
                done++;
                return;
            }
            var size = i / SHEETS / TALLNESS.size();
            var part = i / SHEETS % TALLNESS.size();
            if (PACKED || size == 0) {
                var sheet = whole(mSheets[i] as ResourceId);
                for (var k = 0; k < SHEET_SLANTS; k++) { pictures[size][part].add(sheet); }
            } else {
                var sheet = decoded(mSheets[i] as ResourceId);
                var wide = SHEET_WIDE[size];
                var tall = SHEET_TALL[size][part];
                var from = i % SHEETS * SHEET_SLANTS - MOST;
                var first = size == SMALLEST && from < -SMALL_MOST ? -SMALL_MOST : from;
                for (var k = from; k < from + SHEET_SLANTS; k++) {
                    var steeper = size == SMALLEST && (k < -SMALL_MOST || k > SMALL_MOST);
                    pictures[size][part].add(steeper ? null : copied(sheet, (k - first) * wide, 0, wide, tall));
                }
            }
        } else {
            var ids = $.sprites();
            if (mSteps && steps.size() == 0) { steps = [whole(Rez.Drawables.tread), whole(Rez.Drawables.riser), whole(Rez.Drawables.risers)] as Array<Graphics.BufferedBitmap>; }
            while (sprites.size() < mSprites) { sprites.add(whole(ids[sprites.size()])); }
        }
        done++;
    }

    // Decoded before it returns: a full pool throws here, where it can be caught. Later, in a draw, it would end the app.
    private function decoded(id as ResourceId) as WatchUi.BitmapResource {
        return (WatchUi.loadResource(id) as Graphics.BitmapReference).get() as WatchUi.BitmapResource;
    }

    private function shine(part as Number) as Void {
        var sheet = decoded(mLitSheets[part] as ResourceId);
        var tall = LIT_TALL[part];
        var left = cut(sheet, LIT_SLANTS, LIT_WIDE, tall, 0);
        lit[part] = left.addAll(cut(sheet, LIT_SLANTS, LIT_WIDE, tall, tall));
    }

    // The pictures side by side in a sheet, from the row `top`.
    private function cut(sheet as WatchUi.BitmapResource, many as Number, wide as Number, tall as Number, top as Number) as Array<Graphics.BufferedBitmap> {
        var made = [] as Array<Graphics.BufferedBitmap>;
        for (var k = 0; k < many; k++) {
            made.add(copied(sheet, k * wide, top, wide, tall));
        }
        return made;
    }

    private function copied(sheet as WatchUi.BitmapResource, left as Number, top as Number, wide as Number, tall as Number) as Graphics.BufferedBitmap {
        var picture = Graphics.createBufferedBitmap({:width => wide, :height => tall, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        picture.getDc().drawBitmap(-left, -top, sheet);
        return picture;
    }

    private function whole(id as ResourceId) as Graphics.BufferedBitmap {
        var picture = decoded(id);
        return copied(picture, 0, 0, picture.getWidth(), picture.getHeight());
    }
}
