import Toybox.Attention;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;

const MW = 32;
const MH = 32;
const DOOR0 = 32;
const PUSH0 = 64;
const MOVING = 99;

const K_SAND = 0;
const K_GLYPH = 1;
const K_HELL = 4;
const K_EXIT = 6;
const K_DOOR = 7;
const K_JAMB = 10;
const NKINDS = 12;
const TURN_RATE = 4.5;
const WALK_SPEED = 3.0;
const BACK_SPEED = 2.2;
const BODY_R = 0.24;
const LOAD_STEPS = 8;
const LOOK_S = 0.04;

const C_DECOR = 0;
const C_ITEM = 1;
const C_ENEMY = 2;
const C_SHOT = 3;

const ST_STAND = 0;
const ST_PATROL = 1;
const ST_CHASE = 2;
const ST_ATTACK = 3;
const ST_PAIN = 4;
const ST_DIE = 5;
const ST_DEAD = 6;

const SP_JACKAL = 0;
const SP_DAMNED = 6;
const SP_FIEND = 12;
const SP_FIRE = 18;
const SP_BOOM = 20;
const SP_BRAZIER = 21;
const SP_URN = 23;
const SP_COLUMN = 24;
const SP_STATUE = 25;
const SP_BONES = 26;
const SP_BLOOD = 27;
const SP_DATES = 28;
const SP_ANKH = 29;
const SP_CHARGES = 30;
const SP_DISC = 31;
const SP_KEYG = 32;
const SP_KEYL = 33;
const SP_IDOL = 34;
const SP_CHALICE = 35;
const SP_MASK = 36;
const SP_HEART = 37;
const NSPR = 38;

const I_DATES = 0;
const I_ANKH = 1;
const I_HEART = 2;
const I_AMMO = 3;
const I_DISC = 4;
const I_KEYG = 5;
const I_KEYL = 6;
const I_IDOL = 7;
const I_CHALICE = 8;
const I_MASK = 9;
const I_DROP = 10;
const ITEM_SPR = [SP_DATES, SP_ANKH, SP_HEART, SP_CHARGES, SP_DISC, SP_KEYG, SP_KEYL, SP_IDOL, SP_CHALICE, SP_MASK, SP_CHARGES];
const ITEM_MSG = ["Dates  +10", "Golden ankh  +25", "Heart of Osiris!", "Sun charges", "SUN DISC!", "Ankh key", "Scarab key", "Golden idol", "Chalice", "Death mask of Set", "Sun charges"];
const TREASURE_PTS = [0, 0, 0, 0, 0, 0, 0, 100, 500, 2500, 0];

const E_JACKAL = 0;
const E_DAMNED = 1;
const E_FIEND = 2;
const E_HP = [25, 45, 200];
const E_SPEED = [2.6, 1.25, 1.35];
const E_MIN = [3, 6, 10];
const E_MAX = [8, 12, 20];
const E_COOL = [0.8, 2.3, 2.1];
const E_SCORE = [100, 200, 2000];
const E_SPR = [SP_JACKAL, SP_DAMNED, SP_FIEND];
const E_PAIN_PCT = [100, 85, 20];
const E_REACH = [1.0, 0.0, 1.3];
const E_BALLS = [0, 1, 3];
const E_NAME = ["Hound of Set", "The Damned", "Fiend of the Pit"];

const W_KHOPESH = 0;
const W_STAFF = 1;
const W_DISC = 2;
const DIFF_NAME = ["Mortal", "Pharaoh", "Damned"];
const DIFF_DMG = [0.5, 1.0, 1.6];

const WALL_CHARS = "#=EY%BON";
const WALL_CODES = [1, 2, 3, 4, 5, 6, 7, 12];
const PUSH_CHARS = "SQR";
const PUSH_KINDS = [0, 1, 4];

class Thing {
    var id = 0;
    var x = 0.0;
    var y = 0.0;
    var spr = 0;
    var cls = 0;
    var kind = 0;
    var live = true;
    var st = 0;
    var t = 0.0;
    var hp = 0;
    var cool = 0.0;
    var detour = 0.0;
    var slot = 0;
    var sees = true;
    var vx = 0.0;
    var vy = 0.0;
    var cell = 0;

    function initialize(i, c, k, s, px, py) {
        id = i;
        cls = c;
        kind = k;
        spr = s;
        x = px;
        y = py;
        cell = py.toNumber() * MW + px.toNumber();
    }
}

class World {
    var mGrid;
    var mBlock;
    var mOcc;
    var mItem;

    var mNDoors = 0;
    var mDX = [];
    var mDY = [];
    var mDOpen = [];
    var mDSt = [];
    var mDT = [];
    var mDKey = [];
    var mDVert = [];

    var mPX = [];
    var mPY = [];
    var mPKind = [];
    var mPwI = -1;
    var mPwBX = 0.0;
    var mPwBY = 0.0;
    var mPwDX = 0;
    var mPwDY = 0;
    var mPwMoved = 0.0;
    var mPwKind = 0;

