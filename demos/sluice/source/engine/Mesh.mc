import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// What is nearer than this, or behind the player, is cut off.
const MESH_NEAR = 0.06;
// Below this much light from the lamps, what glows has gone out too.
const GLOW_FROM = 0.6;
const GLOW_OUT = 0.3;

const SLOW_MS = 85;
const SLOW_FRAMES = 3;
const UNSEEN_MS = 1500;

// A thing of flat faces, as an app's own tools bake it. They have worked out which faces show from each half square, and in what order.
class Mesh {
    // Upright lines that corners share. Of each: x, y, then its corners: where that is on the screen, and how high it stands.
    private var mPosts as Array<Array> = [] as Array<Array>;
    // The corners of each face, by number, and the very same pairs as in mPosts, so that moving a corner moves it in every face.
    private var mFaces as Array<Array<Number> >;
    private var mShapes as Array<Array<Graphics.Point2D> > = [] as Array<Array<Graphics.Point2D> >;
    private var mColours as Array<Number>;
    private var mGlows as Array<Number>;
    // Where in mSheet the picture of a face is, or null for one of a plain colour.
    private var mPictures as Array<Array<Number>?>;
    private var mSheet as WatchUi.BitmapResource;
    // Of each half square: which of mBooks it has, and which for the stand-in.
    private var mWhere as Dictionary<Number, Array<Number> > = {} as Dictionary<Number, Array<Number> >;
    // The corners of the ground it stands on: x and y of each.
    private var mGround as Array<Float>;
    private var mPlain as Boolean = false;
    private var mDrawnAt as Number = 0;
    private var mSlow as Number = 0;
    // Which faces, far to near, and which posts they stand on.
    private var mBooks as Array<Array<Array<Number> > >;
    // The view that mSpots is of.
    private var mSeen as Array<Numeric> = [0, 0, 0, 0, 0, 0] as Array<Numeric>;
    private var mSeenAt as Number = -1;
    private var mPast as Boolean = false;
    private var mSpots as Array<Graphics.Point2D> = [] as Array<Graphics.Point2D>;
    // Of each corner: x, y and z.
    private var mCorners as Array<Array<Float> >;
    private var mPainted as Array<Number>;
    private var mTint as Number = -1;
    private var mGlowing as Boolean = true;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as Strip;

    function initialize(from as Array, sheet as WatchUi.BitmapResource) {
        var stacks = from[0] as Array<Array<Numeric> >;
        mFaces = from[1] as Array<Array<Number> >;
        mColours = from[2] as Array<Number>;
        mGlows = from[3] as Array<Number>;
        mPictures = from[4] as Array<Array<Number>?>;
        var where = from[5] as Array<Number>;
        for (var i = 0; i < where.size(); i += 3) { mWhere[where[i]] = [where[i + 1], where[i + 2]] as Array<Number>; }
        mBooks = from[6] as Array<Array<Array<Number> > >;
        mSheet = sheet;
        mLook = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => 0, :bitmapHeight => 0, :transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        var west = stacks[0][0] as Float;
        var south = stacks[0][1] as Float;
        var east = west;
        var north = south;
        for (var p = 1; p < stacks.size(); p++) {
            var x = stacks[p][0] as Float;
            var y = stacks[p][1] as Float;
            if (x < west) { west = x; } else if (x > east) { east = x; }
            if (y < south) { south = y; } else if (y > north) { north = y; }
        }
        mGround = [west, south, east, south, east, north, west, north] as Array<Float>;
        mCorners = new Array<Array<Float> >[from[7] as Number];
        mPainted = new Array<Number>[mFaces.size()];
        for (var i = 0; i < mCorners.size(); i++) { mSpots.add([0.0, 0.0]); }
        for (var p = 0; p < stacks.size(); p++) {
            var stack = [stacks[p][0], stacks[p][1]] as Array;
            for (var k = 2; k < stacks[p].size(); k += 2) {
                var n = stacks[p][k] as Number;
                stack.add(mSpots[n]);
                stack.add(stacks[p][k + 1]);
                mCorners[n] = [stacks[p][0], stacks[p][1], stacks[p][k + 1] as Float] as Array<Float>;
            }
            mPosts.add(stack);
        }
        for (var i = 0; i < mFaces.size(); i++) {
            var shape = [] as Array<Graphics.Point2D>;
            for (var k = 0; k < mFaces[i].size(); k++) { shape.add(mSpots[mFaces[i][k]]); }
            mShapes.add(shape);
        }
    }

