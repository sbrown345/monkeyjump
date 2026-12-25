import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

const TEAL = 0x35E0C8;
const AMBER = 0xFFB02E;
const CORAL = 0xFF4B5C;
const BONE = 0xF4E8CF;

const STRUM = 3;
const MISS_MS = 250;
const WRONG_MS = 220;
const TIMING_MS = 450;
const CAPTION_MS = 3200;
const LEAVE_MS = 2600;

enum { WAITING, HIT, MISSED }

// One song: its notes, what has been hit, and the drawing of the road the notes come down.
// t is the time in the song, in milliseconds.
class Gig {
    var mChapter as Number;
    var mHard as Boolean;
    var mSpeaker as Speaker;
    var mT as Number = 0;
    var mNext as Number = 0;
    var mScore as Number = 0;
    var mStreak as Number = 0;
    var mBest as Number = 0;
    var mHits as Number = 0;
    var mPerfects as Number = 0;
    var mWrong as Number = 0;
    var mHealth as Number = 60;
    var mOver as Boolean = false;
    var mFailed as Boolean = false;

    var mAt as Array<Number>;
    var mLane as Array<Number>;
    private var mHold as Array<Number>;
    private var mHitClip as Array<Number>;
    private var mMissClip as Array<Number>;
    var mTrapAt as Array<Number>;
    var mTrapLane as Array<Number>;
    private var mBeats as Array<Number>;
    private var mSectionAt as Array<Number>;
    private var mCaptionAt as Array<Number>;
    private var mCaptions as Array<String>;
    private var mCaption as Number = -1;
    private var mLeaves as Array<Number>;
    private var mIntro as Number;
    private var mEnd as Number;
    private var mWindow as Number;

    private var mStarted as Number = 0;
    private var mState as Array<Number>;
    private var mLag as Number;
    private var mTrap as Number = 0;
    private var mTrapBroken as Number = -1;
    private var mSection as Number = -1;
    private var mBeat as Number = 0;
    private var mHeld as Number = -1;
    private var mHeldLane as Number = -1;
    private var mHeldFrom as Number = 0;
    private var mFlashAt as Array<Number> = [-9999, -9999, -9999] as Array<Number>;
    private var mFlashPerfect as Boolean = false;
    private var mWrongAt as Array<Number> = [-9999, -9999, -9999] as Array<Number>;
    private var mFreeUntil as Number = -9999;
    private var mTiming as String = "";
    private var mTimingAt as Number = -9999;
    private var mTimingLane as Number = 1;
    private var mMissAt as Number = -9999;
    private var mMissLane as Number = -1;
    private var mGoneAt as Array<Number> = [-1, -1, -1, -1, -1] as Array<Number>;

    private var mTravel as Number;
    private var mBackdrop as WatchUi.BitmapResource;
    private var mCast as Array<Array<Number> >;
    private var mPoses as Array<Array<Graphics.BufferedBitmap> >;
    private var mGems as Array<Graphics.BufferedBitmap>;
    private var mBar as Graphics.BufferedBitmap;
    private var mCrystal as Graphics.BufferedBitmap;
    private var mBurst as Graphics.BufferedBitmap;
    private var mShow as Show;
    private var mU as Float;
    private var mCx as Number;
    private var mTimes as Label;
    private var mStreakLabel as Label;
    private var mScoreLabel as Label;
    private var mCaptionLabel as Label;
    private var mTimingLabel as Label;
    private var mCaptionWide as Float = 0.0;

