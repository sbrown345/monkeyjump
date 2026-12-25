import Toybox.Lang;
import Toybox.Math;

const LAPS = 3;
// The node the start line is painted on.
const LINE_NODE = 4;
const COUNT_MS = 3000;
const LOST_MS = 1300;
const LEAST_BRAKE_MS = 420;
const FEEL_AHEAD = 54;
const LOOK_MS = 110;
// What the driver counts on when judging a braking distance, in metres a second squared.
const SAFE_BRAKING = 6.5;
// The most extra pull for driving cleanly, and how long that takes to earn.
const CLEAN_PULL = 0.22;
const CLEAN_MS = 25000.0;

// How hard the driver is asked to brake, and the seconds before that when each chevron lights.
const ASKED_BRAKING = 4.2;
const WARN_FROM = 2.4;
const WARN_MORE = 1.4;
const WARN_MOST = 0.7;
// Bends that need less slowing than this give no warning, in metres a second.
const WORTH_WARNING = 1.5;

enum { CALM, EASE, BRAKE_NOW }

// The rules: the start, the laps, the places, and who bumps whom.
class Race {
    var track as Track;
    var car as Car;
    var rivals as Array<Rival> = [new Rival(0.88), new Rival(0.82), new Rival(0.76)] as Array<Rival>;
    // Before 0 the cars wait on the grid.
    var ms as Number = -COUNT_MS;
    var lapFrom as Number = 0;
    var lap as Number = 0;
    var laps as Array<Number> = [] as Array<Number>;
    var place as Number = RIVALS + 1;
    var done as Boolean = false;
    var turn as Float = 0.0;
    var braking as Boolean = false;
    // Held on the bottom of the screen.
    var pedal as Boolean = false;
    // The car drives itself forwards until the player takes the throttle.
    var ownGas as Boolean = false;
    var gasHeld as Boolean = false;
    // The car stands until the driver does something after GO, and in a first race so does all else.
    var moving as Boolean = false;
    var allWait as Boolean = false;
    private var mPressed as Boolean = false;
    // The bend that needs the most care: how urgent, which way it goes (-1 or 1) and the speed for it.
    var care as Number = CALM;
    var bendWay as Number = 1;
    var bendSpeed as Float = 0.0;
    // Seconds until it's time to brake for it.
    var brakeIn as Float = 0.0;
    // The least speed in hand at any point ahead.
    var margin as Float = 99.0;
    // From 0 to 1: how long the car has kept to the road without touching anything. Near the quick line it grows faster.
    var clean as Float = 0.0;
    var bumps as Number = 0;
    var rescues as Number = 0;
    // How many rivals are ahead.
    private var mAhead as Number = RIVALS;
    // Whether a rival went by in this step, either way.
    var passed as Boolean = false;
    private var mBrakeFor as Number = 0;
    private var mLostFor as Number = 0;
    private var mLookIn as Number = 0;
    private var mOdd as Boolean = false;

    function initialize(track_ as Track) {
        track = track_;
        car = new Car(track_);
        rivals[0].put(LINE_NODE - 2, -2.0);
        rivals[1].put(LINE_NODE - 4, 2.0);
        rivals[2].put(LINE_NODE - 6, -2.0);
        car.put(LINE_NODE - 8, 2.0);
    }

    // One press brakes until the car is slow enough, because the watch doesn't tell when a DOWN held for long is let go.
    function brake() as Void {
        mPressed = true;
        mBrakeFor = 0;
        if (ms >= 0) { moving = true; }
    }

    function start() as Void {
        mPressed = false;
        ownGas = false;
        if (ms >= 0) { moving = true; }
    }

    function gas(held as Boolean) as Void {
        gasHeld = held;
        if (!held) { return; }
        ownGas = true;
        mPressed = false;
        if (ms >= 0) { moving = true; }
    }

    function letGo() as Void {
        turn = 0.0;
        pedal = false;
        gasHeld = false;
        mPressed = false;
    }