    var mThings = [];
    var mRoom;
    var mNRooms = 0;
    var mRoomThings = [];
    var mDyn = [];
    var mDRoomA = [];
    var mDRoomB = [];
    var mVisRooms = [];
    var mRoomSeen;
    var mFrame = 0;
    var mLook = 0;
    var mLookT = 0.0;
    var mTX = [];
    var mTY = [];
    var mEnemies = [];
    var mShots = [];

    var mPx = 0.0;
    var mPy = 0.0;
    var mDx = 0.0;
    var mDy = -1.0;
    var mPlx = 0.66;
    var mPly = 0.0;
    var mHp = 100;
    var mAmmo = 8;
    var mWeap = W_STAFF;
    var mHave = 3;
    var mKeys = 0;
    var mScore = 0;
    var mKills = 0;
    var mTotalKills = 0;
    var mSecrets = 0;
    var mTotalSecrets = 0;
    var mTreasure = 0;
    var mTotalTreasure = 0;
    var mTime = 0.0;
    var mDead = false;
    var mWon = false;

    var mWalkDir = 0;
    var mTurnStep = 0.5236;
    var mAim = 0.5;
    var mAutoStrike = false;
    var mAutoT = 0.0;
    var mTurnLeft = 0.0;
    var mStuckT = 0.0;
    var mFireQ = 0;
    var mBurst = 0;
    var mFireCool = 0.0;
    var mAtk = 0.0;
    var mHurt = 0.0;
    var mGlow = 0.0;
    var mBob = 0.0;
    var mMsg = "";
    var mMsgT = 0.0;
    var mMsgSeq = 0;
    var mLockMsgT = 0.0;
    var mDiff = 1;
    var mVibe = true;
    var mSeed = 1;
    var mHurtSeq = 0;
    var mCue = S_NONE;

    function initialize() {}

    function rnd(n) {
        mSeed = (mSeed * 1103515245 + 12345) & 0x7FFFFFFF;
        return (mSeed >> 8) % n;
    }

    function cue(s) {
        if (s > mCue) { mCue = s; }
    }

    function say(s) {
        mMsg = s;
        mMsgT = 2.2;
        mMsgSeq++;
    }

    function loadStep(i) {
        if (i == 0) { reset(); }
        else if (i <= 4) { parseRows((i - 1) * 8, i * 8); }
        else if (i == 5) { finishDoors(); }
        else if (i == 6) { floodRooms(); }
        else { fillRooms(); }
        return i >= LOAD_STEPS - 1;
    }

    function reset() {
        mGrid = new [MW * MH];
        mBlock = new [MW * MH]b;
        mOcc = new [MW * MH]b;
        mItem = new [MW * MH];
        mNDoors = 0;
        mDX = []; mDY = []; mDOpen = []; mDSt = []; mDT = []; mDKey = []; mDVert = [];
        mPX = []; mPY = []; mPKind = [];
        mPwI = -1;
        mThings = []; mTX = []; mTY = []; mEnemies = []; mShots = []; mDyn = [];
        mHp = 100; mAmmo = 8; mWeap = W_STAFF; mHave = 3; mKeys = 0;
        mScore = 0; mKills = 0; mTotalKills = 0; mSecrets = 0; mTotalSecrets = 0;
        mTreasure = 0; mTotalTreasure = 0; mTime = 0.0; mDead = false; mWon = false;
        mWalkDir = 0; mTurnLeft = 0.0; mStuckT = 0.0; mFireQ = 0; mBurst = 0;
        mFireCool = 0.0; mAtk = 0.0; mHurt = 0.0; mGlow = 0.0; mMsgT = 0.0;
        mSeed = 20261121;
        mDoorCells = [];
    }
    var mDoorCells = [];

    function parseRows(y0, y1) {
        var dirs = mDoorCells;
        for (var y = y0; y < y1; y++) {
            var row = LEVEL[y].toCharArray();
            for (var x = 0; x < MW; x++) {
                var ch = row[x];
                var s = ch.toString();
                var cell = y * MW + x;
                mGrid[cell] = 0;
                var wi = WALL_CHARS.find(s);
                if (wi != null) { mGrid[cell] = WALL_CODES[wi]; continue; }
                var pi = PUSH_CHARS.find(s);
                if (pi != null) {
                    mGrid[cell] = PUSH0 + mPX.size();
                    mPX.add(x); mPY.add(y); mPKind.add(PUSH_KINDS[pi]);
                    mTotalSecrets++;
                    continue;
                }
                if (ch == '|' || ch == 'G' || ch == 'L') {
                    mGrid[cell] = DOOR0 + mNDoors;
                    mDX.add(x); mDY.add(y); mDOpen.add(0.0); mDSt.add(0); mDT.add(0.0);
                    mDKey.add(ch == 'G' ? 1 : ch == 'L' ? 2 : 0);
                    dirs.add(cell);
                    mNDoors++;
                    continue;
                }
                var fx = x + 0.5;
                var fy = y + 0.5;
                if (ch == 'P') { mPx = fx; mPy = fy; continue; }
                if (ch == 't') { addThing(C_DECOR, 1, SP_BRAZIER, fx, fy); mBlock[cell] = 1; }
                else if (ch == 'u') { addThing(C_DECOR, 0, SP_URN, fx, fy); mBlock[cell] = 1; }
                else if (ch == 'c') { addThing(C_DECOR, 0, SP_COLUMN, fx, fy); mBlock[cell] = 1; }
                else if (ch == 'a') { addThing(C_DECOR, 0, SP_STATUE, fx, fy); mBlock[cell] = 1; }
                else if (ch == 'k') { addThing(C_DECOR, 0, SP_BONES, fx, fy); }
                else if (ch == 'v') { addThing(C_DECOR, 0, SP_BLOOD, fx, fy); }
                else if (ch == 'h') { addItem(I_DATES, fx, fy); }
                else if (ch == 'H') { addItem(I_ANKH, fx, fy); }
                else if (ch == 'z') { addItem(I_HEART, fx, fy); }
                else if (ch == 'o') { addItem(I_AMMO, fx, fy); }
                else if (ch == 'w') { addItem(I_DISC, fx, fy); }
                else if (ch == 'y') { addItem(I_KEYG, fx, fy); }
                else if (ch == 'l') { addItem(I_KEYL, fx, fy); }
                else if (ch == 'i') { addItem(I_IDOL, fx, fy); mTotalTreasure++; }
                else if (ch == 'g') { addItem(I_CHALICE, fx, fy); mTotalTreasure++; }
                else if (ch == 'r') { addItem(I_MASK, fx, fy); mTotalTreasure++; }
                else if (ch == 'j' || ch == 'J') { addEnemy(E_JACKAL, ch == 'J', fx, fy); }
                else if (ch == 'm' || ch == 'M') { addEnemy(E_DAMNED, ch == 'M', fx, fy); }
                else if (ch == 'F') { addEnemy(E_FIEND, false, fx, fy); }
            }
        }
    }

