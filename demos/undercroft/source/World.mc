import Toybox.Lang;
import Toybox.Math;

const QUARTER = 1.5707964;

enum { MOVE_NONE, MOVE_AHEAD, MOVE_BACK, MOVE_LEFT, MOVE_RIGHT }

const STEP_MS = 540;
// In the dark the player feels the way, and makes almost no noise.
const FEEL_MS = 820;
const TURN_MS = 380;
const DOOR_MS = 750.0;
const BUMP_MS = 180;
const FULL_OIL = 100.0;
const FLASK_OIL = 45.0;
const BURNS_A_SECOND = 0.75;
const LOW_OIL = 35.0;
// How far each noise carries, in squares.
const BOOT_REACH = 5.0;
const FEEL_REACH = 1.0;
const DOOR_REACH = 6.0;
const STRIKE_REACH = 3.0;
const SAYS_MS = 2200;
const NOISE_MS = 1600;
const LIT_CELL = 1.6;
// The lantern goes out by itself: it dies, leaves the dark for a while, and catches again.
const GUTTER_MS = 3000;
const DIES_MS = 700;
const CATCHES_MS = 500;
// A figure is there until the player is this near and looks at it.
const OMEN_NEAR = 3.6;
const HUSH_FROM = 7.0;
const HUSH_MS = 6000;
const GRAB_MS = 900;
const GRAB_OIL = 20.0;

const ITEM_OIL = 0;
const ITEM_KEY = 1;
const ITEM_NOTE = 2;

const OVER_NOT = 0;
const OVER_CAUGHT = 1;
const OVER_CLEAR = 2;

class Door {
    var x as Number;
    var y as Number;
    // Whether it is walked through from south to north.
    var across as Boolean;
    var gate as Boolean;
    var open as Float = 0.0;
    var opening as Boolean = false;

    function initialize(from as Array<Number>) {
        x = from[0];
        y = from[1];
        across = from[2] == 1;
        gate = from[3] == 1;
    }
}

class Item {
    var kind as Number;
    var x as Number;
    var y as Number;
    // Which of the floor's notes it is.
    var which as Number;

    function initialize(from as Array<Number>, which_ as Number) {
        kind = from[0];
        x = from[1];
        y = from[2];
        which = which_;
    }
}

class Noise {
    var x as Float;
    var y as Float;
    var reach as Float;
    var age as Number = 0;

    function initialize(x_ as Float, y_ as Float, reach_ as Float) {
        x = x_;
        y = y_;
        reach = reach_;
    }
}

// The rules: everything that moves on a floor, and nothing about how it looks.
class World {
    var level as Level;
    // The player's square and heading (0 north, 1 east, 2 south, 3 west), which change when a move ends.
    var column as Number;
    var row as Number;
    var heading as Number;
    var move as Number = MOVE_NONE;
    var moved as Float = 0.0;
    // What a finger on the screen asks for again and again.
    var held as Number = MOVE_NONE;
    var lit as Boolean = true;
    var oil as Float = FULL_OIL;
    // Milliseconds since the lantern was lit or put out.
    var lampFor as Number = 5000;
    var hasKey as Boolean = false;
    var over as Number = OVER_NOT;
    var ms as Number = 0;
    var steps as Number = 0;
    var bump as Number = 0;
    // The lines of the note in the player's hand.
    var reading as Array<String>?;
    var notesRead as Number = 0;
    var says as String = "";
    // What to do about it, under it.
    var hint as String = "";
    var saysFor as Number = 0;
    var cue as Number = CUE_NONE;
    var caughtBy as Enemy?;
    var doors as Array<Door> = [] as Array<Door>;
    var enemies as Array<Enemy> = [] as Array<Enemy>;
    var items as Array<Item> = [] as Array<Item>;
    var noises as Array<Noise> = [] as Array<Noise>;
    var omens as Array<Enemy> = [] as Array<Enemy>;
    // Milliseconds until the lantern is itself again.
    var gutter as Number = 0;
    // The figure that has put it out, and will be gone when it burns again.
    private var mFigure as Enemy?;
    // For each kind, whether the player has been noticed by one, and grabbed by one. The first grab only takes the light.
    var met as Array<Boolean>;
    var grabbed as Array<Boolean>;
    var grabbedFor as Number = 0;
    // Squares to the nearest enemy, and which one that is.
    var nearest as Float = 99.0;
    var closest as Enemy?;
    // Where a creature was last heard to step, and how long ago.
    var fallX as Float = 0.0;
    var fallY as Float = 0.0;
    var fallAgo as Number = 99999;
    private var mQueue as Array<Number> = [] as Array<Number>;
    private var mBehind as Door?;
    private var mDrip as Number = 2500;

