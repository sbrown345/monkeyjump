import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// Each page draws turned or curved text and prints PAGE n. monkey.jungle turns the pages by itself, for
// tools/fontdiff.ts. watch.jungle waits for DOWN, so someone can take a screenshot of each.
class TurnedTextApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var view = new TurnedTextView();
        return [view, new TurnedTextDelegate(view)];
    }
}

module TurnedTextMode {
    (:auto) const PAGE_MS = 2500;
    (:manual) const PAGE_MS = 0;
    (:auto) const PAGES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    (:manual) const PAGES = [2, 3, 4, 7, 8, 9, 12];
}

class TurnedTextDelegate extends WatchUi.BehaviorDelegate {
    var mView;
    function initialize(view) {
        BehaviorDelegate.initialize();
        mView = view;
    }
    function onNextPage() { return mView.turn(1); }
    function onPreviousPage() { return mView.turn(-1); }
    function onSelect() { return mView.turn(1); }
}

class TurnedTextView extends WatchUi.View {
    const L = Graphics.TEXT_JUSTIFY_LEFT;
    const C = Graphics.TEXT_JUSTIFY_CENTER;
    const R = Graphics.TEXT_JUSTIFY_RIGHT;
    const V = Graphics.TEXT_JUSTIFY_VCENTER;
    const CW = Graphics.RADIAL_TEXT_DIRECTION_CLOCKWISE;
    const CCW = Graphics.RADIAL_TEXT_DIRECTION_COUNTER_CLOCKWISE;
    var mAt = 0;
    var mPage = 0;
    var mTimer;
    var mFonts = {};
    var mDc;

    function initialize() { View.initialize(); }
    function onShow() {
        if (TurnedTextMode.PAGE_MS > 0) {
            mTimer = new Timer.Timer();
            mTimer.start(method(:next), TurnedTextMode.PAGE_MS, true);
        } else {
            logFonts();
        }
    }
    function next() as Void {
        if (mAt == TurnedTextMode.PAGES.size() - 1) { System.exit(); }
        turn(1);
    }
    function turn(by) {
        mAt += by;
        if (mAt < 0) { mAt = 0; }
        if (mAt > TurnedTextMode.PAGES.size()) { mAt = TurnedTextMode.PAGES.size(); }
        WatchUi.requestUpdate();
        return true;
    }
    function logFonts() {
        var faces = ["RobotoRegular", "RobotoCondensedRegular", "RobotoCondensedBold", "RobotoBlack", "RobotoItalic", "BionicBold", "Swiss721Regular", "Swiss721Bold", "TomorrowBold", "ExoSemiBold", "KosugiRegular", "NotoSansSCMedium"];
        for (var i = 0; i < faces.size(); i++) {
            System.println("FACE " + faces[i] + " " + (Graphics.getVectorFont({ :face => faces[i], :size => 40 }) != null));
        }
        var sizes = [14, 24, 25, 30, 40, 50, 60, 90];
        for (var i = 0; i < sizes.size(); i++) {
            var f = font(sizes[i]);
            System.println("VECTOR " + sizes[i] + " h=" + Graphics.getFontHeight(f) + " asc=" + Graphics.getFontAscent(f) + " desc=" + Graphics.getFontDescent(f));
        }
    }
    function font(size) {
        if (!mFonts.hasKey(size)) { mFonts.put(size, Graphics.getVectorFont({ :face => ["RobotoRegular", "RobotoCondensedRegular", "RobotoCondensedBold"], :size => size })); }
        return mFonts.get(size);
    }
    function turned(x, y, size, text, justify, angle) { mDc.drawAngledText(x, y, font(size), text, justify, angle); }
    function curved(size, text, justify, angle, radius, way) { mDc.drawRadialText(mDc.getWidth() / 2, mDc.getHeight() / 2, font(size), text, justify, angle, radius, way); }

    function onUpdate(dc) {
        mDc = dc;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        if (mAt == TurnedTextMode.PAGES.size()) {
            dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_MEDIUM, "All done", C | V);
            System.println("ALL DONE");
            return;
        }
        mPage = TurnedTextMode.PAGES[mAt];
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
        } else if (mPage == 12) {
            curved(40, "one\ntwo", C, 90, 170, CW);
            curved(40, "one\ntwo", C, 270, 170, CCW);
            curved(40, "Fly7", C, 180, -120, CW);
            curved(40, "Fly7", C, 90, 0, CW);
        } else {
            curved(40, "Fly7", C, 90, -120, CW);
            curved(40, "Fly7", C, 450, 60, CW);
            curved(40, "Fly7", C, -45, 180, CW);
        }
        System.println("PAGE " + mPage);
        if (TurnedTextMode.PAGE_MS == 0) {
            System.println("WIDTH " + dc.getTextWidthInPixels("Fly7 AV", font(40)) + " " + dc.getTextWidthInPixels("AVATAR il.", font(30)) + " " + dc.getTextWidthInPixels("a longer line of small words around the edge", font(24)));
        }
    }
}
