import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const DOOR_MS = 600.0;
const DOOR_REACH = 1.7;
const DOOR_OPEN_ENOUGH = 0.75;

const DRONE = 0;
const BRUTE = 1;
const WARDEN = 2;
const MONSTER_SIZE = [0.62, 0.72, 1.25] as Array<Float>;
const SHOOTS_FROM = 7.0;
const KEEPS_OFF = 2.6;
const STRIKES_FROM = 1.15;
const STRIKES_UP = 0.6;
const WAKES_FROM = 8.0;
// A hall gives the player this long to look round, unless something hears a shot or is walked up to.
const LOOKS_ROUND_MS = 10000;
const STARTLES_FROM = 2.5;
const HEARS_FROM = 7;
const LOOK_MS = 260;
const POSE_MS = 320;
const DRIFTS_IN_MS = 260.0;
const DYING_MS = 420;
const THROWN_MS = 640;
const PUSH_MS = 260;
const PUSH_SPEED = 7.0;
const TURNS_ROUND_MS = 1100.0;
const RISES_MS = 900.0;
const ELBOW_ROOM = 0.25;
const TIGHT = 0.06;

// The letters DRLKGH of art/kit.py. A trap door opens when the lights go out, a cracked wall or one of the hull when something explodes beside it, and a shut one when a script says so.
enum { PLAIN_DOOR, RED_DOOR, TRAP_DOOR, CRACK, SHUT_DOOR, HULL }
// How fast anything comes down off a ledge, in squares a second.
const FALL_SPEED = 5.0;
const CHEST = 0.5;

class Door {
    var x as Number;
    var y as Number;
    // Whether it is walked through from south to north.
    var across as Boolean;
    var kind as Number;
    var z as Float;
    var open as Float = 0.0;
    // Set by a monster that wants to come through.
    var asked as Boolean = false;
    var released as Boolean = false;
    // Which of its level's `leaves` it shows.
    var leaf as Number;
    // Torn in it, if it broke and still stands.
    var hole as Hole?;

    function initialize(from as Array<Number>, level as Level) {
        x = from[0];
        y = from[1];
        across = from[2] == 1;
        kind = from[3];
        leaf = kind;
        z = level.height(x + 0.5, y + 0.5, 0.0);
    }

    // Which side of a breaking door's square is seen from somewhere, as `Walls` numbers them. From in it, the one ahead.
    function side(walls as Walls) as Number {
        var within = walls.x > x && walls.x < x + 1 && walls.y > y && walls.y < y + 1;
        if (across) { return (within ? walls.cos < 0 : walls.y < y + 0.5) ? 0 : 1; }
        return (within ? walls.sin < 0 : walls.x < x + 0.5) ? 2 : 3;
    }

    function breaks() as Boolean {
        return kind == CRACK || kind == HULL;
    }

    function advance(ms as Number, world as World) as Void {
        if (breaks()) { return; }
        var dx = world.x - x - 0.5;
        if (open <= 0 && !asked && kind != TRAP_DOOR && (dx > DOOR_REACH || dx < -DOOR_REACH)) { return; }
        var dy = world.y - y - 0.5;
        var near = dx * dx + dy * dy < DOOR_REACH * DOOR_REACH;
        var locked = kind == RED_DOOR ? !world.hasKey : kind == TRAP_DOOR ? !world.sprung : kind == SHUT_DOOR && !released;
        if (near && locked && kind == RED_DOOR) { world.refuse(); }
        var wanted = (near || asked) && !locked || (kind == TRAP_DOOR && world.sprung);
        asked = false;
        if (wanted && open <= 0) { world.sound(CUE_DOOR); }
        open += (wanted ? ms : -ms) / DOOR_MS;
        if (open < 0) { open = 0.0; }
        if (open > 1) { open = 1.0; }
    }
}