    function finishDoors() {
        var dirs = mDoorCells;
        for (var i = 0; i < mNDoors; i++) {
            var c = dirs[i];
            var n = mGrid[c - MW];
            var s = mGrid[c + MW];
            mDVert.add(n > 0 && n < DOOR0 && s > 0 && s < DOOR0);
        }
        mDx = Math.cos(START_ANGLE);
        mDy = Math.sin(START_ANGLE);
        mPlx = -mDy * 0.66;
        mPly = mDx * 0.66;
    }

    function roomOpen(cell) {
        var c = mGrid[cell];
        return c == 0 || c >= PUSH0 && c < MOVING;
    }

    function floodRooms() {
        mRoom = new [MW * MH]b;
        for (var i = 0; i < MW * MH; i++) { mRoom[i] = 255; }
        mNRooms = 0;
        var stack = new [MW * MH];
        for (var start = 0; start < MW * MH; start++) {
            if (mRoom[start] != 255 || !roomOpen(start)) { continue; }
            var r = mNRooms;
            mNRooms++;
            mRoom[start] = r;
            stack[0] = start;
            var top = 1;
            while (top > 0) {
                top--;
                var c = stack[top];
                for (var j = 0; j < 4; j++) {
                    var q = j == 0 ? c - 1 : j == 1 ? c + 1 : j == 2 ? c - MW : c + MW;
                    if (mRoom[q] == 255 && roomOpen(q)) {
                        mRoom[q] = r;
                        stack[top] = q;
                        top++;
                    }
                }
            }
        }
    }

    function fillRooms() {
        mRoomThings = new [mNRooms];
        for (var r = 0; r < mNRooms; r++) { mRoomThings[r] = []; }
        for (var i = 0; i < mThings.size(); i++) {
            var t = mThings[i];
            var r = mRoom[t.cell];
            if (t.cls == C_ENEMY || r == 255) { mDyn.add(i); } else { mRoomThings[r].add(i); }
        }
        mDRoomA = new [mNDoors];
        mDRoomB = new [mNDoors];
        for (var d = 0; d < mNDoors; d++) {
            var c = mDY[d] * MW + mDX[d];
            var step = mDVert[d] ? 1 : MW;
            mDRoomA[d] = mRoom[c - step];
            mDRoomB[d] = mRoom[c + step];
        }
        mVisRooms = new [mNRooms];
        mRoomSeen = new [mNRooms];
        mRoomNext = new [mNRooms];
        mRouteQ = new [mNRooms];
        mRouteT = 0.0;
    }
    var mRoomNext = [];
    var mRouteQ = [];
    var mRouteT = 0.0;

    function route() {
        var next = mRoomNext;
        var q = mRouteQ;
        var ra = mDRoomA;
        var rb = mDRoomB;
        for (var r = 0; r < mNRooms; r++) { next[r] = -2; }
        var head = 0;
        var tail = 0;
        var cell = mPy.toNumber() * MW + mPx.toNumber();
        var here = mRoom[cell];
        if (here != 255) {
            next[here] = -1;
            q[tail] = here;
            tail++;
        } else {
            var d = mGrid[cell] - DOOR0;
            if (d >= 0 && d < mNDoors) {
                next[ra[d]] = -1;
                next[rb[d]] = -1;
                q[0] = ra[d];
                q[1] = rb[d];
                tail = 2;
            }
        }
        while (head < tail) {
            var r = q[head];
            head++;
            for (var d = 0; d < mNDoors; d++) {
                if (mDKey[d] != 0 && mDOpen[d] < 0.5) { continue; }
                var other = ra[d] == r ? rb[d] : rb[d] == r ? ra[d] : -1;
                if (other >= 0 && next[other] == -2) {
                    next[other] = d;
                    q[tail] = other;
                    tail++;
                }
            }
        }
    }

