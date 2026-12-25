import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const PLAN_WIDE = 512;
const PLAN_TALL = 128;
// The nearer plan, which all layers but the first share, is as fine as the photograph all the way.
const NEAR_PLAN_TALL = 256;
// Odd, so that what is straight ahead is in the middle of a column, where it bends least.
const COLUMNS = 5;
// The middle column goes on last: near the camera a pixel of the plan is large, so neighbours overlap much.
const ORDER = [0, 4, 1, 3, 2] as Array<Number>;
// Rows of the plan that a strip shows beyond its end: the next may stand lower, or the plan be from a few frames back.
const OVER = 7;
const ROWS_A_LAYER = 2;
// Depths, in metres. After the first, each layer is LAYER_RATIO nearer than the one behind it, and the last one runs on to NEAREST.
const NEAREST = 6.0;
const FARTHEST = 640.0;
const CELLS_FROM = 400.0;
const LAYER_RATIO = 2.3;
const MOUNTAINS_TO = 740.0;
const LAYERS = 5;
// From here on mountains are squares that stand still in the world. Nearer, the land is a grid that moves with the camera.
const FAR_LAYERS = 1;
const STRIP_LEAST = 2.0;
// Frames after which a plan no longer covers what the camera sees.
const STALE = 3;
const FAR_STALE = 5;
// A frame with more pieces than this leaves little time for loading.
const BUSY = 28;
// Radians a second from which the far land has to be painted faster than usual.
const TURNING = 0.1;
const QUARTER = (FAR_PX - 2) / 2;
// How much larger than it is a quarter of a square is drawn, by how twisted it is, for each of its pixels: so that neighbours overlap.
const LARGER = [1.05 / QUARTER, 1.10 / QUARTER, 1.15 / QUARTER, 1.20 / QUARTER, 1.25 / QUARTER, 1.30 / QUARTER, 1.35 / QUARTER, 1.40 / QUARTER] as Array<Float>;

// The land as the camera sees it, drawn far to near.
class Scene {
    var cells as Number = 0;
    var tried as Number = 0;
    var drawn as Number = 0;
    var strips as Number = 0;
    var turned as Number = 0;
    var sin as Float = 0.0;
    var cos as Float = 1.0;
    var rollSin as Float = 0.0;
    var rollCos as Float = 1.0;
    // Where the horizon is, in pixels below the middle before the camera rolls.
    var level as Float = 0.0;
    private var mX as Float = 0.0;
    private var mY as Float = 0.0;
    private var mLand as Land;
    var far as Distance;
    private var mHalf as Float;
    private var mPlans as Array<Picture> = [] as Array<Picture>;
    // By plan: how many frames ago it was made, the frame it was last used in, and the camera it was made for: east, north, sine and cosine.
    private var mUsed as Array<Number> = [0, 0] as Array<Number>;
    private var mFrame as Number = 0;
    private var mAge as Array<Number> = [9, 9] as Array<Number>;
    private var mFor as Array<Array<Float> > = [[0.0, 0.0, 0.0, 1.0], [0.0, 0.0, 0.0, 1.0]] as Array<Array<Float> >;
    // By plan: how the camera has moved on since: radians to the right, and metres to the right and ahead.
    private var mMoved as Array<Array<Float> > = [[0.0, 0.0, 0.0], [0.0, 0.0, 0.0]] as Array<Array<Float> >;
    private var mEdges as Array<Float> = [] as Array<Float>;
    // For each plan: pixels a metre across and along.
    private var mAcross as Array<Float> = [] as Array<Float>;
    private var mAlong as Array<Float> = [] as Array<Float>;
    // For each row: its look and matrix by column, and its constants.
    private var mLooks as Array<Array> = [] as Array<Array>;
    private var mRows as Array<Array<Float> > = [] as Array<Array<Float> >;
    private var mWhole as Array<Array> = [] as Array<Array>;
    private var mWholeRow as Array<Array<Float> > = [] as Array<Array<Float> >;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    // Mountain squares in sight for one heading, and the list and heading they are from.
    private var mSeen as Array<Number> = [] as Array<Number>;
    private var mFrom as Array<Number> = [] as Array<Number>;
    private var mSector as Number = -1;
    private var mQuarters as Array<Look> = [] as Array<Look>;
    private var mTops as Array<Float> = new [COLUMNS + 1] as Array<Float>;
    private var mFeet as Array<Float> = new [COLUMNS + 1] as Array<Float>;

