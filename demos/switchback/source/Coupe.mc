import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

enum { CLOSE_VIEWS, MIDDLING_VIEWS, FAR_VIEWS, PLAYER_VIEWS }

const KEEP_SET_METRES = 0.4;
const CAR_TALL_METRES = 1.25;

// Where a view's numbers are: its picture, the lamps' picture and its place in pixels, the car's length as seen, 1 / how tall that looks at the height it was photographed from, then its outlines.
enum { V_BODY, V_LAMPS, V_LAMPS_X, V_LAMPS_Y, V_LONG, V_TALL, V_NEARER, V_OWN = 10, V_FARTHER = 14 }
// The outlines, four numbers each: as it meets the nearer set, as photographed, and as it meets the farther set.
// Metres from the ground under the car to the left edge, metres up to the top, then metres a pixel across and up.

typedef CarView as Array;

// The one car every driver has, photographed in grey from many sides at three distances. A tint paints it, and what keeps its own colour, lamps and bare metal, is drawn over that. The player's has its own set in full colour, for the turns it is mostly seen at.
class Coupe {
    // The two tail lamps of each view by set: metres right and up from the ground under the car.
    var spots as Array<Array<Array<Float> > > = [] as Array<Array<Array<Float> > >;
    // By set: which view serves each part of a turn, then the views.
    private var mNearest as Array<Array<Number> > = [] as Array<Array<Number> >;
    private var mViews as Array<Array<CarView> > = [] as Array<Array<CarView> >;
    private var mSets as Array;
    private var mMetresFrom as Array<Float> = [] as Array<Float>;
    private var mSheets as Array<ResourceId> = carSheets();
    private var mDone as Number = 0;
    // The turns shadows were photographed at, how big their pixels are in metres on the road, then for each its size in pixels and where it begins in metres.
    private var mShade as Array;
    private var mShadows as Array<Picture> = [] as Array<Picture>;
    private var mNearestShadow as Array<Number>;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();

    function initialize(sets as Array, shade as Array) {
        mSets = sets;
        mShade = shade;
        mNearestShadow = nearest(shade[0] as Array<Numeric>);
        for (var i = 0; i < sets.size(); i++) { mMetresFrom.add(((sets[i] as Array)[1] as Numeric).toFloat()); }
    }

    function sheets() as Number {
        return mSheets.size();
    }

    function load() as Void {
        if (mDone == mSheets.size() - 1) {
            var shadows = WatchUi.loadResource(mSheets[mDone]) as WatchUi.BitmapResource;
            var cuts = mShade[3] as Array<Numeric>;
            var x = 0;
            for (var i = 0; i < cuts.size(); i += 4) {
                mShadows.add(Kit.soft(shadows, x, cuts[i] as Number, cuts[i + 1] as Number));
                x += cuts[i] as Number;
            }
            mDone++;
            return;
        }
        if (mViews.size() == 0 || mViews[mViews.size() - 1].size() == rowsOf(mViews.size() - 1).size()) {
            mViews.add([] as Array<CarView>);
            spots.add([] as Array<Array<Float> >);
            var turns = [] as Array<Numeric>;
            var all = rowsOf(mViews.size() - 1);
            for (var i = 0; i < all.size(); i++) { turns.add(all[i][0] as Numeric); }
            mNearest.add(nearest(turns));
        }
        var set = mViews.size() - 1;
        var views = mViews[set];
        var rows = rowsOf(set);
        var tilt = ((mSets[set] as Array)[0] as Numeric).toFloat();
        var from = views.size();
        var many = rows.size() - from < CAR_SHEET ? rows.size() - from : CAR_SHEET;
        var sheet = WatchUi.loadResource(mSheets[mDone]) as WatchUi.BitmapResource;
        var lampsFrom = 0;
        for (var i = 0; i < many; i++) {
            var wide = rows[from + i][1] as Number;
            if (wide > lampsFrom) { lampsFrom = wide; }
        }
        var down = 0;
        for (var i = 0; i < many; i++) {
            var row = rows[from + i];
            var body = cut(sheet, 0, down, row[1] as Number, row[2] as Number);
            var long = (row[4] as Numeric).toFloat();
            var lamps = (row[7] as Number) > 0 ? cut(sheet, lampsFrom, down, row[7] as Number, row[8] as Number) : null;
            var view = [body, lamps, (row[5] as Numeric).toFloat(), (row[6] as Numeric).toFloat(), long, 1 / looksTall(long, tilt)] as CarView;
            view.addAll(Track.singles(row[3] as Array<Numeric>) as Array);
            views.add(view);
            spots[set].add(Track.singles(row[9] as Array<Numeric>));
            down += row[2] as Number;
        }
        mDone++;
    }

    private function rowsOf(set as Number) as Array<Array> {
        return (mSets[set] as Array)[2] as Array<Array>;
    }

    private function cut(sheet as WatchUi.BitmapResource, x as Number, y as Number, wide as Number, tall as Number) as Picture {
        var picture = Kit.blank(wide, tall);
        picture.getDc().drawBitmap(-x, -y, sheet);
        return picture;
    }

