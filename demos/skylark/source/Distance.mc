import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

const FAR_WIDE = 832;
const FAR_TALL = 352;
// Tangent of half the angle the picture spans.
const SIDE_SLOPE = 3.12;
const TURN = 6.2831853;
// How far off the far land mostly is, for shifting its picture as the camera moves.
const TYPICAL = 1500.0;
const SLICES = 6;
const LEAST_A_FRAME = 3;
const FRAMES_A_PICTURE = 34;
const FRAMES_IN_A_TURN = 14;
const CLEARS = 2;
const LONGEST = 3.5;
// Radians past which a picture no longer reaches the edge of the view: half its width less half the view's.
const ASTRAY = 0.62;
// Metres at which a layer of haze is laid over all that is farther off.
const VEILS = [2500.0, 1700.0, 1150.0] as Array<Float>;
const VEIL_ABOVE = 50;
// Metres from where the picture is painted to the middle of the nearest square on it. One nearer reaches under the camera, where laying it flat on its edges tips it up over the mountains. The land nearby covers them all, as it reaches FARTHEST from a camera that is at most 130 m away.
const CLOSEST = 300.0;
// As in art/sky.py.
const ZENITH = 0x4A74AC;
const GROUND = 0x5F6B4A;
// Of the sky's picture: rows under the horizon, rows that are part of the far land's picture, and how much larger it is shown.
const SKY_UNDER = 3;
const SKY_STRIP = 30;
const SKY_LARGER = FOCAL * TURN / 1024;
const SKY_WIDER = 1.08;

// How much larger than it is a square is drawn, by how twisted it is: enough that no sky shows between two on a mountain.
const SLIGHTLY = [1.12, 1.20, 1.28, 1.36, 1.44, 1.52, 1.60, 1.68] as Array<Float>;