    function draw(dc as Graphics.Dc, walls as Walls, tint as Number) as Void {
        var here = mWhere[(walls.y * 2).toNumber() * 2 * LEVEL_WIDE + (walls.x * 2).toNumber()];
        if (here == null || !inView(walls)) { return; }
        choose();
        var at = here[mPlain ? 1 : 0];
        var glowing = walls.bright >= GLOW_FROM;
        if (tint != mTint || glowing != mGlowing) { paint(tint, glowing); }
        var faces = mBooks[at][0];
        var past = project(walls, at, mBooks[at][1]);
        var shapes = mShapes;
        var painted = mPainted;
        dc.setAntiAlias(true);
        for (var i = 0, last = faces.size(); i < last; i++) {
            var f = faces[i];
            var colour = painted[f];
            if (colour < 0) {
                if (!past || ahead(walls, mFaces[f])) { lay(dc, shapes[f] as Array<Array<Float> >, mPictures[f] as Array<Number>); }
                continue;
            }
            dc.setColor(colour, -1);
            if (past && !ahead(walls, mFaces[f])) {
                cut(dc, walls, mFaces[f]);
                continue;
            }
            dc.fillPolygon(shapes[f]);
        }
        dc.setAntiAlias(false);
    }

    private function inView(walls as Walls) as Boolean {
        var s = walls.sin;
        var c = walls.cos;
        var ground = mGround;
        var behind = 0;
        var left = 0;
        var right = 0;
        for (var i = 0; i < 8; i += 2) {
            var x = ground[i] - walls.x;
            var y = ground[i + 1] - walls.y;
            var edge = (x * s + y * c) * walls.middle;
            var aside = (x * c - y * s) * walls.focal;
            if (edge < 0) { behind++; }
            if (aside < -edge) { left++; }
            if (aside > edge) { right++; }
        }
        return behind < 4 && left < 4 && right < 4;
    }

    // Its stand-in from when frames are slow until it has been out of sight, so that it never changes back and forth.
    private function choose() as Void {
        var now = System.getTimer();
        var ms = now - mDrawnAt;
        mDrawnAt = now;
        if (ms > UNSEEN_MS) {
            mPlain = false;
            mSlow = 0;
        } else {
            mSlow = ms > SLOW_MS ? mSlow + 1 : 0;
            if (mSlow == SLOW_FRAMES) { mPlain = true; }
        }
    }

    // Puts the corners on the screen, unless they are there. Returns whether any is beside the player or behind.
    private function project(walls as Walls, at as Number, those as Array<Number>) as Boolean {
        var s = walls.sin;
        var c = walls.cos;
        var x = walls.x;
        var y = walls.y;
        var horizon = walls.horizon;
        var eye = walls.eye;
        var seen = mSeen;
        if (x == seen[0] && y == seen[1] && s == seen[2] && c == seen[3] && horizon == seen[4] && eye == seen[5] && at == mSeenAt) { return mPast; }
        mSeen = [x, y, s, c, horizon, eye] as Array<Numeric>;
        mSeenAt = at;
        var posts = mPosts;
        var px = x * s + y * c;
        var focal = walls.focal;
        var side = c * focal;
        var other = s * focal;
        var py = x * side - y * other;
        var middle = walls.middle;
        var past = false;
        for (var i = those.size() - 1; i >= 0; i--) {
            var post = posts[those[i]];
            x = post[0] as Float;
            y = post[1] as Float;
            var away = x * s + y * c - px;
            if (away < MESH_NEAR) {
                past = true;
                continue;
            }
            x = middle + (x * side - y * other - py) / away;
            y = focal / away;
            for (var k = post.size() - 1; k > 2; k -= 2) {
                var spot = post[k - 1] as Array<Float>;
                spot[0] = x;
                spot[1] = horizon + (eye - (post[k] as Float)) * y;
            }
        }
        mPast = past;
        return past;
    }

