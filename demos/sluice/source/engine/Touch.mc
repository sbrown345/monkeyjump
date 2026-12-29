import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// A finger walks and turns only once it has rested this long, so that a swipe does neither.
const REST_MS = 90;
const RISING_REST_MS = 260;
const RISES = 6;
const SWIPE_UP_PIXELS = 45;
const SWIPE_WITHIN_MS = 450;
// The part of a full walk in a bend, which makes the curve tight enough for a passage one square wide.
const BEND_WALK = 0.65;

class Touch {
    private var mZone as String = "";
    // What the last finger still did when another landed before a frame had seen it lift.
    private var mLeft as String = "";
    private var mDown as Boolean = false;
    private var mHolds as Boolean = false;
    private var mSwiped as Boolean = false;
    private var mRising as Boolean = false;
    private var mStops as Boolean = false;
    // Whether a swipe down counts too, and whether the last one was.
    var minds as Boolean = false;
    var fell as Boolean = false;
    private var mLandedAt as Number = 0;
    private var mLetGoAt as Number = 0;
    private var mSwipedAt as Number = 0;
    private var mFromX as Number = 0;
    private var mFromY as Number = 0;

    function forget() as Void {
        mZone = "";
        mLeft = "";
        mDown = false;
        mHolds = false;
    }

    function land(zone as String) as Void {
        if (mHolds) { mLeft = mZone; }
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

    // Returns whether this is the moment it turned out to be a swipe.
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
        fell = minds && up < 0;
        if (fell) { up = -up; }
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
        if (mLeft.length() > 0) {
            move(world, mLeft, 0.0);
            mLeft = "";
        }
        if (mSwiped) {
            if (mHolds) { move(world, mZone, 0.0); }
            forget();
            return;
        }
        if (mStops && mHolds && now >= mLetGoAt) {
            move(world, mZone, 0.0);
            forget();
            return;
        }
        if (now - mLandedAt >= (mRising ? RISING_REST_MS : REST_MS)) {
            // Someone who already walks by a button only steers, and walks on after it.
            if (!mHolds && world.walk != 0) { mZone = steered(mZone); }
            mHolds = true;
        }
        // Again in every frame, as a scene or a button may have stopped it since.
        if (mHolds) { move(world, mZone, 1.0); }
    }

    private function steered(zone as String) as String {
        return zone.equals("bend left") ? "left" : zone.equals("bend right") ? "right" : zone;
    }

    private function move(world as World, zone as String, much as Float) as Void {
        var turns = steered(zone);
        if (turns.equals("left")) { world.turn = -much; }
        if (turns.equals("right")) { world.turn = much; }
        if (!turns.equals(zone)) { world.walk = much * BEND_WALK; }
        if (zone.equals("strafe left")) { world.strafe = -much; }
        if (zone.equals("strafe right")) { world.strafe = much; }
        if (zone.equals("walk")) { world.walk = much; }
        if (zone.equals("back")) { world.walk = -much; }
    }
}
