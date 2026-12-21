import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const HERO_HP = 6;
const START_TITLE_MS = 2200;
const TITLE_TOP = 104;
const CAMERA_END = LEVEL_W - SCREEN_W;
const HERO_AHEAD = 150;
const RUN_SPEED = 128;
const JUMP_SPEED = -400;
const GRAVITY = 1000;
const SHOT_SPEED = 960;
const SHOT_GAP_MS = 74;
const BURST = 5;
const IDLE_MS = 8000;

const AIM_LEVEL = 6;
const AIM_RECOIL = 7;
const AIM_DIAGONAL = 8;
const AIM_UP = 9;
const POSE_JUMP = 10;
const POSE_THROW = 11;

const SOLO_FRONT_DIM = 5;
const SOLO_FRONT = 6;

const MAX_ENEMIES = 24;
const ADVANCE = 0;
const ATTACK = 1;
const FLUNG = 2;
const DOWN = 3;

const MAX_SHOTS = 40;
const TRACER = 0;
const PELLET = 1;
const ORB = 2;
const ROCKET = 3;
const GRENADE = 4;

const NO_TARGET = -1;
const BOSS_TARGET = 99;

const BOSS_AWAY = 0;
const BOSS_ARRIVES = 1;
const BOSS_FIGHTS = 2;
const BOSS_BURNS = 3;
const BOSS_GONE = 4;
const BOSS_HP = 130;
const BOSS_POST = LEVEL_W - 140;
const BOSS_REACH = 136 << 4;
const BOSS_GUN_X = -40;
const BOSS_GUN_Y = -84;

// The run-and-gun rules. Positions are level coordinates in 1/16 pixel and speeds in pixels a second,
// so a step is speed * ms >> 6.
class Game {
    var sound as Sound = new Sound();
    var camera as Number = 0;
    var submitEarly as Boolean = true;
    private var mArt as Art;
    private var mStage as Stage;
    private var mFx as Fx;
    private var mEvents as Array<Array<Number>> = Script.events();
    private var mNext as Number = 0;
    private var mClock as Number = 0;
    private var mTurn as Number = 0;
    private var mRelight as Boolean = false;
    private var mStatusShown as Number = -1;
    private var mStatus as Number = 0;
    private var mFreezeMs as Number = 0;
    private var mTitleMs as Number = 0;
    private var mTitleStart as Array<Array<Number>> = Baked.titleStart();
    private var mTitleComplete as Array<Array<Number>> = Baked.titleComplete();
    private var mShakeMs as Number = 0;
    private var mShake as Number = 0;
    private var mFlashMs as Number = 0;
    private var mScore as Number = 0;

    private var mAutopilot as Boolean = true;
    private var mIdleMs as Number = 0;
    private var mWay as Number = 0;

    private var mX as Number = 0;
    private var mY as Number = 0;
    private var mVy as Number = 0;
    private var mGrounded as Boolean = true;
    private var mFacing as Number = 1;
    private var mStride as Number = 0;
    private var mHp as Number = HERO_HP;
    private var mSafeMs as Number = 0;
    private var mBurst as Number = 0;
    private var mGapMs as Number = 0;
    private var mAim as Number = AIM_LEVEL;
    private var mAimMs as Number = 0;
    private var mMuzzleMs as Number = 0;
    private var mMuzzleX as Number = 0;
    private var mMuzzleY as Number = 0;
    private var mThrowMs as Number = 0;
    private var mLobMs as Number = 0;
    private var mHeroLit as Array<Number> = new Array<Number>[HERO_FRAMES * 2];

    private var mEnemies as Number = 0;
    private var mEx as Array<Number> = new Array<Number>[MAX_ENEMIES];
    private var mEy as Array<Number> = new Array<Number>[MAX_ENEMIES];
    private var mEvx as Array<Number> = new Array<Number>[MAX_ENEMIES];
    private var mEvy as Array<Number> = new Array<Number>[MAX_ENEMIES];
    private var mEkind as Array<Number> = new Array<Number>[MAX_ENEMIES];
    private var mEstate as Array<Number> = new Array<Number>[MAX_ENEMIES];
    private var mEms as Array<Number> = new Array<Number>[MAX_ENEMIES];
    private var mEhp as Array<Number> = new Array<Number>[MAX_ENEMIES];
    private var mEid as Array<Number> = new Array<Number>[MAX_ENEMIES];
    private var mEflash as Array<Number> = new Array<Number>[MAX_ENEMIES];
    private var mIds as Number = 0;

    private var mShots as Number = 0;
    private var mSx as Array<Number> = new Array<Number>[MAX_SHOTS];
    private var mSy as Array<Number> = new Array<Number>[MAX_SHOTS];
    private var mSvx as Array<Number> = new Array<Number>[MAX_SHOTS];
    private var mSvy as Array<Number> = new Array<Number>[MAX_SHOTS];
    private var mSkind as Array<Number> = new Array<Number>[MAX_SHOTS];
    private var mSms as Array<Number> = new Array<Number>[MAX_SHOTS];
    private var mStarget as Array<Number> = new Array<Number>[MAX_SHOTS];