// Walks from the middle of one square to the middle of the next.
class Monster {
    var kind as Number;
    var x as Float;
    var y as Float;
    var z as Float;
    var health as Number;
    var awake as Boolean = false;
    var goal as Number;
    var poseFor as Number = 0;
    var painFor as Number = 0;
    var dyingFor as Number = -1;
    var dyingMs as Number = DYING_MS;
    var age as Number = 0;
    var sees as Boolean = false;
    var trapped as Boolean;
    // As its level's script numbers them, or -1.
    var group as Number = -1;
    // Whether it minds nothing that it hears.
    var deaf as Boolean = false;
    // Which way it means to face and which way it does, as `World.heading`. Only for those that are seen from every side.
    var facing as Float = 0.0;
    var turned as Float = 0.0;
    // How far a flyer has risen from where it sleeps, of 1.
    var risen as Float = 1.0;
    // How many squares it has walked.
    var gone as Float = 0.0;
    // Whether it is about to fire or to swing.
    var aims as Boolean = false;
    // How fast a flyer goes, in squares a second, evened out.
    var driftX as Float = 0.0;
    var driftY as Float = 0.0;
    private var mTurns as Boolean;
    private var mPushFor as Number = 0;
    private var mPushX as Float = 0.0;
    private var mPushY as Float = 0.0;
    private var mCool as Number = 900;
    private var mWarned as Number = 0;
    private var mLook as Number;

    function initialize(from as Array<Number>, turn as Number, level as Level) {
        kind = from[0];
        x = from[1] + 0.5;
        y = from[2] % LEVEL_HIGH + 0.5;
        z = level.height(x, y, from[2] < LEVEL_HIGH ? 0.0 : level.raised);
        goal = from[2] * LEVEL_WIDE + from[1];
        health = MONSTER_HEALTH[kind];
        trapped = level.trap.size() > 0 && x > level.trap[0] && y < level.trap[1];
        mTurns = MONSTER_MODELS[kind] >= 0;
        if (from.size() > 3) { facing = Math.toRadians(from[3]).toFloat(); }
        turned = facing;
        // So that they don't all look for the player in the same frame.
        mLook = turn * 47 % LOOK_MS;
    }

    // Draws it an app's own way, or returns false for the engine's pictures.
    function show(dc as Graphics.Dc, walls as Walls, lights as Lights) as Boolean {
        return false;
    }

    // Returns whether that killed it.
    function hit(much as Number) as Boolean {
        health -= much;
        awake = true;
        painFor = PAIN_MS;
        // It has to start its swing again.
        mWarned = 0;
        aims = false;
        if (health <= 0) { dyingFor = 0; }
        return health <= 0;
    }

    function push(dx as Float, dy as Float, much as Float) as Void {
        if (dyingFor >= 0) { dyingMs = THROWN_MS; }
        if (kind == WARDEN) { return; }
        mPushFor = PUSH_MS;
        painFor = PUSH_MS;
        mPushX = dx * much * PUSH_SPEED;
        mPushY = dy * much * PUSH_SPEED;
    }

    private function slide(ms as Number, world as World) as Void {
        var part = ms / 1000.0 * mPushFor / PUSH_MS;
        mPushFor -= ms;
        var dx = mPushX * part;
        var dy = mPushY * part;
        if (world.canSlide(x, y, x + dx + (dx < 0 ? -ELBOW_ROOM : ELBOW_ROOM), y, z)) { x += dx; }
        if (world.canSlide(x, y, x, y + dy + (dy < 0 ? -ELBOW_ROOM : ELBOW_ROOM), z)) { y += dy; }
        var cell = world.level.cellAt(x, y, z);
        if (cell != goal && !world.claimed(cell)) { goal = cell; }
    }

