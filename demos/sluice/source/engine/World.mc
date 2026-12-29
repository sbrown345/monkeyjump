import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const TURN = 6.2831855;
const WALK_SPEED = 3.2;
const TURN_SPEED = 2.2;
const RADIUS = 0.3;
const FLASH_MS = 110;
const LIGHT_MS = 260;
const RELOAD_MS = 420;
const AIM = 0.3;
const CLUB_REACH = 1.3;
const FULL_HEALTH = 100;
const FULL_AMMO = 60;
const FIRST_AMMO = 24;
const BOX_AMMO = 14;
const BOX_HEALTH = 35;
const PICKS_FROM = 0.6;
const GOO_HURTS = 6;
const GOO_MS = 600;
const SHOT_SPEED = 3.4;
const SHOT_REACH = 0.34;
const FAN = 0.24;
const SAYS_MS = 1800;
const REFUSES_MS = 2500;
const HURT_MS = 260;
const FIELD_SQUARES = 8;
const BUSY_FIELD_SQUARES = 3;

enum { GUN, LAUNCHER }
const SWAP_MS = 380;
const FULL_ROCKETS = 9;
const FIRST_ROCKETS = 3;
const PACK_ROCKETS = 2;
const ROCKET_RELOAD_MS = 1150;
// Out of rockets, the gun comes back once this long has been spent looking at the last one.
const EMPTY_MS = 700;
const ROCKET_SPEED = 6.0;
const ROCKET_STEP = 0.1;
const ROCKET_SIZE = 0.08;
const ROCKET_HURTS = 6;
const SPLASH = 2.0;
const SELF_SPLASH = 1.6;
const SELF_HURTS = 22;
const BLAST_MS = 520;
const PUFF_EVERY = 0.75;
const PUFF_MS = 340;
// Where it leaves the launcher, and how far it flies before it is in the middle of the view.
const LAUNCH_ASIDE = 0.17;
const LAUNCH_HEIGHT = 0.47;
const FLIGHT_HEIGHT = 0.63;
const SETTLES_IN = 1.5;
// The most a player steps up without a ramp.
const STEP_UP = 0.4;
const SHOVE_SPEED = 1.5;
// How far above or below the middle of something a shot still hits it.
const TALL_REACH = 0.75;
// How near the ramp a rocket flies up it.
const SKIMS = 0.35;
const CHAIN_MS = 170;
const CRACKS_WITHIN = 1.3;
const FLICKERS_MS = 900;
const FLICKER_EVERY_MS = 90;
const HINT_AFTER_MS = 2200;
const HINT_MS = 4500;

const ITEM_HEALTH = 0;
const ITEM_AMMO = 1;
const ITEM_KEY = 2;
const ITEM_ROCKETS = 3;

const OVER_NOT = 0;
const OVER_DEAD = 1;
const OVER_CLEAR = 2;

class Shot {
    var x as Float;
    var y as Float;
    var z as Float;
    var dx as Float;
    var dy as Float;
    var dz as Float;
    var cold as Boolean;
    var lights as Boolean = true;

    function initialize(x_ as Float, y_ as Float, z_ as Float, dx_ as Float, dy_ as Float, dz_ as Float, cold_ as Boolean) {
        cold = cold_;
        x = x_;
        y = y_;
        z = z_;
        dz = dz_;
        dx = dx_;
        dy = dy_;
    }
}

class Rocket {
    var x as Float;
    var y as Float;
    var z as Float;
    var dx as Float;
    var dy as Float;
    var dz as Float;
    var gone as Float = 0.0;
    var puffAt as Float = PUFF_EVERY;
    // How far to the right of the player it leaves.
    var aside as Float = LAUNCH_ASIDE;

    function initialize(x_ as Float, y_ as Float, z_ as Float, dx_ as Float, dy_ as Float, dz_ as Float) {
        x = x_;
        y = y_;
        z = z_;
        dz = dz_;
        dx = dx_;
        dy = dy_;
    }

    // How much of the way from the launcher to the middle of the view is left, from 1 to 0.
    function unsettled() as Float {
        return gone < SETTLES_IN ? 1 - gone / SETTLES_IN : 0.0;
    }
}

// What a rocket leaves behind: an explosion, or a puff of smoke.
class Remains {
    var x as Float;
    var y as Float;
    var height as Float;
    var smoke as Boolean;
    var age as Number = 0;

    function initialize(x_ as Float, y_ as Float, height_ as Float, smoke_ as Boolean) {
        x = x_;
        y = y_;
        height = height_;
        smoke = smoke_;
    }
}

class Item {
    var kind as Number;
    var x as Float;
    var y as Float;
    var z as Float;
    var cell as Number;

    function initialize(from as Array<Number>, level as Level) {
        kind = from[0];
        cell = from[2] * LEVEL_WIDE + from[1];
        x = from[1] + 0.5;
        y = from[2] % LEVEL_HIGH + 0.5;
        z = level.height(x, y, from[2] < LEVEL_HIGH ? 0.0 : level.raised);
    }
}

// Something that stands in the middle of a square: a barrel, or a brazier, which nothing sets off.
class Barrel {
    var x as Float;
    var y as Float;
    var z as Float;
    var cell as Number;
    // Milliseconds until it goes off, once something has set it off.
    var fuse as Number = -1;

