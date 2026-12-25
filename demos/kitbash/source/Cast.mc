import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const DOOR_LIGHT = 0xD8C8B8;
const RED_DOOR_LIGHT = 0xFF5040;
const PAIN_LIGHT = 0xFF7060;
// Dim enough that a flash shows on them.
const UNLIT = 0xB0B0B8;
// In the dark a thing still shows a little more than the walls, or nobody could tell what is coming.
const DIM_THING = 0.34;
const NEAREST_THING = 0.3;
const BARREL_WIDE = 0.5;
const BARREL_HIGH = 0.68;
const FLAME_WIDE = 0.56;
const FLAME_HIGH = FLAME_WIDE * 126 / 72;
const AURA_WIDE = 5.0;
const WATER_AURA_WIDE = 2.8;
// How many ranks its reach is, two for each square.
const AURA_RANKS = 5;
const FLAME_POSE_MS = 120;
// A thing shows as if this much nearer to the lantern than it is, so that it stands out from the walls.
const THING_AWAY = 0.6;
const BY_LANTERN = -1;
const STEP_POSE_MS = 220;
const ITEM_SPRITES = [SPRITE_HEALTH, SPRITE_AMMO, SPRITE_KEY, SPRITE_ROCKETS] as Array<Number>;
const ITEM_SIZE = [0.36, 0.36, 0.24, 0.46] as Array<Float>;
const SHOT_SIZE = 0.13;
const SHOT_HEIGHT = 0.6;
const ROCKET_WIDE = 0.4;
const ROCKET_LONG = 0.75;
const TURNED_FROM = 0.4;
const FLICKER_MS = 60;
const BLAST_SIZE = 1.9;
const PUFF_SIZE = 0.15;
const PUFF_TINT = 0xD8B0E8;
const PUFF_DROP = 0.13;
// A blast nearer than this is drawn no larger, or it would hide the whole view.
const BLAST_NEAREST = 1.6;
const BOOM_PICTURES = SPRITE_PUFF - SPRITE_BOOM0;
// How far off a door is in its square, as in `depth`.
const IN_DOORWAY = 64;
const NO_STOREY = 99.0;
const OVER_ANY_MONSTER = 1.5;
// How near to a square's edge a monster is over it.
const BODY = 0.36;
const LAMP_SIZE = 0.8;
const SPIN = 7.0;
const THROWN_UP = 0.35;
const THROWN_PART = 0.5;

enum { A_DOOR, AN_ITEM, A_MONSTER, A_SHOT, A_ROCKET, A_BLAST, A_PUFF, A_BARREL, A_FLAME, AN_AURA, A_LAMP, A_BEAM, A_HEAD, THE_REST }

