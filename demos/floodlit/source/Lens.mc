import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const LANE_M = 1.22;
// These are the bake's too: the runners' pictures are right for one camera at the start and one in the race.
const FOCAL = 850.0;
const EYE_M = 2.2;
const AWAY_M = 7.6;
const START_TURN = 118.0;
const START_ASIDE = -30.0;
const RACE_TURN = 104.0;
const RACE_ENDS_TURN = 94.0;
const RACE_ASIDE = -45.0;
const MOST_BEHIND_PX = 45.0;
const MOST_AHEAD_PX = 65.0;
const TURNS_FROM_MS = 500;
const TURNS_FOR_MS = 1900.0;
const NEAR_M = 1.0;

// The one camera. It is level. x runs along the lanes, y from the player's lane to the far one, z up.
class Lens {
    var x as Float = 0.0;
    var y as Float = 0.0;
    // Radians from the way the runners go to the way it looks.
    var turn as Float = 0.0;
    var cos as Float = 1.0;
    var sin as Float = 0.0;
    var wide as Number;
    var middle as Number;
    var horizon as Float;
    private var mSlide as Float = 0.0;

    function initialize(width as Number, high as Number) {
        wide = width;
        middle = width / 2;
        horizon = high * 0.36;
    }

    // Looks back at the line for the start, so that the faces show, then comes round to the side.
    // The player moves left in the picture to make room for a rival ahead, and right for those behind.
    function aim(at as Float, lead as Float, ms as Number, passed as Number) as Void {
        var swing = (ms - TURNS_FROM_MS) / TURNS_FOR_MS;
        if (swing < 0) { swing = 0.0; }
        if (swing > 1) { swing = 1.0; }
        swing = swing * swing * (3 - 2 * swing);
        var on = at / RACE_M;
        if (on > 1) { on = 1.0; }
        var race = RACE_TURN + (RACE_ENDS_TURN - RACE_TURN) * on;
        turn = Math.toRadians(START_TURN + (race - START_TURN) * swing).toFloat();
        cos = Math.cos(turn).toFloat();
        sin = Math.sin(turn).toFloat();
        lead *= 30;
        lead = lead > MOST_BEHIND_PX ? MOST_BEHIND_PX : lead < -MOST_AHEAD_PX ? -MOST_AHEAD_PX : lead;
        mSlide += (lead * swing - mSlide) * (passed > 500 ? 1.0 : passed * 0.002);
        var aside = (START_ASIDE + (RACE_ASIDE - START_ASIDE) * swing - mSlide) / FOCAL * AWAY_M;
        x = at - AWAY_M * cos - aside * sin;
        y = aside * cos - AWAY_M * sin;
    }

    // The ground between two lines along the track.
    function strip(dc as Graphics.Dc, from as Float, to as Float) as Void {
        var h = horizon;
        // A line along the track is straight in the picture, so its height at the two edges is enough.
        var left = EYE_M * (sin * FOCAL + middle * cos);
        var right = EYE_M * (sin * FOCAL - middle * cos);
        from -= y;
        to -= y;
        dc.fillPolygon([[0, h + left / from], [wide, h + right / from], [wide, h + right / to], [0, h + left / to]] as Array<Graphics.Point2D>);
    }

    // Painted lines along the track, each so far past the last and never too thin to show.
    function lines(dc as Graphics.Dc, from as Float, apart as Float, many as Number) as Void {
        var h = horizon;
        var w = wide;
        var left = EYE_M * (sin * FOCAL + middle * cos);
        var right = EYE_M * (sin * FOCAL - middle * cos);
        var across = from - y;
        for (var i = 0; i < many; i++) {
            var thick = 1.5 * across * across / (EYE_M * FOCAL);
            var to = across + (thick > 0.06 ? thick : 0.06);
            dc.fillPolygon([[0, h + left / across], [w, h + right / across], [w, h + right / to], [0, h + left / to]] as Array<Graphics.Point2D>);
            across += apart;
        }
    }

    // The ground between two lines across the track, from one distance along them to another.
    function band(dc as Graphics.Dc, at as Float, long as Float, from as Float, to as Float) as Void {
        var far = at - x;
        var c = cos;
        var s = sin;
        var y0 = from - y;
        var y1 = to - y;
        var d0 = far * c + y0 * s;
        var d3 = d0 + long * c;
        if (d0 < NEAR_M || d3 < NEAR_M) { return; }
        var d1 = far * c + y1 * s;
        var s0 = FOCAL / d0;
        var s1 = FOCAL / d1;
        var s2 = FOCAL / (d1 + long * c);
        var s3 = FOCAL / d3;
        var mid = middle;
        var ax = mid + (far * s - y0 * c) * s0;
        var bx = mid + (far * s - y1 * c) * s1;
        far += long;
        var cx = mid + (far * s - y1 * c) * s2;
        var dx = mid + (far * s - y0 * c) * s3;
        if ((cx < 0 && dx < 0) || (ax > wide && bx > wide)) { return; }
        var h = horizon;
        dc.fillPolygon([[ax, h + EYE_M * s0], [bx, h + EYE_M * s1], [cx, h + EYE_M * s2], [dx, h + EYE_M * s3]] as Array<Graphics.Point2D>);
    }

    // Across, down and pixels a metre of a spot on the ground. Null if it's behind the camera or out of the picture.
    function spot(atX as Float, atY as Float) as [Float, Float, Float]? {
        var far = atX - x;
        var across = atY - y;
        var depth = far * cos + across * sin;
        if (depth < NEAR_M) { return null; }
        var s = FOCAL / depth;
        var sx = middle + (far * sin - across * cos) * s;
        if (sx < -150 || sx > wide + 150) { return null; }
        return [sx, horizon + EYE_M * s, s];
    }
}