    function initialize(level_ as Level, met_ as Array<Boolean>, grabbed_ as Array<Boolean>) {
        level = level_;
        met = met_;
        grabbed = grabbed_;
        column = level.start[0];
        row = level.start[1];
        heading = level.start[2];
        for (var i = 0; i < level.doors.size(); i++) { doors.add(new Door(level.doors[i])); }
        for (var i = 0; i < level.enemies.size(); i++) { enemies.add(new Enemy(level.enemies[i])); }
        for (var i = 0; i < level.omens.size(); i++) {
            omens.add(new Enemy(level.omens[i]));
            // From the side its bent head shows.
            omens[i].face(level.omens[i][0] == LISTENER ? 1 : 2);
        }
        var notes = 0;
        for (var i = 0; i < level.items.size(); i++) {
            items.add(new Item(level.items[i], notes));
            if (level.items[i][0] == ITEM_NOTE) { notes++; }
        }
    }

    function sound(want as Number) as Void {
        if (want > cue) { cue = want; }
    }

    function say(words as String) as Void {
        says = words;
        hint = "";
        saysFor = SAYS_MS;
    }

    function noise(x as Float, y as Float, reach as Float) as Void {
        noises.add(new Noise(x, y, reach));
        for (var i = 0; i < enemies.size(); i++) { enemies[i].hear(self, x, y, reach); }
    }

    function ask(want as Number) as Void {
        if (mQueue.size() < 2) { mQueue.add(want); }
    }

    // Whether nothing the player asked for is still to be done.
    function idle() as Boolean {
        return move == MOVE_NONE && mQueue.size() == 0 && mBehind == null;
    }

    function toggleLamp() as Void {
        if (over != OVER_NOT || gutter > 0) { return; }
        if (!lit && oil <= 0) {
            say("NO OIL LEFT");
            return;
        }
        lit = !lit;
        lampFor = 0;
        sound(lit ? CUE_STRIKE : CUE_SNUFF);
        if (lit) { noise(column + 0.5, row + 0.5, STRIKE_REACH); }
    }

    // How much of its flame the lantern has, from 0 to 1.
    function flame() as Float {
        if (gutter <= 0) { return 1.0; }
        var since = GUTTER_MS - gutter;
        if (since < DIES_MS) { return 1 - since.toFloat() / DIES_MS; }
        return gutter < CATCHES_MS ? 1 - gutter.toFloat() / CATCHES_MS : 0.0;
    }

    // Whether the lantern gives the player away.
    function burns() as Boolean {
        return lit && (gutter <= 0 || flame() > 0.3);
    }

    function die() as Void {
        if (!lit || gutter > 0) { return; }
        gutter = GUTTER_MS;
        mDrip = HUSH_MS;
        sound(CUE_SNUFF);
    }

    // One has its hands on the player. The first time it only takes the light, and goes.
    function grab(by as Enemy) as Void {
        caughtBy = by;
        sound(CUE_CAUGHT);
        if (grabbed[by.kind]) {
            over = OVER_CAUGHT;
            return;
        }
        grabbed[by.kind] = true;
        grabbedFor = GRAB_MS;
        gutter = 0;
        lit = false;
        lampFor = 0;
        oil = oil > GRAB_OIL + 5 ? oil - GRAB_OIL : 5.0;
        mQueue = [] as Array<Number>;
        held = MOVE_NONE;
        say("IT TOOK THE LIGHT");
        saysFor = GRAB_MS + SAYS_MS;
        by.leave();
    }

    // Whether the player is in a square, or on the way into it.
    function holds(cell as Number) as Boolean {
        var way = move == MOVE_AHEAD ? 1 : move == MOVE_BACK ? -1 : 0;
        var at = row * LEVEL_WIDE + column;
        return cell == at || cell == at + way * (north(heading) * LEVEL_WIDE + east(heading));
    }

    function footfall(x as Float, y as Float) as Void {
        fallX = x;
        fallY = y;
        fallAgo = 0;
    }

