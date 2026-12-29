import Toybox.Lang;
import Toybox.Math;

const GRAVITY = 9.81;
// Metres a second at which the wings can only just carry the plane.
const STALL_SPEED = 21.0;
const FLAPS_LIFT = 1.35;
const POWER_STEPS = 5;
const CRUISE = 3;
const LANDING_POWER = 1;
const GLIDE = 3.0;
const FULL_PULL = 6.5;
const NO_PULL_SPEED = 110.0;
const DRAG = 0.00068;
const LIFT_DRAG = 560.0;
const FLAPS_DRAG = 0.0006;
const MOST_BANK = 1.0;
const MOST_LOAD = 3.2;
const STEEPEST = 0.66;
const GEAR = 1.15;
const STALL_ANGLE = 0.26;
const CEILING = 1000.0;
const EDGE = 330.0;
const WAY_ROUND = 6.2831853;

enum { ON_GROUND, IN_AIR, CRASHED }
enum { HIT_GROUND, HIT_WATER, HIT_BRIDGE, HIT_TREES }

// The plane: a point with lift, drag, weight and pull, and wings that lean. Metres, seconds and radians.
class Flight {
    var x as Float = 0.0;
    var y as Float = 0.0;
    var h as Float = 0.0;
    var speed as Float = 0.0;
    // Which way it goes: from north to the right, and above level.
    var heading as Float = 0.0;
    var climb as Float = 0.0;
    var bank as Float = 0.0;
    // Between the wings and the air, and how many times its weight they carry.
    var angle as Float = 0.05;
    var load as Float = 1.0;
    var power as Number = 0;
    var flaps as Boolean = false;
    var state as Number = ON_GROUND;
    var stalled as Boolean = false;
    var warned as Boolean = false;
    // What the player holds: -1, 0 or 1 for left and right, and for dive and climb.
    var turn as Number = 0;
    var pull as Number = 0;
    var above as Float = 0.0;
    var ground as Float = 0.0;
    var lift as Float = 0.0;
    var turnedBack as Boolean = false;
    // The last meeting with the ground: metres a second downwards, and what it hit.
    var sink as Float = 0.0;
    var touched as Boolean = false;
    var hit as Number = HIT_GROUND;
    var seconds as Float = 0.0;
    private var mRollRate as Float = 0.0;
    // The height kept while no finger is down, or below 0 while the nose still settles.
    private var mKeep as Float = -1.0;
    private var mStallFor as Float = 0.0;
    private var mWing as Float = 1.0;
    private var mLand as Land;
    private var mAirTurn as Number = 0;
    private var mAir as Float = 0.0;

    function initialize(land as Land) {
        mLand = land;
    }

    function stand() as Void {
        x = RUNWAY_X - RUNWAY_HALF * 0.78 * Math.sin(RUNWAY_WAY).toFloat();
        y = RUNWAY_Y - RUNWAY_HALF * 0.78 * Math.cos(RUNWAY_WAY).toFloat();
        heading = RUNWAY_WAY;
        h = GEAR;
        speed = 0.0;
        settle(ON_GROUND);
        power = 0;
    }

    function fly(at as Array<Float>, way as Float) as Void {
        x = at[0];
        y = at[1];
        h = at[2];
        heading = way;
        speed = 46.0;
        settle(IN_AIR);
        power = CRUISE;
        mKeep = h;
    }

    private function settle(to as Number) as Void {
        state = to;
        climb = 0.0;
        bank = 0.0;
        angle = 0.05;
        load = 1.0;
        flaps = false;
        stalled = false;
        warned = false;
        touched = false;
        turnedBack = false;
        turn = 0;
        pull = 0;
        mRollRate = 0.0;
        mKeep = -1.0;
        mStallFor = 0.0;
        mAir = 0.0;
        lift = 0.0;
        ground = mLand.height(x, y);
        above = h - ground;
    }

    // START: full power for take-off, or slow and with flaps for landing, and back.
    function setUp() as Void {
        if (state == ON_GROUND) {
            power = POWER_STEPS;
            flaps = true;
        } else if (flaps && power <= LANDING_POWER) {
            power = POWER_STEPS;
            flaps = false;
        } else {
            power = LANDING_POWER;
            flaps = true;
        }
    }

    function throttle(by as Number) as Void {
        power += by;
        if (power < 0) { power = 0; }
        if (power > POWER_STEPS) { power = POWER_STEPS; }
    }

    function step(dt as Float) as Void {
        seconds += dt;
        touched = false;
        if (state == ON_GROUND) {
            roll(dt);
        } else if (state == IN_AIR) {
            air(dt);
        }
    }

    private function thrust(v as Float) as Float {
        return FULL_PULL * Math.pow(power / POWER_STEPS.toFloat(), 1.3).toFloat() * (1 - v / NO_PULL_SPEED);
    }

