import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

// Squares a second, and how many squares it takes to get there.
const RIDE_SPEED = 2.6;
const RIDE_SLOWEST = 0.7;
const RIDE_GATHERS = 1.6;
// How many squares of a ride go by until the view is tipped all the way, and back again before its end.
const TIPS_WITHIN = 1.4;
const LEVELS_WITHIN = 1.8;
const TIP_MS = 550.0;
const HAND_HINT = "START: ZIP LINE";
// How high over the rider's feet the cable runs.
const CABLE_UP = 1.15;
const CABLE = 0x8A8A94;
const POST_PIXELS = 4;
const CABLE_NEAREST = 0.25;
const LAMP_DROPS_AFTER = 0.9;
const LAMP_PULL = 8.0;
// To the side, for each square ahead, so that the gun doesn't hide it.
const LAMP_ASIDE = 0.3;
const LAMP_AHEAD = 1.5;
// How far down the screen the falling lamp ends up, in halves of it. Straight down it would soon be out of the view.
const LAMP_DOWN = 0.85;
const LAMP_FADES_FROM = 5.0;
const LAMP_GONE = 15.0;

// What a script is told of.
enum { A_KILL, A_BREAK, A_PICKUP, A_LANDING, AN_ARRIVAL }

// What a level does by itself: tips the view at some places, and takes the player down a zip line.
class Script {
    // How far down the middle of the view goes for each square ahead.
    var tip as Float = 0.0;
    var rides as Boolean = false;
    var launchAside as Float = LAUNCH_ASIDE;
    // As in the level file: the first square and the last, then the heights over each.
    var wire as Array<Float>;
    var lampZ as Float = 0.0;
    var train as Train?;
    private var mTips as Array<Array<Float> >;
    protected var mNow as Array<Float>?;
    private var mSince as Number = 0;
    protected var mGone as Float = 0.0;
    protected var mLong as Number;
    private var mX as Float = 0.0;
    private var mY as Float = 0.0;
    private var mOffX as Float = 0.0;
    private var mOffY as Float = 0.0;
    private var mFell as Float = -1.0;
    private var mFalls as Float = 0.0;

    function initialize(level as Level) {
        wire = level.wire;
        mLong = wire.size() - WIRE_HEAD - 1;
        mTips = level.tips.slice(0, level.tips.size());
        if (level.track.size() > 0) { train = new Train(level.track); }
        level.train = train;
        if (mLong > 0) {
            mX = (wire[2] - wire[0]).toFloat() / mLong;
            mY = (wire[3] - wire[1]).toFloat() / mLong;
        }
    }

    // Something has happened: the group of what was killed, the number of a broken door or the kind of what was picked up.
    function notice(what as Number, which as Number, world as World) as Void {}

    // How bright the lamps may come to be, for the view to get ready for.
    function brights() as Array<Float> {
        return [] as Array<Float>;
    }

    // How much of the light is left once a trap has put the lamps out.
    function dark() as Float {
        return DARK_PART;
    }

    // What an app's own weapons, those after LAUNCHER, do. Returns how many ms the one in hand takes to be ready again.
    function shoot(world as World) as Number {
        return 0;
    }

    // Whether the app does what one of the engine's own weapons does.
    function owns(weapon as Number) as Boolean {
        return false;
    }

    function hasLoads(weapon as Number, world as World) as Boolean {
        return true;
    }

    // Whether the player can go on into a wall at some place.
    function opens(world as World, x as Float, y as Float) as Boolean {
        return false;
    }

    // Whether a rocket that a wall stops has gone on elsewhere.
    function passes(r as Rocket) as Boolean {
        return false;
    }

    function shine(lights as Lights, world as World) as Void {}

    // Where whatever it draws by itself among the walls is, each its x, y and height.
    // Draws a rocket the app's own way, or returns false for the engine's picture of one.
    function rocket(dc as Graphics.Dc, walls as Walls, lights as Lights, r as Rocket) as Boolean {
        return false;
    }

    function extras() as Array<Array<Float> > {
        return [] as Array<Array<Float> >;
    }

