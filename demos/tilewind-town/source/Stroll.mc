import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const FULL_TURN = Math.PI * 2;
const WALK_SPEED = 2.5;
const TURN_SPEED = 1.9;
const WALKING_TURN_SPEED = 1.35;
const PRESS_TURN = Math.PI / 6;
const EASE_MS = 140.0;
// How far ahead of the camera the next spot is chosen.
const LEAD = 0.8;
// How much of the present turn, in seconds, goes into that.
const LEAD_TURN = 0.25;
const LOYALTY = 0.3;
// Farther than this from its spot the camera slows down, until the next one is ready.
const TOO_FAR = 1.0;
const PIP_AHEAD = 3.4;
const PIP_CLOSEST = 1.5;
const PIP_STOPS = 2.3;
const PIP_SHOULDER = 0.35;
// Walking at something this near turns the camera to the freer side, which is looked for this many of REACH_WAYS away.
const SHY_REACH = 3.0;
const SHY_WAYS = 3;
const SHY_SPEED = 1.0;
// Where the camera can't go straight on it slips along the edge, at these angles from its heading.
const SLIPS = [0.0, 0.55, 1.1];
const STAR_REACH = 0.8;
const STAR_SIZE = 0.9;
const STAR_HEIGHT = 0.6;
const SEEN_FROM = 0.7;
const SEEN_WIDE = 1.15;
const POST_METRES = 2.45;
const GLASS_HEIGHT = 1.95;
const LAMPS_ON = 29;
const CYCLE_MS = 200;
const IDLE_MS = 25000;
const STOP_REACH = 0.9;