    function visibleRooms() {
        var seen = mRoomSeen;
        var rooms = mNRooms;
        var doors = mNDoors;
        for (var r = 0; r < rooms; r++) { seen[r] = false; }
        mNVis = 0;
        var ra = mDRoomA;
        var rb = mDRoomB;
        var cell = mPy.toNumber() * MW + mPx.toNumber();
        var here = mRoom[cell];
        if (here != 255) {
            seeRoom(here);
        } else {
            var d = mGrid[cell] - DOOR0;
            if (d >= 0 && d < doors) {
                seeRoom(ra[d]);
                seeRoom(rb[d]);
            }
        }
        var op = mDOpen;
        for (var pass = 0; pass < 3; pass++) {
            for (var d = 0; d < doors; d++) {
                var a = ra[d];
                var b = rb[d];
                if (seen[a] != seen[b] && op[d] > 0.0) { seeRoom(seen[a] ? b : a); }
            }
        }
        return mNVis;
    }

    function seeRoom(r) {
        if (mRoomSeen[r]) { return; }
        mRoomSeen[r] = true;
        mVisRooms[mNVis] = r;
        mNVis++;
    }
    var mNVis = 0;

    function addThing(cls, kind, spr, x, y) {
        var t = new Thing(mThings.size(), cls, kind, spr, x, y);
        mThings.add(t);
        mTX.add(x);
        mTY.add(y);
        return t;
    }

    function addItem(kind, x, y) {
        var t = addThing(C_ITEM, kind, ITEM_SPR[kind], x, y);
        if (mItem[t.cell] == null) { mItem[t.cell] = t; }
        return t;
    }

    function addEnemy(kind, patrol, x, y) {
        var e = addThing(C_ENEMY, kind, E_SPR[kind], x, y);
        e.hp = E_HP[kind];
        e.st = patrol ? ST_PATROL : ST_STAND;
        e.vx = 1.0;
        e.vy = 0.0;
        e.t = rnd(30) / 100.0;
        mEnemies.add(e);
        e.slot = mEnemies.size();
        mOcc[e.cell] = e.slot;
        mTotalKills++;
    }

    function hide(t) {
        t.live = false;
        mTX[t.id] = -1000.0;
        mTY[t.id] = -1000.0;
    }

    function place(t, x, y) {
        t.x = x;
        t.y = y;
        mTX[t.id] = x;
        mTY[t.id] = y;
    }

    function setControls(step, auto) {
        mTurnStep = step;
        mAim = Math.tan(step / 2 + 0.06) / 0.66;
        mAutoStrike = auto;
    }

    function turn(a) {
        var c = Math.cos(a);
        var s = Math.sin(a);
        var dx = mDx;
        mDx = dx * c - mDy * s;
        mDy = dx * s + mDy * c;
        var px = mPlx;
        mPlx = px * c - mPly * s;
        mPly = px * s + mPly * c;
    }

    function doorAt(code) {
        return code >= DOOR0 && code < PUSH0;
    }

    function walkable(x, y) {
        if (x < 0 || y < 0 || x >= MW || y >= MH) { return false; }
        var cell = y.toNumber() * MW + x.toNumber();
        var c = mGrid[cell];
        if (c == 0) { return mBlock[cell] == 0; }
        if (c >= DOOR0 && c < PUSH0) { return mDOpen[c - DOOR0] > 0.9; }
        return false;
    }

    function playerFree(x, y) {
        if (!walkable(x, y)) { return false; }
        var o = mOcc[y.toNumber() * MW + x.toNumber()];
        if (o != 0) {
            var e = mEnemies[o - 1];
            if (e.st < ST_DIE) {
                var ex = e.x - x;
                var ey = e.y - y;
                if (ex * ex + ey * ey < 0.36) { return false; }
            }
        }
        return true;
    }

    function movePlayer(d) {
        var r = BODY_R;
        var nx = mPx + mDx * d;
        var ny = mPy + mDy * d;
        var sx = nx > mPx ? r : -r;
        if (playerFree(nx + sx, mPy - r) && playerFree(nx + sx, mPy + r)) { mPx = nx; }
        var sy = ny > mPy ? r : -r;
        if (playerFree(mPx - r, ny + sy) && playerFree(mPx + r, ny + sy)) { mPy = ny; }
    }

