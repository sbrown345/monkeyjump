import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

// Past these many squares a face is small enough for the next smaller pictures.
const MIDDLE_FROM = 1.7;
const FAR_FROM = 4.0;
// The least numbers of walls whose foot is over the floor, and of those that bring a loft.
const WALL_RAISED = 1 << 24;
const WALL_LOFTED = 1 << 27;
// How far a wall's edge may land from its true row, in pixels.
const WRONG_ROWS = 3.0;
const MOST_SLICES = 14;
const SMEARED_FROM = 7;
// Past these many squares the nearest slant is never wrong enough to need slices.
const WHOLE_FROM = 3.1;
const WATER_WHOLE_FROM = 2.4;
const HOLE_WHOLE_FROM = 1.7;
// Past these many squares a lit wall only changes its tint.
const RELIEF_TO = 3.0;
const FAR_RELIEF_TO = 4.6;
// How wide a slice of a lit wall may be on the screen, so that the light fades along it.
const LIT_PIXELS = 130;
const FINE_LIT_PIXELS = 85;
const CLOSE_LIT_PIXELS = 60;
// How wide a slice may be of a wall that runs past the player with a lantern, and how many it may take.
const FADE_PIXELS = 100;
const MOST_FADES = 3;
const MOST_DIMS = 16;
const HALL_GLIMMER = 0xC89078;
// How near a wall gets crisp rails, and how high those are, in squares.
const EDGES_TO = 0.9;
const EDGE_HIGH = 0.06;
const EDGE_OUT = 0.018;
const SLIVER = 0.5;
const NARROWEST = 0.05;
// What `Lights.face` adds to the side of a wall that stands across a square.
const ACROSS_SQUARE = 4;
// e to the power of STEP, and of half of it.
const SLANT = 1.1502738;
const SLANT_HALF = 1.0725082;

function dimmed(tint as Number, part as Float) as Number {
    return ((tint >> 16) * part).toNumber() << 16 | ((tint >> 8 & 255) * part).toNumber() << 8 | ((tint & 255) * part).toNumber();
}

function multiplied(tint as Number, by as Number) as Number {
    return (tint >> 16) * (by >> 16) / 255 << 16 | (tint >> 8 & 255) * (by >> 8 & 255) / 255 << 8 | (tint & 255) * (by & 255) / 255;
}

