import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

typedef Picture as Graphics.BufferedBitmap;

enum { LIGHT_TREES, LIGHT_BEAM, LIGHT_TAIL, LIGHT_TAIL_BRAKE, LIGHT_BRAKE, LIGHT_SWEEP, LIGHT_SHEEN }

// One kind of flat square, photographed at many slants.
class Family {
    var wide as Number;
    var tall as Number;
    // By cell of the table of slants, the nearest picture, and its height / the length on the screen of the square's left edge.
    var cells as Array<Array> = [] as Array<Array>;
    private var mShots as Array<Array> = [] as Array<Array>;
    private var mStretch as Array<Numeric>;
    private var mNearest as Array<Number>;

    function initialize(i as Number, stretch as Array<Numeric>, nearest as Array<Number>) {
        wide = FAMILY_WIDE[i];
        tall = FAMILY_TALL[i];
        mStretch = stretch;
        mNearest = nearest;
    }

    // Returns whether every picture is in.
    function fill(pictures as Array<Picture>) as Boolean {
        var shots = mShots;
        for (var i = 0; i < pictures.size(); i++) { shots.add([pictures[i], mStretch[shots.size()].toFloat()] as Array); }
        if (shots.size() < mStretch.size()) { return false; }
        var nearest = mNearest;
        var many = nearest.size();
        var found = new [many] as Array<Array>;
        for (var i = 0; i < many; i++) { found[i] = shots[nearest[i]]; }
        cells = found;
        return true;
    }

    // Puts a number more behind each picture.
    function note(more as Array<Numeric>) as Void {
        for (var i = 0; i < more.size(); i++) { mShots[i].add(more[i].toFloat()); }
    }
}

const LOOKUPS_A_TURN = 288;

// One slant of one kind of wall at one size: its picture, 1 / the picture's width, metres high, and metres high / the picture's height.
typedef Panel as Array;
// Slants kept for each wall: the steepest to each side of the middle one.
const MOST_SLANT = 7;

// The photographs of one model, by size and then by how far it is turned to its own right, seen from behind.
class Views {
    // For each size: pixels a metre, where the nearest view for each part of a turn is (or null for a flat card), then picture, foot x and foot y of each view.
    var shots as Array<Array> = [] as Array<Array>;
    // The scale from which the large pictures serve.
    var near as Float = 0.0;
    var card as Boolean = true;
    private var mSpecs as Array;

    function initialize(specs as Array) {
        mSpecs = specs;
        if (specs.size() > 1) { near = 1.3 * ((specs[1] as Array)[0] as Numeric).toFloat(); }
    }

    function load(id as ResourceId) as Void {
        var spec = mSpecs[shots.size()] as Array;
        var rows = spec[1] as Array<Numeric>;
        var sheet = Kit.decoded(id);
        var made = [(spec[0] as Numeric).toFloat(), null] as Array;
        var many = rows.size() / 7;
        for (var i = 0; i < rows.size(); i += 7) {
            var picture = Kit.blank(rows[i + 1] as Number, rows[i + 2] as Number);
            picture.getDc().drawBitmap(-(rows[i + 5] as Number), -(rows[i + 6] as Number), sheet);
            made.add(picture);
            made.add(rows[i + 3].toFloat());
            made.add(rows[i + 4].toFloat());
        }
        if (many > 1) {
            card = false;
            // Views run from 0 to half a turn, and their mirror images serve the other half.
            var found = new [LOOKUPS_A_TURN + 1] as Array<Number>;
            var at = 0;
            for (var k = 0; k <= LOOKUPS_A_TURN / 2; k++) {
                var turn = k * TURN / LOOKUPS_A_TURN;
                while (at < many - 1 && rows[7 * at].toFloat() + rows[7 * at + 7].toFloat() < 2 * turn) { at++; }
                found[LOOKUPS_A_TURN / 2 + k] = 2 + 3 * at;
                found[LOOKUPS_A_TURN / 2 - k] = 2 + 3 * at;
            }
            made[1] = found;
        }
        shots.add(made);
    }

    // An arrow's mirror image points the other way, so the left half of a turn takes the mirror images of its twin.
    function twin(other as Views) as Void {
        for (var size = 0; size < shots.size(); size++) {
            var mine = shots[size];
            var found = mine[1] as Array<Number>?;
            if (found == null) { continue; }
            var from = other.shots[size];
            var many = mine.size();
            var shift = many - 2;
            for (var i = 2; i < many; i++) { mine.add(from[i]); }
            for (var k = 0; k < LOOKUPS_A_TURN / 2; k++) { found[k] += shift; }
        }
    }
}

// Every picture, copied to buffers, which the watch draws several times faster than resources.
class Kit {
    var families as Array<Family> = [] as Array<Family>;
    // By size, then kind, then slant.
    var walls as Array<Panel> = [] as Array<Panel>;
    var views as Array<Views> = [] as Array<Views>;
    var coupe as Coupe;
    var ground as Picture?;
    var sky as Picture?;
    var valley as Picture?;
    // The pictures of light, by LIGHT_.
    var lights as Array<Picture> = [] as Array<Picture>;
    var done as Number = 0;
    private var mSheets as Array<ResourceId> = sheets();
    private var mWalls as Array<ResourceId> = wallSheets();
    private var mSprites as Array<ResourceId> = spriteSheets();
    private var mLights as Array<ResourceId> = lightSheets();
    private var mSpecs as Array;
    private var mFamily as Number = 0;
    private var mFirst as Array<Numeric>;
    private var mView as Number = 0;