    function step(dt) {
        if (mDead || mWon) { return; }
        mTime += dt;
        if (mTurnLeft != 0.0) {
            var a = (mTurnStep * 9.0 > TURN_RATE ? mTurnStep * 9.0 : TURN_RATE) * dt;
            if (mTurnLeft > -a && mTurnLeft < a) { a = mTurnLeft; } else if (mTurnLeft < 0) { a = -a; }
            turn(a);
            mTurnLeft -= a;
        }
        if (mWalkDir != 0) {
            var x0 = mPx;
            var y0 = mPy;
            var want = (mWalkDir > 0 ? WALK_SPEED : BACK_SPEED) * dt;
            movePlayer(mWalkDir > 0 ? want : -want);
            mBob += dt * 9.0;
            var busy = mWalkDir > 0 && use();
            var mx = mPx - x0;
            var my = mPy - y0;
            if (!busy && mx * mx + my * my < want * want * 0.09) {
                mStuckT += dt;
                if (mStuckT > 0.25) { mWalkDir = 0; }
            } else {
                mStuckT = 0.0;
            }
        }
        var cell = mPy.toNumber() * MW + mPx.toNumber();
        var it = mItem[cell];
        if (it != null && it.live) { pickup(it); }

        mFireCool -= dt;
        mAtk -= dt;
        mHurt -= dt;
        mGlow -= dt;
        mMsgT -= dt;
        mLockMsgT -= dt;
        if (mAutoStrike && mFireCool <= 0 && mFireQ == 0 && mBurst == 0) {
            mAutoT -= dt;
            if (mAutoT <= 0) {
                mAutoT = 0.15;
                if (target(mWeap == W_KHOPESH ? 1.5 : 14.0) != null) { mFireQ = 1; }
            }
        }
        if (mFireCool <= 0) {
            if (mBurst > 0) { mBurst--; fire(true); }
            else if (mFireQ > 0) { mFireQ--; fire(false); }
        }
        stepDoors(dt);
        if (mPwI >= 0) { stepPushwall(dt); }
        mFrame++;
        mRouteT -= dt;
        if (mRouteT <= 0) {
            mRouteT = 0.5;
            route();
        }
        var en = mEnemies;
        var ne = en.size();
        mLookT += dt;
        while (mLookT > LOOK_S) {
            mLookT -= LOOK_S;
            mLook = (mLook + 1) % ne;
            if (en[mLook].st == ST_STAND) { lookFor(en[mLook]); }
        }
        var odd = mFrame % 2;
        for (var i = 0; i < ne; i++) {
            var e = en[i];
            var st = e.st;
            if (st == ST_DEAD || st == ST_STAND) { continue; }
            if (st == ST_PATROL) {
                if (i % 2 == odd) { stepEnemy(e, dt * 2); }
            } else {
                stepEnemy(e, dt);
            }
        }
        var sh = mShots;
        for (var i = 0; i < sh.size(); i++) {
            var s = sh[i];
            if (s.live) { stepShot(s, dt); }
        }
    }

    function use() {
        var ax = mPx + mDx * 0.7;
        var ay = mPy + mDy * 0.7;
        if (ax < 0 || ay < 0 || ax >= MW || ay >= MH) { return false; }
        var cx = ax.toNumber();
        var cy = ay.toNumber();
        var c = mGrid[cy * MW + cx];
        if (c >= DOOR0 && c < PUSH0) {
            var d = c - DOOR0;
            var k = mDKey[d];
            if (k != 0 && (mKeys & k) == 0) {
                if (mLockMsgT <= 0) {
                    say(k == 1 ? "Needs the ankh key" : "Needs the scarab key");
                    mLockMsgT = 2.5;
                }
                return false;
            }
            openDoor(d);
            return true;
        }
        if (c >= PUSH0 && c < MOVING && mPwI < 0) {
            push(c - PUSH0);
            return false;
        }
        if (c == K_EXIT + 1) {
            mWon = true;
            mScore += timeBonus();
        }
        return false;
    }

    function timeBonus() {
        var left = LEVEL_PAR_S - mTime.toNumber();
        return left > 0 ? left * 10 : 0;
    }

    function openDoor(d) {
        var s = mDSt[d];
        if (s == 0 || s == 3) {
            mDSt[d] = 1;
            var dx = mDX[d] + 0.5 - mPx;
            var dy = mDY[d] + 0.5 - mPy;
            if (dx * dx + dy * dy < 36.0) { cue(S_DOOR); }
        }
        else if (s == 2) { mDT[d] = 4.0; }
    }

    function inDoorway(d) {
        var x = mPx - mDX[d];
        var y = mPy - mDY[d];
        return x > -BODY_R && x < 1.0 + BODY_R && y > -BODY_R && y < 1.0 + BODY_R;
    }

    function stepDoors(dt) {
        var st = mDSt;
        for (var i = 0; i < mNDoors; i++) {
            var s = st[i];
            if (s == 0) { continue; }
            if (s == 1) {
                var o = mDOpen[i] + dt * 1.25;
                if (o >= 1.0) { o = 1.0; st[i] = 2; mDT[i] = 4.0; }
                mDOpen[i] = o;
            } else if (s == 2) {
                mDT[i] -= dt;
                if (mDT[i] <= 0) {
                    var cell = mDY[i] * MW + mDX[i];
                    if (inDoorway(i) || mOcc[cell] != 0 || mItem[cell] != null && mItem[cell].live) { mDT[i] = 1.0; }
                    else { st[i] = 3; }
                }
            } else {
                var cell = mDY[i] * MW + mDX[i];
                if (inDoorway(i) || mOcc[cell] != 0) { st[i] = 1; continue; }
                var o = mDOpen[i] - dt * 1.25;
                if (o <= 0.0) { o = 0.0; st[i] = 0; }
                mDOpen[i] = o;
            }
        }
    }

