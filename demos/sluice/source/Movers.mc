import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const LEDGE_HIGH = 1.0;
const LIFT_PLATE = 0.03;
// In squares a second.
const LIFT_SPEED = 0.8;
const LIFT_WAITS_MS = 350;
const LIFT_STAYS_MS = 1800;
const PRESS_HIGH = 1.0;
const PRESS_LIFTED = 2.1;
const PRESS_HANGS_MS = 1500;
const PRESS_FALLS_MS = 320;
const PRESS_LIES_MS = 550;
const PRESS_CLIMBS_MS = 1700;
const PRESS_HURTS = 40;
const PRESS_KILLS = 99;
const PRESS_HEARD = 7;
const SHAFT_HALF = 0.13;
// Nearer than this its underside has a dark middle.
const PRESS_RIMMED = 5;
const FLAT_NEAREST = 0.08;
// Of the pieces of the blocks that are in sight, this and which block it is of. One that is far off is drawn as a whole.
enum { SOUTH_OR_NORTH, WEST_OR_EAST, FLAT, SHAFT, WHOLE, BLOCK_PIECES }
// Ahead of its middle, where all of a block is as far off as `Walls.plain` needs.
const BLOCK_WHOLE_FROM = WHOLE_FROM + 0.8;
const LEDGE_WHOLE_FROM = WHOLE_FROM + 1.7;
// For how the view sways.
const HIDES_SLACK = 0.05;
const SLAB_NAME = 10;
// The same for two squares.
const SLABS_NAME = 17;
const GAUGES_NAME = 3;
const HALL_LIGHT = 0xD8D0B8;
const TANK_LIGHT = 0xB8D4E8;

// A solid square of the level that has a height of its own.
class Block {
    var x as Number;
    var y as Number;
    var cell as Number;
    var part as Number;
    var foot as Float = 0.0;
    var high as Float;
    // In the colour of the lamps there.
    var tint as Number;

    function initialize(at as Array<Number>, part_ as Number, high_ as Float, tint_ as Number) {
        x = at[0];
        y = at[1];
        cell = y * LEVEL_WIDE + x;
        part = part_;
        high = high_;
        tint = tint_;
    }

    function holds(px as Float, py as Float) as Boolean {
        return px.toNumber() == x && py.toNumber() == y;
    }

    // Keeps whoever is beside it out of it.
    function shove(w as World) as Void {
        var nearX = w.x < x ? x.toFloat() : w.x > x + 1 ? x + 1.0 : w.x;
        var nearY = w.y < y ? y.toFloat() : w.y > y + 1 ? y + 1.0 : w.y;
        var dx = w.x - nearX;
        var dy = w.y - nearY;
        var gap = Math.sqrt(dx * dx + dy * dy).toFloat();
        if (gap >= RADIUS || gap < 0.001) { return; }
        w.x = nearX + dx / gap * RADIUS;
        w.y = nearY + dy / gap * RADIUS;
    }
}

// The hall's lift and the ledge it goes to, and the press over the walkway.
class Movers {
    var lift as Block;
    var press as Block;
    // How hard the press has just hit the floor for the player, from 0 to 1.
    var thump as Float = 0.0;
    private var mLedge as Array<Block> = [] as Array<Block>;
    private var mBlocks as Array<Block>;
    private var mPieces as Array<Number> = [] as Array<Number>;
    private var mLiftFor as Number = 0;
    private var mPressAt as Number = 0;
    private var mWasDown as Boolean = false;
    private var mPressFloor as Number;
    private var mRoof as Float;
    private var mFront as Number;
    // The column of the block that `shade` last had, as no two share one, and what it was.
    private var mShaded as Number = -1;
    private var mShade as Number = 0;

    function initialize(level as Level) {
        mRoof = level.roof;
        mFront = level.parts.indexOf(SLABS_NAME);
        var slab = level.parts.indexOf(SLAB_NAME);
        lift = new Block(LIFT, slab, LIFT_PLATE, HALL_LIGHT);
        press = new Block(PRESS, level.parts.indexOf(GAUGES_NAME), PRESS_HIGH, TANK_LIGHT);
        press.foot = PRESS_LIFTED;
        mPressFloor = level.cells[press.cell];
        if (mPressFloor == CELL_SOLID) { mPressFloor = CELL_FLOOR; }
        mBlocks = [press, lift] as Array<Block>;
        for (var i = LEDGE[0]; i < LEDGE[2]; i++) {
            var block = new Block([i, LEDGE[1]] as Array<Number>, slab, LEDGE_HIGH, HALL_LIGHT);
            mLedge.add(block);
            mBlocks.add(block);
            level.cells[block.cell] = CELL_CRATE;
        }
        level.cells[lift.cell] = CELL_FLOOR;
        level.cells[press.cell] = mPressFloor;
    }

