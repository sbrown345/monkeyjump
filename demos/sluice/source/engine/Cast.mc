import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const DOOR_LIGHT = 0xD8C8B8;
const RED_DOOR_LIGHT = 0xFF5040;
const PAIN_LIGHT = 0xFF7060;
// In the dark a thing still shows a little more than the walls, or nobody could tell what is coming.
const DIM_THING = 0.34;
// How far off a figure's light still changes smoothly between squares. Blending takes the watch time that a hall full of machines doesn't have.
const GLOWS_BLEND_TO = 3.5;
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
const PROP_FRAME_MS = 110;
const STEAM_MS = 2100;
const STEAM_PUFFS = 6;
const STEAM_THINS = 4;
const STEAM_UP = 1.35;
const STEAM_SWAYS = 0.13;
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
// A machine's lamp is hidden once its front is this far past sideways, and no narrower than this before that.
const EYE_HIDES = -0.12;
const EYE_NARROWEST = 0.35;
// How often its tracks change for each square.
const TREADS = 7;
// Of a heavy's poses, the one after it warns, and how far it rocks as it rolls.
const STRIKES = 3;
const ROCKS = 0.022;
const ROCKS_EVERY = 8.0;
// Of a flyer's poses, the one after it aims and attacks, and how much lower that lies.
const ASLEEP = 3;
const LOWERS_MS = 110;
// How far a machine leans for each square a second that it goes sideways, as it hovers, when it is hit and as it dies.
const LEANS = 0.24;
const SWAYS = 0.045;
const REELS = 0.3;
const TUMBLES = 5.0;
const SLEEPS_LOWER = 0.45;
const BLADES_TURN_MS = 380;
const ANGRY_LAMP = 0xFF4828;
// White, by MURK.
const LAMP_MURK = 0x9E9E9E;
const ANGRY_MURK = 0x9E2D19;
const NO_STOREY = 99.0;
// Of what a camera sees: how near a front is one square ahead, and how much nearer than its middle someone counts.
const FRONT_NEAR = 2000.0;
const FRONT_BODY = 0.08;
const OVER_ANY_MONSTER = 1.5;
// How near to a square's edge a monster is over it.
const BODY = 0.36;
const LAMP_SIZE = 0.8;
const SPIN = 7.0;
const BEHIND_ALL = 255;
const THROWN_UP = 0.35;
const THROWN_PART = 0.5;
// Among the pieces of a train, after the two sides of the closed wagon that can show.
const OPEN_WAGON = 2;
const THE_LAMP = 3;
// Among the shots, those of a script.
const EXTRAS_FROM = 128;
// Half of it, in squares.
const MONSTER_WIDEST = 0.65;

enum { A_DOOR, AN_ITEM, A_MONSTER, A_SHOT, A_ROCKET, A_BLAST, A_PUFF, A_BARREL, A_FLAME, AN_AURA, A_LAMP, A_BEAM, A_HEAD, THE_REST, A_PIECE, A_PROP }

