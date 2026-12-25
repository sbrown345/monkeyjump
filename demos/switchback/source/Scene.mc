import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const FOCAL = 270.0;
// The horizon on a level road, as a part of the screen from its top.
const HORIZON = 0.40;
// Nothing nearer than this is on the screen, except on a crest.
const ROAD_CUT = 2.3;
const WALL_CUT = 2.0;
const STRIPS = 7;
const LAYERS = 1;
// Sections in sight: these many of 8 m, then of 16, then of 32.
const FINE = 3;
const MIDDLING = 6;
const MOST_SECTIONS = 10;
// Farther off, the road painted on the land is enough.
const ROAD_SEEN = 100.0;
// Farther off, trees and rails are a few pixels.
const THINGS_SEEN = 78.0;
const SMALL_WALLS_FROM = 24.0;
const BEYOND = 1.0e6;
const FILLS_LIST = 11;
// Metres ahead that lie on the map for each metre from its edge, as the corners of the view are farther off.
const WITHIN = 0.74;
const TURN = 6.2831853;
const DARK = 0x0C0A09;
const MOST_TWIST = 0.04;
const TREES_WIDE = 512;
const TREES_HIGH = 30;
// Metres ahead where the headlamps' pool is matched to the road.
const BEAM_AT = 13.0;
// Lamps nearer than this are mirrored no larger.
const SHEEN_MOST = 46.0;
const SHINES_FROM = 5;
const BRAKE_HALF_WIDE = 44;
const BRAKE_HALF_HIGH = 28;
const NEAR_LAND = 0x23231A;
const ROOF_ACROSS = 0.825;
const ROOF_HIGH = 5.2;

const SPRAYS = 6;

typedef Look as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode };

enum { NEAR_ROAD, FIRST_ROAD, FAR_ROAD, ROOF }

