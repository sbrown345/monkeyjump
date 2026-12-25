import Toybox.Lang;
import Toybox.WatchUi;

const CELLS = LEVEL_WIDE * LEVEL_HIGH;
const CELL_SOLID = 0;
const CELL_FLOOR = 1;
const CELL_GOO = 2;
const CELL_EXIT = 3;
const CELL_CRATE = 4;
const CELL_RAMP = 5;
const CELL_BARREL = 6;
const CELL_DOOR = 10;
// Of a square in a level with heights. The first four bits say which of BESIDE it leads to.
const LAY_FENCE_EAST = 16;
const LAY_FENCE_WEST = 32;
const LAY_SKY = 256;
const LAY_RAISED = 512;
const LAY_UPPER = 1024;
// The numbers in front of a book's walls: flags and how many walls come before the ramp and before the raised floor, then which strips to lay.
const BOOK_SKY = 1;
const BOOK_LOW = 2;
const BOOK_UPPER = 4;
const BOOK_ROOF = 8;
const BOOK_HEAD = 6;
// How far apart the places are that a line of sight is tested at, in squares.
const SIGHT_STEP = 0.2;

// One level as art/bake.py wrote it.
class Level {
    var name as String;
    var parts as Array<Number>;
    // Those with their largest pictures and their light ones too.
    var close as Array<Number>;
    // Of each wall: x and y of its left end, 5 bits each, the side it is on, 2, how many squares long it is, 2, its part by its place in `parts`, 4, its row of tints, 5, and how many half squares up its foot is.
    var walls as Array<Number>;
    var tints as Array<Number>;
    // For each square and each of SECTORS headings, BOOK_HEAD numbers, then the walls in sight, far to near: number | rank << 10 | doors in front << 20.
    var books as Array<Array<Array<Number> >?>;
    // For each square, a bit for every square in sight of it.
    var sees as Array<Array<Number>?>;
    var cells as Array<Number>;
    var doors as Array<Array<Number> >;
    var monsters as Array<Array<Number> >;
    var items as Array<Array<Number> >;
    var start as Array<Number>;
    // Of each picture of a floor or ceiling: where its left and top edges lie, in its pixels from the level's corner, and its pixels a square.
    var boxes as Array<Array<Number> >;
    // Whether every floor is at one height. The rest is then empty.
    var flat as Boolean;
    var lay as Array<Number>;
    var ramp as Array<Number>;
    var rise as Float = 0.0;
    // The raised floor outside, but for what stands alone: rectangles from west, south to east, north.
    var decks as Array<Array<Number> >;
    var barrels as Array<Array<Number> >;
    // How high the ceiling is, but for over a raised room.
    var roof as Float = WALL;
    // Whether one roof is over all of it, and then the ramp is a flight of steps, and the player's lantern, of this colour, its only light but for the flames.
    var cellar as Boolean;
    var lantern as Number;
    var flames as Array<Array<Number> >;
    // As `books`, but only the walls that show upside down in water: null where there are none, and empty without water.
    var mirrors as Array<Array<Array<Number> >?>;
    // The squares that hold the water, from west, south to east, north, and where its edges run beside a floor: a place, and how far on from there.
    var pool as Array<Number>;
    var banks as Array<Array<Number> >;
    // The squares, from west, south to east, north, where the lights go out.
    var trap as Array<Number>;

    function initialize(n as Number) {
        var a = WatchUi.loadResource(levels()[n]) as Array;
        name = a[0] as String;
        parts = a[1] as Array<Number>;
        walls = a[2] as Array<Number>;
        tints = a[3] as Array<Number>;
        sees = a[4] as Array<Array<Number>?>;
        cells = a[5] as Array<Number>;
        doors = a[6] as Array<Array<Number> >;
        monsters = a[7] as Array<Array<Number> >;
        items = a[8] as Array<Array<Number> >;
        start = a[9] as Array<Number>;
        boxes = a[10] as Array<Array<Number> >;
        lay = a[11] as Array<Number>;
        flat = lay.size() == 0;
        ramp = a[12] as Array<Number>;
        if (!flat) { rise = RAISED / (ramp[3] - ramp[1]); }
        barrels = a[13] as Array<Array<Number> >;
        trap = a[14] as Array<Number>;
        close = a[15] as Array<Number>;
        decks = a[16] as Array<Array<Number> >;
        var high = (a[17] as Numeric).toFloat();
        cellar = high > 0;
        if (cellar) { roof = high; }
        lantern = a[18] as Number;
        flames = a[19] as Array<Array<Number> >;
        mirrors = a[20] as Array<Array<Array<Number> >?>;
        pool = a[21] as Array<Number>;
        banks = a[22] as Array<Array<Number> >;
        books = [] as Array<Array<Array<Number> >?>;
        var shelf = shelves()[n];
        for (var i = 0; i < shelf.size(); i++) { books.addAll(WatchUi.loadResource(shelf[i]) as Array<Array<Array<Number> >?>); }
    }

