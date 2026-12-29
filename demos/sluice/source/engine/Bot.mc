import Toybox.Lang;
import Toybox.Math;

const BOT_FIGHTS_FROM = 6.5;
const BOT_BACKS_FROM = 1.7;
const BOT_WEAK = 55;
const BOT_SHORT = 12;
const BOT_THINKS_MS = 400;
const BOT_ROCKETS_FROM = 2.5;
const BOT_ROCKETS_TO = 1.9;
const BOT_CROWD = 1.6;
const BOT_FETCHES = 7;

// Plays the game by itself behind the title.
(:extendedCode)
class Bot {
    private var mField as Field;
    private var mThink as Number = 0;

    function initialize(cells as Number) {
        mField = new Field(cells);
    }

    function advance(world as World, ms as Number) as Void {
        mThink -= ms;
        if (mThink <= 0) {
            mThink = BOT_THINKS_MS;
            mField.aim(want(world));
        }
        mField.work(world, FIELD_SQUARES);
        var foe = foeOf(world);
        if (foe != null) {
            var off = face(world, foe.x, foe.y);
            var gap = (foe.x - world.x).abs() + (foe.y - world.y).abs();
            if ((world.weapon == LAUNCHER) != wantsRockets(world, foe, gap)) { world.change(); }
            if (off.abs() < 0.5 && foe.equals(world.aimed())) { world.fire(); }
            world.walk = gap < BOT_BACKS_FROM ? -1.0 : 0.0;
            return;
        }
        var steps = mField.steps;
        var level = world.level;
        var at = level.cellAt(world.x, world.y, world.z);
        var to = at;
        for (var i = 0; i < 4; i++) {
            var beside = level.tall ? level.beside(at, i) : at + BESIDE[i];
            if (level.cells[at] < 0 && (level.links[at] as Array<Number>).indexOf(beside) < 0) { continue; }
            if (steps[beside] < steps[to] && (level.flat || (level.lay[at] >> i & 1) != 0)) { to = beside; }
        }
        var script = world.script;
        if (script != null) {
            if (script.rides) {
                face(world, script.wire[2] + 0.5, script.wire[3] + 0.5);
                return;
            }
            if (script.waits(world) && steps[(script.wire[3] * LEVEL_WIDE + script.wire[2]).toNumber()] < steps[at]) { world.fire(); }
        }
        var train = level.train;
        if (train != null && train.aboard) {
            if (train.moves()) {
                world.walk = 0.0;
                return;
            }
            if (!train.hasLeft()) { world.fire(); }
        }
        var off = face(world, to % LEVEL_WIDE + 0.5, to / LEVEL_WIDE % LEVEL_HIGH + 0.5);
        world.walk = off.abs() > 0.5 || to == at && steps[at] == FAR ? 0.0 : 1.0;
    }

    // For anything tough, two at once, or when the gun is empty, and never close enough to be caught by the blast.
    private function wantsRockets(world as World, foe as Monster, gap as Float) as Boolean {
        if (world.rockets <= 0 || gap < (world.weapon == LAUNCHER ? BOT_ROCKETS_TO : BOT_ROCKETS_FROM)) { return false; }
        if (foe.kind != DRONE || world.ammo <= 0) { return true; }
        for (var i = 0; i < world.monsters.size(); i++) {
            var m = world.monsters[i];
            if (!m.equals(foe) && m.dyingFor < 0 && (m.x - foe.x).abs() + (m.y - foe.y).abs() < BOT_CROWD) { return true; }
        }
        return false;
    }

    private function face(world as World, x as Float, y as Float) as Float {
        var off = Math.atan2(x - world.x, y - world.y).toFloat() - world.heading;
        while (off > TURN / 2) { off -= TURN; }
        while (off < -TURN / 2) { off += TURN; }
        var turn = off * 3;
        world.turn = turn > 1 ? 1.0 : turn < -1 ? -1.0 : turn;
        return off;
    }

    private function foeOf(world as World) as Monster? {
        var best = null as Monster?;
        var nearest = BOT_FIGHTS_FROM;
        for (var i = 0; i < world.monsters.size(); i++) {
            var m = world.monsters[i];
            if (!m.sees || m.dyingFor >= 0) { continue; }
            var gap = (m.x - world.x).abs() + (m.y - world.y).abs();
            if (gap < nearest) {
                nearest = gap;
                best = m;
            }
        }
        return best;
    }

    private function want(world as World) as Number {
        var item = null as Item?;
        if (world.health < BOT_WEAK) { item = nearest(world, ITEM_HEALTH); }
        if (item == null && world.ammo < BOT_SHORT) { item = nearest(world, ITEM_AMMO); }
        if (item == null && world.rockets < FIRST_ROCKETS) {
            item = nearest(world, ITEM_ROCKETS);
            if (item != null && world.field.steps[item.cell] > BOT_FETCHES) { item = null; }
        }
        if (item == null) { item = nearest(world, ITEM_KEY); }
        if (item != null) { return item.cell; }
        for (var i = 0; i < world.monsters.size(); i++) {
            if (world.monsters[i].kind == WARDEN) { return world.monsters[i].goal; }
        }
        var trap = world.level.trap;
        if (trap.size() > 0 && !world.sprung) { return (trap[1] + trap[3]) / 2 * LEVEL_WIDE + (trap[0] + trap[2]) / 2; }
        var train = world.level.train;
        if (train != null && !train.hasLeft()) { return train.row * LEVEL_WIDE + (train.nose - TRAIN_LONG).toNumber() + 1; }
        return world.level.cells.indexOf(CELL_EXIT);
    }

    private function nearest(world as World, kind as Number) as Item? {
        var steps = world.field.steps;
        var best = null as Item?;
        var least = FAR;
        for (var i = 0; i < world.items.size(); i++) {
            var item = world.items[i];
            var far = steps[item.cell];
            if (item.kind == kind && far < least) {
                least = far;
                best = item;
            }
        }
        return best;
    }
}