// What the camera sees, drawn far to near. Fields are read once a frame and handed down: on the watch a field costs as much as 15 sums.
class Scene {
    var x as Float = 0.0;
    var y as Float = 0.0;
    var h as Float = 0.0;
    var heading as Float = 0.0;
    var sin as Float = 0.0;
    var cos as Float = 1.0;
    var horizon as Float = 0.0;
    // Pixels at a metre away, and metres from the camera to the car.
    var focal as Float = FOCAL;
    var back as Float = CAMERA_BACK;
    var node as Number = 0;
    // For DevTools: counts of this frame, and every section and strip in the order they were drawn.
    var quads as Number = 0;
    var panels as Number = 0;
    var things as Number = 0;
    var order as Array<Number> = [] as Array<Number>;
    var sections as Number = 0;
    var nodeOf as Array<Number> = new [MOST_SECTIONS] as Array<Number>;
    private var mTrack as Track;
    private var mGround as Ground;
    private var mFamilies as Array<Family>;
    private var mWalls as Array<Panel>;
    private var mCoupe as Coupe;
    private var mPaints as Array<Number> = PAINTS;
    private var mSky as Picture;
    private var mValley as Picture;
    private var mLights as Array<Picture>;
    private var mMiddle as Float;
    var metresSeenASidePerMetre as Float;
    private var mWide as Number;
    private var mHigh as Number;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as Look;
    // The pieces of road, the last drawn first: the strip each is drawn after << 4 | 15 less the piece.
    private var mHung as Array<Number> = new [MOST_SECTIONS] as Array<Number>;
    private var mMany as Number = 0;
    // Which strips of land show, a bit each, whether a roof hides some, the lowest place on the screen where the land's top edge can be, and the highest where its foot can be.
    private var mShown as Number = 0;
    private var mRoofed as Boolean = false;
    // The row of the roof's far edge, below which the sky shows from under it.
    private var mMouth as Float = 0.0;
    private var mSkyline as Float = 0.0;
    private var mFoot as Float = 0.0;
    // The top edge of the farthest strip: its row in the middle of the screen, and how far it falls for each column.
    private var mFarRow as Float = 0.0;
    private var mFarLean as Float = 0.0;
    // How far down the screen the headlamps' pool of light is moved to lie on the road.
    private var mLift as Float = 0.0;
    // Of each lamp mirrored in the road: across, down and pixels a metre.
    private var mShines as Array<Float> = [] as Array<Float>;
    private var mSmall as Array<Array> = [] as Array<Array>;
    private var mLarge as Array<Array> = [] as Array<Array>;
    private var mSlice as { :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number } = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => SKY_WIDE, :bitmapHeight => VALLEY_TALL};

    function initialize(track as Track, kit as Kit, width as Number, height as Number) {
        mTrack = track;
        mFamilies = kit.families;
        mWalls = kit.walls;
        for (var i = 0; i < kit.views.size(); i++) {
            var shots = kit.views[i].shots;
            mLarge.add(shots[0]);
            mSmall.add(shots[shots.size() - 1]);
        }
        mCoupe = kit.coupe;
        mSky = kit.sky as Picture;
        mValley = kit.valley as Picture;
        mLights = kit.lights;
        mWide = width;
        mHigh = height;
        mMiddle = width / 2.0;
        metresSeenASidePerMetre = mMiddle / FOCAL;
        mGround = new Ground(kit.ground as Picture, STRIPS, LAYERS, FOCAL, width);
        mLook = {:transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    // Which piece of road in sight a node lies on, or -1.
    function pieceOf(at as Number) as Number {
        var from = nodeOf[0];
        if (at < from) { at += NODES; }
        var last = sections - 1;
        for (var j = 0; j < last; j++) {
            if (j + 1 < FINE) {
                from += 2;
            } else if (j + 1 < MIDDLING) {
                from = (from / 4 + 1) * 4;
            } else {
                from = (from / 8 + 1) * 8;
            }
            if (at < from) { return j; }
        }
        return -1;
    }

    // Finds the sections of road in sight, near to far, lays the strips of land along them, and hangs each piece of road on the strip its near end stands on.
    private function walk(t as Track) as Number {
        var xs = t.xs;
        var ys = t.ys;
        var hs = t.hs;
        var landX = t.landX;
        var landY = t.landY;
        var nodes = nodeOf;
        var hung = mHung;
        var many = 0;
        var least = 0x7FFFFFFF;
        var ground = mGround;
        var ratio = ground.ratio;
        var forms = ground.forms;
        var turns = ground.turns;
        var layer = ground.layers[LAYERS - 1];
        var focal = self.focal;
        var wides = layer[0] * focal / FOCAL;
        var talls = layer[1];
        var along = layer[2];
        var top = layer[3];
        var s = sin;
        var c = cos;
        var px = x;
        var py = y;
        var ph = h;
        var level = horizon;
        var middle = mMiddle;
        var high = mHigh;
        var at = (node / 2 * 2 + NODES - 2) % NODES;
        // The two sections between which strips are now being laid, a nearer than b.
        var za = 0.0;
        var xa = 0.0;
        var ha = 0.0;
        var la = 0.0;
        var zb = 0.0;
        var xb = 0.0;
        var hb = 0.0;
        var lb = 0.0;
        var climb = 0.0;
        var i = STRIPS;
        var edge = NEAREST;
        var lean = 0.0;
        var foot = 0.0;
        var shown = 0;
        var far = false;
        var skyline = BEYOND;
        var low = 0.0;
        // Past the edge of the map there is no land, and the valley shows through.
        var room = px < py ? px : py;
        if (WORLD_WIDE - px < room) { room = WORLD_WIDE - px; }
        if (WORLD_HIGH - py < room) { room = WORLD_HIGH - py; }
        room *= WITHIN;
        var torn = false;
        // Under a roof there is no land to see, up to where the roof ends.
        var flags = t.flags;
        var roofed = true;
        var under = 0.0;
        var overhead = 0.0;
        var lift = BEYOND;
        // Past the place where the road turns back, the land goes on as it was.
        var turned = false;
        var j = 0;
        var z = 0.0;
        while (true) {
            var last = j == MOST_SECTIONS || z > ROAD_SEEN;
            var limit = BEYOND;
            var was = z;
            var x0 = 0.0;
            var h0 = 0.0;
            var land = 0.0;
            var away = 0.0;
            if (last) {
                if (roofed) { under = BEYOND; }
            } else {
                nodes[j] = at;
                var dx = xs[at] - px;
                var dy = ys[at] - py;
                z = dx * s + dy * c;
                x0 = dx * c - dy * s;
                h0 = hs[at] - ph;
                dx = landX[at];
                dy = landY[at];
                away = dx * s + dy * c;
                land = dx * c - dy * s;
                if (z > zb) { limit = zb; }
                if (roofed && j > 0) {
                    if (j > 1) {
                        under = z;
                        overhead = h0 + ROOF_HIGH;
                    }
                    roofed = (flags[at / 2] & ROOFED) != 0;
                }
                if (lift == BEYOND && z >= BEAM_AT && j > 1) {
                    var part = was < BEAM_AT ? (BEAM_AT - was) / (z - was) : 1.0;
                    lift = hb + (h0 - hb) * part;
                }
            }
            if (j > 1 && !turned) {
                if (edge <= limit && i >= 0) {
                    // How high the land lies where strips meet, taken from the road until it turns back.
                    var each = 1 / (zb - za);
                    do {
                        var part = (edge - za) * each;
                        var rise = ha;
                        if (part > 1) {
                            // Past the end of the road in sight, the mountain goes on up or down.
                            rise += climb * (edge - zb);
                            part = 1.0;
                        } else if (part < 0) {
                            part = 0.0;
                        }
                        var near = lean;
                        lean = la + (lb - la) * part;
                        var whole = 1 / edge;
                        if (i == STRIPS) {
                            foot = level - focal * (rise - (lean < 0 ? -lean : lean) * RIBBON_HALF + (hb - ha) * part - lean * (xa + (xb - xa) * part)) * whole;
                            mFoot = foot - (lean < 0 ? -lean : lean) * middle;
                        } else {
                            // Neighbouring strips can't lean very differently, or sky shows between them.
                            if (lean > near + MOST_TWIST) { lean = near + MOST_TWIST; }
                            if (lean < near - MOST_TWIST) { lean = near - MOST_TWIST; }
                            var steep = lean < 0 ? -lean : lean;
                            var row = level - focal * (rise - steep * RIBBON_HALF + (hb - ha) * part - lean * (xa + (xb - xa) * part)) * whole;
                            if (foot > row && row < high && edge > under) {
                                shown |= 1 << i;
                                // A strip that leans much less than the nearer one leaves a gap at the side of the screen, where the valley shows.
                                if (edge > room || skyline < BEYOND && (lean - low > low - lean ? lean - low : low - lean) * middle > foot - row) { torn = true; }
                                low = lean;
                                steep = row + steep * middle;
                                if (!torn && steep < skyline) { skyline = steep; }
                                if (i < STRIPS / LAYERS && !far) {
                                    far = true;
                                    layer = ground.layers[0];
                                    wides = layer[0];
                                    talls = layer[1];
                                    along = layer[2];
                                    top = layer[3];
                                }
                                if (i == 0) {
                                    mFarRow = row;
                                    mFarLean = -lean;
                                }
                                var tall = (foot - row) * talls * whole;
                                var skew = -lean * wides * whole;
                                var form = forms[i];
                                form[3] = skew;
                                form[4] = tall;
                                form[5] = row - (top - edge * along) * tall - skew * (PLAN_WIDE / 2);
                                turns[i].setMatrix(form);
                            }
                            foot = row;
                        }
                        i--;
                        edge *= ratio;
                    } while (i >= 0 && edge <= limit);
                }
                if (limit == BEYOND) { turned = true; }
            }
            if (last) { break; }
            if (j > 0 && (was >= 1.0 || z >= (j == 1 ? -1.0 : 1.0))) {
                // A piece of road and all on it is drawn right after the strip its near end stands on, so that crests hide what is behind them.
                var strip = i;
                if (turned || j == 1 || z < was) {
                    if (z < was) { was = z; }
                    strip = STRIPS - 1;
                    for (var from = NEAREST * ratio; strip > 0 && from <= was; from *= ratio) { strip--; }
                } else if (strip >= STRIPS) {
                    strip = STRIPS - 1;
                } else if (strip < 0) {
                    strip = 0;
                }
                strip = strip << 4 | (16 - j);
                var k = many;
                if (strip < least) {
                    least = strip;
                } else {
                    for (; k > 0 && hung[k - 1] < strip; k--) { hung[k] = hung[k - 1]; }
                }
                hung[k] = strip;
                many++;
            }
            if (!turned) {
                za = zb;
                xa = xb;
                ha = hb;
                la = lb;
                zb = z;
                xb = x0;
                hb = h0;
                lb = land;
                climb = away;
            }
            j++;
            if (j < FINE) {
                at += 2;
            } else if (j < MIDDLING) {
                at = (at / 4 + 1) * 4;
            } else {
                at = (at / 8 + 1) * 8;
            }
            if (at >= NODES) { at -= NODES; }
        }
        sections = j;
        mShown = shown;
        mMany = many;
        mRoofed = under > 0;
        mMouth = under > ROAD_CUT ? level - focal * overhead / under : 0.0;
        mSkyline = skyline;
        mLift = lift == BEYOND ? hb : lift;
        return j;
    }

    // `cars` are hung on the pieces of road they stand on.
    function draw(dc as Graphics.Dc, cars as Cars, from as Number) as Void {
        if (DIAGNOSTICS) {
            quads = 0;
            panels = 0;
            things = 0;
            order = [] as Array<Number>;
        }
        var track = mTrack;
        walk(track);
        cars.place(self, track, from);
        backdrop(dc);
        var ground = mGround;
        var shown = mShown;
        var s = sin;
        var c = cos;
        var px = x;
        var py = y;
        var ph = h;
        if (shown != 0) { ground.turn(px, py, s, c); }
        var plan = ground.plan;
        var looks = ground.looks;
        var level = horizon;
        var middle = mMiddle;
        var wide = 2 * middle;
        var high = mHigh;
        var most = metresSeenASidePerMetre;
        var hung = mHung;
        var hangs = mMany - 1;
        var piece = hangs < 0 ? BEYOND.toNumber() : hung[hangs];
        var nodes = nodeOf;
        var xs = track.xs;
        var ys = track.ys;
        var hs = track.hs;
        var ax = track.acrossX;
        var ay = track.acrossY;
        var banks = track.banks;
        var pieces = track.pieces;
        var panes = mWalls;
        var smalls = mSmall;
        var larges = mLarge;
        var carsOn = cars.pieces;
        var families = mFamilies;
        var focal = self.focal;
        var nearRoad = families[NEAR_ROAD].cells;
        var firstRoad = families[FIRST_ROAD].cells;
        var farRoad = families[FAR_ROAD].cells;
        var look = mLook;
        var matrix = mMatrix;
        // The near end of the last piece drawn, which is most often the far end of the next: metres right, away and up of its middle, the step from there to its right edge, and where its edges are on the screen.
        var had = -1;
        var x0 = 0.0;
        var z0 = 0.0;
        var h0 = 0.0;
        var sx0 = 0.0;
        var sz0 = 0.0;
        var sh0 = 0.0;
        var seen0 = false;
        var a0 = 0.0;
        var ax0 = 0.0;
        var ay0 = 0.0;
        var b0 = 0.0;
        var bx0 = 0.0;
        var by0 = 0.0;
        for (var n = 0; n < STRIPS; n++) {
            if ((shown & (1 << n)) != 0) {
                dc.drawBitmap2(0, 0, plan, looks[n]);
                if (n == 0) { trees(dc, look, matrix); }
                if (DIAGNOSTICS) { order.add(-1 - n); }
            }
            while (piece >> 4 == n) {
                var i = 15 - (piece & 0xF);
                if (DIAGNOSTICS) { order.add(i); }
                var j = i + 1 == had ? i : i + 1;
                var x1 = 0.0;
                var z1 = 0.0;
                var h1 = 0.0;
                var sx1 = 0.0;
                var sz1 = 0.0;
                var sh1 = 0.0;
                var seen1 = false;
                var a1 = 0.0;
                var ax1 = 0.0;
                var ay1 = 0.0;
                var b1 = 0.0;
                var bx1 = 0.0;
                var by1 = 0.0;
                var at = 0;
                // Once for its near end, and first for its far end unless that is known.
                while (true) {
                    x1 = x0;
                    z1 = z0;
                    h1 = h0;
                    sx1 = sx0;
                    sz1 = sz0;
                    sh1 = sh0;
                    seen1 = seen0;
                    a1 = a0;
                    ax1 = ax0;
                    ay1 = ay0;
                    b1 = b0;
                    bx1 = bx0;
                    by1 = by0;
                    at = nodes[j];
                    var dx = xs[at] - px;
                    var dy = ys[at] - py;
                    z0 = dx * s + dy * c;
                    x0 = dx * c - dy * s;
                    h0 = hs[at] - ph;
                    dx = ax[at] * RIBBON_HALF;
                    dy = ay[at] * RIBBON_HALF;
                    sz0 = dx * s + dy * c;
                    sx0 = dx * c - dy * s;
                    sh0 = banks[at] * RIBBON_HALF;
                    seen0 = false;
                    if (j >= FINE && z0 - sz0 > ROAD_CUT && z0 + sz0 > ROAD_CUT) {
                        seen0 = true;
                        a0 = focal / (z0 - sz0);
                        ax0 = middle + (x0 - sx0) * a0;
                        ay0 = level - (h0 - sh0) * a0;
                        b0 = focal / (z0 + sz0);
                        bx0 = middle + (x0 + sx0) * b0;
                        by0 = level - (h0 + sh0) * b0;
                    }
                    if (j == i) { break; }
                    j = i;
                }
                had = i;
                var dressing = pieces[at / 2];
                var tint = dressing[0];
                look[:tintColor] = tint;
                if (seen0 && seen1) {
                    if (ay1 < ay0 || by1 < by0) { quad(dc, farRoad, 1.0 / 64, 1.0 / 24, matrix, look, ax0, ay0, bx0, by0, ax1, ay1, bx1, by1); }
                } else {
                    seen0 = false;
                    half(dc, nearRoad, firstRoad, matrix, look, focal, level, middle, high, x0, z0, h0, x0 - sx0, z0 - sz0, h0 - sh0, x1, z1, h1, x1 - sx1, z1 - sz1, h1 - sh1);
                    half(dc, nearRoad, firstRoad, matrix, look, focal, level, middle, high, x0, z0, h0, x0 + sx0, z0 + sz0, h0 + sh0, x1, z1, h1, x1 + sx1, z1 + sz1, h1 + sh1);
                }
                var many = dressing[1];
                if ((many & 0x1000) != 0) {
                    look[:tintColor] = 0xFFFFFF;
                    roof(dc, families[ROOF].cells, matrix, look, focal, level, middle,
                        x0 - ROOF_ACROSS * sx0, z0 - ROOF_ACROSS * sz0, x0 + ROOF_ACROSS * sx0, z0 + ROOF_ACROSS * sz0, h0 + ROOF_HIGH,
                        x1 - ROOF_ACROSS * sx1, z1 - ROOF_ACROSS * sz1, x1 + ROOF_ACROSS * sx1, z1 + ROOF_ACROSS * sz1, h1 + ROOF_HIGH);
                }
                var k = 2;
                for (var left = many & 0xF; left > 0; left--) {
                    var kind = dressing[k];
                    k++;
                    var edge = kind & 0x30;
                    if (edge != 0 && seen0) {
                        if (z0 > THINGS_SEEN) { continue; }
                        // As wall() does, without the calls, which take the watch longer than the sums.
                        var xl = ax0;
                        var yl = ay0;
                        var sl = a0;
                        var xr = ax1;
                        var yr = ay1;
                        var sr = a1;
                        if (edge != 0x10) {
                            xl = bx0;
                            yl = by0;
                            sl = b0;
                            xr = bx1;
                            yr = by1;
                            sr = b1;
                        }
                        // Its near end is the larger one.
                        var g = (sl - sr) / (sl + sr);
                        g *= (1 + g * g / 3) * (2 / SLANT_STEP);
                        var tallest = sl > sr ? sl : sr;
                        if (xl > xr) {
                            g = -g;
                            sl = xl;
                            xl = xr;
                            xr = sl;
                            sl = yl;
                            yl = yr;
                            yr = sl;
                        }
                        if (xr < 0 || xl > wide || xr - xl < 1) { continue; }
                        g = (g + 100.5).toNumber() - 100 + MOST_SLANT;
                        if (g > 2 * MOST_SLANT) { g = 2 * MOST_SLANT; } else if (g < 0) { g = 0; }
                        var pane = panes[(tallest < FOCAL / SMALL_WALLS_FROM ? (kind & 0xF) + WALL_KINDS : kind & 0xF) * (2 * MOST_SLANT + 1) + g];
                        var each = pane[1] as Float;
                        look[:tintColor] = kind >> 8 & 0xFFFFFF;
                        matrix.setMatrix([(xr - xl + 0.8) * each, 0.0, xl, (yr - yl) * each, tallest * (pane[3] as Float), yl - tallest * (pane[2] as Float) + 1]);
                        if (DIAGNOSTICS) { panels++; }
                        dc.drawBitmap2(0, 0, pane[0] as Picture, look);
                        continue;
                    }
                    var q = edge == 0x10 ? -1.0 : 1.0;
                    var over = 0.0;
                    if (edge == 0) {
                        q = dressing[k];
                        k++;
                        over = ((q & 0xFFFF) - 32768) * 0.01;
                        q = (q >> 16) * 0.001;
                    }
                    var xn = x0 + q * sx0;
                    var zn = z0 + q * sz0;
                    var xf = x1 + q * sx1;
                    var zf = z1 + q * sz1;
                    if ((xn > zn * most && xf > zf * most) || (xn < -zn * most && xf < -zf * most)) { continue; }
                    look[:tintColor] = kind >> 8 & 0xFFFFFF;
                    wall(dc, panes, matrix, look, focal, level, middle, kind & 0xF, xn, zn, h0 + q * sh0 + over, xf, zf, h1 + q * sh1 + over);
                }
                var left = many >> 4 & 0xF;
                if (left > 0) {
                    look[:tintColor] = tint;
                    for (; left > 0; left--) {
                        var spot = dressing[k];
                        k += 2;
                        var q = (spot >> 16) * 0.001;
                        var z = z0 + q * sz0;
                        if (z < WALL_CUT || z > THINGS_SEEN) { continue; }
                        var size = focal / z;
                        var across = x0 + q * sx0;
                        var column = middle + across * size;
                        if (column < -160 || column > wide + 160) { continue; }
                        var kind = dressing[k - 1];
                        var shots = smalls[kind & 0xF];
                        var each = size / (shots[0] as Float);
                        if (each > 1.3) {
                            shots = larges[kind & 0xF];
                            each = size / (shots[0] as Float);
                        }
                        var nearest = shots[1] as Array<Number>?;
                        kind = kind > 0xF ? (q < 0 ? -TURN / 4 : TURN / 4) : 0.0;
                        view(dc, shots, nearest, matrix, look, column, level - (h0 + q * sh0 + ((spot & 0xFFFF) - 32768) * 0.01) * size, each, nearest == null ? 0.0 : track.headings[at] - heading + kind - Math.atan2(across, z).toFloat());
                    }
                }
                if ((many & 0xF00) != 0 && i > 0 && i <= SHINES_FROM) {
                    for (left = many >> 8 & 0xF; left > 0; left--) {
                        var q = (dressing[k] >> 16) * 0.001;
                        k++;
                        var z = z0 + q * sz0;
                        if (z < 4.5) { continue; }
                        var size = focal / z;
                        mShines.addAll([middle + (x0 + q * sx0) * size, level - (h0 + q * sh0) * size, size] as Array<Float>);
                    }
                }
                if ((carsOn & (1 << i)) != 0) { cars.drawOn(dc, self, track, i); }
                many = many >> 16;
                if (many != 0) {
                    var q = GATE_HALF[many - FIRST_GATE] / RIBBON_HALF;
                    if (z0 - q * sz0 > ROAD_CUT && z0 + q * sz0 > ROAD_CUT) {
                        look[:tintColor] = 0xFFFFFF;
                        wall(dc, panes, matrix, look, focal, level, middle, many, x0 - q * sx0, z0 - q * sz0, h0, x0 + q * sx0, z0 + q * sz0, h0);
                    }
                }
                hangs--;
                if (hangs < 0) { return; }
                piece = hung[hangs];
            }
        }
    }

    // The watch's GPU starts on what has been drawn only once a list of it is full, or when onUpdate returns. These rings, in a corner that the round screen hides, fill the list,
    // so that it draws the view while the car and the numbers are worked out.
    function send(dc as Graphics.Dc) as Void {
        for (var i = 0; i < FILLS_LIST; i++) { dc.drawCircle(0, 0, 1); }
    }

    // The wood on the skyline, which turns with the view and leans with the land.
    private function trees(dc as Graphics.Dc, look as Look, matrix as Graphics.AffineTransform) as Void {
        var wood = mLights[LIGHT_TREES];
        var slide = (heading * SKY_WIDE / Math.PI).toNumber() % TREES_WIDE;
        if (slide < 0) { slide += TREES_WIDE; }
        var skew = mFarLean;
        var top = mFarRow - TREES_HIGH + 4;
        var middle = mMiddle;
        matrix.setMatrix([1.0, 0.0, -slide.toFloat(), skew, 1.0, top - skew * (slide + middle)]);
        look[:tintColor] = 0xFFFFFF;
        dc.drawBitmap2(0, 0, wood, look);
    }

    // Paints only what the land leaves open, and the land and the road paint the rest.
    private function backdrop(dc as Graphics.Dc) as Void {
        distance(dc);
        if (mRoofed) { dc.clearClip(); }
    }

    private function distance(dc as Graphics.Dc) as Void {
        var level = horizon.toNumber();
        var wide = mWide;
        var line = level + SKY_BELOW;
        var foot = line + VALLEY_TALL - 1;
        var low = mSkyline;
        var all = mRoofed;
        if (all) {
            var flags = mTrack.flags;
            var nodes = nodeOf;
            if ((flags[nodes[1] / 2] & ROOFED) != 0) {
                dc.setColor(DARK, DARK);
                dc.clear();
                if ((flags[nodes[sections - 2] / 2] & ROOFED) != 0) { return; }
                // Or the sky would show between the pieces of the roof.
                var mouth = mMouth.toNumber();
                if (mouth > 0) { dc.setClip(0, mouth, wide, mHigh); }
            }
        }
        if (level > SKY_TALL - SKY_BELOW) {
            dc.setColor(SKY, SKY);
            dc.fillRectangle(0, 0, wide, line - SKY_TALL);
        }
        if (all || low > foot || mFoot < mHigh) {
            // For where the land falls away or doesn't reach.
            dc.setColor(NEAR_LAND, NEAR_LAND);
            if (all || low > foot) { dc.fillRectangle(0, foot, wide, all ? mHigh : low - foot + 1); }
            if (!all && mFoot < mHigh) { dc.fillRectangle(0, mFoot, wide, mHigh); }
        }
        var pan = (heading * SKY_WIDE / Math.PI).toNumber() % SKY_WIDE;
        if (pan < 0) { pan += SKY_WIDE; }
        var more = pan > SKY_WIDE - wide;
        var sky = mSky;
        dc.drawBitmap(-pan, line - SKY_TALL, sky);
        if (more) { dc.drawBitmap(SKY_WIDE - pan, line - SKY_TALL, sky); }
        if (!all && low <= line) { return; }
        var slice = mSlice;
        var tall = VALLEY_TALL;
        if (!all && low < foot) { tall = (low - line).toNumber() + 1; }
        slice[:bitmapHeight] = tall;
        var valley = mValley;
        dc.drawBitmap2(-pan, line, valley, slice);
        if (more) { dc.drawBitmap2(SKY_WIDE - pan, line, valley, slice); }
    }

    // Half of a piece of road near the camera, given its middle and its edge at both ends. A corner behind the camera moves along its own edge until it's ahead, or towards the middle if that edge is all behind.
    private function half(dc as Graphics.Dc, cells as Array<Array>, first as Array<Array>, matrix as Graphics.AffineTransform, look as Look, focal as Float, level as Float, m as Float, high as Number,
            ax as Float, az as Float, ah as Float, bx as Float, bz as Float, bh as Float, dx as Float, dz as Float, dh as Float, ex as Float, ez as Float, eh as Float) as Void {
        if (dz < ROAD_CUT) {
            if (ez < ROAD_CUT) { return; }
            corner(dc, cells, matrix, look, focal, level, m, true, bx, bz, bh, ex, ez, eh, dx, dz, dh);
            return;
        }
        if (ez < ROAD_CUT) {
            corner(dc, cells, matrix, look, focal, level, m, false, ax, az, ah, dx, dz, dh, ex, ez, eh);
            return;
        }
        if (az < FIRST_CUT || bz < SIDE_CUT) {
            // Both sides lose the same, so that what is left is a square in perspective too, and its pictures show the part of the road that is left.
            var ka = 1 / (dz - az);
            var kb = 1 / (ez - bz);
            var k = (FIRST_CUT - az) * ka;
            var other = (SIDE_CUT - bz) * kb;
            if (other > k) { k = other; }
            var x = ax + (dx - ax) * k;
            var z = az + (dz - az) * k;
            var over = bx + (ex - bx) * k - x;
            if (over > 0.1 || over < -0.1) {
                // How far off its near edge is in the middle of the view, which must stay below the screen.
                var gap = z - x * (bz + (ez - bz) * k - z) / over - GAP_CUT;
                if (gap > 0) {
                    k -= gap * ka;
                    other = (LEAST_CUT - bz) * kb;
                    if (k < other) { k = other; }
                    other = (LEAST_CUT - az) * ka;
                    if (k < other) { k = other; }
                    if (k < 0) { k = 0.0; }
                }
            }
            ax += (dx - ax) * k;
            az += (dz - az) * k;
            ah += (dh - ah) * k;
            bx += (ex - bx) * k;
            bz += (ez - bz) * k;
            bh += (eh - bh) * k;
            // The last corner is p near edges and q left edges from the first.
            x = focal / az;
            z = focal / dz;
            other = level - ah * x;
            x = m + ax * x;
            var farX = m + dx * z - x;
            var farY = level - dh * z - other;
            z = focal / bz;
            var nearX = m + bx * z - x;
            var nearY = level - bh * z - other;
            z = focal / ez;
            x = m + ex * z - x;
            other = level - eh * z - other;
            z = nearX * farY - farX * nearY;
            if (z == 0) { return; }
            z = 1 / z;
            var p = (x * farY - farX * other) * z;
            var q = (nearX * other - x * nearY) * z;
            if (p < 1) {
                var row = ((q - FROM_Q) * FINE_Q + 0.5).toNumber();
                if (row >= MANY_Q) { row = MANY_Q - 1; }
                if (row < 0) { row = 0; }
                var cell = ((p - FIRST_FROM_P) * FIRST_FINE_P + 0.5).toNumber();
                if (cell >= FIRST_MANY_P) { cell = FIRST_MANY_P - 1; }
                if (cell < 0) { cell = 0; }
                var shot = first[row * FIRST_MANY_P + cell];
                // Its near edge goes to where the picture has it, so that both sides stay straight.
                k = ((shot[2] as Float) - p) * ez / (ez - bz);
                z = az + (dz - az) * k;
                if (z > LEAST_CUT) {
                    ax += (dx - ax) * k;
                    ah += (dh - ah) * k;
                    az = z;
                    bx += (ex - bx) * k;
                    bh += (eh - bh) * k;
                    bz += (ez - bz) * k;
                }
                az = focal / az;
                bz = focal / bz;
                dz = focal / dz;
                ax = m + ax * az;
                ah = level - ah * az;
                dx = (m + dx * dz - ax) * (shot[1] as Float);
                dh = (level - dh * dz - ah) * (shot[1] as Float);
                matrix.setMatrix([(m + bx * bz - ax) * (1.0 / 96), dx * (-1.0 / 72), ax + dx, (level - bh * bz - ah) * (1.0 / 96), dh * (-1.0 / 72), ah + dh]);
                if (DIAGNOSTICS) { quads++; }
                dc.drawBitmap2(0, 0, shot[0] as Picture, look);
                return;
            }
        }
        az = focal / az;
        bz = focal / bz;
        dz = focal / dz;
        ez = focal / ez;
        ax = m + ax * az;
        bx = m + bx * bz;
        dx = m + dx * dz;
        ex = m + ex * ez;
        var wide = 2 * m;
        if ((ax < 0 && bx < 0 && dx < 0 && ex < 0) || (ax > wide && bx > wide && dx > wide && ex > wide)) { return; }
        ah = level - ah * az;
        bh = level - bh * bz;
        dh = level - dh * dz;
        eh = level - eh * ez;
        if ((ah < dh && bh < eh) || (dh > high && eh > high)) { return; }
        quad(dc, cells, 1.0 / 96, 1.0 / 72, matrix, look, ax, ah, bx, bh, dx, dh, ex, eh);
    }

    // The corner of a piece of road that is still ahead when a whole side has gone behind the camera: a triangle, drawn as half of a parallelogram.
    private function corner(dc as Graphics.Dc, cells as Array<Array>, matrix as Graphics.AffineTransform, look as Look, focal as Float, level as Float, m as Float, outer as Boolean,
            ax as Float, az as Float, ah as Float, dx as Float, dz as Float, dh as Float, ex as Float, ez as Float, eh as Float) as Void {
        if (az < ROAD_CUT) {
            var k = (ROAD_CUT - az) / (dz - az);
            ax += (dx - ax) * k;
            ah += (dh - ah) * k;
            az = ROAD_CUT;
        }
        var k = (ROAD_CUT - ez) / (dz - ez);
        ex = m + (ex + (dx - ex) * k) * focal / ROAD_CUT;
        eh = level - (eh + (dh - eh) * k) * focal / ROAD_CUT;
        ax = m + ax * focal / az;
        ah = level - ah * focal / az;
        dx = m + dx * focal / dz;
        dh = level - dh * focal / dz;
        var bx = ax + ex - dx;
        var by = ah + eh - dh;
        if (outer) {
            quad(dc, cells, 1.0 / 96, 1.0 / 72, matrix, look, bx, by, ax, ah, ex, eh, dx, dh);
        } else {
            quad(dc, cells, 1.0 / 96, 1.0 / 72, matrix, look, ax, ah, bx, by, dx, dh, ex, eh);
        }
    }

    private function roof(dc as Graphics.Dc, cells as Array<Array>, matrix as Graphics.AffineTransform, look as Look, focal as Float, level as Float, m as Float,
            xl as Float, zl as Float, xr as Float, zr as Float, near as Float, gl as Float, fl as Float, gr as Float, fr as Float, far as Float) as Void {
        if (fl < ROAD_CUT || fr < ROAD_CUT) { return; }
        if (zl < ROAD_CUT) {
            xl += (gl - xl) * (ROAD_CUT - zl) / (fl - zl);
            zl = ROAD_CUT;
        }
        if (zr < ROAD_CUT) {
            xr += (gr - xr) * (ROAD_CUT - zr) / (fr - zr);
            zr = ROAD_CUT;
        }
        zl = focal / zl;
        zr = focal / zr;
        fl = focal / fl;
        fr = focal / fr;
        quad(dc, cells, 1.0 / 64, 1.0 / 48, matrix, look, m + xl * zl, level - near * zl, m + xr * zr, level - near * zr, m + gl * fl, level - far * fl, m + gr * fr, level - far * fr);
    }

    // Lays a square texture on four corners of the screen, in perspective: near left, near right, far left, far right. The first three are met, and the picture whose slant leaves the last one nearest is taken.
    private function quad(dc as Graphics.Dc, cells as Array<Array>, wide as Float, tall as Float, matrix as Graphics.AffineTransform, look as Look, ax as Float, ay as Float, bx as Float, by as Float,
            dx as Float, dy as Float, ex as Float, ey as Float) as Void {
        bx -= ax;
        by -= ay;
        dx -= ax;
        dy -= ay;
        ex -= ax;
        ey -= ay;
        var den = bx * dy - dx * by;
        if (den == 0) { return; }
        den = 1 / den;
        // The last corner is p near edges and q left edges from the first.
        var p = (ex * dy - dx * ey) * den;
        var q = (bx * ey - ex * by) * den;
        if (p + q < 1.02 || p < 0.02 || q < 0.02) { return; }
        if (p > 1) {
            // Its far end is the nearer one. The textures look the same from both ends.
            ax += dx;
            ay += dy;
            bx = ex - dx;
            by = ey - dy;
            dx = -dx;
            dy = -dy;
            q = (p + q - 1) / p;
            p = 1 / p;
        }
        var cell = ((p - FROM_P) * FINE_P + 0.5).toNumber();
        var row = ((q - FROM_Q) * FINE_Q + 0.5).toNumber();
        if (row >= MANY_Q) { row = MANY_Q - 1; }
        if (row > 0) { cell += row * MANY_P; }
        if (cell < 0) { cell = 0; }
        var shot = cells[cell];
        q = shot[1] as Float;
        dx *= q;
        dy *= q;
        matrix.setMatrix([bx * wide, -dx * tall, ax + dx, by * wide, -dy * tall, ay + dy]);
        if (DIAGNOSTICS) { quads++; }
        dc.drawBitmap2(0, 0, shot[0] as Picture, look);
    }

    // An upright wall between two places on the ground.
    private function wall(dc as Graphics.Dc, panes as Array<Panel>, matrix as Graphics.AffineTransform, look as Look, focal as Float, level as Float, middle as Float, kind as Number,
            x0 as Float, z0 as Float, h0 as Float, x1 as Float, z1 as Float, h1 as Float) as Void {
        if (z0 < WALL_CUT) {
            if (z1 < WALL_CUT + 0.5) { return; }
            var k = (WALL_CUT - z0) / (z1 - z0);
            x0 += (x1 - x0) * k;
            h0 += (h1 - h0) * k;
            z0 = WALL_CUT;
        } else if (z1 < WALL_CUT) {
            if (z0 < WALL_CUT + 0.5) { return; }
            var k = (WALL_CUT - z1) / (z0 - z1);
            x1 += (x0 - x1) * k;
            h1 += (h0 - h1) * k;
            z1 = WALL_CUT;
        }
        var s0 = focal / z0;
        var s1 = focal / z1;
        x0 = middle + x0 * s0;
        h0 = level - h0 * s0;
        x1 = middle + x1 * s1;
        h1 = level - h1 * s1;
        if (x0 > x1) {
            var t = x0; x0 = x1; x1 = t;
            t = s0; s0 = s1; s1 = t;
            t = h0; h0 = h1; h1 = t;
        }
        var across = x1 - x0;
        if (across < 1 || x1 < 0 || x0 > 2 * middle) { return; }
        var most = s0 > s1 ? s0 : s1;
        // ln(s0 / s1) in steps, by its series.
        var g = (s0 - s1) / (s0 + s1);
        var i = (g * (1 + g * g / 3) * (2 / SLANT_STEP) + 100.5).toNumber() - 100 + MOST_SLANT;
        if (i > 2 * MOST_SLANT) { i = 2 * MOST_SLANT; }
        if (i < 0) { i = 0; }
        var pane = panes[(most < FOCAL / SMALL_WALLS_FROM ? kind + WALL_KINDS : kind) * (2 * MOST_SLANT + 1) + i];
        var each = pane[1] as Float;
        matrix.setMatrix([(across + 0.8) * each, 0.0, x0, (h1 - h0) * each, most * (pane[3] as Float), h0 - most * (pane[2] as Float) + 1]);
        if (DIAGNOSTICS) { panels++; }
        dc.drawBitmap2(0, 0, pane[0] as Picture, look);
    }

    function rival(dc as Graphics.Dc, car as Rival, paint as Number, cx as Float, cz as Float, ch as Float, way as Float, climb as Float) as Void {
        var focal = self.focal;
        var scale = focal / cz;
        var look = mLook;
        var light = look[:tintColor] as Number;
        var turn = way - heading - Math.atan2(cx, cz).toFloat();
        var set = car.shownSet;
        set = Coupe.setFor(cz, set);
        car.shownSet = set;
        if (DIAGNOSTICS) { things++; }
        var px = mMiddle + cx * scale;
        var foot = horizon - ch * scale;
        var tilt = climb * Math.cos(turn).toFloat() - ch / cz;
        if (set != FAR_VIEWS) {
            if (cz > 4.5) { mCoupe.shadow(dc, look, px, foot, scale, turn, tilt); }
        } else if (cz < SHADOWS_SEEN) {
            dc.setFill(0xC0060508);
            dc.fillEllipse(px, foot, scale, 2.0 * scale * tilt + 1);
        }
        mCoupe.draw(dc, look, set, px, foot, scale, cz, turn, tilt, 0.0, Coupe.under(light, mPaints[paint]), light);
        look[:transform] = mMatrix;
        look[:tintColor] = light;
    }

    // The lamps mirrored in the road and the player's headlamps on it, over all but the player's car. `turn` is how far that points to the right of the view.
    function glow(dc as Graphics.Dc, turn as Float) as Void {
        var focal = self.focal;
        var level = horizon;
        var middle = mMiddle;
        var some = mShines;
        if (some.size() > 0) {
            var look = mLook;
            var sheen = mLights[LIGHT_SHEEN];
            look[:tintColor] = 0xFFFFFF;
            for (var k = 0; k < some.size(); k += 3) {
                var size = some[k + 2];
                if (size > SHEEN_MOST) { size = SHEEN_MOST; }
                mMatrix.setMatrix([size * 0.05, 0.0, some[k] - size * 0.8, 0.0, size * 0.05, some[k + 1] - size * 0.9]);
                dc.drawBitmap2(0, 0, sheen, look);
            }
            mShines = [] as Array<Float>;
        }
        // Follows the road's height where the light falls.
        var lift = (mLift + CAMERA_HIGH) * focal / BEAM_AT;
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(middle - BEAM_HALF + turn * focal * 0.7, level + BEAM_TOP - lift, mLights[LIGHT_BEAM]);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    // `sweep` is how far a lamp's light has passed over the car, from 0 at the nose to 1 at the tail, or less than 0.
    function player(dc as Graphics.Dc, down as Float, turn as Float, tilt as Float, roll as Float, tint as Number, brake as Boolean, sweep as Float) as Void {
        var scale = focal / back;
        var foot = horizon + down * scale;
        var lights = mLights;
        var middle = mMiddle;
        var coupe = mCoupe;
        var look = mLook;
        coupe.shadow(dc, look, middle, foot, scale, turn, tilt);
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        var glow = lights[brake ? LIGHT_TAIL_BRAKE : LIGHT_TAIL];
        // On the road behind the bumper, which is nearer than the middle of the car.
        dc.drawBitmap(middle - glow.getWidth() / 2 - turn * 90, foot + 58 - glow.getHeight() / 2, glow);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
        var set = (turn < 0 ? -turn : turn) < PLAYER_VIEWS_COVER_RADIANS ? PLAYER_VIEWS : CLOSE_VIEWS;
        coupe.draw(dc, look, set, middle, foot, scale, back, turn, tilt, roll, set == PLAYER_VIEWS ? tint : Coupe.under(tint, mPaints[0]), tint);
        look[:transform] = mMatrix;
        if (DIAGNOSTICS) { things++; }
        if (!brake && sweep < 0) { return; }
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        if (brake) {
            var lamps = coupe.spots[set][coupe.viewAt(set, turn)];
            var way = turn < 0 ? -scale : scale;
            glow = lights[LIGHT_BRAKE];
            for (var i = 0; i < lamps.size(); i += 2) {
                var x = lamps[i] * way;
                dc.drawBitmap(middle + x - BRAKE_HALF_WIDE, foot - lamps[i + 1] * scale + roll * x - BRAKE_HALF_HIGH, glow);
            }
        }
        if (sweep >= 0) { dc.drawBitmap(middle - 60 + turn * 30 * (1 - 2 * sweep), foot - scale * (2.35 - 1.1 * sweep) - 22, lights[LIGHT_SWEEP]); }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    // Sparks off a wall, or earth off the verge, thrown back from the wheels on that side.
    function spray(dc as Graphics.Dc, down as Float, side as Number, hot as Boolean, now as Number) as Void {
        var scale = focal / back;
        var x = mMiddle + side * 1.3 * scale;
        // The rear wheels are nearer than the middle of the car.
        var y = horizon + (down + 1.0) * scale;
        var seed = now * 7919 & 0xFFFF;
        dc.setFill(hot ? 0xFFFFC860 : 0x90685A40);
        for (var i = 0; i < SPRAYS; i++) {
            seed = (seed * 75 + 74) & 0xFFFF;
            var far = (seed & 0xFF) * 0.36;
            var up = (seed >> 8) * (hot ? 0.20 : 0.12);
            if (hot) {
                dc.fillRectangle(x + side * far * 0.6, y - 4 - up, 3 + (seed & 7), 2);
            } else {
                dc.fillCircle(x + side * far * 0.5, y + 6 - up, 4 + (seed & 7));
            }
        }
    }

    // Draws the photograph nearest to how the model is turned from the line of sight, with its foot at this place on the screen.
    private function view(dc as Graphics.Dc, shots as Array, nearest as Array<Number>?, matrix as Graphics.AffineTransform, look as Look, px as Float, py as Float, k as Float, turn as Float) as Void {
        var i = 2;
        var across = k;
        if (nearest != null) {
            var part = turn / TURN + 100.5;
            part -= part.toNumber();
            i = nearest[(part * LOOKUPS_A_TURN).toNumber()];
            if (part < 0.5) { across = -k; }
        }
        matrix.setMatrix([across, 0.0, px - across * (shots[i + 1] as Float), 0.0, k, py - k * (shots[i + 2] as Float)]);
        if (DIAGNOSTICS) { things++; }
        dc.drawBitmap2(0, 0, shots[i] as Picture, look);
    }
}
