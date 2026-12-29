import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const FLICKER_MS_EACH = 70;
// A failing lamp, by FLICKER_MS_EACH: a bit for each time that it is out.
const FAILS = 0x2C10A06;
const FAILS_LONG = 32;
const FAILING = 0.62;
// Enough to still tell the walkway from the coolant.
const LIGHTS_OUT = 0.42;
const FOUND_MS = 2500;
const FLOATS = 0.05;
// In frames.
const FLOATS_EVERY = 3;

// What these two rooms do by themselves: a lamp that fails, pickups that float and a door that looks like a wall.
class Rooms extends Script {
    var found as Boolean = false;
    private var mFoundAt as Number = 0;
    var movers as Movers?;
    private var mWorld as WeakReference?;
    private var mSince as Number = 0;
    private var mFreed as Boolean = false;

    function initialize(level as Level) {
        Script.initialize(level);
        if (level.roof > LEDGE_HIGH + WALL) { movers = new Movers(level); }
    }

    function brights() as Array<Float> {
        return [FAILING, LIGHTS_OUT] as Array<Float>;
    }

    function dark() as Float {
        return LIGHTS_OUT;
    }

    private function float(world as World) as Void {
        var up = FLOATS * (1 + Math.sin(world.ms / 330.0).toFloat());
        var items = world.items;
        for (var i = items.size() - 1; i >= 0; i--) { items[i].z = items[i].y.toNumber() == LEDGE[1] && movers != null ? LEDGE_HIGH + up : up; }
    }

    // What the lift is for.
    private function stock(world as World) as Void {
        if (movers == null) { return; }
        world.items.add(new Item([ITEM_ROCKETS, LEDGE[0] + 1, LEDGE[1]] as Array<Number>, world.level));
    }

    function opens(world as World, x as Float, y as Float) as Boolean {
        return movers != null && (movers as Movers).opens(world, x, y);
    }

    function extras() as Array<Array<Float> > {
        var world = mWorld == null ? null : (mWorld as WeakReference).get() as World?;
        return movers == null || world == null ? [] as Array<Array<Float> > : (movers as Movers).places(world);
    }

    function panel(walls as Walls, lights as Lights, i as Number) as Array<Numeric>? {
        return (movers as Movers).panel(walls, lights, i);
    }

    function show(dc as Graphics.Dc, walls as Walls, lights as Lights, i as Number) as Void {
        (movers as Movers).show(dc, walls, lights, i);
    }

    // What lies in the secret place would say its own name over it.
    function notice(what as Number, which as Number, world as World) as Void {
        if (what == A_PICKUP && found && world.ms - mFoundAt < FOUND_MS) { world.say("SECRET FOUND"); }
    }

    function advance(step as Number, world as World) as Void {
        Script.advance(step, world);
        if (!mFreed) {
            mFreed = true;
            mWorld = world.weak();
            for (var i = 0; i < world.doors.size(); i++) { world.doors[i].released = true; }
            // The trap takes everything south-east of it, but the lights wait only for what was hidden.
            for (var i = 0; i < world.monsters.size(); i++) { world.monsters[i].trapped = world.monsters[i].x < TANK[0]; }
            world.unlock();
            stock(world);
        }
        var inside = world.x >= PASSAGE[0] && world.x < PASSAGE[2] && world.y >= PASSAGE[1] && world.y < PASSAGE[3];
        world.lamps = inside && (FAILS >> (world.ms / FLICKER_MS_EACH % FAILS_LONG) & 1) == 1 ? FAILING : 1.0;
        mSince++;
        if (mSince % FLOATS_EVERY == 0) { float(world); }
        if (movers != null) { (movers as Movers).advance(step, world); }
        if (!found && world.x.toNumber() == SECRET[0] && world.y.toNumber() == SECRET[1]) {
            found = true;
            mFoundAt = world.ms;
            world.say("SECRET FOUND");
            world.sound(CUE_KEY);
        }
    }
}
