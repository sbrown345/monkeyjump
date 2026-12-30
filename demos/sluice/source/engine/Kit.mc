import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const SLANTS = 2 * MOST + 1;
const SHEETS = 3;
const SHEET_SLANTS = SLANTS / SHEETS;
const LIT_SLANTS = MOST / LIT_EVERY * 2 + 1;
// The smallest pictures have no steeper slant. Few walls so far off need one, and `Walls.face` cuts those into slices.
const SMALL = 2;
const SMALL_MOST = 4;
const MIDDLE = 1;

// The pictures one level needs, in buffers, which the watch draws several times faster than resources.
class Kit {
    // By size, then part, then slant. The largest are whole sheets of seven slants, as rows are padded to 64 bytes and a sheet wastes less.
    var pictures as Array<Array<Array<Graphics.BufferedBitmap> > > = [] as Array<Array<Array<Graphics.BufferedBitmap> > >;
    // For each slant, how many times farther its right edge is than its left one.
    var slants as Array<Float> = [] as Array<Float>;
    // By part, then slant: what light from the left catches, then from the right.
    var lit as Array<Array<Graphics.BufferedBitmap> > = [] as Array<Array<Graphics.BufferedBitmap> >;
    var planes as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    var sky as Graphics.BufferedBitmap?;
    var sprites as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    // By their place in MODELS.
    var models as Array<Graphics.BufferedBitmap?> = new Array<Graphics.BufferedBitmap?>[MODELS.size()];
    var cells as Array<Array<Numeric>?> = new Array<Array<Numeric>?>[MODELS.size()];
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

    // By part, the steepest slant that its middle pictures have. Those are the largest it has unless it is one of the level's `close`.
    var steepest as Array<Number> = [] as Array<Number>;

    function initialize() {
        for (var k = -MOST; k <= MOST; k++) { slants.add(Math.pow(Math.E, k * STEP).toFloat()); }
        for (var size = 0; size < SHEET_WIDE.size(); size++) {
            var parts = [] as Array<Array<Graphics.BufferedBitmap> >;
            for (var p = 0; p < TALLNESS.size(); p++) { parts.add([] as Array<Graphics.BufferedBitmap>); }
            pictures.add(parts);
        }
        for (var p = 0; p < TALLNESS.size(); p++) {
            lit.add([] as Array<Graphics.BufferedBitmap>);
            steepest.add(MOST);
        }
    }