    private var mBossState as Number = BOSS_AWAY;
    private var mBossX as Number = 0;
    private var mBossHp as Number = 0;
    private var mBossMs as Number = 0;
    private var mBossFlash as Number = 0;
    private var mBossRecoil as Number = 0;
    private var mBossLit as Number = 0;

    function initialize(art as Art) {
        mArt = art;
        mStage = new Stage(art);
        mFx = new Fx(art, mStage);
        for (var i = 0; i < mHeroLit.size(); i++) { mHeroLit[i] = 0; }
        restart();
    }

    function restart() as Void {
        camera = 0;
        mNext = 0;
        mTitleMs = 0;
        mEnemies = 0;
        mShots = 0;
        mScore = 0;
        mX = 90 << 4;
        mY = GROUND_Y << 4;
        mVy = 0;
        mHp = HERO_HP;
        mSafeMs = 1500;
        mBurst = 0;
        mFacing = 1;
        mBossState = BOSS_AWAY;
        mFx.clear();
    }

    function census() as String {
        return "enemies=" + mEnemies + " shots=" + mShots + " " + mFx.census() + " hp=" + mHp + " score=" + mScore + " boss=" + mBossState + ":" + mBossHp;
    }

    private function takeOver() as Void {
        mAutopilot = false;
        mIdleMs = 0;
    }

    function steer(way as Number) as Void {
        takeOver();
        mWay = way;
    }

    function pressFire() as Void {
        takeOver();
        mBurst = BURST;
    }

    function pressJump() as Void {
        takeOver();
        jump();
    }

    function pressGrenade() as Void {
        takeOver();
        lob();
    }

    function toggleAutopilot() as Void {
        mAutopilot = !mAutopilot;
        mIdleMs = 0;
        mWay = 0;
    }

    private function jump() as Void {
        if (mGrounded) {
            mVy = JUMP_SPEED;
            mGrounded = false;
        }
    }

    private function lob() as Void {
        if (mLobMs > 0) { return; }
        mLobMs = 520;
        mThrowMs = 230;
        shoot(GRENADE, (mX >> 4) + mFacing * 14, (mY >> 4) - 66, mFacing * 215, -330, 1500, NO_TARGET);
    }

    // Plays by itself until someone touches a control, and again after a while without one.
    private function drive() as Void {
        var eX = mEx;
        var eKind = mEkind;
        var eState = mEstate;
        var sX = mSx;
        var sY = mSy;
        var sKind = mSkind;
        var hero = mX >> 4;
        var nearest = 9999;
        var crowd = 0;
        for (var i = 0; i < mEnemies; i++) {
            if (eState[i] >= FLUNG) { continue; }
            var gap = (eX[i] >> 4) - hero;
            var kind = eKind[i];
            if (gap < 10 || (kind == BARREL || kind == CRATE) && gap > 210) { continue; }
            if (gap < nearest) { nearest = gap; }
            if (gap > 130 && gap < 290) { crowd++; }
        }
        if (mBossState == BOSS_FIGHTS) {
            var gap = (mBossX >> 4) - 120 - hero;
            if (gap < nearest) { nearest = gap; }
            crowd = mFx.random() < 6 ? 3 : 0;
        }
        mWay = nearest > 215 ? 1 : nearest < 105 && hero > camera + 60 ? -1 : 0;
        if (nearest < 320) {
            if (mBurst == 0) { mBurst = 3; }
            // Back away from a crowd without turning round.
            mFacing = 1;
            if (mAimMs < 100) { mAimMs = 100; }
        }
        if (crowd >= 3 && mFx.random() < 24) { lob(); }
        for (var i = 0; i < mShots; i++) {
            if (sKind[i] == ORB || sKind[i] == ROCKET) {
                var gap = (sX[i] >> 4) - hero;
                if (gap > 20 && gap < 78 && (mY - sY[i]) >> 4 < 70) { jump(); }
            }
        }
    }

    // The scenery goes to the GPU first, lit and placed as the last step left it, and is drawn while
    // the rules run. The sprites follow at the same camera.
    function frame(dc as Graphics.Dc, ms as Number) as Void {
        var cam = camera;
        var shake = mShake;
        // Explosions change brightness every BOOM_FRAME_MS, so relighting every other frame keeps up.
        mRelight = !mRelight;
        if (!mRelight) { mStage.applyLights(); }
        mStage.draw(dc, cam, shake);
        if (submitEarly) { mStage.submit(dc); }
        update(ms);
        draw(dc, cam, shake);
    }

    private function update(ms as Number) as Void {
        sound.tick(ms);
        if (mFreezeMs > 0) {
            mFreezeMs -= ms;
            if (mRelight) { gatherLights(); }
            return;
        }
        mClock += ms;
        mTitleMs += ms;
        mTurn++;
        if (mAutopilot) {
            if ((mTurn & 1) == 0) { drive(); }
        } else if (mWay == 0) {
            mIdleMs += ms;
            if (mIdleMs > IDLE_MS) { mAutopilot = true; }
        }
        runScript();
        moveHero(ms);
        moveCamera(ms);
        moveEnemies(ms);
        moveShots(ms);
        if (mBossState != BOSS_AWAY) { moveBoss(ms); }
        mFx.tick(ms);
        if (mShakeMs > 0) {
            mShakeMs -= ms;
            mShake = ((mClock >> 5 & 1) * 2 - 1) * (mShakeMs > 220 ? 5 : mShakeMs > 90 ? 3 : 1);
        } else {
            mShake = 0;
        }
        if (mRelight) { gatherLights(); }
    }