    private function roll(dt as Float) as Void {
        var v = speed;
        var land = mLand;
        var smooth = land.onRunway(x, y);
        var slow = (smooth ? 0.25 : 0.9) + (power == 0 ? 3.6 : 0.0) + DRAG * v * v;
        v += (thrust(v) - slow) * dt;
        if (v < 0) { v = 0.0; }
        var way = heading;
        if (turn != 0) {
            way += turn * dt * 0.5 * (v < 8 ? v / 8 : 1.0);
        } else if (smooth && v > 2) {
            way += straight(way) * dt * 1.2;
        }
        var s = Math.sin(way).toFloat();
        var c = Math.cos(way).toFloat();
        x += s * v * dt;
        y += c * v * dt;
        heading = way;
        speed = v;
        ground = land.height(x, y);
        h = ground + GEAR;
        above = GEAR;
        climb = 0.0;
        bank += (0 - bank) * (dt * 5 > 1 ? 1.0 : dt * 5);
        var rise = land.height(x + 16 * s, y + 16 * c) - ground;
        if (rise > 5 || land.wet(x, y)) {
            crash(rise > 5 ? HIT_GROUND : (ground < 3 ? HIT_WATER : HIT_TREES));
            return;
        }
        angle = pull > 0 && v > 15 ? 0.14 : 0.03;
        if (v > STALL_SPEED * (pull > 0 ? 1.12 : 1.3) && pull >= 0) {
            state = IN_AIR;
            climb = 0.05;
            h += 0.2;
            // Climbs away by itself to a height from which there is time to look round.
            mKeep = ground + 60;
        }
    }

    private function straight(way as Float) as Float {
        var s = Math.sin(RUNWAY_WAY).toFloat();
        var c = Math.cos(RUNWAY_WAY).toFloat();
        var along = Math.cos(way - RUNWAY_WAY) > 0 ? 1 : -1;
        var across = ((x - RUNWAY_X) * c - (y - RUNWAY_Y) * s) * along;
        var want = RUNWAY_WAY + (along < 0 ? WAY_ROUND / 2 : 0.0) - (across > 12 ? 0.3 : across < -12 ? -0.3 : across * 0.025);
        return wrapped(want - way);
    }

    private function air(dt as Float) as Void {
        var land = mLand;
        var v = speed;
        var up = climb;
        var lean = bank;
        var held = pull;
        var most = v / STALL_SPEED;
        most *= most;
        if (flaps) { most *= FLAPS_LIFT; }
        breeze(v);
        var wind = mAir;

        var room = 1.0 / (most * 0.78);
        room = room > 0.94 ? 0.35 : Math.acos(room).toFloat();
        var want = turn * (room < MOST_BANK ? room : MOST_BANK);
        // Flaps go up by themselves once the plane is away.
        if (flaps && v > 34 && power > LANDING_POWER) { flaps = false; }
        back();
        if (turnedBack) { want = turn == 0 || wrapped(homeward() - heading).abs() > 0.5 ? (wrapped(homeward() - heading) > 0 ? 0.7 : -0.7) : want; }
        var gust = 0.025 * Math.sin(seconds * 1.7).toFloat() * Math.sin(seconds * 0.61).toFloat() * (1 + lift.abs());
        var rate = (want + gust - lean) * (turn == 0 ? 3.0 : 3.4);
        if (rate > 1.9) { rate = 1.9; }
        if (rate < -1.9) { rate = -1.9; }
        if (stalled) { rate = mWing * 1.1 + rate * 0.25; }
        var part = dt * 11;
        mRollRate += (rate - mRollRate) * (part > 1 ? 1.0 : part);
        lean += mRollRate * dt;

        var cosBank = Math.cos(lean).toFloat();
        var cosUp = Math.cos(up).toFloat();
        var steady = cosUp / (cosBank < 0.5 ? 0.5 : cosBank);
        var asked;
        if (held != 0) {
            mKeep = -1.0;
            asked = steady + (held > 0 ? 1.25 : -1.35);
            var left = held > 0 ? STEEPEST - up : STEEPEST + up;
            if (left < 0.25) { asked = steady + (held > 0 ? 1.25 : -1.35) * left * 4; }
        } else {
            if (flaps && power <= LANDING_POWER) { mKeep -= GLIDE * dt; }
            asked = steady + v / GRAVITY * cruise(v, up, wind) / cosBank;
            // Nobody holds the stick, so it doesn't pull the wings past their limit.
            if (asked > most * 0.8) { asked = most * 0.8; }
        }
        if (asked > MOST_LOAD) { asked = MOST_LOAD; }
        if (asked < -1.2) { asked = -1.2; }
        warned = asked > most * 0.86 || (held > 0 && v < STALL_SPEED * 1.18);
        if (stalled) {
            mStallFor += dt;
            asked = most * 0.45;
            up -= dt * (up > -0.45 ? 0.55 : 0.0);
            if (mStallFor > 0.9 && v > STALL_SPEED * (flaps ? 1.0 : 1.12)) {
                stalled = false;
                mStallFor = 0.0;
            }
        } else if (asked > most) {
            asked = most;
            mStallFor += dt;
            if (mStallFor > 0.35) {
                stalled = true;
                mStallFor = 0.0;
                mWing = lean > 0.1 ? 1.0 : lean < -0.1 ? -1.0 : (seconds * 10).toNumber() % 2 == 0 ? 1.0 : -1.0;
            }
        } else {
            mStallFor = 0.0;
        }
        part = dt * 9;
        load += (asked - load) * (part > 1 ? 1.0 : part);
        var carried = load;

        up += GRAVITY / v * (carried * cosBank - cosUp) * dt;
        // With no finger down the wings come level without turning the plane much further.
        heading += GRAVITY / v * carried * Math.sin(lean).toFloat() / cosUp * dt * (turn == 0 && !turnedBack ? 0.3 : 1.0);
        var near = above < 9 ? 0.45 : 1.0;
        v += (thrust(v) - (DRAG + (flaps ? FLAPS_DRAG : 0.0)) * v * v - LIFT_DRAG * near * carried * carried / (v * v) * (stalled ? 2.0 : 1.0) - GRAVITY * Math.sin(up)).toFloat() * dt;
        if (v < 12) { v = 12.0; }
        var want_ = STALL_ANGLE * carried / (most > 0.3 ? most : 0.3) - (flaps ? 0.03 : 0.0);
        angle += ((stalled ? 0.3 : want_) - angle) * (part > 1 ? 1.0 : part);

        heading = wrapped(heading);
        var s = Math.sin(heading).toFloat();
        var c = Math.cos(heading).toFloat();
        var flat = v * Math.cos(up).toFloat() * dt;
        x += s * flat;
        y += c * flat;
        var rising = v * Math.sin(up).toFloat() + wind;
        h += rising * dt;
        if (h > CEILING) { h = CEILING; }
        var was = ground;
        ground = land.height(x, y);
        above = h - ground;
        speed = v;
        climb = up;
        bank = lean;
        if (above < GEAR) { meet(rising - (ground - was) / dt, s, c); }
    }