    function initialize(chapter as Number, hard as Boolean, width as Number, lag as Number) {
        mChapter = chapter;
        mHard = hard;
        mLag = lag;
        mU = width / 466.0;
        mCx = width / 2;
        var narrow = Graphics.getVectorFont({:face => ["RobotoCondensedBold", "RobotoCondensedRegular"], :size => (27 * mU).toNumber()});
        mTimes = new Label(70 * mU, Graphics.FONT_TINY);
        mStreakLabel = new Label(70 * mU, Graphics.FONT_XTINY);
        mScoreLabel = new Label(100 * mU, Graphics.FONT_XTINY);
        mCaptionLabel = new Label(290 * mU, narrow == null ? Graphics.FONT_XTINY : narrow);
        mTimingLabel = new Label(84 * mU, narrow == null ? Graphics.FONT_XTINY : narrow);
        mTravel = Chapters.TRAVEL[chapter] * (hard ? 72 : 100) / 100;
        mShow = new Show(mU);
        var c = WatchUi.loadResource(Chapters.chart(chapter, hard)) as Dictionary<String, Object>;
        mAt = c["at"] as Array<Number>;
        mLane = c["lane"] as Array<Number>;
        mHold = c["hold"] as Array<Number>;
        mHitClip = c["hit"] as Array<Number>;
        mMissClip = c["miss"] as Array<Number>;
        mTrapAt = c["trapAt"] as Array<Number>;
        mTrapLane = c["trapLane"] as Array<Number>;
        mBeats = c["beats"] as Array<Number>;
        mSectionAt = c["sectionAt"] as Array<Number>;
        mCaptionAt = c["captionAt"] as Array<Number>;
        mCaptions = c["captions"] as Array<String>;
        mLeaves = c["leaves"] as Array<Number>;
        mIntro = c["intro"] as Number;
        mEnd = c["end"] as Number;
        mWindow = c["window"] as Number;
        mState = new Array<Number>[mAt.size()];
        for (var i = 0; i < mState.size(); i++) { mState[i] = WAITING; }
        mSpeaker = new Speaker(Chapters.clips(chapter, hard));

        mBackdrop = WatchUi.loadResource(Chapters.backdrop(chapter)) as WatchUi.BitmapResource;
        mCast = Chapters.STAGE[chapter];
        mPoses = [] as Array<Array<Graphics.BufferedBitmap> >;
        for (var i = 0; i < mCast.size(); i++) {
            var ids = Chapters.poses(mCast[i][0]);
            mPoses.add([Pictures.copy(ids[0]), Pictures.copy(ids[1])] as Array<Graphics.BufferedBitmap>);
        }
        mGems = [Pictures.copy(Rez.Drawables.GemTeal), Pictures.copy(Rez.Drawables.GemBone), Pictures.copy(Rez.Drawables.GemCoral)] as Array<Graphics.BufferedBitmap>;
        mBar = Pictures.copy(Rez.Drawables.GemStrum);
        mCrystal = Pictures.copy(Rez.Drawables.Crystal);
        mBurst = Pictures.copy(Rez.Drawables.Burst);
    }

    // The intro is a count-in, so it also leads back in after a pause, just before the next note.
    function start() as Void {
        mSpeaker.play(mIntro);
        var lead = mNext < mAt.size() ? mAt[mNext] - mAt[0] : mEnd;
        mStarted = System.getTimer() - lead;
        mT = lead;
        mHeld = -1;
        mFreeUntil = lead + mAt[0] - 2 * mWindow;
    }

    function lag() as Number { return mLag; }
    function multiplier() as Number { return mStreak >= 24 ? 4 : mStreak / 8 + 1; }

    // What the stars are worked out from, as a percentage: a hit that isn't perfect earns 0.8 of a note, and a wrong tap costs half of one.
    function accuracy() as Number {
        var earned = (mHits * 8 + mPerfects * 2 - mWrong * 5) * 10 / mAt.size();
        return earned < 0 ? 0 : earned;
    }

    function step() as Void {
        mT = System.getTimer() - mStarted;
        var wait = mWindow + mLag;
        while (mNext < mAt.size() && mT > mAt[mNext] + wait) { miss(); }
        while (mTrap < mTrapAt.size() && mT > mTrapAt[mTrap] + mWindow) { mTrap++; }
        while (mBeat + 1 < mBeats.size() && mT >= mBeats[mBeat + 1]) { mBeat++; }
        while (mSection + 1 < mSectionAt.size() && mT >= mSectionAt[mSection + 1]) {
            mSection++;
            if (mChapter == 3 && mSection > 0) {
                mShow.kick(mT);
                mShow.sparks(mT, 235, 90, CORAL);
            }
            if (mLeaves[mSection] >= 0) { mGoneAt[mLeaves[mSection]] = mT; }
        }
        while (mCaption + 1 < mCaptionAt.size() && mT >= mCaptionAt[mCaption + 1]) {
            mCaption++;
            mCaptionWide = mCaptionLabel.width(mCaptions[mCaption]) + 20 * mU;
        }
        if (mHeld >= 0 && mT >= mAt[mHeld] + mHold[mHeld]) {
            mFlashPerfect = false;
            mFlashAt[mHeldLane] = mT;
            release();
        }
        if (mHealth <= 0) { mFailed = true; }
        if (mFailed || mT > mEnd + 900) { mOver = true; }
    }