    private function gatherLights() as Void {
        mStage.beginLights(camera);
        mFx.light(mStage);
        if (mMuzzleMs > 0) { mStage.light(mMuzzleX, mMuzzleY, 118); }
    }

    private function runScript() as Void {
        while (mNext < mEvents.size()) {
            var event = mEvents[mNext];
            if (camera < event[0]) { return; }
            var kind = event[1];
            if (kind == GATE) {
                for (var i = 0; i < mEnemies; i++) {
                    if (mEkind[i] <= DRONE && mEstate[i] < FLUNG) { return; }
                }
            } else if (kind == BOSS) {
                mBossState = BOSS_ARRIVES;
                mBossX = (LEVEL_W + 140) << 4;
                mBossHp = BOSS_HP;
                mBossMs = 0;
                mBossRecoil = 0;
            } else {
                spawn(kind, kind <= DRONE ? camera + SCREEN_W + 40 + event[2] : event[2], event[3]);
            }
            mNext++;
        }
    }

    private function moveHero(ms as Number) as Void {
        var x = mX + (mWay * RUN_SPEED * ms >> 6);
        var least = (camera + 34) << 4;
        var most = (camera + SCREEN_W - 40) << 4;
        if (mBossState != BOSS_AWAY && mBossState != BOSS_GONE && most > mBossX - BOSS_REACH) { most = mBossX - BOSS_REACH; }
        mX = x < least ? least : x > most ? most : x;
        if (mWay != 0) {
            mStride += ms;
            if (mAimMs <= 0) { mFacing = mWay; }
        }
        var floor = mStage.groundAt(mX >> 4) << 4;
        if (mGrounded) {
            mY = floor;
        } else {
            mVy += GRAVITY * ms / 1000;
            mY += mVy * ms >> 6;
            if (mY >= floor && mVy > 0) {
                mY = floor;
                mGrounded = true;
            }
        }
        if (mSafeMs > 0) { mSafeMs -= ms; }
        if (mThrowMs > 0) { mThrowMs -= ms; }
        if (mLobMs > 0) { mLobMs -= ms; }
        if (mAimMs > 0) { mAimMs -= ms; }
        if (mMuzzleMs > 0) { mMuzzleMs -= ms; }
        if (mGapMs > 0) { mGapMs -= ms; }
        if (mBurst > 0 && mGapMs <= 0) {
            mBurst--;
            fire();
        }
    }

    private function moveCamera(ms as Number) as Void {
        var stop = CAMERA_END;
        if (mNext < mEvents.size() && mEvents[mNext][1] == GATE) { stop = mEvents[mNext][0]; }
        var want = (mX >> 4) - HERO_AHEAD;
        if (want > stop) { want = stop; }
        if (want > camera) {
            var step = ((want - camera) * ms >> 7) + 1;
            camera += step > want - camera ? want - camera : step;
        }
    }

    // Fires one round at the nearest thing ahead. The round carries its target and the time it needs
    // to get there, so rounds in flight are never tested against every enemy.
    private function fire() as Void {
        var eX = mEx;
        var eY = mEy;
        var eKind = mEkind;
        var eState = mEstate;
        var eId = mEid;
        var hx = mX >> 4;
        var hy = (mY >> 4) - 50;
        var best = NO_TARGET;
        var bestGap = 420;
        var tx = hx + mFacing * 400;
        var ty = hy;
        for (var i = 0; i < mEnemies; i++) {
            if (eState[i] >= FLUNG) { continue; }
            var gap = ((eX[i] >> 4) - hx) * mFacing;
            var kind = eKind[i];
            if (kind >= BARREL) { gap += 40; }
            if (gap > 0 && gap < bestGap) {
                bestGap = gap;
                best = eId[i];
                tx = eX[i] >> 4;
                ty = (eY[i] >> 4) - (kind == DRONE ? 0 : kind >= BARREL ? 24 : 44);
            }
        }
        if (mBossState == BOSS_FIGHTS && ((mBossX >> 4) - 70 - hx) < bestGap) {
            best = BOSS_TARGET;
            tx = (mBossX >> 4) - 70 + (mFx.random() >> 2);
            ty = GROUND_Y - 50 - (mFx.random() >> 3);
        }
        var dx = (tx - hx) * mFacing;
        var up = hy - ty;
        mAim = up * 2 < dx ? AIM_LEVEL : up < dx * 2 ? AIM_DIAGONAL : AIM_UP;
        var frame = mAim + (mFacing < 0 ? HERO_FRAMES : 0);
        var hero = mArt.hero;
        var mx = hx + (mFacing > 0 ? hero.x[frame] + hero.width[frame] : hero.x[frame]);
        var my = mAim == AIM_LEVEL ? hy : (mY >> 4) + hero.y[frame] + 6;
        if (mAim == AIM_UP) { mx = hx + mFacing * 10; }
        dx = tx - mx;
        var dy = ty - my;
        var far = Math.sqrt(dx * dx + dy * dy).toNumber() + 1;
        shoot(mAim == AIM_LEVEL && dy * dy * 40 < dx * dx ? TRACER : PELLET, mx, my, dx * SHOT_SPEED / far, dy * SHOT_SPEED / far + (mFx.random() >> 3) - 16,
            best == NO_TARGET ? 480 : far * 1000 / SHOT_SPEED, best);
        mMuzzleX = mx;
        mMuzzleY = my;
        mMuzzleMs = 46;
        mAimMs = 260;
        mGapMs = SHOT_GAP_MS;
        sound.play(SOUND_SHOT);
    }

