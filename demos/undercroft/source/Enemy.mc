import Toybox.Lang;
import Toybox.Math;

const LISTENER = 0;
const WATCHER = 1;
enum { MOOD_REST, MOOD_ROAM, MOOD_GO, MOOD_CHASE, MOOD_SEARCH, MOOD_LUNGE, MOOD_STARE, MOOD_LEAVE }

// How well each kind hears, against how far a noise carries, and how far off it sees a light.
const EARS = [1.35, 0.6] as Array<Float>;
const EYES = [0.0, 8.0] as Array<Float>;
const SEES_SHOWN = 5.0;
const SEES_IN_DARK = 1.1;
// Milliseconds a square, by mood.
const PACE = [1500, 1500, 880, 660, 1500, 660, 1500, 560] as Array<Number>;
const SENSE_MS = 180;
const SEARCH_MS = 5200;
const LOOKS_MS = 1200;
const LUNGE_MS = 720;
// It must be able to catch from where it begins its lunge, or it would stand and lunge for ever.
const GRABS_FROM = 1.1;
const CATCHES_FROM = 1.2;
const FORGETS_MS = 1500;
// The first of its kind to notice the player stands and shows it. That is the lesson, and the time to act on it.
const STARE_MS = 2800;
const LEAVE_MS = 9000;
const TURN_AROUND_MS = 250.0;
// In a stare it first freezes, then only its head snaps round. The body follows, and at last it leans in.
const SNAPS_AT = 130;
const TURNS_AT = 900;
const FACES_AT = 1500;
const LEANS_AT = 2150;
// When each picture of a lunge ends.
const LUNGES = [90, 190, 390, 510] as Array<Number>;
const HALTS_MS = 120;
const SWEEP = [0, 0, 0, 1, 2, 2, 2, 1] as Array<Number>;
const SWEEP_MS = 160;
// Before that it keeps to itself until it has been in sight for this long, or the player is this near.
const GLIMPSE_MS = 1800;
const GLIMPSE_FROM = 5.0;
const STARTLES_FROM = 2.3;
const FIELD_SQUARES = 14;
const ROAMS = 6;
const HEARD_NEAR = 2.6;
const HEARD_MID = 5.0;
const HEARD_FAR = 9.0;

// Walks from the middle of one square to the middle of the next, towards what it last heard or saw.
class Enemy {
    var kind as Number;
    var x as Float;
    var y as Float;
    var mood as Number = MOOD_REST;
    // The square it is in, or on its way into.
    var cell as Number;
    var goal as Number;
    // 0 north, 1 east, 2 south, 3 west.
    var facing as Number = 2;
    var field as Field = new Field();
    var heardAt as Number = -1;
    var heardAgo as Number = 99999;
    var seenAt as Number = -1;
    var seenAgo as Number = 99999;
    var age as Number = 0;
    // Squares to the player.
    var gap as Float = 99.0;
    var moodFor as Number = 1500;
    // Where it lives, and how long the player has had it in sight.
    var home as Number;
    var glimpsed as Number = 0;
    // How it looks: what it does, how far into that it is, and its heading, which follows `facing`.
    var act as Number = ACT_STAND;
    var phase as Number = 0;
    var turned as Float = 2 * QUARTER;
    private var mWalked as Float = 0.0;
    private var mStill as Number = 0;
    private var mWasX as Float = 0.0;
    private var mWasY as Float = 0.0;
    private var mSense as Number = 0;

    function initialize(from as Array<Number>) {
        kind = from[0];
        x = from[1] + 0.5;
        y = from[2] + 0.5;
        cell = from[2] * LEVEL_WIDE + from[1];
        goal = cell;
        home = cell;
    }

    function face(way as Number) as Void {
        facing = way;
        turned = way * QUARTER;
    }