class Stroll {
    var daylight as Daylight = new Daylight(CYCLE_MS);
    var stage as Stage;
    var pip as Pip = new Pip();
    private var mScore as Label;
    private var mPost as Graphics.BufferedBitmap;
    private var mGlass as Graphics.BufferedBitmap;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode };
    private var mWidth as Number;
    private var mHeight as Number;

    var x as Float = START_X;
    var y as Float = START_Y;
    var heading as Float = 0.0;
    private var mSpeed as Float = 0.0;
    private var mOff as Float = 0.0;
    private var mSpin as Float = 0.0;
    private var mWalk as Number = 0;
    private var mTurn as Number = 0;
    private var mGoing as Boolean = false;
    private var mBend as Float = 0.0;
    private var mPipAt as Float = PIP_AHEAD;
    private var mLane as Float = 0.0;
    private var mShy as Float = 0.0;
    private var mSlip as Number = 1;

    var taken as Array<Boolean> = [] as Array<Boolean>;
    var score as Number = 0;
    var touring as Boolean = true;
    private var mStop as Number = 0;
    private var mIdle as Number = 0;

    private var mSwaps as Number = 0;
    private var mFarthest as Float = 0.0;
    private var mLate as Number = 0;
    private var mAims as Number = 0;

    function initialize(width as Number, height as Number) {
        mWidth = width;
        mHeight = height;
        stage = new Stage(width, height, daylight);
        mScore = new Label(width / 2);
        for (var i = 0; i < STARS.size(); i++) { taken.add(false); }
        mPost = copy(Rez.Drawables.LanternPost);
        mGlass = copy(Rez.Drawables.LanternGlass);
        mLook = {:transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_POINT};
        aim(stage.here, nearest(x, y));
        stage.look(heading);
        while (!stage.ready(stage.here)) { stage.build(0); }
    }

    private function copy(id as ResourceId) as Graphics.BufferedBitmap {
        var out = Graphics.createBufferedBitmap({:width => POST_WIDE, :height => POST_TALL, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        out.getDc().drawBitmap(0, 0, WatchUi.loadResource(id) as WatchUi.BitmapResource);
        return out;
    }

    function report() as String {
        var text = "at=" + x.format("%.1f") + "," + y.format("%.1f") + " way=" + Math.toDegrees(heading).format("%d") + " spot=" + stage.here.spot
            + " swaps=" + mSwaps + "/" + mAims + " off=" + mFarthest.format("%.2f") + " late=" + mLate + " stars=" + score;
        mSwaps = 0;
        mFarthest = 0.0;
        mLate = 0;
        mAims = 0;
        return text;
    }

    // The lattice point nearest a place, as row * LATTICE_STRIDE + column, whether or not it is a spot.
    private function nearest(east as Float, north as Float) as Number {
        var tall = SPACING * 0.8660254;
        var low = Math.floor(north / tall).toNumber();
        var best = 0;
        var least = 9.0e9;
        for (var j = low; j <= low + 1; j++) {
            var i = Math.floor(east / SPACING - (j & 1) / 2.0 + 0.5).toNumber();
            var dx = eastOf(i, j) - east;
            var dy = j * tall - north;
            var far = dx * dx + dy * dy;
            if (far < least) {
                least = far;
                best = keyOf(i, j);
            }
        }
        return best;
    }

    private function eastOf(i as Number, j as Number) as Float {
        return ((i + (j & 1) / 2.0) * SPACING).toFloat();
    }

    private function keyOf(i as Number, j as Number) as Number {
        var column = i - WEST_COLUMN;
        var row = j - SOUTH_ROW;
        if (row < 0 || row >= LATTICE.size() || column < 0 || column >= LATTICE_WIDE) { return NOWHERE; }
        return LATTICE[row][column] < 0 ? NOWHERE : row * LATTICE_WIDE + column;
    }

    private function eastAt(key as Number) as Float {
        return eastOf(key % LATTICE_WIDE + WEST_COLUMN, key / LATTICE_WIDE + SOUTH_ROW);
    }

    private function northAt(key as Number) as Float {
        return ((key / LATTICE_WIDE + SOUTH_ROW) * SPACING * 0.8660254).toFloat();
    }

    private function aim(ring as Ring, key as Number) as Void {
        ring.aim(LATTICE[key / LATTICE_WIDE][key % LATTICE_WIDE], eastAt(key), northAt(key));
    }

    private function touch() as Void {
        if (touring) {
            touring = false;
            mGoing = false;
            mBend = 0.0;
        }
        mIdle = 0;
    }

    function pressGo() as Void {
        touch();
        mGoing = !mGoing;
    }

    function pressSide(way as Number) as Void {
        touch();
        mBend += way * PRESS_TURN;
    }

    function hold(walk as Number, turn as Number) as Void {
        touch();
        mGoing = false;
        mBend = 0.0;
        mWalk = walk;
        mTurn = turn;
    }

    function letGo() as Void {
        mWalk = 0;
        mTurn = 0;
    }

    function advance(ms as Number) as Void {
        daylight.advance(ms);
        if (touring) {
            tour();
        } else {
            mIdle = mGoing || mWalk != 0 || mTurn != 0 ? 0 : mIdle + ms;
            if (mIdle > IDLE_MS) { joinTour(); }
        }
        turn(ms);
        walk(ms);
        follow();
        stage.look(heading);
        stage.build(mSpin > 0.05 ? 1 : mSpin < -0.05 ? -1 : 0);
        pip.advance(ms, mSpeed.abs() > 0.4 || mSpin.abs() > 0.5, false, false, 0.0);
    }

    private function turn(ms as Number) as Void {
        var most = mSpeed.abs() > 0.5 ? WALKING_TURN_SPEED : TURN_SPEED;
        var wanted = mTurn * most;
        if (mBend != 0.0) {
            wanted = mBend * 4;
            wanted = wanted > most ? most : wanted < -most ? -most : wanted;
        } else if (mTurn == 0) {
            wanted = mShy;
        }
        mSpin += (wanted - mSpin) * (ms < EASE_MS ? ms / EASE_MS : 1.0);
        var move = mSpin * ms / 1000;
        if (mBend != 0.0) {
            mBend -= move;
            if (mBend.abs() < 0.01) { mBend = 0.0; }
        }
        heading += move;
        heading = heading.toFloat();
        mLane += (mSpin * -0.22 - mLane) * (ms / 260.0);
    }

    private function walk(ms as Number) as Void {
        var room = room(0);
        var blocked = false;
        var wanted = (mGoing ? 1 : mWalk) * WALK_SPEED;
        if (wanted > 0 && room < PIP_STOPS) { wanted = 0.0; }
        if (mOff > TOO_FAR) { wanted *= 0.3; } else if (mSpin.abs() > 0.6) { wanted *= 0.75; }
        mSpeed += (wanted - mSpeed) * (ms < EASE_MS ? ms / EASE_MS : 1.0);
        var far = mSpeed * ms / 1000;
        if (far.abs() > 0.001) {
            var i = 0;
            while (i < SLIPS.size() && !step(SLIPS[i] * mSlip, far)) {
                if (step(SLIPS[i] * -mSlip, far)) {
                    mSlip = -mSlip;
                    break;
                }
                i++;
            }
            blocked = i > 0;
        }
        shy(!touring && (mGoing || mWalk > 0), room < SHY_REACH, blocked);
        var reach = room > PIP_AHEAD ? PIP_AHEAD : room < PIP_CLOSEST ? PIP_CLOSEST : room;
        mPipAt += (reach - mPipAt) * (ms / 160.0);
    }

    private function step(aside as Float, far as Float) as Boolean {
        var part = far * Math.cos(aside);
        var east = (x + Math.sin(heading + aside) * part).toFloat();
        var north = (y + Math.cos(heading + aside) * part).toFloat();
        if (nearest(east, north) == NOWHERE) { return false; }
        x = east;
        y = north;
        return true;
    }

    // Keeps to the side it chose until the way is clear, so it can't swing to and fro in a corner.
    private function shy(walking as Boolean, near as Boolean, blocked as Boolean) as Void {
        if (!walking || !(near || blocked)) {
            mShy = 0.0;
        } else if (mShy == 0.0) {
            mShy = SHY_SPEED * (blocked ? mSlip : room(SHY_WAYS) < room(-SHY_WAYS) ? -1 : 1);
        }
    }

    // How far from the camera Pip can stand, this many of REACH_WAYS to the right of straight ahead.
    private function room(aside as Number) as Float {
        var ring = stage.here;
        var reaches = (ring.book as Array)[BOOK_REACH] as Array<Number>;
        var low = ((Math.floor(heading / FULL_TURN * REACH_WAYS).toNumber() + aside) % REACH_WAYS + REACH_WAYS) % REACH_WAYS;
        var a = reaches[low];
        var b = reaches[(low + 1) % REACH_WAYS];
        var ahead = (x - ring.x) * Math.sin(heading) + (y - ring.y) * Math.cos(heading);
        return ((a < b ? a : b) / REACH_UNITS - ahead - PIP_SHOULDER).toFloat();
    }

    // Picks the spot to build next, and moves on to it once it is ready and nearer.
    private function follow() as Void {
        var here = stage.here;
        var next = stage.next;
        var way = mSpeed > 0.3 ? 1 : mSpeed < -0.3 ? -1 : 0;
        var course = heading + mSpin * LEAD_TURN;
        var aheadX = (x + Math.sin(course) * LEAD * way).toFloat();
        var aheadY = (y + Math.cos(course) * LEAD * way).toFloat();
        var off = distance(here.x, here.y, x, y);
        mOff = off;
        if (off > mFarthest) { mFarthest = off; }
        if (next.spot != NOWHERE && distance(next.x, next.y, x, y) < off) {
            if (stage.ready(next)) {
                stage.swap();
                mSwaps++;
                next = stage.next;
                here = stage.here;
            } else {
                mLate++;
            }
        }
        var key = nearest(aheadX, aheadY);
        if (key == NOWHERE) { key = nearest(x, y); }
        if (key == NOWHERE) { return; }
        var spot = LATTICE[key / LATTICE_WIDE][key % LATTICE_WIDE];
        if (spot == here.spot || spot == next.spot) { return; }
        if (next.spot != NOWHERE && distance(next.x, next.y, aheadX, aheadY) < distance(eastAt(key), northAt(key), aheadX, aheadY) + LOYALTY) { return; }
        aim(next, key);
        mAims++;
    }

    private function distance(ax as Float, ay as Float, bx as Float, by as Float) as Float {
        return Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by)).toFloat();
    }

    private function take(star as Number) as Void {
        taken[star] = true;
        score++;
        pip.sparkle();
        if (!touring && Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(40, 60)] as Array<Attention.VibeProfile>); }
    }

    private function joinTour() as Void {
        touring = true;
        var least = 9.0e9;
        for (var i = 0; i < ROUTE.size(); i++) {
            var far = distance(ROUTE[i][0], ROUTE[i][1], x, y);
            if (far < least) {
                least = far;
                mStop = i;
            }
        }
    }

    private function tour() as Void {
        var stop = ROUTE[mStop];
        if (distance(stop[0], stop[1], x, y) < STOP_REACH) {
            mStop = (mStop + 1) % ROUTE.size();
            stop = ROUTE[mStop];
        }
        var off = Math.atan2(stop[0] - x, stop[1] - y) - heading;
        while (off > Math.PI) { off -= FULL_TURN; }
        while (off < -Math.PI) { off += FULL_TURN; }
        mBend = (off * 0.5).toFloat();
        mGoing = off.abs() < 0.7;
    }

    function draw(dc as Graphics.Dc) as Void {
        var ring = stage.here;
        stage.show(dc, heading, x - ring.x, y - ring.y);
        var front = drawThings(dc, ring.things, true);
        var size = FOCAL / mPipAt;
        pip.draw(dc, mWidth / 2, floorLine(size), size, 0.0, mLane, daylight.light, daylight.ink);
        if (front.size() > 0) { drawThings(dc, front, false); }
        mScore.draw(dc, mWidth / 2, mHeight - 40, touring ? "PRESS START" : score + " / " + taken.size());
    }

    // Where on the screen the floor is at a distance where a metre is this many pixels.
    private function floorLine(size as Float) as Float {
        return mHeight / 2 + PIXEL * (HORIZON - 120 + EYE * size);
    }

    // Lanterns and stars. Those in front of Pip are left for later when `behind`.
    private function drawThings(dc as Graphics.Dc, things as Array<Number>, behind as Boolean) as Array<Number> {
        var front = [] as Array<Number>;
        var s = Math.sin(heading).toFloat();
        var c = Math.cos(heading).toFloat();
        var hereX = x;
        var hereY = y;
        var half = mWidth / 2;
        var lanterns = LANTERNS.size();
        var count = things.size();
        for (var k = 0; k < count; k++) {
            var i = things[k];
            var at = i < lanterns ? LANTERNS[i] : STARS[i - lanterns];
            var dx = at[0] - hereX;
            var dy = at[1] - hereY;
            var ahead = dx * s + dy * c;
            var aside = dx * c - dy * s;
            if (ahead < SEEN_FROM || aside > ahead * SEEN_WIDE || aside < ahead * -SEEN_WIDE) { continue; }
            if (i >= lanterns) {
                if (taken[i - lanterns]) { continue; }
                if ((ahead - mPipAt).abs() < STAR_REACH && aside.abs() < STAR_REACH) {
                    take(i - lanterns);
                    continue;
                }
            }
            if (behind && ahead < mPipAt) {
                front.add(i);
                continue;
            }
            var across = half + PIXEL * FOCAL * Math.atan2(aside, ahead);
            var size = (FOCAL / Math.sqrt(dx * dx + dy * dy)).toFloat();
            var floor = floorLine(size);
            if (i < lanterns) {
                drawLantern(dc, across, floor, PIXEL * size);
            } else {
                pip.drawStar(dc, across, floor - PIXEL * size * STAR_HEIGHT, size * STAR_SIZE, i);
            }
        }
        return front;
    }

    private function drawLantern(dc as Graphics.Dc, across as Numeric, floor as Numeric, metre as Float) as Void {
        var scale = metre * POST_METRES / POST_TALL;
        var left = across - POST_WIDE / 2 * scale;
        var top = floor - POST_TALL * scale;
        if (daylight.hour > LAMPS_ON) {
            dc.setFill(0x28FFD890);
            dc.fillCircle(across, floor - GLASS_HEIGHT * metre, 0.55 * metre);
        }
        mMatrix.setMatrix([scale, 0.0, 0.0, 0.0, scale, 0.0]);
        mLook[:tintColor] = daylight.palette[GLASS_ENTRY] | 0xFF000000;
        dc.drawBitmap2(left, top, mGlass, mLook);
        mLook[:tintColor] = daylight.light;
        dc.drawBitmap2(left, top, mPost, mLook);
    }
}