    function opens(w as World, x as Float, y as Float) as Boolean {
        var at = under(x, y);
        return at != null && w.z >= at.high - STEP_UP;
    }

    // The lift or the ledge at a place.
    private function under(x as Float, y as Float) as Block? {
        if (y.toNumber() != LEDGE[1]) { return null; }
        if (lift.holds(x, y)) { return lift; }
        for (var i = 0; i < mLedge.size(); i++) {
            if (mLedge[i].holds(x, y)) { return mLedge[i]; }
        }
        return null;
    }

    function advance(step as Number, w as World) as Void {
        stamp(step, w);
        if (lift.high <= LIFT_PLATE && w.z <= 0 && (w.y - LEDGE[1] - 0.5).abs() > 1) {
            mLiftFor = -1;
            return;
        }
        raise(step, w);
        var at = under(w.x, w.y);
        var foot = at != null && at.high <= w.z + STEP_UP ? at.high : 0.0;
        var fallen = w.z - FALL_SPEED * step / 1000;
        w.z = fallen > foot ? fallen : foot;
        if ((w.y - LEDGE[1] - 0.5).abs() > 1) { return; }
        for (var i = 1; i < mBlocks.size(); i++) {
            if (mBlocks[i].high > w.z + STEP_UP) { mBlocks[i].shove(w); }
        }
    }

    private function raise(step as Number, w as World) as Void {
        var on = lift.holds(w.x, w.y) && w.z >= lift.high - STEP_UP;
        var was = lift.high;
        var by = LIFT_SPEED * step / 1000;
        if (on) {
            mLiftFor = mLiftFor < 0 ? 0 : mLiftFor + step;
            if (mLiftFor > LIFT_WAITS_MS && was < LEDGE_HIGH) { lift.high = was + by > LEDGE_HIGH ? LEDGE_HIGH : was + by; }
        } else {
            mLiftFor = mLiftFor > 0 ? -step : mLiftFor - step;
            if (mLiftFor < -LIFT_STAYS_MS && was > LIFT_PLATE) { lift.high = was - by < LIFT_PLATE ? LIFT_PLATE : was - by; }
        }
        if (lift.high == was) { return; }
        if (was == LIFT_PLATE || was == LEDGE_HIGH) { w.sound(CUE_DOOR); }
        w.level.cells[lift.cell] = lift.high > STEP_UP ? CELL_CRATE : CELL_FLOOR;
        for (var i = 0; i < w.monsters.size(); i++) {
            var m = w.monsters[i];
            m.z = lift.holds(m.x, m.y) ? lift.high : 0.0;
        }
    }

    private function stamp(step as Number, w as World) as Void {
        mPressAt = (mPressAt + step) % (PRESS_HANGS_MS + PRESS_FALLS_MS + PRESS_LIES_MS + PRESS_CLIMBS_MS);
        var t = mPressAt - PRESS_HANGS_MS;
        var part = 1.0;
        if (t > PRESS_FALLS_MS + PRESS_LIES_MS) {
            part = (t - PRESS_FALLS_MS - PRESS_LIES_MS).toFloat() / PRESS_CLIMBS_MS;
        } else if (t > PRESS_FALLS_MS) {
            part = 0.0;
        } else if (t > 0) {
            part = t.toFloat() / PRESS_FALLS_MS;
            part = 1 - part * part;
        }
        press.foot = PRESS_LIFTED * part;
        var down = t > PRESS_FALLS_MS / 2 && press.foot < EYE;
        if (down != mWasDown) {
            mWasDown = down;
            // Solid, so that shots and looks stop at it too.
            w.level.cells[press.cell] = down ? CELL_SOLID : mPressFloor;
            if (down) { crush(w); }
        }
        if (down) { press.shove(w); }
    }