    function show(dc as Graphics.Dc, walls as Walls, lights as Lights, i as Number) as Void {}

    // For one of `extras` that is a wall and not for `show`: what `Walls.stand` tells of it, its place in the level's parts, its tint, how high its foot is and how many times as tall as its picture it is.
    function panel(walls as Walls, lights as Lights, i as Number) as Array<Numeric>? {
        return null;
    }

    // START would do something here other than shoot.
    function offer(world as World, hint as String) as Void {
        if (world.saysFor <= 0) { world.say(hint); }
    }

    protected function smooth(part as Float) as Float {
        return part <= 0 ? 0.0 : part >= 1 ? 1.0 : part * part * (3 - 2 * part);
    }

    function advance(step as Number, world as World) as Void {
        if (train != null) { (train as Train).advance(step / 1000.0, world); }
        if (rides) {
            carry(step / 1000.0, world);
            return;
        }
        var now = mNow;
        if (now != null) {
            mSince += step;
            var left = now[5] + 2 * TIP_MS - mSince;
            tip = now[4] * smooth((mSince < left ? mSince : left) / TIP_MS);
            if (left <= 0) { mNow = null; }
            return;
        }
        for (var i = 0; i < mTips.size(); i++) {
            var at = mTips[i];
            if (world.x < at[0] || world.y < at[1] || world.x >= at[2] || world.y >= at[3]) { continue; }
            mNow = at;
            mSince = 0;
            mTips.remove(at);
            return;
        }
        if (waits(world)) { offer(world, HAND_HINT); }
    }

    // Whether the player stands where the zip line starts.
    function waits(world as World) as Boolean {
        return !rides && mLong > 0 && world.x.toNumber() == wire[0] && world.y.toNumber() == wire[1];
    }

    function grab(world as World) as Boolean {
        if (train != null && (train as Train).waits(world)) {
            (train as Train).go(world);
            return true;
        }
        if (!waits(world)) { return false; }
        rides = true;
        mOffX = world.x - wire[0] - 0.5;
        mOffY = world.y - wire[1] - 0.5;
        mGone = 0.0;
        mFell = -1.0;
        mNow = null;
        world.halt();
        world.saysFor = 0;
        world.sound(CUE_SWAP);
        return true;
    }

    private function carry(t as Float, world as World) as Void {
        var long = mLong;
        var gone = mGone;
        gone += (RIDE_SLOWEST + (RIDE_SPEED - RIDE_SLOWEST) * smooth(gone / RIDE_GATHERS)) * t;
        if (gone >= long) { gone = long.toFloat(); }
        mGone = gone;
        // From wherever the player took hold.
        var left = 1 - t * 5;
        if (left < 0) { left = 0.0; }
        mOffX *= left;
        mOffY *= left;
        world.x = wire[0] + 0.5 + mX * gone + mOffX;
        world.y = wire[1] + 0.5 + mY * gone + mOffY;
        world.z = height(gone);
        var down = smooth(gone / TIPS_WITHIN);
        var up = smooth((long - gone) / LEVELS_WITHIN);
        tip = STEEPEST_TIP * (down < up ? down : up);
        if (mFell >= 0) {
            mFalls += 2 * LAMP_PULL * t;
            mFell += mFalls * t;
            lampZ = world.z + 1 - mFell;
        } else if (gone > LAMP_DROPS_AFTER) {
            mFell = 0.0;
            mFalls = 0.0;
            lampZ = world.z + 1;
            world.sound(CUE_EMPTY);
        }
        if (gone >= long) {
            rides = false;
            tip = 0.0;
            mFell = -1.0;
            notice(A_LANDING, 0, world);
        }
    }

    private function height(gone as Float) as Float {
        var i = gone.toNumber();
        if (i >= mLong) { return wire[WIRE_HEAD + mLong].toFloat(); }
        return (wire[WIRE_HEAD + i] + (wire[WIRE_HEAD + i + 1] - wire[WIRE_HEAD + i]) * (gone - i)).toFloat();
    }

