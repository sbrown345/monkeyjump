import Toybox.Application;
import Toybox.Audio;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const MAX_ENEMIES = 10;
const MAX_BULLETS = 22;
const MAX_SMOKE = 14;
const MAX_PLUMES = 10;
const MAX_CORES = 12;
const MAX_SPARKS = 16;
const MAX_DEBRIS = 6;

const EK_SOLDIER = 1;
const EK_BARREL = 2;
const EK_CRATE = 3;
const EK_HELI = 4;

const BOSS_HIDDEN = 0;
const BOSS_ENTER = 1;
const BOSS_ALIVE = 2;
const BOSS_CHAIN = 3;
const BOSS_DETONATE = 4;

const SFX_SHOT = 1;
const SFX_POWER = 2;
const SFX_BOOM = 3;
const SFX_MEGA = 4;

class FirebridgeScene {
    private var mW as Number;
    private var mH as Number;
    private var mDeckY as Number;

    private var mBgDesert as Graphics.BufferedBitmap?;
    private var mBridge as Graphics.BufferedBitmap?;
    private var mHeroRun0 as Graphics.BufferedBitmap?;
    private var mHeroFire as Graphics.BufferedBitmap?;
    private var mHeroAimUp as Graphics.BufferedBitmap?;
    private var mHeroJump as Graphics.BufferedBitmap?;
    private var mSoldierStand as Graphics.BufferedBitmap?;
    private var mSoldierRun as Graphics.BufferedBitmap?;
    private var mBarrel as Graphics.BufferedBitmap?;
    private var mCrate as Graphics.BufferedBitmap?;
    private var mHeli as Graphics.BufferedBitmap?;
    private var mBossHull as Graphics.BufferedBitmap?;
    private var mBossTurret as Graphics.BufferedBitmap?;
    private var mBossBarrel as Graphics.BufferedBitmap?;
    private var mBossTread as Graphics.BufferedBitmap?;
    private var mPlume0 as Graphics.BufferedBitmap?;
    private var mPlume1 as Graphics.BufferedBitmap?;
    private var mPlume2 as Graphics.BufferedBitmap?;
    private var mPlume3 as Graphics.BufferedBitmap?;
    private var mAddFire as Graphics.BufferedBitmap?;
    private var mAddFlare as Graphics.BufferedBitmap?;
    private var mShell as Graphics.BufferedBitmap?;

    private var mAudioOk as Boolean = false;
    private var mSfxShotA as Audio.AudioResource?;
    private var mSfxShotB as Audio.AudioResource?;
    private var mSfxBoomA as Audio.AudioResource?;
    private var mSfxBoomB as Audio.AudioResource?;
    private var mSfxMega as Audio.AudioResource?;
    private var mSfxPower as Audio.AudioResource?;
    private var mLastClip as Audio.AudioResource?;
    private var mSfxPrio as Number = 0;
    private var mSfxLockUntil as Float = 0.0;
    private var mSfxEndAt as Float = 0.0;
    private var mShotFlip as Boolean = false;
    private var mBoomFlip as Boolean = false;

