import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

// Past these many squares a face is small enough for the next smaller pictures.
const MIDDLE_FROM = 1.7;
const FAR_FROM = 4.0;
// How far a wall's edge may land from its true row, in pixels.
const WRONG_ROWS = 3.0;
const MOST_SLICES = 14;
const SMEARED_FROM = 7;
// Past these many squares the nearest slant is never wrong enough to need slices.
const WHOLE_FROM = 3.1;
const WATER_WHOLE_FROM = 2.4;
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
const HALL_GLIMMER = 0xC89078;
const SLIVER = 0.5;
const NARROWEST = 0.05;
// e to the power of STEP, and of half of it.
const SLANT = 1.1502738;
const SLANT_HALF = 1.0725082;

function dimmed(tint as Number, part as Float) as Number {
    return ((tint >> 16) * part).toNumber() << 16 | ((tint >> 8 & 255) * part).toNumber() << 8 | ((tint & 255) * part).toNumber();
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
    var dark as Boolean = false;
    var sector as Number = 0;
    var focal as Float;
    var horizon as Float;
    // How high the camera is, in squares.
    var eye as Float = EYE;
    var middle as Float;
    // -1 while drawing what water at the low floor's height shows: the same, upside down below it.
    var flip as Float = 1.0;
    private var mHigh as Number;
    // By size, then part, in one row.
    private var mPictures as Array<Array<Graphics.BufferedBitmap?> > = [] as Array<Array<Graphics.BufferedBitmap?> >;
    private var mEyeRow as Array<Float> = [] as Array<Float>;
    // The height on the screen of one row of the picture, one square away and halved.
    private var mUnit as Array<Float> = [] as Array<Float>;
    // The same and more for `face`, together as the watch takes longer to read a field than to work out a wall. Without the largest pictures or the smallest it has the middle ones.
    private var mSheets as Array<Array> = [] as Array<Array>;
    private var mSlants as Array<Float>;
    private var mTints as Array<Number>;
    private var mDim as Array<Number> = [] as Array<Number>;
    private var mLights as Lights;
    private var mLitTall as Array<Number> = [] as Array<Number>;
    private var mShineMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mShineLook as Strip;
    // How many the level has. They go by their place among those from here on.
    private var mParts as Number;
    private var mShines as Array<Array<Graphics.BufferedBitmap> > = [] as Array<Array<Graphics.BufferedBitmap> >;
    var door as Number;
    var crack as Number;
    var lantern as Lantern?;
    var stairs as Stairs?;
    // What the steps are lit by: the lantern, or in a hall as if there was one.
    var glimmer as Lantern?;
    private var mRail as Number;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mPlainLook as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode };
    private var mLook as Strip;

    function initialize(kit_ as Kit, eyeLevel as Level, lights as Lights, width as Number, height as Number) {
        kit = kit_;
        level = eyeLevel;
        mLights = lights;
        focal = width / 2.0;
        middle = width / 2.0;
        horizon = height / 2.0;
        mHigh = height;
        mSlants = kit.slants;
        mParts = level.parts.size();
        door = level.parts.indexOf(DOOR_PART);
        crack = level.parts.indexOf(CRACK_PART);
        mRail = level.parts.indexOf(RAIL_PART);
        lantern = level.cellar ? new Lantern(level.lantern) : null;
        glimmer = level.tall ? new Lantern(HALL_GLIMMER) : lantern;
        if (glimmer != null) { stairs = new Stairs(kit, level); }
        mTints = level.tints;
        for (var i = 0; i < mTints.size(); i++) { mDim.add(dimmed(mTints[i], DARK_PART)); }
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
            mSheets.add([mPictures[which], SHEET_TALL[size][p], mUnit[which], mEyeRow[which], focal * (level.tall && TALLNESS[p] > WALL ? WALL : TALLNESS[p]), SHEET_WIDE[size], size == 0]);
        }
        for (var i = 0; i < mParts; i++) {
            mShines.add(kit.lit[level.parts[i]]);
            mLitTall.add(LIT_TALL[level.parts[i]]);
        }
        mLook = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => 0, :bitmapHeight => 0, :transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_POINT};
        mPlainLook = {:transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_POINT};
        mShineLook = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => 0, :bitmapHeight => 0, :transform => mShineMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_POINT};
    }

    function start() as Void {
        faces = 0;
        slices = 0;
        lightPictures = 0;
        mTints = dark ? mDim : level.tints;
    }

    // Draws the walls from `first` to `end` of a book. `ajar` has bit 0 set, and a bit more for each door that lets anything through. The cast stands among the walls, and those in it with a rank above `last` are drawn too.
    function draw(dc as Graphics.Dc, book as Array<Number>, first as Number, end as Number, ajar as Number, cast as Cast, last as Number) as Void {
        if (first >= end && cast.next <= last) { return; }
        var faceOf = level.walls;
        var lights = mLights;
        var flips = flip;
        // Shots light the water by their pools alone, as each wall's share would take up to 5 ms.
        var reachesAhead = flips > 0 && lights.many > 0 ? lights.reachesAhead : -1.0;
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
        var wholeFrom = flips > 0 ? WHOLE_FROM : WATER_WHOLE_FROM;
        var tints = mTints;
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
            }
            var x1 = x0 + ax;
            var z1 = z0 + az;
            // The picture's sides are 45 degrees out.
            if (z0 <= x0 && z1 <= x1 || z0 <= -x0 && z1 <= -x1) { continue; }
            var z = (z0 + z1) / 2;
            var fog = z < 0 ? 0 : z >= FOGS ? FOGS - 1 : z.toNumber();
            var tint;
            if (glows == null) {
                tint = tints[f >> 15 & 248 | fog];
            } else {
                if ((f >> 14 & 15) == mRail) {
                    (stairs as Stairs).rail(dc, self);
                    continue;
                }
                // The light's fall along a wall is in its picture, against its nearer end.
                fog = ((z0 < z1 ? z0 : z1) * glowScale).toNumber();
                tint = glows[fog < 0 ? 0 : fog > glowLast ? glowLast : fog];
            }
            var lift = below + (f >> 23) * half;
            var lit = false;
            // The wall is `long` squares one way or the other from here.
            if (z < reachesAhead && (f & 31) - long < east && (f & 31) + long > west && (f >> 5 & 31) - long < north && (f >> 5 & 31) + long > south) {
                var how = lights.face(f & 31, f >> 5 & 31, run, long);
                lit = how == RELIEF_WALL && z < lights.reliefTo;
                if (how != UNLIT_WALL && !lit) { tint = lights.whole(tint); }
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
                cuts += face(dc, f >> 14 & 15, x0, z0, ax, az, from, to, tint, lit, lift, long, flips) - 1;
                plains++;
                continue;
            }
            // Far enough off to be one picture. The nearest slant, by where the ones between them lie: a logarithm takes the watch longer.
            var ratio = z1 / z0;
            var k = 0;
            if (ratio > SLANT_HALF) {
                k = ratio < SLANT_HALF * SLANT ? 1 : ratio < SLANT_HALF * SLANT * SLANT ? 2 : ratio < SLANT_HALF * SLANT * SLANT * SLANT ? 3 : 4;
            } else if (ratio * SLANT_HALF < 1) {
                ratio = z0 / z1;
                k = ratio < SLANT_HALF * SLANT ? -1 : ratio < SLANT_HALF * SLANT * SLANT ? -2 : ratio < SLANT_HALF * SLANT * SLANT * SLANT ? -3 : -4;
            }
            // Three squares would be too coarse in the smallest pictures.
            var small = z0 > FAR_FROM && z1 > FAR_FROM && (long < 3 || glows != null);
            var wide = small ? SMALL_WIDE : MIDDLE_WIDE;
            var which = (small ? parts + parts : parts) + (f >> 14 & 15);
            var slant = slants[k + MOST];
            var sx = scale + scale * x0 / z0;
            var down = units[which] * (1 / z0 + slant / z1);
            if (slant < 1) { down /= slant; }
            down *= flips;
            plainLook[:tintColor] = tint;
            // A wall at another height is the same picture leaned, as 1 / depth is even along the screen.
            var across = (scale + scale * x1 / z1 - sx + SLIVER) / wide;
            var lean = lift * (1 / z0 - 1 / z1) / wide;
            if (PACKED) {
                var column = (k + MOST) % SHEET_SLANTS * wide;
                var look = mLook;
                look[:bitmapX] = column;
                look[:bitmapWidth] = wide;
                look[:bitmapHeight] = mSheets[which][1] as Number;
                look[:tintColor] = tint;
                matrix.setMatrix([across, 0.0, sx - across * column, lean, down, eyeLevel - down * eyeRows[which] - lift / z0 - lean * column]);
                dc.drawBitmap2(0, 0, pictures[which][k + MOST] as Graphics.BufferedBitmap, look);
            } else {
                matrix.setMatrix([across, 0.0, sx, lean, down, eyeLevel - down * eyeRows[which] - lift / z0]);
                dc.drawBitmap2(0, 0, pictures[which][k + MOST] as Graphics.BufferedBitmap, plainLook);
            }
            plains++;
        }
        while (next > last) {
            next = cast.drawPast(dc, self, last, flips);
            if (cast.leaf != null) { cuts += leaf(dc, cast); }
        }
        faces += plains;
        slices += plains + cuts;
    }

    private function leaf(dc as Graphics.Dc, cast as Cast) as Number {
        var at = cast.leaf as Array<Float>;
        cast.leaf = null;
        faces++;
        return face(dc, (cast.ajar as Door).kind == CRACK ? crack : door, at[0], at[1], at[2], at[3], at[4], at[5], cast.doorTint(), cast.doorLit, (EYE - eye + (cast.ajar as Door).z) * focal, 1, 1.0);
    }

    // Finds a wall anywhere, running along the way `side` faces, of which only part `from` to part `to` is there: what `face` needs to know of it, or null if it isn't in view.
    function stand(left as Float, foot as Float, side as Number, from as Float, to as Float) as Array<Float>? {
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
    function face(dc as Graphics.Dc, part as Number, x0 as Float, z0 as Float, ax as Float, az as Float, from as Float, to as Float, tint as Number, lit as Boolean, lift as Float, long as Number, flip as Float) as Number {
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
        var sheet = mSheets[(nearest > FAR_FROM && k <= SMALL_MOST && k >= -SMALL_MOST ? SMALLEST : nearest > MIDDLE_FROM ? 1 : 0) * mParts + part];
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
        if (reach > mHigh) { reach = mHigh; }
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
        var unit = (sheet[2] as Float) / least * flip;
        var eyeRow = sheet[3] as Float;
        var look = mLook;
        look[:tintColor] = tint;
        look[:bitmapHeight] = sheet[1] as Number;
        var matrix = mMatrix;
        // The largest pictures lie seven to a sheet.
        var column = PACKED || sheet[6] as Boolean ? (k + MOST) % SHEET_SLANTS * wide : 0;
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
        return many;
    }
}