    // Whether the player faces a place, with nothing in the way.
    function looksAt(x as Float, y as Float) as Boolean {
        var ahead = (x - column - 0.5) * east(heading) + (y - row - 0.5) * north(heading);
        var aside = (x - column - 0.5) * north(heading) - (y - row - 0.5) * east(heading);
        return ahead > aside.abs() && level.clear(column + 0.5, row + 0.5, x, y, doors);
    }

    private function haunt(step as Number) as Void {
        for (var i = 0; i < omens.size(); i++) {
            var it = omens[i];
            it.age += step;
            var dx = it.x - column - 0.5;
            var dy = it.y - row - 0.5;
            it.gap = Math.sqrt(dx * dx + dy * dy).toFloat();
            if (gutter <= 0 && it.gap < OMEN_NEAR && looksAt(it.x, it.y)) {
                if (lit) {
                    die();
                    mFigure = it;
                    it.act = ACT_GLARE;
                } else if (it.gap < 2) {
                    omens.remove(it);
                }
                return;
            }
        }
        var figure = mFigure;
        if (figure != null && gutter < GUTTER_MS - DIES_MS) {
            omens.remove(figure);
            mFigure = null;
        }
    }

    // Whether candles or the moon show the player, whatever the lantern does.
    function shown() as Boolean {
        var lamps = level.lamps;
        for (var i = 0; i < lamps.size(); i++) {
            var dx = lamps[i][1] - column;
            var dy = lamps[i][2] - row;
            if (dx * dx + dy * dy < LIT_CELL * LIT_CELL) { return true; }
        }
        return false;
    }

    // Where the camera's square and heading are counted from, and how far along a step or a right turn it is.
    function pose() as Array<Number> {
        var i = (moved * PHASES).toNumber();
        if (i >= PHASES) { i = PHASES - 1; }
        if (move == MOVE_AHEAD) { return [column, row, heading, 0, i] as Array<Number>; }
        if (move == MOVE_RIGHT) { return [column, row, heading, 1, i] as Array<Number>; }
        if (i == 0 || move == MOVE_NONE) { return [column, row, heading, 0, 0] as Array<Number>; }
        if (move == MOVE_BACK) { return [column - east(heading), row - north(heading), heading, 0, PHASES - i] as Array<Number>; }
        return [column, row, (heading + 3) % 4, 1, PHASES - i] as Array<Number>;
    }

    function east(way as Number) as Number {
        return way == 1 ? 1 : way == 3 ? -1 : 0;
    }

    function north(way as Number) as Number {
        return way == 0 ? 1 : way == 2 ? -1 : 0;
    }

    function advance(step as Number) as Void {
        if (grabbedFor > 0) {
            grabbedFor -= step;
            return;
        }
        ms += step;
        fallAgo += step;
        if (gutter > 0) {
            gutter -= step;
            if (gutter <= 0) { sound(CUE_STRIKE); }
        }
        haunt(step);
        lampFor += step;
        saysFor -= step;
        bump -= step;
        if (lit) {
            oil -= BURNS_A_SECOND * step / 1000.0;
            if (oil <= 0) {
                oil = 0.0;
                lit = false;
                lampFor = 0;
                sound(CUE_SNUFF);
                say("THE OIL IS GONE");
            }
        }
        for (var i = noises.size() - 1; i >= 0; i--) {
            noises[i].age += step;
            if (noises[i].age > NOISE_MS) { noises.remove(noises[i]); }
        }
        for (var i = 0; i < doors.size(); i++) {
            var door = doors[i];
            if (door.opening && door.open < 1) {
                door.open += step / DOOR_MS;
                if (door.open > 1) { door.open = 1.0; }
            }
        }
        walk(step);
        nearest = 99.0;
        for (var i = 0; i < enemies.size() && over == OVER_NOT; i++) {
            enemies[i].advance(step, self);
            enemies[i].animate(step);
            if (enemies[i].gap < nearest) {
                nearest = enemies[i].gap;
                closest = enemies[i];
            }
        }
        mDrip -= step;
        if (mDrip <= 0) {
            mDrip = 3500 + Math.rand() % 6000;
            var luck = Math.rand() % 5;
            // The crypt holds its breath when something is near.
            if (nearest > HUSH_FROM) { sound(luck == 0 ? CUE_MOAN : luck < 3 ? CUE_DRIP : CUE_PLINK); } else if (!lit && nearest < 5) { sound(CUE_BREATH); }
        }
    }