    function initialize(from as Array<Number>, level as Level) {
        x = from[0] + 0.5;
        y = from[1] + 0.5;
        z = level.height(x, y, 0.0);
        cell = from[1] * LEVEL_WIDE + from[0];
    }
}

// Something of a level's script that stands in it: a picture, a glow or both.
typedef Solid as interface {
    function draw(dc as Graphics.Dc, walls as Walls, tint as Number) as Void;
};

class Prop {
    var x as Float;
    var y as Float;
    // Of its middle.
    var z as Float;
    // The first of so many pictures, or -1. From MODEL_FROM on, one of MODELS.
    var sprite as Number;
    var frames as Number;
    var size as Float;
    // How wide its light is, in squares, or 0.
    var glow as Float;
    var shown as Boolean;
    var facing as Float = 0.0;
    // Of one of MODELS.
    var pose as Number = 0;
    // What is drawn in place of a picture.
    var mesh as Solid?;

    function initialize(x_ as Float, y_ as Float, z_ as Float, sprite_ as Number, frames_ as Number, size_ as Float, glow_ as Float, shown_ as Boolean) {
        x = x_;
        y = y_;
        z = z_;
        sprite = sprite_;
        frames = frames_;
        size = size_;
        glow = glow_;
        shown = shown_;
    }
}

const MODEL_FROM = 100;

// The rules: everything that moves in a level, and nothing about how it looks.
class World {
    var level as Level;
    var x as Float;
    var y as Float;
    var z as Float;
    var heading as Float;
    // What the player asks for, from -1 to 1.
    var walk as Float = 0.0;
    var turn as Float = 0.0;
    var strafe as Float = 0.0;
    var health as Number = FULL_HEALTH;
    var ammo as Number = FIRST_AMMO;
    var rockets as Number = FIRST_ROCKETS;
    // The one in hand, or coming up while `swapFor` lasts.
    var weapon as Number = GUN;
    var swapFor as Number = 0;
    // The one that goes down as `weapon` comes up.
    var last as Number = GUN;
    // The weapons that a swipe goes through.
    var carries as Array<Number> = [GUN, LAUNCHER] as Array<Number>;
    // The kind of light that the last shot threw.
    var flashes as Number = MUZZLE_LIGHT;
    var sinceLaunch as Number = ROCKET_RELOAD_MS;
    var flying as Array<Rocket> = [] as Array<Rocket>;
    var blasts as Array<Remains> = [] as Array<Remains>;
    var puffs as Array<Remains> = [] as Array<Remains>;
    // Set by an explosion, for the view to pass on and clear.
    var shook as Boolean = false;
    var knowsSwipe as Boolean = true;
    var hasKey as Boolean = false;
    var sprung as Boolean = false;
    var barrels as Array<Barrel> = [] as Array<Barrel>;
    var flames as Array<Barrel> = [] as Array<Barrel>;
    var waysVersion as Number = 0;
    var over as Number = OVER_NOT;
    var kills as Number = 0;
    var many as Number;
    var ms as Number = 0;
    var flash as Number = 0;
    // How much longer the shot lights the room.
    var lightFor as Number = 0;
    var hurtFor as Number = 0;
    // Which way what hurt the player was, as `heading`, or null if it was all round them.
    var hurtWay as Float?;
    var stride as Float = 0.0;
    var says as String = "";
    var saysFor as Number = 0;
    // How long a heavy raises its arms before it swings.
    var warns as Number = WARNS_MS;
    var cue as Number = CUE_NONE;
    // Whether a sound starts in this frame, which holds the watch up (`Audio.play` in the profile), so that what can wait does.
    var busy as Boolean = false;
    var doors as Array<Door> = [] as Array<Door>;
    var monsters as Array<Monster> = [] as Array<Monster>;
    var warden as Monster?;
    var items as Array<Item> = [] as Array<Item>;
    var shots as Array<Shot> = [] as Array<Shot>;
    // The way to the player.
    var field as Field;
    // Which squares anyone could walk to. A red door isn't one before the player has the key.
    var ways as Array<Boolean> = [] as Array<Boolean>;
    // The same without doors, and each door's square, then which door it is.
    private var mOpen as Array<Boolean> = [] as Array<Boolean>;
    private var mDoorways as Array<Number> = [] as Array<Number>;
    var script as Script?;
    var props as Array<Prop> = [] as Array<Prop>;
    // Goes up when one appears, goes or moves to another square.
    var propsVersion as Number = 0;
    var lamps as Float = 1.0;
    // Whether there is a weapon in hand.
    var armed as Boolean = true;
    // Whether a script moves the player, who then neither does anything nor is hurt.
    var staged as Boolean = false;
    // Whether monsters come for a player they see, or hear shooting.
    var watchful as Boolean = true;
    var listens as Boolean = true;
    private var mReload as Number = 0;
    private var mHintFrom as Number = HINT_AFTER_MS;
    private var mHinted as Boolean = false;
    private var mGoo as Number = 0;
    private var mRefused as Number = 0;
    private var mSpeed as Float = 0.0;
    private var mTurning as Float = 0.0;
    private var mSideways as Float = 0.0;
    private var mSprungFor as Number = 0;
    private var mLeft as Number = 0;

