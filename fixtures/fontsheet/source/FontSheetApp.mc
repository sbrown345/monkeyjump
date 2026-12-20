import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

class FontSheetApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() {
        var v = new FontSheetView();
        return [v, new FontSheetDelegate(v)];
    }
}

class FontSheetDelegate extends WatchUi.BehaviorDelegate {
    var mView as FontSheetView;

    function initialize(v as FontSheetView) {
        BehaviorDelegate.initialize();
        mView = v;
    }

    function onNextPage() as Boolean {
        mView.step(1);
        return true;
    }

    function onPreviousPage() as Boolean {
        mView.step(-1);
        return true;
    }

    function onSelect() as Boolean {
        mView.step(1);
        return true;
    }

    function onKey(evt as WatchUi.KeyEvent) as Boolean {
        var k = evt.getKey();
        if (k == WatchUi.KEY_DOWN || k == WatchUi.KEY_ENTER) {
            mView.step(1);
            return true;
        }
        if (k == WatchUi.KEY_UP) {
            mView.step(-1);
            return true;
        }
        return false;
    }
}

class FontSheetView extends WatchUi.View {
    const PAGES = 5;
    var mPage as Number = 0;
    var mLogged as Boolean = false;
    var mTimer as Timer.Timer? = null;

    function initialize() {
        View.initialize();
    }

    function onShow() as Void {
        if (FontSheetMode.AUTO_MS > 0 && mTimer == null) {
            mTimer = new Timer.Timer();
            mTimer.start(method(:onAutoTick), FontSheetMode.AUTO_MS, true);
        }
    }

    function onHide() as Void {
        if (mTimer != null) {
            mTimer.stop();
            mTimer = null;
        }
    }

    function onAutoTick() as Void {
        if (mPage + 1 < PAGES) {
            step(1);
        } else if (mTimer != null) {
            mTimer.stop();
            mTimer = null;
        }
    }

    function step(delta as Number) as Void {
        mPage = (mPage + delta + PAGES) % PAGES;
        WatchUi.requestUpdate();
    }

    function logMetrics(dc as Graphics.Dc) as Void {
        var fonts = [
            Graphics.FONT_XTINY,
            Graphics.FONT_TINY,
            Graphics.FONT_SMALL,
            Graphics.FONT_MEDIUM,
            Graphics.FONT_LARGE,
            Graphics.FONT_NUMBER_MILD,
            Graphics.FONT_NUMBER_MEDIUM,
            Graphics.FONT_NUMBER_HOT,
            Graphics.FONT_NUMBER_THAI_HOT,
            Graphics.FONT_SYSTEM_XTINY,
            Graphics.FONT_SYSTEM_TINY,
            Graphics.FONT_SYSTEM_SMALL,
            Graphics.FONT_SYSTEM_MEDIUM,
            Graphics.FONT_SYSTEM_LARGE,
            Graphics.FONT_SYSTEM_NUMBER_MILD,
            Graphics.FONT_SYSTEM_NUMBER_MEDIUM,
            Graphics.FONT_SYSTEM_NUMBER_HOT,
            Graphics.FONT_SYSTEM_NUMBER_THAI_HOT,
            Graphics.FONT_GLANCE,
            Graphics.FONT_GLANCE_NUMBER
        ];
        var names = [
            "XTINY", "TINY", "SMALL", "MEDIUM", "LARGE",
            "NUM_MILD", "NUM_MED", "NUM_HOT", "NUM_THAI",
            "SYS_XTINY", "SYS_TINY", "SYS_SMALL", "SYS_MEDIUM", "SYS_LARGE",
            "SYS_NUM_MILD", "SYS_NUM_MED", "SYS_NUM_HOT", "SYS_NUM_THAI",
            "GLANCE", "GLANCE_NUM"
        ];
        var samples = ["0123456789", "AaBbGgJjQqYy 0123!", "+-./:%#", "Top\nBot"];
        for (var i = 0; i < fonts.size(); i++) {
            var f = fonts[i];
            var h = Graphics.getFontHeight(f);
            var dh = dc.getFontHeight(f);
            var asc = Graphics.getFontAscent(f);
            var desc = Graphics.getFontDescent(f);
            var w0 = dc.getTextWidthInPixels(samples[0], f);
            var w1 = dc.getTextWidthInPixels(samples[1], f);
            var w2 = dc.getTextWidthInPixels(samples[2], f);
            var d3 = dc.getTextDimensions(samples[3], f);
            System.println("FONT " + names[i] + " h=" + h + "/" + dh + " asc=" + asc + " desc=" + desc + " w=" + w0 + "," + w1 + "," + w2 + " dim=" + d3[0] + "x" + d3[1]);
        }
        System.println("METRICS DONE");
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        if (!mLogged) {
            mLogged = true;
            logMetrics(dc);
        }
        var w = dc.getWidth();
        var h = dc.getHeight();
        var cx = w / 2;

        if (mPage == 0) {
            drawPage0(dc, w, h, cx);
        } else if (mPage == 1) {
            drawPage1(dc, w, h, cx);
        } else if (mPage == 2) {
            drawPage2(dc, w, h, cx);
        } else if (mPage == 3) {
            drawPage3(dc, w, h, cx);
        } else {
            drawPage4(dc, w, h, cx);
        }
        System.println("PAGE " + mPage);
    }

