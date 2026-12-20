import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// MJ Hold: does the watch end this app when another app starts, or keep it
// suspended? Each launch holds a heap block and BUFS buffers and runs a 1 s
// timer; when it comes back on screen it logs whether it is the same
// instance and what survived. Lines start "#S".
const HEAP_BYTES = 200000;
const BUFS = 8;
const BUF_SIDE = 233;
const CELL = 58;
const COLOURS = [0xFF0000, 0x00FF00, 0x0000FF, 0xFFFF00, 0xFF00FF, 0x00FFFF, 0xFF8000, 0xFFFFFF];

function holdStats(tag as String) as Void {
    var s = System.getSystemStats();
    System.println("#S " + tag + " t=" + System.getTimer() + " total=" + s.totalMemory + " used=" + s.usedMemory + " free=" + s.freeMemory);
}

class HoldApp extends Application.AppBase {
    var mId = 0;
    var mLaunch = 0;
    function initialize() {
        AppBase.initialize();
        mId = System.getTimer();
        var n = Application.Storage.getValue("hold_launches");
        mLaunch = (n == null ? 0 : n) + 1;
        Application.Storage.setValue("hold_launches", mLaunch);
        var prev = Application.Storage.getValue("hold_id");
        Application.Storage.setValue("hold_id", mId);
        System.println("#S init t=" + mId + " launch=" + mLaunch + " prev=" + prev);
    }
    function onStart(state) { System.println("#S onStart t=" + System.getTimer() + " state=" + state); }
    function onStop(state) { System.println("#S onStop t=" + System.getTimer() + " state=" + state); }
    function getInitialView() {
        System.println("#S getInitialView t=" + System.getTimer());
        var v = new HoldView(mId, mLaunch);
        return [v, new HoldDelegate()];
    }
}

class HoldView extends WatchUi.View {
    var mId;
    var mLaunch;
    var mHeap;
    var mRefs = [];
    var mTm;
    var mTicks = 0;
    var mStartT;
    var mShows = 0;
    var mHideT = 0;
    var mUpdates = 0;
    var mUpdatesAtHide = 0;
    var mWantFirstUpdate = true;
    var mReport = "";

    function initialize(id, launch) {
        View.initialize();
        mId = id;
        mLaunch = launch;
        mHeap = new [HEAP_BYTES]b;
        mHeap[0] = 0x5a;
        mHeap[HEAP_BYTES - 1] = 0xa5;
        for (var i = 0; i < BUFS; i++) {
            try {
                var ref = Graphics.createBufferedBitmap({ :width => BUF_SIDE, :height => BUF_SIDE });
                var dc = ref.get().getDc();
                dc.setColor(COLOURS[i], COLOURS[i]);
                dc.clear();
                mRefs.add(ref);
            } catch (e) {
                System.println("#S buf t=" + System.getTimer() + " i=" + i + " " + e.getErrorMessage());
            }
        }
        mStartT = System.getTimer();
        mTm = new Timer.Timer();
        mTm.start(method(:tick), 1000, true);
        holdStats("held heap=" + HEAP_BYTES + " bufs=" + mRefs.size());
    }

    function tick() as Void {
        mTicks++;
        WatchUi.requestUpdate();
    }

    function alive() as Number {
        var n = 0;
        for (var i = 0; i < mRefs.size(); i++) { if (mRefs[i].get() != null) { n++; } }
        return n;
    }

    function onShow() as Void {
        mShows++;
        mWantFirstUpdate = true;
        System.println("#S onShow t=" + System.getTimer() + " shows=" + mShows);
        if (mShows == 1) { return; }
        var now = System.getTimer();
        var heapOk = mHeap != null && mHeap.size() == HEAP_BYTES && mHeap[0] == 0x5a && mHeap[HEAP_BYTES - 1] == 0xa5;
        mReport = "ticks " + mTicks + "/" + ((now - mStartT) / 1000) + " heap " + (heapOk ? "ok" : "LOST") + " bufs " + alive() + "/" + BUFS;
        System.println("#S resumed t=" + now + " id=" + mId + " hiddenMs=" + (now - mHideT) + " ticks=" + mTicks + " expectTicks=" + ((now - mStartT) / 1000) + " heapOk=" + heapOk + " bufsAlive=" + alive() + " updatesWhileHidden=" + (mUpdates - mUpdatesAtHide));
        holdStats("back");
    }

    function onHide() as Void {
        mHideT = System.getTimer();
        mUpdatesAtHide = mUpdates;
        System.println("#S onHide t=" + mHideT + " ticks=" + mTicks);
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        mUpdates++;
        if (mWantFirstUpdate) {
            mWantFirstUpdate = false;
            System.println("#S update t=" + System.getTimer());
        }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        for (var i = 0; i < mRefs.size(); i++) {
            var b = mRefs[i].get();
            if (b != null) { dc.drawScaledBitmap(117 + (i % 4) * CELL, 290 + (i / 4) * CELL, CELL - 4, CELL - 4, b); }
        }
        var cx = dc.getWidth() / 2;
        dc.drawText(cx, 70, Graphics.FONT_SMALL, "MJ Hold, launch " + mLaunch, Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(mShows > 1 ? Graphics.COLOR_GREEN : Graphics.COLOR_YELLOW, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, 120, Graphics.FONT_MEDIUM, mShows > 1 ? "CAME BACK" : "NEW START", Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, 175, Graphics.FONT_XTINY, mShows > 1 ? mReport : "holding heap and " + mRefs.size() + " buffers", Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(cx, 205, Graphics.FONT_XTINY, "timer " + mTicks + " s", Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(cx, 235, Graphics.FONT_XTINY, "BACK exits", Graphics.TEXT_JUSTIFY_CENTER);
    }
}

class HoldDelegate extends WatchUi.BehaviorDelegate {
    function initialize() { BehaviorDelegate.initialize(); }
    function onBack() as Boolean {
        System.println("#S exit t=" + System.getTimer());
        return false;
    }
}
