// MJ Print: what System.println costs, with and without the app's log file
// (GARMIN/Apps/LOGS/MJPRINT.TXT). Without the file nothing is written, so the
// result is shown on screen and kept in storage; the next run (with the file)
// prints it as "#R printPrev".
import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class PrintApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new PrintView()]; }
}

class PrintView extends WatchUi.View {
    var mShort = -1.0;
    var mLong = -1.0;
    var mEmpty = -1.0;
    var mDone = false;
    function initialize() { View.initialize(); }

    // Microseconds per call, from N calls (N chosen to stay far from the watchdog).
    function timeIt(kind) {
        var n = 40;
        var s = "#p";
        var l = "#p 0123456789012345678901234567890123456789";
        var t0 = System.getTimer();
        for (var i = 0; i < n; i++) {
            if (kind == 0) { } else if (kind == 1) { System.println(s); } else { System.println(l); }
        }
        return (System.getTimer() - t0) * 1000.0 / n;
    }

    function onUpdate(dc as Dc) as Void {
        if (!mDone) {
            mDone = true;
            var prev = Application.Storage.getValue("mjpr_last");
            if (prev != null) { System.println("#R printPrev empty=" + prev[0] + " short=" + prev[1] + " long=" + prev[2]); }
            mEmpty = timeIt(0);
            mShort = timeIt(1);
            mLong = timeIt(2);
            Application.Storage.setValue("mjpr_last", [mEmpty, mShort, mLong]);
            System.println("#R print empty=" + mEmpty + " short=" + mShort + " long=" + mLong);
        }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var cx = dc.getWidth() / 2;
        dc.drawText(cx, 100, Graphics.FONT_SMALL, "MJ Print", Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(cx, 170, Graphics.FONT_SMALL, "println " + (mShort - mEmpty).format("%.0f") + " us", Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(cx, 220, Graphics.FONT_SMALL, "40 chars " + (mLong - mEmpty).format("%.0f") + " us", Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(cx, 300, Graphics.FONT_XTINY, "BACK to exit", Graphics.TEXT_JUSTIFY_CENTER);
    }
}