    function push(p) {
        var dx = 0;
        var dy = 0;
        if ((mDx < 0 ? -mDx : mDx) > (mDy < 0 ? -mDy : mDy)) { dx = mDx > 0 ? 1 : -1; } else { dy = mDy > 0 ? 1 : -1; }
        var x = mPX[p];
        var y = mPY[p];
        var next = (y + dy) * MW + x + dx;
        if (mGrid[next] != 0 || mBlock[next] != 0 || mOcc[next] != 0) { return; }
        mPwI = p;
        mPwDX = dx;
        mPwDY = dy;
        mPwBX = x.toFloat();
        mPwBY = y.toFloat();
        mPwMoved = 0.0;
        mPwKind = mPKind[p];
        mGrid[y * MW + x] = MOVING;
        mGrid[next] = MOVING;
        mSecrets++;
        mScore += 500;
        say("A secret passage!");
        cue(S_DOOR);
    }

    function stepPushwall(dt) {
        var was = mPwMoved.toNumber();
        mPwMoved += dt * 1.2;
        var x0 = mPX[mPwI];
        var y0 = mPY[mPwI];
        var now = mPwMoved.toNumber();
        if (now > was) {
            mGrid[(y0 + mPwDY * was) * MW + x0 + mPwDX * was] = 0;
            var ahead = (y0 + mPwDY * (now + 1)) * MW + x0 + mPwDX * (now + 1);
            if (now >= 2 || mGrid[ahead] != 0 || mBlock[ahead] != 0 || mOcc[ahead] != 0) {
                mGrid[(y0 + mPwDY * now) * MW + x0 + mPwDX * now] = mPwKind + 1;
                mPwI = -1;
                return;
            }
            mGrid[ahead] = MOVING;
        }
        mPwBX = x0 + mPwDX * mPwMoved;
        mPwBY = y0 + mPwDY * mPwMoved;
    }

    function pickup(t) {
        var k = t.kind;
        if (k == I_DATES || k == I_ANKH) {
            if (mHp >= 100) { return; }
            mHp += k == I_DATES ? 10 : 25;
            if (mHp > 100) { mHp = 100; }
        } else if (k == I_HEART) {
            mHp = 150;
            mAmmo += 25;
        } else if (k == I_AMMO || k == I_DROP) {
            if (mAmmo >= 99) { return; }
            mAmmo += k == I_AMMO ? 8 : 4;
            if (mWeap == W_KHOPESH) { mWeap = (mHave & 4) != 0 ? W_DISC : W_STAFF; }
        } else if (k == I_DISC) {
            mHave |= 4;
            mAmmo += 12;
            mWeap = W_DISC;
        } else if (k == I_KEYG) {
            mKeys |= 1;
        } else if (k == I_KEYL) {
            mKeys |= 2;
        } else {
            mTreasure++;
            mScore += TREASURE_PTS[k];
        }
        if (mAmmo > 99) { mAmmo = 99; }
        say(ITEM_MSG[k]);
        mGlow = 0.18;
        cue(S_PICKUP);
        hide(t);
        if (mItem[t.cell] == t) { mItem[t.cell] = null; }
    }

    function fire(burst) {
        if (mWeap != W_KHOPESH && mAmmo <= 0) {
            mWeap = W_KHOPESH;
            mBurst = 0;
        }
        if (mWeap == W_KHOPESH) {
            mAtk = 0.25;
            mFireCool = 0.45;
            cue(S_SWING);
            var e = target(1.5);
            if (e != null) { hurtEnemy(e, 14 + rnd(14)); }
            return;
        }
        mAmmo--;
        cue(S_SHOT);
        noise();
        var e = target(40.0);
        if (mWeap == W_DISC) {
            mAtk = 0.09;
            if (!burst) { mBurst = 2; }
            mFireCool = mBurst > 0 ? 0.11 : 0.45;
            if (e != null) { hurtEnemy(e, 8 + rnd(10)); }
        } else {
            mAtk = 0.15;
            mFireCool = 0.42;
            if (e != null) {
                var dx = e.x - mPx;
                var dy = e.y - mPy;
                var d2 = dx * dx + dy * dy;
                hurtEnemy(e, d2 < 4.0 ? 18 + rnd(12) : d2 < 36.0 ? 11 + rnd(12) : 6 + rnd(10));
            }
        }
    }

    function target(reach) {
        var best = null;
        var bestD = reach;
        var invDet = 1.0 / (mPlx * mDy - mDx * mPly);
        var en = mEnemies;
        for (var i = 0; i < en.size(); i++) {
            var e = en[i];
            if (e.st >= ST_DIE) { continue; }
            var sx = e.x - mPx;
            var sy = e.y - mPy;
            var ty = invDet * (-mPly * sx + mPlx * sy);
            if (ty <= 0.1 || ty >= bestD) { continue; }
            var tx = invDet * (mDy * sx - mDx * sy);
            if (tx < 0) { tx = -tx; }
            if (tx > 0.35 + mAim * ty) { continue; }
            if (!los(mPx, mPy, e.x, e.y)) { continue; }
            best = e;
            bestD = ty;
        }
        return best;
    }

