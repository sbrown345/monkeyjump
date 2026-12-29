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
// Squares cut in half by a wall at 45 degrees are -1 to -4: solid in the north-east, south-west, north-west and south-east.
const CUT_X = [0, 1, -1, -1, 1] as Array<Number>;
const CUT_Y = [0, 1, -1, 1, -1] as Array<Number>;
const ROOT_HALF = 0.70710677;
// A hole in the low floor with no bottom.
const CELL_PIT = 8;
const CELL_DOOR = 10;
// Where the heights begin in `wire`.
const WIRE_HEAD = 4;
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

// One level as art/bake.py wrote it.
(:extendedCode)
class Level {
    var number as Number;
    var name as String;
    var parts as Array<Number>;
    // Those with their largest pictures and their light ones too.
    var close as Array<Number>;
    // Of each wall: x and y of its left end, 5 bits each, the side it is on, 2, how many squares long it is, 2, its part by its place in `parts`, 5, its row of tints, 5, and how many half squares up its foot is.
    var walls as Array<Number>;
    var tints as Array<Number>;
    // For each square and each of SECTORS headings, BOOK_HEAD numbers, then the walls in sight, far to near: number | rank << 10 | doors in front << 20.
    var books as Array<Array<Array<Number> or Number>?>;
    private var mBook as Array<Number> = [] as Array<Number>;
    private var mBookOf as Number = -1;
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
    // For each square the walls that show upside down in water: where each heading's begin, where the last end, then all of them as in `books`. Null where there are none, and empty without water.
    var mirrors as Array<Array<Number>?>;
    // The squares that hold the water, from west, south to east, north, and where its edges run beside a floor: a place, and how far on from there.
    var pool as Array<Number>;
    var banks as Array<Array<Number> >;
    // For each square and heading, as in `mirrors`: how far down the screen a pit goes, in hundredths of its half, then the sides of pits. Null where none shows, and empty without pits.
    var pits as Array<Array<Number>?> = [] as Array<Array<Number>?>;
    // The box round the pits, as `pool`.
    var hole as Array<Number> = [LEVEL_WIDE, LEVEL_WIDE, 0, 0] as Array<Number>;
    // A zip line's first square and last one, then how high the rider's feet are over each on the way.
    var wire as Array<Float> = [] as Array<Float>;
    // Where the view tips by itself: west, south, east, north, how far, and for how many milliseconds.
    var tips as Array<Array<Float> > = [] as Array<Array<Float> >;
    // The row of a train's track, its first square and its last, and the square of its button.
    var track as Array<Number> = [] as Array<Number>;
    var train as Train?;
    // The part of each kind of door.
    var leaves as Array<Number>;
    // Whether whoever stands somewhere takes the colour of the lamps there.
    var glows as Boolean = false;
    private var mGlows as Array<Number> = [] as Array<Number>;
    // What an app that tells one has in its level files.
    var story as Array?;
    // What of it is seen from every side, by its place in MODELS.
    var models as Array<Number> = [] as Array<Number>;
    var meshes as Dictionary<Number, Mesh> = {} as Dictionary<Number, Mesh>;
    // Under one roof, the squares that are open to the dark above it: from west, south to east, north. Empty without any.
    var shaft as Array<Number> = [] as Array<Number>;
    // The parts that a wall can have over it.
    var lofts as Array<Number> = [] as Array<Number>;
    // Boxes round the squares with a room's ceiling, under a higher roof.
    var lows as Array<Array<Number> > = [] as Array<Array<Number> >;
    // How much darker a high roof gets for each square that it is farther off.
    var haze as Float = HAZE_A_SQUARE;
    // Whether the whole level is under the sky, where the floor gets no darker from afar than `haze` says.
    var roofless as Boolean = false;
    // Whether what mirrors is a floor to walk on, in the box of `pool`.
    var polished as Boolean = false;
    // Whether only the emergency lamps burn.
    var alarmed as Boolean = false;
    // The tints, and which row of them each wall has, by the lamps that don't burn now. Empty if there are no others.
    private var mOther as Array<Array<Number> > = [] as Array<Array<Number> >;
    // In a level that also shows another time, what each of its parts was then, by their place in `parts`. The emergency lamps are that time's.
    var then as Array<Number> = [] as Array<Number>;
    // Whether any square is cut in half.
    var slanted as Boolean = false;
    // Whether its books hold what a tipped view shows.
    var tipped as Boolean = false;
    // The squares, from west, south to east, north, where the lights go out.
    var trap as Array<Number>;