    // Radians a second the nose should turn to settle and then to keep its height, without running out of speed.
    private function cruise(v as Float, up as Float, wind as Float) as Float {
        var want = -wind / v;
        var keep = mKeep;
        if (keep < 0) {
            if (up.abs() < 0.03) { mKeep = h; }
        } else {
            want += (keep - h) * 0.012;
            if (want > 0.2) { want = 0.2; }
            if (want < -0.2) { want = -0.2; }
        }
        var least = STALL_SPEED * (flaps ? 1.22 : 1.38);
        var spare = (v - least) * 0.05;
        if (spare < want) {
            want = spare < -0.14 ? -0.14 : spare;
            if (spare < 0 && keep > h) { mKeep = h; }
        }
        // Air squeezed under the wings flattens the last metres of a glide.
        if (above < 9 && want < -0.03 && mKeep < h) {
            var soft = -0.028 - (above - GEAR) * 0.012;
            if (want < soft) { want = soft; }
        }
        return (want - up) * 2.6;
    }

    // Wind from the south-west rises where it meets a slope, and the sun lifts air over two warm places.
    private function breeze(v as Float) as Void {
        mAirTurn++;
        if (mAirTurn % 4 == 0) {
            var land = mLand;
            var rise = (land.height(x + 40, y + 28) - land.height(x - 24, y - 17)) / 78;
            var made = rise * 7 * (above > 300 ? 0.0 : 1 - above / 300);
            for (var i = 0; i < WARM.size(); i += 2) {
                var dx = x - WARM[i];
                var dy = y - WARM[i + 1];
                var far = 1 - (dx * dx + dy * dy) / (WARM_WIDE * WARM_WIDE);
                if (far > 0 && above > 20) { made += 4.5 * far; }
            }
            if (made > 5) { made = 5.0; }
            if (made < -2.5) { made = -2.5; }
            lift = made;
        }
        mAir += (lift - mAir) * 0.08;
    }

    private function back() as Void {
        var out = x < EDGE || y < EDGE || x > WORLD - EDGE || y > WORLD - EDGE;
        if (out && wrapped(homeward() - heading).abs() > 1.2) {
            turnedBack = true;
        } else if (turnedBack && (!out || wrapped(homeward() - heading).abs() < 0.3)) {
            turnedBack = false;
        }
    }

    private function homeward() as Float {
        return Math.atan2(WORLD / 2 - x, WORLD / 2 - y).toFloat();
    }

    private function meet(rising as Float, s as Float, c as Float) as Void {
        var land = mLand;
        sink = rising < 0 ? -rising : 0.0;
        h = ground + GEAR;
        above = GEAR;
        touched = true;
        var rise = land.height(x + 16 * s, y + 16 * c) - ground;
        if (land.wet(x, y)) {
            crash(ground < 3 ? HIT_WATER : HIT_TREES);
        } else if (sink > 5.5 || bank.abs() > 0.6 || rise > 3 || rise < -5 || climb < -0.3) {
            crash(HIT_GROUND);
        } else {
            state = ON_GROUND;
            climb = 0.0;
            load = 1.0;
            if (power <= LANDING_POWER) { power = 0; }
            stalled = false;
            warned = false;
        }
    }

    function crash(into as Number) as Void {
        state = CRASHED;
        hit = into;
        stalled = false;
        warned = false;
    }
}

function wrapped(a as Float) as Float {
    return a - Math.floor(a / WAY_ROUND + 0.5).toFloat() * WAY_ROUND;
}
