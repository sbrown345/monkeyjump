import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

typedef Strip as { :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number, :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode };

typedef Form as [Float, Float, Float, Float, Float, Float];

const PLAN_WIDE = 256;
const LAYER_ROWS = 192;
const NEAREST = 2.3;
const FARTHEST = 150.0;
// How far to each side the view reaches, for each metre ahead.
const SPREAD = 0.94;

// The land around the road. One picture of the whole circuit is turned into plans of what lies ahead, and strips of the plans, each at its own height and slope, are the view.
class Ground {
    var strips as Number;
    // How many times as far each strip's far edge is as its near one.
    var ratio as Float;
    var plan as Picture;
    // For each strip: how to draw it, its transform, and the numbers of that, of which the last three change with the view.
    var looks as Array<Strip> = [] as Array<Strip>;
    var turns as Array<Graphics.AffineTransform> = [] as Array<Graphics.AffineTransform>;
    var forms as Array<Form> = [] as Array<Form>;
    // For each plan, far to near: the scale across times the depth of a strip's far edge, the depth / the strip's rows, then rows a metre and the row that would lie at the camera.
    var layers as Array<Array<Float> > = [] as Array<Array<Float> >;
    private var mMap as Picture;
    private var mDc as Graphics.Dc;
    private var mLayers as Number;
    private var mLayerFar as Array<Float> = [] as Array<Float>;
    private var mAcross as Array<Float> = [] as Array<Float>;
    private var mAlong as Array<Float> = [] as Array<Float>;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform };

    function initialize(map as Picture, strips_ as Number, layers_ as Number, focal as Float, width as Number) {
        strips = strips_;
        mMap = map;
        mLayers = layers_;
        var half = width / 2.0;
        plan = Kit.blank(PLAN_WIDE, layers_ * LAYER_ROWS);
        mDc = plan.getDc();
        mLook = {:transform => mMatrix};
        ratio = Math.pow(FARTHEST / NEAREST, 1.0 / strips).toFloat();
        var edges = [] as Array<Float>;
        for (var i = 0; i <= strips; i++) { edges.add(FARTHEST / Math.pow(ratio, i).toFloat()); }
        for (var l = 0; l < layers_; l++) {
            var first = strips * l / layers_;
            var last = strips * (l + 1) / layers_;
            var far = edges[first];
            var along = LAYER_ROWS / (far - edges[last]);
            mLayerFar.add(far);
            mAcross.add(PLAN_WIDE / (2 * SPREAD * far));
            mAlong.add(along);
            layers.add([focal * Math.sqrt(ratio).toFloat() / mAcross[l], 1 / ((1 - 1 / ratio) * along), along, l * LAYER_ROWS + far * along] as Array<Float>);
            for (var i = first; i < last; i++) {
                var row = Math.floor(l * LAYER_ROWS + (far - edges[i]) * along).toNumber();
                var foot = l * LAYER_ROWS + (far - edges[i + 1]) * along;
                var end = Math.ceil(foot).toNumber() + 1;
                // Runs on under the next strip, which may lean less.
                end += end - row;
                if (end > (l + 1) * LAYER_ROWS) { end = (l + 1) * LAYER_ROWS; }
                var wide = layers[l][0] / edges[i];
                forms.add([wide, 0.0, half - wide * PLAN_WIDE / 2, 0.0, 1.0, 0.0] as Form);
                var matrix = new Graphics.AffineTransform();
                turns.add(matrix);
                var seen = (half / wide).toNumber() + 2;
                if (seen > PLAN_WIDE / 2) { seen = PLAN_WIDE / 2; }
                looks.add({:bitmapX => PLAN_WIDE / 2 - seen, :bitmapY => row, :bitmapWidth => 2 * seen, :bitmapHeight => end - row,
                    :transform => matrix, :filterMode => Graphics.FILTER_MODE_BILINEAR});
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