    function initialize(land as Land, width as Number) {
        mLand = land;
        far = new Distance(land, width);
        mHalf = width / 2.0;
        for (var i = 0; i < 4; i++) {
            mQuarters.add({:transform => mMatrix, :bitmapX => (i & 1) * QUARTER, :bitmapY => (i >> 1) * QUARTER, :bitmapWidth => QUARTER + 2, :bitmapHeight => QUARTER + 2, :filterMode => Graphics.FILTER_MODE_BILINEAR});
        }
        mPlans = [blank(PLAN_WIDE, PLAN_TALL), blank(PLAN_WIDE, NEAR_PLAN_TALL)] as Array<Picture>;
        for (var i = 0; i < 2; i++) {
            var far = i == 0 ? FARTHEST : CELLS_FROM;
            mAcross.add(PLAN_WIDE / (2.06 * SPREAD * far));
            mAlong.add((mPlans[i].getHeight() - 3) / (far - (i == 0 ? CELLS_FROM : NEAREST)));
        }
        var z = FARTHEST;
        for (var l = 0; l < LAYERS; l++) {
            var far = l == 0 ? FARTHEST : CELLS_FROM / Math.pow(LAYER_RATIO, l - 1).toFloat();
            var end = l == LAYERS - 1 ? NEAREST : CELLS_FROM / Math.pow(LAYER_RATIO, l).toFloat();
            var step = Math.pow(far / end, 1.0 / ROWS_A_LAYER).toFloat();
            var on = l == 0 ? 0 : 1;
            var across = mAcross[on];
            var along = mAlong[on];
            var first = on == 0 ? FARTHEST : CELLS_FROM;
            for (var r = 0; r < ROWS_A_LAYER; r++) {
                mEdges.add(z);
                z = r == ROWS_A_LAYER - 1 ? end : z / step;
                var top = mEdges[mEdges.size() - 1];
                mLooks.add(columns(first, top, z, across, along, COLUMNS));
                mRows.add(row(first, top, z, across, along));
            }
            mWhole.add(columns(first, far, end, across, along, 1));
            mWholeRow.add(row(first, far, end, across, along));
        }
        mEdges.add(z);
    }

    // Pixels a metre at its middle, the plan's first depth, its own first depth, 1 / its length, and metres for each pixel of the plan, across and along.
    private function row(far as Float, top as Float, near as Float, across as Float, along as Float) as Array<Float> {
        var middle = Math.sqrt(top * near).toFloat();
        return [FOCAL / middle, far, top, 1 / (top - near), 1 / across, 1 / along] as Array<Float>;
    }

    private function columns(far as Float, top as Float, near as Float, across as Float, along as Float, many as Number) as Array {
        var made = [] as Array;
        for (var k = 0; k < many; k++) {
            var t0 = SPREAD * (2.0 * k / many - 1);
            var t1 = SPREAD * (2.0 * (k + 1) / many - 1);
            // Each picture slants with the middle of its column, so its sides are where those slanted lines cross the column's.
            var t = (t0 + t1) / 2;
            var middle = Math.sqrt(top * near);
            var left = (PLAN_WIDE / 2 + (t * (t < 0 ? top : near) + (t0 - t) * middle) * across).toNumber() - 2;
            var right = (PLAN_WIDE / 2 + (t * (t < 0 ? near : top) + (t1 - t) * middle) * across).toNumber() + 3;
            if (left < 0) { left = 0; }
            if (right > PLAN_WIDE) { right = PLAN_WIDE; }
            var first = ((far - top) * along).toNumber();
            var last = Math.ceil((far - near) * along).toNumber() + OVER;
            var tall = far == FARTHEST ? PLAN_TALL : NEAR_PLAN_TALL;
            if (last > tall) { last = tall; }
            var matrix = new Graphics.AffineTransform();
            made.add(matrix);
            made.add({:transform => matrix, :bitmapX => left, :bitmapY => first, :bitmapWidth => right - left, :bitmapHeight => last - first, :filterMode => Graphics.FILTER_MODE_BILINEAR});
        }
        return made;
    }