    private function crush(w as World) as Void {
        for (var i = 0; i < w.monsters.size(); i++) {
            var m = w.monsters[i];
            if (m.dyingFor < 0 && press.holds(m.x, m.y)) { w.strike(m, PRESS_KILLS); }
        }
        var dx = w.x - press.x - 0.5;
        var dy = w.y - press.y - 0.5;
        var near = 1 - (dx.abs() + dy.abs()) / PRESS_HEARD;
        if (near > 0) {
            thump = near;
            w.sound(CUE_LOCKED);
        }
        if (!press.holds(w.x, w.y)) { return; }
        w.hurt(PRESS_HURTS, press.x + 0.5, press.y + 0.5);
        // Out along the walkway, the shorter way.
        w.y = dy < 0 ? press.y - RADIUS : press.y + 1 + RADIUS;
    }

    // Of each piece in sight, its block's corner that is the farthest ahead, so that what is on it comes after it.
    function places(w as World) as Array<Array<Float> > {
        var out = [] as Array<Array<Float> >;
        var pieces = [] as Array<Number>;
        mPieces = pieces;
        var s = Math.sin(w.heading);
        var c = Math.cos(w.heading);
        var px = w.x;
        var py = w.y;
        var eye = w.z + EYE;
        mShaded = -1;
        // One picture does for all of the ledge's front, and from below, its nearest square has all of it that shows.
        var near = px < LEDGE[0] + 1 ? LEDGE[0] : LEDGE[2] - 1;
        var isBelow = eye < LEDGE_HIGH;
        // The door between the rooms is shut to whoever is farther from it than this.
        var end = px < PASSAGE[2] ? mBlocks.size() : 1;
        for (var i = px < PASSAGE[0] - 2 ? 1 : 0; i < end; i++) {
            var block = mBlocks[i];
            if (block.high <= LIFT_PLATE) { continue; }
            var x = block.x;
            if (isBelow && i >= 2 && x != near) { continue; }
            var y = block.y;
            var dx = x + 0.5 - px;
            var dy = y + 0.5 - py;
            var ahead = dx * s + dy * c;
            if (ahead < -0.8) { continue; }
            var aside = dx * c - dy * s;
            if (aside > ahead + 2.2 || -aside > ahead + 2.2) { continue; }
            if (isBelow && i >= 2 && (hides(VATS[0], px, py) || hides(VATS[1], px, py))) { break; }
            var from = pieces.size();
            var first = i * BLOCK_PIECES;
            if (ahead > (i < 2 ? BLOCK_WHOLE_FROM : LEDGE_WHOLE_FROM) && eye < block.foot + block.high) {
                pieces.add(first + WHOLE);
                out.add([x + 0.5, y + 0.5, 0.0] as Array<Float>);
                continue;
            }
            if ((dy > 0.5 || dy < -0.5) && (i < 2 || x == near)) { pieces.add(first + SOUTH_OR_NORTH); }
            // Seen almost along it, a side is a line.
            var past = dx.abs() - 0.5;
            if (past > 0.1 * dy.abs() && !joined(block, dx > 0 ? -1 : 1)) { pieces.add(first + WEST_OR_EAST); }
            if (i == 0) {
                if (block.foot > eye) { pieces.add(first + FLAT); }
                pieces.add(first + SHAFT);
            } else if (block.high < eye) {
                pieces.add(first + FLAT);
            }
            var at = [x + (s > 0 ? 0.99 : 0.01), y + (c > 0 ? 0.99 : 0.01), 0.0] as Array<Float>;
            for (var n = pieces.size(); n > from; n--) { out.add(at); }
        }
        return out;
    }

    // Whether a vat hides all of the ledge. Behind it lie all places between any two that do, so the ledge's outermost corners will do.
    private function hides(vat as Array<Number>, x as Float, y as Float) as Boolean {
        var south = vat[1] - y;
        if (south <= 0) { return false; }
        var north = vat[3] - y;
        var west = vat[0] + HIDES_SLACK - x;
        var east = vat[2] - HIDES_SLACK - x;
        // How far to the right each corner is for each square north.
        var turn = (LEDGE[0] - x) / (LEDGE[x < LEDGE[0] ? 3 : 1] - y);
        if (turn * (turn > 0 ? north : south) <= west || turn * (turn > 0 ? south : north) >= east) { return false; }
        turn = (LEDGE[2] - x) / (LEDGE[x > LEDGE[2] ? 3 : 1] - y);
        return turn * (turn > 0 ? north : south) > west && turn * (turn > 0 ? south : north) < east;
    }