    // Its steps go by the way it has come, so that a planted foot stays where it is. A sound falls on the first phase.
    function animate(ms as Number) as Void {
        var gone = (x - mWasX).abs() + (y - mWasY).abs();
        mWasX = x;
        mWasY = y;
        mStill = gone > 0 ? 0 : mStill + ms;
        if (gone < 1) { mWalked += gone; }
        if (mWalked > 1) { mWalked -= 1; }
        var stared = mood == MOOD_STARE ? STARE_MS - moodFor : TURNS_AT;
        if (stared < SNAPS_AT) { return; }
        if (stared >= TURNS_AT) { turn(ms); }
        phase = 0;
        if (mood == MOOD_LUNGE) {
            act = ACT_LUNGE;
            while (phase < LUNGES.size() && LUNGE_MS - moodFor >= LUNGES[phase]) { phase++; }
        } else if (mood == MOOD_STARE) {
            act = stared < FACES_AT ? ACT_GLARE : ACT_STARE;
            if (stared >= LEANS_AT) { phase = 1; }
        } else if (mStill > HALTS_MS) {
            act = mood == MOOD_SEARCH ? ACT_SEARCH : ACT_STAND;
            if (act == ACT_SEARCH) { phase = SWEEP[age / SWEEP_MS % SWEEP.size()]; }
        } else {
            act = mood == MOOD_CHASE ? ACT_CHASE : ACT_WALK;
            phase = stride(act);
        }
    }

    function stride(gait as Number) as Number {
        var phases = PHASES_OF[kind][gait];
        return (mWalked * CYCLES_OF[kind][gait] * phases).toNumber() % phases;
    }

    private function turn(ms as Number) as Void {
        var left = facing * QUARTER - turned;
        if (left > 2 * QUARTER) { left -= TAU; }
        if (left < -2 * QUARTER) { left += TAU; }
        var most = ms * QUARTER / TURN_AROUND_MS;
        turned += left > most ? most : left < -most ? -most : left;
        if (turned > TAU) { turned -= TAU; }
        if (turned < 0) { turned += TAU; }
    }

    private function feel(want as Number, long as Number) as Void {
        mood = want;
        moodFor = long;
    }

    // Whether it still keeps to itself.
    function calm(world as World) as Boolean {
        return !world.met[kind] && glimpsed < GLIMPSE_MS && gap > STARTLES_FROM;
    }

    // It has what it wanted.
    function leave() as Void {
        goal = home;
        feel(MOOD_LEAVE, LEAVE_MS);
    }

    private function notice(world as World, want as Number) as Void {
        if (mood != MOOD_CHASE && mood != MOOD_GO) { world.sound(CUE_NOTICE); }
        if (world.met[kind]) {
            feel(want, FORGETS_MS);
            return;
        }
        world.met[kind] = true;
        feel(MOOD_STARE, STARE_MS);
        var dx = world.column + 0.5 - x;
        var dy = world.row + 0.5 - y;
        facing = dx.abs() > dy.abs() ? (dx > 0 ? 1 : 3) : (dy > 0 ? 0 : 2);
        world.say(kind == LISTENER ? "IT HEARD YOU" : "IT SEES LIGHT");
        world.hint = "START  LIGHT OUT";
        world.saysFor = STARE_MS;
        world.footfall(x, y);
    }

    function stands(column as Number, row as Number) as Boolean {
        return cell == row * LEVEL_WIDE + column || (x.toNumber() == column && y.toNumber() == row);
    }

    // The player has walked into it.
    function touch(world as World) as Void {
        if (mood == MOOD_LUNGE || mood == MOOD_STARE || mood == MOOD_LEAVE) { return; }
        goal = world.row * LEVEL_WIDE + world.column;
        notice(world, MOOD_CHASE);
    }

    function hear(world as World, atX as Float, atY as Float, reach as Float) as Void {
        var far = (atX - x).abs() + (atY - y).abs();
        if (far > reach * EARS[kind] || far < 0.1 || mood == MOOD_LUNGE || mood == MOOD_STARE || mood == MOOD_LEAVE || calm(world) || (mood == MOOD_CHASE && seenAgo < SENSE_MS * 2)) { return; }
        heardAt = atY.toNumber() * LEVEL_WIDE + atX.toNumber();
        heardAgo = 0;
        goal = heardAt;
        notice(world, far < 2.5 ? MOOD_CHASE : MOOD_GO);
    }

    private function sees(world as World) as Boolean {
        if (EYES[kind] <= 0 || calm(world)) { return false; }
        var reach = world.burns() ? EYES[kind] : world.shown() ? SEES_SHOWN : SEES_IN_DARK;
        return gap < reach && world.level.clear(x, y, world.column + 0.5, world.row + 0.5, world.doors);
    }