    private function plan(l as Number) as Picture {
        var on = l == 0 ? 0 : 1;
        var made = mPlans[on];
        if (mUsed[on] == mFrame) { return made; }
        mUsed[on] = mFrame;
        var moved = mMoved[on];
        var was = mFor[on];
        if (mAge[on] < (on == 0 ? FAR_STALE : STALE)) {
            // A plan from a frame or two before still serves: the strips allow for how the camera has moved.
            var ox = mX - was[0];
            var oy = mY - was[1];
            moved[0] = sin * was[3] - cos * was[2];
            moved[1] = ox * was[3] - oy * was[2];
            moved[2] = ox * was[2] + oy * was[3];
            return made;
        }
        mAge[on] = 0;
        moved[0] = 0.0;
        moved[1] = 0.0;
        moved[2] = 0.0;
        was[0] = mX;
        was[1] = mY;
        was[2] = sin;
        was[3] = cos;
        turned++;
        var dc = made.getDc();
        var far = on == 0 ? FARTHEST : CELLS_FROM;
        var ac = mAcross[on];
        var al = mAlong[on];
        var s = sin;
        var c = cos;
        var x = mX;
        var y = WORLD - mY;
        var land = mLand;
        var photo = land.photos[1 - on];
        var p = photo.fine;
        var f = far * al - (y * c - x * s) * al;
        var first = PLAN_WIDE / 2 - (x * c + y * s) * ac;
        var near = on == 0 ? CELLS_FROM : 0.0;
        var wx = SPREAD * far * c;
        var wy = SPREAD * far * s;
        if (wx < 0) { wx = -wx; }
        if (wy < 0) { wy = -wy; }
        var ax = x + far * s;
        var bx = x + near * s;
        var ay = y - far * c;
        var by = y - near * c;
        photo.lay(dc, c * ac / p, s * ac / p, first, -s * al / p, c * al / p, f,
            ((ax < bx ? ax : bx) - wx) * p, ((ax > bx ? ax : bx) + wx) * p, ((ay < by ? ay : by) - wy) * p, ((ay > by ? ay : by) + wy) * p);
        return made;
    }

    // Loads what a camera here needs, but no pictures unless `may`. Returns whether that took long.
    function follow(x as Float, y as Float, h as Float, heading as Float, may as Boolean) as Boolean {
        return mLand.follow(x, y, h, Math.sin(heading).toFloat(), Math.cos(heading).toFloat(), may);
    }

    function leave() as Void {
        far.shown = -1;
        mAge = [9, 9] as Array<Number>;
    }

    // Brings a step more of what is around a camera that stands still. Returns whether all of it is there.
    function settle(x as Float, y as Float, h as Float, heading as Float) as Boolean {
        var loaded = follow(x, y, h, heading, true);
        if (far.shown < 0) {
            ahead(x, y, h, heading, 0.0, true);
            return false;
        }
        return !loaded;
    }

    function busy() as Boolean {
        return cells + drawn > BUSY;
    }

    function ahead(x as Float, y as Float, h as Float, heading as Float, turning as Float, spare as Boolean) as Void {
        far.paint(x, y, h, heading, turning, !spare);
    }

    // `x` east, `y` north and `h` up are the camera's place in metres, `heading` is from north to the right, and `roll` is how far the world leans to the right on the screen.
    function draw(dc as Graphics.Dc, x as Float, y as Float, h as Float, heading as Float, roll as Float, horizon as Float, fresh as Boolean) as Void {
        mX = x;
        mY = y;
        sin = Math.sin(heading).toFloat();
        cos = Math.cos(heading).toFloat();
        rollSin = Math.sin(roll).toFloat();
        rollCos = Math.cos(roll).toFloat();
        level = horizon;
        cells = 0;
        tried = 0;
        drawn = 0;
        strips = 0;
        turned = 0;
        mFrame++;
        // The far plan is laid anew half as often, as little moves there.
        mAge[0] += fresh && mAge[0] > 1 ? FAR_STALE : 1;
        mAge[1] += fresh ? STALE : 1;
        dc.setAntiAlias(true);
        far.show(dc, x, y, h, heading, rollSin, rollCos, horizon);
        flat(dc, 0, h);
        mountains(dc, x, y, h, sector(heading));
        near(dc, x, y, h);
    }