    private function shoot(kind as Number, x as Number, y as Number, vx as Number, vy as Number, ms as Number, target as Number) as Void {
        if (mShots >= MAX_SHOTS) { return; }
        var i = mShots;
        mShots++;
        mSkind[i] = kind;
        mSx[i] = x << 4;
        mSy[i] = y << 4;
        mSvx[i] = vx;
        mSvy[i] = vy;
        mSms[i] = ms;
        mStarget[i] = target;
    }

    private function moveShots(ms as Number) as Void {
        var sX = mSx;
        var sY = mSy;
        var sVx = mSvx;
        var sVy = mSvy;
        var sKind = mSkind;
        var sMs = mSms;
        var sTarget = mStarget;
        var hx = mX >> 4;
        var hy = mY >> 4;
        for (var i = mShots - 1; i >= 0; i--) {
            var kind = sKind[i];
            var x = sX[i] + (sVx[i] * ms >> 6);
            var y = sY[i] + (sVy[i] * ms >> 6);
            var left = sMs[i] - ms;
            sX[i] = x;
            sY[i] = y;
            sMs[i] = left;
            var done = left <= 0;
            if (kind <= PELLET) {
                if (done) {
                    mFx.spray(x >> 4, y >> 4, 1);
                    strike(sTarget[i], 1);
                }
            } else {
                x >>= 4;
                y >>= 4;
                if (kind == GRENADE) {
                    sVy[i] += GRAVITY * ms / 1000;
                    if (done || sVy[i] > 0 && (y > mStage.groundAt(x) - 8 || touches(x, y))) {
                        explode(x, y, true);
                        done = true;
                    }
                } else {
                    if (kind == ROCKET && (left >> 6) != (left + ms) >> 6) { mFx.puff(x + 22, y, 20, -12); }
                    var gap = x - hx;
                    var hit = gap < 16 && gap > -16 && y < hy && y > hy - 78;
                    if (kind == ROCKET && (hit || y > mStage.groundAt(x) - 6)) {
                        explode(x, y, true);
                        if (gap < 60 && gap > -60) { hurt(); }
                        done = true;
                    } else if (hit) {
                        hurt();
                        done = true;
                    }
                }
            }
            if (done) {
                mShots--;
                var last = mShots;
                sKind[i] = sKind[last];
                sX[i] = sX[last];
                sY[i] = sY[last];
                sVx[i] = sVx[last];
                sVy[i] = sVy[last];
                sMs[i] = sMs[last];
                sTarget[i] = sTarget[last];
            }
        }
    }

    private function touches(x as Number, y as Number) as Boolean {
        for (var i = 0; i < mEnemies; i++) {
            var gap = (mEx[i] >> 4) - x;
            if (gap < 24 && gap > -24 && mEstate[i] < FLUNG && y > (mEy[i] >> 4) - 80) { return true; }
        }
        return mBossState == BOSS_FIGHTS && x > (mBossX >> 4) - 100;
    }

    private function hurt() as Void {
        if (mSafeMs > 0) { return; }
        mSafeMs = 1100;
        mHp--;
        shake(120);
        if (mHp <= 0) {
            mHp = HERO_HP;
            mSafeMs = 2600;
            explode((mX >> 4) + 10, (mY >> 4) - 30, true);
        }
    }

    private function shake(ms as Number) as Void {
        if (mShakeMs < ms) { mShakeMs = ms; }
    }

    private function spawn(kind as Number, x as Number, y as Number) as Void {
        if (mEnemies >= MAX_ENEMIES) { return; }
        var i = mEnemies;
        mEnemies++;
        mIds = mIds == 98 ? 0 : mIds + 1;
        mEkind[i] = kind;
        mEx[i] = x << 4;
        mEy[i] = (mStage.groundAt(x) - y) << 4;
        mEvx[i] = kind == SOLDIER ? -78 : kind == TROOPER ? -44 : kind == DRONE ? -95 : 0;
        mEvy[i] = 0;
        mEstate[i] = ADVANCE;
        mEms[i] = mFx.random() * 2;
        mEhp[i] = kind == SOLDIER ? 2 : kind == TROOPER ? 9 : kind == DRONE ? 5 : 3;
        mEid[i] = mIds;
        mEflash[i] = 0;
    }

