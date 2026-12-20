import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// MJ Input: which input callbacks fire, in what order, and how fast, for
// each button and gesture. It shows a prompt ("Press START"), buzzes, waits
// up to 20 s for the first event, then until input has been quiet for a
// while, and logs "#B s=<step> t=<callbacks> ms=<times> lat=<ms>":
// t is the callbacks in order (name:key), ms each one's time after the
// first, lat the time from the first callback to the next onUpdate.
// A step with no input logs t=- (so the bench finishes unattended).
// "#B prompt <step>" lines let the simulator script the same presses.

// (No DOWN hold: on the watch it opens the user's DOWN shortcut.)
const STEPS = ["start", "up", "down", "back", "holdUp", "triple", "tap", "swipeUp", "swipeDown", "swipeLeft", "swipeRight"];
const PROMPTS = ["Press START", "Press UP", "Press DOWN", "Press BACK", "Hold UP 2 s", "DOWN 3x fast", "Tap the screen", "Swipe up", "Swipe down", "Swipe left", "Swipe right"];

class InputApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var v = new InputView();
        return [v, new InputDelegate(v)];
    }
}

class InputView extends WatchUi.View {
    var mOnDone = null;
    var mStep = -1;
    var mPromptAt = 0;
    var mFirst = 0;
    var mLast = 0;
    var mT = "";
    var mMs = "";
    var mLat = -1;
    var mLatMark = 0;
    var mTm = null;
    var mDone = false;
    var mLabel = "input";

    function initialize() { View.initialize(); }

    function onShow() as Void {
        if (mTm == null) {
            mTm = new Timer.Timer();
            mTm.start(method(:tick), 100, true);
        }
    }

    function next() {
        mStep++;
        if (mStep >= STEPS.size()) {
            mTm.stop();
            mDone = true;
            System.println("#B done");
            WatchUi.requestUpdate();
            if (mOnDone != null) { mOnDone.invoke(); }
            return;
        }
        mT = ""; mMs = ""; mFirst = 0; mLast = 0; mLat = -1; mLatMark = 0;
        mPromptAt = System.getTimer();
        System.println("#B prompt " + STEPS[mStep]);
        if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(50, 120)]); }
        WatchUi.requestUpdate();
    }

    function tick() as Void {
        if (mDone) { return; }
        if (mStep < 0) { if (System.getTimer() > 1500) { next(); } return; }
        var now = System.getTimer();
        var quiet = mStep == 4 ? 3000 : 1500;
        if (mFirst == 0) {
            if (now - mPromptAt > 20000) { report(); }
        } else if (now - mLast > quiet) {
            report();
        }
    }

    function report() {
        System.println("#B s=" + STEPS[mStep] + " t=" + (mT.length() > 0 ? mT.substring(0, mT.length() - 1) : "-") + " ms=" + (mMs.length() > 0 ? mMs.substring(0, mMs.length() - 1) : "-") + " lat=" + mLat);
        next();
    }

    // Every delegate callback lands here.
    function log(name as String, key) as Void {
        if (mDone || mStep < 0) { return; }
        var now = System.getTimer();
        if (mFirst == 0) { mFirst = now; mLatMark = now; WatchUi.requestUpdate(); }
        mLast = now;
        mT += name + (key == null ? "" : ":" + key) + ",";
        mMs += (now - mFirst) + ",";
    }

    function onUpdate(dc as Dc) as Void {
        if (mLatMark > 0 && mLat < 0) { mLat = System.getTimer() - mLatMark; }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var title = mDone ? "input done" : (mStep < 0 ? "MJ Input" : PROMPTS[mStep]);
        dc.drawText(233, 190, Graphics.FONT_MEDIUM, title, Graphics.TEXT_JUSTIFY_CENTER);
        if (!mDone && mStep >= 0) {
            dc.drawText(233, 260, Graphics.FONT_XTINY, (mStep + 1) + "/" + STEPS.size() + (mFirst == 0 ? "  (skips in 20 s)" : "  got it"), Graphics.TEXT_JUSTIFY_CENTER);
        }
        dc.drawText(233, 330, Graphics.FONT_XTINY, mLabel, Graphics.TEXT_JUSTIFY_CENTER);
        if (mDone) {
            dc.drawText(233, 260, Graphics.FONT_XTINY, mOnDone != null ? "keep it open: more tests next" : "BACK = exit", Graphics.TEXT_JUSTIFY_CENTER);
        }
    }
}

// Logs every callback. Raw key events return false so the behaviour
// callbacks still fire; behaviours return true (BACK must not exit).
class InputDelegate extends WatchUi.BehaviorDelegate {
    var mV;
    function initialize(v) { BehaviorDelegate.initialize(); mV = v; }
    function onKeyPressed(e) { mV.log("P", e.getKey()); return false; }
    function onKeyReleased(e) { mV.log("R", e.getKey()); return false; }
    function onKey(e) { mV.log("K", e.getKey()); return false; }
    function onSelect() { mV.log("sel", null); return true; }
    // BACK leaves once the bench is done, unless more tests follow in this app
    function onBack() { mV.log("back", null); return !mV.mDone || mV.mOnDone != null; }
    function onMenu() { mV.log("menu", null); return true; }
    function onNextPage() { mV.log("next", null); return true; }
    function onPreviousPage() { mV.log("prev", null); return true; }
    function onTap(e) { mV.log("tap", null); return false; }
    function onHold(e) { mV.log("hold", null); return false; }
    function onRelease(e) { mV.log("rel", null); return false; }
    function onSwipe(e) { mV.log("swipe", e.getDirection()); return false; }
    function onFlick(e) { mV.log("flick", null); return false; }
    function onDrag(e) { mV.log("drag", e.getType()); return false; }
}