    private function flat(dc as Graphics.Dc, l as Number, h as Float) as Void {
        var first = l * ROWS_A_LAYER;
        var edges = mEdges;
        var top = FOCAL * h / edges[first];
        var foot = FOCAL * h / edges[first + ROWS_A_LAYER];
        if (foot - top < STRIP_LEAST || level + top > mHalf) { return; }
        if (foot - top < 45) {
            strip(dc, l, mWhole[l], mWholeRow[l], 1, level + top, level + foot);
            return;
        }
        for (var r = first; r < first + ROWS_A_LAYER; r++) {
            foot = FOCAL * h / edges[r + 1];
            strip(dc, l, mLooks[r], mRows[r], COLUMNS, level + top, level + foot);
            top = foot;
            if (level + top > mHalf) { return; }
        }
    }

    private function strip(dc as Graphics.Dc, l as Number, looks as Array, row as Array<Float>, many as Number, y0 as Float, y1 as Float) as Void {
        var half = mHalf;
        if (y0 > half || y1 < -half) { return; }
        var cr = rollCos;
        var sr = rollSin;
        var from = plan(l);
        var moved = mMoved[l == 0 ? 0 : 1];
        var off = moved[0];
        var scale = row[0];
        var across = row[4];
        var per = row[5];
        var side = across * (PLAN_WIDE / 2) + moved[1];
        var far = row[1] - moved[2];
        var e = (y1 - y0) * row[3];
        var d = -e * off * across;
        var f = y0 + e * (row[2] - far + off * side);
        e *= per;
        var srd = sr * d;
        var crd = cr * d;
        var sre = sr * e;
        var cre = cr * e;
        var fx = half - sr * f;
        var fy = half + cr * f;
        // Columns whose nearer side is farther out than this are outside the round screen.
        var up = y0 > 0 ? y0 : y1 < 0 ? y1 : 0.0;
        var out = FOCAL * SPREAD / many + Math.sqrt(half * half - up * up).toFloat() + 10;
        var order = ORDER;
        for (var n = 0; n < many; n++) {
            var k = many == 1 ? 0 : order[n];
            var t = SPREAD * ((2.0 * k + 1) / many - 1);
            if (t * FOCAL > out || t * FOCAL < -out) { continue; }
            var a = scale * (1 - t * off);
            var b = scale * (t + off);
            var c = FOCAL * t - a * side - b * far;
            a *= across;
            b *= per;
            (looks[2 * k] as Graphics.AffineTransform).setMatrix([cr * a - srd, cr * b - sre, fx + cr * c, sr * a + crd, sr * b + cre, fy + sr * c]);
            dc.drawBitmap2(0, 0, from, looks[2 * k + 1] as Look);
        }
        strips += many;
    }