    function initialize(even as Level) {
        level = even;
        x = level.start[0] + 0.5;
        y = level.start[1] + 0.5;
        z = level.height(x, y, 0.0);
        field = new Field(level.cells.size());
        for (var i = 0; i < level.doors.size(); i++) { doors.add(new Door(level.doors[i], level)); }
        for (var i = 0; i < level.monsters.size(); i++) { monsters.add(new Monster(level.monsters[i], i, level)); }
        for (var i = 0; i < monsters.size(); i++) {
            if (monsters[i].kind == WARDEN) { warden = monsters[i]; }
        }
        for (var i = 0; i < level.items.size(); i++) { items.add(new Item(level.items[i], level)); }
        for (var i = 0; i < level.barrels.size(); i++) {
            barrels.add(new Barrel(level.barrels[i], level));
            level.cells[barrels[i].cell] = CELL_BARREL;
        }
        for (var i = 0; i < level.flames.size(); i++) { flames.add(new Barrel(level.flames[i], level)); }
        for (var i = 0; i < level.chains.size(); i++) { flames.add(hung(level.chains[i])); }
        script = scriptFor(level);
        many = monsters.size();
        survey();
        heading = (Math.PI * level.start[2] / 180).toFloat();
    }

    private function hung(at as Array<Float>) as Barrel {
        var lamp = new Barrel([at[0].toNumber(), at[1].toNumber()] as Array<Number>, level);
        lamp.z = at[2];
        lamp.cell += CELLS;
        return lamp;
    }

    function calm() as Boolean {
        return !busy && lightFor <= 0 && swapFor <= 0 && flying.size() + blasts.size() + shots.size() == 0;
    }

    function sound(want as Number) as Void {
        if (want > cue) { cue = want; }
    }

    function say(words as String) as Void {
        says = words;
        saysFor = SAYS_MS;
    }

    function refuse() as Void {
        if (mRefused > 0) { return; }
        mRefused = REFUSES_MS;
        say("RED KEY NEEDED");
        sound(CUE_LOCKED);
    }

    function hurt(much as Number, fromX as Float, fromY as Float) as Void {
        if (over != OVER_NOT || staged) { return; }
        health -= much;
        hurtFor = HURT_MS;
        hurtWay = fromX == x && fromY == y ? null : Math.atan2(fromX - x, fromY - y).toFloat();
        sound(CUE_HURT);
        if (health > 0) { return; }
        health = 0;
        over = OVER_DEAD;
        sound(CUE_DEAD);
    }

    // The one monster in the sights, or null.
    function aimed() as Monster? {
        var s = Math.sin(heading).toFloat();
        var c = Math.cos(heading).toFloat();
        var best = null as Monster?;
        var nearest = 99.0;
        for (var i = 0; i < monsters.size(); i++) {
            var m = monsters[i];
            if (m.dyingFor >= 0) { continue; }
            var dx = m.x - x;
            var dy = m.y - y;
            var ahead = dx * s + dy * c;
            if (ahead < 0.2 || ahead > nearest) { continue; }
            var aside = (dx * c - dy * s).abs();
            if (aside > MONSTER_SIZE[m.kind] / 2 + 0.04 * ahead || !level.clear(x, y, z + EYE, m.x, m.y, m.z + CHEST, doors)) { continue; }
            nearest = ahead;
            best = m;
        }
        if (weapon == GUN && ammo <= 0 && nearest > CLUB_REACH) { return null; }
        return best;
    }

    function fire() as Void {
        if (swapFor > 0 || over != OVER_NOT || staged || script != null && (script as Script).grab(self) || !armed) { return; }
        if (weapon == LAUNCHER) {
            if (sinceLaunch >= ROCKET_RELOAD_MS) { launch(); }
            return;
        }
        if (mReload > 0) { return; }
        if (weapon > LAUNCHER || script != null && (script as Script).owns(weapon)) {
            mReload = (script as Script).shoot(self);
            return;
        }
        mReload = RELOAD_MS;
        flashes = MUZZLE_LIGHT;
        var loaded = ammo > 0;
        if (loaded) {
            ammo--;
            flash = FLASH_MS;
            lightFor = LIGHT_MS;
        }
        sound(loaded ? CUE_SHOT : CUE_EMPTY);
        var m = aimed();
        var barrel = loaded ? barrelBefore(m) : null;
        if (barrel != null) {
            barrel.fuse = 0;
        } else if (m != null) {
            strike(m, 1);
        }
        if (loaded) { hear(); }
    }

    // The barrel in the sights, if it is nearer than what is aimed at.
    function barrelBefore(m as Monster?) as Barrel? {
        var s = Math.sin(heading).toFloat();
        var c = Math.cos(heading).toFloat();
        var best = null as Barrel?;
        var nearest = m == null ? 99.0 : (m.x - x) * s + (m.y - y) * c;
        for (var i = 0; i < barrels.size(); i++) {
            var b = barrels[i];
            var ahead = (b.x - x) * s + (b.y - y) * c;
            if (ahead < 0.2 || ahead > nearest || ((b.x - x) * c - (b.y - y) * s).abs() > BARREL_WIDE / 2 + 0.03 * ahead) { continue; }
            if (!level.clear(x, y, z + EYE, b.x, b.y, b.z + CHEST, doors)) { continue; }
            nearest = ahead;
            best = b;
        }
        return best;
    }