    function drawPage0(dc as Graphics.Dc, w as Number, h as Number, cx as Number) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();

        var y = (h * 6) / 100;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.drawText(cx, y, Graphics.FONT_XTINY, "XTINY AaBbGgJj 0123!+-", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_XTINY) + 2;

        dc.setColor(Graphics.COLOR_YELLOW, Graphics.COLOR_DK_GRAY);
        dc.drawText(cx, y, Graphics.FONT_TINY, "TINY QqYy +-./:%#()", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_TINY) + 2;

        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLUE);
        dc.drawText(cx, y, Graphics.FONT_SMALL, "SMALL Mix 42:59 ?", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_SMALL) + 2;

        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_WHITE);
        dc.drawText(cx, y, Graphics.FONT_MEDIUM, "MED AaGg 789!", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_MEDIUM) + 2;

        dc.setColor(Graphics.COLOR_DK_BLUE, Graphics.COLOR_DK_BLUE);
        dc.fillRectangle(0, y, w, dc.getFontHeight(Graphics.FONT_LARGE) + 2);
        dc.setColor(Graphics.COLOR_GREEN, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y, Graphics.FONT_LARGE, "LRG Qy 100%", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_LARGE) + 3;

        dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y, Graphics.FONT_GLANCE, "GLANCE AaBb 09+-", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_GLANCE) + 2;

        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y, Graphics.FONT_SYSTEM_SMALL, "SYS_SMALL 0123!", Graphics.TEXT_JUSTIFY_CENTER);
    }

    function drawPage1(dc as Graphics.Dc, w as Number, h as Number, cx as Number) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();

        var y = (h * 6) / 100;
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_BLACK);
        dc.drawText(cx, y, Graphics.FONT_GLANCE_NUMBER, "0123456789", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_GLANCE_NUMBER) + 4;

        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_DK_BLUE);
        dc.drawText(cx, y, Graphics.FONT_NUMBER_MILD, "12:34 +-./%", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_NUMBER_MILD) + 4;

        dc.setColor(Graphics.COLOR_YELLOW, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y, Graphics.FONT_NUMBER_MEDIUM, "56.78#%", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_NUMBER_MEDIUM) + 4;

        dc.setColor(Graphics.COLOR_GREEN, Graphics.COLOR_DK_RED);
        dc.drawText(cx, y, Graphics.FONT_SYSTEM_NUMBER_MILD, "90:42", Graphics.TEXT_JUSTIFY_CENTER);
    }

    function drawPage4(dc as Graphics.Dc, w as Number, h as Number, cx as Number) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();

        var y = (h * 4) / 100;
        var barH = dc.getFontHeight(Graphics.FONT_NUMBER_HOT);
        dc.setColor(Graphics.COLOR_DK_RED, Graphics.COLOR_DK_RED);
        dc.fillRectangle(0, y, w, barH);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y, Graphics.FONT_NUMBER_HOT, "90:42", Graphics.TEXT_JUSTIFY_CENTER);
        y += barH + 4;

        dc.setColor(Graphics.COLOR_GREEN, Graphics.COLOR_DK_BLUE);
        dc.drawText(cx, y, Graphics.FONT_NUMBER_THAI_HOT, "18.5", Graphics.TEXT_JUSTIFY_CENTER);
    }

    function drawPage2(dc as Graphics.Dc, w as Number, h as Number, cx as Number) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();

        var xL = (w * 18) / 100;
        var xR = (w * 82) / 100;
        var ys = [
            (h * 16) / 100,
            (h * 34) / 100,
            (h * 52) / 100,
            (h * 70) / 100,
            (h * 84) / 100
        ];

        dc.setColor(Graphics.COLOR_DK_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawLine(cx, 0, cx, h);
        dc.drawLine(xL, 0, xL, h);
        dc.drawLine(xR, 0, xR, h);
        for (var i = 0; i < ys.size(); i++) {
            dc.drawLine(0, ys[i], w, ys[i]);
        }

        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_DK_BLUE);
        dc.drawText(xL, ys[0], Graphics.FONT_SMALL, "Left", Graphics.TEXT_JUSTIFY_LEFT);
        dc.drawText(xR, ys[0], Graphics.FONT_SMALL, "Right", Graphics.TEXT_JUSTIFY_RIGHT);

        dc.setColor(Graphics.COLOR_YELLOW, Graphics.COLOR_DK_GREEN);
        dc.drawText(cx, ys[1], Graphics.FONT_MEDIUM, "Center", Graphics.TEXT_JUSTIFY_CENTER);

        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_DK_RED);
        dc.drawText(xL, ys[2], Graphics.FONT_SMALL, "L+VC", Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.drawText(xR, ys[2], Graphics.FONT_SMALL, "R+VC", Graphics.TEXT_JUSTIFY_RIGHT | Graphics.TEXT_JUSTIFY_VCENTER);

        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_LT_GRAY);
        dc.drawText(cx, ys[3], Graphics.FONT_LARGE, "C+VC", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);

        dc.setColor(Graphics.COLOR_GREEN, Graphics.COLOR_TRANSPARENT);
        dc.drawText(xL + 20, ys[4], Graphics.FONT_XTINY, "Line1\nLine2", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_DK_BLUE);
        dc.drawText(xR - 20, ys[4], Graphics.FONT_XTINY, "Wider\nTwo", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    function drawPage3(dc as Graphics.Dc, w as Number, h as Number, cx as Number) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_DK_GRAY);
        dc.clear();

        // Striped background to check transparent-bg blending across colours.
        var stripes = [Graphics.COLOR_BLACK, Graphics.COLOR_DK_BLUE, Graphics.COLOR_DK_RED, Graphics.COLOR_DK_GREEN, Graphics.COLOR_BLUE, Graphics.COLOR_WHITE];
        var sw = w / stripes.size();
        for (var i = 0; i < stripes.size(); i++) {
            dc.setColor(stripes[i], stripes[i]);
            dc.fillRectangle(i * sw, (h * 12) / 100, sw, (h * 24) / 100);
        }
        dc.setColor(Graphics.COLOR_YELLOW, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, (h * 15) / 100, Graphics.FONT_MEDIUM, "Blend AaBb 0123", Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, (h * 25) / 100, Graphics.FONT_SMALL, "Transparent BG!", Graphics.TEXT_JUSTIFY_CENTER);

        // Long string clipping at screen edges.
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.drawText(cx, (h * 42) / 100, Graphics.FONT_MEDIUM, "ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789abcdefghijklmnopqrstuvwxyz", Graphics.TEXT_JUSTIFY_CENTER);

        // Explicit dc.setClip box clipping left, right, top and bottom.
        var bx = (w * 20) / 100;
        var by = (h * 56) / 100;
        var bw = (w * 60) / 100;
        var bh = (h * 18) / 100;
        dc.setColor(Graphics.COLOR_PURPLE, Graphics.COLOR_PURPLE);
        dc.fillRectangle(bx, by, bw, bh);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawRectangle(bx - 1, by - 1, bw + 2, bh + 2);
        dc.setClip(bx, by, bw, bh);
        dc.setColor(Graphics.COLOR_YELLOW, Graphics.COLOR_TRANSPARENT);
        dc.drawText(bx - 10, by - 6, Graphics.FONT_LARGE, "CLIPPED LONG TEXT 0123456789", Graphics.TEXT_JUSTIFY_LEFT);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLUE);
        dc.drawText(cx, by + bh - 12, Graphics.FONT_MEDIUM, "BOTTOM CLIP 9876", Graphics.TEXT_JUSTIFY_CENTER);
        dc.clearClip();

        // Missing glyph check (letter in number font, high unicode in text font).
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.drawText(cx, (h * 78) / 100, Graphics.FONT_NUMBER_MILD, "1A2", Graphics.TEXT_JUSTIFY_CENTER);
    }
}