    function step(dt as Number) as Void {
        var before = ms;
        ms += dt;
        if (ms < 0) { return; }
        if (turn != 0.0 || pedal || gasHeld) { moving = true; }
        if (!moving && allWait) {
            ms = 0;
            return;
        }
        if (before < 0) { lapFrom = 0; }
        if (mPressed) {
            mBrakeFor += dt;
            if (mBrakeFor > LEAST_BRAKE_MS && margin > 2.5) { mPressed = false; }
        }
        braking = pedal || mPressed;
        var c = car;
        var driven = moving && !braking && !done && (gasHeld || !ownGas);
        c.drive(dt, turn, driven ? 1.0 + CLEAN_PULL * clean : 0.0, braking ? 1.0 : done ? 0.25 : 0.0);
        meet(dt / 1000.0);
        rescue(dt, driven);
        var total = c.total;
        var now = total - LINE_NODE < 0 ? 0 : (total - LINE_NODE) / NODES + 1;
        var was = lap;
        if (now > was) {
            if (was > 0) { laps.add(ms - lapFrom); }
            lapFrom = ms;
            lap = now;
            if (now > LAPS) { done = true; }
        }
        if (!done) { place = 1 + mAhead; }
    }

    // Judges the driving and the bend ahead, which changes slowly.
    function think(dt as Number) as Void {
        if (ms < 0 || (!moving && allWait)) { return; }
        mLookIn -= dt;
        if (mLookIn <= 0) {
            look();
            mLookIn = LOOK_MS;
        }
        reward(dt);
    }

    private function reward(dt as Number) as Void {
        var c = car;
        if (c.onGrass || c.hit > 1.5) {
            clean -= dt / 1500.0;
            if (clean < 0) { clean = 0.0; }
            return;
        }
        clean += dt / CLEAN_MS * ((c.across - track.line[c.node]).abs() < 1.6 ? 1.4 : 0.7);
        if (clean > 1) { clean = 1.0; }
    }

    // Finds the bend ahead that leaves the least time before braking.
    private function look() as Void {
        var pace = track.pace;
        var v = car.speed;
        var at = car.node;
        var least = 99.0;
        var most = (least + v) * (least + v);
        var spare = 999.0;
        var tight = 0;
        for (var k = 1; k < FEEL_AHEAD; k += 4) {
            var limit = pace[(at + k) % NODES];
            var far = NODE_STEP * (k - 1);
            var squared = limit * limit;
            var reach = squared + 2 * SAFE_BRAKING * far;
            if (reach < most) {
                least = Math.sqrt(reach).toFloat() - v;
                most = (least + v) * (least + v);
            }
            if (limit < v - WORTH_WARNING) {
                var room = far - (v * v - squared) / (2 * ASKED_BRAKING);
                if (room < spare) {
                    spare = room;
                    tight = k;
                }
            }
        }
        margin = least;
        care = CALM;
        if (tight == 0) { return; }
        brakeIn = spare / v;
        if (brakeIn > WARN_FROM) { return; }
        care = brakeIn < 0 || least < 0.5 ? BRAKE_NOW : EASE;
        var node = (at + tight) % NODES;
        bendSpeed = pace[node];
        bendWay = track.bends[node] < 0 ? -1 : 1;
    }

    private function meet(dt as Float) as Void {
        var c = car;
        var t = track;
        var here = c.total + c.past;
        var ahead = 0;
        var all = rivals;
        var near = all[0];
        var spot0 = near.total + near.past;
        near = all[1];
        var spot1 = near.total + near.past;
        near = all[2];
        var spot2 = near.total + near.past;
        var odd = !mOdd;
        mOdd = odd;
        // Eases over the same time whatever the frame takes.
        var part = dt * 4.11;
        part = part / (1 + part / 2);
        var back = dt * 0.44;
        for (var i = 0; i < RIVALS; i++) {
            var r = all[i];
            var spot = i == 0 ? spot0 : i == 1 ? spot1 : spot2;
            var gap = spot - here;
            // One that is out of sight moves every other frame, twice as far.
            var step = dt;
            if (gap > OUT_OF_SIGHT || gap < -OUT_OF_SIGHT) {
                if (((i & 1) == 0) == odd) {
                    r.owed += dt;
                    if (gap > 0) { ahead++; }
                    continue;
                }
                step += r.owed;
                r.owed = 0.0;
            } else if (r.owed != 0.0) {
                step += r.owed;
                r.owed = 0.0;
            }
            spot = r.drive(step, t, here);
            if (i == 0) { spot0 = spot; } else if (i == 1) { spot1 = spot; } else { spot2 = spot; }
            if (spot > here) { ahead++; }
            // Move out for a slower car ahead, whoever it is.
            var out = 0.0;
            var sight = spot + 13 / NODE_STEP;
            for (var k = RIVALS; k >= 0; k--) {
                gap = k == RIVALS ? here : k == 0 ? spot0 : k == 1 ? spot1 : spot2;
                if (gap < spot || gap > sight || k == i) { continue; }
                gap = (gap - spot) * NODE_STEP;
                var side = k == RIVALS ? c.across : all[k].across;
                if ((side - r.across).abs() < 2.3) {
                    out = (side > 0 ? side - 2.7 : side + 2.7) - t.line[r.node];
                    if (gap < CAR_LONG + 1.5) {
                        var pace = k == RIVALS ? c.speed : all[k].speed;
                        if (r.speed > pace) { r.speed = pace; }
                    }
                }
            }
            var aside = r.aside;
            if (out != aside) { r.aside = aside + (out - aside) * (out == 0.0 ? back : part); }
            gap = spot - here;
            if (gap < CAR_LONG / NODE_STEP && gap > -CAR_LONG / NODE_STEP) { bump(r, gap * NODE_STEP); }
        }
        passed = ahead != mAhead;
        mAhead = ahead;
    }