    private function strike(id as Number, damage as Number) as Void {
        if (id == NO_TARGET) { return; }
        if (id == BOSS_TARGET) {
            hitBoss(damage);
            return;
        }
        for (var i = 0; i < mEnemies; i++) {
            if (mEid[i] == id) {
                if (mEstate[i] < FLUNG) { damageEnemy(i, damage, false); }
                return;
            }
        }
    }

    private function damageEnemy(i as Number, damage as Number, blast as Boolean) as Void {
        var hp = mEhp[i] - damage;
        mEhp[i] = hp;
        mEflash[i] = 50;
        if (hp > 0) { return; }
        var kind = mEkind[i];
        mScore += kind == TROOPER ? 50 : kind == DRONE ? 30 : 10;
        var away = mEx[i] >= mX ? 1 : -1;
        mEms[i] = 0;
        if (kind == BARREL || kind == CRATE) {
            // A short fuse, so a row of barrels goes off one after another.
            mEstate[i] = DOWN;
            mEms[i] = blast ? -130 : 0;
        } else if (kind == TROOPER) {
            mEstate[i] = DOWN;
        } else {
            mEstate[i] = FLUNG;
            mEvx[i] = away * (blast ? 150 + mFx.random() / 2 : 70);
            mEvy[i] = kind == DRONE ? -60 : blast ? -330 - mFx.random() / 2 : -190;
        }
    }

    private function explode(x as Number, y as Number, big as Boolean) as Void {
        mFx.boom(x, y, big);
        shake(big ? 260 : 100);
        sound.play(SOUND_BOOM);
        if (!big) { return; }
        mFreezeMs = 24;
        for (var i = 0; i < mEnemies; i++) {
            if (mEstate[i] >= FLUNG) { continue; }
            var gap = (mEx[i] >> 4) - x;
            var rise = (mEy[i] >> 4) - y;
            if (gap < 88 && gap > -88 && rise < 110 && rise > -90) { damageEnemy(i, 6, true); }
        }
        if (mBossState == BOSS_FIGHTS && x > (mBossX >> 4) - 150) { hitBoss(8); }
    }

    private function moveEnemies(ms as Number) as Void {
        var eX = mEx;
        var eY = mEy;
        var eVx = mEvx;
        var eVy = mEvy;
        var eKind = mEkind;
        var eState = mEstate;
        var eMs = mEms;
        var eHp = mEhp;
        var eId = mEid;
        var eFlash = mEflash;
        var hero = mX >> 4;
        for (var i = mEnemies - 1; i >= 0; i--) {
            var kind = eKind[i];
            var state = eState[i];
            var x = eX[i] >> 4;
            var clock = eMs[i] + ms;
            eMs[i] = clock;
            if (eFlash[i] > 0) { eFlash[i] -= ms; }
            var gone = x < camera - 70;
            if (state == FLUNG) {
                eVy[i] += GRAVITY * ms / 1000;
                eX[i] += eVx[i] * ms >> 6;
                eY[i] += eVy[i] * ms >> 6;
                var floor = mStage.groundAt(x) << 4;
                if (kind == DRONE) {
                    if ((clock >> 7) != (clock - ms) >> 7) { mFx.puff(x, eY[i] >> 4, 10, -40); }
                    if (eY[i] > floor - 320) {
                        explode(x, (floor >> 4) - 24, true);
                        gone = true;
                    }
                } else if (eY[i] >= floor && eVy[i] > 0) {
                    eY[i] = floor;
                    eState[i] = DOWN;
                    eMs[i] = 0;
                }
            } else if (state == DOWN) {
                if (kind == SOLDIER) {
                    gone = clock > 900;
                } else if (kind == TROOPER) {
                    if (clock > 620) {
                        explode(x, (eY[i] >> 4) - 36, true);
                        gone = true;
                    }
                } else if (clock > 0) {
                    if (kind == BARREL) {
                        explode(x, (eY[i] >> 4) - 34, true);
                    } else {
                        mFx.boom(x, (eY[i] >> 4) - 24, false);
                        mFx.scrap(x, (eY[i] >> 4) - 24, 5);
                        if (mHp < HERO_HP) { mHp++; }
                    }
                    gone = true;
                }
            } else if (kind == DRONE) {
                var wantX = hero + 150 + (eId[i] % 3) * 34;
                if (x > wantX) { eX[i] += eVx[i] * ms >> 6; }
                else if (x < wantX - 60) { eX[i] += 60 * ms >> 6; }
                var beat = (mClock + eId[i] * 300) & 2047;
                eY[i] += (beat < 1024 ? 18 : -18) * ms >> 6;
                if (clock > 1700 && x < camera + SCREEN_W) {
                    eMs[i] = 0;
                    aimOrb(x - 40, (eY[i] >> 4) + 20);
                }
            } else if (kind <= TROOPER) {
                var gap = x - hero;
                var post = 150 + (eId[i] * 37) % 130;
                if (state == ADVANCE) {
                    eX[i] += eVx[i] * ms >> 6;
                    eY[i] = mStage.groundAt(x) << 4;
                    if (gap < post && gap > 30) {
                        eState[i] = ATTACK;
                        eMs[i] = mFx.random() * 3;
                    }
                } else if (gap > post + 130 || gap < 0) {
                    eState[i] = ADVANCE;
                } else if (clock > (kind == TROOPER ? 1900 : 1500)) {
                    eMs[i] = 0;
                    if (kind == TROOPER) { shoot(ROCKET, x - 60, (eY[i] >> 4) - 74, -190, 34, 2600, NO_TARGET); }
                    else { aimOrb(x - 48, (eY[i] >> 4) - (eId[i] % 2 == 0 ? 52 : 34)); }
                }
            }
            if (gone) {
                mEnemies--;
                var last = mEnemies;
                eX[i] = eX[last];
                eY[i] = eY[last];
                eVx[i] = eVx[last];
                eVy[i] = eVy[last];
                eKind[i] = eKind[last];
                eState[i] = eState[last];
                eMs[i] = eMs[last];
                eHp[i] = eHp[last];
                eId[i] = eId[last];
                eFlash[i] = eFlash[last];
            }
        }
    }

