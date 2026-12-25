import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const PLATE_TO = 2.2;
// A wall beside the player shows only a sliver of itself, too little of a steeply slanted picture to be sharp.
const SLIVER_OF = 0.7;
// Where a wall's far corner is this far out, squared, of 1 at the rim of the glass, no step in its edge can be seen.
const PAST_RIM = 0.85;
// How much farther one end of a slice of it may be than the other, as a logarithm.
const BESIDE_SLOPE = 0.12;
// The same for a half of it that has a picture of its own, slanted already.
const HALF_SLOPE = 0.045;
const HALF_FROM = 0.3;
const HALVES_OF = 0.92;
const HALVES_TO = 0.8;
// Past these many squares a wall is small enough for the smaller pictures.
const FAR_FROM = 4.4;
// How far a wall's edge may land from its true row, in pixels.
const WRONG_ROWS = 2.0;
const MOST_SLICES = 14;
// How much the light may change from one slice to the next, of 255.
const LIGHT_STEP = 18.0;
const LIGHT_SLICES = 6;
const SLIVER = 0.6;
const NARROWEST = 0.05;
const MOST_FACES = 40;
const FACES = [0, 2, 1, 3] as Array<Number>;

class Walls {
    // The walls drawn this frame, far to near, for DevTools.
    var shown as Array<Number> = new Array<Number>[MOST_FACES];
    var faces as Number = 0;
    var slices as Number = 0;
    var x as Float = 0.0;
    var y as Float = 0.0;
    var sin as Float = 0.0;
    var cos as Float = 1.0;
    // Which eighth of a turn the heading lies in.
    var sector as Number = 0;
    // The heading at the start of a step or a right turn, and the pose of it, as Ground counts them.
    var heading as Number = 0;
    var pose as Number = 0;
    var high as Float;
    var focal as Float;
    var horizon as Float;
    var middle as Float;
    private var mKit as Kit;
    private var mHigh as Number;
    private var mWide as Array<Number> = SHEET_WIDE;
    private var mTall as Array<Number> = SHEET_TALL;
    private var mBoxes as Array<Array<Numeric> >;
    private var mFarEdge as Array<Float> = FAR_EDGE;
    private var mNumbers as [Float, Float, Float, Float, Float, Float] = [0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number, :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode };

    function initialize(kit as Kit, width as Number, height as Number) {
        mKit = kit;
        focal = width / 2.0;
        middle = width / 2.0;
        horizon = height / 2.0;
        mHigh = height;
        high = FLOOR_HIGH[kit.floor];
        mBoxes = STAIR_BOXES[kit.floor];
        mLook = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => 0, :bitmapHeight => 0, :transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    // `ajar` has bit 0 set, and a bit more for each door that lets anything through. The cast stands among the walls.
    function draw(dc as Graphics.Dc, level as Level, ajar as Number, cast as Cast, light as Light) as Void {
        faces = 0;
        slices = 0;
        var books = level.books[y.toNumber() * LEVEL_WIDE + x.toNumber()];
        if (books == null) { return; }
        var book = books[sector];
        var xs = level.xs;
        var ys = level.ys;
        var sides = level.sides;
        var parts = level.partOf;
        var glowOf = level.glowOf;
        var glows = level.glows;
        var next = cast.farthest;
        var s = sin;
        var c = cos;
        var px = x;
        var py = y;
        // The step along a wall, from its left end to its right one, for each side of a square.
        var alongX = [c, -c, s, -s] as Array<Float>;
        var alongZ = [s, -s, -c, c] as Array<Float>;
        var many = book.size();
        // Past this, squared, a wall is dark unless something else lights it.
        var dark = REACH * light.spread + 1;
        dark *= dark;
        for (var i = 0; i < many; i++) {
            var f = book[i];
            if ((f >> 15 & ajar) == 0) { continue; }
            var away = f >> 10 & 31;
            if (next > away) { next = cast.drawPast(dc, self, light, away); }
            f &= 1023;
            var dx = xs[f] - px;
            var dy = ys[f] - py;
            var side = sides[f];
            var x0 = dx * c - dy * s;
            var z0 = dx * s + dy * c;
            var ax = alongX[side];
            var az = alongZ[side];
            if ((x0 + z0 <= 0 && x0 + z0 + ax + az <= 0) || (z0 <= x0 && z0 + az <= x0 + ax) || (glowOf[f] == 0 && x0 * x0 + z0 * z0 > dark)) { continue; }
            if (parts[f] == STAIRS_PART && flight(dc, side, xs[f], ys[f], light)) { continue; }
            if (wall(dc, parts[f], x0, z0, ax, az, light, glows[glowOf[f]], -1)) {
                if (faces < MOST_FACES) { shown[faces] = f; }
                faces++;
            }
        }
        cast.drawPast(dc, self, light, -1);
    }

    // The stairs, if there is a picture of them from this very place. Then their steps lie as they truly would.
    private function flight(dc as Graphics.Dc, side as Number, x0 as Number, y0 as Number, light as Light) as Boolean {
        var way = FACES[side];
        var far = side == 0 ? y0 - y : side == 1 ? y - y0 : side == 2 ? x0 - x : x - x0;
        var turned = (heading - way + 4) % 4;
        var i;
        if (pose < PHASES && turned == 0) {
            i = Math.round((far - STAIR_NEAREST) * PHASES).toNumber();
            if (i < 0 || i >= STAIR_STEPS) { return false; }
        } else if (far >= 1 || turned == 2) {
            return false;
        } else {
            var turn = pose < PHASES ? 0 : pose - PHASES + 1;
            i = STAIR_STEPS - 1 + (turned == 0 ? turn : turned == 1 ? PHASES : 2 * PHASES - turn);
            if (turned == 1 && turn > 0) { return false; }
        }
        var sheet = i < STAIR_STEPS ? 0 : i < STAIR_STEPS + PHASES ? 1 : 2;
        var box = mBoxes[i];
        var look = mLook;
        var grow = box[6].toFloat();
        look[:bitmapX] = box[0] as Number;
        look[:bitmapY] = box[1] as Number;
        look[:bitmapWidth] = box[2] as Number;
        look[:bitmapHeight] = box[3] as Number;
        look[:tintColor] = light.stairs;
        mMatrix.setMatrix([grow, 0.0, (box[4] - grow * box[0]).toFloat(), 0.0, grow, (box[5] - grow * box[1] + horizon - mHigh / 2).toFloat()]);
        dc.drawBitmap2(0, 0, mKit.flights[sheet], look);
        look[:bitmapY] = 0;
        return true;
    }

    // A wall from x0, z0, to the right of the camera and ahead of it, one square long, or its left half (0) or right one (1). Returns false if it's out of the picture or in the dark.
    function wall(dc as Graphics.Dc, part as Number, x0 as Float, z0 as Float, ax as Float, az as Float, light as Light, glow as Array<Number>, half as Number) as Boolean {
        // Which part of it, from 0 at its left end to 1, lies inside the picture. Its sides are 45 degrees out.
        var from = 0.0;
        var to = 1.0;
        var in0 = x0 + z0;
        var in1 = in0 + ax + az;
        if (in0 <= 0) {
            if (in1 <= 0) { return false; }
            from = in0 / (in0 - in1);
        } else if (in1 < 0) {
            to = in0 / (in0 - in1);
        }
        in0 = z0 - x0;
        in1 = in0 + az - ax;
        if (in0 <= 0) {
            if (in1 <= 0) { return false; }
            var cut = in0 / (in0 - in1);
            if (cut > from) { from = cut; }
        } else if (in1 < 0) {
            var cut = in0 / (in0 - in1);
            if (cut < to) { to = cut; }
        }
        if (to - from < 0.004) { return false; }
        var z1 = z0 + az;
        var za = z0 + az * from;
        var zb = z0 + az * to;
        if (za < NARROWEST) { za = NARROWEST; }
        if (zb < NARROWEST) { zb = NARROWEST; }
        var whole = from <= 0 && to >= 1 && z0 > NARROWEST && z1 > NARROWEST;
        var slope = Math.ln(zb / za).toFloat();
        var k = whole ? Math.round(slope / STEP).toNumber() : z0 <= NARROWEST ? MOST : z1 <= NARROWEST ? -MOST : Math.round(Math.ln(z1 / z0) / STEP).toNumber();
        if (k > MOST) { k = MOST; }
        if (k < -MOST) { k = -MOST; }
        var nearest = za < zb ? za : zb;
        var close = false;
        if (half >= 0) {
            k = az > 0 ? HALF_SLANT : -HALF_SLANT;
        } else if (part == STAIRS_PART) {
            if (whole) { k = Math.round(slope / STEP).toNumber(); }
            if (k > MOST) { k = MOST; }
            if (k < -MOST) { k = -MOST; }
        } else if (to - from < HALVES_OF && nearest < HALVES_TO && (az > HALF_FROM || az < -HALF_FROM) && mKit.halves[part].size() > 0) {
            ax /= 2;
            az /= 2;
            var left = wall(dc, part, x0, z0, ax, az, light, glow, 0);
            return wall(dc, part, x0 + ax, z0 + az, ax, az, light, glow, 1) || left;
        } else if (to - from < SLIVER_OF) {
            var away = za > zb ? za : zb;
            var out = x0 + ax * (za > zb ? from : to);
            close = out * out + EYE * EYE > PAST_RIM * away * away;
            k = close ? 0 : Math.round(slope / STEP).toNumber();
            if (k > MOST) { k = MOST; }
            if (k < -MOST) { k = -MOST; }
        }

        // The picture holds the falloff from its near edge to its far one, so the tint is the light over what is there already.
        var lightA = light.at(x0, z0);
        var lightB = light.at(x0 + ax, z1);
        var far = mFarEdge[k + MOST];
        if (half < 0) {
            if (k > 0) { lightB /= far; } else { lightA /= far; }
        }
        if (lightA < 0.012 && lightB < 0.012 && glow[0] + glow[2] == 0) { return false; }

        var red = light.red;
        var green = light.green;
        var blue = light.blue;
        var glowRed = glow[0];
        var glowGreen = glow[1];
        var glowBlue = glow[2];
        if (part == STAIRS_PART) {
            lightA = 1.0;
            lightB = 1.0;
            red = (light.stairs >> 16).toFloat();
            green = (light.stairs >> 8 & 255).toFloat();
            blue = (light.stairs & 255).toFloat();
            glowRed = 0;
            glowGreen = 0;
            glowBlue = 0;
        }
        var size = nearest > FAR_FROM ? 1 : 0;
        var picture;
        var wide;
        var tall;
        if (half >= 0) {
            picture = mKit.halves[part][k > 0 ? half : 2 + half];
            wide = HALF_WIDE;
            tall = PLATE_TALL;
        } else if (part != STAIRS_PART && (close || (k == 0 && nearest < PLATE_TO && x0 < -0.3 && x0 > -0.7))) {
            picture = mKit.plates[part];
            wide = PLATE_WIDE;
            tall = PLATE_TALL;
        } else {
            picture = mKit.pictures[size * WALL_KINDS + part][k + MOST];
            wide = part == 0 && size == 0 ? FINE_WIDE : part == STAIRS_PART && size == 0 && (k > SHEET_SLANTS / 2 || k < -(SHEET_SLANTS / 2)) ? SLIM : mWide[size];
            tall = part == 0 && size == 0 ? FINE_TALL : mTall[size];
        }
        var slant = mKit.slants[k + MOST];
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
        var reach = focal * high / nearest;
        if (reach > mHigh) { reach = mHigh; }
        var many = (off * reach / (4 * WRONG_ROWS)).toNumber() + 1;
        if (half >= 0) { many = (off / HALF_SLOPE).toNumber() + 1; }
        if (close) { many = ((slope < 0 ? -slope : slope) / BESIDE_SLOPE).toNumber() + 1; }
        if (many > MOST_SLICES) { many = MOST_SLICES; }
        var change = lightB - lightA;
        var steps = ((change < 0 ? -change : change) * (to - from) * red / LIGHT_STEP).toNumber() + 1;
        if (steps > LIGHT_SLICES) { steps = LIGHT_SLICES; }
        if (steps > many) { many = steps; }
        var first = (s0 * wide).toNumber();
        var last = Math.ceil(s1 * wide).toNumber();
        if (last > wide) { last = wide; }
        if (many > last - first) { many = last - first; }

        var unit = focal * high / tall / 2 / (slant < 1 ? slant : 1.0);
        var eyeRow = tall * (high - EYE) / high;
        var look = mLook;
        look[:bitmapHeight] = tall;
        var matrix = mMatrix;
        var numbers = mNumbers;
        var centre = middle;
        var scale = focal;
        var level = horizon;
        var p = first;
        var q = p.toFloat() / wide;
        var zs = 1 / (1 - q * bend);
        var u = k == 0 ? q : (zs - 1) / (slant - 1);
        var zt = z0 + az * u;
        if (zt < NARROWEST) { zt = NARROWEST; }
        var sx = centre + scale * (x0 + ax * u) / zt;
        var grow = zs / zt;
        slices += many;
        for (var i = 1; i <= many; i++) {
            var next = i == many ? last : first + (last - first) * i / many;
            q = next.toFloat() / wide;
            zs = 1 / (1 - q * bend);
            var v = k == 0 ? q : (zs - 1) / (slant - 1);
            zt = z0 + az * v;
            if (zt < NARROWEST) { zt = NARROWEST; }
            var ex = centre + scale * (x0 + ax * v) / zt;
            var end = zs / zt;
            var across = (ex - sx + SLIVER) / (next - p);
            var down = unit * (grow + end);
            numbers[0] = across;
            numbers[2] = sx - across * p;
            numbers[4] = down;
            numbers[5] = level - down * eyeRow;
            matrix.setMatrix(numbers);
            var much = lightA + change * (u + v) / 2;
            var r = red * much + glowRed;
            var g = green * much + glowGreen;
            var b = blue * much + glowBlue;
            var most = r > b ? r : b;
            if (most > 255) {
                most = 255 / most;
                r *= most;
                g *= most;
                b *= most;
            }
            look[:tintColor] = r.toNumber() << 16 | g.toNumber() << 8 | b.toNumber();
            look[:bitmapX] = p;
            look[:bitmapWidth] = next - p;
            dc.drawBitmap2(0, 0, picture, look);
            p = next;
            u = v;
            sx = ex;
            grow = end;
        }
        return true;
    }
}