    function strike(m as Monster, much as Number) as Void {
        if (!m.hit(much)) {
            sound(CUE_PAIN);
            return;
        }
        kills++;
        sound(CUE_KILL);
        if (script != null) { (script as Script).notice(A_KILL, m.group, self); }
        if (m.kind == WARDEN) { say("THE WAY OUT IS OPEN"); }
    }

    function hear() as Void {
        if (!listens) { return; }
        var steps = field.steps;
        for (var i = 0; i < monsters.size(); i++) {
            if (steps[monsters[i].goal] <= HEARS_FROM && !monsters[i].deaf) { monsters[i].awake = true; }
        }
    }

    function change() as Void {
        if (swapFor > 0 || over != OVER_NOT || staged || !armed) { return; }
        var from = carries.indexOf(weapon);
        var to = weapon;
        for (var i = 1; i < carries.size() && to == weapon; i++) {
            var next = carries[(from + i) % carries.size()];
            if (next == GUN || (next == LAUNCHER ? rockets > 0 : (script as Script).hasLoads(next, self))) { to = next; }
        }
        if (to == weapon) {
            say(NO_ROCKETS);
            sound(CUE_EMPTY);
            return;
        }
        if (says.equals(SWIPE_HINT)) { saysFor = 0; }
        last = weapon;
        weapon = to;
        swapFor = SWAP_MS;
        sound(CUE_SWAP);
    }

    private function launch() as Void {
        if (rockets <= 0) { return; }
        rockets--;
        sinceLaunch = 0;
        var dx = Math.sin(heading).toFloat();
        var dy = Math.cos(heading).toFloat();
        var dz = 0.0;
        var m = aimed();
        if (m != null) {
            dx = m.x - x;
            dy = m.y - y;
            var far = Math.sqrt(dx * dx + dy * dy).toFloat();
            dx /= far;
            dy /= far;
            if (!level.flat) { dz = (m.z + MONSTER_HEIGHT[m.kind] - z - FLIGHT_HEIGHT) / far; }
        }
        var r = new Rocket(x, y, z + FLIGHT_HEIGHT, dx, dy, dz);
        if (script != null) { r.aside = (script as Script).launchAside; }
        flying.add(r);
        sound(CUE_LAUNCH);
        hear();
    }

    private function soar(step as Number) as Void {
        for (var i = blasts.size() - 1; i >= 0; i--) {
            blasts[i].age += step;
            if (blasts[i].age >= BLAST_MS) { blasts.remove(blasts[i]); }
        }
        for (var i = puffs.size() - 1; i >= 0; i--) {
            puffs[i].age += step;
            if (puffs[i].age >= PUFF_MS) { puffs.remove(puffs[i]); }
        }
        for (var i = flying.size() - 1; i >= 0; i--) {
            var r = flying[i];
            var far = ROCKET_SPEED * step / 1000;
            var free = clearFor(r, far);
            var stopped = free < far;
            var struck = null as Monster?;
            // Nearest first, however long the frame was.
            for (var k = 0; k < monsters.size(); k++) {
                var m = monsters[k];
                if (m.dyingFor >= 0) { continue; }
                var ex = m.x - r.x;
                var ey = m.y - r.y;
                var along = ex * r.dx + ey * r.dy;
                along = along < 0 ? 0.0 : along > free ? free : along;
                ex -= r.dx * along;
                ey -= r.dy * along;
                var reach = MONSTER_SIZE[m.kind] / 2 + ROCKET_SIZE;
                if (ex * ex + ey * ey > reach * reach || (r.z - m.z - MONSTER_HEIGHT[m.kind]).abs() > TALL_REACH) { continue; }
                free = along > reach ? along - reach : 0.0;
                struck = m;
            }
            for (var k = 0; k < barrels.size(); k++) {
                var b = barrels[k];
                var along = (b.x - r.x) * r.dx + (b.y - r.y) * r.dy;
                if (along < 0 || along > free || ((b.x - r.x) * r.dy - (b.y - r.y) * r.dx).abs() > BARREL_WIDE / 2 || (r.z - b.z).abs() > TALL_REACH) { continue; }
                free = along;
                struck = null;
                stopped = true;
            }
            r.x += r.dx * free;
            r.y += r.dy * free;
            r.z += r.dz * free;
            if (!level.flat && r.z < level.raised + SKIMS && level.cells[r.y.toNumber() * LEVEL_WIDE + r.x.toNumber()] == CELL_RAMP) {
                var least = level.height(r.x, r.y, r.z) + SKIMS;
                if (r.z < least) { r.z = least; }
            }
            r.gone += free;
            if (stopped && script != null && (script as Script).passes(r)) { continue; }
            if (stopped || struck != null) {
                flying.remove(r);
                explode(r.x, r.y, r.z, r.dx, r.dy, struck);
            } else if (r.gone >= r.puffAt) {
                r.puffAt = r.gone + PUFF_EVERY;
                var off = r.unsettled();
                puffs.add(new Remains(r.x + r.dy * off * r.aside, r.y - r.dx * off * r.aside, r.z + off * (LAUNCH_HEIGHT - FLIGHT_HEIGHT), true));
            }
        }
    }