// The sky and the land beyond the mountains nearby, painted a few squares a frame on a picture that is bent round the camera. While one is painted, the one before is shown.
class Distance {
    var pictures as Array<Picture> = [] as Array<Picture>;
    var shown as Number = -1;
    var swaps as Number = 0;
    // Seconds the last picture took to paint.
    var took as Float = 2.0;
    private var mBegan as Number = 0;
    var painted as Number = 0;
    private var mLand as Land;
    private var mHalf as Float;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode };
    private var mSlice as Look;
    // By picture: where the camera is for it, its heading, and the row of the horizon.
    private var mX as Array<Float> = [0.0, 0.0] as Array<Float>;
    private var mY as Array<Float> = [0.0, 0.0] as Array<Float>;
    private var mH as Array<Float> = [0.0, 0.0] as Array<Float>;
    private var mHeading as Array<Float> = [0.0, 0.0] as Array<Float>;
    private var mRow as Array<Number> = [0, 0] as Array<Number>;
    private var mTop as Array<Number> = [0, 0] as Array<Number>;
    private var mList as Array<Number> = [] as Array<Number>;
    private var mAt as Number = 0;
    private var mCleared as Number = 0;
    private var mQuota as Number = LEAST_A_FRAME;
    private var mFrames as Number = 0;
    private var mBusy as Boolean = false;
    private var mAgain as Boolean = false;
    private var mVeils as Number = 0;
    private var mSky as Picture;
    private var mHaze as Picture;

    function initialize(land as Land, width as Number) {
        mLand = land;
        var from = WatchUi.loadResource(Rez.Drawables.sky) as WatchUi.BitmapResource;
        mSky = blank(from.getWidth(), from.getHeight());
        mSky.getDc().drawBitmap(0, 0, from);
        from = WatchUi.loadResource(Rez.Drawables.veil) as WatchUi.BitmapResource;
        mHaze = Graphics.createBufferedBitmap({:width => from.getWidth(), :height => from.getHeight(), :alphaBlending => Graphics.ALPHA_BLENDING_FULL}).get() as Picture;
        mHaze.getDc().drawBitmap(0, 0, from);
        mHalf = width / 2.0;
        mLook = {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        mSlice = {:transform => mMatrix, :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 8, :bitmapHeight => FAR_TALL, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        for (var i = 0; i < 2; i++) { pictures.add(blank(FAR_WIDE, FAR_TALL)); }
    }

    // A picture is shown for as long as the next takes to paint, so it is right for the middle of that time.
    function lead() as Float {
        return took * 1.5;
    }

    // Whether the view is about to run past the edge of the picture.
    function late(heading as Float, turning as Float) as Boolean {
        return shown >= 0 && wrapped(heading + turning * took / 2 - mHeading[shown]).abs() > ASTRAY;
    }

    // Goes on with the picture, half as fast if `quick`. A new one is for the camera given here, so give where it will be `lead()` seconds from now. `heading` is the one now, and `turning` radians a second.
    function paint(x as Float, y as Float, h as Float, heading as Float, turning as Float, quick as Boolean) as Void {
        mFrames++;
        if (!mBusy && mFrames < FRAMES_A_PICTURE && shown >= 0) { return; }
        if (shown < 0 && mAt > 0 && (x - mX[0]).abs() + (y - mY[0]).abs() > 50) { mBusy = false; }
        var to = shown == 0 ? 1 : 0;
        var dc = pictures[to].getDc();
        // Judged half way through the time it will be shown. Only once in a row: in a long turn a picture that is always begun again is never done.
        if (mBusy && !mAgain && wrapped(heading + turning * took * (1.5 - mAt.toFloat() / mList.size()) - mHeading[to]).abs() > ASTRAY) {
            mBusy = false;
            mAgain = true;
        }
        if (!mBusy) {
            mX[to] = x;
            mY[to] = y;
            mH[to] = h;
            // No farther ahead than that it still serves if the turn ends now.
            var ahead = turning * lead();
            heading = wrapped(heading + (ahead > ASTRAY ? ASTRAY : (ahead < -ASTRAY ? -ASTRAY : ahead)));
            mHeading[to] = heading;
            mBegan = System.getTimer();
            var row = 236 - (h * 0.22).toNumber();
            mRow[to] = row < 60 ? 60 : row;
            var top = mRow[to] - SKY_STRIP * 3;
            mTop[to] = top < 0 ? 0 : top;
            mList = inSight(mLand.far, sector(heading));
            mAt = 0;
            mFrames = 0;
                        mBusy = true;
            mVeils = 0;
            mCleared = 0;
        }
        mQuota = mList.size() / (turning.abs() < TURNING ? FRAMES_A_PICTURE : FRAMES_IN_A_TURN) + 1;
        if (mQuota < LEAST_A_FRAME) { mQuota = LEAST_A_FRAME; }
        // Clearing the whole picture at once holds up a frame (Dc.clear), and only what is over the horizon has to be see-through.
        if (mCleared < CLEARS) {
            var row_ = mRow[to] / CLEARS + 1;
            dc.setClip(0, mCleared * row_, FAR_WIDE, row_);
            dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
            dc.clear();
            dc.clearClip();
            mCleared++;
            if (mCleared == CLEARS) { sky(dc, mHeading[to], mRow[to]); }
            return;
        }
        if (squares(dc, quick, to, mX[to], mY[to], mH[to], mHeading[to], mRow[to].toFloat())) {
            mBusy = false;
            mAgain = false;
            took = (System.getTimer() - mBegan) / 1000.0;
            if (took > LONGEST) { took = LONGEST; }
            shown = to;
            swaps++;
        }
    }

    private function sky(dc as Graphics.Dc, heading as Float, row as Number) as Void {
        var picture = mSky;
        var high = picture.getHeight();
        var look = mSlice;
        look[:bitmapX] = 0;
        look[:bitmapWidth] = picture.getWidth();
        look[:bitmapY] = high - SKY_STRIP;
        look[:bitmapHeight] = SKY_STRIP;
        var left = FAR_WIDE / 2 - heading * FOCAL;
        left -= Math.floor(left / (FOCAL * TURN)).toFloat() * FOCAL * TURN;
        left -= FOCAL * TURN;
        for (; left < FAR_WIDE; left += FOCAL * TURN) {
            mMatrix.setMatrix([SKY_LARGER * 1.002, 0.0, left, 0.0, SKY_LARGER, row - (high - SKY_UNDER) * SKY_LARGER]);
            dc.drawBitmap2(0, 0, picture, look);
        }
        look[:bitmapY] = 0;
        look[:bitmapHeight] = FAR_TALL;
        dc.setColor(GROUND, GROUND);
        dc.fillRectangle(0, row + (SKY_UNDER * SKY_LARGER).toNumber() - 1, FAR_WIDE, FAR_TALL);
    }

    // The whole sky, flat behind everything, over plain ground if the far land's picture is too `short` for the view. It is a cylinder, so clouds away from the middle move a little slower than the land.
    private function behind(dc as Graphics.Dc, heading as Float, sr as Float, cr as Float, level as Float, short as Boolean) as Void {
        var picture = mSky;
        var wide = FOCAL * TURN * SKY_WIDER;
        var left = -heading * FOCAL * SKY_WIDER;
        left -= Math.floor((left + mHalf) / wide).toFloat() * wide;
        var top = level - (picture.getHeight() - SKY_UNDER) * SKY_LARGER;
        var a = SKY_LARGER * SKY_WIDER;
        left -= wide;
        for (; left < mHalf * 1.3; left += wide) {
            if (left + wide < -mHalf * 1.3) { continue; }
            var from = ((-mHalf * 1.3 - left) / a).toNumber();
            var to = ((mHalf * 1.3 - left) / a).toNumber() + 1;
            if (from < 0) { from = 0; }
            if (to > picture.getWidth()) { to = picture.getWidth(); }
            mSlice[:bitmapX] = from;
            mSlice[:bitmapWidth] = to - from;
            mSlice[:bitmapHeight] = picture.getHeight();
            mMatrix.setMatrix([cr * a, -sr * SKY_LARGER, mHalf + cr * left - sr * top, sr * a, cr * SKY_LARGER, mHalf + sr * left + cr * top]);
            dc.drawBitmap2(0, 0, picture, mSlice);
        }
        mSlice[:bitmapHeight] = FAR_TALL;
        if (!short) { return; }
        var down = level + mHalf;
        dc.setColor(GROUND, GROUND);
        dc.fillPolygon([[mHalf - cr * mHalf - sr * level, mHalf - sr * mHalf + cr * level], [mHalf + cr * mHalf - sr * level, mHalf + sr * mHalf + cr * level],
            [mHalf + cr * mHalf - sr * down, mHalf + sr * mHalf + cr * down], [mHalf - cr * mHalf - sr * down, mHalf - sr * mHalf + cr * down]]);
    }

    private function veil(dc as Graphics.Dc, foot as Float, down as Float) as Void {
        var picture = mHaze;
        var tall = foot + VEIL_ABOVE;
        mMatrix.setMatrix([FAR_WIDE / 16.0, 0.0, 0.0, 0.0, tall / picture.getHeight(), down - VEIL_ABOVE]);
        dc.drawBitmap2(0, 0, picture, mLook);
    }

    private function squares(dc as Graphics.Dc, quick as Boolean, to as Number, ex as Float, ey as Float, eh as Float, heading as Float, down as Float) as Boolean {
        var seen = mList;
        var shapes = mLand.shapes;
        var pictures_ = mLand.squares;
        var s = Math.sin(heading).toFloat();
        var c = Math.cos(heading).toFloat();
        var matrix = mMatrix;
        var look = mLook;
        var many = seen.size();
        var left = quick ? (mQuota + 1) / 2 : mQuota;
        var hs = FAR_SIDE / 2 * s;
        var hc = FAR_SIDE / 2 * c;
        var n = mAt;
        for (; n < many && left > 0; n++) {
            var k = seen[n];
            var px = SLIGHTLY[k >> 27] / (FAR_PX - 2.3);
            k &= 2047;
            var dx = (k % FAR_ACROSS + 0.5) * FAR_SIDE - ex;
            var dy = (k / FAR_ACROSS + 0.5) * FAR_SIDE - ey;
            var z = dx * s + dy * c;
            var x = dx * c - dy * s;
            // Past the side of the picture, as a list serves a range of headings.
            if ((x < 0 ? -x : x) - z * SIDE_SLOPE > FAR_SIDE * 2.4) { continue; }
            var shape = shapes[k];
            var h = eh - (shape & 1023);
            // Lies lower, so that it only shows through gaps.
            var far = dx * dx + dy * dy;
            if (mVeils < VEILS.size() && far < VEILS[mVeils] * VEILS[mVeils]) {
                veil(dc, eh * FOCAL / VEILS[mVeils], down);
                mVeils++;
            }
            if (far < CLOSEST * CLOSEST) { continue; }
            if (far < UNDER * UNDER) { h += 15; }
            var rise = (((shape >> 10) & 2047) - 1024) * 0.5;
            dx = x + hc;
            dy = z + hs;
            var ax = FOCAL * Math.atan2(dx, dy).toFloat();
            var ay = FOCAL * (h - rise) / Math.sqrt(dx * dx + dy * dy).toFloat();
            dx = x - hc;
            dy = z - hs;
            var bx = FOCAL * Math.atan2(dx, dy).toFloat();
            var by = FOCAL * (h + rise) / Math.sqrt(dx * dx + dy * dy).toFloat();
            rise = (((shape >> 21) & 2047) - 1024) * 0.5;
            dx = x - hs;
            dy = z + hc;
            var nx = FOCAL * Math.atan2(dx, dy).toFloat();
            var ny = FOCAL * (h - rise) / Math.sqrt(dx * dx + dy * dy).toFloat();
            dx = x + hs;
            dy = z - hc;
            var mx = FOCAL * Math.atan2(dx, dy).toFloat();
            var my = FOCAL * (h + rise) / Math.sqrt(dx * dx + dy * dy).toFloat();
            var ux = ax - bx;
            var uy = ay - by;
            var vx = nx - mx;
            var vy = ny - my;
            // One that leans away still fills the gap behind a crest.
            var over = ux * vy - uy * vx;
            if (over < 0.5 && over > -0.5) { continue; }
            ux *= px;
            uy *= px;
            vx *= -px;
            vy *= -px;
            var high = down + (ay + by + ny + my) * 0.25 - (uy.abs() + vy.abs()) * (FAR_PX / 2);
            if (high < mTop[to]) { mTop[to] = high < 0 ? 0 : high.toNumber(); }
            matrix.setMatrix([ux, vx, FAR_WIDE / 2 + (ax + bx + nx + mx) * 0.25 - (ux + vx) * (FAR_PX / 2), uy, vy, down + (ay + by + ny + my) * 0.25 - (uy + vy) * (FAR_PX / 2)]);
            dc.drawBitmap2(0, 0, pictures_[k] as Picture, look);
            left--;
        }
        mAt = n;
        painted = (quick ? (mQuota + 1) / 2 : mQuota) - left;
        return n >= many;
    }

    // Lays the finished picture on the screen in upright slices, each stretched from the bent picture to the flat screen and moved to allow for how the camera has moved since.
    function show(dc as Graphics.Dc, x as Float, y as Float, h as Float, heading as Float, sr as Float, cr as Float, level as Float) as Void {
        dc.setColor(ZENITH, ZENITH);
        dc.clear();
        var from = shown;
        behind(dc, heading, sr, cr, level, from >= 0 && wrapped(heading - mHeading[from]).abs() > ASTRAY - 0.06);
        if (from < 0) { return; }
        var picture = pictures[from];
        var ox = x - mX[from];
        var oy = y - mY[from];
        var turned = heading - mHeading[from];
        turned -= Math.floor(turned / TURN + 0.5).toFloat() * TURN;
        var row = mRow[from];
        var look = mSlice;
        var top = mTop[from];
        // Below this the flat floor of the valley covers it.
        var foot = row + (FOCAL * h / FARTHEST * 1.3).toNumber() + 45;
        look[:bitmapY] = top;
        look[:bitmapHeight] = (foot > FAR_TALL ? FAR_TALL : foot) - top;
        var matrix = mMatrix;
        var half = mHalf;
        var widest = Math.atan(SPREAD).toFloat();
        var step = 2 * widest / SLICES;
        var lift = FOCAL * (h - mH[from]) / TYPICAL;
        var a = -widest;
        var x0 = -FOCAL * SPREAD;
        for (var k = 0; k < SLICES; k++) {
            var middle = a + step / 2;
            var way = heading + middle;
            var s = Math.sin(way).toFloat();
            var c = Math.cos(way).toFloat();
            var near = 1 + (ox * s + oy * c) / TYPICAL;
            // Radians in the picture for each on the screen, and where this slice begins in it.
            var u = FAR_WIDE / 2 + FOCAL * (middle + turned + (ox * c - oy * s) / TYPICAL);
            var half_ = FOCAL * step / 2 / near;
            a += step;
            var x1 = FOCAL * Math.tan(a).toFloat();
            var scale = (x1 - x0) / (2 * half_);
            var left = (u - half_).toNumber() - 1;
            var right = (u + half_).toNumber() + 2;
            if (left < 0) { left = 0; }
            if (right > FAR_WIDE) { right = FAR_WIDE; }
            if (right > left) {
                var tall = near / Math.cos(middle).toFloat();
                var cx = x0 - (u - half_) * scale;
                var cy = level + lift / Math.cos(middle).toFloat() - row * tall;
                matrix.setMatrix([cr * scale, -sr * tall, half + cr * cx - sr * cy, sr * scale, cr * tall, half + sr * cx + cr * cy]);
                look[:bitmapX] = left;
                look[:bitmapWidth] = right - left;
                dc.drawBitmap2(0, 0, picture, look);
            }
            x0 = x1;
        }
        look[:bitmapY] = 0;
        look[:bitmapHeight] = FAR_TALL;
    }
}