    function height(x as Float, y as Float) as Float {
        if (flat) { return 0.0; }
        var cell = y.toNumber() * LEVEL_WIDE + x.toNumber();
        if (cells[cell] == CELL_RAMP) { return (y - ramp[1]) * rise; }
        return (lay[cell] & LAY_RAISED) != 0 ? RAISED : 0.0;
    }

    function leads(from as Number, to as Number) as Boolean {
        return flat || (lay[from] >> BESIDE.indexOf(to - from) & 1) != 0;
    }

    // Whether nothing taller than a crate stands between two places.
    function clear(x as Float, y as Float, z as Float, toX as Float, toY as Float, toZ as Float, doorsNow as Array<Door>) as Boolean {
        var dx = toX - x;
        var dy = toY - y;
        var many = ((dx.abs() + dy.abs()) / SIGHT_STEP).toNumber() + 1;
        dx /= many;
        dy /= many;
        var map = cells;
        if (flat) {
            for (var i = 1; i < many; i++) {
                x += dx;
                y += dy;
                var cell = map[y.toNumber() * LEVEL_WIDE + x.toNumber()];
                if (cell == CELL_SOLID || (cell >= CELL_DOOR && doorsNow[cell - CELL_DOOR].open < DOOR_OPEN_ENOUGH)) { return false; }
            }
            return true;
        }
        var lays = lay;
        var foot = ramp[1];
        var dz = (toZ - z) / many;
        var from = y.toNumber() * LEVEL_WIDE + x.toNumber();
        for (var i = 1; i < many; i++) {
            x += dx;
            y += dy;
            z += dz;
            var at = y.toNumber() * LEVEL_WIDE + x.toNumber();
            if (at != from) {
                if (z < RAISED && (lays[from] & (LAY_FENCE_EAST | LAY_FENCE_WEST)) != 0 && fenced(from, at)) { return false; }
                from = at;
            }
            var cell = map[at];
            if (cell == CELL_SOLID || (cell >= CELL_DOOR && doorsNow[cell - CELL_DOOR].open < DOOR_OPEN_ENOUGH)) { return false; }
            if (z < RAISED && ((lays[at] & LAY_RAISED) != 0 || cell == CELL_RAMP && z < (y - foot) * rise)) { return false; }
        }
        return true;
    }

    // Whether a low wall, along a ramp's side, stands between a square and the next one east or west of it.
    function fenced(from as Number, to as Number) as Boolean {
        return (lay[from] & (to % LEVEL_WIDE > from % LEVEL_WIDE ? LAY_FENCE_EAST : to % LEVEL_WIDE < from % LEVEL_WIDE ? LAY_FENCE_WEST : 0)) != 0;
    }
}

// How many steps every square is from a goal. Found a few squares a frame, and swapped in when whole.
class Field {
    // Copied for each new search, as filling one by hand is slow on the watch.
    private var mBlank as Array<Number> = blank();
    var steps as Array<Number> = mBlank;
    private var mNext as Array<Number> = mBlank;
    private var mTodo as Array<Number> = [] as Array<Number>;
    private var mAt as Number = 0;
    private var mGoal as Number = -1;
    private var mWanted as Number = -1;
    private var mVersion as Number = 0;

    private function blank() as Array<Number> {
        var a = new Array<Number>[CELLS];
        for (var i = 0; i < CELLS; i++) { a[i] = FAR; }
        return a;
    }

    function aim(cell as Number) as Void {
        mWanted = cell;
    }

    function work(world as World, many as Number) as Void {
        if (mAt >= mTodo.size()) {
            if (mGoal >= 0) {
                steps = mNext;
                if (mGoal == mWanted && mVersion == world.waysVersion) { return; }
            }
            if (mWanted < 0) { return; }
            mGoal = mWanted;
            mVersion = world.waysVersion;
            mNext = mBlank.slice(0, CELLS);
            mNext[mGoal] = 0;
            mTodo = [mGoal] as Array<Number>;
            mAt = 0;
        }
        var next = mNext;
        var todo = mTodo;
        var ways = world.ways;
        var sides = BESIDE;
        var lay = world.level.lay;
        var flat = world.level.flat;
        while (many > 0 && mAt < todo.size()) {
            var cell = todo[mAt];
            var far = next[cell] + 1;
            for (var i = 0; i < 4; i++) {
                var beside = cell + sides[i];
                if (next[beside] == FAR && ways[beside] && (flat || (lay[beside] >> (i ^ 1) & 1) != 0)) {
                    next[beside] = far;
                    todo.add(beside);
                }
            }
            mAt++;
            many--;
        }
    }
}

const FAR = 999;
const BESIDE = [1, -1, LEVEL_WIDE, -LEVEL_WIDE] as Array<Number>;