    // Squares of mountain nearby, each its own photograph laid flat on the middles of its four edges.
    private function mountains(dc as Graphics.Dc, ex as Float, ey as Float, eh as Float, sector as Number) as Void {
        if (mFrom != mLand.near || mSector != sector) {
            mFrom = mLand.near;
            mSector = sector;
            mSeen = inSight(mFrom, sector);
        }
        var seen = mSeen;
        var shapes = mLand.shapes;
        var pictures = mLand.squares;
        var s = sin;
        var c = cos;
        var cr = rollCos;
        var sr = rollSin;
        var half = mHalf;
        var down = level;
        var matrix = mMatrix;
        var looks = mQuarters;
        var many = seen.size();
        var count = 0;
        var side = NEAR_SIDE;
        var hs = side / 2 * s;
        var hc = side / 2 * c;
        var centre = 1 + QUARTER / 2.0;
        var larger = LARGER;
        // Nearer than this the cells cover all of a square.
        var nearest = CELLS_FROM - 25 - hs.abs() - hc.abs();
        for (var n = 0; n < many; n++) {
            var packed = seen[n];
            var k = packed & 2047;
            var i = k % NEAR_ACROSS;
            var j = (k - FAR_ACROSS * FAR_ACROSS) / NEAR_ACROSS;
            var dx = (i + 0.5) * side - ex;
            var dy = (j + 0.5) * side - ey;
            var z = dx * s + dy * c;
            if (z < nearest || z > MOUNTAINS_TO) { continue; }
            var x = dx * c - dy * s;
            var out = SPREAD * z + side;
            if (x > out || x < -out) { continue; }
            var px = larger[packed >> 27];
            var shape = shapes[k];
            var h = eh - (shape & 1023);
            var rise = (((shape >> 10) & 2047) - 1024) * 0.5;
            var q = FOCAL / (z + hs);
            var ax = (x + hc) * q;
            var ay = (h - rise) * q;
            q = FOCAL / (z - hs);
            var bx = (x - hc) * q;
            var by = (h + rise) * q;
            rise = (((shape >> 21) & 2047) - 1024) * 0.5;
            q = FOCAL / (z + hc);
            var nx = (x - hs) * q;
            var ny = (h - rise) * q;
            q = FOCAL / (z - hc);
            var mx = (x + hs) * q;
            var my = (h + rise) * q;
            var ux = ax - bx;
            var uy = ay - by;
            var vx = nx - mx;
            var vy = ny - my;
            // One that leans away still fills the gap behind a crest.
            var over = ux * vy - uy * vx;
            if (over < 0.5 && over > -0.5) { continue; }
            mx = (ax + bx + nx + mx) * 0.25;
            my = (ay + by + ny + my) * 0.25 + down;
            ux *= px;
            uy *= px;
            vx *= -px;
            vy *= -px;
            // Its picture is a quarter of the far square's that it's in, whose first row is north.
            var east = i & 1;
            var south = 1 - (j & 1);
            ax = centre + east * QUARTER;
            ay = centre + south * QUARTER;
            bx = mx - ux * ax - vx * ay;
            ay = my - uy * ax - vy * ay;
            ax = bx;
            matrix.setMatrix([cr * ux - sr * uy, cr * vx - sr * vy, half + cr * ax - sr * ay, sr * ux + cr * uy, sr * vx + cr * vy, half + sr * ax + cr * ay]);
            dc.drawBitmap2(0, 0, pictures[(j >> 1) * FAR_ACROSS + (i >> 1)] as Picture, looks[south * 2 + east]);
            count++;
        }
        tried = many;
        drawn = count;
    }

    // The land near the camera: a fan of cells whose corners take their heights from the grid.
    private function near(dc as Graphics.Dc, ex as Float, ey as Float, eh as Float) as Void {
        var heights = mLand.heights;
        var s = sin;
        var c = cos;
        var half = mHalf;
        var down = level;
        var edges = mEdges;
        var tops = mTops;
        var feet = mFeet;
        var flatBefore = false;
        var last = LAYERS * ROWS_A_LAYER;
        var turn = SPREAD * 2 / COLUMNS;
        // No rising ground reaches into layers this near, so they need no heights.
        var open = LAYERS;
        while (open > FAR_LAYERS && edges[(open - 1) * ROWS_A_LAYER] * 1.27 < mLand.clear) { open--; }
        last = open * ROWS_A_LAYER;
        for (var r = FAR_LAYERS * ROWS_A_LAYER; r <= last && open > FAR_LAYERS; r++) {
            var z = edges[r];
            var scale = FOCAL / z;
            var level_ = true;
            var x = ex + z * (s - SPREAD * c);
            var y = ey + z * (c + SPREAD * s);
            var dx = z * turn * c / GRID;
            var dy = -z * turn * s / GRID;
            x /= GRID;
            y /= GRID;
            var highest = 9999.0;
            for (var k = 0; k <= COLUMNS; k++) {
                var u = x < 0 ? 0.0 : x > 127.9 ? 127.9 : x;
                var v = y < 0 ? 0.0 : y > 127.9 ? 127.9 : y;
                var i = u.toNumber();
                var j = v.toNumber();
                var p = heights[j * GRID_ROW + i];
                var g = eh;
                if (p != 0) {
                    u -= i;
                    v -= j;
                    var a = p & 255;
                    var b = (p >> 16) & 255;
                    a += (((p >> 8) & 255) - a) * u;
                    b += (((p >> 24) & 255) - b) * u;
                    a = (a + (b - a) * v) * HEIGHT_STEP;
                    if (a > 0.3) { level_ = false; }
                    g -= a;
                }
                g = down + g * scale;
                feet[k] = g;
                if (g < highest) { highest = g; }
                x += dx;
                y += dy;
            }
            if (r > FAR_LAYERS * ROWS_A_LAYER) {
                var l = (r - 1) / ROWS_A_LAYER;
                if (level_ && flatBefore) {
                    if (feet[0] > -half && tops[0] < half) { strip(dc, l, mLooks[r - 1], mRows[r - 1], COLUMNS, tops[0], feet[0]); }
                } else {
                    row_(dc, r - 1, l, tops, feet, turn);
                }
                if (highest > half + (level_ ? 0 : 120)) { return; }
            }
            var t = tops;
            tops = feet;
            feet = t;
            flatBefore = level_;
        }
        for (var l = open; l < LAYERS; l++) { flat(dc, l, eh); }
    }