// Everything that stands in the level, sorted far to near each frame so that Walls can draw it among the walls.
class Cast {
    // The rank of the next one to be drawn, or -1.
    var next as Number = -1;
    // The door that comes next, or side of a train: where it stands, as `Walls.stand` tells it, or null.
    var leaf as Array<Float>?;
    // The same, if it is a script's.
    var panel as Array<Numeric>?;
    // Null for a side of a train, which is of the part `wagon`.
    var ajar as Door?;
    var wagon as Number = 0;
    // The closed wagon's side, its end and its back.
    private var mWagons as Array<Number> = [] as Array<Number>;
    // As `Script.lamp` says.
    var falling as Array<Float>?;
    // For a view through a hole in a wall: the square that it leads to, or -1, and the hole as in `Walls.past`. Nothing behind that shows.
    var beyond as Number = -1;
    var hole as Array<Float> = [] as Array<Float>;
    // Whether the light on what is near changes smoothly. A camera's picture is taken too deep in the watch's stack for that.
    var blends as Boolean = true;
    // Whether only what can move is wanted, for a camera whose picture of the rest is ready, and which of the props stands for the player there, or -1.
    var movers as Boolean = false;
    var actor as Number = -1;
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
    private var mVersion as Number = 0;
    // What never moves and is in sight from this square, as in mOrder but with its own number.
    private var mStill as Array<Number> = [] as Array<Number>;
    var hall as Hall?;
    // How high the gallery of a hall is, or more than anything is anywhere else.
    private var mStorey as Float = NO_STOREY;
    var indoors as Boolean = false;
    // Whether the level has a shaft and the player is under the roof beside it.
    private var mShaft as Boolean = false;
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
    private var mTrack as Number = -1;
    private var mRampFoot as Number = 0;
    private var mRampHead as Number = 0;
    private var mLay as Array<Number> = [] as Array<Number>;
    private var mUnlit as Number = UNLIT;
    // How much of a thing's light is left as the lamps go down.
    private var mShare as Float = 1.0;
    private var mDoorLight as Number = DOOR_LIGHT;
    var doorLit as Boolean = false;
    private var mAjarAhead as Float = 0.0;
    // The watch reads a field much faster than a constant that is an array.
    private var mItemSize as Array<Float> = ITEM_SIZE;
    private var mItemSprites as Array<Number> = ITEM_SPRITES;
    // Of each sprite: its picture, how wide that is and how tall.
    private var mSprites as Array<Array> = [] as Array<Array>;
    private var mItemModels as Array<Number> = ITEM_MODELS;
    private var mModelsOf as Array<Number> = MONSTER_MODELS;
    // Which of MODELS has blades, or -1.
    private var mFlyer as Number = BLADES_SPRITE < 0 ? -1 : MONSTER_MODELS[DRONE];
    private var mKnown as Array<Array> = [] as Array<Array>;
    private var mIsLit as Boolean = false;
    private var mOnlyMovers as Boolean = false;
    // How the model that is drawn next leans, to the right.
    private var mLeanCos as Float = 1.0;
    private var mLeanSin as Float = 0.0;
    // Of each square, once it was asked for from this one.
    private var mRanks as Array<Number?> = [] as Array<Number?>;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType };
    private var mView as Strip;

    function initialize(lights as Lights, hall_ as Hall?, kit as Kit) {
        for (var i = 0; i < kit.sprites.size(); i++) { mSprites.add([kit.sprites[i], SPRITE_WIDE[i], SPRITE_TALL[i]]); }
        for (var i = 0; i < kit.models.size(); i++) {
            var from = kit.models[i] == null && MODEL_SMALLER[i] >= 0 ? MODEL_SMALLER[i] : i;
            mKnown.add(known(from, kit));
        }
        mLights = lights;
        hall = hall_;
        mLook = {:transform => mMatrix, :tintColor => 0xFFFFFF};
        mView = {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => 0, :bitmapHeight => 0, :transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_POINT};
    }

    // From above the raised floor, whatever is lower is drawn before it.
    function gather(world as World, walls as Walls, upper as Boolean) as Void {
        var bright = walls.bright;
        var level = world.level;
        mShare = bright < 1 ? DIM_THING + (1 - DIM_THING) * (bright - DARK_PART) / (1 - DARK_PART) : 1.0;
        mUnlit = level.lantern != 0 ? BY_LANTERN : bright < 1 ? dimmed(UNLIT, mShare) : UNLIT;
        mDoorLight = bright < 1 ? dimmed(DOOR_LIGHT, bright) : DOOR_LIGHT;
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
        if (beyond >= 0) { here = beyond; }
        var doors = world.doors;
        var items = world.items;
        var monsters = world.monsters;
        var barrels = world.barrels;
        if (here != mHere || upper != mUpper || items.size() != mItems || barrels.size() != mBarrels || world.propsVersion != mVersion || movers != mOnlyMovers) { findStill(world, here, upper); }
        var sees = level.sees[here];
        if (sees == null) { return; }
        var through = beyond >= 0;
        var holeX = 0.0;
        var holeY = 0.0;
        var faceX = 0.0;
        var faceY = 0.0;
        var toLeft = 0.0;
        var toRight = 0.0;
        if (through) {
            var at = hole;
            holeX = at[0];
            holeY = at[1];
            faceX = at[2];
            faceY = at[3];
            toLeft = at[4];
            toRight = at[5];
        }
        var still = mStill;
        var stills = still.size();
        var end = stills + monsters.size();
        if (movers) { act(world, sees); }
        for (var n = movers ? stills : 0; n < end; n++) {
            var it;
            var x;
            var y;
            var m = null as Monster?;
            if (n < stills) {
                it = still[n];
                var i = it & 255;
                var what = it >> 8 & 15;
                if (what == A_DOOR) {
                    if (doors[i].open < 1 || doors[i].hole != null) { order.add(it); }
                    continue;
                }
                if (what == A_BEAM || what == A_PIECE) {
                    order.add(it);
                    continue;
                }
                if (what == A_PROP && world.props[i].mesh != null) {
                    // Before whatever stands on it.
                    order.add((it & 0xFFF00F00) | BEHIND_ALL << 12 | which.size());
                    which.add(i);
                    aheads.add(1.0);
                    asides.add(0.0);
                    continue;
                }
                var thing = what == AN_ITEM ? items[i] : what == A_BARREL ? barrels[i] : what == A_PROP ? world.props[i] : world.flames[i];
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
            if (aside > ahead + 1 || -aside > ahead + 1 || through && (aside - MONSTER_WIDEST > ahead * toRight || aside + MONSTER_WIDEST < ahead * toLeft || (x - holeX) * faceX + (y - holeY) * faceY < 0)) { continue; }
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
        var script = world.script;
        var extras = script == null ? [] as Array<Array<Float> > : script.extras();
        // In a shaft what stands behind a wall can show over it.
        var open = level.shaft.size() > 0 && !mShaft;
        for (var i = 0; i < extras.size(); i++) {
            var extra = extras[i];
            leave(A_SHOT, EXTRAS_FROM + i, extra[0], extra[1], extra[2], open && level.inShaft(extra[1].toNumber() * LEVEL_WIDE + extra[0].toNumber()) ? null : sees);
        }
        falling = script == null ? null : script.lamp(world);
        if (falling != null && (falling as Array<Float>)[2] >= 0) { leave(A_PIECE, THE_LAMP, (falling as Array<Float>)[0], (falling as Array<Float>)[1], (falling as Array<Float>)[2], null); }
        if (level.train != null) { couple(level.train as Train, sees); }
        if (order.size() == 0) { return; }
        order.sort(null);
        mAt = order.size() - 1;
        next = order[mAt] >> 20;
    }

    // Lists the barrels, which can go, and whoever stands for the player.
    private function act(world as World, sees as Array<Number>) as Void {
        for (var i = actor < 0 ? 0 : -1; i < world.barrels.size(); i++) {
            var it = i < 0 ? world.props[actor] : world.barrels[i];
            var dx = it.x - mX;
            var dy = it.y - mY;
            var ahead = dx * mSin + dy * mCos;
            var cell = it.y.toNumber() * LEVEL_WIDE + it.x.toNumber();
            if (ahead < NEAREST_THING || (sees[cell / 32] >> (cell % 32) & 1) == 0) { continue; }
            mOrder.add(rank(cell) << 20 | depth(cell, it.x, it.y, ahead) << 12 | (i < 0 ? A_PROP : A_BARREL) << 8 | mWhich.size());
            mWhich.add(i < 0 ? actor : i);
            mAheads.add(ahead);
            mAsides.add(dx * mCos - dy * mSin);
        }
    }

    // Lists the wagons of a train, each by its nearest square on the track, as nothing is between that and the viewer but what is nearer.
    private function couple(train as Train, sees as Array<Number>) as Void {
        var from = train.nose - TRAIN_LONG;
        var row = train.row * LEVEL_WIDE;
        var ranks = [-1, -1] as Array<Number>;
        for (var i = 0; i < 2; i++) {
            var first = row + (from + i * CAB_LONG).toNumber();
            var last = row + (from + (i + 1) * CAB_LONG - 0.001).toNumber();
            for (var cell = first; cell <= last; cell++) {
                if ((sees[cell / 32] >> (cell % 32) & 1) != 0) { ranks[i] = rank(mColumn < first - row ? first : mColumn > last - row ? last : row + mColumn); }
            }
        }
        var aboard = train.aboard;
        if (aboard) {
            // The deck is under all that is over it, but hides the closed wagon's foot, so it comes right after that.
            var end = rank(row + from.toNumber());
            if (end > ranks[1]) { ranks[1] = end; }
            ranks[0] = ranks[1];
        }
        var middle = from + CAB_LONG;
        if (ranks[0] >= 0) { mOrder.add(ranks[0] << 20 | (aboard ? 254 : mX < from || mX > middle ? 255 : 0) << 12 | A_PIECE << 8 | OPEN_WAGON); }
        if (ranks[1] >= 0) {
            var order = ranks[1] << 20 | (mX < middle || mX > train.nose ? 255 : 0) << 12 | A_PIECE << 8;
            mOrder.add(order);
            mOrder.add(order | 1);
        }
    }

    // Whether water lies where some of it would show: nearer by the more, the higher up that is.
    private function mirrored(m as Monster) as Boolean {
        var level = (mWorld as World).level;
        var dx = m.x - mX;
        var dy = m.y - mY;
        for (var part = 0.4; part < 1; part += 0.18) {
            var x = (mX + dx * part).toNumber();
            var y = (mY + dy * part).toNumber();
            if (level.polished ? x >= level.pool[0] && y >= level.pool[1] && x < level.pool[2] && y < level.pool[3] : mCells[y * LEVEL_WIDE + x] == CELL_CRATE) { return true; }
        }
        return false;
    }

    // For a camera's picture: ranks all by how far ahead they are, as squares would let someone who comes round a corner jump in front of it. Leaves out whoever `fronts`, as `Stage.shoot` takes them, hide whole. Returns by rank which pieces of the empty picture go over them, as left edge << 16 | width << 8 | top.
    function sift(walls as Walls, fronts as Array<Number>, wide as Number) as Dictionary<Number, Array<Number> > {
        var order = [] as Array<Number>;
        var over = {} as Dictionary<Number, Array<Number> >;
        for (var n = 0; n < mOrder.size(); n++) {
            var it = mOrder[n];
            var what = it >> 8 & 15;
            var ahead = (it >> 12 & 255) / 8.0;
            var from = 0;
            var to = wide;
            if (what == A_MONSTER || what == A_BARREL || what == A_PROP) {
                ahead = mAheads[it & 255];
                var scale = walls.focal / ahead;
                var x = walls.middle + mAsides[it & 255] * scale;
                from = (x - MONSTER_WIDEST * scale).toNumber();
                to = (x + MONSTER_WIDEST * scale).toNumber() + 1;
                if (from < 0) { from = 0; }
                if (to > wide) { to = wide; }
            }
            var near = ahead <= FRONT_BODY ? FRONT_NEAR : FRONT_NEAR / (ahead - FRONT_BODY);
            var shown = to - from;
            var pieces = [] as Array<Number>;
            for (var i = 0; i < fronts.size(); i += 2) {
                var front = fronts[i];
                var left = front >> 16;
                var right = left + (front >> 8 & 255);
                if (left >= to || right <= from) { continue; }
                var ends = fronts[i + 1];
                var a = (ends >> 16) - near;
                var b = (ends & 0xFFFF) - near;
                if (a <= 0 && b <= 0) { continue; }
                if (a < 0) { left += ((right - left) * a / (a - b)).toNumber(); } else if (b < 0) { right = left + ((right - left) * a / (a - b)).toNumber(); }
                if (left < from) { left = from; }
                if (right > to) { right = to; }
                if (left >= right) { continue; }
                pieces.add(left << 16 | (right - left) << 8 | (front & 255));
                if ((front & 255) == 0) { shown -= right - left; }
            }
            if (shown <= 0) { continue; }
            var rank = (ahead * 64).toNumber();
            order.add(rank << 20 | (it & 0xFFFFF));
            if (over.hasKey(rank)) { pieces.addAll(over[rank] as Array<Number>); }
            over[rank] = pieces;
        }
        order.sort(null);
        mOrder = order;
        rewind();
        return over;
    }

    // To be drawn once more, from the farthest on.
    function rewind() as Void {
        mAt = mOrder.size() - 1;
        next = mAt < 0 ? -1 : mOrder[mAt] >> 20;
    }

    function lookFrom(world as World, square as Number) as Boolean {
        if (square == mHere && world.items.size() == mItems && world.barrels.size() == mBarrels && world.propsVersion == mVersion) { return false; }
        findStill(world, square, false);
        return true;
    }

    private function findStill(world as World, here as Number, upper as Boolean) as Void {
        var level = world.level;
        mWorld = world;
        mHere = here;
        mUpper = upper;
        mItems = world.items.size();
        mBarrels = world.barrels.size();
        mColumn = here % LEVEL_WIDE;
        mRow = here / LEVEL_WIDE % LEVEL_HIGH;
        mLay = level.lay;
        mCells = level.cells;
        mRampEast = level.flat ? 0 : level.ramp[2];
        mTrack = level.train == null ? -1 : (level.train as Train).row;
        mWagons = [level.parts.indexOf(WAGON_PART), level.parts.indexOf(WAGON_END_PART), level.parts.indexOf(WAGON_BACK_PART)] as Array<Number>;
        if (level.tall) {
            mRampFoot = level.ramp[1];
            mRampHead = level.ramp[3];
        }
        mRoom = mRampEast > 0 ? mLay[here] & (LAY_SKY | LAY_RAISED) : LAY_SKY;
        mShaft = level.shaft.size() > 0 && !level.inShaft(here);
        indoors = (mRoom & LAY_SKY) == 0;
        onRamp = mCells[here] == CELL_RAMP;
        mRanks = new Array<Number?>[level.cells.size()];
        var still = [] as Array<Number>;
        mStill = still;
        mVersion = world.propsVersion;
        mOnlyMovers = movers;
        var sees = level.sees[here];
        if (sees == null || movers) { return; }
        for (var i = 0; i < world.doors.size(); i++) {
            var d = world.doors[i];
            var cell = d.y * LEVEL_WIDE + d.x;
            if ((sees[cell / 32] >> (cell % 32) & 1) != 0) { still.add(rank(cell) << 20 | (!d.breaks() ? IN_DOORWAY : cell == here ? BEHIND_ALL : 0) << 12 | A_DOOR << 8 | i); }
        }
        for (var i = 0; i < mItems; i++) {
            var cell = world.items[i].cell;
            if ((sees[cell / 32] >> (cell % 32) & 1) != 0) { still.add(rank(cell) << 20 | AN_ITEM << 8 | i); }
        }
        for (var i = 0; i < mBarrels; i++) {
            var cell = world.barrels[i].cell;
            if ((sees[cell / 32] >> (cell % 32) & 1) != 0) { still.add(rank(cell) << 20 | A_BARREL << 8 | i); }
        }
        for (var i = 0; i < world.props.size(); i++) {
            var prop = world.props[i];
            var cell = prop.y.toNumber() * LEVEL_WIDE + prop.x.toNumber();
            if (prop.shown && (sees[cell / 32] >> (cell % 32) & 1) != 0) { still.add(rank(cell) << 20 | A_PROP << 8 | i); }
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
        var script = world.script;
        for (var i = 0; script != null && i < script.pieces(); i++) {
            var cell = script.cellOf(i);
            if ((sees[cell / 32] >> (cell % 32) & 1) != 0) { still.add(rank(cell) << 20 | A_PIECE << 8 | i); }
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

    private function behind(x as Float, y as Float) as Boolean {
        return (x - hole[0]) * hole[2] + (y - hole[1]) * hole[3] < 0;
    }

    private function leave(what as Number, i as Number, x as Float, y as Float, z as Float, sees as Array<Number>?) as Void {
        var cell = y.toNumber() * LEVEL_WIDE + x.toNumber();
        if (z >= mStorey) { cell += CELLS; }
        if (sees != null && (sees[cell / 32] >> (cell % 32) & 1) == 0 || beyond >= 0 && behind(x, y)) { return; }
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
        if (mTrack >= 0) {
            var row = cell / LEVEL_WIDE;
            return row == mTrack ? (mRow == mTrack ? away : away + ACROSS) : mRow == mTrack ? away + ACROSS : (row > mTrack) == (mRow > mTrack) ? away : away + BEYOND;
        }
        if (mRampEast == 0) { return mShaft && (mWorld as World).level.inShaft(cell) ? away + OUTSIDE : away; }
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
            if (flip < 0 && (what == AN_ITEM || what == A_DOOR && world.level.story != null || what == A_PIECE || what == A_PROP || what == A_MONSTER && !mirrored(world.monsters[mWhich[i]]))) { continue; }
            if (what == AN_ITEM) {
                var item = world.items[mWhich[i]];
                var size = mItemSize[item.kind];
                var which = mItemModels[item.kind];
                if (which >= 0) {
                    loose(dc, walls, i, which, item.x, item.y, item.z, mUnlit);
                    continue;
                }
                sprite(dc, walls, i, item.x, item.y, item.z + size / 2, mItemSprites[item.kind], size, mUnlit, flip);
            } else if (what == A_MONSTER && world.monsters[mWhich[i]].dyingFor >= 0) {
                dying(dc, walls, i, world.monsters[mWhich[i]]);
            } else if (what == A_MONSTER) {
                monster(dc, walls, i, world.monsters[mWhich[i]], flip);
            } else if (what == A_HEAD || what == THE_REST) {
                var cut = walls.horizon + (walls.eye - mStorey) * walls.focal / mAheads[i];
                if (what == A_HEAD ? cut > 0 : cut < dc.getHeight()) {
                    if (cut < 0) { cut = 0.0; }
                    dc.setClip(0, what == A_HEAD ? 0 : cut, dc.getWidth(), what == A_HEAD ? cut : dc.getHeight() - cut);
                    monster(dc, walls, i, world.monsters[mWhich[i]], flip);
                    dc.clearClip();
                }
            } else if (what == A_DOOR) {
                leaf = door(walls, world.doors[i]);
                if (leaf != null) {
                    ajar = world.doors[i];
                    mAjarAhead = (leaf as Array<Float>)[1] + (leaf as Array<Float>)[3] / 2;
                    break;
                }
            } else if (what == A_BARREL) {
                var barrel = world.barrels[mWhich[i]];
                if (BARREL_MODEL >= 0) {
                    loose(dc, walls, i, BARREL_MODEL, barrel.x, barrel.y, barrel.z, barrel.fuse >= 0 ? PAIN_LIGHT : mUnlit);
                    continue;
                }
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
            } else if (what == A_PIECE) {
                var train = (world.script as Script).train;
                if (i == THE_LAMP) {
                    fall(dc, walls);
                } else if (train == null) {
                    (world.script as Script).cable(dc, walls, i);
                } else if (i == OPEN_WAGON) {
                    train.bed(dc, walls, mLights);
                } else {
                    leaf = train.side(walls, i);
                    if (leaf != null) {
                        ajar = null;
                        wagon = mWagons[i == 0 ? 0 : walls.x > train.nose ? 1 : 2];
                        doorLit = false;
                        break;
                    }
                }
            } else if (what == A_PROP) {
                prop(dc, walls, i, world.props[mWhich[i]], flip);
            } else if (what == A_SHOT) {
                if (i >= EXTRAS_FROM) {
                    panel = (world.script as Script).panel(walls, mLights, i - EXTRAS_FROM);
                    if (panel != null) {
                        leaf = panel as Array<Float>;
                        break;
                    }
                    (world.script as Script).show(dc, walls, mLights, i - EXTRAS_FROM);
                } else {
                    shot(dc, walls, world.shots[i]);
                }
            } else if (what == A_ROCKET) {
                if (world.script == null || !(world.script as Script).rocket(dc, walls, mLights, world.flying[i])) { rocket(dc, walls, world.flying[i]); }
            } else {
                remains(dc, walls, what == A_BLAST ? world.blasts[i] : world.puffs[i]);
            }
        }
        mAt = at;
        next = at < 0 ? -1 : order[at] >> 20;
        return next;
    }

    // What lies or stands on the floor, turned a way that its square gives.
    private function loose(dc as Graphics.Dc, walls as Walls, i as Number, which as Number, x as Float, y as Float, foot as Float, tint as Number) as Void {
        model(dc, walls, i, which, 0, x, y, foot + (mKnown[which][11] as Float), (x * 2.3 + y * 1.7).toFloat(), tint, -1);
    }

    private function prop(dc as Graphics.Dc, walls as Walls, i as Number, it as Prop, flip as Float) as Void {
        if (it.mesh != null) {
            if (flip > 0) { (it.mesh as Solid).draw(dc, walls, lit(walls, i, it.x, it.y, mUnlit, 1.0)); }
            return;
        }
        if (it.sprite >= MODEL_FROM) {
            model(dc, walls, i, it.sprite - MODEL_FROM, it.pose, it.x, it.y, it.z, it.facing, mUnlit, -1);
        } else if (it.sprite == STEAM_SPRITE) {
            if (flip > 0) { steam(dc, walls, i, it); }
        } else if (it.sprite >= 0) {
            var picture = it.sprite + (it.frames < 2 ? 0 : ((mWorld as World).ms / PROP_FRAME_MS + i) % it.frames);
            sprite(dc, walls, i, it.x, it.y, it.z, picture, it.size, it.glow > 0 ? 0xFFFFFF : mUnlit, flip);
        }
        if (it.glow <= 0) { return; }
        var ahead = mAheads[i];
        mLights.aura(dc, walls, walls.middle + mAsides[i] * walls.focal / ahead, walls.horizon + (walls.eye - flip * it.z) * walls.focal / ahead, ahead, it.glow);
    }

    // Puffs that rise from where it stands, each larger and thinner than the one under it.
    private function steam(dc as Graphics.Dc, walls as Walls, i as Number, it as Prop) as Void {
        var scale = walls.focal / mAheads[i];
        var middle = walls.middle + mAsides[i] * scale;
        var foot = walls.horizon + (walls.eye - it.z) * scale;
        var ms = (mWorld as World).ms;
        var look = mLook;
        look[:tintColor] = lit(walls, i, it.x, it.y, 0xFFFFFF, 1.0);
        for (var k = 0; k < STEAM_PUFFS; k++) {
            var part = ((ms + STEAM_MS * k / STEAM_PUFFS) % STEAM_MS) / STEAM_MS.toFloat();
            var sheet = mSprites[STEAM_SPRITE + (part * STEAM_THINS).toNumber()];
            var half = (sheet[1] as Number) / 2;
            var grow = scale * it.size * (0.3 + 0.7 * part) / (2 * half);
            var turned = k * 2.4 + part * 1.3;
            var s = Math.sin(turned).toFloat() * grow;
            var c = Math.cos(turned).toFloat() * grow;
            var x = middle + Math.sin(ms / 640.0 + k * 1.9).toFloat() * STEAM_SWAYS * part * scale;
            mMatrix.setMatrix([c, -s, x - (c - s) * half, s, c, foot - STEAM_UP * part * scale - (s + c) * half]);
            dc.drawBitmap2(0, 0, sheet[0] as Graphics.BufferedBitmap, look);
        }
    }

    // The lamp that falls. Below the floor it comes before that, whose edge hides it.
    function fall(dc as Graphics.Dc, walls as Walls) as Void {
        var at = falling;
        if (at != null) { place(dc, walls, at[0], at[1], at[2], SPRITE_LAMP, LAMP_SIZE, LAMP_SIZE, 0.0, dimmed(0xFFFFFF, at[3])); }
    }

    function doorTint(lantern as Lantern?) as Number {
        if (ajar == null) {
            var train = (mWorld as World).level.train as Train;
            return mLights.on(mDoorLight, train.nose - CAB_LONG / 2.0, train.row + 0.5);
        }
        var kind = (ajar as Door).kind;
        var tint = kind == RED_DOOR || kind == SHUT_DOOR && !(ajar as Door).released ? RED_DOOR_LIGHT : mDoorLight;
        return lantern == null ? tint : multiplied(tint, lantern.at(mAjarAhead));
    }

    // It slides sideways into the wall, as only its part in the doorway is drawn. A cracked wall stands at the edge of its square and doesn't move.
    private function door(walls as Walls, d as Door) as Array<Float>? {
        var open = d.open;
        if (d.breaks()) {
            var side = d.side(walls);
            return found(walls, d.x + side % 2, d.y + (side == 1 || side == 2 ? 1 : 0), side, 0.0, 1.0);
        }
        if (d.across) { return walls.y < d.y + 0.5 ? found(walls, d.x + open, d.y + 0.5, 0, 0.0, 1 - open) : found(walls, d.x + 1 + open, d.y + 0.5, 1, open, 1.0); }
        return walls.x < d.x + 0.5 ? found(walls, d.x + 0.5, d.y + 1 + open, 2, open, 1.0) : found(walls, d.x + 0.5, d.y + open, 3, 0.0, 1 - open);
    }

    private function found(walls as Walls, left as Numeric, foot as Numeric, side as Number, from as Float, to as Float) as Array<Float>? {
        doorLit = mLights.many > 0 && mLights.face(left.toFloat(), foot.toFloat(), side, 1) != UNLIT_WALL;
        return walls.stand(left.toFloat(), foot.toFloat(), side, 1, from, to);
    }

    private function monster(dc as Graphics.Dc, walls as Walls, i as Number, m as Monster, flip as Float) as Void {
        if (m.show(dc, walls, mLights)) { return; }
        var size = MONSTER_SIZE[m.kind];
        var height = m.z + MONSTER_HEIGHT[m.kind];
        if (m.dyingFor >= 0) {
            dying(dc, walls, i, m);
            return;
        }
        var which = mModelsOf[m.kind];
        if (which >= 0) {
            var pose = m.poseFor > 0 ? 1 : 0;
            if (m.kind == DRONE) {
                if (flip > 0 && SHADE_SPRITE >= 0) { shade(dc, walls, i, m.z); }
                pose = m.risen <= 0 ? ASLEEP : m.poseFor > LOWERS_MS ? 2 : m.poseFor > 0 || m.aims ? 1 : 0;
                lean((m.driftX * mCos - m.driftY * mSin) * LEANS + m.risen * SWAYS * Math.sin(m.age / 470.0).toFloat() + (m.painFor > 0 ? REELS * Math.sin(m.painFor / 30.0).toFloat() : 0));
                height += 0.05 * m.risen * Math.sin(m.age / 330.0).toFloat() - SLEEPS_LOWER * (1 - m.risen);
            } else {
                pose = m.aims ? 2 : m.poseFor > 0 ? STRIKES : (m.gone * TREADS).toNumber() % 2;
                lean(m.painFor > 0 ? REELS * 0.3 * Math.sin(m.painFor / 30.0).toFloat() : ROCKS * Math.sin(m.gone * ROCKS_EVERY).toFloat());
            }
            model(dc, walls, i, which, pose, m.x, m.y, height, m.turned, m.painFor > 0 ? PAIN_LIGHT : mUnlit, m.poseFor > 0 || m.aims ? 1 : 0);
            lean(0.0);
            return;
        }
        var picture = m.poseFor > 0 ? SPRITE_DRONE1 : SPRITE_DRONE0;
        if (m.kind == BRUTE) {
            picture = m.poseFor > 0 ? SPRITE_BRUTE2 : m.age / STEP_POSE_MS % 2 == 0 ? SPRITE_BRUTE0 : SPRITE_BRUTE1;
        } else {
            if (m.awake || (mWorld as World).watchful) { height += 0.05 * Math.sin(m.age / 330.0).toFloat(); }
            if (m.kind == WARDEN) { picture = m.poseFor > 0 ? SPRITE_WARDEN1 : SPRITE_WARDEN0; }
        }
        sprite(dc, walls, i, m.x, m.y, height, picture, size, m.painFor > 0 ? PAIN_LIGHT : mUnlit, flip);
    }

    private function lean(far as Float) as Void {
        mLeanCos = Math.cos(far).toFloat();
        mLeanSin = Math.sin(far).toFloat();
    }

    private function dying(dc as Graphics.Dc, walls as Walls, i as Number, m as Monster) as Void {
        var size = MONSTER_SIZE[m.kind];
        var height = m.z + MONSTER_HEIGHT[m.kind];
        var part = m.dyingFor.toFloat() / m.dyingMs;
        if (m.dyingMs == THROWN_MS) {
            height += THROWN_UP * Math.sin(part * Math.PI).toFloat();
            if (part < THROWN_PART && mModelsOf[m.kind] >= 0) {
                lean(part * TUMBLES);
                model(dc, walls, i, mModelsOf[m.kind], 0, m.x, m.y, height, m.turned + part * SPIN, PAIN_LIGHT, 1);
                lean(0.0);
                return;
            }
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
        var x = r.x + r.dy * off * r.aside;
        var y = r.y - r.dx * off * r.aside;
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
        mLook[:tintColor] = lit(walls, i, x, y, tint, flip);
        dc.drawBitmap2(0, 0, sheet[0] as Graphics.BufferedBitmap, mLook);
    }

    private function lit(walls as Walls, i as Number, x as Float, y as Float, tint as Number, flip as Float) as Number {
        if (tint == BY_LANTERN) {
            var lantern = walls.lantern as Lantern;
            var away = mAheads[i] * THING_AWAY;
            tint = flip > 0 ? lantern.at(away) : lantern.inWater(away);
            return mIsLit ? mLights.on(tint, x, y) : tint;
        }
        if (tint == mUnlit) {
            if (walls.level.glows) {
                tint = blends && mAheads[i] < GLOWS_BLEND_TO ? walls.level.glowBetween(x, y) : walls.level.glow(x, y);
                if (mShare < 1) { tint = dimmed(tint, mShare); }
            }
            if (mIsLit) { tint = mLights.on(tint, x, y); }
        }
        return flip < 0 ? dimmed(tint, MURK) : tint;
    }

    // Of one of MODELS, all that `model` reads.
    private function known(which as Number, kit as Kit) as Array {
        var from = MODELS[which];
        return [kit.models[which], kit.cells[which], from[0], from[1], from[2], from[3].toNumber() - 1, from[4].toNumber(), 6 * from[5].toNumber(), from[7], from[8], from[9], from[6]];
    }

    // The view of a thing that is the nearest to how it stands, whose front is `turned` from north. `eye` is 0 or 1 for its lamp, calm or angry, or -1. That is drawn by itself, so that it stays bright in the dark.
    private function model(dc as Graphics.Dc, walls as Walls, i as Number, which as Number, pose as Number, x as Float, y as Float, height as Float, turned as Float, tint as Number, eye as Number) as Void {
        var from = mKnown[which];
        var ahead = mAheads[i];
        var aside = mAsides[i];
        var c = Math.cos(turned).toFloat();
        var frontZ = Math.sin(turned).toFloat();
        // Its front, to the right and away.
        var frontX = frontZ * mCos - c * mSin;
        frontZ = frontZ * mSin + c * mCos;
        c = frontX * ahead - frontZ * aside;
        var toward = -frontX * aside - frontZ * ahead;
        // The views go from its front, which is on their left, round to its back.
        var round = from[4] as Float;
        var apart = Math.atan2(c < 0 ? -c : c, toward).toFloat() * (from[3] as Float);
        while (apart > round) { apart -= round; }
        var mirror = c > 0;
        if (apart + apart > round) {
            apart = round - apart;
            mirror = !mirror;
        }
        var at = (apart + 0.5).toNumber();
        if ((from[5] as Number) * 2 > round) {
            // It has a view of its own from everywhere.
            if (mirror && at > 0) { at = from[5] as Number + 1 - at; }
            mirror = false;
        }
        round = from[5] as Number;
        if (at > round) { at = round; }
        var first = from[6] as Number;
        at = at < first ? 0 : at - first;
        at = 6 * (pose * ((round as Number) + 1 - first) + at);
        var cells = from[1] as Array<Numeric>;
        var scale = walls.focal / ahead;
        var grow = scale * (from[2] as Float);
        var middle = walls.middle + aside * scale;
        var level = walls.horizon + (walls.eye - walls.flip * height) * scale;
        round = mirror ? -grow : grow;
        var matrix = mMatrix;
        var look = mView;
        var up = walls.flip > 0;
        if (up) {
            tint = mIsLit || tint == BY_LANTERN || walls.level.glows ? lit(walls, i, x, y, tint, 1.0) : tint;
            if (which == mFlyer && at < BLADES.size()) { blades(dc, at, middle, level, scale, mirror, tint); }
        } else {
            // Without the level's lamps, as this is as deep as the watch's stack goes.
            tint = tint == BY_LANTERN ? (walls.lantern as Lantern).inWater(ahead * THING_AWAY) : dimmed(tint, MURK);
        }
        look[:bitmapX] = cells[at] as Number;
        look[:bitmapY] = cells[at + 1] as Number;
        look[:bitmapWidth] = cells[at + 2] as Number;
        look[:bitmapHeight] = cells[at + 3] as Number;
        leaned(matrix, round, up ? grow : -grow, middle, level, cells[at + 4] as Float, cells[at + 5] as Float);
        look[:tintColor] = tint;
        dc.drawBitmap2(0, 0, from[0] as Graphics.BufferedBitmap, look);
        if (eye < 0) { return; }
        at += from[7] as Number;
        if (from[7] as Number >= 0) {
            if (cells[at + 2] == 0) { return; }
            look[:bitmapX] = cells[at] as Number;
            look[:bitmapY] = cells[at + 1] as Number;
            look[:bitmapWidth] = cells[at + 2] as Number;
            look[:bitmapHeight] = cells[at + 3] as Number;
            leaned(matrix, round, up ? grow : -grow, middle, level, cells[at + 4] as Float, cells[at + 5] as Float);
            look[:tintColor] = eye == 1 ? (up ? ANGRY_LAMP : ANGRY_MURK) : up ? 0xFFFFFF : LAMP_MURK;
            dc.drawBitmap2(0, 0, from[0] as Graphics.BufferedBitmap, look);
            return;
        }
        toward /= ahead;
        if (toward < EYE_HIDES || (from[10] as Float) <= 0) { return; }
        round = from[9] as Float;
        scale = walls.focal / (ahead + round * frontZ);
        aside = walls.middle + (aside + round * frontX) * scale;
        grow = scale * (from[10] as Float) / EYE_PIXELS;
        // From aside it is seen as a narrow one.
        round = toward >= 1 ? grow : grow * (toward < 0 ? EYE_NARROWEST : EYE_NARROWEST + (1 - EYE_NARROWEST) * toward);
        level = walls.horizon + (walls.eye - walls.flip * (height + (from[8] as Float))) * scale;
        matrix.setMatrix([round, 0.0, aside - round * EYE_PIXELS / 2, 0.0, grow, level - grow * EYE_PIXELS / 2]);
        mLook[:tintColor] = up ? 0xFFFFFF : LAMP_MURK;
        dc.drawBitmap2(0, 0, mSprites[EYE_SPRITE + eye][0] as Graphics.BufferedBitmap, mLook);
    }

    // Puts what is at x, y in a picture at `middle` and `level` on the screen. In water it leans the other way.
    private function leaned(matrix as Graphics.AffineTransform, wide as Float, tall as Float, middle as Float, level as Float, x as Float, y as Float) as Void {
        var c = mLeanCos;
        var s = tall < 0 ? -mLeanSin : mLeanSin;
        matrix.setMatrix([c * wide, -s * tall, middle - c * wide * x + s * tall * y, s * wide, c * tall, level - s * wide * x - c * tall * y]);
    }

    // A flyer's blades, which are behind its ring. Its picture says how they are tilted.
    private function blades(dc as Graphics.Dc, at as Number, middle as Float, level as Float, scale as Float, mirror as Boolean, tint as Number) as Void {
        var turned = (mWorld as World).ms % BLADES_TURN_MS * TURN / BLADES_TURN_MS;
        var s = Math.sin(turned).toFloat() * scale;
        var c = Math.cos(turned).toFloat() * scale;
        var half = (mSprites[BLADES_SPRITE][1] as Number) / 2;
        var side = mirror ? -1 : 1;
        var rightX = (BLADES[at + 2] * c + BLADES[at + 4] * s) * side / half;
        var rightY = -(BLADES[at + 3] * c + BLADES[at + 5] * s) / half;
        var frontX = (BLADES[at + 2] * s - BLADES[at + 4] * c) * side / half;
        var frontY = -(BLADES[at + 3] * s - BLADES[at + 5] * c) / half;
        // From its middle to a corner of their picture.
        var x = BLADES[at] * side * scale - (rightX + frontX) * half;
        var y = -BLADES[at + 1] * scale - (rightY + frontY) * half;
        c = mLeanCos;
        s = mLeanSin;
        mMatrix.setMatrix([c * rightX - s * rightY, c * frontX - s * frontY, middle + c * x - s * y, s * rightX + c * rightY, s * frontX + c * frontY, level + s * x + c * y]);
        mLook[:tintColor] = tint;
        dc.drawBitmap2(0, 0, mSprites[BLADES_SPRITE][0] as Graphics.BufferedBitmap, mLook);
    }

    // What a flyer throws on the floor under it.
    private function shade(dc as Graphics.Dc, walls as Walls, i as Number, foot as Float) as Void {
        var scale = walls.focal / mAheads[i];
        var wide = mSprites[SHADE_SPRITE][1] as Number;
        var across = 2 * SHADE_REACH * scale / wide;
        var down = across * (walls.eye - foot) / mAheads[i];
        if (down <= 0) { return; }
        mMatrix.setMatrix([across, 0.0, walls.middle + mAsides[i] * scale - across * wide / 2, 0.0, down, walls.horizon + (walls.eye - foot) * scale - down * wide / 2]);
        mLook[:tintColor] = 0xFFFFFF;
        dc.drawBitmap2(0, 0, mSprites[SHADE_SPRITE][0] as Graphics.BufferedBitmap, mLook);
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