    private function shade(walls as Walls, lights as Lights, block as Block) as Number {
        if (block.x == mShaded) { return mShade; }
        mShaded = block.x;
        var far = (block.x + 0.5 - walls.x).abs() + (block.y + 0.5 - walls.y).abs();
        var part = 1.1 - 0.07 * far;
        part = (part > 1 ? 1.0 : part < 0.35 ? 0.35 : part) * walls.bright;
        mShade = lights.on(dimmed(block.tint, part), block.x + 0.5, block.y + 0.5);
        return mShade;
    }

    function panel(walls as Walls, lights as Lights, i as Number) as Array<Numeric>? {
        var which = mPieces[i] % BLOCK_PIECES;
        if (which >= FLAT) { return null; }
        var block = mBlocks[mPieces[i] / BLOCK_PIECES];
        var x = block.x;
        var y = block.y;
        var part = block.part;
        var at;
        if (which == SOUTH_OR_NORTH) {
            if (mPieces[i] >= 2 * BLOCK_PIECES) {
                at = walls.stand(LEDGE[0].toFloat(), y.toFloat(), 0, LEDGE[2] - LEDGE[0], 0.0, 1.0);
                part = mFront;
            } else {
                at = walls.y < y ? walls.stand(x.toFloat(), y.toFloat(), 0, 1, 0.0, 1.0) : walls.stand(x + 1.0, y + 1.0, 1, 1, 0.0, 1.0);
            }
        } else {
            at = walls.x < x ? walls.stand(x.toFloat(), y + 1.0, 2, 1, 0.0, 1.0) : walls.stand(x + 1.0, y.toFloat(), 3, 1, 0.0, 1.0);
        }
        if (at == null) { return null; }
        // The two ways that sides face are lit unlike each other, or a block's corner wouldn't show.
        var tint = shade(walls, lights, block);
        return (at as Array<Numeric>).addAll([part, which == SOUTH_OR_NORTH ? tint : dimmed(tint, 0.78), block.foot, block.high / WALL] as Array<Numeric>);
    }

    // Whether one that is as high hides a block's side.
    private function joined(block as Block, way as Number) as Boolean {
        if (block.y != LEDGE[1] || block.x == lift.x) { return false; }
        var beside = block.x + way;
        return beside >= LEDGE[0] && beside < LEDGE[2] || beside == lift.x && lift.high >= LEDGE_HIGH;
    }

    function show(dc as Graphics.Dc, walls as Walls, lights as Lights, i as Number) as Void {
        var which = mPieces[i] % BLOCK_PIECES;
        // A side that `panel` found to be out of sight.
        if (which < FLAT) { return; }
        var block = mBlocks[mPieces[i] / BLOCK_PIECES];
        if (which == WHOLE) {
            whole(dc, walls, lights, block, mPieces[i] >= 2 * BLOCK_PIECES);
            return;
        }
        if (which == FLAT) {
            var light = shade(walls, lights, block);
            if (mPieces[i] < BLOCK_PIECES) {
                plate(dc, walls, block, block.foot, 0.0, multiplied(light, 0xE0A020));
                if ((block.x - walls.x).abs() + (block.y - walls.y).abs() < PRESS_RIMMED) { plate(dc, walls, block, block.foot, 0.14, dimmed(light, 0.22)); }
            } else {
                plate(dc, walls, block, block.high, 0.0, dimmed(light, block.x % 2 == 0 ? 0.62 : 0.54));
            }
            return;
        }
        var dx = block.x + 0.5 - walls.x;
        var dy = block.y + 0.5 - walls.y;
        shaft(dc, walls, block, dx * walls.cos - dy * walls.sin, dx * walls.sin + dy * walls.cos, shade(walls, lights, block));
    }

