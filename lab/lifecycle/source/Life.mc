import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// MJ Life: the view lifecycle, scenario by scenario, as a trace of callbacks.
// Each view logs a token per callback: its letter (M main, A, B) and
// I initialize, L onLayout, S onShow, U onUpdate, H onHide; T is the
// scenario's timer callback. A timer runs one scenario every 800 ms and
// prints "#B s=<name> t=<tokens>", then "#B done", then calls mOnDone if
// MJ Probe set it (src/lab/benches.ts). No input is needed: the watch, Garmin's
// simulator and monkeyjump must print the same traces.

var gTrace = "";
function tok(t as String) as Void { gTrace = gTrace + t + ","; }

class LifeApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var v = new LifeView();
        return [v, new LifeDelegate(v)];
    }
}

class LifeSub extends WatchUi.View {
    var mId;
    var mAgain = 0; // onUpdate calls that ask for another frame
    var mAsks = ""; // the callback (L, S, U or H) that asks for a frame
    var mPushes = ""; // the callback that pushes a view B
    function initialize(id as String) { View.initialize(); mId = id; tok(id + "I"); }
    function onLayout(dc as Dc) as Void { tok(mId + "L"); did("L"); }
    function onShow() as Void { tok(mId + "S"); did("S"); }
    function onHide() as Void { tok(mId + "H"); did("H"); }
    function did(callback as String) as Void {
        if (mAsks.equals(callback)) { mAsks = ""; WatchUi.requestUpdate(); }
        if (mPushes.equals(callback)) { mPushes = ""; WatchUi.pushView(new LifeSub("B"), new WatchUi.BehaviorDelegate(), WatchUi.SLIDE_IMMEDIATE); }
    }
    function onUpdate(dc as Dc) as Void {
        tok(mId + "U");
        did("U");
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_DK_BLUE);
        dc.clear();
        dc.drawText(233, 220, Graphics.FONT_SMALL, "view " + mId, Graphics.TEXT_JUSTIFY_CENTER);
        if (mAgain > 0) { mAgain--; WatchUi.requestUpdate(); }
    }
}

class LifeView extends WatchUi.View {
    // pushPop leaves the main view hidden on the watch, so it runs last,
    // followed by a requestUpdate while hidden and a switchToView back.
    const SCENARIOS = ["idle", "ru3", "push", "pop", "switch", "switchBack", "push2", "popBoth", "ruInUpdate", "ruAfterHide", "push2", "pop", "pop", "ruInLayout", "pop", "ruInShow", "pop", "pushInLayout", "popBoth", "pushInShow", "popBoth", "pushInUpdate", "popBoth", "ruInHide", "pushOver", "popBoth", "pushInHide", "pushOver", "popBoth", "pop", "pushPop", "ruHidden", "recover"];
    var mOnDone = null;
    var mTm = null;
    var mStep = -1;
    var mA = null;
    var mB = null;
    var mAgain = 0;
    var mDone = false;
    var mLast = "";

