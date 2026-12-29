import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

// Nearer than this ahead it isn't drawn.
const IMPOSTOR_NEAREST = 0.2;
// Nor from more nearly under it than this, where it is over any view.
const IMPOSTOR_STEEPEST = 1.9;
// A neighbouring picture has to be this much nearer, in parts of a step, before it takes over.
const IMPOSTOR_STICKY = 0.08;
const IMPOSTOR_MOST_BENT = 0.8;
// How many pictures stay unpacked.
const IMPOSTOR_HELD = 16;

// A thing seen from all round, which can turn: the nearest of its pictures, bent towards the eye, in the colours of one of its lights. MJ Vitrine II says how.
class Impostor {
    var x as Float;
    var y as Float;
    var z as Float;
    // Which way its front looks, clockwise from north.
    var facing as Float;
    // Which of its palettes it shows: 0 for the light that is on it, whose tint is then given, and others for lamps of its own.
    var light as Number = 0;
    private var mSide as Number;
    private var mUnit as Float;
    private var mPitches as Array<Float>;
    private var mTables as Array<Array<Number> >;
    private var mViews as Array<Array<Numeric> >;
    private var mPictures as Array<ResourceId>;
    private var mSteps as Number;
    private var mHeld as Dictionary<Number, WatchUi.BitmapResource> = {} as Dictionary<Number, WatchUi.BitmapResource>;
    // The picture that is on show, in which light, and the one that would be better.
    private var mShown as Number = 0;
    private var mShownLight as Number = -1;
    private var mWanted as Number = 0;
    private var mNumbered as Array<Number> = new Array<Number>[256];
    private var mNumbers as Graphics.BufferedBitmap;
    private var mPaint as Graphics.BufferedBitmap;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as Strip;

