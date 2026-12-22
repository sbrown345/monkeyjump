import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

const TEMP_SIDE = 200;
// The part of a seam, at each end, over which its two triangles come to overlap in full.
const SEAM_END = 0.04;

// Paints things: their own colours times the light of the hour, a little in every frame.
class Shop {
    // Goes up when the light changes. What was painted under an older one is stale.
    var stamp as Number = 0;
    var hour as Number;
    var tint as Number = HERO_TINT[0];
    var grass as Number = GRASS[0];
    var paints as Array<ResourceId> = $.paints();
    private var mFloor as Floor?;
    private var mSky as Sky?;
    private var mTown as Town?;
    private var mSheet as Picture = newPicture(LIGHT_WIDE, LIGHT_HIGH);
    private var mSheetDc as Graphics.Dc = mSheet.getDc();
    private var mTemp as Picture = newPicture(TEMP_SIDE, TEMP_SIDE);
    private var mTempDc as Graphics.Dc = mTemp.getDc();
    private var mLit as Picture = newPicture(TEMP_SIDE, TEMP_SIDE);
    private var mLitDc as Graphics.Dc = mLit.getDc();
    private var mPlain as Picture = newPicture(TEMP_SIDE, TEMP_SIDE);
    private var mPlainDc as Graphics.Dc = mPlain.getDc();
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mSlice as { :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number, :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode };
    private var mWhole as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode };
    private var mLights as Array<ResourceId> = $.lights();
    private var mLoaded as Number = 0;
    private var mTurn as Boolean = false;

    private var mFace as Face?;
    private var mLarge as Boolean = false;
    private var mPart as Number = 0;
    private var mPieces as Array<Picture> = [] as Array<Picture>;

    function initialize(start as Number) {
        hour = start;
        mSlice = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => 1, :bitmapHeight => 1, :transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        mWhole = {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        shine();
    }

    function stock(floor as Floor, sky as Sky, town as Town) as Void {
        mFloor = floor;
        mSky = sky;
        mTown = town;
    }

    // Floor, sky and town hold on to the shop. Unless it lets go of them, all their pictures outlive the last use of them.
    function close() as Void {
        mFloor = null;
        mSky = null;
        mTown = null;
    }

    function nextHour() as Void {
        hour = (hour + 1) % LIGHT_HOURS;
        shine();
        (mTown as Town).fade();
        mFace = null;
    }

    private function shine() as Void {
        for (var i = 0; i < LIGHT_CUTS; i++) {
            mSheetDc.drawBitmap(i % LIGHT_COLUMNS * LIGHT_CUT_WIDE, i / LIGHT_COLUMNS * LIGHT_CUT_HIGH, WatchUi.loadResource(mLights[hour * LIGHT_CUTS + i]) as WatchUi.BitmapResource);
        }
        tint = HERO_TINT[hour];
        grass = GRASS[hour];
        stamp++;
    }

    // Lays the part of the light sheet at x, y on dc, `scale` times as large, from left and top on.
    function light(dc as Graphics.Dc, x as Number, y as Number, wide as Number, high as Number, left as Float, top as Float, across as Float, down as Float) as Void {
        mMatrix.setMatrix([across, 0.0, left - x * across, 0.0, down, top - y * down]);
        mSlice[:bitmapX] = x;
        mSlice[:bitmapY] = y;
        mSlice[:bitmapWidth] = wide;
        mSlice[:bitmapHeight] = high;
        dc.drawBitmap2(0, 0, mSheet, mSlice);
    }

    function paint(dc as Graphics.Dc, x as Number, y as Number, which as Number) as Void {
        dc.setBlendMode(Graphics.BLEND_MODE_MULTIPLY);
        dc.drawBitmap(x, y, WatchUi.loadResource(paints[which]) as WatchUi.BitmapResource);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    // Paints something with holes in it, under the light laid on mLit. The holes stay clear because the watch multiplies
    // alpha too. Garmin's simulator fills them with the light (WATCH-PERF.md, blend modes).
    private function paintCut(dc as Graphics.Dc, x as Number, y as Number, which as Number) as Void {
        clean(dc);
        dc.drawBitmap(x, y, WatchUi.loadResource(paints[which]) as WatchUi.BitmapResource);
        dc.setBlendMode(Graphics.BLEND_MODE_MULTIPLY);
        dc.drawBitmap(x, y, mLit);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    // A strip of the distance before the sky, on a dc clipped to it.
    function paintFar(dc as Graphics.Dc, x as Number, piece as Number) as Void {
        var l = FAR_LIGHT;
        var scale = FAR_WIDE.toFloat() / l[2];
        var part = l[2] / FAR_PIECES;
        light(mLitDc, l[0] + piece * part - 1, l[1], part + 2, l[3], -scale, 0.0, scale, FAR_HIGH.toFloat() / l[3]);
        paintCut(mTempDc, 0, 0, FAR_FIRST + piece);
        light(dc, SKY_X, SKY_Y, 4, SKY_ROWS, 0.0, 0.0, FAR_WIDE / 4.0, (FAR_ABOVE + 2.0) / (SKY_ROWS - 1));
        dc.drawBitmap(x, 0, mTemp);
    }

    function load(ms as Number) as Float {
        var until = System.getTimer() + ms;
        var floor = mFloor as Floor;
        var sky = mSky as Sky;
        var town = mTown as Town;
        var all = floor.pieces() + FAR_PIECES + town.faces.size() + town.shapes.size();
        while (mLoaded < all && System.getTimer() < until) {
            var k = mLoaded;
            if (k < floor.pieces()) {
                floor.lay(k);
            } else if (k < floor.pieces() + FAR_PIECES) {
                sky.hang(k - floor.pieces());
            } else {
                sketch(town.item(k - floor.pieces() - FAR_PIECES));
            }
            mLoaded++;
        }
        return mLoaded.toFloat() / all;
    }

    function sketch(face as Face) as Void {
        begin(face, false);
        while (mFace != null) { carryOn(); }
    }

    function work(ms as Number) as Void {
        var until = System.getTimer() + ms;
        var town = mTown as Town;
        var floor = mFloor as Floor;
        do {
            if (mFace != null) {
                carryOn();
                continue;
            }
            mTurn = !mTurn;
            if (mTurn && floor.sharpen()) { continue; }
            var face = town.wanted;
            if (face != null) {
                begin(face, town.wantedLarge);
                town.wanted = null;
            } else if (!floor.sharpen()) {
                face = town.stale();
                if (face == null) { return; }
                begin(face, false);
            }
        } while (System.getTimer() < until);
    }

    private function begin(face as Face, large as Boolean) as Void {
        mFace = face;
        mLarge = large;
        mPart = 0;
        mPieces = [] as Array<Picture>;
        var wide = face.columns * face.cell;
        var l = face.light;
        light(mLitDc, l[0], l[1], l[2], l[3], 0.0, 0.0, wide.toFloat() / l[2], face.high.toFloat() / l[3]);
        paintCut(mTempDc, 0, 0, face.paint);
        if (!large) {
            clean(mPlainDc);
            mMatrix.setMatrix([face.smallWide.toFloat() / wide, 0.0, 0.0, 0.0, face.smallHigh.toFloat() / face.high, 0.0]);
            mPlainDc.drawBitmap2(0, 0, mTemp, mWhole);
        }
    }

    private function clean(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
    }

    private function carryOn() as Void {
        var face = mFace as Face;
        var columns = mLarge ? face.columns : 1;
        var wide = mLarge ? face.cell : face.smallWide;
        var high = mLarge ? face.high : face.smallHigh;
        var triangles = face.whole ? 1 : columns * 2;
        var out = newPicture(wide, high);
        var dc = out.getDc();
        clean(dc);
        if (face.whole) {
            dc.drawBitmap(0, 0, mLarge ? mTemp : mPlain);
        } else {
            if (mLarge && mPart % 2 == 0) {
                clean(mPlainDc);
                mPlainDc.drawBitmap(-mPart / 2 * wide, 0, mTemp);
            }
            // The two overlap a little, but not at the ends of the seam: seen from near by, that would stick out of the
            // face. Both reach every side, because a texture starts where the polygon does.
            var inWide = wide * SEAM_END;
            var inHigh = high * SEAM_END;
            var overWide = inWide + 1 + wide / 50.0;
            var overHigh = inHigh + 1 + high / 50.0;
            dc.setFill(new Graphics.BitmapTexture({:bitmap => mPlain}));
            dc.fillPolygon((mPart % 2 == 0
                ? [[0, 0], [wide, 0], [wide - inWide, overHigh], [overWide, high - inHigh], [0, high]]
                : [[wide, high], [0, high], [inWide, high - overHigh], [wide - overWide, inHigh], [wide, 0]]) as Array<Graphics.Point2D>);
        }
        mPieces.add(out);
        mPart++;
        if (mPart < triangles) { return; }
        if (mLarge) {
            (mTown as Town).keep(face, mPieces);
        } else {
            face.small = mPieces;
            face.smallStamp = stamp;
        }
        mFace = null;
    }
}
