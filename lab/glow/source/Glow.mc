import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

const BLACK = 0x000000;
const WHITE = 0xFFFFFF;
const DIM_TEXT = 0x606060;
const STEP_MS = 1600;
const TICK_MS = 50;
const FULL_SCREEN = 100;
const DISC_OF_RADIUS = 0.2;
const GAP_OF_RADIUS = 0.34;

typedef DiscGrey as Number;
typedef SurroundColour as Number;
typedef LitPercent as Number;
typedef FilmStep as [String, DiscGrey, SurroundColour, LitPercent];

// Attention.backlight can't hold a burn-in protected screen on for much over a minute, so the whole film has to be shorter.
const STEPS = [
    ["black", 0, BLACK, 0],
    ["grey255", 255, BLACK, 0],
    ["grey224", 224, BLACK, 0],
    ["grey192", 192, BLACK, 0],
    ["grey160", 160, BLACK, 0],
    ["grey128", 128, BLACK, 0],
    ["grey96", 96, BLACK, 0],
    ["grey64", 64, BLACK, 0],
    ["alone", 255, BLACK, 0],
    ["white10", 255, WHITE, 10],
    ["alone", 255, BLACK, 0],
    ["white25", 255, WHITE, 25],
    ["alone", 255, BLACK, 0],
    ["white50", 255, WHITE, 50],
    ["alone", 255, BLACK, 0],
    ["white100", 255, WHITE, FULL_SCREEN],
    ["alone", 255, BLACK, 0],
    ["red100", 255, 0xFF0000, FULL_SCREEN],
    ["alone", 255, BLACK, 0],
    ["green100", 255, 0x00FF00, FULL_SCREEN],
    ["alone", 255, BLACK, 0],
    ["blue100", 255, 0x0000FF, FULL_SCREEN],
    ["alone", 255, BLACK, 0]
] as Array<FilmStep>;

enum { SMALL_WHITE, FULL_WHITE, SMALL_GREEN, SOFT_GREEN, COLOURS, WHITE_RINGS, GREEN_RINGS, GREYS, LOOK_PAGES }
enum { HOME = -1, FILMING = -2, FILMED = -3 }

class GlowApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var view = new GlowView();
        return [view, new GlowDelegate(view)];
    }
}

class GlowView extends WatchUi.View {
    private var mPage as Number = HOME;
    private var mTimer as Timer.Timer = new Timer.Timer();
    private var mStep as Number = 0;
    private var mLoggedStep as Number = -1;
    private var mStartedAt as Number = 0;

    function initialize() { View.initialize(); }

    function isFilming() as Boolean { return mPage == FILMING; }

    function startFilm() as Void {
        mPage = FILMING;
        mStep = 0;
        mLoggedStep = -1;
        mStartedAt = System.getTimer();
        keepLit();
        mTimer.start(method(:tick), TICK_MS, true);
        WatchUi.requestUpdate();
    }

    function stopFilm(next as Number) as Void {
        mTimer.stop();
        mPage = next;
        WatchUi.requestUpdate();
    }

    function turnPage(by as Number) as Void {
        mPage = mPage < 0 ? (by > 0 ? 0 : LOOK_PAGES - 1) : (mPage + by + LOOK_PAGES) % LOOK_PAGES;
        WatchUi.requestUpdate();
    }

    function onHide() as Void {
        if (isFilming()) { stopFilm(HOME); }
    }

    function tick() as Void {
        var step = (System.getTimer() - mStartedAt) / STEP_MS;
        if (step == mStep) { return; }
        mStep = step;
        if (step >= STEPS.size()) {
            System.println("#G done t=" + (System.getTimer() - mStartedAt));
            stopFilm(FILMED);
            return;
        }
        keepLit();
        WatchUi.requestUpdate();
    }

    private function keepLit() as Void {
        if (Attention has :backlight) {
            try { Attention.backlight(true); } catch (e) { System.println("#G backlight " + e.getErrorMessage()); }
        }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(BLACK, BLACK);
        dc.clear();
        dc.setAntiAlias(true);
        if (mPage == FILMING) {
            drawStep(dc);
        } else if (mPage == HOME) {
            drawLines(dc, "MJ Glow", "START: film run\nUP / DOWN: look");
        } else if (mPage == FILMED) {
            drawLines(dc, "done", "Stop filming\nSTART: again");
        } else {
            drawLook(dc);
        }
    }

    private function drawLines(dc as Graphics.Dc, title as String, body as String) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        dc.setColor(DIM_TEXT, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, cy - dc.getFontHeight(Graphics.FONT_MEDIUM), Graphics.FONT_MEDIUM, title, Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(cx, cy, Graphics.FONT_XTINY, body, Graphics.TEXT_JUSTIFY_CENTER);
    }

    private function halfScreen(dc as Graphics.Dc) as Float {
        var w = dc.getWidth();
        var h = dc.getHeight();
        return (w < h ? w : h) / 2.0;
    }