    // Views run from 0 to half a turn, and their mirror images serve the other half.
    private function nearest(turns as Array<Numeric>) as Array<Number> {
        var found = new [LOOKUPS_A_TURN + 1] as Array<Number>;
        var at = 0;
        for (var k = 0; k <= LOOKUPS_A_TURN / 2; k++) {
            var turn = k * TURN / LOOKUPS_A_TURN;
            while (at < turns.size() - 1 && turns[at].toFloat() + turns[at + 1].toFloat() < 2 * turn) { at++; }
            found[LOOKUPS_A_TURN / 2 + k] = at;
            found[LOOKUPS_A_TURN / 2 - k] = at;
        }
        return found;
    }

    // Seen from higher up, the roof adds more to how tall the car looks. `tilt` is the slope of the line of sight.
    private function looksTall(long as Float, tilt as Float) as Float {
        return (CAR_TALL_METRES + long * tilt) * (1 - 0.45 * tilt * tilt);
    }

    function viewAt(set as Number, turn as Float) as Number {
        var part = turn / TURN + 100.5;
        part -= part.toNumber();
        return mNearest[set][(part * LOOKUPS_A_TURN).toNumber()];
    }

    // The set for a car this far off that was last drawn from `shown`.
    static function setFor(away as Float, shown as Number) as Number {
        if (away < CAR_SWAP_NEAR + (shown == CLOSE_VIEWS ? KEEP_SET_METRES : -KEEP_SET_METRES)) { return CLOSE_VIEWS; }
        return away < CAR_SWAP_FAR + (shown == FAR_VIEWS ? -KEEP_SET_METRES : KEEP_SET_METRES) ? MIDDLING_VIEWS : FAR_VIEWS;
    }

    // Draws the nearest view with the ground under the car at (px, foot), `away` metres from the camera. It is stretched to how tall it looks along this line of sight and towards the outline
    // it shares with the next set, so that a change of view or set doesn't show.
    function draw(dc as Graphics.Dc, look as Look, set as Number, px as Float, foot as Float, scale as Float, away as Float, turn as Float, tilt as Float, roll as Float, paint as Number, lamps as Number) as Void {
        var part = turn / TURN + 100.5;
        part -= part.toNumber();
        var view = mViews[set][mNearest[set][(part * LOOKUPS_A_TURN).toNumber()]];
        if (tilt < 0) { tilt = 0.0; }
        var high = scale * (CAR_TALL_METRES + (view[V_LONG] as Float) * tilt) * (1 - 0.45 * tilt * tilt) * (view[V_TALL] as Float);
        if (part < 0.5) { scale = -scale; }
        var x = view[V_OWN] as Float;
        var y = view[V_OWN + 1] as Float;
        var across = view[V_OWN + 2] as Float;
        var up = view[V_OWN + 3] as Float;
        if (set != PLAYER_VIEWS) {
            var own = mMetresFrom[set];
            var swap = set == CLOSE_VIEWS || (set == MIDDLING_VIEWS && away < own) ? CAR_SWAP_NEAR : CAR_SWAP_FAR;
            part = (away - own) / (swap - own);
            if (part > 0) {
                if (part > 1) { part = 1.0; }
                var other = swap < own ? V_NEARER : V_FARTHER;
                x += ((view[other] as Float) - x) * part;
                y += ((view[other + 1] as Float) - y) * part;
                across += ((view[other + 2] as Float) - across) * part;
                up += ((view[other + 3] as Float) - up) * part;
            }
        }
        x *= scale;
        y *= -high;
        across *= scale;
        up *= high;
        var matrix = mMatrix;
        var skew = -up * roll;
        var rise = across * roll;
        px += x - roll * y;
        foot += y + roll * x;
        matrix.setMatrix([across, skew, px, rise, up, foot]);
        look[:transform] = matrix;
        look[:tintColor] = paint;
        dc.drawBitmap2(0, 0, view[V_BODY] as Picture, look);
        var lit = view[V_LAMPS] as Picture?;
        if (lit != null) {
            x = view[V_LAMPS_X] as Float;
            y = view[V_LAMPS_Y] as Float;
            matrix.setMatrix([across, skew, px + across * x + skew * y, rise, up, foot + rise * x + up * y]);
            look[:tintColor] = lamps;
            dc.drawBitmap2(0, 0, lit, look);
        }
    }

    function shadow(dc as Graphics.Dc, look as Look, px as Float, foot as Float, scale as Float, turn as Float, tilt as Float) as Void {
        var shade = mShade;
        var part = turn / TURN + 100.5;
        part -= part.toNumber();
        var high = scale * tilt;
        if (part < 0.5) { scale = -scale; }
        var i = mNearestShadow[(part * LOOKUPS_A_TURN).toNumber()];
        var cuts = shade[3] as Array<Float>;
        var matrix = mMatrix;
        matrix.setMatrix([scale * (shade[1] as Float), 0.0, px + scale * cuts[4 * i + 2], 0.0, high * (shade[2] as Float), foot + high * cuts[4 * i + 3]]);
        look[:transform] = matrix;
        dc.drawBitmap2(0, 0, mShadows[i], look);
    }

    static function under(light as Number, paint as Number) as Number {
        return ((light >> 16) * (paint >> 16) / 255) << 16 | ((light >> 8 & 0xFF) * (paint >> 8 & 0xFF) / 255) << 8 | (light & 0xFF) * (paint & 0xFF) / 255;
    }
}
