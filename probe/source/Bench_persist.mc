import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// MJ Persist: does the screen keep what the last onUpdate drew? An app can't
// read the screen back, so the person at the watch answers on-screen
// questions with UP, DOWN or START. Each step logs "#B s=<step> a=<answer>
// n=<updates>": a=1 UP, 2 DOWN, 3 START, 0 no answer (a question skips
// itself after a while, so the bench finishes unattended).
// After the first frame, updates (every 100 ms) draw only the question box,
// plus a moving square in "trail".
const P_STEPS = ["stripes", "trail", "afterPress", "afterDim"];
const P_QUESTIONS = [
    ["Stripes still there?", "UP yes  DOWN black", "START flickering"],
    ["Does the square leave", "a trail?  UP yes", "DOWN no  START flicker"],
    ["Press START once, then:", "stripes still there?", "UP yes  DOWN black"],
    ["Let the screen dim or turn", "the watch away, wake it:", "UP stripes  DOWN black"],
];
const P_TIMEOUT_MS = [30000, 30000, 40000, 60000];

class PersistApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var v = new PersistView();
        return [v, new PersistDelegate(v)];
    }
}

class PersistView extends WatchUi.View {
    var mOnDone = null;
    var mLabel = "MJ Persist";
    var mStep = -1;
    var mStepAt = 0;
    var mUpdates = 0;
    var mFirst = true;
    var mPressed = false;
    var mTm = null;
    var mDone = false;
    var mSquareX = 0;

    function initialize() { View.initialize(); }

    function onShow() as Void {
        if (mTm == null) {
            mTm = new Timer.Timer();
            mTm.start(method(:tick), 100, true);
            next();
        }
    }

    function tick() as Void {
        if (!mDone && mStep >= 0 && System.getTimer() - mStepAt > P_TIMEOUT_MS[mStep]) { answer(0); return; }
        WatchUi.requestUpdate();
    }

    function next() as Void {
        mStep++;
        if (mStep >= P_STEPS.size()) {
            mDone = true;
            mTm.stop();
            System.println("#B done");
            WatchUi.requestUpdate();
            if (mOnDone != null) { mOnDone.invoke(); }
            return;
        }
        mStepAt = System.getTimer();
        mUpdates = 0;
        mFirst = true;
        mPressed = false;
        mSquareX = 40;
        if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(50, 150)]); }
        WatchUi.requestUpdate();
    }

    function answer(a) as Void {
        if (mDone || mStep < 0) { return; }
        if (mStep == 2 && a == 3 && !mPressed) { mPressed = true; return; }
        System.println("#B s=" + P_STEPS[mStep] + " a=" + a + " n=" + mUpdates + " pressed=" + (mPressed ? 1 : 0));
        next();
    }

    function stripes(dc) {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        for (var x = 0; x < 466; x += 24) { dc.setColor(x % 48 == 0 ? 0xFF8800 : 0x0055AA, -1); dc.fillRectangle(x, 0, 12, 466); }
    }

    function onUpdate(dc as Dc) as Void {
        mUpdates++;
        if (mDone) {
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
            dc.clear();
            dc.drawText(233, 200, Graphics.FONT_SMALL, "thanks", Graphics.TEXT_JUSTIFY_CENTER);
            dc.drawText(233, 260, Graphics.FONT_XTINY, mOnDone != null ? "lay it face up now" : "BACK = exit", Graphics.TEXT_JUSTIFY_CENTER);
            dc.drawText(233, 320, Graphics.FONT_XTINY, mLabel, Graphics.TEXT_JUSTIFY_CENTER);
            return;
        }
        if (mStep < 0) { return; }
        if (mFirst) {
            mFirst = false;
            if (mStep == 1) {
                dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
                dc.clear();
            } else {
                stripes(dc);
            }
        }
        if (mStep == 1) {
            mSquareX = 40 + (mUpdates * 6) % 360;
            dc.setClip(mSquareX, 330, 30, 30);
            dc.setColor(Graphics.COLOR_WHITE, -1);
            dc.fillRectangle(mSquareX, 330, 30, 30);
            dc.clearClip();
        }
        dc.setClip(63, 150, 340, 140);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var q = P_QUESTIONS[mStep];
        dc.drawText(233, 160, Graphics.FONT_XTINY, (mStep + 1) + "/4 " + q[0], Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(233, 200, Graphics.FONT_XTINY, q[1], Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(233, 240, Graphics.FONT_XTINY, q[2] + (mStep == 2 && mPressed ? " *" : ""), Graphics.TEXT_JUSTIFY_CENTER);
        dc.clearClip();
    }
}

class PersistDelegate extends WatchUi.BehaviorDelegate {
    var mV;
    function initialize(v) { BehaviorDelegate.initialize(); mV = v; }
    function onPreviousPage() { mV.answer(1); return true; }
    function onNextPage() { mV.answer(2); return true; }
    function onSelect() { mV.answer(3); return true; }
    function onBack() { return !mV.mDone || mV.mOnDone != null; }
}