    private function drawStep(dc as Graphics.Dc) as Void {
        var step = STEPS[mStep];
        var half = halfScreen(dc);
        var disc = half * DISC_OF_RADIUS;
        var gap = half * GAP_OF_RADIUS;
        var round = System.getDeviceSettings().screenShape == System.SCREEN_SHAPE_ROUND;
        var screenArea = round ? Math.PI * half * half : 1.0 * dc.getWidth() * dc.getHeight();
        var discArea = Math.PI * disc * disc;
        var gapArea = Math.PI * gap * gap;
        var surroundArea = 0.0;
        if (step[3] == FULL_SCREEN) {
            dc.setColor(step[2], step[2]);
            dc.clear();
            surroundArea = screenArea - gapArea;
        } else if (step[3] > 0) {
            surroundArea = screenArea * step[3] / 100.0 - discArea;
            fillDisc(dc, step[2], Math.sqrt((surroundArea + gapArea) / Math.PI));
        }
        if (step[3] > 0) { fillDisc(dc, BLACK, gap); }
        fillDisc(dc, grey(step[1]), disc);
        if (mLoggedStep == mStep) { return; }
        if (mStep == 0) {
            System.println("#G begin w=" + dc.getWidth() + " h=" + dc.getHeight() + " stepMs=" + STEP_MS + " gap=" + (GAP_OF_RADIUS / DISC_OF_RADIUS).format("%.2f"));
        }
        mLoggedStep = mStep;
        System.println("#G step " + step[0] + " t=" + (System.getTimer() - mStartedAt) + " disc=" + step[1] + " discPct=" + (100 * discArea / screenArea).format("%.1f")
            + " around=" + step[2].format("%06X") + " aroundPct=" + (100 * surroundArea / screenArea).format("%.1f"));
    }

    private function grey(level as Number) as Number { return level * 0x010101; }

    private function fillDisc(dc as Graphics.Dc, colour as Number, radius as Numeric) as Void {
        fillDiscAt(dc, colour, dc.getWidth() / 2, dc.getHeight() / 2, radius);
    }

    private function fillDiscAt(dc as Graphics.Dc, colour as Number, x as Numeric, y as Numeric, radius as Numeric) as Void {
        dc.setColor(colour, colour);
        dc.fillCircle(x, y, radius);
    }

    private function drawRow(dc as Graphics.Dc, colours as Array<Number>, y as Numeric) as Void {
        var pitch = halfScreen(dc) * 0.45;
        var left = dc.getWidth() / 2 - pitch * (colours.size() - 1) / 2;
        for (var i = 0; i < colours.size(); i++) { fillDiscAt(dc, colours[i], left + i * pitch, y, pitch * 0.36); }
    }

    private function drawRings(dc as Graphics.Dc, red as Number, green as Number, blue as Number) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var half = halfScreen(dc);
        var radius = half * DISC_OF_RADIUS;
        var plainX = cx - half * 0.45;
        var glowX = cx + half * 0.45;
        var core = (red << 16) | (green << 8) | blue;
        var rings = 12;
        for (var i = 0; i < rings; i++) {
            var strength = 0.35 * (i + 1) * (i + 1) / (rings * rings);
            var colour = ((red * strength).toNumber() << 16) | ((green * strength).toNumber() << 8) | (blue * strength).toNumber();
            fillDiscAt(dc, colour, glowX, cy, radius * (2.0 - 1.0 * i / rings));
        }
        fillDiscAt(dc, core, plainX, cy, radius);
        fillDiscAt(dc, core, glowX, cy, radius);
    }

    private function drawLook(dc as Graphics.Dc) as Void {
        var cy = dc.getHeight() / 2;
        var row = halfScreen(dc) * 0.25;
        switch (mPage) {
            case SMALL_WHITE: fillDisc(dc, WHITE, halfScreen(dc) * DISC_OF_RADIUS); break;
            case FULL_WHITE:
                dc.setColor(WHITE, WHITE);
                dc.clear();
                break;
            case SMALL_GREEN: fillDisc(dc, 0x00FF00, halfScreen(dc) * DISC_OF_RADIUS); break;
            case SOFT_GREEN: fillDisc(dc, 0x30C050, halfScreen(dc) * DISC_OF_RADIUS); break;
            case COLOURS:
                drawRow(dc, [0xFF0000, 0x00FF00, 0x0000FF], cy - row);
                drawRow(dc, [0x00FFFF, 0xFF00FF, 0xFFFF00], cy + row);
                break;
            case WHITE_RINGS: drawRings(dc, 255, 255, 255); break;
            case GREEN_RINGS: drawRings(dc, 0, 255, 0); break;
            case GREYS: drawRow(dc, [grey(255), grey(192), grey(128), grey(64)], cy); break;
        }
    }
}

class GlowDelegate extends WatchUi.BehaviorDelegate {
    private var mView as GlowView;

    function initialize(view as GlowView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onSelect() as Boolean {
        if (!mView.isFilming()) { mView.startFilm(); }
        return true;
    }

    function onNextPage() as Boolean { return turn(1); }
    function onPreviousPage() as Boolean { return turn(-1); }

    private function turn(by as Number) as Boolean {
        if (!mView.isFilming()) { mView.turnPage(by); }
        return true;
    }

    function onBack() as Boolean {
        if (!mView.isFilming()) { return false; }
        mView.stopFilm(HOME);
        return true;
    }
}
