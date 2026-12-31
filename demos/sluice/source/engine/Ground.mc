import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const PLAN_WIDE = 240;
const NEAR_ROWS = 96;
const FAR_ROWS = 90;
const PLAN_TALL = NEAR_ROWS + FAR_ROWS;
// How much nearer than its last strip a plan goes on, in squares.
const PLAN_SPARE = 0.04;
const BREAK_NEAR = 1.9;
// From the floor, all that shows of a ceiling as high as the cellar's is then in the far half.
const HIGH_BREAK_NEAR = 1.6;
const GROUND_FOG = 0x0C0C10;
// Shows through where walls, floors and ceilings are cut at whole pixels and don't quite meet.
const SEAM = 0x241C18;
// Seen from less far above than this, a floor is thinner than a line.
const LEAST_DROP = 0.03;
const JOIN_PIXELS = 3;

typedef Strip as { :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number, :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode };

// A floor's or a ceiling's picture, turned once a frame into a plan of what lies ahead.
(:extendedCode)
class Plan {
    var picture as Graphics.BufferedBitmap;
    // Where the far half meets the near one, in squares ahead: at the edge of a strip, so that none takes from both, nor any that is two in one.
    var middle as Float;
    var farStrips as Number = 0;
    var edges as Array<Float>;
    var nearAcross as Float;
    var farAcross as Float;
    var nearAlong as Float;
    var farAlong as Float;
    private var mRows as Array<Number> = [] as Array<Number>;
    private var mMap as Graphics.BufferedBitmap;
    private var mLeft as Float;
    private var mTop as Float;
    private var mPixels as Number;
    private var mDc as Graphics.Dc;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number };

    // Two that never show at once can share the picture they're turned into.
    function initialize(map as Graphics.BufferedBitmap, box as Array<Number>, edges_ as Array<Float>, high as Boolean, shared as Graphics.BufferedBitmap?) {
        mMap = map;
        mPixels = box[2];
        mLeft = box[0].toFloat() / mPixels;
        mTop = box[1].toFloat() / mPixels;
        edges = edges_;
        var strips = edges.size() - 1;
        var farthest = edges[0];
        picture = shared != null ? shared : Graphics.createBufferedBitmap({:width => PLAN_WIDE, :height => PLAN_TALL, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        mDc = picture.getDc();
        mLook = {:transform => mMatrix};
        middle = farthest;
        for (var i = 0; i < strips; i++) {
            if (high ? edges[i] >= HIGH_BREAK_NEAR : edges[i] >= BREAK_NEAR && i % 2 == 0) {
                middle = edges[i];
                farStrips = i;
            }
        }
        farAcross = PLAN_WIDE / (2 * farthest);
        nearAcross = PLAN_WIDE / (2 * middle);
        nearAlong = NEAR_ROWS / (middle - edges[strips] + PLAN_SPARE);
        farAlong = FAR_ROWS / (farthest - middle);
        for (var i = 0; i <= strips; i++) { mRows.add(i < farStrips ? ((farthest - edges[i]) * farAlong).toNumber() : FAR_ROWS + ((middle - edges[i]) * nearAlong).toNumber()); }
    }

    // Takes another picture of the same squares.
    function show(map as Graphics.BufferedBitmap) as Void {
        mMap = map;
    }

    // Keeps only what lies on the viewer's side of a shaft, as its walls are drawn before a ceiling, or all of it from inside.
    function beside(shaft as Array<Number>, x as Float) as Void {
        var from = x < shaft[2] ? 0 : ((shaft[2] - mLeft) * mPixels).toNumber();
        var to = x >= shaft[0] ? mMap.getWidth() : ((shaft[0] - mLeft) * mPixels).toNumber();
        mLook[:bitmapX] = from;
        mLook[:bitmapY] = 0;
        mLook[:bitmapHeight] = mMap.getHeight();
        mLook[:bitmapWidth] = to - from;
    }

    // Turns the halves that the strips from `first` to `end` take from. A picture with see-through squares needs last frame's wiped off.
    function turn(walls as Walls, first as Number, end as Number, wipe as Boolean) as Void {
        var plan = mDc;
        var rows = mRows;
        var top = rows[first];
        var foot = rows[end] + 2;
        var strips = farStrips;
        var map = mMap;
        var look = mLook;
        var matrix = mMatrix;
        var pixels = mPixels;
        var s = walls.sin;
        var c = walls.cos;
        var dx = walls.x - mLeft;
        var dy = mTop - walls.y;
        // Where the camera is on the picture, along the plan's rows and across them.
        var x = dx * c + dy * s;
        var y = dy * c - dx * s;
        if (wipe) {
            plan.setClip(0, top, PLAN_WIDE, foot - top);
            plan.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
            plan.clear();
        }
        if (first < strips) {
            plan.setClip(0, top, PLAN_WIDE, (foot < FAR_ROWS ? foot : FAR_ROWS) - top);
            var across = farAcross;
            var along = farAlong;
            matrix.setMatrix([c * across / pixels, s * across / pixels, PLAN_WIDE / 2 - x * across, -s * along / pixels, c * along / pixels, edges[0] * along - y * along]);
            plan.drawBitmap2(0, 0, map, look);
        }
        if (end > strips) {
            if (top < FAR_ROWS) { top = FAR_ROWS; }
            plan.setClip(0, top, PLAN_WIDE, foot - top);
            var across = nearAcross;
            var along = nearAlong;
            matrix.setMatrix([c * across / pixels, s * across / pixels, PLAN_WIDE / 2 - x * across, -s * along / pixels, c * along / pixels, FAR_ROWS + middle * along - y * along]);
            plan.drawBitmap2(0, 0, map, look);
        }
    }
}

const HAZE_A_SQUARE = 0.12;
const HALL_HAZE = 0.07;

// Lays a plan out as the view: strips, each at its own scale. The same strips do for a floor at any height or slope, which only moves and leans them.
class Strips {
    private var mPlan as Plan;
    private var mEdges as Array<Float>;
    private var mUp as Boolean;
    private var mWidth as Number;
    // Where the horizon is on the screen, and how much of that is on this plane's side of it.
    private var mHorizon as Float;
    var pixelsDown as Float = 0.0;
    private var mSide as Float;
    private var mHigh as Number;
    private var mFocal as Float;
    // How far from the eye the plane was taken to be, and is now.
    private var mBase as Float;
    private var mDrop as Float;
    private var mLooks as Array<Strip> = [] as Array<Strip>;
    private var mTurns as Array<Graphics.AffineTransform> = [] as Array<Graphics.AffineTransform>;
    private var mWide as Array<Float> = [] as Array<Float>;
    private var mLeft as Array<Float> = [] as Array<Float>;
    private var mTall as Array<Float> = [] as Array<Float>;
    private var mShift as Array<Float> = [] as Array<Float>;
    private var mFrom as Array<Float> = [] as Array<Float>;
    private var mLevel as Array<Float> = [] as Array<Float>;
    private var mSkips as Array<Number> = [] as Array<Number>;
    private var mWhole as Boolean = false;
    private var mBright as Float = 1.0;
    // What lights it, if anything carried does, and whether it is seen in water.
    var lantern as Lantern?;
    var inWater as Boolean = false;
    private var mShone as Float = 0.0;
    private var mShoneFrom as Number = 0;
    private var mShoneTo as Number = 0;
    private var mFirst as Number = 0;
    private var mEnd as Number = 0;
    private var mShown as Number = 0;
    private var mSeen as Number = 0;
    private var mSeenFrom as Float = 0.0;
    // Which strip each depth lies in, STEPS_PER_SQUARE to a square.
    private var mStripAt as Array<Number> = [] as Array<Number>;

    // A floor that is seen from nearer than `drop` can't have the strips' ends, which a round screen hides, left out.
    function initialize(plan as Plan, edges as Array<Float>, drop as Float, up as Boolean, trim as Boolean, haze as Float, centred as Boolean, width as Number, height as Number) {
        mPlan = plan;
        mEdges = edges;
        mUp = up;
        mWidth = width;
        mHorizon = height / 2.0;
        mSide = mHorizon;
        mHigh = height;
        mFocal = width / 2.0;
        mBase = drop;
        mDrop = drop;
        for (var i = 0; i < edges.size() - 1; i++) { strip(i, trim, haze, centred); }
        var i = edges.size() - 2;
        for (var n = 0; n <= edges[0] * STEPS_PER_SQUARE; n++) {
            while (i > 0 && edges[i] * STEPS_PER_SQUARE < n) { i--; }
            mStripAt.add(i);
        }
    }

    private function strip(i as Number, trim as Boolean, haze as Float, centred as Boolean) as Void {
        var plan = mPlan;
        var far = mEdges[i];
        var near = mEdges[i + 1];
        var from = mFocal * mBase / far;
        var to = mFocal * mBase / near;
        var middle = (far + near) / 2;
        var isFar = far > plan.middle;
        var y0 = isFar ? (plan.edges[0] - far) * plan.farAlong : FAR_ROWS + (plan.middle - far) * plan.nearAlong;
        var y1 = isFar ? (plan.edges[0] - near) * plan.farAlong : FAR_ROWS + (plan.middle - near) * plan.nearAlong;
        var tall = (to - from) / (y1 - y0);
        var top = Math.floor(y0).toNumber();
        if (top < 0) { top = 0; }
        var foot = Math.ceil(y1).toNumber() + 1;
        var end = isFar ? FAR_ROWS : PLAN_TALL;
        if (foot > end) { foot = end; }
        if (!isFar && top < FAR_ROWS) { top = FAR_ROWS; }
        // A strip is right at its ends and shows what is too far off between them. Centred, it is out by half as much either way, and its scale is right halfway down the screen instead of halfway along the floor.
        if (centred && !mUp) {
            // The plan has no more rows there to cover the join with.
            if (isFar && foot == end) { tall += JOIN_PIXELS / (y1 - y0); }
            y0 += (far - near) * (far - near) / (3 * (far + near)) * (isFar ? plan.farAlong : plan.nearAlong);
            middle = 2 * far * near / (far + near);
        }
        var wide = mFocal / middle / (isFar ? plan.farAcross : plan.nearAcross);
        mWide.add(wide);
        mLeft.add(mWidth / 2 - wide * PLAN_WIDE / 2);
        mTall.add(tall);
        mShift.add(from - y0 * tall);
        mFrom.add(from);
        // The corners of a round screen never show.
        var gap = !trim ? 0.0 : from < mFocal ? mFocal - Math.sqrt(mFocal * mFocal - from * from).toFloat() : mFocal;
        var skip = (gap / wide - (mWidth / wide - PLAN_WIDE) / 2).toNumber();
        if (skip < 0) { skip = 0; }
        mSkips.add(skip);
        var light = 1.1 - middle * haze;
        light = light > 1 ? 1.0 : light < 2 * haze ? 2 * haze : light;
        mLevel.add(light * 255);
        var matrix = new Graphics.AffineTransform();
        mTurns.add(matrix);
        mLooks.add({:bitmapX => skip, :bitmapY => top, :bitmapWidth => PLAN_WIDE - 2 * skip, :bitmapHeight => foot - top, :transform => matrix, :tintColor => grey(light * 255), :filterMode => Graphics.FILTER_MODE_POINT});
    }

    private function grey(light as Float) as Number {
        return light.toNumber() * 0x010101;
    }

    function shade(bright as Float) as Void {
        if (bright == mBright) { return; }
        mBright = bright;
        for (var i = 0; i < mLooks.size(); i++) { mLooks[i][:tintColor] = grey(mLevel[i] * bright); }
    }

    private function shine(by as Lantern, first as Number, end as Number) as Void {
        mShone = by.scale;
        mShoneFrom = first;
        mShoneTo = end;
        var edges = mEdges;
        var looks = mLooks;
        var tints = inWater ? by.murk : by.tints;
        var scale = by.scale;
        var last = by.last;
        for (var i = first; i < end; i++) {
            var n = (edges[i] * scale).toNumber();
            looks[i][:tintColor] = tints[n < last ? n : last];
        }
    }

    // For a view that is tipped, or level again. The round screen's corners are then elsewhere, so the strips get their ends back.
    function tilt(horizon as Float) as Void {
        mHorizon = horizon;
        mSide = mUp ? horizon : mHigh - horizon;
        mDrop = -1.0;
        mSeenFrom = 0.0;
        var whole = horizon != mHigh / 2.0;
        if (whole == mWhole) { return; }
        mWhole = whole;
        for (var i = 0; i < mLooks.size(); i++) {
            var skip = whole ? 0 : mSkips[i];
            mLooks[i][:bitmapX] = skip;
            mLooks[i][:bitmapWidth] = PLAN_WIDE - 2 * skip;
        }
    }

    private function reset(first as Number, end as Number) as Void {
        mFirst = first;
        mEnd = end;
        var part = mDrop / mBase;
        var half = mHorizon;
        var talls = mTall;
        var shifts = mShift;
        var wides = mWide;
        var lefts = mLeft;
        var turns = mTurns;
        var from = mFrom;
        var last = mSide / part;
        mShown = first;
        for (var i = first; i < end && from[i] <= last; i++) {
            var tall = talls[i] * part;
            var shift = shifts[i] * part;
            turns[i].setMatrix([wides[i], 0.0, lefts[i], 0.0, mUp ? -tall : tall, mUp ? half - shift : half + shift]);
            mShown = i + 1;
        }
    }

    function shown(drop as Float) as Number {
        if (drop != mSeenFrom) {
            mSeenFrom = drop;
            mSeen = 0;
            while (mSeen < mFrom.size() && mFrom[mSeen] * drop / mBase <= mSide) { mSeen++; }
        }
        return mSeen;
    }

    // The first strip that is no farther off than `far`, and how many there are until one starts more than so many rows from the horizon.
    function since(far as Float) as Number {
        var n = (far * STEPS_PER_SQUARE).toNumber() + 1;
        return n < mStripAt.size() ? mStripAt[n] : 0;
    }

    function until(drop as Float, rows as Float) as Number {
        if (rows < 1) { return 0; }
        var n = (mFocal * drop / rows * STEPS_PER_SQUARE).toNumber();
        return n < mStripAt.size() ? mStripAt[n] + 1 : 0;
    }

    function gap(drop as Float) as Number {
        return (mFrom[0] * drop / mBase).toNumber();
    }

    function lay(dc as Graphics.Dc, drop as Float, first as Number, end as Number) as Void {
        if (drop != mDrop) {
            mDrop = drop;
            reset(first, end);
        } else if (first < mFirst || end > mEnd) {
            reset(first < mFirst ? first : mFirst, end > mEnd ? end : mEnd);
        }
        if (end > mShown) { end = mShown; }
        var by = lantern;
        if (by != null && (by.scale != mShone || first < mShoneFrom || end > mShoneTo)) { shine(by, first, end); }
        var looks = mLooks;
        var source = mPlan.picture;
        var y = pixelsDown;
        for (var i = first; i < end; i++) { dc.drawBitmap2(0, y, source, looks[i]); }
    }

    // Which strips a rectangle of the floor shows in: the first one's number and the last one's, plus one, times 64, or 0.
    function under(s as Float, c as Float, west as Float, south as Float, east as Float, north as Float) as Number {
        var near = 99.0;
        var far = west < 0 && east > 0 && south < 0 && north > 0 ? 0.01 : 0.0;
        if (far > 0) { near = 0.0; }
        // Its corners, if they are in view: `one` and `two` are how far they are inside the view's sides, 45 degrees out.
        var a = s + c;
        var b = s - c;
        var westOne = west * a;
        var westTwo = west * b;
        var eastOne = east * a;
        var eastTwo = east * b;
        var southOne = -south * b;
        var southTwo = south * a;
        var northOne = -north * b;
        var northTwo = north * a;
        var one = westOne + southOne;
        var two = westTwo + southTwo;
        if (one >= 0 && two >= 0) {
            one = (one + two) / 2;
            if (one < near) { near = one; }
            if (one > far) { far = one; }
        }
        one = westOne + northOne;
        two = westTwo + northTwo;
        if (one >= 0 && two >= 0) {
            one = (one + two) / 2;
            if (one < near) { near = one; }
            if (one > far) { far = one; }
        }
        one = eastOne + southOne;
        two = eastTwo + southTwo;
        if (one >= 0 && two >= 0) {
            one = (one + two) / 2;
            if (one < near) { near = one; }
            if (one > far) { far = one; }
        }
        one = eastOne + northOne;
        two = eastTwo + northTwo;
        if (one >= 0 && two >= 0) {
            one = (one + two) / 2;
            if (one < near) { near = one; }
            if (one > far) { far = one; }
        }
        if (a < LEAST_TURN && a > -LEAST_TURN) { a = LEAST_TURN; }
        if (b < LEAST_TURN && b > -LEAST_TURN) { b = LEAST_TURN; }
        one = (a > 0 ? west : east) / a;
        two = (a > 0 ? east : west) / a;
        var other = (b < 0 ? south : north) / -b;
        if (other > one) { one = other; }
        other = (b < 0 ? north : south) / -b;
        if (other < two) { two = other; }
        if (one < 0) { one = 0.0; }
        if (one <= two) {
            if (one < near) { near = one; }
            if (two > far) { far = two; }
        }
        one = (b > 0 ? west : east) / b;
        two = (b > 0 ? east : west) / b;
        other = (a > 0 ? south : north) / a;
        if (other > one) { one = other; }
        other = (a > 0 ? north : south) / a;
        if (other < two) { two = other; }
        if (one < 0) { one = 0.0; }
        if (one <= two) {
            if (one < near) { near = one; }
            if (two > far) { far = two; }
        }
        if (far == 0) { return 0; }
        var stripAt = mStripAt;
        var last = stripAt.size() - 1;
        var n = ((far + UNDER_SLACK) * STEPS_PER_SQUARE).toNumber() + 1;
        var first = stripAt[n < last ? n : last];
        n = near < UNDER_SLACK ? 0 : ((near - UNDER_SLACK) * STEPS_PER_SQUARE).toNumber();
        return first | (stripAt[n < last ? n : last] + 1) << 6;
    }

    // A floor that leans: `ahead` and `aside` are how much it rises for each square ahead and to the right, and `drop` how far below the eye it would be underfoot. Only the squares of the `ramp` are laid, and a little less to either side, where the walls already are.
    function lean(dc as Graphics.Dc, drop as Float, ahead as Float, aside as Float, first as Number, end as Number, walls as Walls, ramp as Array<Number>) as Void {
        var s = walls.sin;
        var c = walls.cos;
        // Square on to a side, that side cuts the view across. A slant too small to see does the same without another case.
        if (s.abs() < LEAST_TURN) { s = s < 0 ? -LEAST_TURN : LEAST_TURN; }
        if (c.abs() < LEAST_TURN) { c = c < 0 ? -LEAST_TURN : LEAST_TURN; }
        // Where the line across the view at some depth enters and leaves those squares, by how far it is to the right: at the first number less the depth times the second.
        var xIn = ((c > 0 ? ramp[0] : ramp[2]) - walls.x) / c;
        var xOut = ((c > 0 ? ramp[2] : ramp[0]) - walls.x) / c;
        var xTurn = s / c;
        var yIn = (walls.y - (s > 0 ? ramp[3] : ramp[1])) / s;
        var yOut = (walls.y - (s > 0 ? ramp[1] : ramp[3])) / s;
        var yTurn = -c / s;
        var part = drop / mBase;
        var edges = mEdges;
        var source = mPlan.picture;
        var middle = mFocal;
        var level = mHorizon - middle * ahead + aside * middle;
        var wides = mWide;
        var lefts = mLeft;
        var talls = mTall;
        var shifts = mShift;
        var looks = mLooks;
        var turns = mTurns;
        var half = PLAN_WIDE / 2;
        var far = edges[first];
        for (var i = first; i < end; i++) {
            var near = edges[i + 1];
            var z = (far + near) / 2;
            var from = xIn - (xTurn > 0 ? near : far) * xTurn;
            var to = xOut - (xTurn > 0 ? far : near) * xTurn;
            // The strip has one scale, but its sides close in along it.
            from *= z / (from < 0 ? far : near);
            to *= z / (to > 0 ? far : near);
            far = near;
            var cut = yIn - z * yTurn;
            if (cut > from) { from = cut; }
            cut = yOut - z * yTurn;
            if (cut < to) { to = cut; }
            if (from >= to || from > z || to < -z) { continue; }
            var wide = wides[i];
            var scale = middle / z / wide;
            var left = from <= -z ? 0 : (half + from * scale).toNumber() + 1;
            var right = to >= z ? PLAN_WIDE : (half + to * scale).toNumber();
            if (left < 0) { left = 0; }
            if (right > PLAN_WIDE) { right = PLAN_WIDE; }
            if (left >= right) { continue; }
            var look = looks[i];
            look[:bitmapX] = left;
            look[:bitmapWidth] = right - left;
            turns[i].setMatrix([wide, 0.0, lefts[i], -aside * wide, talls[i] * part, level + shifts[i] * part - aside * lefts[i]]);
            dc.drawBitmap2(0, pixelsDown, source, look);
        }
    }
}

const LEAST_TURN = 0.01;
// How much farther a floor may show than where it ends, as its strips are cut at whole pixels.
const UNDER_SLACK = 0.05;
const STEPS_PER_SQUARE = 12;
const SKY_TILES = 16;

// A picture of the whole way round, in tiles that each fit the screen at both ends, so that the skyline turns at the walls' own pace.
class Sky {
    private var mPicture as Graphics.BufferedBitmap;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as Strip;
    private var mMiddle as Float;
    private var mTall as Float;

    function initialize(picture as Graphics.BufferedBitmap, width as Number, height as Number) {
        mPicture = picture;
        mMiddle = width / 2.0;
        mTall = height / 2.0 / SKY_TALL;
        mLook = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => SKY_WIDE / SKY_TILES, :bitmapHeight => SKY_TALL, :transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_POINT};
    }

    function draw(dc as Graphics.Dc, heading as Float, top as Float) as Void {
        if (top > 0) {
            dc.setColor(SKY_TOP, SKY_TOP);
            dc.fillRectangle(0, 0, dc.getWidth(), top + 1);
        }
        var tile = TURN / SKY_TILES;
        var n = Math.floor((heading - TURN / 8) / tile).toNumber();
        var wide = SKY_WIDE / SKY_TILES;
        var middle = mMiddle;
        var tall = mTall;
        var picture = mPicture;
        var matrix = mMatrix;
        var look = mLook;
        var left = middle * Math.tan(n * tile - heading).toFloat();
        for (; n * tile < heading + TURN / 8; n++) {
            var right = middle * Math.tan((n + 1) * tile - heading).toFloat();
            var column = (n + SKY_TILES) % SKY_TILES * wide;
            var across = (right - left + SLIVER) / wide;
            matrix.setMatrix([across, 0.0, middle + left - across * column, 0.0, tall, top]);
            look[:bitmapX] = column;
            dc.drawBitmap2(0, 0, picture, look);
            left = right;
        }
    }
}