    private function clearFor(r as Rocket, far as Float) as Float {
        var many = (far / ROCKET_STEP).toNumber() + 1;
        if (level.tall) {
            var atX = r.x;
            var atY = r.y;
            var atZ = r.z;
            var dx = r.dx * far / many;
            var dy = r.dy * far / many;
            var dz = r.dz * far / many;
            var cells = level.cells;
            for (var k = 1; k <= many; k++) {
                atX += dx;
                atY += dy;
                atZ += dz;
                // It skims the steps, so those don't stop it.
                if (cells[atY.toNumber() * LEVEL_WIDE + atX.toNumber()] == CELL_RAMP && atZ < level.raised) { continue; }
                if (!level.open(atZ - dz, atX, atY, atZ)) { return far * (k - 1) / many; }
            }
            return far;
        }
        for (var k = 1; k <= many; k++) {
            var toX = r.x + r.dx * far * k / many;
            var toY = r.y + r.dy * far * k / many;
            var cell = toY.toNumber() * LEVEL_WIDE + toX.toNumber();
            var what = level.cells[cell];
            if (level.train != null && (level.train as Train).holds(toX, toY)) { return far * (k - 1) / many; }
            if (what <= CELL_SOLID && level.stops(what, toX, toY) || (what >= CELL_DOOR && doors[what - CELL_DOOR].open < DOOR_OPEN_ENOUGH)) { return far * (k - 1) / many; }
            if (!level.flat && r.z < RAISED && (level.lay[cell] & LAY_RAISED) != 0) { return far * (k - 1) / many; }
        }
        return far;
    }

    private function explode(bx as Float, by as Float, bz as Float, alongX as Float, alongY as Float, struck as Monster?) as Void {
        blasts.add(new Remains(bx, by, bz, false));
        puffs = [] as Array<Remains>;
        shook = true;
        sound(CUE_BOOM);
        for (var i = 0; i < monsters.size(); i++) {
            var m = monsters[i];
            if (m.dyingFor >= 0) { continue; }
            var dx = m.x - bx;
            var dy = m.y - by;
            var dz = m.z + FLIGHT_HEIGHT - bz;
            var far = Math.sqrt(dx * dx + dy * dy).toFloat();
            var gap = far + dz.abs() / 2 - MONSTER_SIZE[m.kind] / 2;
            var much = gap <= 0 || m.equals(struck) ? 1.0 : 1 - gap / SPLASH;
            if (much <= 0 || (!m.equals(struck) && !level.clear(bx, by, bz, m.x, m.y, m.z + CHEST, doors))) { continue; }
            strike(m, Math.ceil(ROCKET_HURTS * much).toNumber());
            if (far < 0.05) {
                m.push(alongX, alongY, much);
            } else {
                m.push(dx / far, dy / far, much);
            }
        }
        for (var i = 0; i < barrels.size(); i++) {
            var b = barrels[i];
            if (b.fuse < 0 && (b.x - bx).abs() + (b.y - by).abs() < SPLASH && (b.z - bz).abs() < SPLASH / 2) { b.fuse = CHAIN_MS; }
        }
        for (var i = 0; i < doors.size(); i++) {
            var d = doors[i];
            if (d.breaks() && d.open < 1 && (d.x + 0.5 - bx).abs() + (d.y + 0.5 - by).abs() < CRACKS_WITHIN) {
                if (level.train == null || (level.train as Train).row != d.y) { crumble(d); }
            }
        }
        var ownX = x - bx;
        var ownY = y - by;
        var ownZ = z + FLIGHT_HEIGHT - bz;
        var near = 1 - Math.sqrt(ownX * ownX + ownY * ownY + ownZ * ownZ).toFloat() / SELF_SPLASH;
        if (near > 0 && level.clear(bx, by, bz, x, y, z + EYE, doors)) { hurt((SELF_HURTS * near).toNumber() + 1, bx, by); }
    }

    private function crumble(d as Door) as Void {
        d.open = 1.0;
        unlock();
        if (script != null) { (script as Script).notice(A_BREAK, doors.indexOf(d), self); }
        for (var k = 0; k < 3; k++) { puffs.add(new Remains(d.x + 0.25 + 0.25 * k, d.y + 0.25 + 0.2 * k, d.z + 0.4 + 0.3 * k, true)); }
    }

    // A train goes through a cracked wall.
    function smash(d as Door) as Void {
        blasts.add(new Remains(d.x + 0.5, d.y + 0.5, 0.7, false));
        shook = true;
        sound(CUE_BOOM);
        crumble(d);
    }

    // One at a time, so that a row of them goes off like a string of crackers, and no frame has two explosions to work out.
    private function burn(step as Number) as Void {
        var gone = null as Barrel?;
        for (var i = 0; i < barrels.size(); i++) {
            var b = barrels[i];
            if (b.fuse < 0) { continue; }
            b.fuse = b.fuse > step ? b.fuse - step : 0;
            if (b.fuse == 0) { gone = b; }
        }
        if (gone == null) { return; }
        barrels.remove(gone);
        level.cells[gone.cell] = CELL_FLOOR;
        mOpen[gone.cell] = true;
        unlock();
        explode(gone.x, gone.y, gone.z + CHEST, 0.0, 1.0, null);
    }

    // Stops at once, for a finger that turned out to be swiping.
    function halt() as Void {
        walk = 0.0;
        turn = 0.0;
        strafe = 0.0;
        mSpeed = 0.0;
        mTurning = 0.0;
        mSideways = 0.0;
    }

