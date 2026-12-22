import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const CLOSEST = 0.3;
// Within this many metres a face is wanted at its full size.
const LARGE_REACH = 9.0;
// Full-size pictures wait until everything in view has a small one.
const LARGE_AFTER = 100.0;
const LARGE_BYTES = 700000;
// A bitmap of more pixels than this takes ten times as long to set up for a draw (Dc.bitmapSource).
const SMALL_PIXELS = 4096;
// Things with a smaller radius than this are left out while the camera is in them.
const IN_THE_WAY = 2.8;
// Faces narrower than this are left out nearer than that.
const NARROW = 2.0;
const BRUSH = 1.0;
// A slope with a corner nearer than this is cut where it leaves the screen.
const CUT_REACH = 2.0;
// A little beyond the edge of the screen, so that no gap shows there.
const CUT_SPARE = 0.98;
const NO_HEAD = -1;
const NOT_SEEN = 1000.0;
// The screen's half width over its focal length, and the same turned into what a thing's radius adds.
const VIEW_SLOPE = 0.73;
const LIST_SLOPE = 0.9;
// Metres of room round what is listed, for the steps until the next list.
const LIST_SPARE = 1.0;
const SORT_BY = 256;
// Places are kept in one number each: 11 bits east, 11 north and the radius, in sixteenths of a metre.
const PLACE_UNIT = 16.0;
const PLACE_HALF = 30.0;
const STAR_FARTHEST = 11 * PLACE_UNIT;
// What an entry of the draw list is. A star is its own number, and the pigs and the letter come after the last star.
const PIP = -1;
const WALL = -2;
const SLOPE = -3;
const SHAPE = -4;
const SHAPE_KIND = 0;
const WALL_SIZE = 10;

// Metres to the right of the camera, ahead of it and below it.
typedef Corner as [Float, Float, Float];
typedef Spot as [Float, Float];

// A rectangle of the town, or something round that always shows its front.
class Face {
    var paint as Number;
    var columns as Number;
    var cell as Number;
    var high as Number;
    var light as Array<Number>;
    var whole as Boolean;
    var both as Boolean;
    // Its normal and how far along that it lies, then its top left corner, the way right and the way down. An upright
    // face has only two numbers for the way right, and its height.
    var shape as Array<Float>;
    // Two triangles for each column. The small ones cover all columns at once, at half the size.
    var small as Array<Picture> = [] as Array<Picture>;
    var smallStamp as Number = 0;
    var large as Array<Picture>?;
    var smallWide as Number;
    var smallHigh as Number;
    // Beyond this many metres it is left out, or if negative within them.
    var until as Number;
    var seen as Number = 0;
    var far as Float = 0.0;

    function initialize(which as Number, across as Number, wide as Number, tall as Number, sides as Boolean, sheet as Array<Number>, where as Array<Float>, round as Boolean, limit as Number) {
        paint = which;
        columns = across;
        cell = wide;
        high = tall;
        both = sides;
        light = sheet;
        shape = where;
        whole = round;
        until = limit;
        smallWide = columns * cell / 2;
        smallHigh = high / 2;
        if (smallWide * smallHigh > SMALL_PIXELS) {
            var less = Math.sqrt(SMALL_PIXELS.toFloat() / (smallWide * smallHigh));
            smallWide = (smallWide * less).toNumber();
            smallHigh = (smallHigh * less).toNumber();
        }
    }

    function bytes() as Number {
        return (whole ? 2 : 4) * columns * cell * high;
    }
}