    function noise() {
        var en = mEnemies;
        for (var i = 0; i < en.size(); i++) {
            var e = en[i];
            if (e.st > ST_PATROL) { continue; }
            var dx = e.x - mPx;
            var dy = e.y - mPy;
            var d2 = dx * dx + dy * dy;
            if (d2 < 25.0 || d2 < 100.0 && los(e.x, e.y, mPx, mPy)) { alert(e); }
        }
    }

    function alert(e) {
        e.st = ST_CHASE;
        e.cool = 0.3 + rnd(40) / 100.0;
    }

    function hurtEnemy(e, dmg) {
        e.hp -= dmg;
        if (e.hp <= 0) {
            e.st = ST_DIE;
            e.t = 0.35;
            e.spr = E_SPR[e.kind] + 4;
            mKills++;
            cue(S_KILL);
            mScore += E_SCORE[e.kind];
            if (mOcc[e.cell] == e.slot) { mOcc[e.cell] = 0; }
            if (e.kind == E_DAMNED && mItem[e.cell] == null) {
                mDyn.add(addItem(I_DROP, e.cell % MW + 0.5, e.cell / MW + 0.5).id);
            }
            return;
        }
        if (e.st <= ST_PATROL) { alert(e); }
        if (rnd(100) < E_PAIN_PCT[e.kind]) {
            e.st = ST_PAIN;
            e.t = 0.22;
            e.spr = E_SPR[e.kind] + 3;
        }
    }

    function hurtPlayer(dmg) {
        if (mDead) { return; }
        var d = (dmg * DIFF_DMG[mDiff]).toNumber();
        if (d < 1) { d = 1; }
        mHp -= d;
        mHurt = 0.3;
        mHurtSeq++;
        cue(S_HURT);
        if (mVibe && Attention has :vibrate) {
            Attention.vibrate([new Attention.VibeProfile(60, 90)]);
        }
        if (mHp <= 0) {
            mHp = 0;
            mDead = true;
        }
    }

    function los(x0, y0, x1, y1) {
        var rdx = x1 - x0;
        var rdy = y1 - y0;
        var mx = x0.toNumber();
        var my = y0.toNumber();
        var tx = x1.toNumber();
        var ty = y1.toNumber();
        var ddx = rdx == 0.0 ? 1000000.0 : 1.0 / rdx;
        if (ddx < 0) { ddx = -ddx; }
        var ddy = rdy == 0.0 ? 1000000.0 : 1.0 / rdy;
        if (ddy < 0) { ddy = -ddy; }
        var stepX = 1;
        var stepY = 1;
        var sdx;
        var sdy;
        if (rdx < 0) { stepX = -1; sdx = (x0 - mx) * ddx; } else { sdx = (mx + 1.0 - x0) * ddx; }
        if (rdy < 0) { stepY = -1; sdy = (y0 - my) * ddy; } else { sdy = (my + 1.0 - y0) * ddy; }
        var g = mGrid;
        var dop = mDOpen;
        for (var i = 0; i < 48; i++) {
            if (mx == tx && my == ty) { return true; }
            if (sdx < sdy) { sdx += ddx; mx += stepX; } else { sdy += ddy; my += stepY; }
            var c = g[my * MW + mx];
            if (c != 0) {
                if (c >= DOOR0 && c < PUSH0) {
                    if (dop[c - DOOR0] < 0.6) { return false; }
                } else {
                    return false;
                }
            }
        }
        return false;
    }

    function enemyFree(e, x, y) {
        if (x < 0 || y < 0 || x >= MW || y >= MH) { return false; }
        var cell = y.toNumber() * MW + x.toNumber();
        var c = mGrid[cell];
        if (c != 0) {
            if (c >= DOOR0 && c < PUSH0) {
                var d = c - DOOR0;
                if (mDOpen[d] > 0.9) { return occFree(e, cell); }
                if (mDKey[d] == 0) { openDoor(d); }
            }
            return false;
        }
        if (mBlock[cell] != 0) { return false; }
        return occFree(e, cell);
    }

    function occFree(e, cell) {
        var o = mOcc[cell];
        return o == 0 || o == e.slot;
    }

    function moveEnemy(e, ux, uy, d) {
        var nx = e.x + ux * d;
        var ny = e.y + uy * d;
        var moved = false;
        var x = e.x;
        var y = e.y;
        if (enemyFree(e, nx + (ux > 0 ? 0.3 : -0.3), y)) { x = nx; moved = true; }
        if (enemyFree(e, x, ny + (uy > 0 ? 0.3 : -0.3))) { y = ny; moved = true; }
        if (!moved) { return false; }
        place(e, x, y);
        var cell = y.toNumber() * MW + x.toNumber();
        if (cell != e.cell) {
            if (mOcc[e.cell] == e.slot) { mOcc[e.cell] = 0; }
            mOcc[cell] = e.slot;
            e.cell = cell;
        }
        return true;
    }