    private function row_(dc as Graphics.Dc, r as Number, l as Number, tops as Array<Float>, feet as Array<Float>, turn as Float) as Void {
        var looks = mLooks[r];
        var row = mRows[r];
        var scale = row[0];
        var part = row[3];
        var across = row[4];
        var per = row[5];
        var cr = rollCos;
        var sr = rollSin;
        var half = mHalf;
        var wide = FOCAL * turn / 2;
        var from = null as Picture?;
        var off = 0.0;
        var side = 0.0;
        var far = 0.0;
        var order = ORDER;
        for (var n = 0; n < COLUMNS; n++) {
            var k = order[n];
            var t = turn * (k + 0.5) - SPREAD;
            var y0 = tops[k];
            var y1 = tops[k + 1];
            var y2 = feet[k];
            var y3 = feet[k + 1];
            var top = (y0 + y1) / 2;
            var tall = (y2 + y3) / 2 - top;
            if (tall < 0.5 || top > half + 40 || top + tall < -half) { continue; }
            var middle = FOCAL * t;
            var inner = (middle < 0 ? -middle : middle) - wide - 20;
            if (inner > 0) {
                var up = top > 0 ? top : top + tall < 0 ? top + tall : 0.0;
                if (inner * inner + up * up > half * half) { continue; }
            }
            if (from == null) {
                from = plan(l);
                var moved = mMoved[l == 0 ? 0 : 1];
                off = moved[0];
                side = across * (PLAN_WIDE / 2) + moved[1];
                far = row[1] - moved[2];
            }
            var lean = (y1 - y0 + y3 - y2) / (4 * wide);
            // Across, as in strip(). Down, a metre ahead goes up by `g`, and a pixel to the right down by `lean`.
            var a = scale * (1 - t * off);
            var b = scale * (t + off);
            var c = middle - a * side - b * far;
            var g = tall * part;
            var d = (lean * a - g * off) * across;
            var e = (lean * b + g) * per;
            var f = lean * (c - middle) + top + g * (row[2] - far + off * side);
            a *= across;
            b *= per;
            (looks[2 * k] as Graphics.AffineTransform).setMatrix([cr * a - sr * d, cr * b - sr * e, half + cr * c - sr * f, sr * a + cr * d, sr * b + cr * e, half + sr * c + cr * f]);
            dc.drawBitmap2(0, 0, from, looks[2 * k + 1] as Look);
            cells++;
        }
    }
}

function sector(heading as Float) as Number {
    var part = heading * SECTORS / 6.2831853 + 0.5;
    return Math.floor(part).toNumber() & (SECTORS - 1);
}

function inSight(all as Array<Number>, sector as Number) as Array<Number> {
    var many = all.size();
    var bit = 2048 << sector;
    var kept = [] as Array<Number>;
    for (var n = 0; n < many; n++) {
        var k = all[n];
        if ((k & bit) != 0) { kept.add(k); }
    }
    return kept;
}
