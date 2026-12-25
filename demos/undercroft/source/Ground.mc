import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const GROUND_STRIPS = 5;
// The floor, the ceiling, and the floor in a turn, whose pictures are as coarse as the ceiling's.
enum { ON_FLOOR, ON_CEILING, ON_TURN }
// A strip that comes out darker than this, of 255, isn't drawn.
const UNSEEN = 5;

// The floor and the ceiling. Every square has the same ones, so each pose of a step or a turn is one picture made
// beforehand, with a full lantern's light in it. A weaker light is laid over it in strips.
class Ground {
    private var mFloors as Array<Graphics.BufferedBitmap>;
    private var mCeilings as Array<Graphics.BufferedBitmap>;
    private var mHorizon as Number;
    // Each of these is by surface. An edge is a row of its picture, counted from the horizon.
    private var mWide as Array<Number> = [GROUND_WIDE, COARSE_WIDE, COARSE_WIDE] as Array<Number>;
    private var mTall as Array<Number> = [GROUND_TALL, COARSE_TALL, COARSE_TALL] as Array<Number>;
    private var mGrow as Array<Float> = [] as Array<Float>;
    private var mEdges as Array<Array<Number> > = [[], [], []] as Array<Array<Number> >;
    // How far off each strip is, squared, in places of FALLOFF, and the light already in it.
    private var mFar as Array<Array<Float> > = [[], [], []] as Array<Array<Float> >;
    private var mHas as Array<Array<Float> > = [[], [], []] as Array<Array<Float> >;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mFalloff as Array<Float> = FALLOFF;
    private var mLook as { :transform as Graphics.AffineTransform, :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode };

    function initialize(kit as Kit, width as Number, height as Number) {
        mFloors = kit.floors;
        mCeilings = kit.ceilings;
        mHorizon = height / 2;
        mLook = {:transform => mMatrix, :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 0, :bitmapHeight => 0, :tintColor => 0, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        for (var on = 0; on < mWide.size(); on++) {
            mGrow.add(width.toFloat() / mWide[on]);
            strip(mEdges[on], mFar[on], mHas[on], mWide[on] / 2 * (on == ON_CEILING ? FLOOR_HIGH[kit.floor] - EYE : EYE), mTall[on]);
        }
    }

    // `rise` is the row of a place that is one square off.
    private function strip(edges as Array<Number>, fars as Array<Float>, baked as Array<Float>, rise as Float, tall as Number) as Void {
        // Above this row even a full lantern's light doesn't reach.
        var first = rise / REACH;
        var ratio = Math.pow(tall / first, 1.0 / GROUND_STRIPS);
        for (var i = 0; i <= GROUND_STRIPS; i++) {
            edges.add(i == GROUND_STRIPS ? tall : (first * Math.pow(ratio, i)).toNumber());
            if (i < GROUND_STRIPS) { note(fars, baked, rise / (first * Math.pow(ratio, i + 0.5))); }
        }
    }

    private function note(fars as Array<Float>, baked as Array<Float>, far as Decimal) as Void {
        var gap = ((far * far + 0.3) * FALLOFF_FINE).toFloat();
        fars.add(gap);
        baked.add(mFalloff[gap.toNumber()]);
    }

    // `pose` counts the ten of a step, then the nine of a turn. `bob` moves the horizon down.
    function draw(dc as Graphics.Dc, light as Light, pose as Number, bob as Number) as Void {
        surface(dc, light, mCeilings[pose], ON_CEILING, mHorizon + bob);
        surface(dc, light, mFloors[pose], pose < PHASES ? ON_FLOOR : ON_TURN, mHorizon + bob);
    }

    private function surface(dc as Graphics.Dc, light as Light, picture as Graphics.BufferedBitmap, on as Number, horizon as Number) as Void {
        var look = mLook;
        var up = on == ON_CEILING;
        var grow = mGrow[on];
        var high = mTall[on];
        mMatrix.setMatrix([grow, 0.0, 0.0, 0.0, grow, up ? horizon - grow * high : horizon.toFloat()]);
        look[:bitmapWidth] = mWide[on];
        var red = light.red;
        var green = light.green;
        var blue = light.blue;
        if (light.spread > 0.96) {
            look[:bitmapY] = 0;
            look[:bitmapHeight] = high;
            look[:tintColor] = light.colourOf(red, green, blue);
            dc.drawBitmap2(0, 0, picture, look);
            return;
        }
        var small = 1 / (light.spread * light.spread);
        var falloff = mFalloff;
        var edges = mEdges[on];
        var fars = mFar[on];
        var baked = mHas[on];
        var least = UNSEEN / (red > blue ? red : blue);
        for (var i = 0; i < GROUND_STRIPS; i++) {
            var now = (fars[i] * small).toNumber();
            if (now >= FALLOFF_STEPS) { continue; }
            var much = falloff[now] / baked[i];
            var top = edges[i];
            var tall = edges[i + 1] - top;
            if (falloff[now] < least || tall <= 0) { continue; }
            look[:bitmapY] = up ? high - top - tall : top;
            look[:bitmapHeight] = tall;
            look[:tintColor] = light.colourOf(red * much, green * much, blue * much);
            dc.drawBitmap2(0, 0, picture, look);
        }
    }
}