    // Lets go of what this level doesn't use, and lists what it still lacks.
    function want(n as Number, level as Level) as Void {
        wanted = n;
        done = 0;
        mWanted = [] as Array<Number>;
        planes = [] as Array<Graphics.BufferedBitmap>;
        mSteps = !level.flat && (level.cellar || level.tall);
        mHasSky = !level.flat && !mSteps;
        if (!mHasSky) { sky = null; }
        if (!mSteps) { steps = [] as Array<Graphics.BufferedBitmap>; }
        mSprites = level.tall || level.wire.size() > 0 ? $.sprites().size() : level.flames.size() > 0 ? SPRITE_LAMP : SPRITE_BRAZIER0;
        if (sprites.size() > mSprites) { sprites = sprites.slice(0, mSprites); }
        mAhead = grounds()[n].size() + (mHasSky ? 1 : 0);
        // The largest come first, while there is room for one more copy.
        for (var i = 0; i < models.size(); i++) {
            if (level.models.indexOf(i) < 0) {
                models[i] = null;
                cells[i] = null;
            } else if (models[i] == null) {
                mWanted.add(mSheets.size() + mLitSheets.size() + i);
            }
        }
        for (var p = 0; p < TALLNESS.size(); p++) {
            // A lantern's light falls along the steepest pictures themselves.
            var most = level.lantern != 0 || level.close.indexOf(p) >= 0 ? MOST : MIDDLE_MOST;
            if (most != steepest[p]) { pictures[MIDDLE][p] = [] as Array<Graphics.BufferedBitmap>; }
            steepest[p] = most;
        }
        for (var size = 0; size < pictures.size(); size++) {
            for (var p = 0; p < TALLNESS.size(); p++) {
                if ((size == 0 ? level.close : level.parts).indexOf(p) < 0) {
                    pictures[size][p] = [] as Array<Graphics.BufferedBitmap>;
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
            if (i >= mSheets.size() + mLitSheets.size()) {
                i -= mSheets.size() + mLitSheets.size();
                models[i] = whole(modelSheets()[i]);
                cells[i] = WatchUi.loadResource(modelCells()[i]) as Array<Numeric>;
                done++;
                return;
            }
            if (i >= mSheets.size()) {
                shine(i - mSheets.size());
                done++;
                return;
            }
            var size = i / SHEETS / TALLNESS.size();
            var part = i / SHEETS % TALLNESS.size();
            if (size == 0) {
                var sheet = whole(mSheets[i] as ResourceId);
                for (var k = 0; k < SHEET_SLANTS; k++) { pictures[0][part].add(sheet); }
            } else {
                var first = 0;
                var last = SHEET_SLANTS - 1;
                var most = size == SMALL ? SMALL_MOST : steepest[part];
                var from = i % SHEETS * SHEET_SLANTS - MOST;
                if (from < -most) { first = -most - from; }
                if (from + last > most) { last = most - from; }
                var made = cut(Kit.decoded(mSheets[i] as ResourceId), first, last, SHEET_WIDE[size], SHEET_TALL[size][part], 0);
                for (var k = 0; k < SHEET_SLANTS; k++) { pictures[size][part].add(made[k < first ? 0 : k > last ? last - first : k - first]); }
            }
        } else {
            var ids = $.sprites();
            if (mSteps && steps.size() == 0) { steps = [whole(Rez.Drawables.tread), whole(Rez.Drawables.riser), whole(Rez.Drawables.risers)] as Array<Graphics.BufferedBitmap>; }
            while (sprites.size() < mSprites) { sprites.add(copied(ids[sprites.size()], SOFT_SPRITES.indexOf(sprites.size()) < 0 ? Graphics.ALPHA_BLENDING_PARTIAL : Graphics.ALPHA_BLENDING_FULL)); }
        }
        done++;
    }

    // Decoded before it returns: a full pool throws here, where it can be caught. Later, in a draw, it would end the app.
    static function decoded(id as ResourceId) as WatchUi.BitmapResource {
        return (WatchUi.loadResource(id) as Graphics.BitmapReference).get() as WatchUi.BitmapResource;
    }

    private function shine(part as Number) as Void {
        var sheet = Kit.decoded(mLitSheets[part] as ResourceId);
        var tall = LIT_TALL[part];
        var left = cut(sheet, 0, LIT_SLANTS - 1, LIT_WIDE, tall, 0);
        lit[part] = left.addAll(cut(sheet, 0, LIT_SLANTS - 1, LIT_WIDE, tall, tall));
    }

    // Some of the pictures side by side in a sheet, from the row `top`.
    private function cut(sheet as WatchUi.BitmapResource, first as Number, last as Number, wide as Number, tall as Number, top as Number) as Array<Graphics.BufferedBitmap> {
        var made = [] as Array<Graphics.BufferedBitmap>;
        for (var k = first; k <= last; k++) {
            var picture = Graphics.createBufferedBitmap({:width => wide, :height => tall, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
            picture.getDc().drawBitmap(-k * wide, -top, sheet);
            made.add(picture);
        }
        return made;
    }

    private function whole(id as ResourceId) as Graphics.BufferedBitmap {
        return copied(id, Graphics.ALPHA_BLENDING_PARTIAL);
    }

    private function copied(id as ResourceId, edges as Graphics.AlphaBlending) as Graphics.BufferedBitmap {
        var picture = Kit.decoded(id);
        var out = Graphics.createBufferedBitmap({:width => picture.getWidth(), :height => picture.getHeight(), :alphaBlending => edges}).get() as Graphics.BufferedBitmap;
        out.getDc().drawBitmap(0, 0, picture);
        return out;
    }
}