    private function away(walls as Walls, corner as Array<Float>) as Float {
        return (corner[0] - walls.x) * walls.sin + (corner[1] - walls.y) * walls.cos;
    }

    // Whether all of a face is in front of the player.
    private function ahead(walls as Walls, those as Array<Number>) as Boolean {
        for (var i = 0; i < those.size(); i++) {
            if (away(walls, mCorners[those[i]]) < MESH_NEAR) { return false; }
        }
        return true;
    }

    // A picture on an upright face, as high as that is in its middle.
    private function lay(dc as Graphics.Dc, shape as Array<Array<Float> >, from as Array<Number>) as Void {
        var a = shape[3];
        var b = shape[2];
        var high = (shape[1][1] - b[1] + shape[0][1] - a[1]) / 2;
        var top = (a[1] + b[1] + shape[1][1] + shape[0][1]) / 4 - high / 2;
        var leans = (b[1] - a[1] + shape[1][1] - shape[0][1]) / 2;
        var look = mLook;
        look[:bitmapX] = from[0];
        look[:bitmapY] = from[1];
        look[:bitmapWidth] = from[2];
        look[:bitmapHeight] = from[3];
        // It is moved by where it is in the sheet, too.
        var wide = (b[0] - a[0]) / from[2];
        leans /= from[2];
        high /= from[3];
        mMatrix.setMatrix([wide, 0.0, a[0] - from[0] * wide, leans, high, top - leans * (from[0] + from[2] / 2) - from[1] * high]);
        dc.drawBitmap2(0, 0, mSheet, look);
    }

    // A face that goes past the player, as far as MESH_NEAR.
    private function cut(dc as Graphics.Dc, walls as Walls, those as Array<Number>) as Void {
        var shape = [] as Array<Graphics.Point2D>;
        var many = those.size();
        var scale = walls.focal / MESH_NEAR;
        for (var i = 0; i < many; i++) {
            var from = mCorners[those[i]];
            var to = mCorners[those[(i + 1) % many]];
            var a = away(walls, from);
            var b = away(walls, to);
            if (a >= MESH_NEAR) { shape.add(mSpots[those[i]]); }
            if ((a < MESH_NEAR) == (b < MESH_NEAR)) { continue; }
            var part = (MESH_NEAR - a) / (b - a);
            var x = from[0] + (to[0] - from[0]) * part - walls.x;
            var y = from[1] + (to[1] - from[1]) * part - walls.y;
            shape.add([walls.middle + (x * walls.cos - y * walls.sin) * scale, walls.horizon + (walls.eye - from[2] - (to[2] - from[2]) * part) * scale]);
        }
        if (shape.size() > 2) { dc.fillPolygon(shape); }
    }

    private function paint(tint as Number, glowing as Boolean) as Void {
        mTint = tint;
        mGlowing = glowing;
        mLook[:tintColor] = tint;
        for (var i = 0; i < mPainted.size(); i++) { mPainted[i] = mPictures[i] != null ? -1 : mGlows[i] == 0 ? tinted(mColours[i], tint) : glowing ? mColours[i] : dimmed(mColours[i], GLOW_OUT); }
    }

    private function tinted(colour as Number, tint as Number) as Number {
        return (colour >> 16) * (tint >> 16) / 255 << 16 | (colour >> 8 & 255) * (tint >> 8 & 255) / 255 << 8 | (colour & 255) * (tint & 255) / 255;
    }
}
