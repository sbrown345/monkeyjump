import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const HOLE_COLUMNS = 16;
const MOST_HOLES = 8;

// Cut out of a wall's picture.
class Hole {
    // How far along the wall its middle is and how far it goes to either side, in parts of the wall's length, then how high its middle is, in squares.
    private var mAlong as Float;
    private var mWide as Float;
    private var mUp as Float;
    // Of each column: how far along its right side is, and how far up and how far down it goes, in squares.
    private var mEnds as Array<Float> = [] as Array<Float>;
    private var mTops as Array<Float>;
    private var mFeet as Array<Float>;
    private var mCuts as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    private var mCutKeys as Array<Number> = [] as Array<Number>;

    function initialize(along as Float, wide as Float, up as Float, tops as Array<Float>, feet as Array<Float>) {
        mAlong = along;
        mWide = wide;
        mUp = up;
        mTops = tops;
        mFeet = feet;
        for (var i = 0; i < HOLE_COLUMNS; i++) {
            mEnds.add(along - wide * Math.cos(Math.PI * (i + 1) / HOLE_COLUMNS).toFloat());
        }
    }

    // The part of a sheet from `column` on with the hole in it. `key` tells its size and slant. The rest is as `Walls.face` knows it.
    function cut(key as Number, sheet as Graphics.BufferedBitmap, column as Number, wide as Number, tall as Number, eyeRow as Float, high as Float, slant as Float) as Graphics.BufferedBitmap {
        var known = mCutKeys.indexOf(key);
        var picture = null as Graphics.BufferedBitmap?;
        if (known >= 0 || mCutKeys.size() >= MOST_HOLES) {
            var at = known < 0 ? 0 : known;
            picture = mCuts[at];
            mCuts = mCuts.slice(0, at).addAll(mCuts.slice(at + 1, null));
            mCutKeys = mCutKeys.slice(0, at).addAll(mCutKeys.slice(at + 1, null));
        }
        if (known >= 0) {
            mCuts.add(picture as Graphics.BufferedBitmap);
            mCutKeys.add(key);
            return picture as Graphics.BufferedBitmap;
        }
        if (picture == null || picture.getWidth() != wide || picture.getHeight() != tall) {
            picture = null;
            picture = Graphics.createBufferedBitmap({:width => wide, :height => tall, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        }
        mCuts.add(picture);
        mCutKeys.add(key);
        var dc = picture.getDc();
        dc.clearClip();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        // The sheet's see-through edges would show the last picture made here.
        dc.clear();
        dc.drawBitmap(-column, 0, sheet);
        var bend = 1 - 1 / slant;
        var rows = tall / high * (slant < 1 ? slant : 1.0);
        var ends = mEnds;
        var tops = mTops;
        var feet = mFeet;
        var middle = EYE - mUp;
        var steep = slant - 1;
        var left = mAlong - mWide;
        left = (bend == 0 ? left : (1 - 1 / (1 + left * steep)) / bend) * wide;
        for (var i = 0; i < HOLE_COLUMNS; i++) {
            var right = ends[i];
            right = (bend == 0 ? right : (1 - 1 / (1 + right * steep)) / bend) * wide;
            var up = tops[i];
            var scale = rows * (1 - (left + right) / 2 / wide * bend);
            var top = (eyeRow + (middle - up) * scale).toNumber();
            var from = left.toNumber();
            dc.setClip(from, top, right.toNumber() - from, ((up + feet[i]) * scale).toNumber() + 1);
            dc.clear();
            left = right;
        }
        dc.clearClip();
        return picture;
    }
}