    function shoot(from as Monster, dx as Float, dy as Float) as Void {
        sound(CUE_SPIT);
        var high = from.z + SHOT_HEIGHT;
        var gap = (x - from.x).abs() + (y - from.y).abs();
        var dz = level.flat && z < STEP_UP ? 0.0 : (z + CHEST - high) * (dx.abs() + dy.abs()) / gap;
        shots.add(new Shot(from.x, from.y, high, dx, dy, dz, from.kind == WARDEN));
        if (from.kind == WARDEN) {
            shots.add(new Shot(from.x, from.y, high, dx + dy * FAN, dy - dx * FAN, dz, true));
            shots.add(new Shot(from.x, from.y, high, dx - dy * FAN, dy + dx * FAN, dz, true));
            if (level.tall) {
                // Side by side as they are, the middle one's light does for all three.
                shots[shots.size() - 1].lights = false;
                shots[shots.size() - 2].lights = false;
            }
        }
    }

    function claimed(cell as Number) as Boolean {
        if (level.train != null && (level.train as Train).covers(cell)) { return true; }
        for (var i = 0; i < monsters.size(); i++) {
            if (monsters[i].goal == cell && monsters[i].dyingFor < 0) { return true; }
        }
        return false;
    }

    function survey() as Void {
        var cells = level.cells;
        var open = [] as Array<Boolean>;
        mOpen = open;
        mDoorways = [] as Array<Number>;
        for (var i = 0, end = cells.size(); i < end; i++) {
            var what = cells[i];
            open.add(what > CELL_SOLID && what < CELL_DOOR && what != CELL_CRATE && what != CELL_BARREL && what != CELL_AIR && what != CELL_PIT);
            if (what >= CELL_DOOR) { mDoorways.add(i).add(what - CELL_DOOR); }
        }
        unlock();
    }

    function unlock() as Void {
        ways = mOpen.slice(0, null);
        for (var i = 0; i < mDoorways.size(); i += 2) { ways[mDoorways[i]] = passes(doors[mDoorways[i + 1]]); }
        var train = level.train;
        // Only what stands still is worth a way round, and the open wagon can be walked over.
        for (var i = 0; train != null && !train.moves() && i < LEVEL_WIDE; i++) {
            if (i < train.nose && i + 1 > train.nose - CAB_LONG) { ways[train.row * LEVEL_WIDE + i] = false; }
        }
        waysVersion++;
    }

    private function passes(door as Door) as Boolean {
        return door.kind == RED_DOOR ? hasKey : door.kind == TRAP_DOOR ? sprung : door.kind == PLAIN_DOOR || door.released || door.open > 0;
    }

    // Whether the lamps are out right now. They flicker first.
    function dark() as Boolean {
        return sprung && mLeft > 0 && (mSprungFor > FLICKERS_MS || mSprungFor / FLICKER_EVERY_MS % 3 != 0);
    }

    // How much of the lamps' light there is.
    function brightness() as Float {
        return !dark() ? lamps : script == null ? DARK_PART : (script as Script).dark();
    }

    // Puts the lights out and opens the trap's door once the player is far enough in, until what came through it is dead.
    private function spring(step as Number) as Void {
        var trap = level.trap;
        if (trap.size() == 0) { return; }
        if (sprung) {
            mSprungFor += step;
            if (mLeft == 0) { return; }
            mLeft = 0;
            for (var i = 0; i < monsters.size(); i++) {
                if (monsters[i].trapped && monsters[i].dyingFor < 0) { mLeft++; }
            }
            if (mLeft == 0) { say("LIGHTS ON"); }
            return;
        }
        if (x < trap[0] || y < trap[1] || x >= trap[2] + 1 || y >= trap[3] + 1) { return; }
        sprung = true;
        mLeft = 1;
        say("LIGHTS OUT");
        sound(CUE_POWER);
        unlock();
        for (var i = 0; i < monsters.size(); i++) {
            if (monsters[i].trapped) { monsters[i].awake = true; }
        }
    }

    function hasWarden() as Boolean {
        for (var i = 0; i < monsters.size(); i++) {
            if (monsters[i].kind == WARDEN) { return true; }
        }
        return false;
    }

    // `step` is held back in long frames. Rockets are the cause of many, so they go by `real` time, or their reload and flight would drag.
    function advance(step as Number, real as Number) as Void {
        var t = step / 1000.0;
        busy = cue != CUE_NONE;
        ms += step;
        mReload -= step;
        flash -= step;
        lightFor -= step;
        swapFor -= real;
        sinceLaunch += real;
        hurtFor -= step;
        saysFor -= step;
        mRefused -= step;
        move(t);
        if (script != null) { (script as Script).advance(step, self); }
        if (weapon == LAUNCHER && rockets <= 0 && sinceLaunch > EMPTY_MS) { change(); }
        if (staged) { mHintFrom = ms + HINT_AFTER_MS; }
        if (!knowsSwipe && !mHinted && ms > mHintFrom && rockets > 0) {
            mHinted = true;
            say(SWIPE_HINT);
            saysFor = HINT_MS;
        }
        for (var i = 0; i < doors.size(); i++) { doors[i].advance(step, self); }
        for (var i = monsters.size() - 1; i >= 0; i--) {
            if (!monsters[i].advance(step, self)) { monsters.remove(monsters[i]); }
        }
        fly(t);
        soar(real);
        gather();
        tread(step);
        burn(real);
        spring(step);
        if (!staged) {
            var cell = level.cellAt(x, y, z);
            // Nothing walks to where the player is carried over a pit.
            if (level.links[cell] != null) { field.aim(cell); }
        }
        if (!busy) { field.work(self, flying.size() + blasts.size() > 0 ? BUSY_FIELD_SQUARES : FIELD_SQUARES); }
    }