    private function aimOrb(x as Number, y as Number) as Void {
        var dx = (mX >> 4) - x;
        var dy = (mY >> 4) - 40 - y;
        var far = (dx < 0 ? -dx : dx) + (dy < 0 ? -dy : dy) / 2 + 1;
        shoot(ORB, x, y, dx * 170 / far, dy * 170 / far, 3200, NO_TARGET);
    }

    private function hitBoss(damage as Number) as Void {
        if (mBossState != BOSS_FIGHTS) { return; }
        var before = mBossHp;
        mBossHp -= damage;
        mBossFlash = 60;
        var x = mBossX >> 4;
        if (before > BOSS_HP / 2 && mBossHp <= BOSS_HP / 2) {
            explode(x + BOSS_GUN_X, GROUND_Y + BOSS_GUN_Y - 20, true);
            mFx.scrap(x + BOSS_GUN_X, GROUND_Y + BOSS_GUN_Y - 20, 6);
        }
        if (mBossHp <= 0) {
            mBossState = BOSS_BURNS;
            mBossMs = 0;
            mScore += 1000;
        }
    }

    private function moveBoss(ms as Number) as Void {
        var before = mBossMs;
        mBossMs += ms;
        if (mBossFlash > 0) { mBossFlash -= ms; }
        if (mBossRecoil > 0) { mBossRecoil -= ms; }
        var x = mBossX >> 4;
        if (mBossState == BOSS_ARRIVES) {
            mBossX -= 100 * ms >> 6;
            if (before / 340 != mBossMs / 340) { shake(70); }
            if (x <= BOSS_POST) {
                mBossState = BOSS_FIGHTS;
                mBossMs = 0;
            }
        } else if (mBossState == BOSS_FIGHTS) {
            var wounded = mBossHp <= BOSS_HP / 2;
            var beat = wounded ? 760 : 1150;
            if (before / beat != mBossMs / beat) {
                mBossRecoil = 220;
                var gx = x + BOSS_GUN_X - 96;
                var gy = GROUND_Y + BOSS_GUN_Y - 28;
                var reach = gx - (mX >> 4);
                shoot(ROCKET, gx, gy, -210, 210 * (GROUND_Y - gy) / (reach < 60 ? 60 : reach), 3000, NO_TARGET);
                mFx.boom(gx - 6, gy, false);
                shake(130);
            }
            if (before / 2600 != mBossMs / 2600 && mEnemies < 8) {
                spawn(SOLDIER, LEVEL_W - 20, 0);
                spawn(mFx.random() < 90 ? DRONE : SOLDIER, LEVEL_W + 30, mFx.random() < 90 ? 150 : 0);
            }
            if (wounded && before / 190 != mBossMs / 190) { mFx.puff(x + BOSS_GUN_X + 16, GROUND_Y + BOSS_GUN_Y - 40, 14, -60); }
        } else if (mBossState == BOSS_BURNS) {
            if (before / 150 != mBossMs / 150) {
                explode(x - 110 + mFx.random() * 7 / 8, GROUND_Y - 20 - mFx.random() * 3 / 8, (mBossMs / 150) % 3 == 0);
            }
            if (mBossMs > 2600) {
                mBossState = BOSS_GONE;
                mBossMs = 0;
                for (var k = 0; k < 6; k++) { mFx.boom(x - 100 + k * 40, GROUND_Y - 30 - (k * 47) % 80, true); }
                mFx.scrap(x, GROUND_Y - 60, MAX_GIBS);
                mEnemies = 0;
                mFlashMs = 260;
                mShakeMs = 900;
                mFreezeMs = 90;
                sound.play(SOUND_MEGA);
            }
        } else if (mBossMs > 6500) {
            restart();
        }
    }

