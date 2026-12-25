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
// Above the floor of a hall that is open to its roof, where only shots go.
const CELL_AIR = 7;
const CELL_DOOR = 10;
// Of a square in a level with heights. The first four bits say which of BESIDE it leads to.
const LAY_FENCE_EAST = 16;
const LAY_FENCE_WEST = 32;
// A hall has the squares of its gallery after those of its floor. The head of its steps leads north to one of them, and from there back.
const LAY_CLIMBS = 64;
const LAY_DESCENDS = 128;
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
// Lines are longer in a hall, and it has only its outer walls to miss.
const HALL_SIGHT_STEP = 0.35;

(:roomy)
function shades(tints as Array<Number>) as Array<Number> {
    return tints;
}

// A tint works on a colour that is already one of the 64, so one below half would turn the darker ones black and lose their hue.
(:tight)
function shades(tints as Array<Number>) as Array<Number> {
    for (var i = 0; i < tints.size(); i++) {
        var tint = tints[i];
        var red = tint >> 16;
        var green = tint >> 8 & 255;
        var blue = tint & 255;
        var most = red > green ? red : green;
        if (blue > most) { most = blue; }
        if (most > 0) { tints[i] = dimmed(tint, (255 + most) / 2.0 / most); }
    }
    return tints;
}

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
    // For each square that could ever be walked on, those that lead to it.
    var links as Array<Array<Number>?> = [] as Array<Array<Number>?>;
    var ramp as Array<Number>;
    var rise as Float = 0.0;
    // The raised floor outside, but for what stands alone: rectangles from west, south to east, north.
    var decks as Array<Array<Number> >;
    var barrels as Array<Array<Number> >;
    // Whether it is a hall, with a gallery `raised` high over part of its floor.
    var tall as Boolean = false;
    var raised as Float = RAISED;
    // The lamps that hang from the dark: x, y and how high. Then a window's place, and where its light falls on the floor.
    var chains as Array<Array<Float> > = [] as Array<Array<Float> >;
    var beam as Array<Float> = [] as Array<Float>;
    // The outlines of what is over the low half of a hall, each after its colour, for where it is far off.
    var undersides as Array<Array<Number> > = [] as Array<Array<Number> >;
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
        tints = shades(a[3] as Array<Number>);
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
        if (a.size() > 23) {
            tall = true;
            raised = a[23] as Float;
            chains = a[24] as Array<Array<Float> >;
            beam = a[25] as Array<Float>;
            undersides = a[26] as Array<Array<Number> >;
        }
        if (!flat) { rise = raised / (ramp[3] - ramp[1]); }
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
        for (var i = 0; i < cells.size(); i++) { links.add(walkable(i) ? leadingTo(i) : null); }
    }

    private function walkable(cell as Number) as Boolean {
        return cells[cell] != CELL_SOLID && cells[cell] != CELL_CRATE && cells[cell] != CELL_AIR;
    }

    private function leadingTo(cell as Number) as Array<Number> {
        var from = [] as Array<Number>;
        for (var i = 3; i >= 0; i--) {
            var other = tall ? beside(cell, i) : cell + BESIDE[i];
            if (walkable(other) && (flat || (lay[other] >> (i ^ 1) & 1) != 0) && (!tall || beside(other, i ^ 1) == cell)) { from.add(other); }
        }
        return from;
    }

    // Of the floor under something whose own foot is at `z`, which only matters where there are two.
    function height(x as Float, y as Float, z as Float) as Float {
        if (flat) { return 0.0; }
        var cell = y.toNumber() * LEVEL_WIDE + x.toNumber();
        if (cells[cell] == CELL_RAMP) { return (y - ramp[1]) * rise; }
        return (lay[cell] & LAY_RAISED) != 0 && (!tall || z > raised - STEP_UP) ? raised : 0.0;
    }

    // The square that something stands on whose foot is at `z`.
    function cellAt(x as Float, y as Float, z as Float) as Number {
        var cell = y.toNumber() * LEVEL_WIDE + x.toNumber();
        return tall && z > raised - STEP_UP && (lay[cell] & LAY_RAISED) != 0 ? cell + CELLS : cell;
    }

    // The one beside a square of a hall, which the head of the steps has on the other storey.
    function beside(cell as Number, way as Number) as Number {
        var links = way < 2 ? 0 : lay[cell] & (way == 2 ? LAY_CLIMBS : LAY_DESCENDS);
        return cell + BESIDE[way] + (links == 0 ? 0 : way == 2 ? CELLS : -CELLS);
    }

    // Whether something small can go a little way in a hall, from `z` to `toZ` high: not through a wall, a floor or the gallery.
    function open(z as Float, toX as Float, toY as Float, toZ as Float) as Boolean {
        var storey = raised;
        var cell = toY.toNumber() * LEVEL_WIDE + toX.toNumber();
        var up = toZ >= storey;
        if (up != (z >= storey) && (lay[cell] & LAY_RAISED) != 0) { return false; }
        var what = cells[up ? cell + CELLS : cell];
        if (what == CELL_SOLID) { return false; }
        return up || toZ > 0 && (what != CELL_RAMP || toZ > (toY - ramp[1]) * rise);
    }

    function leads(from as Number, to as Number) as Boolean {
        if (tall && (to - from).abs() > LEVEL_WIDE) { return beside(from, to > from ? 2 : 3) == to; }
        return flat || (lay[from] >> BESIDE.indexOf(to - from) & 1) != 0;
    }

    // Whether nothing taller than a crate stands between two places.
    function clear(x as Float, y as Float, z as Float, toX as Float, toY as Float, toZ as Float, doorsNow as Array<Door>) as Boolean {
        var dx = toX - x;
        var dy = toY - y;
        var many = ((dx.abs() + dy.abs()) / (tall ? HALL_SIGHT_STEP : SIGHT_STEP)).toNumber() + 1;
        dx /= many;
        dy /= many;
        var map = cells;
        if (tall) {
            var step = (toZ - z) / many;
            var storey = raised;
            var up = z >= storey;
            for (var i = 1; i < many; i++) {
                x += dx;
                y += dy;
                z += step;
                var cell = y.toNumber() * LEVEL_WIDE + x.toNumber();
                if (up != (z >= storey)) {
                    if ((lay[cell] & LAY_RAISED) != 0) { return false; }
                    up = !up;
                }
                var what = map[up ? cell + CELLS : cell];
                if (what == CELL_SOLID || what == CELL_RAMP && !up && z <= (y - ramp[1]) * rise) { return false; }
            }
            return true;
        }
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
    private var mBlank as Array<Number>;
    var steps as Array<Number>;
    private var mNext as Array<Number>;
    private var mTodo as Array<Number> = [] as Array<Number>;
    private var mAt as Number = 0;
    private var mGoal as Number = -1;
    private var mWanted as Number = -1;
    private var mVersion as Number = 0;

    function initialize(cells as Number) {
        mBlank = new Array<Number>[cells];
        for (var i = 0; i < cells; i++) { mBlank[i] = FAR; }
        steps = mBlank;
        mNext = mBlank;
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
            mNext = mBlank.slice(0, mBlank.size());
            mNext[mGoal] = 0;
            mTodo = [mGoal] as Array<Number>;
            mAt = 0;
        }
        var next = mNext;
        var todo = mTodo;
        var ways = world.ways;
        var links = world.level.links;
        var fresh = FAR;
        var at = mAt;
        var end = todo.size();
        while (many > 0 && at < end) {
            var cell = todo[at];
            var far = next[cell] + 1;
            var from = links[cell] as Array<Number>;
            for (var i = from.size() - 1; i >= 0; i--) {
                cell = from[i];
                if (next[cell] == fresh && ways[cell]) {
                    next[cell] = far;
                    todo.add(cell);
                    end++;
                }
            }
            at++;
            many--;
        }
        mAt = at;
    }
}

const FAR = 999;
const BESIDE = [1, -1, LEVEL_WIDE, -LEVEL_WIDE] as Array<Number>;