    // All of a block that is far off, or of the ledge, from below its top.
    private function whole(dc as Graphics.Dc, walls as Walls, lights as Lights, block as Block, isLedge as Boolean) as Void {
        var s = walls.sin;
        var c = walls.cos;
        var x = isLedge ? LEDGE[0] : block.x;
        var wide = isLedge ? LEDGE[2] - x : 1;
        var dx = x - walls.x;
        var dy = block.y - walls.y;
        var swX = dx * c - dy * s;
        var swZ = dx * s + dy * c;
        var seX = swX + wide * c;
        var seZ = swZ + wide * s;
        var nwX = swX - s;
        var nwZ = swZ + c;
        var neX = seX - s;
        var neZ = seZ + c;
        var tint = shade(walls, lights, block);
        var focal = walls.focal;
        var foot = block.foot;
        var grown = block.high / WALL;
        var raised = (EYE * grown - walls.eye + foot) * focal;
        if (block.equals(press)) {
            shaft(dc, walls, block, (swX + neX) / 2, (swZ + neZ) / 2, tint);
            if (foot > walls.eye) {
                var middle = walls.middle;
                var horizon = walls.horizon;
                var up = (walls.eye - foot) * focal;
                var light = multiplied(tint, 0xE0A020);
                dc.setColor(light, light);
                dc.fillPolygon([[middle + swX * focal / swZ, horizon + up / swZ], [middle + nwX * focal / nwZ, horizon + up / nwZ], [middle + neX * focal / neZ, horizon + up / neZ], [middle + seX * focal / seZ, horizon + up / seZ]] as Array<Graphics.Point2D>);
            }
        }
        if (dy > 0) {
            walls.plain(dc, swX, swZ, seX, seZ, isLedge ? mFront : block.part, tint, raised, grown);
        } else if (dy < -1) {
            walls.plain(dc, neX, neZ, nwX, nwZ, block.part, tint, raised, grown);
        }
        // Seen almost along it, a side is a line.
        var off = dy.abs() * 0.1;
        if (dx > off) {
            // The lift, when it is up, hides that side of the ledge.
            if (!isLedge || lift.high < LEDGE_HIGH) { walls.plain(dc, nwX, nwZ, swX, swZ, block.part, dimmed(tint, 0.78), raised, grown); }
        } else if (-dx - wide > off) {
            walls.plain(dc, seX, seZ, neX, neZ, block.part, dimmed(tint, 0.78), raised, grown);
        }
    }

    // What holds the press up, from the ceiling.
    private function shaft(dc as Graphics.Dc, walls as Walls, block as Block, aside as Float, ahead as Float, tint as Number) as Void {
        if (ahead < 0.3) { return; }
        var scale = walls.focal / ahead;
        var middle = walls.middle + aside * scale;
        var top = walls.horizon + (walls.eye - mRoof) * scale;
        var tall = (mRoof - block.foot - block.high / 2) * scale;
        dc.setColor(dimmed(tint, 0.45), Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(middle - SHAFT_HALF * scale, top, 2 * SHAFT_HALF * scale + 1, tall);
        dc.setColor(dimmed(tint, 0.85), Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(middle - SHAFT_HALF * scale * 0.5, top, SHAFT_HALF * scale * 0.5 + 1, tall);
    }

    // A square lying flat, so much smaller on each side than its block and cut off where it comes too near.
    private function plate(dc as Graphics.Dc, walls as Walls, block as Block, z as Float, inside as Float, tint as Number) as Void {
        var points = [] as Array<Graphics.Point2D>;
        var s = walls.sin;
        var c = walls.cos;
        var focal = walls.focal;
        var middle = walls.middle;
        var horizon = walls.horizon;
        var up = (walls.eye - z) * focal;
        var wide = 1 - 2 * inside;
        var dx = block.x + inside - walls.x;
        var dy = block.y + inside - walls.y;
        var wasX = (dx + wide) * c - dy * s;
        var wasZ = (dx + wide) * s + dy * c;
        for (var i = 0; i < 4; i++) {
            var atX = i == 0 || i == 1 ? dx : dx + wide;
            var atY = i == 0 || i == 3 ? dy : dy + wide;
            var x = atX * c - atY * s;
            var ahead = atX * s + atY * c;
            if ((ahead < FLAT_NEAREST) != (wasZ < FLAT_NEAREST)) {
                var cut = wasX + (x - wasX) * (FLAT_NEAREST - wasZ) / (ahead - wasZ);
                points.add([middle + cut * focal / FLAT_NEAREST, horizon + up / FLAT_NEAREST] as Graphics.Point2D);
            }
            if (ahead >= FLAT_NEAREST) { points.add([middle + x * focal / ahead, horizon + up / ahead] as Graphics.Point2D); }
            wasX = x;
            wasZ = ahead;
        }
        if (points.size() < 3) { return; }
        dc.setColor(tint, tint);
        dc.fillPolygon(points);
    }
}