    private var mXf as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mMat as [Float, Float, Float, Float, Float, Float] = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0];
    private var mOpts as {:transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode};
    private var mTintOpts as {:transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode, :tintColor as Graphics.ColorType};

    private var mWavePts as Array<Graphics.Point2D>;
    private var mWaveCos as Array<Float> = new Array<Float>[16];
    private var mWaveSin as Array<Float> = new Array<Float>[16];

    private var mTime as Float = 0.0;
    private var mScroll as Float = 0.0;
    private var mBgScroll as Float = 0.0;
    private var mRng as Number = 24681357;

    private var mHeroX as Float = 82.0;
    private var mHeroY as Float = 0.0;
    private var mHeroVy as Float = 0.0;
    private var mAimUpT as Float = 0.0;
    private var mFirePoseT as Float = 0.0;
    private var mMuzzleT as Float = 0.0;
    private var mBurstLeft as Number = 0;
    private var mBurstCd as Float = 0.0;
    private var mAimX as Float = 320.0;
    private var mAimY as Float = 260.0;
    private var mReticleT as Float = 0.0;
    private var mReticleX as Number = 300;
    private var mReticleY as Number = 240;
    private var mPowerT as Float = 0.0;

    private var mKills as Number = 0;
    private var mSpawnCd as Float = 0.35;
    private var mWaveCount as Number = 0;

    private var mBossState as Number = BOSS_HIDDEN;
    private var mBossX as Float = 540.0;
    private var mBossHp as Number = 90;
    private var mBossMaxHp as Number = 90;
    private var mBossFlash as Float = 0.0;
    private var mBossRecoil as Float = 0.0;
    private var mBossFireCd as Float = 1.1;
    private var mStateT as Float = 0.0;
    private var mChainPopT as Float = 0.0;
    private var mHitstop as Number = 0;
    private var mScreenFlash as Float = 0.0;
    private var mShake as Float = 0.0;

    private var mWaveT as Float = 0.0;
    private var mWaveDur as Float = 0.34;
    private var mWaveX as Float = 300.0;
    private var mWaveY as Float = 240.0;
    private var mWaveMaxR as Float = 168.0;

    private var mEnemyN as Number = 0;
    private var mEx as Array<Float> = new Array<Float>[MAX_ENEMIES];
    private var mEy as Array<Float> = new Array<Float>[MAX_ENEMIES];
    private var mEvx as Array<Float> = new Array<Float>[MAX_ENEMIES];
    private var mEkind as Array<Number> = new Array<Number>[MAX_ENEMIES];
    private var mEhp as Array<Number> = new Array<Number>[MAX_ENEMIES];
    private var mEflash as Array<Float> = new Array<Float>[MAX_ENEMIES];
    private var mEcd as Array<Float> = new Array<Float>[MAX_ENEMIES];

    private var mBulletN as Number = 0;
    private var mBx as Array<Float> = new Array<Float>[MAX_BULLETS];
    private var mBy as Array<Float> = new Array<Float>[MAX_BULLETS];
    private var mBvx as Array<Float> = new Array<Float>[MAX_BULLETS];
    private var mBvy as Array<Float> = new Array<Float>[MAX_BULLETS];
    private var mBkind as Array<Number> = new Array<Number>[MAX_BULLETS];

    private var mSmokeN as Number = 0;
    private var mSmx as Array<Float> = new Array<Float>[MAX_SMOKE];
    private var mSmy as Array<Float> = new Array<Float>[MAX_SMOKE];
    private var mSmvy as Array<Float> = new Array<Float>[MAX_SMOKE];
    private var mSmr as Array<Float> = new Array<Float>[MAX_SMOKE];
    private var mSmCurR as Array<Number> = new Array<Number>[MAX_SMOKE];
    private var mSmt as Array<Float> = new Array<Float>[MAX_SMOKE];
    private var mSmDur as Array<Float> = new Array<Float>[MAX_SMOKE];
    private var mSmTone as Array<Number> = new Array<Number>[MAX_SMOKE];

    private var mPlumeN as Number = 0;
    private var mPx as Array<Float> = new Array<Float>[MAX_PLUMES];
    private var mPy as Array<Float> = new Array<Float>[MAX_PLUMES];
    private var mPvy as Array<Float> = new Array<Float>[MAX_PLUMES];
    private var mPt as Array<Float> = new Array<Float>[MAX_PLUMES];
    private var mPdur as Array<Float> = new Array<Float>[MAX_PLUMES];
    private var mPsc as Array<Float> = new Array<Float>[MAX_PLUMES];
    private var mPflip as Array<Float> = new Array<Float>[MAX_PLUMES];
    private var mPtint as Array<Number> = new Array<Number>[MAX_PLUMES];

    private var mCoreN as Number = 0;
    private var mCx as Array<Number> = new Array<Number>[MAX_CORES];
    private var mCy as Array<Number> = new Array<Number>[MAX_CORES];
    private var mCt as Array<Float> = new Array<Float>[MAX_CORES];
    private var mCdur as Array<Float> = new Array<Float>[MAX_CORES];
    private var mCkind as Array<Number> = new Array<Number>[MAX_CORES];

    private var mSparkN as Number = 0;
    private var mSpx as Array<Float> = new Array<Float>[MAX_SPARKS];
    private var mSpy as Array<Float> = new Array<Float>[MAX_SPARKS];
    private var mSpvx as Array<Float> = new Array<Float>[MAX_SPARKS];
    private var mSpvy as Array<Float> = new Array<Float>[MAX_SPARKS];
    private var mSpt as Array<Float> = new Array<Float>[MAX_SPARKS];
    private var mSpCol as Array<Number> = new Array<Number>[MAX_SPARKS];

    private var mDebrisN as Number = 0;
    private var mDx as Array<Float> = new Array<Float>[MAX_DEBRIS];
    private var mDy as Array<Float> = new Array<Float>[MAX_DEBRIS];
    private var mDvx as Array<Float> = new Array<Float>[MAX_DEBRIS];
    private var mDvy as Array<Float> = new Array<Float>[MAX_DEBRIS];
    private var mDkind as Array<Number> = new Array<Number>[MAX_DEBRIS];
    private var mDt as Array<Float> = new Array<Float>[MAX_DEBRIS];

    function initialize(w as Number, h as Number) {
        mW = w;
        mH = h;
        mDeckY = (h * 66) / 100;
        mHeroY = mDeckY.toFloat();
        mHeroX = (w * 18) / 100.0;

        mOpts = {
            :transform => mXf,
            :filterMode => Graphics.FILTER_MODE_POINT
        };
        mTintOpts = {
            :transform => mXf,
            :filterMode => Graphics.FILTER_MODE_POINT,
            :tintColor => 0xFFFFFF
        };

        mWavePts = new Array<Graphics.Point2D>[16];
        for (var i = 0; i < 16; i++) {
            mWavePts[i] = [0, 0] as Graphics.Point2D;
            var ang = i.toFloat() * 0.392699;
            mWaveCos[i] = Math.cos(ang).toFloat();
            mWaveSin[i] = Math.sin(ang).toFloat();
        }
    }

    private function loadBuf(resId as ResourceId, w as Number, h as Number, partial as Boolean) as Graphics.BufferedBitmap {
        var bmp = Application.loadResource(resId) as WatchUi.BitmapResource;
        var opts = partial
            ? {:width => w, :height => h, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}
            : {:width => w, :height => h};
        var buf = Graphics.createBufferedBitmap(opts).get() as Graphics.BufferedBitmap;
        var dc = buf.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.drawBitmap(0, 0, bmp);
        return buf;
    }

    private function makeShell() as Graphics.BufferedBitmap {
        var buf = Graphics.createBufferedBitmap({:width => 22, :height => 12, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        var dc = buf.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.setColor(0x4A0E18, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(2, 0, 12, 12);
        dc.fillRectangle(0, 2, 18, 8);
        dc.setColor(0xB01E1E, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(14, 4, 8, 4);
        dc.fillRectangle(2, 2, 14, 8);
        dc.setColor(0xFF5A24, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(2, 2, 10, 6);
        dc.setColor(0xFFC04A, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(4, 4, 8, 4);
        dc.setColor(0xFFF6CC, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(4, 4, 4, 2);
        return buf;
    }

    function load() as Void {
        mShell = makeShell();
        mBgDesert = loadBuf(Rez.Drawables.BgDesert, 233, 154, false);
        mBridge = loadBuf(Rez.Drawables.BridgeTile, 64, 48, true);
        mHeroRun0 = loadBuf(Rez.Drawables.HeroRun0, 64, 64, true);
        mHeroFire = loadBuf(Rez.Drawables.HeroFire, 64, 64, true);
        mHeroAimUp = loadBuf(Rez.Drawables.HeroAimUp, 64, 64, true);
        mHeroJump = loadBuf(Rez.Drawables.HeroJump, 64, 64, true);
        mSoldierStand = loadBuf(Rez.Drawables.SoldierStand, 60, 60, true);
        mSoldierRun = loadBuf(Rez.Drawables.SoldierRun, 60, 60, true);
        mBarrel = loadBuf(Rez.Drawables.Barrel, 36, 48, true);
        mCrate = loadBuf(Rez.Drawables.Crate, 44, 44, true);
        mHeli = loadBuf(Rez.Drawables.Heli, 64, 44, true);
        mBossHull = loadBuf(Rez.Drawables.BossHull, 64, 40, true);
        mBossTurret = loadBuf(Rez.Drawables.BossTurret, 56, 44, true);
        mBossBarrel = loadBuf(Rez.Drawables.BossBarrel, 64, 28, true);
        mBossTread = loadBuf(Rez.Drawables.BossTread, 64, 28, true);
        mPlume0 = loadBuf(Rez.Drawables.Plume0, 64, 64, true);
        mPlume1 = loadBuf(Rez.Drawables.Plume1, 64, 64, true);
        mPlume2 = loadBuf(Rez.Drawables.Plume2, 64, 64, true);
        mPlume3 = loadBuf(Rez.Drawables.Plume3, 64, 64, true);
        mAddFire = loadBuf(Rez.Drawables.AddFire64, 64, 64, false);
        mAddFlare = loadBuf(Rez.Drawables.AddFlare64, 64, 64, false);

        if ((Toybox has :Audio) && (Audio has :Output)) {
            mAudioOk = true;
            mSfxShotA = Application.loadResource(Rez.Audios.SfxShotA) as Audio.AudioResource;
            mSfxShotB = Application.loadResource(Rez.Audios.SfxShotB) as Audio.AudioResource;
            mSfxBoomA = Application.loadResource(Rez.Audios.SfxBoomA) as Audio.AudioResource;
            mSfxBoomB = Application.loadResource(Rez.Audios.SfxBoomB) as Audio.AudioResource;
            mSfxMega = Application.loadResource(Rez.Audios.SfxMega) as Audio.AudioResource;
            mSfxPower = Application.loadResource(Rez.Audios.SfxPower) as Audio.AudioResource;
        }

        spawnEnemy(EK_SOLDIER, 285.0, mDeckY.toFloat(), -62.0, 2);
        spawnEnemy(EK_BARREL, 340.0, mDeckY.toFloat(), -52.0, 1);
        spawnEnemy(EK_SOLDIER, 385.0, mDeckY.toFloat(), -64.0, 2);
        spawnEnemy(EK_HELI, 345.0, 134.0, -34.0, 4);
    }

    function stopAudio() as Void {
        if (!mAudioOk) { return; }
        try {
            Audio.Output.stop();
        } catch (e) {
        }
        mLastClip = null;
        mSfxPrio = 0;
        mSfxLockUntil = 0.0;
        mSfxEndAt = 0.0;
    }

    private function playSfx(kind as Number) as Void {
        if (!mAudioOk) { return; }
        var now = mTime;
        if (now < mSfxLockUntil && kind < mSfxPrio) { return; }
        if (now < mSfxLockUntil && kind == SFX_SHOT) { return; }

        var clip = null;
        var lockDur = 0.14;
        var clipDur = 0.18;
        if (kind == SFX_SHOT) {
            mShotFlip = !mShotFlip;
            clip = mShotFlip ? mSfxShotA : mSfxShotB;
            lockDur = 0.14;
            clipDur = 0.18;
        } else if (kind == SFX_POWER) {
            clip = mSfxPower;
            lockDur = 0.24;
            clipDur = 0.36;
        } else if (kind == SFX_BOOM) {
            mBoomFlip = !mBoomFlip;
            clip = mBoomFlip ? mSfxBoomA : mSfxBoomB;
            lockDur = 0.26;
            clipDur = 0.52;
        } else if (kind == SFX_MEGA) {
            clip = mSfxMega;
            lockDur = 0.95;
            clipDur = 1.22;
        }
        if (clip == null) { return; }
        if (clip == mLastClip && now < mSfxEndAt) { return; }

        try {
            Audio.Output.play(clip, 0);
            mLastClip = clip;
            mSfxPrio = kind;
            mSfxLockUntil = now + lockDur;
            mSfxEndAt = now + clipDur;
        } catch (e) {
        }
    }

    private function nextRand() as Float {
        mRng = (mRng * 1103515245 + 12345) & 0x7FFFFFFF;
        return ((mRng >> 8) & 0xFFFF).toFloat() / 65535.0;
    }

    function triggerJump() as Void {
        if (mHeroY >= mDeckY.toFloat() - 1.0) {
            mHeroVy = -355.0;
        }
    }

    function triggerGrenade() as Void {
        spawnBullet(mHeroX + 18.0, mHeroY - 40.0, 235.0, -265.0, 2);
    }

    function onTapAt(tx as Number, ty as Number) as Void {
        var txF = tx.toFloat();
        var tyF = ty.toFloat();

        if (txF < mHeroX + 26.0 && tyF > mDeckY.toFloat() - 84.0) {
            triggerJump();
            return;
        }

        var aimX = txF;
        var aimY = tyF;
        var bestD2 = 3025.0;

        var bn = mBulletN;
        for (var b = 0; b < bn; b++) {
            if (mBkind[b] == 3) {
                var dx = mBx[b] - txF;
                var dy = mBy[b] - tyF;
                var d2 = dx * dx + dy * dy;
                if (d2 < bestD2) {
                    bestD2 = d2;
                    aimX = mBx[b];
                    aimY = mBy[b];
                }
            }
        }

        var en = mEnemyN;
        for (var i = 0; i < en; i++) {
            var ek = mEkind[i];
            var cy = ek == EK_HELI ? mEy[i] : mEy[i] - 28.0;
            var dx = mEx[i] - txF;
            var dy = cy - tyF;
            var d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
                bestD2 = d2;
                aimX = mEx[i];
                aimY = cy;
            }
        }

        if (mBossState == BOSS_ALIVE || mBossState == BOSS_ENTER) {
            var bx = mBossX;
            var by = mDeckY.toFloat() - 62.0;
            if (txF >= bx - 95.0 && txF <= bx + 95.0 && tyF >= by - 78.0 && tyF <= by + 68.0) {
                aimX = txF;
                aimY = tyF;
            }
        }

        mAimX = aimX;
        mAimY = aimY;
        mReticleX = aimX.toNumber();
        mReticleY = aimY.toNumber();
        mReticleT = 0.34;
        mBurstLeft = mPowerT > 0.0 ? 5 : 3;
        mBurstCd = 0.0;
        mFirePoseT = 0.24;
        if (aimY < mHeroY - 82.0) { mAimUpT = 0.26; }
        playSfx(SFX_SHOT);
        fireDirectedShot();
    }

    function triggerSmartShot() as Void {
        if (mBossState == BOSS_ALIVE) {
            onTapAt(mBossX.toNumber() - 18, mDeckY - 68);
            return;
        }
        if (mEnemyN > 0) {
            var best = 0;
            var bestX = 9999.0;
            for (var i = 0; i < mEnemyN; i++) {
                if (mEx[i] > mHeroX + 18.0 && mEx[i] < bestX) {
                    bestX = mEx[i];
                    best = i;
                }
            }
            var ty = mEkind[best] == EK_HELI ? mEy[best].toNumber() : mEy[best].toNumber() - 28;
            onTapAt(mEx[best].toNumber(), ty);
            return;
        }
        onTapAt(320, mDeckY - 42);
    }

    private function fireDirectedShot() as Void {
        var up = mAimY < mHeroY - 82.0;
        var sx = mHeroX + (up ? 20.0 : 28.0);
        var sy = mHeroY - (up ? 48.0 : 34.0);
        var dx = mAimX - sx;
        var dy = mAimY - sy;
        var len = Math.sqrt((dx * dx + dy * dy).toDouble()).toFloat();
        if (len < 12.0) { len = 12.0; dx = 12.0; dy = 0.0; }
        var spd = 560.0;
        var spread = (nextRand() - 0.5) * 32.0;
        spawnBullet(sx, sy, (dx / len) * spd, (dy / len) * spd + spread, mPowerT > 0.0 ? 4 : 1);
        mMuzzleT = 0.07;
        mBurstLeft--;
        mBurstCd = 0.055;
    }

    private function spawnEnemy(kind as Number, x as Float, y as Float, vx as Float, hp as Number) as Void {
        var n = mEnemyN;
        if (n >= MAX_ENEMIES) { return; }
        mEx[n] = x; mEy[n] = y; mEvx[n] = vx; mEkind[n] = kind;
        mEhp[n] = hp; mEflash[n] = 0.0; mEcd[n] = 0.9 + nextRand() * 0.9;
        mEnemyN = n + 1;
    }

    private function startBossEnter() as Void {
        mBossState = BOSS_ENTER;
        mBossX = (mW + 105).toFloat();
        mBossHp = mBossMaxHp;
        mBossFlash = 0.0;
        mBossRecoil = 0.0;
        mBossFireCd = 0.9;
    }

    private function startBossChain() as Void {
        mBossState = BOSS_CHAIN;
        mStateT = 0.0;
        mChainPopT = 0.0;
        mShake = 11.0;
        playSfx(SFX_BOOM);
        spawnBurst(mBossX - 24.0, mDeckY.toFloat() - 56.0, 1.9, true);
    }

    private function triggerMegaDetonation() as Void {
        mBossState = BOSS_DETONATE;
        mStateT = 0.0;
        mHitstop = 2;
        mScreenFlash = 1.0;
        mShake = 18.0;
        mKills += 5;
        playSfx(SFX_MEGA);

        var bx = mBossX;
        var by = mDeckY.toFloat() - 62.0;
        mWaveX = bx;
        mWaveY = by;
        mWaveT = 0.001;
        mWaveDur = 0.36;
        mWaveMaxR = 176.0;

        spawnPlume(bx, by, 2.7, 0.64, 0xFFFFFF, 1.0);
        spawnPlume(bx - 52.0, by - 26.0, 2.0, 0.56, 0xFFDD88, -1.0);
        spawnPlume(bx + 46.0, by - 30.0, 1.9, 0.60, 0xFFBB66, 1.0);
        spawnPlume(bx - 12.0, by - 66.0, 2.1, 0.68, 0xFFEE99, -1.0);
        spawnPlume(bx + 26.0, by + 12.0, 1.8, 0.52, 0xFF9955, 1.0);

        spawnCore(bx, by, 0.42, 1);
        spawnCore(bx - 36.0, by - 18.0, 0.48, 0);
        spawnCore(bx + 36.0, by - 14.0, 0.46, 0);
        spawnCore(bx - 10.0, by - 48.0, 0.52, 0);
        spawnCore(bx + 18.0, by + 10.0, 0.44, 0);
        spawnCore(bx - 22.0, by + 14.0, 0.36, 1);

        for (var s = 0; s < 9; s++) {
            var ox = (nextRand() - 0.5) * 124.0;
            var oy = (nextRand() - 0.5) * 86.0;
            spawnSmoke(bx + ox, by + oy, -42.0 - nextRand() * 48.0, 24.0 + nextRand() * 20.0, 0.95 + nextRand() * 0.5, s & 1);
        }
        for (var k = 0; k < 14; k++) {
            var ang = nextRand() * 6.28318;
            var spd = 140.0 + nextRand() * 230.0;
            spawnSpark(bx + (nextRand() - 0.5) * 36.0, by + (nextRand() - 0.5) * 28.0,
                       Math.cos(ang).toFloat() * spd, Math.sin(ang).toFloat() * spd - 90.0, k & 1);
        }

        mDebrisN = 0;
        launchDebris(0, bx - 4.0, by - 44.0, -145.0, -340.0);
        launchDebris(1, bx - 68.0, by - 42.0, -230.0, -260.0);
        launchDebris(2, bx + 16.0, by - 14.0, 110.0, -290.0);
        launchDebris(3, bx - 12.0, by + 26.0, -165.0, -210.0);
    }

    private function detonateBarrel(bx as Float, by as Float) as Void {
        mShake = 11.0;
        playSfx(SFX_BOOM);
        mWaveX = bx;
        mWaveY = by - 22.0;
        mWaveT = 0.001;
        mWaveDur = 0.28;
        mWaveMaxR = 110.0;
        spawnBurst(bx, by - 26.0, 2.0, true);
        spawnPlume(bx + 22.0, by - 46.0, 1.6, 0.50, 0xFFDD88, -1.0);
        spawnCore(bx, by - 26.0, 0.34, 1);

        var en = mEnemyN;
        for (var i = 0; i < en; i++) {
            var dx = mEx[i] - bx;
            var dy = (mEy[i] - 24.0) - (by - 24.0);
            if (dx * dx + dy * dy < 15625.0) {
                mEhp[i] -= 4;
                mEflash[i] = 0.12;
            }
        }
    }

    private function launchDebris(kind as Number, x as Float, y as Float, vx as Float, vy as Float) as Void {
        var n = mDebrisN;
        if (n >= MAX_DEBRIS) { return; }
        mDx[n] = x; mDy[n] = y; mDvx[n] = vx; mDvy[n] = vy; mDkind[n] = kind; mDt[n] = 1.6;
        mDebrisN = n + 1;
    }

    private function spawnBullet(x as Float, y as Float, vx as Float, vy as Float, kind as Number) as Void {
        var n = mBulletN;
        if (n >= MAX_BULLETS) { return; }
        mBx[n] = x; mBy[n] = y; mBvx[n] = vx; mBvy[n] = vy; mBkind[n] = kind;
        mBulletN = n + 1;
    }

    private function spawnSmoke(x as Float, y as Float, vy as Float, r as Float, dur as Float, tone as Number) as Void {
        var n = mSmokeN;
        if (n >= MAX_SMOKE) { return; }
        mSmx[n] = x; mSmy[n] = y; mSmvy[n] = vy; mSmr[n] = r;
        mSmCurR[n] = (r * 0.55).toNumber();
        mSmt[n] = 0.001; mSmDur[n] = dur; mSmTone[n] = tone;
        mSmokeN = n + 1;
    }

    private function spawnPlume(x as Float, y as Float, sc as Float, dur as Float, tint as Number, flip as Float) as Void {
        var n = mPlumeN;
        if (n >= MAX_PLUMES) { return; }
        mPx[n] = x; mPy[n] = y; mPvy[n] = -36.0 - nextRand() * 28.0;
        mPt[n] = 0.001; mPdur[n] = dur; mPsc[n] = sc; mPflip[n] = flip; mPtint[n] = tint;
        mPlumeN = n + 1;
    }

    private function spawnCore(x as Float, y as Float, dur as Float, kind as Number) as Void {
        var n = mCoreN;
        if (n >= MAX_CORES) { return; }
        mCx[n] = x.toNumber() - 32; mCy[n] = y.toNumber() - 32;
        mCt[n] = 0.001; mCdur[n] = dur; mCkind[n] = kind;
        mCoreN = n + 1;
    }

    private function spawnSpark(x as Float, y as Float, vx as Float, vy as Float, col as Number) as Void {
        var n = mSparkN;
        if (n >= MAX_SPARKS) { return; }
        mSpx[n] = x; mSpy[n] = y; mSpvx[n] = vx; mSpvy[n] = vy;
        mSpt[n] = 0.52 + nextRand() * 0.25; mSpCol[n] = col;
        mSparkN = n + 1;
    }

    private function spawnBurst(x as Float, y as Float, sc as Float, big as Boolean) as Void {
        var flip = nextRand() > 0.5 ? 1.0 : -1.0;
        spawnPlume(x, y, sc, big ? 0.50 : 0.36, big ? 0xFFEEAA : 0xFFCC77, flip);
        spawnCore(x, y, big ? 0.30 : 0.22, big ? 1 : 0);
        if (big) {
            spawnCore(x + (nextRand() - 0.5) * 32.0, y + (nextRand() - 0.5) * 24.0, 0.34, 0);
            spawnSmoke(x - 10.0, y - 6.0, -45.0, 22.0, 0.78, 0);
            spawnSmoke(x + 12.0, y + 4.0, -35.0, 18.0, 0.70, 1);
            for (var k = 0; k < 5; k++) {
                var ang = nextRand() * 6.28318;
                var spd = 110.0 + nextRand() * 170.0;
                spawnSpark(x, y, Math.cos(ang).toFloat() * spd, Math.sin(ang).toFloat() * spd - 70.0, k & 1);
            }
        } else {
            spawnSmoke(x, y - 4.0, -38.0, 14.0, 0.52, 1);
        }
    }

    function update(dt as Float) as Void {
        mTime += dt;
        if (mScreenFlash > 0.0) {
            mScreenFlash -= dt * 4.5;
            if (mScreenFlash < 0.0) { mScreenFlash = 0.0; }
        }
        if (mHitstop > 0) {
            mHitstop--;
            return;
        }

        var runSpeed = mBossState == BOSS_ALIVE || mBossState == BOSS_CHAIN ? 52.0 : 108.0;
        mScroll += dt * runSpeed;
        if (mScroll >= 128.0) { mScroll -= 128.0; }
        mBgScroll += dt * (runSpeed * 0.22);
        if (mBgScroll >= 466.0) { mBgScroll -= 466.0; }

        if (mShake > 0.0) {
            mShake -= dt * 22.0;
            if (mShake < 0.0) { mShake = 0.0; }
        }
        if (mMuzzleT > 0.0) { mMuzzleT -= dt; }
        if (mAimUpT > 0.0) { mAimUpT -= dt; }
        if (mFirePoseT > 0.0) { mFirePoseT -= dt; }
        if (mReticleT > 0.0) { mReticleT -= dt; }
        if (mPowerT > 0.0) { mPowerT -= dt; }
        if (mBossFlash > 0.0) { mBossFlash -= dt; }
        if (mBossRecoil > 0.0) {
            mBossRecoil -= dt * 36.0;
            if (mBossRecoil < 0.0) { mBossRecoil = 0.0; }
        }

        if (mBurstLeft > 0) {
            mBurstCd -= dt;
            if (mBurstCd <= 0.0) {
                fireDirectedShot();
            }
        }

        var deckF = mDeckY.toFloat();
        if (mHeroY < deckF || mHeroVy < 0.0) {
            mHeroY += mHeroVy * dt;
            mHeroVy += 980.0 * dt;
            if (mHeroY >= deckF) {
                mHeroY = deckF;
                mHeroVy = 0.0;
            }
        }

        if (mBossState == BOSS_HIDDEN) {
            mSpawnCd -= dt;
            if (mSpawnCd <= 0.0) {
                mSpawnCd = 0.95;
                mWaveCount++;
                if (mKills >= 4 || mWaveCount >= 5) {
                    startBossEnter();
                } else {
                    var roll = mWaveCount % 4;
                    if (roll == 1) {
                        spawnEnemy(EK_CRATE, 480.0, deckF, -78.0, 2);
                        spawnEnemy(EK_SOLDIER, 520.0, deckF, -88.0, 2);
                    } else if (roll == 2) {
                        spawnEnemy(EK_BARREL, 480.0, deckF, -78.0, 1);
                        spawnEnemy(EK_SOLDIER, 512.0, deckF, -82.0, 2);
                    } else if (roll == 3) {
                        spawnEnemy(EK_HELI, 490.0, 118.0 + nextRand() * 44.0, -48.0, 4);
                    } else {
                        spawnEnemy(EK_SOLDIER, 480.0, deckF, -92.0, 2);
                    }
                }
            }
        } else if (mBossState == BOSS_ENTER) {
            var targetX = (mW * 70) / 100.0;
            mBossX -= dt * 165.0;
            if (mBossX <= targetX) {
                mBossX = targetX;
                mBossState = BOSS_ALIVE;
            }
        } else if (mBossState == BOSS_ALIVE) {
            mBossFireCd -= dt;
            if (mBossFireCd <= 0.0) {
                mBossFireCd = 1.15;
                mBossRecoil = 14.0;
                var mx = mBossX - 102.0;
                var my = deckF - 90.0;
                spawnBullet(mx, my, -225.0, -42.0, 3);
                spawnCore(mx, my, 0.16, 1);
                spawnSmoke(mx - 8.0, my, -32.0, 14.0, 0.45, 1);
            }
        } else if (mBossState == BOSS_CHAIN) {
            mStateT += dt;
            mChainPopT -= dt;
            mShake = 11.0;
            if (mChainPopT <= 0.0) {
                mChainPopT = 0.11;
                mBossFlash = 0.08;
                var px = mBossX + (nextRand() - 0.5) * 116.0;
                var py = deckF - 28.0 - nextRand() * 88.0;
                playSfx(SFX_BOOM);
                spawnBurst(px, py, 1.45 + nextRand() * 0.75, true);
            }
            if (mStateT >= 0.80) {
                triggerMegaDetonation();
            }
        } else if (mBossState == BOSS_DETONATE) {
            mStateT += dt;
            if (mStateT < 0.7 && nextRand() < dt * 7.0) {
                spawnBurst(mBossX + (nextRand() - 0.5) * 120.0, deckF - 35.0 - nextRand() * 90.0, 1.55 + nextRand() * 0.65, false);
            }
            if (mStateT >= 1.55) {
                mBossState = BOSS_HIDDEN;
                mWaveCount = 0;
                mSpawnCd = 0.55;
            }
        }

        if (mWaveT > 0.0) {
            mWaveT += dt;
            if (mWaveT >= mWaveDur) { mWaveT = 0.0; }
        }

        var en = mEnemyN;
        if (en > 0) {
            var ex = mEx; var ey = mEy; var evx = mEvx; var ek = mEkind;
            var ehp = mEhp; var ef = mEflash; var ecd = mEcd;
            var i = 0;
            while (i < en) {
                var kind = ek[i];
                var nx = ex[i] + evx[i] * dt;
                var ny = ey[i];
                if (kind == EK_HELI) {
                    if (nx < 255.0) { nx = 255.0; evx[i] = 28.0; }
                    else if (nx > 395.0) { evx[i] = -38.0; }
                    ny = 132.0 + Math.sin(mTime * 3.2 + i.toFloat()).toFloat() * 18.0;
                    ey[i] = ny;
                }
                ex[i] = nx;
                if (ef[i] > 0.0) { ef[i] -= dt; }

                if (kind == EK_SOLDIER || kind == EK_HELI) {
                    ecd[i] -= dt;
                    if (ecd[i] <= 0.0 && nx < mW.toFloat() - 18.0 && nx > mHeroX + 44.0) {
                        ecd[i] = kind == EK_HELI ? 1.35 : 1.55;
                        var sx = nx - 26.0;
                        var sy = kind == EK_HELI ? ny + 12.0 : ny - 32.0;
                        var dx = mHeroX - sx;
                        var dy = (mHeroY - 30.0) - sy;
                        var len = Math.sqrt((dx * dx + dy * dy).toDouble()).toFloat();
                        if (len < 10.0) { len = 10.0; }
                        spawnBullet(sx, sy, (dx / len) * 205.0, (dy / len) * 205.0, 3);
                    }
                }

                if (kind != EK_HELI && nx < mHeroX + 46.0 && nx > mHeroX - 10.0 && mHeroY >= deckF - 2.0) {
                    mHeroVy = -335.0;
                }

                var dead = false;
                if (ehp[i] <= 0) {
                    dead = true;
                    mKills++;
                    if (kind == EK_BARREL) {
                        detonateBarrel(nx, ny);
                    } else if (kind == EK_CRATE) {
                        mPowerT = 3.5;
                        playSfx(SFX_POWER);
                        spawnBurst(nx, ny - 22.0, 1.25, false);
                        for (var c = 0; c < 6; c++) {
                            spawnSpark(nx, ny - 22.0, (nextRand() - 0.5) * 220.0, -110.0 - nextRand() * 140.0, 0);
                        }
                    } else if (kind == EK_HELI) {
                        mShake = 12.0;
                        playSfx(SFX_BOOM);
                        spawnBurst(nx, ny, 2.1, true);
                        spawnPlume(nx - 24.0, ny + 12.0, 1.65, 0.54, 0xFFDD88, -1.0);
                        launchDebris(4, nx, ny, -85.0, -140.0);
                    } else {
                        spawnBurst(nx, ny - 28.0, 1.3, false);
                        for (var s = 0; s < 4; s++) {
                            spawnSpark(nx, ny - 28.0, 70.0 + nextRand() * 120.0, -80.0 - nextRand() * 110.0, s & 1);
                        }
                    }
                } else if (nx < -60.0) {
                    dead = true;
                }

                if (dead) {
                    en--;
                    ex[i] = ex[en]; ey[i] = ey[en]; evx[i] = evx[en]; ek[i] = ek[en];
                    ehp[i] = ehp[en]; ef[i] = ef[en]; ecd[i] = ecd[en];
                } else {
                    i++;
                }
            }
            mEnemyN = en;
        }

        var bn = mBulletN;
        if (bn > 0) {
            var bx = mBx; var by = mBy; var bvx = mBvx; var bvy = mBvy; var bk = mBkind;
            var wF = mW.toFloat();
            var bossHit = mBossState == BOSS_ALIVE || mBossState == BOSS_ENTER;
            var hitLeft = mBossX - 72.0;
            var hitRight = mBossX + 74.0;
            var hitTop = deckF - 132.0;
            var ex = mEx; var ey = mEy; var ek = mEkind; var ehp = mEhp; var ef = mEflash;
            var curEn = mEnemyN;
            var i = 0;
            while (i < bn) {
                var kind = bk[i];
                var nx = bx[i] + bvx[i] * dt;
                var ny = by[i] + bvy[i] * dt;
                if (kind == 2) { bvy[i] += 540.0 * dt; }

                var dead = false;
                if (nx < -24.0 || nx > wF + 24.0 || ny < -24.0 || ny > deckF + 6.0) {
                    if (kind == 2) {
                        playSfx(SFX_BOOM);
                        spawnBurst(nx, deckF - 16.0, 1.8, true);
                        mShake = 7.0;
                    }
                    dead = true;
                } else if (kind == 1 || kind == 2 || kind == 4) {
                    for (var j = 0; j < bn; j++) {
                        if (j != i && bk[j] == 3) {
                            var sdx = bx[j] - nx;
                            var sdy = by[j] - ny;
                            if (sdx * sdx + sdy * sdy < 484.0) {
                                spawnBurst(bx[j], by[j], 1.15, false);
                                bk[j] = 9;
                                dead = true;
                                break;
                            }
                        }
                    }

                    if (!dead) {
                        for (var e = 0; e < curEn; e++) {
                            if (ehp[e] <= 0) { continue; }
                            var eky = ek[e] == EK_HELI ? ey[e] : ey[e] - 28.0;
                            var rad = ek[e] == EK_HELI ? 42.0 : 30.0;
                            var edx = nx - ex[e];
                            var edy = ny - eky;
                            if (edx * edx + edy * edy <= rad * rad) {
                                ehp[e] -= (kind == 2 ? 4 : (kind == 4 ? 2 : 1));
                                ef[e] = 0.08;
                                spawnCore(nx, ny, 0.12, 1);
                                spawnSpark(nx, ny, -60.0 - nextRand() * 90.0, -70.0 - nextRand() * 80.0, 0);
                                dead = true;
                                break;
                            }
                        }
                    }

                    if (!dead && bossHit && nx >= hitLeft && nx <= hitRight && ny >= hitTop) {
                        var dmg = kind == 2 ? 22 : (kind == 4 ? 9 : 6);
                        mBossHp -= dmg;
                        mBossFlash = 0.08;
                        if (kind == 2 || kind == 4) {
                            spawnBurst(nx, ny, kind == 2 ? 1.9 : 1.2, kind == 2);
                            mShake = 7.0;
                        } else {
                            spawnCore(nx, ny, 0.12, 1);
                            spawnSpark(nx, ny, -80.0 - nextRand() * 110.0, -70.0 - nextRand() * 90.0, 0);
                        }
                        dead = true;
                        if (mBossHp <= 0) {
                            mBossHp = 0;
                            bossHit = false;
                            startBossChain();
                        }
                    }
                } else if (kind == 3) {
                    if (nx < mHeroX + 46.0 && nx > mHeroX - 12.0 && ny > deckF - 56.0 && mHeroY >= deckF - 2.0) {
                        mHeroVy = -325.0;
                    }
                } else if (kind == 9) {
                    dead = true;
                }

                if (dead) {
                    bn--;
                    bx[i] = bx[bn]; by[i] = by[bn]; bvx[i] = bvx[bn]; bvy[i] = bvy[bn]; bk[i] = bk[bn];
                } else {
                    bx[i] = nx; by[i] = ny;
                    i++;
                }
            }
            mBulletN = bn;
        }

        var sn = mSmokeN;
        if (sn > 0) {
            var smx = mSmx; var smy = mSmy; var smvy = mSmvy; var smr = mSmr;
            var smcr = mSmCurR; var smt = mSmt; var smd = mSmDur; var smto = mSmTone;
            var drift = dt * 26.0;
            var i = 0;
            while (i < sn) {
                var t = smt[i] + dt;
                var dur = smd[i];
                if (t >= dur) {
                    sn--;
                    smx[i] = smx[sn]; smy[i] = smy[sn]; smvy[i] = smvy[sn]; smr[i] = smr[sn];
                    smcr[i] = smcr[sn]; smt[i] = smt[sn]; smd[i] = smd[sn]; smto[i] = smto[sn];
                } else {
                    smt[i] = t;
                    smy[i] += smvy[i] * dt;
                    smx[i] -= drift;
                    var u = t / dur;
                    smcr[i] = (smr[i] * (0.55 + u * 0.75) * (1.0 - u * 0.55)).toNumber();
                    i++;
                }
            }
            mSmokeN = sn;
        }

        var pn = mPlumeN;
        if (pn > 0) {
            var px = mPx; var py = mPy; var pvy = mPvy; var pt = mPt;
            var pd = mPdur; var psc = mPsc; var pfl = mPflip; var pti = mPtint;
            var i = 0;
            while (i < pn) {
                var t = pt[i] + dt;
                if (t >= pd[i]) {
                    pn--;
                    px[i] = px[pn]; py[i] = py[pn]; pvy[i] = pvy[pn]; pt[i] = pt[pn];
                    pd[i] = pd[pn]; psc[i] = psc[pn]; pfl[i] = pfl[pn]; pti[i] = pti[pn];
                } else {
                    pt[i] = t;
                    py[i] += pvy[i] * dt;
                    i++;
                }
            }
            mPlumeN = pn;
        }

        var cn = mCoreN;
        if (cn > 0) {
            var cx = mCx; var cy = mCy; var ct = mCt; var cd = mCdur; var ck = mCkind;
            var i = 0;
            while (i < cn) {
                var t = ct[i] + dt;
                if (t >= cd[i]) {
                    cn--;
                    cx[i] = cx[cn]; cy[i] = cy[cn]; ct[i] = ct[cn]; cd[i] = cd[cn]; ck[i] = ck[cn];
                } else {
                    ct[i] = t;
                    i++;
                }
            }
            mCoreN = cn;
        }

        var kn = mSparkN;
        if (kn > 0) {
            var spx = mSpx; var spy = mSpy; var spvx = mSpvx; var spvy = mSpvy;
            var spt = mSpt; var spc = mSpCol;
            var grav = 520.0 * dt;
            var i = 0;
            while (i < kn) {
                var t = spt[i] - dt;
                if (t <= 0.0) {
                    kn--;
                    spx[i] = spx[kn]; spy[i] = spy[kn]; spvx[i] = spvx[kn]; spvy[i] = spvy[kn];
                    spt[i] = spt[kn]; spc[i] = spc[kn];
                } else {
                    spt[i] = t;
                    spx[i] += spvx[i] * dt;
                    spy[i] += spvy[i] * dt;
                    spvy[i] += grav;
                    i++;
                }
            }
            mSparkN = kn;
        }

        var dn = mDebrisN;
        if (dn > 0) {
            var dx = mDx; var dy = mDy; var dvx = mDvx; var dvy = mDvy;
            var dk = mDkind; var dtt = mDt;
            var dGrav = 580.0 * dt;
            var smokeChance = dt * 8.0;
            var i = 0;
            while (i < dn) {
                var t = dtt[i] - dt;
                if (t <= 0.0) {
                    dn--;
                    dx[i] = dx[dn]; dy[i] = dy[dn]; dvx[i] = dvx[dn]; dvy[i] = dvy[dn];
                    dk[i] = dk[dn]; dtt[i] = dtt[dn];
                } else {
                    dtt[i] = t;
                    var nx = dx[i] + dvx[i] * dt;
                    var ny = dy[i] + dvy[i] * dt;
                    dx[i] = nx;
                    dy[i] = ny;
                    dvy[i] += dGrav;
                    if (nextRand() < smokeChance) {
                        spawnSmoke(nx, ny, -28.0, 12.0, 0.45, 0);
                    }
                    i++;
                }
            }
            mDebrisN = dn;
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        var w = mW;
        var h = mH;
        var deckY = mDeckY;
        var shx = 0;
        var shy = 0;
        if (mShake > 0.4) {
            shx = (Math.sin(mTime * 68.0).toFloat() * mShake).toNumber();
            shy = (Math.cos(mTime * 83.0).toFloat() * mShake * 0.7).toNumber();
        }

        var bg = mBgDesert;
        if (bg != null) {
            var bx0 = -mBgScroll.toNumber();
            var by0 = shy > 0 ? 0 : shy;
            var bh = deckY + 26 - by0;
            dc.drawScaledBitmap(bx0, by0, w, bh, bg);
            if (bx0 < 0) {
                dc.drawScaledBitmap(bx0 + w, by0, w, bh, bg);
            }
        } else {
            dc.setColor(0x281330, 0x281330);
            dc.fillRectangle(0, 0, w, deckY + 28);
        }

        var bridge = mBridge;
        if (bridge != null) {
            var scrollOff = mScroll.toNumber();
            var by = deckY + shy;
            for (var tx = -scrollOff + shx; tx < w + 128; tx += 128) {
                if (tx + 128 <= 0) { continue; }
                dc.drawScaledBitmap(tx, by, 128, 96, bridge);
            }
        }
        var botY = deckY + 94 + shy;
        dc.setColor(0x16121a, 0x16121a);
        dc.fillRectangle(0, botY, w, h - botY + 24);

        if (mEnemyN > 0) { drawEnemies(dc, shx, shy); }
        if (mBossState == BOSS_ENTER || mBossState == BOSS_ALIVE || mBossState == BOSS_CHAIN) {
            drawBoss(dc, shx, shy);
        }
        drawHero(dc, shx, shy);

        if (mDebrisN > 0) { drawDebris(dc, shx, shy); }
        if (mBulletN > 0) { drawBullets(dc, shx, shy); }
        if (mSmokeN > 0) { drawSmoke(dc, shx, shy); }
        if (mPlumeN > 0) { drawPlumes(dc, shx, shy); }
        if (mCoreN > 0) { drawAdditiveCores(dc, shx, shy); }
        if (mWaveT > 0.0) { drawShockwave(dc, shx, shy); }
        if (mSparkN > 0) { drawSparks(dc, shx, shy); }
        if (mReticleT > 0.0) { drawReticle(dc); }

        if (mScreenFlash > 0.05) {
            var a = (mScreenFlash * 135.0).toNumber();
            if (a > 150) { a = 150; }
            dc.setFill((a << 24) | 0xFFF2CC);
            dc.fillRectangle(0, 0, w, h);
        }

        drawHud(dc, w);
    }

    private function drawHero(dc as Graphics.Dc, shx as Number, shy as Number) as Void {
        var bmp = mHeroRun0;
        if (mAimUpT > 0.0) { bmp = mHeroAimUp; }
        else if (mHeroY < mDeckY.toFloat() - 2.0) { bmp = mHeroJump; }
        else if (mFirePoseT > 0.0) { bmp = mHeroFire; }
        else if ((((mTime * 9.0).toNumber()) & 1) == 1) { bmp = mHeroJump; }
        if (bmp == null) { return; }

        var hx = mHeroX.toNumber() + shx;
        var hy = mHeroY.toNumber() + shy;
        dc.drawBitmap(hx - 32, hy - 62, bmp);

        if (mMuzzleT > 0.0) {
            var flare = mAddFlare;
            if (flare != null) {
                var up = mAimUpT > 0.0;
                dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
                dc.drawBitmap(hx + (up ? 16 : 26) - 32, hy - (up ? 50 : 34) - 32, flare);
                dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
            }
        }
    }

    private function drawEnemies(dc as Graphics.Dc, shx as Number, shy as Number) as Void {
        var n = mEnemyN;
        var ex = mEx; var ey = mEy; var ek = mEkind; var ef = mEflash;
        var soldier0 = mSoldierStand;
        var soldier1 = mSoldierRun;
        var barrel = mBarrel;
        var crate = mCrate;
        var heli = mHeli;
        var xf = mXf; var mat = mMat; var opts = mOpts; var topts = mTintOpts;
        var w = mW;
        var runBit = ((mTime * 8.0).toNumber()) & 1;

        for (var i = 0; i < n; i++) {
            var x = ex[i].toNumber() + shx;
            var y = ey[i].toNumber() + shy;
            if (x < -72 || x > w + 72) { continue; }
            var kind = ek[i];
            if (kind == EK_SOLDIER) {
                var rb = runBit == 0 ? soldier0 : soldier1;
                if (rb != null) { dc.drawBitmap(x - 30, y - 58, rb); }
            } else if (kind == EK_BARREL) {
                if (barrel != null) { dc.drawBitmap(x - 18, y - 46, barrel); }
            } else if (kind == EK_CRATE) {
                if (crate != null) { dc.drawBitmap(x - 22, y - 43, crate); }
            } else if (kind == EK_HELI && heli != null) {
                var tilt = Math.sin(mTime * 4.0).toFloat() * 0.08;
                mat[0] = 1.75; mat[1] = tilt; mat[2] = x.toFloat() - 56.0 - tilt * 22.0;
                mat[3] = 0.0; mat[4] = 1.75; mat[5] = y.toFloat() - 38.5;
                xf.setMatrix(mat);
                if (ef[i] > 0.0) {
                    topts[:tintColor] = 0xFFCC99;
                    dc.drawBitmap2(0, 0, heli, topts);
                } else {
                    dc.drawBitmap2(0, 0, heli, opts);
                }
            }
        }
    }

    private function drawBoss(dc as Graphics.Dc, shx as Number, shy as Number) as Void {
        var hull = mBossHull;
        var tread = mBossTread;
        var turret = mBossTurret;
        var barrel = mBossBarrel;
        if (hull == null || tread == null || turret == null || barrel == null) { return; }

        var bx = mBossX + shx.toFloat();
        var by = mDeckY.toFloat() + shy.toFloat();
        var bob = Math.sin(mTime * 9.0).toFloat() * 2.2;
        var flash = mBossFlash > 0.0;
        var xf = mXf;
        var mat = mMat;
        var partOpts = flash ? mTintOpts : mOpts;
        if (flash) {
            mTintOpts[:tintColor] = mBossState == BOSS_CHAIN ? 0xFF9955 : 0xFFFFFF;
        }

        var sc = 2.1;
        mat[0] = sc; mat[1] = 0.0; mat[3] = 0.0; mat[4] = sc;

        mat[2] = bx - 32.0 * sc; mat[5] = by - 26.0 * sc;
        xf.setMatrix(mat);
        dc.drawBitmap2(0, 0, tread, partOpts);

        mat[2] = bx - 32.0 * sc; mat[5] = by - 50.0 * sc + bob;
        xf.setMatrix(mat);
        dc.drawBitmap2(0, 0, hull, partOpts);

        var recoil = mBossRecoil;
        mat[1] = -recoil * 0.012;
        mat[2] = bx - 64.0 * sc + recoil; mat[5] = by - 58.0 * sc + bob * 1.2;
        xf.setMatrix(mat);
        dc.drawBitmap2(0, 0, barrel, partOpts);

        mat[1] = 0.0;
        mat[2] = bx - 24.0 * sc + recoil * 0.35; mat[5] = by - 72.0 * sc + bob * 1.2;
        xf.setMatrix(mat);
        dc.drawBitmap2(0, 0, turret, partOpts);
    }

    private function drawDebris(dc as Graphics.Dc, shx as Number, shy as Number) as Void {
        var n = mDebrisN;
        var dx = mDx; var dy = mDy; var dk = mDkind;
        var xf = mXf; var mat = mMat; var opts = mOpts;
        var wF = mW.toFloat(); var hF = mH.toFloat();
        var shxF = shx.toFloat(); var shyF = shy.toFloat();
        var t14 = mTime * 14.0;
        var t12 = mTime * 12.0;
        mat[3] = 0.0; mat[4] = 1.65;
        for (var i = 0; i < n; i++) {
            var x = dx[i] + shxF;
            var y = dy[i] + shyF;
            if (x < -96.0 || x > wF + 96.0 || y < -96.0 || y > hF + 96.0) { continue; }
            var kind = dk[i];
            var bmp = mBossTread;
            var hw = 32.0;
            var hh = 14.0;
            if (kind == 0) { bmp = mBossTurret; hw = 28.0; hh = 22.0; }
            else if (kind == 1) { bmp = mBossBarrel; hw = 32.0; hh = 14.0; }
            else if (kind == 2) { bmp = mBossHull; hw = 32.0; hh = 20.0; }
            else if (kind == 4) { bmp = mHeli; hw = 32.0; hh = 22.0; }
            if (bmp == null) { continue; }

            var flip = ((t14 + i).toNumber() & 1) == 0 ? 1.65 : -1.65;
            var shear = Math.sin(t12 + i.toFloat()).toFloat() * 0.42;
            mat[0] = flip; mat[1] = shear; mat[2] = x - flip * hw - shear * hh;
            mat[5] = y - 1.65 * hh;
            xf.setMatrix(mat);
            dc.drawBitmap2(0, 0, bmp, opts);
        }
    }

    private function drawBullets(dc as Graphics.Dc, shx as Number, shy as Number) as Void {
        var n = mBulletN;
        var bx = mBx; var by = mBy; var bk = mBkind;
        dc.setColor(0xFFEE66, 0xFFEE66);
        for (var i = 0; i < n; i++) {
            if (bk[i] == 1) {
                dc.fillRectangle(bx[i].toNumber() - 9 + shx, by[i].toNumber() - 2 + shy, 18, 4);
            }
        }
        dc.setColor(0xFF9922, 0xFF9922);
        for (var i = 0; i < n; i++) {
            if (bk[i] == 4) {
                dc.fillRectangle(bx[i].toNumber() - 12 + shx, by[i].toNumber() - 3 + shy, 24, 6);
            }
        }
        dc.setColor(0x55D455, 0x55D455);
        for (var i = 0; i < n; i++) {
            if (bk[i] == 2) {
                dc.fillRectangle(bx[i].toNumber() - 5 + shx, by[i].toNumber() - 5 + shy, 10, 10);
            }
        }
        var shell = mShell as Graphics.BufferedBitmap;
        for (var i = 0; i < n; i++) {
            if (bk[i] == 3) {
                dc.drawBitmap(bx[i].toNumber() - 10 + shx, by[i].toNumber() - 6 + shy, shell);
            }
        }
    }

    private function drawSmoke(dc as Graphics.Dc, shx as Number, shy as Number) as Void {
        var n = mSmokeN;
        var smx = mSmx; var smy = mSmy; var smcr = mSmCurR; var smto = mSmTone;
        dc.setAntiAlias(false);
        dc.setColor(0x2A2326, 0x2A2326);
        for (var i = 0; i < n; i++) {
            if (smto[i] == 0) {
                var rad = smcr[i];
                if (rad > 2) { dc.fillCircle(smx[i].toNumber() + shx, smy[i].toNumber() + shy, rad); }
            }
        }
        dc.setColor(0x4B3935, 0x4B3935);
        for (var i = 0; i < n; i++) {
            if (smto[i] == 1) {
                var rad = smcr[i];
                if (rad > 2) { dc.fillCircle(smx[i].toNumber() + shx, smy[i].toNumber() + shy, rad); }
            }
        }
    }

    private function drawPlumes(dc as Graphics.Dc, shx as Number, shy as Number) as Void {
        var p0 = mPlume0; var p1 = mPlume1; var p2 = mPlume2; var p3 = mPlume3;
        if (p0 == null || p1 == null || p2 == null || p3 == null) { return; }
        var n = mPlumeN;
        var px = mPx; var py = mPy; var pt = mPt; var pd = mPdur;
        var psc = mPsc; var pfl = mPflip; var pti = mPtint;
        var xf = mXf; var mat = mMat; var topts = mTintOpts;
        var shxF = shx.toFloat(); var shyF = shy.toFloat();
        mat[3] = 0.0;
        for (var i = 0; i < n; i++) {
            var u = pt[i] / pd[i];
            var frame = (u * 4.0).toNumber();
            var bmp = p0;
            if (frame == 1) { bmp = p1; }
            else if (frame == 2) { bmp = p2; }
            else if (frame >= 3) { bmp = p3; }
            topts[:tintColor] = frame < 2 ? pti[i] : 0xFFFFFF;

            var fl = pfl[i];
            var sc = psc[i] * (0.76 + u * 0.54);
            var sxScale = sc * fl;
            var syScale = sc * (1.18 - u * 0.16);
            var shear = fl * (u - 0.35) * 0.2;
            mat[0] = sxScale; mat[1] = shear; mat[2] = px[i] + shxF - sxScale * 32.0 - shear * 32.0;
            mat[4] = syScale; mat[5] = py[i] + shyF - syScale * 32.0;
            xf.setMatrix(mat);
            dc.drawBitmap2(0, 0, bmp, topts);
        }
    }

    private function drawAdditiveCores(dc as Graphics.Dc, shx as Number, shy as Number) as Void {
        var fire = mAddFire;
        var flare = mAddFlare;
        if (fire == null || flare == null) { return; }
        var n = mCoreN;
        var cx = mCx; var cy = mCy; var ck = mCkind;
        var w = mW; var h = mH;
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        for (var i = 0; i < n; i++) {
            var x = cx[i] + shx;
            var y = cy[i] + shy;
            if (x < -64 || x > w || y < -64 || y > h) { continue; }
            dc.drawBitmap(x, y, ck[i] == 1 ? flare : fire);
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    private function drawShockwave(dc as Graphics.Dc, shx as Number, shy as Number) as Void {
        var u = mWaveT / mWaveDur;
        var alpha = ((1.0 - u) * 165.0).toNumber();
        if (alpha < 12) { return; }
        var outerR = 26.0 + u * mWaveMaxR;
        var innerR = outerR * (0.48 + u * 0.16);
        var cx = mWaveX + shx.toFloat();
        var cy = mWaveY + shy.toFloat();
        var pts = mWavePts;
        var wCos = mWaveCos;
        var wSin = mWaveSin;
        for (var i = 0; i < 16; i++) {
            var r = (i & 1) == 0 ? outerR : innerR;
            var p = pts[i];
            p[0] = (cx + wCos[i] * r).toNumber();
            p[1] = (cy + wSin[i] * r).toNumber();
        }
        dc.setAntiAlias(true);
        dc.setFill((alpha << 24) | 0xFFEE58);
        dc.fillPolygon(pts);
    }

    private function drawSparks(dc as Graphics.Dc, shx as Number, shy as Number) as Void {
        var n = mSparkN;
        var spx = mSpx; var spy = mSpy; var spc = mSpCol;
        dc.setColor(0xFFF399, 0xFFF399);
        for (var i = 0; i < n; i++) {
            if (spc[i] == 0) {
                dc.fillRectangle(spx[i].toNumber() - 5 + shx, spy[i].toNumber() - 2 + shy, 10, 4);
            }
        }
        dc.setColor(0xFF7B24, 0xFF7B24);
        for (var i = 0; i < n; i++) {
            if (spc[i] == 1) {
                dc.fillRectangle(spx[i].toNumber() - 4 + shx, spy[i].toNumber() - 2 + shy, 8, 4);
            }
        }
    }

    private function drawReticle(dc as Graphics.Dc) as Void {
        var rx = mReticleX;
        var ry = mReticleY;
        var r = 10 + (mReticleT * 26.0).toNumber();
        dc.setColor(0xFFEE44, 0xFFEE44);
        dc.fillRectangle(rx - r - 6, ry - 1, 9, 3);
        dc.fillRectangle(rx + r - 3, ry - 1, 9, 3);
        dc.fillRectangle(rx - 1, ry - r - 6, 3, 9);
        dc.fillRectangle(rx - 1, ry + r - 3, 3, 9);
        dc.setColor(0xFF3322, 0xFF3322);
        dc.fillRectangle(rx - 2, ry - 2, 5, 5);
    }

    private function drawHud(dc as Graphics.Dc, w as Number) as Void {
        var showBoss = mBossState == BOSS_ENTER || mBossState == BOSS_ALIVE || mBossState == BOSS_CHAIN;
        if (showBoss) {
            var barW = 180;
            var barX = (w - barW) / 2;
            dc.setColor(0x16121A, 0x16121A);
            dc.fillRectangle(barX - 4, 32, barW + 8, 18);
            dc.setColor(0x4A2226, 0x4A2226);
            dc.fillRectangle(barX, 36, barW, 10);
            if (mBossHp > 0) {
                var fillW = (barW * mBossHp) / mBossMaxHp;
                dc.setColor(mBossFlash > 0.0 ? 0xFFF4B8 : 0xE83828, 0xE83828);
                dc.fillRectangle(barX, 36, fillW, 10);
                dc.setColor(0xFFAA3B, 0xFFAA3B);
                dc.fillRectangle(barX, 36, fillW, 3);
            }
        } else {
            var pips = mKills > 10 ? 10 : mKills;
            var px0 = (w - 140) / 2;
            dc.setColor(0x16121A, 0x16121A);
            dc.fillRectangle(px0 - 4, 34, 148, 14);
            dc.setColor(mPowerT > 0.0 ? 0xFFEE44 : 0xFF7B24, 0xFF7B24);
            for (var p = 0; p < pips; p++) {
                dc.fillRectangle(px0 + p * 14, 37, 10, 8);
            }
        }
    }
}