    // `gap` is how many metres ahead of the player the rival is.
    private function bump(r as Rival, gap as Float) as Void {
        var c = car;
        var side = r.across - c.across;
        if (side.abs() >= CAR_WIDE) { return; }
        bumps++;
        if (gap.abs() > CAR_LONG * 0.72) {
            var closing = gap > 0 ? c.speed - r.speed : r.speed - c.speed;
            if (closing > 0) {
                if (closing > c.hit) { c.hit = closing; }
                if (gap > 0) {
                    c.speed -= closing * 0.8;
                    r.speed += closing * 0.4;
                } else {
                    r.speed -= closing;
                    c.speed += closing * 0.3;
                }
            }
        } else {
            var way = side < 0 ? -1.0 : 1.0;
            var much = CAR_WIDE - side.abs();
            r.across += way * much * 0.7;
            var push = way * much * 0.3;
            c.x -= push * track.acrossX[c.node];
            c.y -= push * track.acrossY[c.node];
            c.slide -= way * 0.25;
            if (c.hit < 1.6) { c.hit = 1.6; }
        }
    }

    // Puts a car back on the road that faces the wrong way or has stopped.
    private function rescue(dt as Number, driven as Boolean) as Void {
        var c = car;
        if (!done && (c.astray() > 1.75 || c.speed < 1.5 && driven)) {
            mLostFor += dt;
        } else {
            mLostFor = 0;
        }
        if (mLostFor > LOST_MS) {
            var total = c.total;
            c.put(total, 0.0);
            c.total = total;
            mLostFor = 0;
            rescues++;
        }
    }

    function lapMs() as Number {
        return lap == 0 ? 0 : ms - lapFrom;
    }
}

// Drives with what a player has: a finger on one side or the other, and the brake.
class Bot {
    function advance(race as Race) as Void {
        var car = race.car;
        var ahead = (car.node + 3 + (car.speed * 0.15).toNumber()) % NODES;
        var track = race.track;
        var aim = track.line[ahead];
        // Leaves room for a car alongside or just ahead.
        for (var i = 0; i < RIVALS; i++) {
            var r = race.rivals[i];
            var gap = (r.place() - car.total - car.past) * NODE_STEP;
            if (gap > -5 && gap < 20 && (r.across - car.across).abs() < 2.6) { aim = r.across > 0 ? r.across - 3.2 : r.across + 3.2; }
        }
        aim = aim > 2.8 ? 2.8 : aim < -2.8 ? -2.8 : aim;
        var off = Math.atan2(track.xs[ahead] + aim * track.acrossX[ahead] - car.x, track.ys[ahead] + aim * track.acrossY[ahead] - car.y).toFloat() - car.heading;
        off -= Math.floor(off / TURN + 0.5).toFloat() * TURN;
        race.moving = true;
        race.turn = off > 0.025 ? 1.0 : off < -0.025 ? -1.0 : 0.0;
        if (race.margin < 0.8 && !race.braking) { race.brake(); }
    }
}
