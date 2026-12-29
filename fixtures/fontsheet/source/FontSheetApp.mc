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
    // Every face named in the device files of Garmin's SDK 9.3, with letters it is made for.
    const FACES = [
        ["RobotoRegular", "Seam 4é"], ["RobotoMedium", "Seam 4é"], ["RobotoItalic", "Seam 4é"],
        ["RobotoCondensedRegular", "Seam 4é"], ["RobotoCondensedBold", "Seam 4é"], ["RobotoCondensedRegularItalic", "Seam 4é"],
        ["BionicMedium", "Seam 4é"], ["BionicSemiBold", "Seam 4é"], ["BionicSemibold", "Seam 4é"], ["BionicBold", "Seam 4é"],
        ["PridiRegular", "Seam 4é"], ["PridiRegularGarmin", "Seam 4é"], ["PridiSemiBoldGarmin", "Seam 4é"],
        ["Swiss721Regular", "Seam 4é"], ["Swiss721Bold", "Seam 4é"], ["YantramanavRegular", "Seam 4é"],
        ["NotoSansSCMedium", "中文 4e"], ["KosugiRegular", "あ漢 4e"], ["NanumGothicRegular", "한글 4e"],
        ["NanumGothicBold", "한글 4e"], ["NanumGothicExtraBold", "한글 4e"],
        ["NotoNaskhArabicRegular", "سلام 4e"], ["NotoNaskhArabicBold", "سلام 4e"], ["SakkalMajallaRoman", "سلام 4e"], ["SakkalMajallaBold", "سلام 4e"],
        ["NotoSansHebrewRegular", "שלום 4e"], ["NotoSansHebrewBold", "שלום 4e"], ["NotoSansArmenianRegular", "Բարև 4e"], ["NotoSansArmenianBold", "Բարև 4e"]
    ];
    // Not faces: whether a name has to be spelled as the watch spells it.
    const MISSPELLED = ["robotocondensedbold", "RobotoCondensed-Bold", "RobotoCondensed-Bold.ttf", "Roboto", "NoSuchFace"];

    var mFaces as Array<Array> = [] as Array<Array>;
    var mPages as Number = 6;
    var mPage as Number = 0;
    var mLogged as Boolean = false;
    var mTimer as Timer.Timer? = null;

    function initialize() {
        View.initialize();
        if (!(Graphics has :getVectorFont)) { return; }
        var size = System.getDeviceSettings().screenHeight * 8 / 100;
        for (var i = 0; i < FACES.size(); i++) {
            var font = Graphics.getVectorFont({:face => FACES[i][0], :size => size});
            if (font != null) { mFaces.add([font, FACES[i][0], FACES[i][1]]); }
        }
        if (mFaces.size() > 0) { mPages = 8; }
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
        if (mPage + 1 < mPages) {
            step(1);
        } else if (mTimer != null) {
            mTimer.stop();
            mTimer = null;
        }
    }

    function step(delta as Number) as Void {
        mPage += delta;
        if (mPage < 0) { mPage = 0; }
        if (mPage == mPages) {
            System.println("ALL DONE");
            System.exit();
        }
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
        ] as Array<Graphics.FontType>;
        var names = [
            "XTINY", "TINY", "SMALL", "MEDIUM", "LARGE",
            "NUM_MILD", "NUM_MED", "NUM_HOT", "NUM_THAI",
            "SYS_XTINY", "SYS_TINY", "SYS_SMALL", "SYS_MEDIUM", "SYS_LARGE",
            "SYS_NUM_MILD", "SYS_NUM_MED", "SYS_NUM_HOT", "SYS_NUM_THAI",
            "GLANCE", "GLANCE_NUM"
        ];
        if (Graphics has :FONT_AUX1) {
            fonts.addAll([Graphics.FONT_AUX1, Graphics.FONT_AUX2]);
            names.addAll(["AUX1", "AUX2"]);
        }
        for (var i = 0; i < mFaces.size(); i++) {
            fonts.add(mFaces[i][0]);
            names.add(mFaces[i][1]);
        }
        var sized = vectors();
        for (var i = 0; i < sized.size(); i++) {
            fonts.add(sized[i][0]);
            names.add(sized[i][1]);
        }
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
        if (Graphics has :getVectorFont) {
            for (var i = 0; i < MISSPELLED.size(); i++) {
                System.println("FONT " + MISSPELLED[i] + (Graphics.getVectorFont({:face => MISSPELLED[i], :size => 40}) == null ? " none" : " found"));
            }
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
        } else if (mPage == 4) {
            drawPage4(dc, w, h, cx);
        } else if (mPage == 5) {
            accents(dc, h, cx);
        } else if (mPage == 6) {
            faces(dc, h, cx);
        } else {
            sizes(dc, h, cx);
        }
        // Which page a screenshot shows: src/lab/edges.ts reads these marks.
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_GREEN);
        dc.setClip(cx - mPages * 4 - 2, 6, mPages * 8 + 4, 13);
        dc.clear();
        for (var i = 0; i <= mPage; i++) { dc.fillRectangle(cx - mPages * 4 + i * 8, 14, 4, 4); }
        dc.clearClip();
        System.println("PAGE " + mPage);
    }

    function say(dc as Graphics.Dc, x as Number, y as Number, font as Graphics.FontType, text as String, just as Number) as Void {
        dc.drawText(x, y, font, text, just as Graphics.TextJustification);
        var size = dc.getTextDimensions(text, font);
        var left = x;
        if ((just & 3) == Graphics.TEXT_JUSTIFY_CENTER) { left -= size[0] / 2; }
        if ((just & 3) == Graphics.TEXT_JUSTIFY_RIGHT) { left -= size[0]; }
        var top = just & Graphics.TEXT_JUSTIFY_VCENTER ? y - size[1] / 2 : y;
        System.println("T " + (mPage + 1) + " " + left + " " + top + " " + size[0] + " " + size[1] + " " + text);
    }

    // Letters with marks above, below and through them, in every font that has letters.
    function accents(dc as Graphics.Dc, h as Number, cx as Number) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var rows = [
            [Graphics.FONT_XTINY, "ÀÉÎÕÜ çñøåß"],
            [Graphics.FONT_TINY, "ŠŽŁŐŮ ğıęț"],
            [Graphics.FONT_SMALL, "ÅÇÑØß éàôü"],
            [Graphics.FONT_MEDIUM, "ÄÖÉ ąčďřů"],
            [Graphics.FONT_LARGE, "Éâçî ñöúý"],
            [Graphics.FONT_GLANCE, "ÆŒÞÐ æœþð"]
        ];
        if (Graphics has :FONT_AUX1) { rows.addAll([[Graphics.FONT_AUX1, "Ēģķ ļņžå"], [Graphics.FONT_AUX2, "İŞĞ şőű"]]); }
        var y = h * 6 / 100;
        for (var i = 0; i < rows.size(); i++) {
            var font = rows[i][0] as Graphics.FontType;
            say(dc, cx, y, font, rows[i][1] as String, Graphics.TEXT_JUSTIFY_CENTER);
            y += dc.getFontHeight(font);
        }
    }

    // One face alone at the top and at the bottom, where the screen is narrow, and two to a row between.
    function faces(dc as Graphics.Dc, h as Number, cx as Number) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var y = h * 6 / 100;
        for (var i = 0; i < mFaces.size(); i++) {
            var font = mFaces[i][0] as Graphics.VectorFont;
            var isAlone = i == 0 || (i == mFaces.size() - 1 && i % 2 == 1);
            if (isAlone) {
                say(dc, cx, y, font, mFaces[i][2] as String, Graphics.TEXT_JUSTIFY_CENTER);
            } else if (i % 2 == 1) {
                say(dc, cx - 10, y, font, mFaces[i][2] as String, Graphics.TEXT_JUSTIFY_RIGHT);
                continue;
            } else {
                say(dc, cx + 10, y, font, mFaces[i][2] as String, Graphics.TEXT_JUSTIFY_LEFT);
            }
            y += h * 9 / 100;
        }
    }

    function vectors() as Array<Array> {
        var found = [] as Array<Array>;
        if (mFaces.size() == 0) { return found; }
        var h = System.getDeviceSettings().screenHeight;
        var shares = [3.0, 4.3, 6.1, 9.0, 13.0, 21.0];
        for (var i = 0; i < shares.size(); i++) {
            var face = (i % 2 == 0 ? ["RobotoCondensedBold", "RobotoRegular"] : ["RobotoRegular", "RobotoCondensedBold"]) as Array<String>;
            var size = h * shares[i] / 100;
            var font = Graphics.getVectorFont({:face => face, :size => size});
            if (font != null) { found.add([font, "size" + size.format("%.2f")]); }
        }
        if (Graphics has :VectorFont) {
            var scales = [0.8, 1.3];
            for (var i = 0; i < scales.size(); i++) {
                var font = Graphics.getVectorFont({:font => Graphics.FONT_SMALL, :scale => scales[i]});
                if (font != null) { found.add([font, "scale" + scales[i].format("%.1f")]); }
            }
        }
        return found;
    }

    function sizes(dc as Graphics.Dc, h as Number, cx as Number) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var y = h * 6 / 100;
        var fonts = vectors();
        for (var i = 0; i < fonts.size(); i++) {
            var font = fonts[i][0] as Graphics.VectorFont;
            // The biggest text is drawn smoothed, the rest as it comes.
            dc.setAntiAlias(i == 5);
            say(dc, cx, y, font, i == 5 ? "Ség4" : "Seam 40é", Graphics.TEXT_JUSTIFY_CENTER);
            y += dc.getFontHeight(font);
        }
        dc.setAntiAlias(false);
    }

    function drawPage0(dc as Graphics.Dc, w as Number, h as Number, cx as Number) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();

        var y = (h * 6) / 100;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        say(dc, cx, y, Graphics.FONT_XTINY, "XTINY AaBbGgJj 0123!+-", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_XTINY) + 2;

        dc.setColor(Graphics.COLOR_YELLOW, Graphics.COLOR_DK_GRAY);
        say(dc, cx, y, Graphics.FONT_TINY, "TINY QqYy +-./:%#()", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_TINY) + 2;

        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLUE);
        say(dc, cx, y, Graphics.FONT_SMALL, "SMALL Mix 42:59 ?", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_SMALL) + 2;

        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_WHITE);
        say(dc, cx, y, Graphics.FONT_MEDIUM, "MED AaGg 789!", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_MEDIUM) + 2;

        dc.setColor(Graphics.COLOR_DK_BLUE, Graphics.COLOR_DK_BLUE);
        dc.fillRectangle(0, y, w, dc.getFontHeight(Graphics.FONT_LARGE) + 2);
        dc.setColor(Graphics.COLOR_GREEN, Graphics.COLOR_TRANSPARENT);
        say(dc, cx, y, Graphics.FONT_LARGE, "LRG Qy 100%", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_LARGE) + 3;

        dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
        say(dc, cx, y, Graphics.FONT_GLANCE, "GLANCE AaBb 09+-", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_GLANCE) + 2;

        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        say(dc, cx, y, Graphics.FONT_SYSTEM_SMALL, "SYS_SMALL 0123!", Graphics.TEXT_JUSTIFY_CENTER);
    }

    function drawPage1(dc as Graphics.Dc, w as Number, h as Number, cx as Number) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();

        var y = (h * 6) / 100;
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_BLACK);
        say(dc, cx, y, Graphics.FONT_GLANCE_NUMBER, "0123456789", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_GLANCE_NUMBER) + 4;

        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_DK_BLUE);
        say(dc, cx, y, Graphics.FONT_NUMBER_MILD, "12:34 +-./%", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_NUMBER_MILD) + 4;

        dc.setColor(Graphics.COLOR_YELLOW, Graphics.COLOR_TRANSPARENT);
        say(dc, cx, y, Graphics.FONT_NUMBER_MEDIUM, "56.78#%", Graphics.TEXT_JUSTIFY_CENTER);
        y += dc.getFontHeight(Graphics.FONT_NUMBER_MEDIUM) + 4;

        dc.setColor(Graphics.COLOR_GREEN, Graphics.COLOR_DK_RED);
        say(dc, cx, y, Graphics.FONT_SYSTEM_NUMBER_MILD, "90:42", Graphics.TEXT_JUSTIFY_CENTER);
    }

    function drawPage4(dc as Graphics.Dc, w as Number, h as Number, cx as Number) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();

        var y = (h * 4) / 100;
        var barH = dc.getFontHeight(Graphics.FONT_NUMBER_HOT);
        dc.setColor(Graphics.COLOR_DK_RED, Graphics.COLOR_DK_RED);
        dc.fillRectangle(0, y, w, barH);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        say(dc, cx, y, Graphics.FONT_NUMBER_HOT, "90:42", Graphics.TEXT_JUSTIFY_CENTER);
        y += barH + 4;

        dc.setColor(Graphics.COLOR_GREEN, Graphics.COLOR_DK_BLUE);
        say(dc, cx, y, Graphics.FONT_NUMBER_THAI_HOT, "18.5", Graphics.TEXT_JUSTIFY_CENTER);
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
        say(dc, xL, ys[0], Graphics.FONT_SMALL, "Left", Graphics.TEXT_JUSTIFY_LEFT);
        say(dc, xR, ys[0], Graphics.FONT_SMALL, "Right", Graphics.TEXT_JUSTIFY_RIGHT);

        dc.setColor(Graphics.COLOR_YELLOW, Graphics.COLOR_DK_GREEN);
        say(dc, cx, ys[1], Graphics.FONT_MEDIUM, "Center", Graphics.TEXT_JUSTIFY_CENTER);

        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_DK_RED);
        say(dc, xL, ys[2], Graphics.FONT_SMALL, "L+VC", Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        say(dc, xR, ys[2], Graphics.FONT_SMALL, "R+VC", Graphics.TEXT_JUSTIFY_RIGHT | Graphics.TEXT_JUSTIFY_VCENTER);

        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_LT_GRAY);
        say(dc, cx, ys[3], Graphics.FONT_LARGE, "C+VC", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);

        dc.setColor(Graphics.COLOR_GREEN, Graphics.COLOR_TRANSPARENT);
        say(dc, xL + 20, ys[4], Graphics.FONT_XTINY, "Line1\nLine2", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_DK_BLUE);
        say(dc, xR - 20, ys[4], Graphics.FONT_XTINY, "Wider\nTwo", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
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
        say(dc, cx, (h * 15) / 100, Graphics.FONT_MEDIUM, "Blend AaBb 0123", Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
        say(dc, cx, (h * 25) / 100, Graphics.FONT_SMALL, "Transparent BG!", Graphics.TEXT_JUSTIFY_CENTER);

        // Long string clipping at screen edges.
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        say(dc, cx, (h * 42) / 100, Graphics.FONT_MEDIUM, "ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789abcdefghijklmnopqrstuvwxyz", Graphics.TEXT_JUSTIFY_CENTER);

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
        say(dc, bx - 10, by - 6, Graphics.FONT_LARGE, "CLIPPED LONG TEXT 0123456789", Graphics.TEXT_JUSTIFY_LEFT);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLUE);
        say(dc, cx, by + bh - 12, Graphics.FONT_MEDIUM, "BOTTOM CLIP 9876", Graphics.TEXT_JUSTIFY_CENTER);
        dc.clearClip();

        // Missing glyph check (letter in number font, high unicode in text font).
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        say(dc, cx, (h * 78) / 100, Graphics.FONT_NUMBER_MILD, "1A2", Graphics.TEXT_JUSTIFY_CENTER);
    }
}