    function initialize(stretches as Array<Array<Numeric> >, tables as Array<Array<Number> >, specs as Array, cars as Array, shade as Array) {
        mSpecs = specs;
        mFirst = stretches[FAMILY_WIDE.size()];
        coupe = new Coupe(cars, shade);
        for (var i = 0; i < specs.size(); i++) { views.add(new Views(specs[i] as Array)); }
        for (var i = 0; i < FAMILY_WIDE.size(); i++) { families.add(new Family(i, stretches[i], tables[i])); }
    }

    function steps() as Number {
        return coupe.sheets() + mSheets.size() + mWalls.size() + mSprites.size() + mLights.size() + 3;
    }

    function load() as Void {
        var i = done;
        // The largest first, while there is most room to decode them.
        if (i < coupe.sheets()) {
            coupe.load();
            done++;
            return;
        }
        i -= coupe.sheets();
        done++;
        if (i == 0) {
            ground = whole(Rez.Drawables.ground);
            return;
        } else if (i == 1) {
            sky = whole(Rez.Drawables.mountains);
            return;
        } else if (i == 2) {
            valley = whole(Rez.Drawables.valley);
            return;
        }
        i -= 3;
        var last = mSheets.size() + mWalls.size() + mSprites.size();
        if (i < mSheets.size()) {
            var family = families[mFamily];
            if (family.fill(cut(mSheets[i], family.wide, family.tall))) {
                if (mFamily == FIRST_ROAD) { family.note(mFirst); }
                mFamily++;
            }
        } else if (i < mSheets.size() + mWalls.size()) {
            i -= mSheets.size();
            var high = WALL_HIGH[i % WALL_KINDS];
            var made = cut(mWalls[i], WALL_WIDE[i], WALL_TALL[i]);
            var most = WALL_SLANTS[i];
            for (var g = -MOST_SLANT; g <= MOST_SLANT; g++) {
                walls.add([made[(g < -most ? -most : g > most ? most : g) + most], 1.0 / WALL_WIDE[i], high, high / WALL_TALL[i]] as Panel);
            }
        } else if (i < last) {
            if (views[mView].shots.size() == (mSpecs[mView] as Array).size()) { mView++; }
            views[mView].load(mSprites[i - mSheets.size() - mWalls.size()]);
            if (i == last - 1) {
                var left = views[ARROW_LEFT_VIEWS];
                views[ARROW_VIEWS].twin(left);
                left.twin(views[ARROW_VIEWS]);
            }
        } else {
            i -= last;
            lights.add(i == LIGHT_SHEEN ? soft(Kit.decoded(mLights[i]), 0, 0, 0) : i == LIGHT_TREES ? twice(mLights[i]) : whole(mLights[i]));
        }
    }

    private function cut(id as ResourceId, wide as Number, tall as Number) as Array<Picture> {
        var sheet = Kit.decoded(id);
        var made = [] as Array<Picture>;
        for (var x = 0; x < sheet.getWidth(); x += wide) {
            var picture = blank(wide, tall);
            picture.getDc().drawBitmap(-x, 0, sheet);
            made.add(picture);
        }
        return made;
    }

    // Decoded before it returns: a full pool throws here, where it can be caught. Later, in a draw, it would end the app.
    static function decoded(id as ResourceId) as WatchUi.BitmapResource {
        return (WatchUi.loadResource(id) as Graphics.BitmapReference).get() as WatchUi.BitmapResource;
    }

    static function blank(wide as Number, tall as Number) as Picture {
        return Graphics.createBufferedBitmap({:width => wide, :height => tall, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Picture;
    }

    // A cut from a sheet, `x` pixels in, or all of it if `wide` is 0. Keeps every shade of see-through, at twice the memory.
    static function soft(from as WatchUi.BitmapResource, x as Number, wide as Number, tall as Number) as Picture {
        var out = Graphics.createBufferedBitmap({:width => wide > 0 ? wide : from.getWidth(), :height => wide > 0 ? tall : from.getHeight(), :alphaBlending => Graphics.ALPHA_BLENDING_FULL}).get() as Picture;
        out.getDc().drawBitmap(-x, 0, from);
        return out;
    }

    // Beside itself, for what goes on all round.
    static function twice(id as ResourceId) as Picture {
        var from = Kit.decoded(id);
        var out = blank(2 * from.getWidth(), from.getHeight());
        out.getDc().drawBitmap(0, 0, from);
        out.getDc().drawBitmap(from.getWidth(), 0, from);
        return out;
    }

    static function whole(id as ResourceId) as Picture {
        var from = Kit.decoded(id);
        var out = blank(from.getWidth(), from.getHeight());
        out.getDc().drawBitmap(0, 0, from);
        return out;
    }
}