    function advance(ms as Number, world as World) as Void {
        age += ms;
        heardAgo += ms;
        seenAgo += ms;
        moodFor -= ms;
        // It looks round for what it lost.
        if (mood == MOOD_SEARCH && moodFor / LOOKS_MS != (moodFor + ms) / LOOKS_MS) { facing = (facing + (moodFor / LOOKS_MS % 2 == 0 ? 1 : 2)) % 4; }
        var dx = world.column + 0.5 - x;
        var dy = world.row + 0.5 - y;
        gap = Math.sqrt(dx * dx + dy * dy).toFloat();
        if (mood == MOOD_LUNGE) {
            if (moodFor > 0) { return; }
            if (gap < CATCHES_FROM) {
                world.grab(self);
                return;
            }
            feel(MOOD_CHASE, FORGETS_MS);
        }
        if (mood == MOOD_STARE) {
            if (moodFor > 0) { return; }
            feel(MOOD_GO, FORGETS_MS);
        }
        if (mood == MOOD_LEAVE && moodFor <= 0) { feel(MOOD_REST, 2000); }
        mSense -= ms;
        if (mSense <= 0 && mood != MOOD_LEAVE) {
            mSense = SENSE_MS;
            if (!world.met[kind] && gap < GLIMPSE_FROM && world.lit && world.looksAt(x, y)) { glimpsed += SENSE_MS; }
            if (sees(world)) {
                seenAt = world.row * LEVEL_WIDE + world.column;
                seenAgo = 0;
                goal = seenAt;
                notice(world, MOOD_CHASE);
                if (mood == MOOD_STARE) { return; }
            }
        }
        if (gap < GRABS_FROM && mood == MOOD_CHASE && world.level.clear(x, y, world.column + 0.5, world.row + 0.5, world.doors)) {
            feel(MOOD_LUNGE, LUNGE_MS);
            world.sound(CUE_LUNGE);
            return;
        }
        field.aim(goal);
        field.work(world, FIELD_SQUARES, false);
        walk(ms, world);
    }

    private function walk(ms as Number, world as World) as Void {
        var dx = cell % LEVEL_WIDE + 0.5 - x;
        var dy = cell / LEVEL_WIDE + 0.5 - y;
        var left = dx.abs() + dy.abs();
        var step = ms.toFloat() / PACE[mood];
        if (left > step) {
            x += dx / left * step;
            y += dy / left * step;
            return;
        }
        x += dx;
        y += dy;
        if (mood == MOOD_REST || mood == MOOD_SEARCH) {
            if (moodFor <= 0) {
                wander(world);
                feel(MOOD_ROAM, 0);
            }
            return;
        }
        if (field.goal != goal) { return; }
        var steps = field.steps;
        if (cell == goal || steps[cell] == FAR) {
            if (mood == MOOD_LEAVE) { return; }
            feel(mood == MOOD_ROAM ? MOOD_REST : MOOD_SEARCH, mood == MOOD_ROAM ? 1500 + Math.rand() % 3000 : SEARCH_MS);
            return;
        }
        var to = cell;
        for (var i = 0; i < 4; i++) {
            if (steps[cell + BESIDE[i]] < steps[to]) {
                to = cell + BESIDE[i];
                facing = i;
            }
        }
        var what = world.level.cells[to];
        if (what >= CELL_DOOR && world.doors[what - CELL_DOOR].open < 1) {
            world.unbar(world.doors[what - CELL_DOOR]);
            return;
        }
        if (world.holds(to)) {
            if (mood == MOOD_LEAVE || !world.met[kind]) {
                goal = cell;
                if (mood != MOOD_LEAVE) { notice(world, MOOD_CHASE); }
                return;
            }
            goal = to;
            feel(MOOD_CHASE, FORGETS_MS);
            return;
        }
        cell = to;
        if (gap < HEARD_FAR) {
            world.footfall(x, y);
            var near = gap < HEARD_NEAR ? 2 : gap < HEARD_MID ? 1 : 0;
            world.sound(kind == LISTENER ? [CUE_DRAG_FAR, CUE_DRAG_MID, CUE_DRAG_NEAR][near] : [CUE_TICK_FAR, CUE_TICK_MID, CUE_TICK_NEAR][near]);
        }
    }

    // Picks somewhere not far off to go to.
    private function wander(world as World) as Void {
        var cells = world.level.cells;
        for (var tries = 0; tries < 12; tries++) {
            var column = cell % LEVEL_WIDE + Math.rand() % (2 * ROAMS + 1) - ROAMS;
            var row = cell / LEVEL_WIDE + Math.rand() % (2 * ROAMS + 1) - ROAMS;
            if (column > 0 && row > 0 && column < LEVEL_WIDE && row < LEVEL_HIGH && cells[row * LEVEL_WIDE + column] == 1) {
                goal = row * LEVEL_WIDE + column;
                return;
            }
        }
    }
}
