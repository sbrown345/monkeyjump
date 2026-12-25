import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

typedef Strip as { :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number, :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode, :tintColor as Graphics.ColorType };

const PLAN_WIDE = 256;
const LAYER_ROWS = 96;
const NEAREST = 2.3;
const FARTHEST = 150.0;
// How far to each side the view reaches, for each metre ahead.
const SPREAD = 0.9;

// The land around the road. One picture of the whole circuit is turned into plans of what lies ahead, and strips of the plans, each at its own height and slope, are the view.
class Ground {
    var strips as Number;
    // The depths where strips meet, far to near.
    var edges as Array<Float> = [] as Array<Float>;
    var plan as Picture;
    // For each strip: how to draw it, its matrix, and its scale across, 1 / its rows, its first row and the screen's column of the plan's left edge.
    var looks as Array<Strip> = [] as Array<Strip>;
    var turns as Array<Graphics.AffineTransform> = [] as Array<Graphics.AffineTransform>;
    var sizes as Array<Array<Float> > = [] as Array<Array<Float> >;
    private var mMap as Picture;
    private var mDc as Graphics.Dc;
    private var mLayers as Number;
    private var mLayerFar as Array<Float> = [] as Array<Float>;
    private var mAcross as Array<Float> = [] as Array<Float>;
    private var mAlong as Array<Float> = [] as Array<Float>;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform };

    function initialize(map as Picture, strips_ as Number, layers as Number, focal as Float, width as Number) {
        strips = strips_;
        mMap = map;
        mLayers = layers;
        var half = width / 2.0;
        plan = Kit.blank(PLAN_WIDE, layers * LAYER_ROWS);
        mDc = plan.getDc();
        mLook = {:transform => mMatrix};
        var ratio = Math.pow(FARTHEST / NEAREST, 1.0 / strips).toFloat();
        for (var i = 0; i <= strips; i++) { edges.add(FARTHEST / Math.pow(ratio, i).toFloat()); }
        for (var l = 0; l < layers; l++) {
            var first = strips * l / layers;
            var last = strips * (l + 1) / layers;
            var far = edges[first];
            mLayerFar.add(far);
            mAcross.add(PLAN_WIDE / (2 * SPREAD * far));
            mAlong.add(LAYER_ROWS / (far - edges[last]));
            for (var i = first; i < last; i++) {
                var middle = Math.sqrt(edges[i] * edges[i + 1]).toFloat();
                var top = l * LAYER_ROWS + (far - edges[i]) * mAlong[l];
                var foot = l * LAYER_ROWS + (far - edges[i + 1]) * mAlong[l];
                var row = Math.floor(top).toNumber();
                var end = Math.ceil(foot).toNumber() + 1;
                // Runs on under the next strip, which may lean less.
                end += end - row;
                if (end > (l + 1) * LAYER_ROWS) { end = (l + 1) * LAYER_ROWS; }
                var wide = focal / middle / mAcross[l];
                sizes.add([wide, 1 / (foot - top), top, half - wide * PLAN_WIDE / 2] as Array<Float>);
                var matrix = new Graphics.AffineTransform();
                turns.add(matrix);
                var seen = (half / wide).toNumber() + 2;
                if (seen > PLAN_WIDE / 2) { seen = PLAN_WIDE / 2; }
                looks.add({:bitmapX => PLAN_WIDE / 2 - seen, :bitmapY => row, :bitmapWidth => 2 * seen, :bitmapHeight => end - row,
                    :transform => matrix, :filterMode => Graphics.FILTER_MODE_BILINEAR, :tintColor => 0xFFFFFF});
            }
        }
    }

    function turn(x as Float, y as Float, s as Float, c as Float) as Void {
        var p = MAP_PIXELS;
        var dy = WORLD_HIGH - y;
        for (var l = 0; l < mLayers; l++) {
            var across = mAcross[l];
            var along = mAlong[l];
            var zero = l * LAYER_ROWS + mLayerFar[l] * along;
            mDc.setClip(0, l * LAYER_ROWS, PLAN_WIDE, LAYER_ROWS);
            mMatrix.setMatrix([
                c * across / p, s * across / p, PLAN_WIDE / 2 - (x * c + dy * s) * across,
                -s * along / p, c * along / p, zero - (dy * c - x * s) * along
            ]);
            mDc.drawBitmap2(0, 0, mMap, mLook);
        }
    }
}