    private function move(t as Float) as Void {
        var ease = t * 9;
        if (ease > 1) { ease = 1.0; }
        var most = walk != 0 && strafe != 0 ? WALK_SPEED * 0.71 : WALK_SPEED;
        mSpeed += (walk * most - mSpeed) * ease;
        mSideways += (strafe * most - mSideways) * ease;
        if (staged) {
            halt();
            return;
        }
        mTurning += (turn * TURN_SPEED - mTurning) * ease;
        heading += mTurning * t;
        // Kept from 0 to one turn, as the walls are listed by it.
        if (heading < 0) { heading += TURN; }
        if (heading >= TURN) { heading -= TURN; }
        if (riding() || staged) { return; }
        stride += (mSpeed.abs() + mSideways.abs()) * t;
        var sin = Math.sin(heading).toFloat();
        var cos = Math.cos(heading).toFloat();
        var dx = (sin * mSpeed + cos * mSideways) * t;
        var dy = (cos * mSpeed - sin * mSideways) * t;
        // Only the side that goes ahead can meet anything.
        var side = dx < 0 ? -RADIUS : RADIUS;
        // Without ledges to come down from, wherever the player already reaches is free.
        var even = level.flat || level.tall;
        var goes = even && (x + dx + side).toNumber() == (x + side).toNumber() || free(x + dx + side, y - RADIUS) && free(x + dx + side, y + RADIUS);
        if (!goes && script != null) { goes = (script as Script).opens(self, x + dx + side, y); }
        if (goes) { x += dx; }
        side = dy < 0 ? -RADIUS : RADIUS;
        if (even && (y + dy + side).toNumber() == (y + side).toNumber() || free(x - RADIUS, y + dy + side) && free(x + RADIUS, y + dy + side) || script != null && (script as Script).opens(self, x, y + dy + side)) {
            y += dy;
        } else {
            goes = false;
        }
        if (level.slanted) { skirt(); }
        if (level.flat) { return; }
        if (!goes) { shove(t); }
        var foot = level.height(x, y, z);
        // Up a ramp at once, and off a ledge at the speed of a short fall.
        z = z - FALL_SPEED * t > foot ? z - FALL_SPEED * t : foot;
    }

    // Keeps the player's sides out of walls at 45 degrees, straight out from their nearest point, and so lets them slide along.
    private function skirt() as Void {
        var cells = level.cells;
        var west = (x - RADIUS).toNumber();
        var east = (x + RADIUS).toNumber();
        var north = (y + RADIUS).toNumber();
        for (var row = (y - RADIUS).toNumber(); row <= north; row++) {
            for (var column = west; column <= east; column++) {
                var what = cells[row * LEVEL_WIDE + column];
                if (what >= 0) { continue; }
                var past = level.past(what, x, y, column, row);
                if (past < -RADIUS || past >= RADIUS) { continue; }
                // How far along the wall from its middle the player is, no farther than its ends.
                var sideX = CUT_X[-what] * ROOT_HALF;
                var sideY = CUT_Y[-what] * ROOT_HALF;
                var along = (y - row - 0.5) * sideX - (x - column - 0.5) * sideY;
                along = along > ROOT_HALF ? ROOT_HALF : along < -ROOT_HALF ? -ROOT_HALF : along;
                var dx = x - column - 0.5 + along * sideY;
                var dy = y - row - 0.5 - along * sideX;
                var gap = Math.sqrt(dx * dx + dy * dy).toFloat();
                if (gap >= RADIUS || gap < 0.001) { continue; }
                x += dx / gap * (RADIUS - gap);
                y += dy / gap * (RADIUS - gap);
            }
        }
    }

    function riding() as Boolean {
        return script != null && (script as Script).rides;
    }

    // Away from a ledge that has just been stepped off and is still within reach.
    private function shove(t as Float) as Void {
        var west = (fits(x - RADIUS, y - RADIUS) ? 0 : 1) + (fits(x - RADIUS, y + RADIUS) ? 0 : 1);
        var east = (fits(x + RADIUS, y - RADIUS) ? 0 : 1) + (fits(x + RADIUS, y + RADIUS) ? 0 : 1);
        if (west + east == 0) { return; }
        var south = (fits(x - RADIUS, y - RADIUS) ? 0 : 1) + (fits(x + RADIUS, y - RADIUS) ? 0 : 1);
        var north = west + east - south;
        var toX = x + (west > east ? 1 : west < east ? -1 : 0) * SHOVE_SPEED * t;
        var toY = y + (south > north ? 1 : south < north ? -1 : 0) * SHOVE_SPEED * t;
        if (fits(toX, y)) { x = toX; }
        if (fits(x, toY)) { y = toY; }
    }

    private function free(cx as Float, cy as Float) as Boolean {
        return level.flat ? floorAt(cx, cy) : fits(cx, cy);
    }