    private function draw(dc as Graphics.Dc, cam as Number, shake as Number) as Void {
        if (mBossState != BOSS_AWAY && mBossState != BOSS_GONE) { drawBoss(dc, cam, shake); }
        drawEnemies(dc, cam, shake);
        drawHero(dc, cam, shake);
        drawShots(dc, cam, shake);
        mFx.draw(dc, cam, shake);
        if (mFlashMs > 0) {
            dc.setFill(Graphics.createColor(mFlashMs * 3 / 4, 255, 236, 190));
            mFlashMs -= 30;
            dc.fillRectangle(0, 0, SCREEN_W, SCREEN_W);
        }
        drawStatus(dc);
    }

    private function drawEnemies(dc as Graphics.Dc, cam as Number, shake as Number) as Void {
        var eX = mEx;
        var eY = mEy;
        var eKind = mEkind;
        var eState = mEstate;
        var eMs = mEms;
        var eId = mEid;
        var eFlash = mEflash;
        var side = mStage.side;
        var shadows = mArt.shadows;
        var shadowX = shadows.x;
        var shadowY = shadows.y;
        var shadowBuffers = shadows.buffers;
        var shadowByLight = mArt.shadowByLight;
        for (var i = 0; i < mEnemies; i++) {
            var x = (eX[i] >> 4) - cam;
            if (x < -60 || x > SCREEN_W + 60) { continue; }
            var kind = eKind[i];
            var state = eState[i];
            var clock = eMs[i];
            var frame = 0;
            var art = mArt.soldier;
            if (kind == SOLDIER) {
                if (state == ADVANCE) { frame = (clock + 60000) / 82 % 6; }
                else if (state == ATTACK) { frame = eId[i] % 2 == 0 ? 6 : 7; }
                else if (state == FLUNG) { frame = clock < 110 ? 8 : 9 + (clock / 150 & 1); }
                else {
                    if (clock > 500 && (clock >> 6 & 1) == 0) { continue; }
                    frame = 11;
                }
            } else if (kind == TROOPER) {
                art = mArt.trooper;
                if (state == ADVANCE) { frame = clock >> 8 & 1; }
                else if (state == ATTACK) { frame = clock < 260 ? 3 : 2; }
                else { frame = 4; }
            } else if (kind == DRONE) {
                art = mArt.drone;
                frame = state == FLUNG ? 2 : clock >> 5 & 1;
            } else {
                art = mArt.props;
                frame = kind == BARREL ? 0 : 2;
            }
            var lit = eFlash[i] > 0 ? LIT_WHITE : side[(x + SIDE_SPAN) >> 5];
            var y = (eY[i] >> 4) + shake;
            if (state == FLUNG || kind == DRONE) {
                dc.drawBitmap(x + shadowX[SHADOW_JUMP], mStage.groundAt(x + cam) + shake + shadowY[SHADOW_JUMP], shadowBuffers[SHADOW_JUMP]);
            } else {
                var cast = shadowByLight[lit];
                dc.drawBitmap(x + shadowX[cast], y + shadowY[cast], shadowBuffers[cast]);
            }
            dc.drawBitmap(x + art.x[frame], y + art.y[frame], art.buffers[frame * LIT_WAYS + lit]);
        }
    }

    private function drawHero(dc as Graphics.Dc, cam as Number, shake as Number) as Void {
        if (mSafeMs > 0 && (mSafeMs >> 6 & 1) == 1) { return; }
        var x = (mX >> 4) - cam;
        var frame = AIM_LEVEL;
        if (mThrowMs > 0) { frame = POSE_THROW; }
        else if (!mGrounded) { frame = POSE_JUMP; }
        else if (mAimMs > 0 && mAim != AIM_LEVEL) { frame = mAim; }
        else if (mWay != 0) { frame = mStride / 74 % 6; }
        else if (mMuzzleMs > 0) { frame = AIM_RECOIL; }
        if (mFacing < 0) { frame += HERO_FRAMES; }
        var lit = mStage.side[(x + SIDE_SPAN) >> 5];
        if (mMuzzleMs > 0 && lit != LIT_LEFT && lit != LIT_RIGHT) { lit = mFacing > 0 ? LIT_RIGHT_DIM : LIT_LEFT_DIM; }
        var shadows = mArt.shadows;
        var cast = mGrounded ? mArt.shadowByLight[lit] : SHADOW_JUMP;
        dc.drawBitmap(x + shadows.x[cast], mStage.groundAt(mX >> 4) + shake + shadows.y[cast], shadows.buffers[cast]);
        var hero = mArt.hero;
        var buffer = hero.buffers[frame];
        if (mHeroLit[frame] != lit) {
            mHeroLit[frame] = lit;
            buffer.setPalette(mArt.heroPalettes[lit]);
        }
        dc.drawBitmap(x + hero.x[frame], (mY >> 4) + shake + hero.y[frame], buffer);
        if (mMuzzleMs > 0) {
            dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
            dc.drawBitmap(mMuzzleX - cam - 30 + mFacing * 4, mMuzzleY + shake - 30, mArt.muzzle as Graphics.BufferedBitmap);
            dc.drawBitmap(mMuzzleX - cam - 56, mMuzzleY + shake - 56, mArt.glows[3]);
            dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
        }
    }