    // Returns false once it has gone.
    function advance(ms as Number, world as World) as Boolean {
        age += ms;
        if (kind == DRONE) {
            if (!awake && !world.listens) {
                risen = 0.0;
            } else if (risen < 1) {
                risen += ms / RISES_MS;
                if (risen > 1) { risen = 1.0; }
            }
        }
        if (mPushFor > 0) { slide(ms, world); }
        var level = world.level;
        if (awake && !level.flat) {
            var foot = level.height(x, y, z);
            z -= FALL_SPEED * ms / 1000;
            if (z < foot) { z = foot; }
        }
        if (dyingFor >= 0) {
            dyingFor += ms;
            return dyingFor < dyingMs;
        }
        var dx = world.x - x;
        var dy = world.y - y;
        var gap = Math.sqrt(dx * dx + dy * dy).toFloat();
        mLook -= ms;
        if (mLook <= 0 && (!world.busy || mLook < -LOOK_MS)) {
            mLook = LOOK_MS;
            sees = gap < (awake || !level.tall || world.ms > LOOKS_ROUND_MS ? WAKES_FROM : STARTLES_FROM) && level.clear(x, y, z + MONSTER_HEIGHT[kind], world.x, world.y, world.z + EYE, world.doors);
            if (sees && world.watchful) { awake = true; }
        }
        if (mTurns) {
            if (awake && sees) { facing = Math.atan2(dx, dy).toFloat(); }
            turn(ms);
        }
        if (!awake) { return true; }
        mCool -= ms;
        poseFor -= ms;
        painFor -= ms;
        if (painFor > 0 && kind != WARDEN) { return true; }
        if (kind == BRUTE) {
            var near = gap < STRIKES_FROM && sees && (world.z - z).abs() < STRIKES_UP;
            if (near && mCool <= 0 || aims) {
                if (!aims) { world.sound(CUE_SWAP); }
                mWarned += ms;
                aims = mWarned < world.warns;
                if (aims) { return true; }
                mWarned = 0;
                mCool = MONSTER_COOLS_MS[kind];
                poseFor = SWUNG_MS;
                if (near) { world.hurt(STRIKE_HURTS, x, y); }
            }
            if (near) { return true; }
        } else if (sees && gap < SHOOTS_FROM && mCool <= 0) {
            mCool = MONSTER_COOLS_MS[kind] + Math.rand() % 500;
            poseFor = POSE_MS;
            world.shoot(self, dx / gap, dy / gap);
        }
        if (kind != BRUTE) { aims = kind == DRONE && sees && gap < SHOOTS_FROM && mCool < AIM_MS; }
        var fromX = x;
        var fromY = y;
        walk(ms, world, gap);
        if (mTurns && ms > 0) {
            var part = ms / DRIFTS_IN_MS;
            if (part > 1) { part = 1.0; }
            driftX += ((x - fromX) * 1000 / ms - driftX) * part;
            driftY += ((y - fromY) * 1000 / ms - driftY) * part;
        }
        return true;
    }

    // The shorter way round.
    private function turn(ms as Number) as Void {
        var left = facing - turned;
        if (left > TURN / 2) { left -= TURN; }
        if (left < -TURN / 2) { left += TURN; }
        var most = ms / TURNS_ROUND_MS * TURN;
        turned += left > most ? most : left < -most ? -most : left;
        if (turned >= TURN) { turned -= TURN; }
        if (turned < 0) { turned += TURN; }
    }

    private function walk(ms as Number, world as World, gap as Float) as Void {
        var column = goal % LEVEL_WIDE;
        var row = goal / LEVEL_WIDE % LEVEL_HIGH;
        var cell = world.level.cells[goal];
        if (cell >= CELL_DOOR) {
            var door = world.doors[cell - CELL_DOOR];
            door.asked = true;
            if (door.open < DOOR_OPEN_ENOUGH) { return; }
        }
        var dx = column + 0.5 - x;
        var dy = row + 0.5 - y;
        var left = dx.abs() + dy.abs();
        var step = MONSTER_SPEED[kind] * ms / 1000.0;
        if (left > TIGHT && step < left) {
            x += dx / left * step;
            y += dy / left * step;
            if (mTurns) {
                gone += step;
                if (!sees) { facing = Math.atan2(dx, dy).toFloat(); }
            }
            return;
        }
        x += dx;
        y += dy;
        if (kind != BRUTE && sees && gap < KEEPS_OFF) { return; }
        var level = world.level;
        var steps = world.field.steps;
        var best = steps[goal];
        var to = goal;
        for (var i = 0; i < 4; i++) {
            var beside = level.tall ? level.beside(goal, i) : goal + BESIDE[i];
            if (steps[beside] < best && steps[beside] > 0 && (level.flat || (level.lay[goal] >> i & 1) != 0) && !world.claimed(beside)) {
                best = steps[beside];
                to = beside;
            }
        }
        goal = to;
    }
}