    private function walk(step as Number) as Void {
        var behind = mBehind;
        if (behind != null) {
            if (behind.open < 1) { return; }
            mBehind = null;
            begin(MOVE_AHEAD);
        }
        if (move == MOVE_NONE) {
            if (mQueue.size() > 0) {
                var want = mQueue[0];
                mQueue = mQueue.slice(1, null) as Array<Number>;
                begin(want);
            } else if (held != MOVE_NONE) {
                begin(held);
            }
        }
        if (move == MOVE_NONE) { return; }
        var turning = move == MOVE_LEFT || move == MOVE_RIGHT;
        var was = moved;
        moved += step.toFloat() / (turning ? TURN_MS : lit ? STEP_MS : FEEL_MS);
        if (!turning && was < 0.5 && moved >= 0.5) { tread(); }
        if (moved < 1) { return; }
        var way = move == MOVE_BACK ? -1 : 1;
        if (move == MOVE_LEFT) {
            heading = (heading + 3) % 4;
        } else if (move == MOVE_RIGHT) {
            heading = (heading + 1) % 4;
        } else {
            column += way * east(heading);
            row += way * north(heading);
            arrive();
        }
        // What is left over goes to the next step, so that a held finger walks evenly.
        moved = held == move ? moved - 1 : 0.0;
        move = MOVE_NONE;
    }

    private function begin(want as Number) as Void {
        if (want == MOVE_AHEAD || want == MOVE_BACK) {
            var way = want == MOVE_BACK ? -1 : 1;
            var what = level.cells[(row + way * north(heading)) * LEVEL_WIDE + column + way * east(heading)];
            if (what == CELL_EXIT && way == 1) {
                over = OVER_CLEAR;
                sound(CUE_CLIMB);
                return;
            }
            if (what == CELL_SOLID || what == CELL_STANDS || what == CELL_EXIT) {
                thud();
                return;
            }
            for (var i = 0; i < enemies.size(); i++) {
                if (enemies[i].stands(column + way * east(heading), row + way * north(heading))) {
                    enemies[i].touch(self);
                    return;
                }
            }
            if (what >= CELL_DOOR && doors[what - CELL_DOOR].open < 1) {
                var door = doors[what - CELL_DOOR];
                if (door.gate && !hasKey) {
                    say("LOCKED. FIND THE KEY");
                    sound(CUE_LOCKED);
                    bump = BUMP_MS;
                    held = MOVE_NONE;
                    return;
                }
                unbar(door);
                if (way == 1) { mBehind = door; }
                return;
            }
        }
        if (move == MOVE_NONE) { move = want; }
    }

    function unbar(door as Door) as Void {
        if (door.opening) { return; }
        door.opening = true;
        if ((door.x - column).abs() + (door.y - row).abs() < 9) { sound(CUE_CREAK); }
        noise(door.x + 0.5, door.y + 0.5, DOOR_REACH);
    }

    private function thud() as Void {
        if (bump > -400) { return; }
        bump = BUMP_MS;
        sound(CUE_BUMP);
        noise(column + 0.5, row + 0.5, STRIKE_REACH);
    }

    private function tread() as Void {
        steps++;
        sound(!lit ? CUE_SOFT : steps % 2 == 0 ? CUE_BOOT : CUE_HEEL);
        noise(column + 0.5, row + 0.5, lit ? BOOT_REACH : FEEL_REACH);
    }

    private function arrive() as Void {
        for (var i = 0; i < items.size(); i++) {
            var item = items[i];
            if (item.x != column || item.y != row) { continue; }
            if (item.kind == ITEM_OIL) {
                if (oil > FULL_OIL - 8) { return; }
                oil = oil + FLASK_OIL > FULL_OIL ? FULL_OIL : oil + FLASK_OIL;
                say("LAMP OIL");
                sound(CUE_OIL);
            } else if (item.kind == ITEM_KEY) {
                hasKey = true;
                say("THE GATE KEY");
                sound(CUE_KEY);
                die();
            } else {
                reading = level.notes[item.which];
                sound(CUE_PAPER);
            }
            items.remove(item);
            return;
        }
    }
}