    private function drawShots(dc as Graphics.Dc, cam as Number, shake as Number) as Void {
        var sX = mSx;
        var sY = mSy;
        var sVx = mSvx;
        var sVy = mSvy;
        var sKind = mSkind;
        if (mShots == 0) { return; }
        var tracer = mArt.tracer as Graphics.BufferedBitmap;
        var pellet = mArt.pellet as Graphics.BufferedBitmap;
        var orb = mArt.orb as Graphics.BufferedBitmap;
        var props = mArt.props;
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        for (var i = 0; i < mShots; i++) {
            var kind = sKind[i];
            var x = (sX[i] >> 4) - cam;
            var y = (sY[i] >> 4) + shake;
            if (kind == TRACER) {
                dc.drawBitmap(x - 23, y - 6, tracer);
            } else if (kind == PELLET) {
                dc.drawBitmap(x - 6, y - 6, pellet);
                dc.drawBitmap(x - 6 - sVx[i] / 90, y - 6 - sVy[i] / 90, pellet);
            } else if (kind == ORB) {
                dc.drawBitmap(x - 11, y - 11, orb);
            } else {
                var frame = kind == ROCKET ? 5 : 4;
                dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
                dc.drawBitmap(x + props.x[frame], y + props.y[frame], props.buffers[frame * LIT_WAYS + LIT_RIGHT]);
                dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
                if (kind == ROCKET) { dc.drawBitmap(x - 12, y - 36, mArt.glows[4]); }
            }
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    private function drawBoss(dc as Graphics.Dc, cam as Number, shake as Number) as Void {
        var art = mArt.boss;
        var buffers = art.buffers;
        var x = (mBossX >> 4) - cam;
        var ground = GROUND_Y + shake;
        var bucket = (x + SIDE_SPAN - 60) >> 5;
        var lit = mBossFlash > 0 ? SOLO_FRONT : bucket < SIDE_BUCKETS ? mStage.side[bucket] : 0;
        if (lit != mBossLit) {
            mBossLit = lit;
            var palette = mArt.bossPalettes[lit];
            for (var i = buffers.size() - 1; i >= 0; i--) { buffers[i].setPalette(palette); }
        }
        var walking = mBossState == BOSS_ARRIVES;
        var shadows = mArt.shadows;
        dc.drawBitmap(x + shadows.x[SHADOW_BOSS], ground + shadows.y[SHADOW_BOSS], shadows.buffers[SHADOW_BOSS]);
        var bob = walking ? (mBossMs / 170 & 1) * 2 : (mBossMs >> 9 & 1);
        for (var i = 0; i < 2; i++) { dc.drawBitmap(x + art.x[i], ground + art.y[i] + bob, buffers[i]); }
        for (var i = 2; i < 6; i++) {
            var step = 0;
            var lift = 0;
            if (walking) {
                var phase = (mBossMs / 85 + (i & 1) * 4) & 7;
                step = phase < 4 ? phase * 2 - 3 : 11 - phase * 2;
                lift = phase >= 4 ? 4 : 0;
            }
            dc.drawBitmap(x + art.x[i] - step, ground + art.y[i] - lift, buffers[i]);
        }
        var gun = mBossHp > BOSS_HP / 2 ? 6 : 7;
        dc.drawBitmap(x + BOSS_GUN_X + art.x[gun] + (mBossRecoil > 0 ? mBossRecoil / 22 : 0), ground + BOSS_GUN_Y + art.y[gun] + bob, buffers[gun]);
    }

    private function drawStatus(dc as Graphics.Dc) as Void {
        var state = mScore << 3 | mHp;
        if (state != mStatusShown) {
            mStatusShown = state;
            // The GPU may still be reading the other one for the last frame.
            mStatus = 1 - mStatus;
            paintStatus(mArt.status[mStatus].getDc());
        }
        dc.drawBitmap(188, 24, mArt.status[mStatus]);
        if (mTitleMs < START_TITLE_MS) { Title.draw(dc, mArt.letters, mTitleStart, TITLE_TOP, mTitleMs); }
        if (mBossState == BOSS_FIGHTS) {
            dc.setColor(0x402830, Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(133, 84, 200, 7);
            dc.setColor(0xFFA030, Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(133, 84, 200 * mBossHp / BOSS_HP, 7);
        } else if (mBossState == BOSS_GONE && mBossMs > 1200) {
            Title.draw(dc, mArt.letters, mTitleComplete, TITLE_TOP, mBossMs - 1200);
        }
    }

    private function paintStatus(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        var letters = mArt.letters.buffers;
        for (var p = 0; p < HERO_HP; p++) {
            dc.drawBitmap(4 + p * 14, 0, letters[p < mHp ? FIRST_DIGIT + 11 : FIRST_DIGIT + 10]);
        }
        var score = mScore;
        for (var x = 72; x >= 0; x -= 18) {
            dc.drawBitmap(x, 19, letters[FIRST_DIGIT + score % 10]);
            score /= 10;
        }
    }
}