class Town {
    var faces as Array<Face> = [] as Array<Face>;
    var shapes as Array<Face> = [] as Array<Face>;
    var wanted as Face?;
    var wantedLarge as Boolean = false;
    var taken as Array<Boolean> = [] as Array<Boolean>;
    var bytes as Number = 0;
    private var mShop as Shop;
    private var mPip as Pip;
    private var mProps as Props;
    private var mSpot as Array<Float>?;
    private var mPlaces as Array<Number> = [] as Array<Number>;
    private var mFaces as Array<Array<Face>> = [] as Array<Array<Face>>;
    // The thing whose distance says which of this one's faces are left out. The parts of an arch change to its simple picture together.
    private var mHeads as Array<Number> = [] as Array<Number>;
    // Which shape, where it stands, how wide and how tall, and how far its foot reaches forward from its middle.
    private var mStanding as Array<Array<Float>> = [] as Array<Array<Float>>;
    // For each face or shape: what it is, its numbers, its pictures and their width and height. Else a star or Pip.
    private var mList as Array<Array<Float> or Array<Picture> or Number> = [] as Array<Array<Float> or Array<Picture> or Number>;
    private var mOrder as Array<Number> = [] as Array<Number>;
    private var mLead as Float = 0.0;
    private var mLarge as Array<Face> = [] as Array<Face>;
    private var mReach as Float = LARGE_REACH;
    private var mFrame as Number = 1;
    private var mStale as Number = 0;
    private var mDull as Number = 0;
    private var mWantedFar as Float = NOT_SEEN;
    private var mWidth as Number;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode };

    function initialize(width as Number, height as Number, shop as Shop, pip as Pip, props as Props, book as Dictionary) {
        mWidth = width;
        mShop = shop;
        mPip = pip;
        mProps = props;
        mLook = {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        var things = book["things"] as Array<Array>;
        for (var i = 0; i < things.size(); i++) {
            var thing = things[i];
            put(thing[0] as Float, thing[1] as Float, thing[2] as Float);
            var own = [] as Array<Face>;
            var list = thing[3] as Array<Array<Number>>;
            for (var k = 0; k < list.size(); k++) {
                var f = list[k];
                own.add(new Face(f[0], f[1], f[2], f[3], f[4] == 1, f.slice(5, 9), plane(f.slice(9, 18) as Array<Float>), false, f[18]));
            }
            mFaces.add(own);
            mHeads.add(thing[4] as Number);
            faces.addAll(own);
        }
        var sprites = book["sprites"] as Array<Array<Number>>;
        for (var i = 0; i < sprites.size(); i++) {
            var p = sprites[i];
            shapes.add(new Face(p[0], 1, p[1], p[2], true, p.slice(5, 9), [] as Array<Float>, true, p[10]));
        }
        var standing = book["standing"] as Array<Array<Numeric>>;
        for (var i = 0; i < standing.size(); i++) {
            var at = standing[i];
            var size = sprites[at[0] as Number];
            var wide = (size[3] * at[3]).toFloat();
            mStanding.add([at[0].toFloat(), at[1].toFloat(), at[2].toFloat(), wide, (size[4] * at[3]).toFloat(), size[9].toFloat()] as Array<Float>);
            put(at[1].toFloat(), at[2].toFloat(), wide / 2);
        }
        for (var i = 0; i < STARS.size(); i++) {
            put(STARS[i][0], STARS[i][1], 0.4);
            taken.add(false);
        }
        for (var i = 0; i < PIGS.size(); i++) { put(PIGS[i][0], PIGS[i][1], 0.8); }
        put(0.0, 0.0, 0.4);
    }

    private function put(x as Float, y as Float, radius as Float) as Void {
        mPlaces.add(packed(x, y, radius));
    }

    private function packed(x as Float, y as Float, radius as Float) as Number {
        return ((x + PLACE_HALF) * PLACE_UNIT).toNumber() | ((y + PLACE_HALF) * PLACE_UNIT).toNumber() << 11 | (radius * PLACE_UNIT + 1).toNumber() << 22;
    }

    // Where a letter floats, if one does.
    function hang(spot as Array<Float>?) as Void {
        if (spot == mSpot) { return; }
        mSpot = spot;
        if (spot != null) { mPlaces[mPlaces.size() - 1] = packed(spot[0], spot[1], 0.4); }
    }

    private function plane(at as Array<Float>) as Array<Float> {
        var nx = at[5] * at[7] - at[4] * at[8];
        var ny = at[3] * at[8] - at[5] * at[6];
        var nz = at[4] * at[6] - at[3] * at[7];
        var long = Math.sqrt(nx * nx + ny * ny + nz * nz).toFloat();
        nx /= long;
        ny /= long;
        nz /= long;
        var out = [nx, ny, nz, nx * at[0] + ny * at[1] + nz * at[2], at[0], at[1], at[2], at[3], at[4]] as Array<Float>;
        if (at[5].abs() + at[6].abs() + at[7].abs() < 0.001) { return out.add(-at[8]); }
        return out.addAll([at[5], at[6], at[7], at[8]] as Array<Float>);
    }

    function item(k as Number) as Face {
        return k < faces.size() ? faces[k] : shapes[k - faces.size()];
    }

    // Takes a face's full-size pictures, and lets go of others' when they get too many.
    function keep(face as Face, pieces as Array<Picture>) as Void {
        if (face.large == null) {
            bytes += face.bytes();
            mLarge.add(face);
        }
        face.large = pieces;
        while (bytes > LARGE_BYTES) {
            var worst = mLarge[0];
            var most = -1.0;
            for (var i = 0; i < mLarge.size(); i++) {
                var one = mLarge[i];
                var far = one.far + (one.seen < mFrame - 1 ? NOT_SEEN + mFrame - one.seen : 0);
                if (far > most) {
                    most = far;
                    worst = one;
                }
            }
            worst.large = null;
            bytes -= worst.bytes();
            mLarge.remove(worst);
            if (most < NOT_SEEN) { mReach = most * 0.95; }
        }
    }

    // Something that still has an earlier hour's light.
    function stale() as Face? {
        for (; mStale < faces.size() + shapes.size(); mStale++) {
            var face = item(mStale);
            if (face.smallStamp != mShop.stamp) { return face; }
        }
        return null;
    }

    function dull() as Face? {
        for (; mDull < faces.size() + shapes.size(); mDull++) {
            var face = item(mDull);
            if (face.seen == mFrame && face.smallStamp != mShop.stamp) { return face; }
        }
        return null;
    }

    // The hour changed, so no picture is right any more.
    function fade() as Void {
        mStale = 0;
        mDull = 0;
        for (var i = 0; i < mLarge.size(); i++) { mLarge[i].large = null; }
        mLarge = [];
        bytes = 0;
    }

    private function want(face as Face, large as Boolean, far as Float) as Void {
        if (far < mWantedFar) {
            mWantedFar = far;
            wanted = face;
            wantedLarge = large;
        }
    }

    // Lists what the camera sees, farthest first. Little of that changes from one frame to the next.
    // It looks a little to the side the camera turns to, by `lead`.
    function list(eye as Eye, lead as Float) as Void {
        sort(eye, lead);
        pick(eye);
    }

    // The first half of listing, a frame before the second so that neither frame is a long one.
    function sort(eye as Eye, lead as Float) as Void {
        mLead = lead;
        var s = Math.sin(eye.heading + lead).toFloat();
        var c = Math.cos(eye.heading + lead).toFloat();
        var west = (eye.x + PLACE_HALF) * PLACE_UNIT;
        var south = (eye.y + PLACE_HALF) * PLACE_UNIT;
        var places = mPlaces;
        var count = places.size();
        var things = mFaces.size();
        var stars = things + mStanding.size();
        var pigs = stars + taken.size();
        // Until the next list the view turns on, so a fast turn needs to see farther round.
        var slope = LIST_SLOPE + lead.abs();
        var order = [] as Array<Number>;
        for (var i = 0; i < count; i++) {
            var place = places[i];
            var radius = place >> 22;
            var dx = (place & 2047) - west;
            var dy = (place >> 11 & 2047) - south;
            var ahead = dx * s + dy * c + radius;
            if (ahead < 0) { continue; }
            var aside = dx * c - dy * s;
            var edge = ahead * slope + radius;
            if (aside > edge || aside < -edge) { continue; }
            if (i >= pigs ? ahead > PIG_FARTHEST || (i == count - 1 && mSpot == null) : i >= stars && (ahead > STAR_FARTHEST || taken[i - stars])) { continue; }
            order.add(Math.sqrt(dx * dx + dy * dy).toNumber() * SORT_BY + i);
        }
        var dx = (mPip.x + PLACE_HALF) * PLACE_UNIT - west;
        var dy = (mPip.y + PLACE_HALF) * PLACE_UNIT - south;
        order.add(Math.sqrt(dx * dx + dy * dy).toNumber() * SORT_BY + count);
        order.sort(null);
        mOrder = order;
    }

    // The second half: the faces of what was sorted.
    function pick(eye as Eye) as Void {
        mFrame++;
        mWantedFar = NOT_SEEN;
        wanted = null;
        if (mReach < LARGE_REACH) { mReach += 0.06; }
        var s = Math.sin(eye.heading + mLead).toFloat();
        var c = Math.cos(eye.heading + mLead).toFloat();
        var slope = LIST_SLOPE + mLead.abs();
        var x = eye.x;
        var y = eye.y;
        var z = eye.z;
        var places = mPlaces;
        var count = places.size();
        var things = mFaces.size();
        var stars = things + mStanding.size();
        var order = mOrder;
        var out = [] as Array<Array<Float> or Array<Picture> or Number>;
        for (var k = order.size() - 1; k >= 0; k--) {
            var i = order[k] % SORT_BY;
            var far = order[k] / SORT_BY / PLACE_UNIT;
            if (i < stars && far < IN_THE_WAY) {
                var radius = (places[i] >> 22) / PLACE_UNIT;
                // The camera is inside it, or brushes past it.
                if (radius < IN_THE_WAY && far < (i < things ? radius : radius * 0.6) + CLOSEST) { continue; }
            }
            if (i < things) {
                var own = mFaces[i];
                far -= (places[i] >> 22) / PLACE_UNIT;
                var head = mHeads[i];
                var reach = far;
                if (head != NO_HEAD) {
                    var place = places[head];
                    var dx = (place & 2047) / PLACE_UNIT - PLACE_HALF - x;
                    var dy = (place >> 11 & 2047) / PLACE_UNIT - PLACE_HALF - y;
                    reach = Math.sqrt(dx * dx + dy * dy).toFloat() - (place >> 22) / PLACE_UNIT;
                }
                for (var f = 0; f < own.size(); f++) {
                    var face = own[f];
                    var g = face.shape;
                    var until = face.until;
                    if (until < 0 ? reach <= -until : reach > until) { continue; }
                    if (g[0] * x + g[1] * y + g[2] * z < g[3] && !face.both) { continue; }
                    if (g.size() != WALL_SIZE) {
                        add(out, SLOPE, g, pictures(face, far));
                        continue;
                    }
                    var px = g[4] - x;
                    var py = g[5] - y;
                    var ahead = px * s + py * c + LIST_SPARE;
                    var aside = px * c - py * s;
                    px = g[7];
                    py = g[8];
                    var last = ahead + px * s + py * c;
                    if (ahead < 0 && last < 0) { continue; }
                    if (ahead > 0 && last > 0) {
                        var asideLast = aside + px * c - py * s;
                        var edge = ahead * slope + LIST_SPARE;
                        var edgeLast = last * slope + LIST_SPARE;
                        if ((aside > edge && asideLast > edgeLast) || (aside < -edge && asideLast < -edgeLast)) { continue; }
                    }
                    add(out, WALL, g, pictures(face, far));
                }
            } else if (i < stars) {
                var stand = mStanding[i - things];
                if (far > shapes[stand[SHAPE_KIND].toNumber()].until) { continue; }
                add(out, SHAPE, stand, pictures(shapes[stand[SHAPE_KIND].toNumber()], far));
            } else {
                out.add(i < count ? i - stars : PIP);
            }
        }
        mList = out;
    }

    private function add(out as Array<Array<Float> or Array<Picture> or Number>, kind as Number, numbers as Array<Float>, pieces as Array<Picture>) as Void {
        out.add(kind);
        out.add(numbers);
        out.add(pieces);
        out.add(pieces[0].getWidth());
        out.add(pieces[0].getHeight());
    }

    function draw(dc as Graphics.Dc, eye as Eye) as Void {
        var x = eye.x;
        var y = eye.y;
        var z = eye.z;
        var s = eye.sin;
        var c = eye.cos;
        var horizon = eye.horizon;
        var width = mWidth;
        var middle = width / 2;
        var matrix = mMatrix;
        var look = mLook;
        // Its second number stays 0: what is upright stays upright.
        var six = [0.0, 0.0, 0.0, 0.0, 0.0, 0.0] as Six;
        var list = mList;
        var count = list.size();
        var i = 0;
        while (i < count) {
            var kind = list[i] as Number;
            if (kind >= PIP) {
                i++;
                if (kind == PIP) {
                    mPip.draw(dc, eye);
                } else if (kind == STARS.size() + PIGS.size()) {
                    var spot = mSpot;
                    if (spot != null) { mProps.drawLetter(dc, eye, spot); }
                } else if (kind >= STARS.size()) {
                    mProps.drawPig(dc, eye, kind - STARS.size());
                } else {
                    mPip.drawStar(dc, x, y, z, s, c, horizon, middle, kind);
                }
                continue;
            }
            var g = list[i + 1] as Array<Float>;
            var pieces = list[i + 2] as Array<Picture>;
            var wide = list[i + 3] as Number;
            var high = list[i + 4] as Number;
            i += 5;
            if (kind == SHAPE) {
                var dx = g[1] - x;
                var dy = g[2] - y;
                var ahead = dx * s + dy * c;
                if (ahead < 0.6) { continue; }
                var metre = FOCAL / ahead;
                var across = middle + (dx * c - dy * s) * metre;
                var half = g[3] * metre / 2;
                if (across < -half || across - half > width) { continue; }
                var tall = g[4] * metre;
                var scale = tall / high;
                var foot = horizon + z * metre;
                if (g[5] > 0 && ahead > g[5] + 1) { foot = horizon + z * FOCAL / (ahead - g[5]); }
                six[0] = scale;
                six[2] = across - wide * scale / 2;
                six[3] = 0.0;
                six[5] = horizon + z * metre - tall;
                six[4] = (foot - six[5]) / high;
                matrix.setMatrix(six);
                dc.drawBitmap2(0, 0, pieces[0], look);
                continue;
            }
            if (kind == SLOPE) {
                drawSlope(dc, g, pieces, wide, high, x, y, z, s, c, horizon, width);
                continue;
            }
            var px = g[4] - x;
            var py = g[5] - y;
            var ahead = px * s + py * c;
            var aside = px * c - py * s;
            px = g[7];
            py = g[8];
            var aheadRight = px * s + py * c;
            var asideRight = px * c - py * s;
            var last = ahead + aheadRight;
            if (ahead < BRUSH || last < BRUSH) {
                if (ahead < CLOSEST && last < CLOSEST) { continue; }
                // A post this near would fill the screen.
                if (aheadRight * aheadRight + asideRight * asideRight < NARROW * NARROW) { continue; }
            } else if ((aside > ahead * VIEW_SLOPE && aside + asideRight > last * VIEW_SLOPE) || (aside < -ahead * VIEW_SLOPE && aside + asideRight < -last * VIEW_SLOPE)) {
                continue;
            }
            var drop = z - g[6];
            var tall = g[9];
            var columns = pieces.size() / 2;
            aheadRight /= columns;
            asideRight /= columns;
            var x0 = 0.0;
            var y0 = 0.0;
            var y2 = 0.0;
            for (var k = 0; k <= columns; k++) {
                var a = ahead + aheadRight * k;
                var r = aside + asideRight * k;
                if (a < CLOSEST) {
                    // What is behind the camera is pulled along the wall to just in front of it.
                    r += (CLOSEST - a) / aheadRight * asideRight;
                    a = CLOSEST;
                }
                var metre = FOCAL / a;
                var x1 = middle + r * metre;
                var y1 = horizon + drop * metre;
                var y3 = y1 + tall * metre;
                if (k > 0 && (x0 > 0 || x1 > 0) && (x0 < width || x1 < width)) {
                    r = x1 - x0;
                    if (r > 0.3 || r < -0.3) {
                        r /= wide;
                        matrix.setMatrix([r, 0.0, x0, (y1 - y0) / wide, (y2 - y0) / high, y0]);
                        dc.drawBitmap2(0, 0, pieces[2 * k - 2], look);
                        matrix.setMatrix([r, 0.0, x0, (y3 - y2) / wide, (y3 - y1) / high, y1 + y2 - y3]);
                        dc.drawBitmap2(0, 0, pieces[2 * k - 1], look);
                    }
                }
                x0 = x1;
                y0 = y1;
                y2 = y3;
            }
        }
    }

    private function pictures(face as Face, far as Float) as Array<Picture> {
        var large = face.large;
        face.seen = mFrame;
        face.far = far;
        if (large != null) { return large; }
        if (face.smallStamp != mShop.stamp) {
            want(face, false, far);
        } else if (far < mReach) {
            want(face, true, far + LARGE_AFTER);
        }
        return face.small;
    }

    // A roof, a counter or anything else that isn't upright.
    private function drawSlope(dc as Graphics.Dc, g as Array<Float>, pieces as Array<Picture>, wide as Number, high as Number, x as Float, y as Float, z as Float, s as Float, c as Float, horizon as Float, width as Number) as Void {
        var px = g[4] - x;
        var py = g[5] - y;
        var ahead = px * s + py * c;
        var aside = px * c - py * s;
        var drop = z - g[6];
        px = g[7];
        py = g[8];
        var aheadRight = px * s + py * c;
        var asideRight = px * c - py * s;
        var dropRight = -g[9];
        px = g[10];
        py = g[11];
        var aheadDown = px * s + py * c;
        var asideDown = px * c - py * s;
        var dropDown = -g[12];
        var last = ahead + aheadRight;
        var columns = pieces.size() / 2;
        var middle = width / 2;
        if (ahead < CUT_REACH || last < CUT_REACH || ahead + aheadDown < CUT_REACH || last + aheadDown < CUT_REACH) {
            if (ahead < CLOSEST && last < CLOSEST && ahead + aheadDown < CLOSEST && last + aheadDown < CLOSEST) { return; }
            if ((ahead < BRUSH || last < BRUSH || ahead + aheadDown < BRUSH || last + aheadDown < BRUSH)
                && aheadRight * aheadRight + asideRight * asideRight < NARROW * NARROW) { return; }
            if (outOfView(aside, ahead, asideRight, aheadRight, asideDown, aheadDown)) { return; }
            var cut = cutAt(g, x, y, z, s, c, horizon);
            if (cut < 0) { return; }
            var top = [aside, ahead, drop] as Corner;
            var foot = [aside + asideDown, ahead + aheadDown, drop + dropDown] as Corner;
            for (var k = 0; k < columns; k++) {
                var part = (k + 1).toFloat() / columns;
                var topRight = [aside + asideRight * part, ahead + aheadRight * part, drop + dropRight * part] as Corner;
                var footRight = [topRight[0] + asideDown, topRight[1] + aheadDown, topRight[2] + dropDown] as Corner;
                if (columns == 1 || !outOfView(top[0], top[1], asideRight / columns, aheadRight / columns, asideDown, aheadDown)) {
                    drawCut(dc, pieces[2 * k], [top, topRight, foot] as Array<Corner>, wide, high, cut, horizon);
                    drawCut(dc, pieces[2 * k + 1], [footRight, foot, topRight] as Array<Corner>, -wide, -high, cut, horizon);
                }
                top = topRight;
                foot = footRight;
            }
            return;
        }
        var matrix = mMatrix;
        var look = mLook;
        var x0 = 0.0;
        var y0 = 0.0;
        var x2 = 0.0;
        var y2 = 0.0;
        for (var k = 0; k <= columns; k++) {
            var part = k.toFloat() / columns;
            var a = ahead + aheadRight * part;
            var r = aside + asideRight * part;
            var h = drop + dropRight * part;
            var b = a + aheadDown;
            var metre = FOCAL / a;
            var x1 = middle + r * metre;
            var y1 = horizon + h * metre;
            metre = FOCAL / b;
            var x3 = middle + (r + asideDown) * metre;
            var y3 = horizon + (h + dropDown) * metre;
            if (k > 0 && !((x0 < 0 && x1 < 0 && x2 < 0 && x3 < 0) || (x0 > width && x1 > width && x2 > width && x3 > width))) {
                matrix.setMatrix([(x1 - x0) / wide, (x2 - x0) / high, x0, (y1 - y0) / wide, (y2 - y0) / high, y0]);
                dc.drawBitmap2(0, 0, pieces[2 * k - 2], look);
                matrix.setMatrix([(x3 - x2) / wide, (x3 - x1) / high, x1 + x2 - x3, (y3 - y2) / wide, (y3 - y1) / high, y1 + y2 - y3]);
                dc.drawBitmap2(0, 0, pieces[2 * k - 1], look);
            }
            x0 = x1;
            y0 = y1;
            x2 = x3;
            y2 = y3;
        }
    }

    // Whether a corner and what lies right of it and down from it are all beyond the same side of the view. This holds
    // behind the camera too.
    private function outOfView(aside as Float, ahead as Float, asideRight as Float, aheadRight as Float, asideDown as Float, aheadDown as Float) as Boolean {
        for (var side = -1; side <= 1; side += 2) {
            var out = side * aside - ahead * VIEW_SLOPE;
            var right = side * asideRight - aheadRight * VIEW_SLOPE;
            var down = side * asideDown - aheadDown * VIEW_SLOPE;
            if (right < 0) { out += right; }
            if (down < 0) { out += down; }
            if (out > 0) { return true; }
        }
        return false;
    }

    // How far ahead the nearest point of this slope's plane is that shows on the round screen. Negative if none does.
    private function cutAt(g as Array<Float>, x as Float, y as Float, z as Float, s as Float, c as Float, horizon as Float) as Float {
        var off = g[3] - g[0] * x - g[1] * y - g[2] * z;
        var side = off < 0 ? -1 : 1;
        var aside = g[0] * c - g[1] * s;
        var ahead = g[0] * s + g[1] * c;
        var middle = mWidth / 2;
        // One over the distance changes evenly across the screen, so it is greatest at the rim.
        var most = side * (ahead - g[2] * (middle - horizon) / FOCAL) + Math.sqrt(aside * aside + g[2] * g[2]) * middle / FOCAL;
        if (most <= 0) { return -1.0; }
        var cut = CUT_SPARE * off * side / most;
        return (cut < CLOSEST ? CLOSEST : cut).toFloat();
    }

    // Draws one triangle of a slope that reaches nearer than `cut`. Its first corner is the right-angled one, then the
    // one across and the one down.
    private function drawCut(dc as Graphics.Dc, picture as Picture, corners as Array<Corner>, wide as Number, high as Number, cut as Float, horizon as Float) as Void {
        var spots = [] as Array<Spot>;
        var seen = [] as Array<Number>;
        for (var i = 0; i < 3; i++) {
            var at = corners[i];
            if (at[1] < cut) {
                spots.add([0.0, 0.0] as Spot);
                continue;
            }
            seen.add(i);
            spots.add([mWidth / 2 + at[0] * FOCAL / at[1], horizon + at[2] * FOCAL / at[1]] as Spot);
        }
        if (seen.size() == 0) { return; }
        var first = seen[0];
        if (seen.size() == 2) {
            // What is left has four corners, one more than the picture. It lies there three times: right along each of the
            // two edges that leave the screen, over one that fills the gap between those two.
            var last = seen[1];
            var gone = 3 - first - last;
            var kept = spots[last];
            var one = beyond(corners[first], spots[first], corners[gone], cut);
            var other = beyond(corners[last], kept, corners[gone], cut);
            spots[gone] = one;
            spots[last] = other;
            lay(dc, picture, spots, wide, high);
            // The first corner's edge goes on top: what then shows inside the slope is the seam, not the slope's rim.
            spots[last] = kept;
            spots[gone] = other;
            lay(dc, picture, spots, wide, high);
            spots[gone] = one;
        } else if (seen.size() == 1) {
            for (var i = 0; i < 3; i++) {
                if (i != first) { spots[i] = beyond(corners[first], spots[first], corners[i], cut); }
            }
        }
        lay(dc, picture, spots, wide, high);
    }

    // Where an edge goes that leaves the screen: on in its own direction from the corner that shows, for as long as
    // puts the point at `cut` where it belongs. It never divides by the hidden corner's distance, which can be 0 or less.
    private function beyond(from as Corner, spot as Spot, to as Corner, cut as Float) as Spot {
        var metre = FOCAL / cut;
        var part = to[1] / from[1];
        return [spot[0] + (to[0] - from[0] * part) * metre, spot[1] + (to[2] - from[2] * part) * metre] as Spot;
    }

    // Shears a triangle's picture to these corners. The lower right one is measured from its own corner, backwards.
    private function lay(dc as Graphics.Dc, picture as Picture, spots as Array<Spot>, wide as Number, high as Number) as Void {
        var x = spots[0][0];
        var y = spots[0][1];
        var acrossX = spots[1][0] - x;
        var acrossY = spots[1][1] - y;
        var downX = spots[2][0] - x;
        var downY = spots[2][1] - y;
        var right = -x;
        if ((right >= 0 && acrossX <= right && downX <= right) || (y > mWidth && acrossY > mWidth - y && downY > mWidth - y)) { return; }
        right += mWidth;
        if (right <= 0 && acrossX >= right && downX >= right) { return; }
        mMatrix.setMatrix([acrossX / wide, downX / high, wide < 0 ? x + acrossX + downX : x, acrossY / wide, downY / high, wide < 0 ? y + acrossY + downY : y]);
        dc.drawBitmap2(0, 0, picture, mLook);
    }
}