    function stepEnemy(e, dt) {
        var st = e.st;
        e.t -= dt;
        var k = e.kind;
        if (st <= ST_PATROL) {
            if (st == ST_PATROL) {
                if (!moveEnemy(e, e.vx, e.vy, E_SPEED[k] * 0.45 * dt)) {
                    var vx = e.vx;
                    e.vx = -e.vy;
                    e.vy = vx;
                }
                walkAnim(e, dt);
            }
            if (e.t <= 0) {
                e.t = 0.3;
                lookFor(e);
            }
            return;
        }
        if (st == ST_DIE) {
            if (e.t <= 0) { e.st = ST_DEAD; e.spr = E_SPR[k] + 5; }
            return;
        }
        if (st == ST_PAIN) {
            if (e.t <= 0) { e.st = ST_CHASE; e.spr = E_SPR[k]; }
            return;
        }
        var dx = mPx - e.x;
        var dy = mPy - e.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (st == ST_ATTACK) {
            if (e.t <= 0) {
                strike(e, dx, dy, dist);
                e.st = ST_CHASE;
                e.spr = E_SPR[k];
                e.cool = E_COOL[k] * (0.8 + rnd(40) / 100.0);
            }
            return;
        }
        e.cool -= dt;
        var reach = E_REACH[k];
        if (e.cool <= 0) {
            if (dist < reach || E_BALLS[k] > 0 && dist < 14.0) {
                e.sees = los(e.x, e.y, mPx, mPy);
                if (e.sees) {
                    e.st = ST_ATTACK;
                    e.t = k == E_JACKAL ? 0.25 : 0.45;
                    e.spr = E_SPR[k] + 2;
                    return;
                }
                e.cool = 0.3;
            }
        }
        var keep = !e.sees ? 0.5 : reach > 0 ? reach * 0.7 : 2.5;
        var room = mRoom[e.cell];
        var via = room == 255 ? -1 : mRoomNext[room];
        if (via >= 0) {
            dx = mDX[via] + 0.5 - e.x;
            dy = mDY[via] + 0.5 - e.y;
            dist = Math.sqrt(dx * dx + dy * dy);
            keep = 0.0;
        }
        if (dist > keep && dist > 0.01) {
            var ux = dx / dist;
            var uy = dy / dist;
            var spd = E_SPEED[k] * dt;
            if (e.detour > 0) {
                e.detour -= dt;
                if (!moveEnemy(e, e.vx, e.vy, spd)) { e.detour = 0.0; }
            } else if (!moveEnemy(e, ux, uy, spd)) {
                if (rnd(2) == 0) { e.vx = -uy; e.vy = ux; } else { e.vx = uy; e.vy = -ux; }
                e.detour = 0.6;
            }
            walkAnim(e, dt);
        }
    }

    function lookFor(e) {
        var dx = mPx - e.x;
        var dy = mPy - e.y;
        if (dx * dx + dy * dy < 196.0 && los(e.x, e.y, mPx, mPy)) { alert(e); }
    }

    function walkAnim(e, dt) {
        var f = ((mTime + e.id * 0.13) * (e.kind == E_JACKAL ? 6.0 : 3.5)).toNumber() % 2;
        e.spr = E_SPR[e.kind] + f;
    }

    function strike(e, dx, dy, dist) {
        var k = e.kind;
        if (dist < E_REACH[k] * 1.25) {
            hurtPlayer(E_MIN[k] + rnd(E_MAX[k] - E_MIN[k] + 1));
            return;
        }
        var n = E_BALLS[k];
        if (n == 0) { return; }
        var a = Math.atan2(dy, dx);
        for (var i = 0; i < n; i++) {
            var aa = a + (i - (n - 1) / 2.0) * 0.16;
            shoot(e, Math.cos(aa), Math.sin(aa), E_MIN[k] + rnd(E_MAX[k] - E_MIN[k] + 1));
        }
    }

    function shoot(e, ux, uy, dmg) {
        var s = null;
        for (var i = 0; i < mShots.size(); i++) {
            if (!mShots[i].live) { s = mShots[i]; break; }
        }
        if (s == null) {
            s = addThing(C_SHOT, 0, SP_FIRE, e.x, e.y);
            mShots.add(s);
            mDyn.add(s.id);
        }
        s.live = true;
        s.st = 0;
        s.vx = ux * 3.6;
        s.vy = uy * 3.6;
        s.hp = dmg;
        s.spr = SP_FIRE;
        place(s, e.x + ux * 0.4, e.y + uy * 0.4);
    }

    function stepShot(s, dt) {
        if (s.st == 1) {
            s.t -= dt;
            if (s.t <= 0) { hide(s); }
            return;
        }
        var x = s.x + s.vx * dt;
        var y = s.y + s.vy * dt;
        s.spr = SP_FIRE + (mTime * 10).toNumber() % 2;
        var dx = x - mPx;
        var dy = y - mPy;
        if (dx * dx + dy * dy < 0.16) {
            hurtPlayer(s.hp);
            boom(s, x, y);
            return;
        }
        var c = mGrid[y.toNumber() * MW + x.toNumber()];
        if (c != 0 && !(c >= DOOR0 && c < PUSH0 && mDOpen[c - DOOR0] > 0.9)) {
            boom(s, s.x, s.y);
            return;
        }
        place(s, x, y);
    }

    function boom(s, x, y) {
        s.st = 1;
        s.t = 0.2;
        s.spr = SP_BOOM;
        place(s, x, y);
    }
}