    private function miss() as Void {
        mSpeaker.play(mMissClip[mNext]);
        mState[mNext] = MISSED;
        mMissLane = mLane[mNext];
        mNext++;
        mStreak = 0;
        mMissAt = mT;
        // The tap that came too late for this note is part of the same mistake.
        mFreeUntil = mT + 250;
        hurt(6);
    }

    // Nothing can fail in the pawn shop: it is where you learn.
    private function hurt(by as Number) as Void {
        mHealth -= mHard ? by * 4 / 3 : by;
        if (mChapter == 0 && mHealth < 10) { mHealth = 10; }
    }

    // Notes are always further apart than two windows, so only the next one can be in reach.
    function press(lane as Number) as Void {
        var t = System.getTimer() - mStarted;
        if (mNext < mAt.size()) {
            var off = t - mAt[mNext] - mLag;
            if (off >= -mWindow && off <= mWindow && (mLane[mNext] == lane || mLane[mNext] == STRUM)) {
                hit(lane, t, off);
                return;
            }
        }
        for (var i = mTrap; i < mTrapAt.size() && mTrapAt[i] <= t + mWindow; i++) {
            if (mTrapLane[i] == lane && i != mTrapBroken) {
                mTrapBroken = i;
                mMissLane = lane;
                mStreak = 0;
                mWrong++;
                mMissAt = t;
                hurt(12);
                buzz(80, 200);
                return;
            }
        }
        if (t < mFreeUntil) { return; }
        mWrongAt[lane] = t;
        mWrong++;
        mStreak = 0;
        hurt(4);
        buzz(50, 50);
    }

    private function hit(lane as Number, t as Number, off as Number) as Void {
        mSpeaker.play(mHitClip[mNext]);
        var strum = mLane[mNext] == STRUM;
        var perfect = off > -45 && off < 45;
        mState[mNext] = HIT;
        mStreak++;
        if (mStreak > mBest) { mBest = mStreak; }
        mHits++;
        if (perfect) { mPerfects++; }
        mScore += (perfect ? 50 : 30) * multiplier() * (strum ? 2 : 1);
        mHealth += 2;
        if (mHealth > 100) { mHealth = 100; }
        // A finger is heard a little after it lands. Learn how much, so the window sits around the player.
        mLag += off / 8;
        if (mLag < 0) { mLag = 0; } else if (mLag > 90) { mLag = 90; }
        mFlashPerfect = perfect;
        if (!perfect) {
            mTiming = off < 0 ? "Early" : "Late";
            mTimingLane = strum ? 1 : lane;
        }
        mTimingAt = perfect ? -9999 : t;
        if (strum) {
            // A bar can be struck with several fingers.
            mFreeUntil = t + 150;
            mFlashAt[0] = t; mFlashAt[1] = t; mFlashAt[2] = t;
            buzz(60, 60);
            mShow.kick(t);
        } else {
            mFlashAt[lane] = t;
        }
        if (perfect || strum) { mShow.sparks(t, strum ? 233 : 233 + (lane - 1) * LANE_X, RING_Y - 12, strum ? AMBER : ([TEAL, BONE, CORAL] as Array<Number>)[lane]); }
        if (mHold[mNext] > 0) { mHeld = mNext; mHeldLane = lane; mHeldFrom = t; }
        mNext++;
    }

    function lift(lane as Number) as Void {
        if (mHeld >= 0 && lane == mHeldLane) { mT = System.getTimer() - mStarted; release(); }
    }

    private function release() as Void {
        mScore += (mT - mHeldFrom) / 10 * multiplier();
        mHeld = -1;
    }

