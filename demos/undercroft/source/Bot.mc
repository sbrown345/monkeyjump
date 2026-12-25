import Toybox.Lang;

const BOT_HIDES_FROM = 4.6;
const BOT_FLEES_FROM = 3.2;
// It would be heard this close, even in the dark.
const BOT_ROOM = 2.6;
const BOT_FIELD = 24;
const BOT_WAITS_MS = 30000;

// Plays the game by itself, for testing: it picks up what it needs, and puts the light out when something is near.
class Bot {
    private var mField as Field = new Field();
    private var mWaited as Number = 0;

    function advance(world as World, ms as Number) as Void {
        if (world.reading != null || world.over != OVER_NOT) { return; }
        var at = world.row * LEVEL_WIDE + world.column;
        mField.aim(want(world));
        mField.work(world, BOT_FIELD, world.hasKey);
        if (!world.idle()) { return; }
        var danger = world.nearest < BOT_HIDES_FROM;
        if (danger == world.lit && world.lampFor > 900 && (danger || world.oil > 0)) {
            world.toggleLamp();
            return;
        }
        var steps = mField.steps;
        if (mField.goal < 0) { return; }
        var to = at;
        for (var i = 0; i < 4; i++) {
            var beside = at + BESIDE[i];
            if (steps[beside] < steps[to]) { to = beside; }
        }
        if (to == at) {
            // The stairs aren't a square to stand on, so the way ends in front of them.
            for (var i = 0; i < 4; i++) {
                if (world.level.cells[at + BESIDE[i]] == CELL_EXIT) { to = at + BESIDE[i]; }
            }
        }
        var foe = closest(world);
        if (foe != null && foe.gap < BOT_FLEES_FROM && mWaited < BOT_WAITS_MS) {
            mWaited += ms;
            // Steps that bring it nearer wait until it has gone. If it comes on, back away.
            if (off(world, to) < off(world, at) || off(world, to) < BOT_ROOM) {
                to = at;
                if (off(world, at) < BOT_ROOM) {
                    for (var i = 0; i < 4; i++) {
                        var beside = at + BESIDE[i];
                        var what = world.level.cells[beside];
                        if (what != CELL_SOLID && what != CELL_STANDS && what != CELL_EXIT && off(world, beside) > off(world, to)) { to = beside; }
                    }
                }
                if (to == at) { return; }
            }
        } else if (foe == null || foe.gap > BOT_HIDES_FROM) {
            mWaited = 0;
        }
        for (var i = 0; i < 4; i++) {
            if (at + BESIDE[i] != to) { continue; }
            var turn = (i - world.heading + 4) % 4;
            world.ask(turn == 0 ? MOVE_AHEAD : turn == 2 && !world.lit ? MOVE_BACK : turn == 3 ? MOVE_LEFT : MOVE_RIGHT);
        }
    }

    // How far a square is from the creature closest to it.
    private function off(world as World, cell as Number) as Float {
        var least = 99.0;
        for (var i = 0; i < world.enemies.size(); i++) {
            var foe = world.enemies[i];
            var far = (cell % LEVEL_WIDE + 0.5 - foe.x).abs() + (cell / LEVEL_WIDE + 0.5 - foe.y).abs();
            if (far < least) { least = far; }
        }
        return least;
    }

    private function closest(world as World) as Enemy? {
        var best = null as Enemy?;
        for (var i = 0; i < world.enemies.size(); i++) {
            if (best == null || world.enemies[i].gap < best.gap) { best = world.enemies[i]; }
        }
        return best;
    }

    private function want(world as World) as Number {
        var items = world.items;
        for (var i = 0; i < items.size(); i++) {
            if (items[i].kind == ITEM_KEY) { return items[i].y * LEVEL_WIDE + items[i].x; }
        }
        if (world.oil < 60) {
            for (var i = 0; i < items.size(); i++) {
                if (items[i].kind == ITEM_OIL) { return items[i].y * LEVEL_WIDE + items[i].x; }
            }
        }
        var exit = world.level.cells.indexOf(CELL_EXIT);
        for (var i = 0; i < 4; i++) {
            var beside = exit + BESIDE[i];
            if (beside >= 0 && beside < CELLS && world.level.cells[beside] != CELL_SOLID && world.level.cells[beside] != CELL_EXIT) { return beside; }
        }
        return exit;
    }
}