    function initialize(n as Number) {
        var a = WatchUi.loadResource(levels()[n]) as Array;
        number = n;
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
        if (a.size() > 23 && a[23] == 0) {
            pits = a[24] as Array<Array<Number>?>;
            wire = a[25] as Array<Float>;
            tips = a[26] as Array<Array<Float> >;
            track = a[27] as Array<Number>;
            tipped = pits.size() + wire.size() + tips.size() + track.size() > 0;
        } else if (a.size() > 23) {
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
        mirrors = a[20] as Array<Array<Number>?>;
        pool = a[21] as Array<Number>;
        banks = a[22] as Array<Array<Number> >;
        books = [] as Array<Array<Array<Number> or Number>?>;
        var shelf = shelves()[n];
        for (var i = 0; i < shelf.size(); i++) { books.addAll(WatchUi.loadResource(shelf[i]) as Array<Array<Array<Number> or Number>?>); }
        if (a.size() > 28) {
            leaves = a[28] as Array<Number>;
            story = a[29] as Array;
            models = a[30] as Array<Number>;
            shaft = a[31] as Array<Number>;
            lofts = a[32] as Array<Number>;
            lows = a[33] as Array<Array<Number> >;
            mOther = a[34] as Array<Array<Number> >;
            haze = a[35] as Float;
            roofless = shaft.size() > 0 && shaft[0] == 0;
            mGlows = a[36] as Array<Number>;
            glows = mGlows.size() > 0;
            then = a[37] as Array<Number>;
            polished = a[38] as Boolean;
        } else {
            var door = parts.indexOf(DOOR_PART);
            leaves = [door, door, door, parts.indexOf(CRACK_PART)] as Array<Number>;
        }
        for (var i = 0; i < cells.size(); i++) {
            if (cells[i] < 0) { slanted = true; }
            if (cells[i] == CELL_PIT) { widen(i % LEVEL_WIDE, i / LEVEL_WIDE); }
        }
        for (var i = 0; i < cells.size(); i++) { links.add(walkable(i) || cells[i] < 0 ? leadingTo(i) : null); }
        if (wire.size() > 0) { (links[(wire[3] * LEVEL_WIDE + wire[2]).toNumber()] as Array<Number>).add((wire[1] * LEVEL_WIDE + wire[0]).toNumber()); }
    }

    // The tint of whoever is in the square of x, y.
    function glow(x as Float, y as Float) as Number {
        return mGlows[y.toNumber() * LEVEL_WIDE + x.toNumber()];
    }

    // As `glow`, but between those of the four squares whose middles are the nearest. Red and blue are blended as one number, in sixteenths.
    function glowBetween(x as Float, y as Float) as Number {
        var across = (x * 16).toNumber() - 8;
        var along = (y * 16).toNumber() - 8;
        var at = (along >> 4) * LEVEL_WIDE + (across >> 4);
        across &= 15;
        along &= 15;
        var all = mGlows;
        var a = all[at];
        var b = all[at + 1];
        var c = all[at + LEVEL_WIDE];
        var d = all[at + LEVEL_WIDE + 1];
        return blended(a & 0xFF00FF, b & 0xFF00FF, c & 0xFF00FF, d & 0xFF00FF, across, along, 0xFF00FF) | blended(a & 0xFF00, b & 0xFF00, c & 0xFF00, d & 0xFF00, across, along, 0xFF00);
    }

    private function blended(a as Number, b as Number, c as Number, d as Number, across as Number, along as Number, mask as Number) as Number {
        var near = ((a * (16 - across) + b * across) >> 4) & mask;
        var far = ((c * (16 - across) + d * across) >> 4) & mask;
        return ((near * (16 - along) + far * along) >> 4) & mask;
    }

    // What the watch draws from a square, of `books`, for a heading, or null if nobody can be there.
    function book(square as Number, sector as Number) as Array<Number>? {
        var some = books[square];
        if (some == null) { return null; }
        if (some[0] instanceof Array) { return some[sector] as Array<Number>; }
        var which = square * SECTORS + sector;
        if (which != mBookOf) {
            mBookOf = which;
            mBook = opened(some as Array<Number>, sector);
        }
        return mBook;
    }

    // As `bound` in art/bake.py packs them.
    private function opened(some as Array<Number>, sector as Number) as Array<Number> {
        var many = some[0];
        var words = (many + 31) / 32;
        var at = 1 + many + sector * (BOOK_HEAD + words);
        var out = some.slice(at, at + BOOK_HEAD) as Array<Number>;
        at += BOOK_HEAD;
        for (var first = 1; first <= many; first += 32) {
            var bits = some[at];
            at++;
            for (var i = first; bits != 0; i++) {
                if ((bits & 1) != 0) { out.add(some[i]); }
                bits = bits >> 1 & 0x7FFFFFFF;
            }
        }
        return out;
    }

    private function widen(x as Number, y as Number) as Void {
        if (x < hole[0]) { hole[0] = x; }
        if (y < hole[1]) { hole[1] = y; }
        if (x >= hole[2]) { hole[2] = x + 1; }
        if (y >= hole[3]) { hole[3] = y + 1; }
    }

    // Lights the walls by the emergency lamps, or by the others again.
    function alarm(on as Boolean) as Void {
        if (on == alarmed || mOther.size() == 0) { return; }
        alarmed = on;
        var rows = mOther[1];
        for (var i = 0; i < walls.size(); i++) {
            var wall = walls[i];
            walls[i] = wall & ~(31 << 19) | rows[i] << 19;
            rows[i] = wall >> 19 & 31;
        }
        var last = tints;
        tints = mOther[0];
        mOther[0] = last;
        if (mOther.size() > 2) {
            last = mGlows;
            mGlows = mOther[2];
            mOther[2] = last;
        }
    }

    function isLow(x as Float, y as Float) as Boolean {
        for (var i = 0; i < lows.size(); i++) {
            var box = lows[i];
            if (x >= box[0] && y >= box[1] && x < box[2] && y < box[3]) { return true; }
        }
        return false;
    }

    function inShaft(cell as Number) as Boolean {
        var x = cell % LEVEL_WIDE;
        var y = cell / LEVEL_WIDE;
        return shaft.size() > 0 && x >= shaft[0] && y >= shaft[1] && x < shaft[2] && y < shaft[3];
    }

    private function walkable(cell as Number) as Boolean {
        return cells[cell] > CELL_SOLID && cells[cell] != CELL_CRATE && cells[cell] != CELL_AIR && cells[cell] != CELL_PIT;
    }

    private function leadingTo(cell as Number) as Array<Number> {
        var from = [] as Array<Number>;
        for (var i = 3; i >= 0; i--) {
            var other = tall ? beside(cell, i) : cell + BESIDE[i];
            if (walkable(other) && (flat || (lay[other] >> (i ^ 1) & 1) != 0) && (!tall || beside(other, i ^ 1) == cell) && (cells[cell] >= 0 || !covers(cell, other))) { from.add(other); }
        }
        return from;
    }

    // Whether the solid half of a square that is cut in half lies along the edge to the one beside it.
    private function covers(cell as Number, other as Number) as Boolean {
        var cut = -cells[cell];
        var by = other - cell;
        return by.abs() == 1 ? by == CUT_X[cut] : by == CUT_Y[cut] * LEVEL_WIDE;
    }

    // How far a point is past the wall across a square, on the side of its solid half. `cut` is the square's kind.
    function past(cut as Number, x as Float, y as Float, column as Number, row as Number) as Float {
        return ((x - column - 0.5) * CUT_X[-cut] + (y - row - 0.5) * CUT_Y[-cut]) * ROOT_HALF;
    }

    // Whether a square of this kind stops what is at a point in it, doors aside.
    function stops(what as Number, x as Float, y as Float) as Boolean {
        return what == CELL_SOLID || what < 0 && past(what, x, y, x.toNumber(), y.toNumber()) > 0;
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
        if (train != null && (train as Train).hides(x, y, toX, toY)) { return false; }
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
                if (cell <= CELL_SOLID && stops(cell, x, y) || (cell >= CELL_DOOR && doorsNow[cell - CELL_DOOR].open < DOOR_OPEN_ENOUGH)) { return false; }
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
            if (cell <= CELL_SOLID && stops(cell, x, y) || (cell >= CELL_DOOR && doorsNow[cell - CELL_DOOR].open < DOOR_OPEN_ENOUGH)) { return false; }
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
    private static var mBlank as Array<Number> = [] as Array<Number>;
    var steps as Array<Number>;
    private var mNext as Array<Number>;
    private var mTodo as Array<Number> = [] as Array<Number>;
    private var mAt as Number = 0;
    private var mGoal as Number = -1;
    private var mWanted as Number = -1;
    private var mVersion as Number = 0;

    function initialize(cells as Number) {
        if (mBlank.size() != cells) {
            mBlank = new Array<Number>[cells];
            for (var i = 0; i < cells; i++) { mBlank[i] = FAR; }
        }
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