    private function buzz(strength as Number, ms as Number) as Void {
        if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(strength, ms)]); }
    }

    // How big something is on the road: 1 at the ring, 0.34 at the far end.
    private function scale(at as Number) as Float {
        return 1.0 / (1.0 + 1.94 * (at - mT) / mTravel);
    }

    function draw(dc as Graphics.Dc) as Void {
        var u = mU, cx = mCx, t = mT;
        var shove = mShow.shove(t), m = multiplier();
        dc.drawBitmap(shove, 0, mBackdrop);
        if (shove != 0) {
            dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
            dc.fillRectangle(shove > 0 ? 0 : dc.getWidth() + shove, 0, shove.abs(), dc.getHeight());
        }
        if (m > 1) { mShow.beams(dc, m > 2 ? 2 : 1, mBeat + phase()); }
        if (mChapter == Chapters.COUNT - 1) { mShow.confetti(dc, t); }
        drawCast(dc, shove);

        dc.setPenWidth(2);
        dc.setColor(0x24504C, Graphics.COLOR_TRANSPARENT);
        for (var i = mBeat + 1; i < mBeats.size() && mBeats[i] < t + mTravel; i++) {
            var s = scale(mBeats[i]), y = (VANISH_Y + 253 * s) * u, half = 126 * s * u;
            dc.drawLine(cx - half, y, cx + half, y);
        }
        if (m == 4) { mShow.rails(dc, cx, phase()); }
        mShow.lanes(dc, t, mFlashAt);

        for (var lane = 0; lane < 3; lane++) {
            var age = t - mFlashAt[lane];
            if (mWrongAt[lane] > mFlashAt[lane] && t - mWrongAt[lane] < WRONG_MS) {
                dc.setColor(CORAL, Graphics.COLOR_TRANSPARENT);
                dc.fillEllipse(cx + (lane - 1) * LANE_X * u, RING_Y * u, 44 * u, 25 * u);
            } else if (age < FLASH_MS) {
                var grow = (0.8 + 0.7 * age / FLASH_MS) * u, x = cx + (lane - 1) * LANE_X * u;
                var w = mBurst.getWidth() * grow, h = mBurst.getHeight() * grow;
                if (age < FLASH_MS * 2 / 3) { dc.drawScaledBitmap(x - w / 2, RING_Y * u - h * 0.7, w, h, mBurst); }
                dc.setColor(mFlashPerfect ? BONE : AMBER, Graphics.COLOR_TRANSPARENT);
                dc.setPenWidth(4);
                dc.drawEllipse(x, RING_Y * u, 40 * grow, 22 * grow);
            } else if (t - mMissAt < MISS_MS && (mMissLane == lane || mMissLane == STRUM)) {
                var x = cx + (lane - 1) * LANE_X * u, y = RING_Y * u;
                dc.setColor(CORAL, Graphics.COLOR_TRANSPARENT);
                dc.setPenWidth(6);
                dc.drawEllipse(x, y, 42 * u, 24 * u);
                dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
                dc.drawLine(x - 16 * u, y - 34 * u, x + 16 * u, y + 34 * u);
            }
        }

        var last = mNext;
        while (last < mAt.size() && mAt[last] < t + mTravel) { last++; }
        if (mHeld >= 0) { drawTail(dc, mHeldLane == STRUM ? 1 : mLane[mHeld], t, mAt[mHeld] + mHold[mHeld], true); }
        for (var i = last - 1; i >= 0 && i >= mNext - 2; i--) {
            if (mState[i] == HIT) { continue; }
            var s = scale(mAt[i]);
            if (s > 1.32) { continue; }
            if (mHold[i] > 0 && mState[i] == WAITING) { drawTail(dc, mLane[i], mAt[i], mAt[i] + mHold[i], false); }
            drawGem(dc, mLane[i] == STRUM ? mBar : mGems[mLane[i]], mLane[i] == STRUM ? 1 : mLane[i], s);
        }
        for (var i = mTrap; i < mTrapAt.size() && mTrapAt[i] < t + mTravel; i++) {
            if (i != mTrapBroken) { drawGem(dc, mCrystal, mTrapLane[i], scale(mTrapAt[i])); }
        }
        mShow.drawSparks(dc, t);
        drawNumbers(dc);
    }

    private function drawGem(dc as Graphics.Dc, gem as Graphics.BufferedBitmap, lane as Number, s as Float) as Void {
        var u = mU, w = gem.getWidth() * s, h = gem.getHeight() * s;
        dc.drawScaledBitmap(mCx + (lane - 1) * LANE_X * s * u - w / 2, (VANISH_Y + 253 * s) * u - h * 0.62, w, h, gem);
    }

    private function drawTail(dc as Graphics.Dc, lane as Number, from as Number, to as Number, held as Boolean) as Void {
        if (to <= mT) { return; }
        if (to > mT + mTravel) { to = mT + mTravel; }
        var near = scale(from), far = scale(to), u = mU, wide = held ? 11 : 7;
        var side = lane == STRUM ? 0 : (lane - 1) * LANE_X, x1 = mCx + side * near * u, x2 = mCx + side * far * u;
        var y1 = (VANISH_Y + 253 * near) * u, y2 = (VANISH_Y + 253 * far) * u, a = wide * near * u, b = wide * far * u;
        dc.setColor(held ? BONE : AMBER, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon([[x1 - a, y1], [x1 + a, y1], [x2 + b, y2], [x2 - b, y2]]);
    }

    // How far through the current beat the song is, from 0 to 1.
    private function phase() as Float {
        var since = mT - mBeats[mBeat], gap = mBeat + 1 < mBeats.size() ? mBeats[mBeat + 1] - mBeats[mBeat] : 600;
        var phase = since < 0 ? 0.0 : since.toFloat() / gap;
        return phase > 1.0 ? 1.0 : phase;
    }

    private function drawCast(dc as Graphics.Dc, shove as Number) as Void {
        var phase = phase();
        var hop = (mStreak >= 24 ? 40 : mStreak >= 8 ? 24 : 12) * phase * (1.0 - phase) * mU;
        for (var i = 0; i < mCast.size(); i++) {
            var who = mCast[i][0], up = 0;
            if (mGoneAt[who] >= 0) {
                var gone = mT - mGoneAt[who];
                if (gone > LEAVE_MS) { continue; }
                up = gone * gone / 24000;
            }
            var pose = mPoses[i][(mBeat + i) % 2];
            dc.drawBitmap(shove + mCast[i][1] * mU - pose.getWidth() / 2, 178 * mU - pose.getHeight() - hop - up * mU, pose);
        }
    }

    private function drawNumbers(dc as Graphics.Dc) as Void {
        var u = mU, m = multiplier();
        dc.setPenWidth(9);
        dc.setColor(mHealth > 50 ? TEAL : mHealth > 25 || mT % 400 < 200 ? AMBER : CORAL, Graphics.COLOR_TRANSPARENT);
        if (mHealth > 0) { dc.drawArc(mCx, mCx, mCx - 6, Graphics.ARC_CLOCKWISE, 90, 90 - mHealth * 3.59); }
        mTimes.draw(dc, 74 * u, 214 * u, "x" + m, m == 4 ? TEAL : m > 1 ? AMBER : BONE);
        mStreakLabel.draw(dc, 74 * u, 250 * u, mStreak.toString(), mT - mMissAt < 2 * MISS_MS ? CORAL : BONE);
        mScoreLabel.draw(dc, 392 * u, 232 * u, mScore.toString(), BONE);
        if (mT - mTimingAt < TIMING_MS) { mTimingLabel.draw(dc, mCx + (mTimingLane - 1) * LANE_X * u, 392 * u, mTiming, AMBER); }
        if (mCaption >= 0 && mT - mCaptionAt[mCaption] < CAPTION_MS) {
            // Under the rings when someone is rising off the top of the stage.
            var y = mSection >= 0 && mLeaves[mSection] >= 0 ? 398 : 46;
            dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(mCx - mCaptionWide / 2, (y - 16) * u, mCaptionWide, 32 * u, 10 * u);
            mCaptionLabel.draw(dc, mCx, y * u, mCaptions[mCaption], AMBER);
        }
    }
}