    function floorAt(cx as Float, cy as Float) as Boolean {
        var what = level.cells[cy.toNumber() * LEVEL_WIDE + cx.toNumber()];
        // `skirt` keeps the player off the wall itself. From behind it, all of the square is solid.
        if (what < 0) { return level.past(what, x, y, cx.toNumber(), cy.toNumber()) < 0; }
        return what != CELL_SOLID && what != CELL_CRATE && what != CELL_BARREL && what != CELL_PIT && (what < CELL_DOOR || doors[what - CELL_DOOR].open >= DOOR_OPEN_ENOUGH);
    }

    // Whether the player's side can be at a place: not in a wall, nor over a floor too high to step on to, nor across a ramp's low wall.
    private function fits(cx as Float, cy as Float) as Boolean {
        if (level.tall) {
            var cell = level.cellAt(cx, cy, z);
            // On the gallery, or at the head of the steps, whatever has no floor up there has a railing.
            if (cell < CELLS && level.cells[cell] != CELL_RAMP && z > level.raised - STEP_UP) { return false; }
        }
        if (!floorAt(cx, cy) || level.height(cx, cy, z) > z + STEP_UP) { return false; }
        var row = cy.toNumber() * LEVEL_WIDE;
        return !level.fenced(row + x.toNumber(), row + cx.toNumber());
    }

    function canSlide(fromX as Float, fromY as Float, toX as Float, toY as Float, up as Float) as Boolean {
        if (!floorAt(toX, toY) || level.cells[toY.toNumber() * LEVEL_WIDE + toX.toNumber()] < 0) { return false; }
        var from = level.cellAt(fromX, fromY, up);
        var to = level.cellAt(toX, toY, up);
        if (level.tall && from != to && (level.beside(from, 0) != to && level.beside(from, 1) != to && level.beside(from, 2) != to && level.beside(from, 3) != to)) { return false; }
        return from == to || level.leads(from, to);
    }

    private function fly(t as Float) as Void {
        var far = SHOT_SPEED * t;
        var chest = z + CHEST;
        for (var i = shots.size() - 1; i >= 0; i--) {
            var shot = shots[i];
            var wasX = shot.x;
            var wasY = shot.y;
            var wasZ = shot.z;
            var toX = wasX + shot.dx * far;
            var toY = wasY + shot.dy * far;
            var toZ = wasZ + shot.dz * far;
            shot.x = toX;
            shot.y = toY;
            shot.z = toZ;
            if (level.tall && !level.open(wasZ, toX, toY, toZ)) {
                shots.remove(shot);
                continue;
            }
            var dx = toX - x;
            var dy = toY - y;
            if (dx * dx + dy * dy < SHOT_REACH * SHOT_REACH && (toZ - chest).abs() < TALL_REACH) {
                hurt(SHOT_HURTS, x - shot.dx, y - shot.dy);
                shots.remove(shot);
                continue;
            }
            if (level.tall) { continue; }
            if (level.train != null && (level.train as Train).holds(toX, toY)) {
                shots.remove(shot);
                continue;
            }
            var what = level.cells[toY.toNumber() * LEVEL_WIDE + toX.toNumber()];
            if (what <= CELL_SOLID && level.stops(what, toX, toY) || (what >= CELL_DOOR && doors[what - CELL_DOOR].open < DOOR_OPEN_ENOUGH) || (!level.flat && toZ < RAISED && toZ < level.height(toX, toY, 0.0))) { shots.remove(shot); }
        }
    }

    private function gather() as Void {
        for (var i = items.size() - 1; i >= 0; i--) {
            var item = items[i];
            if ((item.x - x).abs() > PICKS_FROM || (item.y - y).abs() > PICKS_FROM || (item.z - z).abs() > STEP_UP) { continue; }
            if (item.kind == ITEM_HEALTH) {
                if (health >= FULL_HEALTH) { continue; }
                health = health + BOX_HEALTH > FULL_HEALTH ? FULL_HEALTH : health + BOX_HEALTH;
                sound(CUE_PICKUP);
            } else if (item.kind == ITEM_AMMO) {
                if (ammo >= FULL_AMMO) { continue; }
                ammo = ammo + BOX_AMMO > FULL_AMMO ? FULL_AMMO : ammo + BOX_AMMO;
                sound(CUE_PICKUP);
            } else if (item.kind == ITEM_ROCKETS) {
                if (rockets >= FULL_ROCKETS) { continue; }
                rockets = rockets + PACK_ROCKETS > FULL_ROCKETS ? FULL_ROCKETS : rockets + PACK_ROCKETS;
                say(knowsSwipe ? MORE_ROCKETS : SWIPE_HINT);
                sound(CUE_ROCKETS);
            } else {
                hasKey = true;
                unlock();
                say("RED KEY");
                sound(CUE_KEY);
            }
            items.remove(item);
            if (script != null) { (script as Script).notice(A_PICKUP, item.kind, self); }
        }
    }

    private function tread(step as Number) as Void {
        var what = level.cells[level.cellAt(x, y, z)];
        mGoo = what == CELL_GOO ? mGoo - step : 0;
        if (mGoo < 0) {
            mGoo = GOO_MS;
            hurt(GOO_HURTS, x, y);
        }
        if (what != CELL_EXIT || over != OVER_NOT) { return; }
        if (hasWarden()) {
            if (saysFor <= 0) { say("KILL THE WARDEN FIRST"); }
            return;
        }
        over = OVER_CLEAR;
        sound(CUE_CLEAR);
    }
}
