import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

const PATCH_TILES = 5;
const PATCH_AHEAD = 4.0;
// Above this the camera sees more floor than the fine patch covers.
const PATCH_HIGHEST = 2.5;
const NOTHING = -1;
const PLAN_HIGH = NEAR_ROWS + FAR_ROWS;

// The whole floor is a map of 20 pixels to a metre. Around the camera a patch of it is kept much finer.
class Floor {
    private var mShop as Shop;
    private var mTiles as Array<Number>;
    private var mMap as Picture;
    private var mMapDc as Graphics.Dc;
    private var mPatch as Picture;
    private var mPatchDc as Graphics.Dc;
    // Which tile each part of the patch holds, and the light it was painted under, 0 while it is a coarse stand-in.
    private var mHeld as Array<Number> = [] as Array<Number>;
    private var mHeldStamps as Array<Number> = [] as Array<Number>;
    private var mWest as Number = NOTHING;
    private var mNorth as Number = NOTHING;
    private var mSharp as Boolean = false;

    private var mPlan as Picture;
    private var mPlanDc as Graphics.Dc;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode };
    private var mSlice as { :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number, :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode };
    private var mStrips as Array<{ :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number, :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode }>;
    private var mStripNumbers as Array<Six> = [] as Array<Six>;
    private var mHorizon as Float = -1.0;
    private var mWidth as Number;

    function initialize(width as Number, height as Number, shop as Shop, tiles as Array<Number>) {
        mShop = shop;
        mTiles = tiles;
        mWidth = width;
        mMap = newPicture(FLOOR_SIDE * FLOOR_PIECES, FLOOR_SIDE * FLOOR_PIECES);
        mMapDc = mMap.getDc();
        mPatch = newPicture(TILE_PIXELS * PATCH_TILES, TILE_PIXELS * PATCH_TILES);
        mPatchDc = mPatch.getDc();
        mPlan = newPicture(PLAN_WIDE, PLAN_HIGH);
        mPlanDc = mPlan.getDc();
        mLook = {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        mSlice = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => 1, :bitmapHeight => 1, :transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        mStrips = [];
        strip(FAR_STRIPS, PLAN_FARTHEST, FAR_SCALE, NEAR_ROWS);
        strip(NEAR_STRIPS, PLAN_MIDDLE, NEAR_SCALE, 0);
    }

    private function strip(edges as Array<Float>, last as Float, scale as Array<Float>, top as Number) as Void {
        for (var k = edges.size() - 1; k > 0; k--) {
            var far = FOCAL / edges[k];
            var near = FOCAL / edges[k - 1];
            var rowFar = top + (last - edges[k]) * scale[1];
            var rowNear = top + (last - edges[k - 1]) * scale[1];
            var across = (far + near) / 2 / scale[0];
            var down = (near - far) / (rowNear - rowFar);
            mStripNumbers.add([across, 0.0, mWidth / 2 - PLAN_WIDE / 2 * across, 0.0, down, far - down * rowFar] as Six);
            var first = Math.floor(rowFar).toNumber();
            mStrips.add({:bitmapX => 0, :bitmapY => first, :bitmapWidth => PLAN_WIDE, :bitmapHeight => Math.ceil(rowNear).toNumber() - first, :transform => new Graphics.AffineTransform(), :filterMode => Graphics.FILTER_MODE_BILINEAR});
        }
    }

    function pieces() as Number {
        return FLOOR_PIECES * FLOOR_PIECES;
    }

    function lay(piece as Number) as Void {
        var i = piece % FLOOR_PIECES;
        var j = piece / FLOOR_PIECES;
        tile(mMapDc, i * FLOOR_SIDE, j * FLOOR_SIDE, FLOOR_SIDE, i, j, FLOOR_PIECES, FLOOR_FIRST + piece);
    }

    private function tile(dc as Graphics.Dc, x as Number, y as Number, side as Number, i as Number, j as Number, across as Number, which as Number) as Void {
        var l = FLOOR_LIGHT;
        var part = l[2].toFloat() / across;
        var scale = side / part;
        var left = l[0] + i * part;
        var top = l[1] + j * part;
        var fromX = left.toNumber() - 1;
        var fromY = top.toNumber() - 1;
        var wide = part.toNumber() + 4;
        dc.setClip(x, y, side, side);
        mShop.light(dc, fromX, fromY, wide, wide, x - (left - fromX) * scale, y - (top - fromY) * scale, scale, scale);
        mShop.paint(dc, x, y, which);
        dc.clearClip();
    }

    // Moves the fine patch to what the camera looks at. New tiles start as an enlargement of the map.
    function follow(eye as Eye) as Void {
        var west = Math.round((eye.x + eye.sin * PATCH_AHEAD + FLOOR_HALF) / TILE_METRES - PATCH_TILES / 2.0).toNumber();
        var north = Math.round((FLOOR_HALF - eye.y - eye.cos * PATCH_AHEAD) / TILE_METRES - PATCH_TILES / 2.0).toNumber();
        west = west < 0 ? 0 : west > TILES_ACROSS - PATCH_TILES ? TILES_ACROSS - PATCH_TILES : west;
        north = north < 0 ? 0 : north > TILES_ACROSS - PATCH_TILES ? TILES_ACROSS - PATCH_TILES : north;
        if (west == mWest && north == mNorth) { return; }
        var right = mWest == NOTHING ? PATCH_TILES : west - mWest;
        var down = mWest == NOTHING ? PATCH_TILES : north - mNorth;
        if (right.abs() < PATCH_TILES && down.abs() < PATCH_TILES) { shift(right * TILE_PIXELS, down * TILE_PIXELS); }
        var dc = mPatchDc;
        mWest = west;
        mNorth = north;
        mSharp = false;
        var scale = FLOOR_FINE / FLOOR_COARSE;
        var side = (TILE_METRES * FLOOR_COARSE).toNumber();
        var held = new Array<Number>[PATCH_TILES * PATCH_TILES];
        var stamps = new Array<Number>[PATCH_TILES * PATCH_TILES];
        for (var j = 0; j < PATCH_TILES; j++) {
            for (var i = 0; i < PATCH_TILES; i++) {
                var slot = j * PATCH_TILES + i;
                var key = (north + j) * TILES_ACROSS + west + i;
                held[slot] = key;
                var i0 = i + right;
                var j0 = j + down;
                if (i0 >= 0 && i0 < PATCH_TILES && j0 >= 0 && j0 < PATCH_TILES) {
                    stamps[slot] = mHeldStamps[j0 * PATCH_TILES + i0];
                    continue;
                }
                stamps[slot] = 0;
                var fromX = (west + i) * side;
                var fromY = (north + j) * side;
                mMatrix.setMatrix([scale, 0.0, i * TILE_PIXELS - fromX * scale, 0.0, scale, j * TILE_PIXELS - fromY * scale]);
                mSlice[:bitmapX] = fromX;
                mSlice[:bitmapY] = fromY;
                mSlice[:bitmapWidth] = side;
                mSlice[:bitmapHeight] = side;
                dc.drawBitmap2(0, 0, mMap, mSlice);
            }
        }
        mHeld = held;
        mHeldStamps = stamps;
    }

    // Moves what is on the patch to the left and up. It goes by way of the plan, which is drawn anew after this, because
    // a second patch for a moment fills the graphics pool to where the watch closes apps.
    private function shift(left as Number, up as Number) as Void {
        var side = TILE_PIXELS * PATCH_TILES;
        var wide = side - left.abs();
        var high = side - up.abs();
        for (var j = 0; j < high; j += PLAN_HIGH) {
            var part = high - j < PLAN_HIGH ? high - j : PLAN_HIGH;
            var y = up >= 0 ? j : side - j - part;
            for (var i = 0; i < wide; i += PLAN_WIDE) {
                var across = wide - i < PLAN_WIDE ? wide - i : PLAN_WIDE;
                var x = left >= 0 ? i : side - i - across;
                mPlanDc.drawBitmap(-x - left, -y - up, mPatch);
                mPatchDc.setClip(x, y, across, part);
                mPatchDc.drawBitmap(x, y, mPlan);
            }
        }
        mPatchDc.clearClip();
    }

    // Paints the tile of the patch that most needs it. False when all are sharp.
    function sharpen() as Boolean {
        if (mSharp || mWest == NOTHING) { return false; }
        var stamp = mShop.stamp;
        var best = NOTHING;
        var least = 9.0e9;
        for (var slot = 0; slot < mHeld.size(); slot++) {
            var key = mHeld[slot];
            if (mHeldStamps[slot] == stamp || mTiles[key] < 0) { continue; }
            var dx = key % TILES_ACROSS - mWest - PATCH_TILES / 2;
            var dy = key / TILES_ACROSS - mNorth - PATCH_TILES / 2;
            var far = dx * dx + dy * dy + (mHeldStamps[slot] == 0 ? 0 : 20);
            if (far < least) {
                least = far;
                best = slot;
            }
        }
        if (best == NOTHING) {
            mSharp = true;
            return false;
        }
        var key = mHeld[best];
        tile(mPatchDc, best % PATCH_TILES * TILE_PIXELS, best / PATCH_TILES * TILE_PIXELS, TILE_PIXELS, key % TILES_ACROSS, key / TILES_ACROSS, TILES_ACROSS, mTiles[key]);
        mHeldStamps[best] = stamp;
        return true;
    }

    // Forgets the patch, because the map it was made from has been painted again.
    function forget() as Void {
        mWest = NOTHING;
    }

    function plan(eye as Eye) as Void {
        var plan = mPlanDc;
        plan.setColor(mShop.grass, mShop.grass);
        plan.fillRectangle(0, 0, PLAN_WIDE, PLAN_HIGH);
        if (eye.z < PATCH_HIGHEST) {
            plan.setClip(0, 0, PLAN_WIDE, NEAR_ROWS);
            place(eye, NEAR_SCALE, PLAN_MIDDLE * NEAR_SCALE[1], FLOOR_FINE, mWest * TILE_METRES - FLOOR_HALF, FLOOR_HALF - mNorth * TILE_METRES);
            plan.drawBitmap2(0, 0, mPatch, mLook);
        } else {
            plan.setClip(0, 0, PLAN_WIDE, NEAR_ROWS);
            place(eye, NEAR_SCALE, PLAN_MIDDLE * NEAR_SCALE[1], FLOOR_COARSE, -FLOOR_HALF, FLOOR_HALF);
            plan.drawBitmap2(0, 0, mMap, mLook);
        }
        plan.setClip(0, NEAR_ROWS, PLAN_WIDE, FAR_ROWS);
        place(eye, FAR_SCALE, NEAR_ROWS + PLAN_FARTHEST * FAR_SCALE[1], FLOOR_COARSE, -FLOOR_HALF, FLOOR_HALF);
        plan.drawBitmap2(0, 0, mMap, mLook);
        plan.clearClip();
    }

    function draw(dc as Graphics.Dc, eye as Eye) as Void {
        var strips = mStrips;
        var count = strips.size();
        var horizon = eye.horizon;
        if (horizon != mHorizon) {
            mHorizon = horizon;
            for (var k = 0; k < count; k++) {
                var six = mStripNumbers[k];
                (strips[k][:transform] as Graphics.AffineTransform).setMatrix([six[0], 0.0, six[2], 0.0, six[4], six[5] + horizon]);
            }
        }
        var plan = mPlan;
        for (var k = 0; k < count; k++) { dc.drawBitmap2(0, 0, plan, strips[k]); }
    }

    // Sets the matrix that lays a map of `fine` pixels to a metre, with its corner at west and north, on the plan.
    private function place(eye as Eye, scale as Array<Float>, zero as Float, fine as Float, west as Float, north as Float) as Void {
        var across = scale[0] / eye.z;
        var along = scale[1] / eye.z;
        var s = eye.sin;
        var c = eye.cos;
        var dx = west - eye.x;
        var dy = north - eye.y;
        mMatrix.setMatrix([
            c * across / fine, s * across / fine, PLAN_WIDE / 2 + (dx * c - dy * s) * across,
            -s * along / fine, c * along / fine, zero - (dx * s + dy * c) * along
        ]);
    }
}