class Walls {
    var kit as Kit;
    var level as Level;
    var faces as Number = 0;
    var slices as Number = 0;
    var lightPictures as Number = 0;
    var x as Float = 0.0;
    var y as Float = 0.0;
    var sin as Float = 0.0;
    var cos as Float = 1.0;
    var heading as Float = 0.0;
    // How much of the lamps' light there is.
    var bright as Float = 1.0;
    var sector as Number = 0;
    var focal as Float;
    // Where on the screen what is as high as the eye shows: in its middle, unless the view is tipped.
    var horizon as Float;
    var pixelsDown as Float = 0.0;
    var half as Float;
    // How high the camera is, in squares.
    var eye as Float = EYE;
    var middle as Float;
    // -1 while drawing what water at the low floor's height shows: the same, upside down below it.
    var flip as Float = 1.0;
    // How much of a wall's height can show: more than the screen's in a view that is tipped.
    var high as Float;
    // By size, then part, in one row.
    private var mPictures as Array<Array<Graphics.BufferedBitmap> > = [] as Array<Array<Graphics.BufferedBitmap> >;
    private var mEyeRow as Array<Float> = [] as Array<Float>;
    // The height on the screen of one row of the picture, one square away and halved.
    private var mUnit as Array<Float> = [] as Array<Float>;
    // The same and more for `face`, together as the watch takes longer to read a field than to work out a wall. Without the largest pictures or the smallest it has the middle ones.
    private var mSheets as Array<Array> = [] as Array<Array>;
    // Those, and what light catches, as they are and as they were at the level's other time.
    private var mTimes as Array<Array<Array> > = [] as Array<Array<Array> >;
    private var mSlants as Array<Float>;
    private var mTints as Array<Number>;
    // The level's tints at each brightness there has been.
    private var mDims as Dictionary<Float, Array<Number> > = {} as Dictionary<Float, Array<Number> >;
    private var mMurk as Array<Number> = [] as Array<Number>;
    private var mLights as Lights;
    private var mLitTall as Array<Number> = [] as Array<Number>;
    private var mShineMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mShineLook as Strip;
    // How many the level has. They go by their place among those from here on.
    private var mParts as Number;
    private var mShines as Array<Array<Graphics.BufferedBitmap> > = [] as Array<Array<Graphics.BufferedBitmap> >;
    // For each kind of door, its part.
    private var mLeaves as Array<Number>;
    var lantern as Lantern?;
    var stairs as Stairs?;
    // What the steps are lit by: the lantern, or in a hall as if there was one.
    var glimmer as Lantern?;
    private var mRail as Number;
    // Of each part: the colour of its rails, or 0, and how high it is.
    private var mRails as Array<Number> = [] as Array<Number>;
    private var mTallness as Array<Float> = [] as Array<Float>;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mPlainLook as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode };
    private var mLook as Strip;
    // Cut out of the wall in hand.
    // How many times as tall as its picture a wall is drawn.
    private var mGrown as Float = 1.0;
    private var mHole as Hole?;
    // For a view through a hole: where that is, which way it faces and how far to its left and right it shows, for each square ahead.
    var past as Array<Float>?;

    function initialize(kit_ as Kit, eyeLevel as Level, lights as Lights, width as Number, height as Number) {
        kit = kit_;
        level = eyeLevel;
        mLights = lights;
        focal = width / 2.0;
        middle = width / 2.0;
        half = height / 2.0;
        horizon = half;
        high = 2 * half;
        mSlants = kit.slants;
        mParts = level.parts.size();
        mLeaves = level.leaves;
        mRail = level.parts.indexOf(RAIL_PART);
        lantern = level.lantern != 0 ? new Lantern(level.lantern, LANTERN_DIES) : null;
        glimmer = level.tall || level.cellar && lantern == null ? new Lantern(HALL_GLIMMER, 0.0) : lantern;
        if (glimmer != null && !level.flat) { stairs = new Stairs(kit, level); }
        mTints = level.tints;
        mDims[1.0] = mTints;
        if (level.mirrors.size() > 0 && lantern == null) { mMurk = dim(mTints, MURK); }
        for (var size = 0; size < SHEET_WIDE.size(); size++) {
            for (var i = 0; i < mParts; i++) {
                var p = level.parts[i];
                var tall = SHEET_TALL[size][p];
                mPictures.add(kit.pictures[size][p]);
                mEyeRow.add((tall * (TALLNESS[p] - EYE) / TALLNESS[p]).toFloat());
                mUnit.add(focal * TALLNESS[p] / tall / 2);
            }
        }
        for (var i = 0; i < SHEET_WIDE.size() * mParts; i++) {
            var which = mPictures[i].size() > 0 ? i : mParts + i % mParts;
            var size = which / mParts;
            var p = level.parts[i % mParts];
            // The top of a hall's walls is too dark to show a step.
            mSheets.add([mPictures[which], SHEET_TALL[size][p], mUnit[which], mEyeRow[which], focal * (level.tall && TALLNESS[p] > WALL ? WALL : TALLNESS[p]), SHEET_WIDE[size], size == 0, size == 0 ? MOST : size == SMALL ? SMALL_MOST : kit.steepest[p]]);
        }
        for (var i = 0; i < mParts; i++) {
            mShines.add(kit.lit[level.parts[i]]);
            mRails.add(RAILED.indexOf(level.parts[i]) < 0 ? 0 : RAIL_COLOUR);
            mTallness.add(TALLNESS[level.parts[i]]);
            mLitTall.add(LIT_TALL[level.parts[i]]);
        }
        var then = level.then;
        if (then.size() > 0) {
            var was = [[], [], []] as Array<Array>;
            for (var i = 0; i < mSheets.size(); i++) {
                var from = i - i % mParts + then[i % mParts];
                was[0].add(mSheets[from]);
                was[1].add(mPictures[from]);
            }
            for (var i = 0; i < mParts; i++) { was[2].add(mShines[then[i]]); }
            mTimes = [[mSheets, mPictures, mShines] as Array<Array>, was];
        }
        mLook = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => 0, :bitmapHeight => 0, :transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_POINT};
        mPlainLook = {:transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_POINT};
        mShineLook = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => 0, :bitmapHeight => 0, :transform => mShineMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_POINT};
    }

    // Puts on what the walls were like at the level's other time, or takes it off.
    function wear(then as Boolean) as Void {
        var time = mTimes[then ? 1 : 0];
        mSheets = time[0] as Array<Array>;
        mPictures = time[1] as Array<Array<Graphics.BufferedBitmap> >;
        mShines = time[2] as Array<Array<Graphics.BufferedBitmap> >;
    }

    function start() as Void {
        faces = 0;
        slices = 0;
        lightPictures = 0;
        // Those of the emergency lamps are dark already.
        var tints = level.alarmed ? level.tints : at(bright);
        if (mTints != tints && level.mirrors.size() > 0 && lantern == null) { mMurk = dim(tints, MURK); }
        mTints = tints;
    }

    function at(part as Float) as Array<Number> {
        var tints = mDims[part];
        if (tints == null) {
            tints = dim(level.tints, part);
            if (mDims.size() >= MOST_DIMS) { mDims = {1.0 => level.tints} as Dictionary<Float, Array<Number> >; }
            mDims[part] = tints;
        }
        return tints;
    }

    private function dim(tints as Array<Number>, part as Float) as Array<Number> {
        var out = [] as Array<Number>;
        for (var i = 0; i < tints.size(); i++) { out.add(dimmed(tints[i], part)); }
        return out;
    }

    // Draws the walls from `first` to `end` of a book. `ajar` has bit 0 set, and a bit more for each door that lets anything through. The cast stands among the walls, and those in it with a rank above `last` are drawn too.
    function draw(dc as Graphics.Dc, book as Array<Number>, first as Number, end as Number, ajar as Number, cast as Cast, last as Number) as Void {
        if (first >= end && cast.next <= last) { return; }
        var faceOf = level.walls;
        var lights = mLights;
        var flips = flip;
        // Shots light the water by their pools alone, as each wall's share would take too long. The sides of a pit, which fade to black, are too deep in the stack for them.
        var reachesAhead = flips > 0 && last < HIGHEST_RANK && lights.many > 0 ? lights.reachesAhead : -1.0;
        var west = 0.0;
        var south = 0.0;
        var east = 0.0;
        var north = 0.0;
        if (reachesAhead > 0) {
            west = lights.west;
            south = lights.south;
            east = lights.east;
            north = lights.north;
        }
        var through = past;
        var toLeft = 0.0;
        var toRight = 0.0;
        if (through != null) {
            toLeft = through[4];
            toRight = through[5];
        }
        var wholeFrom = through != null ? HOLE_WHOLE_FROM : flips > 0 ? WHOLE_FROM : WATER_WHOLE_FROM;
        var tints = flips > 0 ? mTints : mMurk;
        var rail = mRail;
        var next = cast.next;
        var s = sin;
        var c = cos;
        var px = x;
        var py = y;
        var scale = focal;
        var eyeLevel = horizon;
        var parts = mParts;
        var pictures = mPictures;
        var slants = mSlants;
        var units = mUnit;
        var eyeRows = mEyeRow;
        var plainLook = mPlainLook;
        var matrix = mMatrix;
        var glows = null as Array<Number>?;
        var glowScale = 0.0;
        var glowLast = 0;
        if (lantern != null) {
            glows = flips > 0 ? (lantern as Lantern).tints : (lantern as Lantern).murk;
            glowScale = (lantern as Lantern).scale;
            glowLast = (lantern as Lantern).last;
        }
        var plains = 0;
        var cuts = 0;
        // How much higher than in the pictures a wall is, one square away on the screen.
        var below = (EYE - flips * eye) * scale * flips;
        var half = flips * scale / 2;
        for (var i = first; i < end; i++) {
            var f = book[i];
            if ((f >> 20 & ajar) == 0) { continue; }
            var rank = f >> 10 & 1023;
            while (next > rank) {
                next = cast.drawPast(dc, self, rank, flips);
                if (cast.leaf != null) { cuts += leaf(dc, cast); }
            }
            f = faceOf[f & 1023];
            var dx = (f & 31) - px;
            var dy = (f >> 5 & 31) - py;
            var x0 = dx * c - dy * s;
            var z0 = dx * s + dy * c;
            var run = f >> 10 & 3;
            var ax = run == 0 ? c : run == 1 ? -c : run == 2 ? s : -s;
            var az = run == 0 ? s : run == 1 ? -s : run == 2 ? -c : c;
            var long = f >> 12 & 3;
            if (long > 1) {
                ax *= long;
                az *= long;
            } else if (long == 0) {
                // Across a square at 45 degrees.
                ax = run == 0 ? c + s : run == 1 ? -c - s : run == 2 ? c - s : s - c;
                az = run == 0 ? s - c : run == 1 ? c - s : run == 2 ? s + c : -s - c;
                run += ACROSS_SQUARE;
                long = 2 * ROOT_HALF;
            }
            var x1 = x0 + ax;
            var z1 = z0 + az;
            // To one side of what the hole shows, or with its back turned.
            if (through != null && (x0 < z0 * toLeft && x1 < z1 * toLeft || x0 > z0 * toRight && x1 > z1 * toRight || x1 * z0 <= x0 * z1)) { continue; }
            // The picture's sides are 45 degrees out.
            if (z0 <= x0 && z1 <= x1 || z0 <= -x0 && z1 <= -x1) { continue; }
            var z = (z0 + z1) / 2;
            var fog = z < 0 ? 0 : z >= FOGS ? FOGS - 1 : z.toNumber();
            var tint;
            if ((f >> 14 & 31) == rail) {
                (stairs as Stairs).rail(dc, self);
                continue;
            }
            if (glows == null) {
                tint = tints[f >> 16 & 248 | fog];
            } else {
                // The light's fall along a wall is in its picture, against its nearer end.
                fog = ((z0 < z1 ? z0 : z1) * glowScale).toNumber();
                tint = glows[fog < 0 ? 0 : fog > glowLast ? glowLast : fog];
            }
            var lift = below;
            if (f < 0 || f >= WALL_RAISED) {
                lift += (f >= WALL_LOFTED ? f >> 24 & 7 : f >> 24) * half;
                // Its foot is over the top of the screen.
                if (f > 0 && flips > 0 && lift - EYE * scale > eyeLevel * (z0 > z1 ? z0 : z1)) { continue; }
            }
            var lit = false;
            // The wall is `long` squares one way or the other from here.
            if (z < reachesAhead && (f & 31) - long < east && (f & 31) + long > west && (f >> 5 & 31) - long < north && (f >> 5 & 31) + long > south) {
                var bright = lights.tinted(tint, f & 31, f >> 5 & 31, run, long, z < lights.reliefTo);
                if (bright < 0) {
                    lights.face(f & 31, f >> 5 & 31, run, long);
                    lit = true;
                } else {
                    tint = bright;
                }
            }
            if (z0 <= wholeFrom || z1 <= wholeFrom || lit) {
                var from = 0.0;
                var to = 1.0;
                if (z0 < x0 || z1 < x1 || z0 < -x0 || z1 < -x1) {
                    var in0 = x0 + z0;
                    var in1 = x1 + z1;
                    if (in0 <= 0) {
                        from = in0 / (in0 - in1);
                    } else if (in1 <= 0) {
                        to = in0 / (in0 - in1);
                    }
                    in0 = z0 - x0;
                    in1 = z1 - x1;
                    if (in1 <= 0) {
                        in0 = in0 / (in0 - in1);
                        if (in0 < to) { to = in0; }
                    } else if (in0 <= 0) {
                        in0 = in0 / (in0 - in1);
                        if (in0 > from) { from = in0; }
                    }
                    if (to - from < 0.004) { continue; }
                }
                cuts += face(dc, f >> 14 & 31, x0, z0, ax, az, from, to, tint, lit, lift, long, flips) - 1;
                // The loft's foot can be over the top of the screen.
                if (f >= WALL_LOFTED && (flips < 0 || lift + (WALL - EYE) * scale <= eyeLevel * (z0 > z1 ? z0 : z1))) { cuts += face(dc, level.lofts[(f >> 27) - 1], x0, z0, ax, az, from, to, tint, false, lift + WALL * scale * flips, long, flips); }
                plains++;
                continue;
            }
            // Far enough off to be one picture. The nearest slant, by where the ones between them lie: a logarithm takes the watch longer.
            // Few locals from here on, as this is as deep as the watch's stack goes for a lit wall.
            var ratio = z1 / z0;
            var k = MOST;
            if (ratio > SLANT_HALF) {
                k += ratio < SLANT_HALF * SLANT ? 1 : ratio < SLANT_HALF * SLANT * SLANT ? 2 : ratio < SLANT_HALF * SLANT * SLANT * SLANT ? 3 : 4;
            } else if (ratio * SLANT_HALF < 1) {
                ratio = z0 / z1;
                k -= ratio < SLANT_HALF * SLANT ? 1 : ratio < SLANT_HALF * SLANT * SLANT ? 2 : ratio < SLANT_HALF * SLANT * SLANT * SLANT ? 3 : 4;
            }
            // Three squares would be too coarse in the smallest pictures.
            var wide = z0 > FAR_FROM && z1 > FAR_FROM && (long < 3 || glows != null) ? SMALL_WIDE : MIDDLE_WIDE;
            var which = (wide == SMALL_WIDE ? parts + parts : parts) + (f >> 14 & 31);
            ratio = slants[k];
            var down = units[which] * (1 / z0 + ratio / z1);
            if (ratio < 1) { down /= ratio; }
            down *= flips;
            ratio = scale + scale * x0 / z0;
            plainLook[:tintColor] = tint;
            // A wall at another height is the same picture leaned, as 1 / depth is even along the screen.
            matrix.setMatrix([(scale + scale * x1 / z1 - ratio + SLIVER) / wide, 0.0, ratio, lift * (1 / z0 - 1 / z1) / wide, down, eyeLevel - down * eyeRows[which] - lift / z0]);
            dc.drawBitmap2(0, 0, pictures[which][k], plainLook);
            plains++;
            if (f >= WALL_LOFTED) {
                down /= units[which];
                which += level.lofts[(f >> 27) - 1] - (f >> 14 & 31);
                down *= units[which];
                lift += WALL * scale * flips;
                matrix.setMatrix([(scale + scale * x1 / z1 - ratio + SLIVER) / wide, 0.0, ratio, lift * (1 / z0 - 1 / z1) / wide, down, eyeLevel - down * eyeRows[which] - lift / z0]);
                dc.drawBitmap2(0, 0, pictures[which][k], plainLook);
                cuts++;
            }
        }
        while (next > last) {
            next = cast.drawPast(dc, self, last, flips);
            if (cast.leaf != null) { cuts += leaf(dc, cast); }
        }
        faces += plains;
        slices += plains + cuts;
    }

    // A book without the walls that are behind a hole, which `at` tells of as `past`.
    function before(book as Array<Number>, at as Array<Float>) as Array<Number> {
        var out = book.slice(0, BOOK_HEAD);
        for (var i = BOOK_HEAD; i < book.size(); i++) {
            var f = level.walls[book[i] & 1023];
            var run = f >> 10 & 3;
            var from = ((f & 31) - at[0]) * at[2] + ((f >> 5 & 31) - at[1]) * at[3];
            var to = from + (run == 0 ? at[2] : run == 1 ? -at[2] : run == 2 ? -at[3] : at[3]) * (f >> 12 & 3);
            if (from > 0.01 || to > 0.01) { out.add(book[i]); }
        }
        return out;
    }

    // Draws one of the level's walls again, with a hole in it.
    function patch(dc as Graphics.Dc, f as Number, hole as Hole) as Void {
        var side = f >> 10 & 3;
        var long = f >> 12 & 3;
        var at = stand((f & 31).toFloat(), (f >> 5 & 31).toFloat(), side, long, 0.0, 1.0);
        if (at == null) { return; }
        var fog = (at[1] + at[3] / 2).toNumber();
        var tint = mTints[f >> 16 & 248 | (fog < 0 ? 0 : fog < FOGS ? fog : FOGS - 1)];
        if (mLights.many > 0 && mLights.face(f & 31, f >> 5 & 31, side, long) != UNLIT_WALL) { tint = mLights.whole(tint); }
        mHole = hole;
        face(dc, f >> 14 & 31, at[0], at[1], at[2], at[3], at[4], at[5], tint, false, (EYE - eye) * focal, long, 1.0);
        if (f >= WALL_LOFTED) { face(dc, level.lofts[(f >> 27) - 1], at[0], at[1], at[2], at[3], at[4], at[5], tint, false, (EYE - eye + WALL) * focal, long, 1.0); }
    }

    private function leaf(dc as Graphics.Dc, cast as Cast) as Number {
        var at = cast.leaf as Array<Float>;
        cast.leaf = null;
        faces++;
        var panel = cast.panel;
        if (panel != null) {
            cast.panel = null;
            mGrown = panel[9].toFloat();
            var lift = ((EYE * mGrown - eye + panel[8]) * focal).toFloat();
            var many = isFar(at) ? plain(dc, at[0], at[1], at[0] + at[2], at[1] + at[3], panel[6] as Number, panel[7] as Number, lift, mGrown)
                : face(dc, panel[6] as Number, at[0], at[1], at[2], at[3], at[4], at[5], panel[7] as Number, false, lift, 1, 1.0);
            mGrown = 1.0;
            return many;
        }
        if (cast.ajar == null) { return face(dc, cast.wagon, at[0], at[1], at[2], at[3], at[4], at[5], cast.doorTint(lantern), cast.doorLit, (EYE - eye) * focal, 1, 1.0); }
        mHole = (cast.ajar as Door).hole;
        if (mHole == null && !cast.doorLit && lantern == null && isFar(at)) { return plain(dc, at[0], at[1], at[0] + at[2], at[1] + at[3], mLeaves[(cast.ajar as Door).leaf], cast.doorTint(null), (EYE - eye + (cast.ajar as Door).z) * focal, 1.0); }
        return face(dc, mLeaves[(cast.ajar as Door).leaf], at[0], at[1], at[2], at[3], at[4], at[5], cast.doorTint(lantern), cast.doorLit, (EYE - eye + (cast.ajar as Door).z) * focal, 1, 1.0);
    }

    // Whether a wall, as `stand` tells of it, is all in sight and as far off as those that `draw` draws in one picture.
    private function isFar(at as Array<Float>) as Boolean {
        return at[1] > WHOLE_FROM && at[1] + at[3] > WHOLE_FROM && at[4] <= 0 && at[5] >= 1;
    }

    // As `draw` does a wall that is far off, between two places to the right of the camera and ahead of it.
    function plain(dc as Graphics.Dc, x0 as Float, z0 as Float, x1 as Float, z1 as Float, part as Number, tint as Number, lift as Float, grown as Float) as Number {
        var ratio = z1 / z0;
        var k = MOST;
        if (ratio > SLANT_HALF) {
            k += ratio < SLANT_HALF * SLANT ? 1 : ratio < SLANT_HALF * SLANT * SLANT ? 2 : ratio < SLANT_HALF * SLANT * SLANT * SLANT ? 3 : 4;
        } else if (ratio * SLANT_HALF < 1) {
            ratio = z0 / z1;
            k -= ratio < SLANT_HALF * SLANT ? 1 : ratio < SLANT_HALF * SLANT * SLANT ? 2 : ratio < SLANT_HALF * SLANT * SLANT * SLANT ? 3 : 4;
        }
        var isSmall = z0 > FAR_FROM && z1 > FAR_FROM;
        var wide = isSmall ? SMALL_WIDE : MIDDLE_WIDE;
        var which = (isSmall ? mParts + mParts : mParts) + part;
        ratio = mSlants[k];
        var down = mUnit[which] * grown * (1 / z0 + ratio / z1);
        if (ratio < 1) { down /= ratio; }
        var scale = focal;
        var left = scale + scale * x0 / z0;
        var look = mPlainLook;
        look[:tintColor] = tint;
        mMatrix.setMatrix([(scale + scale * x1 / z1 - left + SLIVER) / wide, 0.0, left, lift * (1 / z0 - 1 / z1) / wide, down, horizon - down * mEyeRow[which] - lift / z0]);
        dc.drawBitmap2(0, 0, mPictures[which][k], look);
        return 1;
    }

    // Finds a wall anywhere, running along the way `side` faces for so many squares, of which only part `from` to part `to` is there: what `face` needs to know of it, or null if it isn't in view.
    function stand(left as Float, foot as Float, side as Number, long as Number, from as Float, to as Float) as Array<Float>? {
        var dx = left - x;
        var dy = foot - y;
        var x0 = dx * cos - dy * sin;
        var z0 = dx * sin + dy * cos;
        var ax = side < 2 ? cos : sin;
        var az = side < 2 ? sin : -cos;
        if (side % 2 == 1) {
            ax = -ax;
            az = -az;
        }
        ax *= long;
        az *= long;
        var in0 = x0 + z0;
        var turn = ax + az;
        var cut = turn == 0 ? 0.0 : -in0 / turn;
        if (turn > 0 && cut > from) { from = cut; }
        if (turn < 0 && cut < to) { to = cut; }
        in0 = z0 - x0;
        turn = az - ax;
        cut = turn == 0 ? 0.0 : -in0 / turn;
        if (turn > 0 && cut > from) { from = cut; }
        if (turn < 0 && cut < to) { to = cut; }
        return to - from > 0.004 && z0 + az * (from + to) / 2 > 0 ? [x0, z0, ax, az, from, to] as Array<Float> : null;
    }

    // Draws a wall that starts at x0, z0, to the right of the camera and ahead of it, from part `from` to part `to` of its length. Returns how many slices that took.
    function face(dc as Graphics.Dc, part as Number, x0 as Float, z0 as Float, ax as Float, az as Float, from as Float, to as Float, tint as Number, lit as Boolean, lift as Float, long as Number or Float, flip as Float) as Number {
        var za = z0 + az * from;
        var zb = z0 + az * to;
        if (za < NARROWEST) { za = NARROWEST; }
        if (zb < NARROWEST) { zb = NARROWEST; }
        var z1 = z0 + az;
        var whole = from <= 0 && to >= 1 && z0 > NARROWEST && z1 > NARROWEST;
        var slope = Math.ln(zb / za).toFloat();
        var k = whole ? Math.round(slope / STEP).toNumber() : z0 <= NARROWEST ? MOST : z1 <= NARROWEST ? -MOST : Math.round(Math.ln(z1 / z0) / STEP).toNumber();
        if (k > MOST) { k = MOST; }
        if (k < -MOST) { k = -MOST; }
        if (lit && mShines[part].size() == 0) {
            tint = mLights.whole(tint);
            lit = false;
        }
        // The light pictures have only every other slant.
        if (lit && k % 2 != 0) { k += slope > k * STEP && k < MOST ? 1 : -1; }
        var nearest = za < zb ? za : zb;
        var sheet = mSheets[(nearest > FAR_FROM ? 2 : nearest > MIDDLE_FROM ? 1 : 0) * mParts + part];
        if (k > SMALL_MOST || k < -SMALL_MOST) {
            if (k > sheet[7] as Number) { k = sheet[7] as Number; }
            if (k < -(sheet[7] as Number)) { k = -(sheet[7] as Number); }
        }
        var slant = mSlants[k + MOST];
        var bend = 1 - 1 / slant;
        // Where the ends of the part lie in the picture.
        var s0 = from;
        var s1 = to;
        if (k != 0 && !whole) {
            s0 = from <= 0 ? 0.0 : (1 - 1 / (1 + from * (slant - 1))) / bend;
            s1 = to >= 1 ? 1.0 : (1 - 1 / (1 + to * (slant - 1))) / bend;
        }
        // The picture's own slope over that stretch, against the wall's true one.
        var off = slope - (whole ? k * STEP : Math.ln((1 - s0 * bend) / (1 - s1 * bend)).toFloat());
        if (off < 0) { off = -off; }
        var reach = (sheet[4] as Float) / nearest;
        if (reach > high) { reach = high; }
        var many = (off * reach / (lit ? 8 * WRONG_ROWS : 4 * WRONG_ROWS)).toNumber() + 1;
        if (many > MOST_SLICES) { many = MOST_SLICES; }
        var smeared = many >= SMEARED_FROM;
        if (lit) {
            var spread = (((x0 + ax * to) / zb - (x0 + ax * from) / za) * focal / mLights.pixels).toNumber() + 1;
            if (spread > many) { many = spread; }
            if (many > MOST_SLICES) { many = MOST_SLICES; }
        }
        // The steepest pictures hold only half of the fall of the lantern's light, and the tint of each slice makes up the rest.
        var glow = null as Lantern?;
        var falls = 0.0;
        if (k == MOST || k == -MOST) {
            glow = lantern;
            if (glow != null) { falls = FALL / 2; }
        } else if (lit && lantern != null) {
            falls = FALL;
        }
        var glows = null as Array<Number>?;
        var glowScale = 0.0;
        var glowLast = 0;
        if (glow != null) {
            glows = flip > 0 ? glow.tints : glow.murk;
            glowScale = glow.scale;
            glowLast = glow.last;
            var spread = (((x0 + ax * to) / zb - (x0 + ax * from) / za) * focal / FADE_PIXELS).toNumber() + 1;
            if (spread > MOST_FADES) { spread = MOST_FADES; }
            if (spread > many) { many = spread; }
        }
        // Seen almost along it, a wall is smeared anyway, so it gets no large picture, whose slices take the watch twice as long, and no relief.
        if (smeared && sheet[6] as Boolean) { sheet = mSheets[mParts + part]; }
        var picture = (sheet[0] as Array<Graphics.BufferedBitmap>)[k + MOST];
        var wide = sheet[5] as Number;
        var first = (s0 * wide).toNumber();
        var last = Math.ceil(s1 * wide).toNumber();
        if (last > wide) { last = wide; }
        if (many > last - first) { many = last - first; }
        var least = slant < 1 ? slant : 1.0;
        var unit = (sheet[2] as Float) * mGrown / least * flip;
        var eyeRow = sheet[3] as Float;
        var look = mLook;
        look[:tintColor] = tint;
        look[:bitmapHeight] = sheet[1] as Number;
        var matrix = mMatrix;
        // The largest pictures lie seven to a sheet.
        var column = sheet[6] as Boolean ? (k + MOST) % SHEET_SLANTS * wide : 0;
        if (mHole != null) {
            picture = (mHole as Hole).cut((k + MOST) * SHEET_WIDE[0] + wide, picture, column, wide, sheet[1] as Number, sheet[3] as Float, mTallness[part], slant);
            column = 0;
            mHole = null;
        }
        var lights = null as Lights?;
        var shine = null as Strip?;
        var litLeft = null as Graphics.BufferedBitmap?;
        var litRight = null as Graphics.BufferedBitmap?;
        var litAcross = 1.0;
        var litDown = 1.0;
        if (lit) {
            lights = mLights;
        }
        if (lit && !smeared) {
            shine = mShineLook;
            var shines = mShines[part];
            litLeft = shines[(k + MOST) / LIT_EVERY];
            litRight = shines[(k + MOST) / LIT_EVERY + LIT_SLANTS];
            litAcross = wide.toFloat() / LIT_WIDE;
            litDown = (sheet[1] as Number).toFloat() / mLitTall[part];
            shine[:bitmapHeight] = mLitTall[part];
        }
        // The view is as wide each way as it is far off.
        var scale = focal;
        var level = horizon;
        var p = first;
        var q = p.toFloat() / wide;
        var zs = 1 / (1 - q * bend);
        var u = k == 0 ? q : (zs - 1) / (slant - 1);
        var zt = z0 + az * u;
        if (zt < NARROWEST) { zt = NARROWEST; }
        var sx = scale + scale * (x0 + ax * u) / zt;
        var grow = zs / zt;
        var begun = u;
        // Of the slice's left end: its depth, and its picture's.
        var zw = zt;
        var zv = zs;
        var raised = lift / zt;
        for (var i = 1; i <= many; i++) {
            var next = i == many ? last : first + (last - first) * i / many;
            q = next.toFloat() / wide;
            zs = 1 / (1 - q * bend);
            u = k == 0 ? q : (zs - 1) / (slant - 1);
            zt = z0 + az * u;
            if (zt < NARROWEST) { zt = NARROWEST; }
            var ex = scale + scale * (x0 + ax * u) / zt;
            var end = zs / zt;
            var across = (ex - sx + SLIVER) / (next - p);
            var down = unit * (grow + end);
            var top = level - down * eyeRow - raised;
            var lean = 0.0;
            if (lift != 0) {
                raised = lift / zt;
                lean = (level - down * eyeRow - raised - top) / (next - p);
            }
            matrix.setMatrix([across, 0.0, sx - across * (column + p), lean, down, top - lean * (column + p)]);
            look[:bitmapX] = column + p;
            look[:bitmapWidth] = next - p;
            if (glow != null) {
                var far = ((zt + zw) / 2 * Math.sqrt(least / ((zs + zv) / 2)) * glowScale).toNumber();
                tint = (glows as Array<Number>)[far > glowLast ? glowLast : far];
                look[:tintColor] = tint;
                zw = zt;
                zv = zs;
            }
            if (lights != null) {
                lights.at((begun + u) / 2 * long, tint, falls == 0 ? 1.0 : Math.pow(zs / least, falls).toFloat());
                look[:tintColor] = lights.flat;
            }
            dc.drawBitmap2(0, 0, picture, look);
            if (lights != null && shine != null && (lights.left != 0 || lights.right != 0)) {
                var litX = (p / litAcross).toNumber();
                shine[:bitmapX] = litX;
                shine[:bitmapWidth] = Math.ceil(next / litAcross).toNumber() - litX;
                mShineMatrix.setMatrix([across * litAcross, 0.0, sx - across * p, lean * litAcross, down * litDown, top - lean * p]);
                if (lights.left != 0 && litLeft != null) {
                    shine[:tintColor] = lights.left;
                    dc.drawBitmap2(0, 0, litLeft, shine);
                    lightPictures++;
                }
                if (lights.right != 0 && litRight != null) {
                    shine[:tintColor] = lights.right;
                    dc.drawBitmap2(0, 0, litRight, shine);
                    lightPictures++;
                }
            }
            begun = u;
            p = next;
            sx = ex;
            grow = end;
        }
        if (nearest < EDGES_TO && flip > 0 && mRails[part] != 0) { rails(dc, part, scale + scale * (x0 + ax * from) / za, sx, za, zb, lift, tint); }
        return many;
    }

    // Straight edges over the coarse pixels of a wall that is right beside the player.
    private function rails(dc as Graphics.Dc, part as Number, left as Float, right as Float, za as Float, zb as Float, lift as Float, tint as Number) as Void {
        var look = mRails[part];
        var level = horizon;
        dc.setColor((tint >> 16) * (look >> 16) >> 8 << 16 | (tint >> 8 & 255) * (look >> 8 & 255) >> 8 << 8 | (tint & 255) * (look & 255) >> 8, 0);
        var out = (EYE + EDGE_OUT) * focal - lift;
        var in = (EYE - EDGE_HIGH) * focal - lift;
        if (level + in / za < high || level + in / zb < high) { dc.fillPolygon([[left, level + out / za], [right, level + out / zb], [right, level + in / zb], [left, level + in / za]] as Array<Graphics.Point2D>); }
        out -= (mTallness[part] + 2 * EDGE_OUT) * focal;
        in = out + (EDGE_HIGH + EDGE_OUT) * focal;
        if (level + in / za < 0 && level + in / zb < 0) { return; }
        dc.fillPolygon([[left, level + out / za], [right, level + out / zb], [right, level + in / zb], [left, level + in / za]] as Array<Graphics.Point2D>);
    }
}