// Everything that stands in the level, sorted far to near each frame so that Walls can draw it among the walls.
class Cast {
    // The rank of the next one to be drawn, or -1.
    var next as Number = -1;
    // The door that comes next: where it stands, as `Walls.stand` tells it, or null.
    var leaf as Array<Float>?;
    var ajar as Door?;
    private var mWorld as World?;
    // Near to far: rank << 20 | how far off in its square << 12 | what it is << 8 | which of its kind, or of mWhich. The watch sorts numbers by itself, far faster than an app can.
    private var mOrder as Array<Number> = [] as Array<Number>;
    private var mAt as Number = -1;
    private var mWhich as Array<Number> = [] as Array<Number>;
    private var mAheads as Array<Float> = [] as Array<Float>;
    private var mAsides as Array<Float> = [] as Array<Float>;
    private var mLights as Lights;
    private var mUpper as Boolean = false;
    private var mHere as Number = -1;
    private var mItems as Number = 0;
    private var mBarrels as Number = 0;
    // What never moves and is in sight from this square, as in mOrder but with its own number.
    private var mStill as Array<Number> = [] as Array<Number>;
    var hall as Hall?;
    // How high the gallery of a hall is, or more than anything is anywhere else.
    private var mStorey as Float = NO_STOREY;
    var indoors as Boolean = false;
    private var mRoom as Number = 0;
    var onRamp as Boolean = false;
    private var mX as Float = 0.0;
    private var mY as Float = 0.0;
    private var mSin as Float = 0.0;
    private var mCos as Float = 1.0;
    private var mColumn as Number = 0;
    private var mRow as Number = 0;
    private var mCells as Array<Number> = [] as Array<Number>;
    private var mRampEast as Number = 0;
    private var mRampFoot as Number = 0;
    private var mRampHead as Number = 0;
    private var mLay as Array<Number> = [] as Array<Number>;
    private var mUnlit as Number = UNLIT;
    private var mDoorLight as Number = DOOR_LIGHT;
    var doorLit as Boolean = false;
    // The watch reads a field much faster than a constant that is an array.
    private var mItemSize as Array<Float> = ITEM_SIZE;
    private var mItemSprites as Array<Number> = ITEM_SPRITES;
    // Of each sprite: its picture, how wide that is and how tall.
    private var mSprites as Array<Array> = [] as Array<Array>;
    private var mIsLit as Boolean = false;
    // Of each square, once it was asked for from this one.
    private var mRanks as Array<Number?> = [] as Array<Number?>;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType };

    function initialize(lights as Lights, hall_ as Hall?, kit as Kit) {
        for (var i = 0; i < kit.sprites.size(); i++) { mSprites.add([kit.sprites[i], SPRITE_WIDE[i], SPRITE_TALL[i]]); }
        mLights = lights;
        hall = hall_;
        mLook = {:transform => mMatrix, :tintColor => 0xFFFFFF};
    }

    // From above the raised floor, whatever is lower is drawn before it.
    function gather(world as World, walls as Walls, upper as Boolean) as Void {
        var dark = walls.dark;
        var level = world.level;
        mUnlit = level.cellar ? BY_LANTERN : dark ? dimmed(UNLIT, DIM_THING) : UNLIT;
        mDoorLight = dark ? dimmed(DOOR_LIGHT, DARK_PART) : DOOR_LIGHT;
        mWorld = world;
        mIsLit = mLights.many > 0;
        var order = [] as Array<Number>;
        mOrder = order;
        mAt = -1;
        next = -1;
        var which = [] as Array<Number>;
        var aheads = [] as Array<Float>;
        var asides = [] as Array<Float>;
        mWhich = which;
        mAheads = aheads;
        mAsides = asides;
        var px = walls.x;
        var py = walls.y;
        var s = walls.sin;
        var c = walls.cos;
        mX = px;
        mY = py;
        mSin = s;
        mCos = c;
        var here = py.toNumber() * LEVEL_WIDE + px.toNumber();
        var tall = level.tall;
        var storey = tall ? level.raised : NO_STOREY;
        mStorey = storey;
        if (tall && walls.eye > storey) { here += CELLS; }
        var doors = world.doors;
        var items = world.items;
        var monsters = world.monsters;
        var barrels = world.barrels;
        if (here != mHere || upper != mUpper || items.size() != mItems || barrels.size() != mBarrels) { findStill(world, here, upper); }
        var sees = level.sees[here];
        if (sees == null) { return; }
        var still = mStill;
        var stills = still.size();
        var end = stills + monsters.size();
        for (var n = 0; n < end; n++) {
            var it;
            var x;
            var y;
            var m = null as Monster?;
            if (n < stills) {
                it = still[n];
                var i = it & 255;
                var what = it >> 8 & 15;
                if (what == A_DOOR) {
                    if (doors[i].open < 1) { order.add(it); }
                    continue;
                }
                if (what == A_BEAM) {
                    order.add(it);
                    continue;
                }
                var thing = what == AN_ITEM ? items[i] : what == A_BARREL ? barrels[i] : world.flames[i];
                x = thing.x;
                y = thing.y;
            } else {
                it = -1;
                m = monsters[n - stills];
                x = m.x;
                y = m.y;
            }
            var dx = x - px;
            var dy = y - py;
            var ahead = dx * s + dy * c;
            if (ahead < NEAREST_THING) { continue; }
            var aside = dx * c - dy * s;
            if (aside > ahead + 1 || -aside > ahead + 1) { continue; }
            if (m != null) {
                var cell = y.toNumber() * LEVEL_WIDE + x.toNumber();
                if (tall && m.z >= storey) { cell += CELLS; }
                if ((sees[cell / 32] >> (cell % 32) & 1) == 0) { continue; }
                var kind = A_MONSTER;
                if (tall && m.z < storey && mCells[cell] == CELL_RAMP && m.z + OVER_ANY_MONSTER > storey) {
                    // On the steps it can stand up through the gallery's height, and then it is drawn with what is on either side of that.
                    kind = THE_REST;
                    order.add(aloft(cell + CELLS) << 20 | (ahead * 8).toNumber() << 12 | A_HEAD << 8 | which.size());
                }
                order.add((tall ? nearest(cell, x, y) : rank(cell)) << 20 | depth(cell, x, y, ahead) << 12 | kind << 8 | which.size());
                which.add(n - stills);
            } else {
                order.add((it & 0xFFF00F00) | ((ahead * 8).toNumber() & 255) << 12 | which.size());
                which.add(it & 255);
            }
            aheads.add(ahead);
            asides.add(aside);
        }
        var shots = world.shots;
        for (var i = 0, last = shots.size(); i < last; i++) {
            var shot = shots[i];
            leave(A_SHOT, i, shot.x, shot.y, shot.z, sees);
        }
        var flying = world.flying;
        for (var i = 0; i < flying.size(); i++) { leave(A_ROCKET, i, flying[i].x, flying[i].y, flying[i].z, null); }
        var blasts = world.blasts;
        for (var i = 0; i < blasts.size(); i++) { leave(A_BLAST, i, blasts[i].x, blasts[i].y, blasts[i].height, sees); }
        var puffs = world.puffs;
        for (var i = 0, last = puffs.size(); i < last; i++) {
            var puff = puffs[i];
            leave(A_PUFF, i, puff.x, puff.y, puff.height, sees);
        }
        if (order.size() == 0) { return; }
        order.sort(null);
        mAt = order.size() - 1;
        next = order[mAt] >> 20;
    }

    // Whether water lies where some of it would show: nearer by the more, the higher up that is.
    private function mirrored(m as Monster) as Boolean {
        var dx = m.x - mX;
        var dy = m.y - mY;
        for (var part = 0.4; part < 1; part += 0.18) {
            if (mCells[(mY + dy * part).toNumber() * LEVEL_WIDE + (mX + dx * part).toNumber()] == CELL_CRATE) { return true; }
        }
        return false;
    }

    // To be drawn once more, from the farthest on.
    function rewind() as Void {
        mAt = mOrder.size() - 1;
        next = mAt < 0 ? -1 : mOrder[mAt] >> 20;
    }

    private function findStill(world as World, here as Number, upper as Boolean) as Void {
        var level = world.level;
        mHere = here;
        mUpper = upper;
        mItems = world.items.size();
        mBarrels = world.barrels.size();
        mColumn = here % LEVEL_WIDE;
        mRow = here / LEVEL_WIDE % LEVEL_HIGH;
        mLay = level.lay;
        mCells = level.cells;
        mRampEast = level.flat ? 0 : level.ramp[2];
        if (level.tall) {
            mRampFoot = level.ramp[1];
            mRampHead = level.ramp[3];
        }
        mRoom = mRampEast > 0 ? mLay[here] & (LAY_SKY | LAY_RAISED) : LAY_SKY;
        indoors = (mRoom & LAY_SKY) == 0;
        onRamp = mCells[here] == CELL_RAMP;
        mRanks = new Array<Number?>[level.cells.size()];
        var still = [] as Array<Number>;
        mStill = still;
        var sees = level.sees[here];
        if (sees == null) { return; }
        for (var i = 0; i < world.doors.size(); i++) {
            var d = world.doors[i];
            var cell = d.y * LEVEL_WIDE + d.x;
            if ((sees[cell / 32] >> (cell % 32) & 1) != 0) { still.add(rank(cell) << 20 | (d.kind == CRACK ? 0 : IN_DOORWAY) << 12 | A_DOOR << 8 | i); }
        }
        for (var i = 0; i < mItems; i++) {
            var cell = world.items[i].cell;
            if ((sees[cell / 32] >> (cell % 32) & 1) != 0) { still.add(rank(cell) << 20 | AN_ITEM << 8 | i); }
        }
        for (var i = 0; i < mBarrels; i++) {
            var cell = world.barrels[i].cell;
            if ((sees[cell / 32] >> (cell % 32) & 1) != 0) { still.add(rank(cell) << 20 | A_BARREL << 8 | i); }
        }
        if (level.tall) {
            for (var i = 0; i < world.flames.size(); i++) {
                var cell = world.flames[i].cell;
                if ((sees[cell / 32] >> (cell % 32) & 1) != 0) { still.add(rank(cell) << 20 | A_LAMP << 8 | i); }
            }
            var foot = level.beam[4].toNumber() * LEVEL_WIDE + level.beam[3].toNumber();
            still.add(rank(foot) << 20 | A_BEAM << 8);
            still.add(rank(foot + CELLS) << 20 | A_BEAM << 8 | 1);
            return;
        }
        for (var i = 0; i < world.flames.size(); i++) {
            var cell = world.flames[i].cell;
            if ((sees[cell / 32] >> (cell % 32) & 1) != 0) {
                var far = rank(cell);
                var away = far & (ACROSS - 1);
                still.add(far << 20 | A_FLAME << 8 | i);
                // Its glow comes after the walls beside it, on either side of the ramp, or they would cut it off.
                still.add((far - (far & ACROSS) - (away < AURA_RANKS ? away : AURA_RANKS)) << 20 | AN_AURA << 8 | i);
            }
        }
    }

    private function leave(what as Number, i as Number, x as Float, y as Float, z as Float, sees as Array<Number>?) as Void {
        var cell = y.toNumber() * LEVEL_WIDE + x.toNumber();
        if (z >= mStorey) { cell += CELLS; }
        if (sees != null && (sees[cell / 32] >> (cell % 32) & 1) == 0) { return; }
        mOrder.add((cell < CELLS ? rank(cell) : aloft(cell)) << 20 | depth(cell, x, y, (x - mX) * mSin + (y - mY) * mCos) << 12 | what << 8 | i);
    }

    function highestRampRank(ramp as Array<Number>) as Number {
        var foot = rank(ramp[1] * LEVEL_WIDE + ramp[0]);
        var head = rank((ramp[3] - 1) * LEVEL_WIDE + ramp[0]);
        return foot > head ? foot : head;
    }

    // From below, what is in the air beside a gallery is nearer than its railing, unless it is over the steps and seen through theirs.
    private function aloft(cell as Number) as Number {
        if (mUpper || (mLay[cell - CELLS] & LAY_RAISED) != 0 || mCells[cell - CELLS] == CELL_RAMP && mColumn >= mRampEast) { return rank(cell); }
        return LOWER;
    }

    // As `rank` in art/bake.py ranks the walls of a square.
    function rank(cell as Number) as Number {
        var known = mRanks[cell];
        if (known == null) {
            known = ranked(cell);
            mRanks[cell] = known;
        }
        return known;
    }

    // Of the squares that a monster in a hall is over, on its way from one to the next. Otherwise a wall beside the nearer one would cut it off.
    private function nearest(cell as Number, x as Float, y as Float) as Number {
        if (mCells[cell] != CELL_FLOOR) { return rank(cell); }
        var part = x - x.toNumber();
        var least = nearer(rank(cell), part < BODY ? cell - 1 : part > 1 - BODY ? cell + 1 : cell);
        part = y - y.toNumber();
        return nearer(least, part < BODY ? cell - LEVEL_WIDE : part > 1 - BODY ? cell + LEVEL_WIDE : cell);
    }

    // What is on the other side of the steps, or of the gallery's height, is no nearer.
    private function nearer(least as Number, cell as Number) as Number {
        if (mCells[cell] != CELL_FLOOR) { return least; }
        var far = rank(cell);
        return far < least && far / ACROSS == least / ACROSS ? far : least;
    }

    private function ranked(cell as Number) as Number {
        var away = 2 * ((cell % LEVEL_WIDE - mColumn).abs() + (cell / LEVEL_WIDE - mRow).abs());
        if (mRampEast == 0) { return away; }
        if (mStorey < NO_STOREY) {
            away = 2 * ((cell % LEVEL_WIDE - mColumn).abs() + (cell / LEVEL_WIDE % LEVEL_HIGH - mRow).abs());
            if (cell >= CELLS) { return mUpper ? away : away + LOWER; }
            if (mUpper) {
                if ((mLay[cell] & LAY_SKY) == 0) { return away + LOWER + OUTSIDE + BEYOND; }
                away += LOWER;
            }
            if ((cell % LEVEL_WIDE < mRampEast) == (mColumn < mRampEast)) { return away; }
            var row = cell / LEVEL_WIDE;
            return row < mRampFoot && mRow < mRampFoot || row >= mRampHead && mRow >= mRampHead ? away : away + ACROSS;
        }
        var lay = mLay[cell];
        if (indoors && (lay & (LAY_SKY | LAY_RAISED)) != mRoom) { away += OUTSIDE; }
        if ((lay & LAY_RAISED) != 0) {
            away++;
            if (mUpper) { return away; }
        } else if (mUpper && (mCells[cell] != CELL_RAMP || !onRamp)) {
            away += LOWER;
        }
        return (cell % LEVEL_WIDE < mRampEast) == (mColumn < mRampEast) ? away : away + ACROSS;
    }

    // Of two things in one square, the one with less of this is nearer. In a doorway what counts is which side of the door they are on.
    private function depth(cell as Number, x as Float, y as Float, ahead as Float) as Number {
        var at = mCells[cell] - CELL_DOOR;
        if (at < 0) { return ahead <= 0 ? 0 : (ahead * 8).toNumber() & 255; }
        var d = (mWorld as World).doors[at];
        return (d.across ? (y > d.y + 0.5) == (mY > d.y + 0.5) : (x > d.x + 0.5) == (mX > d.x + 0.5)) ? 1 : 2 * IN_DOORWAY;
    }

    // Draws whatever has a higher rank than this, as far as a door. That is left in `leaf` for the caller to draw, as `Walls.face` needs more of the stack than there is from here. Returns the rank of the next one.
    function drawPast(dc as Graphics.Dc, walls as Walls, last as Number, flip as Float) as Number {
        var order = mOrder;
        var at = mAt;
        var world = mWorld as World;
        while (at >= 0) {
            var it = order[at];
            if (it >> 20 <= last) { break; }
            at--;
            var i = it & 255;
            var what = it >> 8 & 15;
            if (flip < 0 && (what == AN_ITEM || what == A_MONSTER && !mirrored(world.monsters[mWhich[i]]))) { continue; }
            if (what == AN_ITEM) {
                var item = world.items[mWhich[i]];
                var size = mItemSize[item.kind];
                sprite(dc, walls, i, item.x, item.y, item.z + size / 2, mItemSprites[item.kind], size, mUnlit, flip);
            } else if (what == A_MONSTER) {
                monster(dc, walls, i, world.monsters[mWhich[i]], flip);
            } else if (what == A_HEAD || what == THE_REST) {
                var cut = walls.horizon + (walls.eye - mStorey) * walls.focal / mAheads[i];
                if (what == A_HEAD ? cut > 0 : cut < 2 * walls.horizon) {
                    if (cut < 0) { cut = 0.0; }
                    dc.setClip(0, what == A_HEAD ? 0 : cut, dc.getWidth(), what == A_HEAD ? cut : 2 * walls.horizon - cut);
                    monster(dc, walls, i, world.monsters[mWhich[i]], flip);
                    dc.clearClip();
                }
            } else if (what == A_DOOR) {
                leaf = door(walls, world.doors[i]);
                if (leaf != null) {
                    ajar = world.doors[i];
                    break;
                }
            } else if (what == A_BARREL) {
                var barrel = world.barrels[mWhich[i]];
                sprite(dc, walls, i, barrel.x, barrel.y, barrel.z + BARREL_HIGH / 2, SPRITE_BARREL, BARREL_WIDE, barrel.fuse >= 0 ? PAIN_LIGHT : mUnlit, flip);
            } else if (what == A_FLAME) {
                var flame = world.flames[mWhich[i]];
                sprite(dc, walls, i, flame.x, flame.y, flame.z + FLAME_HIGH / 2, SPRITE_BRAZIER0 + (world.ms / FLAME_POSE_MS + mWhich[i]) % 3, FLAME_WIDE, 0xFFFFFF, flip);
            } else if (what == AN_AURA) {
                var ahead = mAheads[i];
                mLights.aura(dc, walls, walls.middle + mAsides[i] * walls.focal / ahead, walls.horizon + (walls.eye - flip * (world.flames[mWhich[i]].z + FLAME_HIGH)) * walls.focal / ahead, ahead, flip > 0 ? AURA_WIDE : WATER_AURA_WIDE);
            } else if (what == A_LAMP) {
                var lamp = world.flames[mWhich[i]];
                (hall as Hall).chain(dc, walls, walls.middle + mAsides[i] * walls.focal / mAheads[i], lamp.z, mAheads[i]);
                sprite(dc, walls, i, lamp.x, lamp.y, lamp.z, SPRITE_LAMP, LAMP_SIZE, 0xFFFFFF, flip);
            } else if (what == A_BEAM) {
                (hall as Hall).shine(dc, i == 1);
            } else if (what == A_SHOT) {
                shot(dc, walls, world.shots[i]);
            } else if (what == A_ROCKET) {
                rocket(dc, walls, world.flying[i]);
            } else {
                remains(dc, walls, what == A_BLAST ? world.blasts[i] : world.puffs[i]);
            }
        }
        mAt = at;
        next = at < 0 ? -1 : order[at] >> 20;
        return next;
    }

    function doorTint() as Number {
        return (ajar as Door).kind == RED_DOOR ? RED_DOOR_LIGHT : mDoorLight;
    }

    // It slides sideways into the wall, as only its part in the doorway is drawn. A cracked wall stands at the edge of its square and doesn't move.
    private function door(walls as Walls, d as Door) as Array<Float>? {
        var open = d.open;
        if (d.kind == CRACK) {
            if (d.across) { return walls.y < d.y + 0.5 ? found(walls, d.x, d.y, 0, 0.0, 1.0) : found(walls, d.x + 1, d.y + 1, 1, 0.0, 1.0); }
            return walls.x < d.x + 0.5 ? found(walls, d.x, d.y + 1, 2, 0.0, 1.0) : found(walls, d.x + 1, d.y, 3, 0.0, 1.0);
        }
        if (d.across) { return walls.y < d.y + 0.5 ? found(walls, d.x + open, d.y + 0.5, 0, 0.0, 1 - open) : found(walls, d.x + 1 + open, d.y + 0.5, 1, open, 1.0); }
        return walls.x < d.x + 0.5 ? found(walls, d.x + 0.5, d.y + 1 + open, 2, open, 1.0) : found(walls, d.x + 0.5, d.y + open, 3, 0.0, 1 - open);
    }

    private function found(walls as Walls, left as Numeric, foot as Numeric, side as Number, from as Float, to as Float) as Array<Float>? {
        doorLit = mLights.many > 0 && mLights.face(left.toFloat(), foot.toFloat(), side, 1) != UNLIT_WALL;
        return walls.stand(left.toFloat(), foot.toFloat(), side, from, to);
    }

    private function monster(dc as Graphics.Dc, walls as Walls, i as Number, m as Monster, flip as Float) as Void {
        var size = MONSTER_SIZE[m.kind];
        var height = m.z + MONSTER_HEIGHT[m.kind];
        if (m.dyingFor >= 0) {
            dying(dc, walls, m, height, size);
            return;
        }
        var picture = m.poseFor > 0 ? SPRITE_DRONE1 : SPRITE_DRONE0;
        if (m.kind == BRUTE) {
            picture = m.poseFor > 0 ? SPRITE_BRUTE2 : m.age / STEP_POSE_MS % 2 == 0 ? SPRITE_BRUTE0 : SPRITE_BRUTE1;
        } else {
            height += 0.05 * Math.sin(m.age / 330.0).toFloat();
            if (m.kind == WARDEN) { picture = m.poseFor > 0 ? SPRITE_WARDEN1 : SPRITE_WARDEN0; }
        }
        sprite(dc, walls, i, m.x, m.y, height, picture, size, m.painFor > 0 ? PAIN_LIGHT : mUnlit, flip);
    }

    private function dying(dc as Graphics.Dc, walls as Walls, m as Monster, height as Float, size as Float) as Void {
        var part = m.dyingFor.toFloat() / m.dyingMs;
        if (m.dyingMs == THROWN_MS) {
            height += THROWN_UP * Math.sin(part * Math.PI).toFloat();
            if (part < THROWN_PART) {
                var picture = m.kind == BRUTE ? SPRITE_BRUTE2 : m.kind == WARDEN ? SPRITE_WARDEN1 : SPRITE_DRONE1;
                place(dc, walls, m.x, m.y, height, picture, size, size, part * SPIN, PAIN_LIGHT);
                return;
            }
            part = (part - THROWN_PART) / (1 - THROWN_PART);
        }
        boom(dc, walls, m.x, m.y, height, size * 1.5, part);
    }

    private function boom(dc as Graphics.Dc, walls as Walls, x as Float, y as Float, height as Float, size as Float, part as Float) as Void {
        var n = (part * BOOM_PICTURES).toNumber();
        place(dc, walls, x, y, height, SPRITE_BOOM0 + (n < BOOM_PICTURES ? n : BOOM_PICTURES - 1), size, size, 0.0, 0xFFFFFF);
    }

    private function remains(dc as Graphics.Dc, walls as Walls, r as Remains) as Void {
        if (!r.smoke) {
            var ahead = (r.x - walls.x) * walls.sin + (r.y - walls.y) * walls.cos;
            boom(dc, walls, r.x, r.y, r.height, ahead < BLAST_NEAREST ? BLAST_SIZE * ahead / BLAST_NEAREST : BLAST_SIZE, r.age.toFloat() / BLAST_MS);
            return;
        }
        var part = r.age.toFloat() / PUFF_MS;
        var size = PUFF_SIZE * (part < 0.4 ? 0.5 + part * 1.25 : (1 - part) / 0.6);
        place(dc, walls, r.x, r.y, r.height - PUFF_DROP, SPRITE_PUFF, size, size, part * 2, PUFF_TINT);
    }

    private function rocket(dc as Graphics.Dc, walls as Walls, r as Rocket) as Void {
        var off = r.unsettled();
        var x = r.x + r.dy * off * LAUNCH_ASIDE;
        var y = r.y - r.dx * off * LAUNCH_ASIDE;
        var height = r.z + off * (LAUNCH_HEIGHT - FLIGHT_HEIGHT);
        var dx = x - walls.x;
        var dy = y - walls.y;
        var ahead = dx * walls.sin + dy * walls.cos;
        if (ahead < NEAREST_THING) { return; }
        var aside = (dx * walls.cos - dy * walls.sin) / ahead;
        var turned = r.dx * walls.cos - r.dy * walls.sin - aside * (r.dx * walls.sin + r.dy * walls.cos);
        var lit = (r.gone * 1000 / ROCKET_SPEED).toNumber() / FLICKER_MS % 2;
        if (turned.abs() > TURNED_FROM) {
            place(dc, walls, x, y, height, SPRITE_TURNED0 + lit, turned > 0 ? -ROCKET_LONG : ROCKET_LONG, ROCKET_LONG, 0.0, 0xFFFFFF);
        } else {
            place(dc, walls, x, y, height, SPRITE_ROCKET0 + lit, ROCKET_WIDE, ROCKET_WIDE, 0.0, 0xFFFFFF);
        }
        mLights.halo(dc, walls.middle + aside * walls.focal, walls.horizon + (walls.eye - walls.flip * height) * walls.focal / ahead, ahead);
    }

    // A picture that may be turned by `turn`, or mirrored by a negative width.
    private function place(dc as Graphics.Dc, walls as Walls, x as Float, y as Float, height as Float, picture as Number, wide as Float, size as Float, turn as Float, tint as Number) as Void {
        var dx = x - walls.x;
        var dy = y - walls.y;
        var ahead = dx * walls.sin + dy * walls.cos;
        var aside = dx * walls.cos - dy * walls.sin;
        if (ahead < NEAREST_THING || aside.abs() > ahead + size) { return; }
        var scale = walls.focal / ahead;
        var sheet = mSprites[picture];
        var pixels = sheet[1] as Number;
        var across = scale * wide / pixels;
        var down = scale * size / pixels;
        var c = Math.cos(turn).toFloat();
        var s = Math.sin(turn).toFloat();
        var halfWide = pixels / 2.0;
        var halfTall = (sheet[2] as Number) / 2.0;
        var flip = walls.flip;
        mMatrix.setMatrix([
            across * c, -down * s, walls.middle + aside * scale - across * c * halfWide + down * s * halfTall,
            flip * across * s, flip * down * c, walls.horizon + (walls.eye - flip * height) * scale - flip * (across * s * halfWide + down * c * halfTall)
        ]);
        mLook[:tintColor] = flip > 0 ? tint : dimmed(tint, MURK);
        dc.drawBitmap2(0, 0, sheet[0] as Graphics.BufferedBitmap, mLook);
    }

    private function sprite(dc as Graphics.Dc, walls as Walls, i as Number, x as Float, y as Float, height as Float, picture as Number, size as Float, tint as Number, flip as Float) as Void {
        var scale = walls.focal / mAheads[i];
        var sheet = mSprites[picture];
        var wide = sheet[1] as Number;
        var grow = scale * size / wide;
        var tall = flip * grow;
        mMatrix.setMatrix([grow, 0.0, walls.middle + mAsides[i] * scale - grow * wide / 2, 0.0, tall, walls.horizon + (walls.eye - flip * height) * scale - tall * (sheet[2] as Number) / 2]);
        if (tint == BY_LANTERN) {
            var lantern = walls.lantern as Lantern;
            tint = mAheads[i] * THING_AWAY;
            tint = flip > 0 ? lantern.at(tint) : lantern.inWater(tint);
            if (mIsLit) { tint = mLights.on(tint, x, y); }
        } else {
            if (mIsLit && tint == mUnlit) { tint = mLights.on(tint, x, y); }
            if (flip < 0) { tint = dimmed(tint, MURK); }
        }
        mLook[:tintColor] = tint;
        dc.drawBitmap2(0, 0, sheet[0] as Graphics.BufferedBitmap, mLook);
    }

    private function burst(dc as Graphics.Dc, walls as Walls, x as Float, y as Float, height as Float, size as Float, part as Float, cold as Boolean) as Void {
        var dx = x - walls.x;
        var dy = y - walls.y;
        var ahead = dx * walls.sin + dy * walls.cos;
        var aside = dx * walls.cos - dy * walls.sin;
        if (ahead < NEAREST_THING || aside.abs() > ahead + size) { return; }
        var scale = walls.focal / ahead;
        var cx = walls.middle + aside * scale;
        var cy = walls.horizon + (walls.eye - walls.flip * height) * scale;
        dc.setColor(cold ? 0x3070FF : 0xFF7818, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(cx, cy, scale * size * (0.2 + 0.4 * part));
        dc.setColor(cold ? 0xD0F0FF : 0xFFF0A0, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(cx, cy, scale * size * 0.4 * (1 - part));
    }

    private function shot(dc as Graphics.Dc, walls as Walls, s as Shot) as Void {
        burst(dc, walls, s.x, s.y, s.z, SHOT_SIZE, 0.45, s.cold);
    }
}