    // How high the feet are of whoever is at a place over the pit, or null if the ride doesn't go there.
    function over(x as Float, y as Float) as Float? {
        if (mLong <= 0) { return null; }
        var gone = mX != 0 ? (x - wire[0] - 0.5) * mX : (y - wire[1] - 0.5) * mY;
        if (gone < 0.5 || gone > mLong - 0.5 || (mX != 0 ? y.toNumber() != wire[1] : x.toNumber() != wire[0])) { return null; }
        return height(gone);
    }

    // The cable goes in two pieces, each drawn with what stands in its first square.
    function pieces() as Number {
        return mLong > 0 ? 2 : 0;
    }

    function cellOf(piece as Number) as Number {
        var from = piece == 0 ? 0 : mLong / 2;
        return ((wire[1] + mY * from) * LEVEL_WIDE + wire[0] + mX * from).toNumber();
    }

    function cable(dc as Graphics.Dc, walls as Walls, piece as Number) as Void {
        var heights = wire;
        var long = mLong;
        var from = piece == 0 ? 0 : long / 2;
        var to = piece == 0 ? long / 2 : long;
        var s = walls.sin;
        var c = walls.cos;
        var eye = walls.eye - CABLE_UP;
        var wayX = mX;
        var wayY = mY;
        var dx = heights[0] + 0.5 + wayX * from - walls.x;
        var dy = heights[1] + 0.5 + wayY * from - walls.y;
        var z0 = dx * s + dy * c;
        var x0 = dx * c - dy * s;
        var z1 = z0 + (wayX * s + wayY * c) * (to - from);
        if (z0 < CABLE_NEAREST && z1 < CABLE_NEAREST) { return; }
        var x1 = x0 + (wayX * c - wayY * s) * (to - from);
        var h0 = eye - heights[WIRE_HEAD + from];
        var h1 = eye - heights[WIRE_HEAD + to];
        dc.setColor(CABLE, Graphics.COLOR_TRANSPARENT);
        if (piece == 0) {
            post(dc, walls, x0, z0, h0);
        } else {
            post(dc, walls, x1, z1, h1);
        }
        if (z0 < CABLE_NEAREST) {
            var part = (CABLE_NEAREST - z0) / (z1 - z0);
            x0 += (x1 - x0) * part;
            h0 += (h1 - h0) * part;
            z0 = CABLE_NEAREST;
        } else if (z1 < CABLE_NEAREST) {
            var part = (CABLE_NEAREST - z1) / (z0 - z1);
            x1 += (x0 - x1) * part;
            h1 += (h0 - h1) * part;
            z1 = CABLE_NEAREST;
        }
        var middle = walls.middle;
        var horizon = walls.horizon;
        z0 = walls.focal / z0;
        z1 = walls.focal / z1;
        dc.setPenWidth(2);
        dc.drawLine(middle + x0 * z0, horizon + h0 * z0, middle + x1 * z1, horizon + h1 * z1);
        dc.setPenWidth(1);
    }

    private function post(dc as Graphics.Dc, walls as Walls, x as Float, z as Float, top as Float) as Void {
        if (z < NEAREST_THING) { return; }
        var scale = walls.focal / z;
        var wide = POST_PIXELS / z;
        dc.fillRectangle(walls.middle + x * scale - wide / 2, walls.horizon + top * scale, wide + 1, CABLE_UP * scale);
    }

    // Where the falling lamp is: x, y, how high, and how much of its light is left. Null if there is none.
    function lamp(world as World) as Array<Float>? {
        var fell = mFell;
        if (fell < 0 || fell > LAMP_GONE) { return null; }
        var ahead = LAMP_AHEAD + fell / LAMP_DOWN;
        var left = fell < LAMP_FADES_FROM ? 1.0 : (LAMP_GONE - fell) / (LAMP_GONE - LAMP_FADES_FROM);
        return [world.x + mX * ahead + mY * ahead * LAMP_ASIDE, world.y + mY * ahead - mX * ahead * LAMP_ASIDE, lampZ, left] as Array<Float>;
    }
}
