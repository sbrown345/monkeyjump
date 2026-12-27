import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// Each page draws turned or curved text, prints PAGE n and waits for tools/turned-text.ts to save it.
class TurnedTextApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new TurnedTextView()]; }
}

class TurnedTextView extends WatchUi.View {
    const L = Graphics.TEXT_JUSTIFY_LEFT;
    const C = Graphics.TEXT_JUSTIFY_CENTER;
    const R = Graphics.TEXT_JUSTIFY_RIGHT;
    const V = Graphics.TEXT_JUSTIFY_VCENTER;
    const CW = Graphics.RADIAL_TEXT_DIRECTION_CLOCKWISE;
    const CCW = Graphics.RADIAL_TEXT_DIRECTION_COUNTER_CLOCKWISE;
    const PAGES = 12;
    const PAGE_MS = 2500;
    var mPage = 0;
    var mTimer;
    var mFonts = {};
    var mDc;

    function initialize() { View.initialize(); }
    function onShow() {
        mTimer = new Timer.Timer();
        mTimer.start(method(:next), PAGE_MS, true);
    }
    function next() as Void {
        mPage++;
        if (mPage == PAGES) { System.exit(); }
        WatchUi.requestUpdate();
    }
    function font(size) {
        if (!mFonts.hasKey(size)) { mFonts.put(size, Graphics.getVectorFont({ :face => "RobotoRegular", :size => size })); }
        return mFonts.get(size);
    }
    function turned(x, y, size, text, justify, angle) { mDc.drawAngledText(x, y, font(size), text, justify, angle); }
    function curved(size, text, justify, angle, radius, way) { mDc.drawRadialText(mDc.getWidth() / 2, mDc.getHeight() / 2, font(size), text, justify, angle, radius, way); }

    function onUpdate(dc) {
        mDc = dc;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        var a = mPage < 3 ? [0, 90, 30][mPage] : 0;
        if (mPage < 3) {
            turned(120, 150, 40, "Fly7", L, a);
            turned(230, 150, 40, "Fly7", C, a);
            turned(340, 150, 40, "Fly7", R, a);
            turned(120, 320, 40, "Fly7", L | V, a);
            turned(230, 320, 40, "Fly7", C | V, a);
            turned(340, 320, 40, "Fly7", R | V, a);
        } else if (mPage == 3) {
            turned(150, 150, 30, "AVATAR il.", C, 45);
            turned(300, 150, 30, "AVATAR il.", C, 135.5);
            turned(150, 300, 30, "AVATAR il.", C, -60);
            turned(300, 300, 30, "AVATAR il.", C, 200);
            turned(230, 230, 60, "Mg", C | V, 17);
        } else if (mPage == 4) {
            turned(227, 120, 25, "one\ntwo", C, 20);
            turned(227.6, 240.4, 40, "Fly7", L, 0);
            turned(100, 300, 90, "Rg", L, 10);
            turned(300, 330, 14, "small words turn too", C, 60);
        } else if (mPage == 5) {
            curved(40, "Fly7 AV", C, 90, 180, CW);
            curved(40, "Fly7 AV", C, 0, 180, CW);
            curved(40, "Fly7 AV", C, 200, 180, CW);
            curved(40, "Fly7 AV", C, 90, 70, CW);
        } else if (mPage == 6) {
            curved(40, "Fly7 AV", C, 90, 180, CCW);
            curved(40, "Fly7 AV", C, 0, 180, CCW);
            curved(40, "Fly7 AV", C, 200, 180, CCW);
            curved(40, "Fly7 AV", C, 270, 70, CCW);
        } else if (mPage == 7) {
            curved(40, "Fly7 AV", L, 90, 180, CW);
            curved(40, "Fly7 AV", R, 0, 180, CW);
            curved(40, "Fly7 AV", L, 270, 180, CCW);
            curved(40, "Fly7 AV", R, 180, 180, CCW);
        } else if (mPage == 8) {
            curved(40, "Fly7 AV", L | V, 90, 180, CW);
            curved(40, "Fly7 AV", R | V, 0, 180, CW);
            curved(40, "Fly7 AV", C | V, 270, 180, CCW);
            curved(40, "Fly7 AV", C | V, 180, 180, CCW);
        } else if (mPage == 9) {
            curved(24, "a longer line of small words around the edge", C, 90, 200, CW);
            curved(24, "a longer line of small words around the edge", C, 270, 200, CCW);
            curved(24, "il.WM", C, 45.5, 120.5, CW);
            curved(24, "tight bend", C, 90, 25, CW);
        } else if (mPage == 10) {
            curved(90, "Wide", C, 90, 130, CW);
            curved(50, "onetwo", C, 270, 150, CCW);
        } else {
            curved(40, "Fly7", C, 90, -120, CW);
            curved(40, "Fly7", C, 450, 60, CW);
            curved(40, "Fly7", C, -45, 180, CW);
        }
        System.println("PAGE " + mPage);
    }
}