    // `from` is what art/cast/around_sheets.py says of it.
    function initialize(from as Array, pictures as Array<ResourceId>, at as Array<Float>) {
        mSide = from[0] as Number;
        mUnit = from[1] as Float;
        mPitches = from[2] as Array<Float>;
        mTables = from[3] as Array<Array<Number> >;
        mViews = from[4] as Array<Array<Numeric> >;
        mPictures = pictures;
        mSteps = pictures.size() / mPitches.size();
        x = at[0];
        y = at[1];
        z = at[2];
        facing = at[3];
        // The colours that its pictures are stored in, which only stand for their numbers.
        for (var i = 0; i < 256; i++) { mNumbered[i] = i >> 5 << 21 | (i >> 2 & 7) << 13 | (i & 3) << 6; }
        mNumbers = Graphics.createBufferedBitmap({:width => mSide, :height => mSide, :palette => mNumbered}).get() as Graphics.BufferedBitmap;
        mPaint = Graphics.createBufferedBitmap({:width => mSide, :height => mSide, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        mLook = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => 0, :bitmapHeight => 0, :transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        load();
        paint();
    }

    // Unpacking a picture and painting it are both slow, so that is two frames' work, and only for a frame that is `free`. Until then the old one is bent. Returns whether this one still is.
    function draw(dc as Graphics.Dc, walls as Walls, free as Boolean, tint as Number) as Boolean {
        var dx = x - walls.x;
        var dy = y - walls.y;
        var ahead = dx * walls.sin + dy * walls.cos;
        var aside = dx * walls.cos - dy * walls.sin;
        if (ahead < IMPOSTOR_NEAREST || aside - 1 > ahead || -aside - 1 > ahead) { return free; }
        var away = Math.sqrt(dx * dx + dy * dy).toFloat();
        var up = z - walls.eye;
        if (up > ahead * IMPOSTOR_STEEPEST) { return free; }
        var pitch = -Math.atan2(up, away).toFloat();
        // Round from its front to the eye, one way or the other.
        var frontX = Math.sin(facing);
        var frontY = Math.cos(facing);
        var yaw = Math.atan2(dx * frontY - dy * frontX, -dx * frontX - dy * frontY).toFloat();
        var mirror = yaw < 0;
        if (mirror) { yaw = -yaw; }
        choose(yaw * (mSteps - 1) / Math.PI.toFloat(), (mPitches[0] - pitch) / (mPitches[0] - mPitches[1]));
        if (free && (mWanted != mShown || light != mShownLight)) {
            free = false;
            if (mHeld.hasKey(mWanted)) { paint(); } else { load(); }
        }

        var view = mViews[mShown];
        var turn = within(yaw - mShown % mSteps * Math.PI.toFloat() / (mSteps - 1), Math.PI.toFloat() / (mSteps - 1));
        var tilt = within(pitch - mPitches[mShown / mSteps], mPitches[0] - mPitches[1]);
        var a = 1 + turn * (view[4] as Float) + tilt * (view[10] as Float);
        var b = turn * (view[5] as Float) + tilt * (view[11] as Float);
        var c = turn * (view[7] as Float) + tilt * (view[13] as Float);
        var d = 1 + turn * (view[8] as Float) + tilt * (view[14] as Float);
        var u = (view[0] as Number) - mSide / 2;
        var v = (view[1] as Number) - mSide / 2;
        var left = turn * (view[6] as Float) + tilt * (view[12] as Float) + a * u + b * v;
        var top = turn * (view[9] as Float) + tilt * (view[15] as Float) + c * u + d * v;
        // A step across the picture, and one down it, on the screen.
        var scale = walls.focal * mUnit / ahead;
        var acrossX = scale * away / ahead;
        var acrossY = -scale * up * aside / (away * ahead);
        var down = scale * (Math.cos(pitch) - up * Math.sin(pitch) / away).toFloat();
        if (mirror) {
            acrossX = -acrossX;
            acrossY = -acrossY;
        }
        scale = walls.focal / ahead;
        // From where in the buffer the picture is.
        mMatrix.setMatrix([acrossX * a, acrossX * b, walls.middle + aside * scale + acrossX * left,
            acrossY * a + down * c, acrossY * b + down * d, walls.horizon - up * scale + acrossY * left + down * top]);
        mLook[:bitmapWidth] = view[2] as Number;
        mLook[:bitmapHeight] = view[3] as Number;
        mLook[:tintColor] = light > 0 ? 0xFFFFFF : tint;
        dc.drawBitmap2(0, 0, mPaint, mLook);
        return free;
    }

    private function within(value as Float, step as Float) as Float {
        var most = step * IMPOSTOR_MOST_BENT;
        return value > most ? most : value < -most ? -most : value;
    }

    // Finds the picture nearest to a place between them, unless the one on show is as good.
    private function choose(column as Float, row as Float) as Void {
        var rows = mPitches.size();
        if (row < 0) { row = 0.0; } else if (row > rows - 1) { row = rows - 1.0; }
        if ((column - mWanted % mSteps).abs() < 0.5 + IMPOSTOR_STICKY && (row - mWanted / mSteps).abs() < 0.5 + IMPOSTOR_STICKY) { return; }
        mWanted = (row + 0.5).toNumber() * mSteps + (column + 0.5).toNumber();
    }

    private function load() as Void {
        if (mHeld.size() >= IMPOSTOR_HELD) { mHeld = {} as Dictionary<Number, WatchUi.BitmapResource>; }
        mHeld[mWanted] = WatchUi.loadResource(mPictures[mWanted]) as WatchUi.BitmapResource;
    }

    // The numbers are the picture's colours, so they only match while the buffer has that palette too.
    private function paint() as Void {
        mShown = mWanted;
        mNumbers.setPalette(mNumbered);
        var dc = mNumbers.getDc();
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        dc.drawBitmap(0, 0, mHeld[mShown] as WatchUi.BitmapResource);
        mNumbers.setPalette(mTables[light]);
        dc = mPaint.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.drawBitmap(0, 0, mNumbers);
        mShownLight = light;
    }
}
