import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// A finger walks and turns only once it has rested this long, so that a swipe does neither.
const REST_MS = 90;
const RISING_REST_MS = 260;
const RISES = 6;
(:roomy) const SWIPE_UP_PIXELS = 45;
(:tight) const SWIPE_UP_PIXELS = 27;
const SWIPE_WITHIN_MS = 450;

class Touch {
    private var mZone as String = "";
    private var mDown as Boolean = false;
    private var mHolds as Boolean = false;
    private var mSwiped as Boolean = false;
    private var mRising as Boolean = false;
    private var mStops as Boolean = false;
    private var mLandedAt as Number = 0;
    private var mLetGoAt as Number = 0;
    private var mSwipedAt as Number = 0;
    private var mFromX as Number = 0;
    private var mFromY as Number = 0;

    function forget() as Void {
        mZone = "";
        mDown = false;
        mHolds = false;
    }

    function land(zone as String) as Void {
        mZone = zone;
        mDown = true;
        mHolds = false;
        mSwiped = false;
        mRising = false;
        mStops = false;
        mLandedAt = System.getTimer();
    }

    // A tap shorter than the rest still turns for as long as it lasted, that much later.
    function lift() as Void {
        if (!mDown) { return; }
        mDown = false;
        mStops = true;
        var now = System.getTimer();
        mLetGoAt = mHolds ? now : now + REST_MS;
    }

    // Returns whether this is the moment it turned out to be a swipe up.
    function drag(type as WatchUi.DragType, x as Number, y as Number) as Boolean {
        var now = System.getTimer();
        if (type == WatchUi.DRAG_TYPE_START) {
            mFromX = x;
            mFromY = y;
            mSwiped = false;
            if (!mDown) { mLandedAt = now; }
            return false;
        }
        var up = mFromY - y;
        mRising = up > RISES && up > (x - mFromX).abs();
        if (mSwiped || !mRising || up < SWIPE_UP_PIXELS || now - mLandedAt > SWIPE_WITHIN_MS) { return false; }
        mSwiped = true;
        mSwipedAt = now;
        return true;
    }

    function swipe() as Boolean {
        return System.getTimer() - mSwipedAt > SWIPE_WITHIN_MS;
    }

    function step(world as World, now as Number) as Void {
        if (mZone.length() == 0) { return; }
        if (mSwiped) {
            if (mHolds) { world.halt(); }
            forget();
            return;
        }
        if (mStops && mHolds && now >= mLetGoAt) {
            move(world, 0.0);
            forget();
            return;
        }
        if (!mHolds && now - mLandedAt >= (mRising ? RISING_REST_MS : REST_MS)) {
            mHolds = true;
            move(world, 1.0);
        }
    }

    private function move(world as World, much as Float) as Void {
        if (mZone.equals("left")) { world.turn = -much; }
        if (mZone.equals("right")) { world.turn = much; }
        if (mZone.equals("strafe left")) { world.strafe = -much; }
        if (mZone.equals("strafe right")) { world.strafe = much; }
        if (mZone.equals("walk")) { world.walk = much; }
        if (mZone.equals("back")) { world.walk = -much; }
    }
}