    function initialize() { View.initialize(); tok("MI"); }
    function onLayout(dc as Dc) as Void { tok("ML"); }
    function onShow() as Void {
        tok("MS");
        if (mTm == null) {
            mTm = new Timer.Timer();
            mTm.start(method(:tick), 800, true);
        }
    }
    function onHide() as Void { tok("MH"); }
    function onUpdate(dc as Dc) as Void {
        tok("MU");
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(233, 180, Graphics.FONT_SMALL, mDone ? "life done" : "life " + (mStep + 1) + "/" + SCENARIOS.size(), Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(233, 240, Graphics.FONT_XTINY, mLast, Graphics.TEXT_JUSTIFY_CENTER);
        if (mAgain > 0) { mAgain--; WatchUi.requestUpdate(); }
    }

    // Each tick: print the trace of the scenario that just ran, start the next.
    function tick() as Void {
        if (mStep >= 0) {
            var t = gTrace;
            System.println("#B s=" + SCENARIOS[mStep] + " t=" + (t.length() > 0 ? t.substring(0, t.length() - 1) : "-"));
            mLast = SCENARIOS[mStep];
        }
        mStep++;
        gTrace = "";
        if (mStep >= SCENARIOS.size()) {
            mTm.stop();
            mDone = true;
            System.println("#B done");
            WatchUi.requestUpdate();
            if (mOnDone != null) { mOnDone.invoke(); }
            return;
        }
        tok("T");
        run(SCENARIOS[mStep]);
    }

    function pushAsking(asks as String, pushes as String) as Void {
        mA = new LifeSub("A");
        mA.mAsks = asks;
        mA.mPushes = pushes;
        WatchUi.pushView(mA, new WatchUi.BehaviorDelegate(), WatchUi.SLIDE_IMMEDIATE);
    }

    function run(s as String) as Void {
        if (s.equals("ruInLayout")) { pushAsking("L", ""); return; }
        if (s.equals("ruInShow")) { pushAsking("S", ""); return; }
        if (s.equals("pushInLayout")) { pushAsking("", "L"); return; }
        if (s.equals("pushInShow")) { pushAsking("", "S"); return; }
        if (s.equals("pushInUpdate")) { pushAsking("", "U"); return; }
        if (s.equals("pushInHide")) { pushAsking("", "H"); return; }
        if (s.equals("ruInHide")) { pushAsking("H", ""); return; }
        if (s.equals("pushOver")) { WatchUi.pushView(new LifeSub("B"), new WatchUi.BehaviorDelegate(), WatchUi.SLIDE_IMMEDIATE); return; }
        if (s.equals("idle")) { return; }
        if (s.equals("ru3")) { WatchUi.requestUpdate(); WatchUi.requestUpdate(); WatchUi.requestUpdate(); return; }
        if (s.equals("push")) { mA = new LifeSub("A"); WatchUi.pushView(mA, new WatchUi.BehaviorDelegate(), WatchUi.SLIDE_IMMEDIATE); return; }
        if (s.equals("pop")) { WatchUi.popView(WatchUi.SLIDE_IMMEDIATE); return; }
        if (s.equals("switch")) { mB = new LifeSub("B"); WatchUi.switchToView(mB, new WatchUi.BehaviorDelegate(), WatchUi.SLIDE_IMMEDIATE); return; }
        if (s.equals("switchBack")) { WatchUi.switchToView(self, new LifeDelegate(self), WatchUi.SLIDE_IMMEDIATE); return; }
        if (s.equals("push2")) {
            mA = new LifeSub("A");
            mB = new LifeSub("B");
            WatchUi.pushView(mA, new WatchUi.BehaviorDelegate(), WatchUi.SLIDE_IMMEDIATE);
            WatchUi.pushView(mB, new WatchUi.BehaviorDelegate(), WatchUi.SLIDE_IMMEDIATE);
            return;
        }
        if (s.equals("popBoth")) { WatchUi.popView(WatchUi.SLIDE_IMMEDIATE); WatchUi.popView(WatchUi.SLIDE_IMMEDIATE); return; }
        if (s.equals("pushPop")) {
            mA = new LifeSub("A");
            WatchUi.pushView(mA, new WatchUi.BehaviorDelegate(), WatchUi.SLIDE_IMMEDIATE);
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            return;
        }
        if (s.equals("ruInUpdate")) { mAgain = 3; WatchUi.requestUpdate(); return; }
        if (s.equals("ruHidden")) { WatchUi.requestUpdate(); return; }
        if (s.equals("recover")) { WatchUi.switchToView(self, new LifeDelegate(self), WatchUi.SLIDE_IMMEDIATE); return; }
        if (s.equals("ruAfterHide")) {
            // a view off the stack asks for a frame: does anything draw?
            if (mA != null) { mA.mAgain = 0; }
            WatchUi.requestUpdate();
            return;
        }
    }
}

class LifeDelegate extends WatchUi.BehaviorDelegate {
    var mV;
    function initialize(v) { BehaviorDelegate.initialize(); mV = v; }
}
