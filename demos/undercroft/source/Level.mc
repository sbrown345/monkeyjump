import Toybox.Lang;
import Toybox.WatchUi;

const CELLS = LEVEL_WIDE * LEVEL_HIGH;
const CELL_SOLID = 0;
// Something stands there: nobody can walk through it, but it can be seen past.
const CELL_STANDS = 2;
const CELL_EXIT = 3;
const CELL_DOOR = 10;
// How far apart the places are that a line of sight is tested at, in squares.
const SIGHT_STEP = 0.2;
const FAR = 999;
// The next square to the north, east, south and west.
const BESIDE = [LEVEL_WIDE, 1, -LEVEL_WIDE, -1] as Array<Number>;

class Stand {
    var kind as Number;
    var x as Number;
    var y as Number;

    function initialize(from as Array<Number>) {
        kind = from[0];
        x = from[1];
        y = from[2];
    }
}

// One floor as art/bake.py wrote it.
class Level {
    var name as String;
    var xs as Array<Number>;
    var ys as Array<Number>;
    var sides as Array<Number>;
    var partOf as Array<Number>;
    // The light that doesn't come from the lantern: which colour for each wall, and the colours.
    var glowOf as Array<Number>;
    var glows as Array<Array<Number> >;
    // For each square and each eighth of a turn, the walls in sight, far to near: number | squares away << 10 | doors in front << 15.
    var books as Array<Array<Array<Number> >?>;
    // For each square, a bit for every square in sight of it.
    var sees as Array<Array<Number>?>;
    var cells as Array<Number>;
    var doors as Array<Array<Number> >;
    var enemies as Array<Array<Number> >;
    var items as Array<Array<Number> >;
    // Kind, x and y: 0 for candles, 1 for a grate.
    var lamps as Array<Array<Number> >;
    var start as Array<Number>;
    var notes as Array<Array<String> >;
    // Figures that only stand there: kind, x and y.
    var omens as Array<Array<Number> >;
    var stands as Array<Stand> = [] as Array<Stand>;

    function initialize(n as Number) {
        var a = WatchUi.loadResource(levels()[n]) as Array;
        name = a[0] as String;
        xs = a[1] as Array<Number>;
        ys = a[2] as Array<Number>;
        sides = a[3] as Array<Number>;
        partOf = a[4] as Array<Number>;
        glowOf = a[5] as Array<Number>;
        glows = a[6] as Array<Array<Number> >;
        books = a[7] as Array<Array<Array<Number> >?>;
        sees = a[8] as Array<Array<Number>?>;
        cells = a[9] as Array<Number>;
        doors = a[10] as Array<Array<Number> >;
        enemies = a[11] as Array<Array<Number> >;
        items = a[12] as Array<Array<Number> >;
        lamps = a[13] as Array<Array<Number> >;
        start = a[14] as Array<Number>;
        notes = a[15] as Array<Array<String> >;
        omens = a[16] as Array<Array<Number> >;
        var standing = a[17] as Array<Array<Number> >;
        for (var i = 0; i < standing.size(); i++) { stands.add(new Stand(standing[i])); }
    }

    // Whether no wall or shut door stands between two places. One can see through a gate.
    function clear(x as Float, y as Float, toX as Float, toY as Float, doorsNow as Array<Door>) as Boolean {
        var dx = toX - x;
        var dy = toY - y;
        var many = ((dx.abs() + dy.abs()) / SIGHT_STEP).toNumber() + 1;
        dx /= many;
        dy /= many;
        var map = cells;
        for (var i = 1; i < many; i++) {
            x += dx;
            y += dy;
            var cell = map[y.toNumber() * LEVEL_WIDE + x.toNumber()];
            if (cell == CELL_SOLID || cell == CELL_EXIT) { return false; }
            if (cell >= CELL_DOOR && !doorsNow[cell - CELL_DOOR].gate && doorsNow[cell - CELL_DOOR].open < 0.5) { return false; }
        }
        return true;
    }
}

// How many steps every square is from a goal. Found a few squares a frame, and swapped in when whole.
class Field {
    var steps as Array<Number> = blank();
    // The goal that `steps` leads to.
    var goal as Number = -1;
    private var mNext as Array<Number> = steps;
    private var mTodo as Array<Number> = [] as Array<Number>;
    private var mAt as Number = 0;
    private var mFor as Number = -1;
    private var mWanted as Number = -1;
    private var mOpen as Boolean = false;

    private function blank() as Array<Number> {
        var a = new Array<Number>[CELLS];
        for (var i = 0; i < CELLS; i++) { a[i] = FAR; }
        return a;
    }

    function aim(cell as Number) as Void {
        mWanted = cell;
    }

    // `gates` says whether a gate can be walked through.
    function work(world as World, many as Number, gates as Boolean) as Void {
        if (mAt >= mTodo.size()) {
            if (mFor >= 0) {
                steps = mNext;
                goal = mFor;
            }
            if (mWanted < 0 || (mFor == mWanted && mOpen == gates)) { return; }
            mFor = mWanted;
            mOpen = gates;
            mNext = blank();
            mNext[mFor] = 0;
            mTodo = [mFor] as Array<Number>;
            mAt = 0;
        }
        var next = mNext;
        var todo = mTodo;
        var cells = world.level.cells;
        var doors = world.doors;
        var sides = BESIDE;
        while (many > 0 && mAt < todo.size()) {
            var cell = todo[mAt];
            var far = next[cell] + 1;
            for (var i = 0; i < 4; i++) {
                var beside = cell + sides[i];
                if (beside < 0 || beside >= CELLS || next[beside] != FAR) { continue; }
                var what = cells[beside];
                if (what == CELL_SOLID || what == CELL_STANDS || what == CELL_EXIT || (!gates && what >= CELL_DOOR && doors[what - CELL_DOOR].gate)) { continue; }
                next[beside] = far;
                todo.add(beside);
            }
            mAt++;
            many--;
        }
    }
}
