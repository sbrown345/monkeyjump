import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// MJ Drag: what a finger on the screen costs the frames of a busy app. Each
// block (delegate, frame load, loop) runs every finger in TOUCHES. A loop
// either calls requestUpdate from onUpdate or from a Timer of LOOP_MS.
// Lines start "#D".
const HANDLERS = ["none", "inputFull"];
const LOADS = ["clear", "heavy", "native", "long", "longNative"];
const LOAD_WORK = [0, 900, 0, 4600, 0];
const LOAD_TRIANGLES = [0, 12, 0, 12, 0];
const LOAD_NATIVE = [0, 0, 6, 0, 19];
const LOOPS = ["ru", "t50", "t100"];
const LOOP_MS = [0, 50, 100];
const BLOCKS = [
    [1, 1, 0], [0, 1, 0], [1, 3, 0], [1, 2, 0], [1, 4, 0], [1, 0, 0],
    [1, 1, 2], [1, 2, 2], [1, 3, 2], [1, 0, 2],
    [1, 1, 1], [1, 2, 1], [1, 0, 1]
];
const TOUCHES = ["off", "fast", "wiggle", "steer", "still"];
const PROMPTS = ["HANDS OFF", "FAST CIRCLES", "WIGGLE", "STEER", "HOLD STILL"];
const HINTS = ["lift your finger", "big circles, 2 a second", "short quick left-right", "slow left-right sweeps", "rest a finger, don't move"];
const TOUCH_MS = [3000, 5000, 5000, 5000, 3000];
const SETTLE_MS = 700;
const INTRO_MS = 8000;
const DRAW_N = 12;

var gRun as DragRun = new DragRun();

class DragRun {
    var block as Number = 0;
    var touch as Number = 0;
    var phaseAt as Number = -1;
    var frames as Number = 0;
    var sumMs as Number = 0;
    var sumWork as Number = 0;
    var intervals as Array<Number> = [];
    var events as Number = 0;
    var evMs as Number = 0;
    var lastFrame as Number = 0;
    var done as Boolean = false;
    var sink as Number = 0;
    var steer as Float = 0.0;
    var cx as Number = 0;
    var cy as Number = 0;

    function initialize() {}

    function handler() as Number { return BLOCKS[block][0]; }
    function load() as Number { return BLOCKS[block][1]; }
    function loop() as Number { return BLOCKS[block][2]; }

    function recording(now as Number) as Boolean {
        return !done && phaseAt >= 0 && now - phaseAt >= SETTLE_MS;
    }

    function ids() as String {
        return "h=" + HANDLERS[handler()] + " l=" + LOADS[load()] + " lp=" + LOOPS[loop()] + " t=" + TOUCHES[touch];
    }

    function begin(now as Number) as Void {
        phaseAt = now;
        frames = 0;
        sumMs = 0;
        sumWork = 0;
        intervals = [];
        events = 0;
        evMs = 0;
        lastFrame = 0;
        System.println("#D go " + TOUCHES[touch] + " " + ids() + " ms=" + TOUCH_MS[touch]);
        var moving = touch > 0 && touch < TOUCHES.size() - 1;
        if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(60, moving ? 300 : 120)]); }
    }

    function report() as Void {
        var n = intervals.size();
        for (var i = 1; i < n; i++) {
            var v = intervals[i];
            var j = i - 1;
            while (j >= 0 && intervals[j] > v) { intervals[j + 1] = intervals[j]; j--; }
            intervals[j + 1] = v;
        }
        var span = TOUCH_MS[touch] - SETTLE_MS;
        System.println("#D " + ids() +
            " n=" + n + " ms=" + (n > 0 ? (sumMs.toFloat() / n).format("%.1f") : "-") +
            " p50=" + (n > 0 ? intervals[n / 2] : "-") + " p95=" + (n > 0 ? intervals[(n * 95) / 100] : "-") +
            " max=" + (n > 0 ? intervals[n - 1] : "-") + " work=" + (frames > 0 ? (sumWork.toFloat() / frames).format("%.1f") : "-") +
            " ev=" + events + " evps=" + (events * 1000.0 / span).format("%.1f") + " evms=" + evMs);
    }

    function advance() as Boolean {
        touch++;
        if (touch < TOUCHES.size()) { return false; }
        touch = 0;
        block++;
        if (block >= BLOCKS.size()) { done = true; block = BLOCKS.size() - 1; System.println("#D done"); }
        return !done;
    }
}

class DragApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        System.println("#D begin t=" + System.getTimer());
        return [new DragView(), delegateFor(gRun.handler())];
    }
}

function delegateFor(handler as Number) as WatchUi.InputDelegate {
    if (handler == 1) { return new DragInputFull(); }
    return new DragInputNone();
}

class DragView extends WatchUi.View {
    private var mLaunch as Number = 0;
    private var mTimer as Timer.Timer?;
    private var mShapes as Array<Array<Point2D>>?;

    function initialize() { View.initialize(); }

    function onShow() as Void {
        mLaunch = System.getTimer();
        var period = LOOP_MS[gRun.loop()];
        if (period > 0) {
            var t = new Timer.Timer();
            t.start(method(:tick), period, true);
            mTimer = t;
        }
    }

    function onHide() as Void {
        var t = mTimer;
        if (t != null) { t.stop(); }
        mTimer = null;
    }

    function tick() as Void { WatchUi.requestUpdate(); }

    function shapes(w as Number, h as Number) as Array<Array<Point2D>> {
        var s = mShapes;
        if (s == null) {
            s = [] as Array<Array<Point2D>>;
            for (var i = 0; i < 8; i++) {
                var pts = [] as Array<Point2D>;
                for (var k = 0; k < 10; k++) {
                    var a = (k * 2 + i) * Math.PI / 10;
                    var r = k % 2 == 0 ? w / 2 : w / 5;
                    pts.add([w / 2 + (r * Math.cos(a)).toNumber(), h / 2 + (r * Math.sin(a)).toNumber()]);
                }
                s.add(pts);
            }
            mShapes = s;
        }
        return s;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var r = gRun;
        var now = System.getTimer();
        var w = dc.getWidth(), h = dc.getHeight();
        r.cx = w / 2;
        r.cy = h / 2;
        var phases = BLOCKS.size() * TOUCHES.size();
        if (r.phaseAt < 0) {
            var minutes = (BLOCKS.size() * (TOUCH_MS[0] + TOUCH_MS[1] + TOUCH_MS[2] + TOUCH_MS[3] + TOUCH_MS[4]) + 59999) / 60000;
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
            dc.clear();
            dc.drawText(w / 2, h / 3, Graphics.FONT_MEDIUM, "MJ Drag", Graphics.TEXT_JUSTIFY_CENTER);
            dc.drawText(w / 2, h / 2, Graphics.FONT_XTINY, phases + " prompts, " + minutes + " min", Graphics.TEXT_JUSTIFY_CENTER);
            dc.drawText(w / 2, h / 2 + 34, Graphics.FONT_XTINY, "finger on the lower half", Graphics.TEXT_JUSTIFY_CENTER);
            dc.drawText(w / 2, h / 2 + 68, Graphics.FONT_XTINY, "starts in " + ((INTRO_MS - (now - mLaunch)) / 1000 + 1), Graphics.TEXT_JUSTIFY_CENTER);
            if (now - mLaunch >= INTRO_MS) { r.begin(now); }
            WatchUi.requestUpdate();
            return;
        }
        if (r.done) {
            dc.setColor(Graphics.COLOR_GREEN, Graphics.COLOR_BLACK);
            dc.clear();
            dc.drawText(w / 2, h / 2 - 20, Graphics.FONT_MEDIUM, "done", Graphics.TEXT_JUSTIFY_CENTER);
            dc.drawText(w / 2, h / 2 + 30, Graphics.FONT_XTINY, "BACK to exit", Graphics.TEXT_JUSTIFY_CENTER);
            return;
        }
        if (now - r.phaseAt >= TOUCH_MS[r.touch]) {
            r.report();
            var swap = r.advance();
            if (!r.done) { r.begin(now); }
            if (swap) {
                WatchUi.switchToView(new DragView(), delegateFor(r.handler()), WatchUi.SLIDE_IMMEDIATE);
                return;
            }
        }
        if (r.recording(now) && r.lastFrame >= r.phaseAt + SETTLE_MS) {
            var gap = now - r.lastFrame;
            r.sumMs += gap;
            r.intervals.add(gap);
        }
        r.lastFrame = now;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var load = r.load();
        var work = LOAD_WORK[load];
        if (work > 0) {
            var s = r.sink;
            for (var i = 0; i < work; i++) { s = (s * 31 + i) % 65521; }
            r.sink = s;
        }
        if (LOAD_TRIANGLES[load] > 0) {
            for (var i = 0; i < DRAW_N; i++) {
                dc.setColor(i % 2 == 0 ? Graphics.COLOR_DK_BLUE : Graphics.COLOR_DK_GREEN, Graphics.COLOR_TRANSPARENT);
                var y = (i * h) / DRAW_N;
                dc.fillPolygon([[0, y], [w, y + 20], [w / 2, y + h / 3]]);
            }
        }
        var shapesN = LOAD_NATIVE[load];
        if (shapesN > 0) {
            var sh = shapes(w, h);
            for (var i = 0; i < shapesN; i++) {
                dc.setColor(i % 2 == 0 ? Graphics.COLOR_DK_BLUE : Graphics.COLOR_DK_GREEN, Graphics.COLOR_TRANSPARENT);
                dc.fillCircle(w / 2, h / 2, w / 2 - (i % 8) * 8);
                dc.fillPolygon(sh[i % 8]);
            }
        }
        var moving = r.touch > 0 && r.touch < TOUCHES.size() - 1;
        dc.setColor(moving ? Graphics.COLOR_YELLOW : Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h / 5, Graphics.FONT_SMALL, PROMPTS[r.touch], Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(w / 2, h / 3, Graphics.FONT_XTINY, HINTS[r.touch], Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(w / 2, h / 10, Graphics.FONT_XTINY, (r.block * TOUCHES.size() + r.touch + 1) + "/" + phases, Graphics.TEXT_JUSTIFY_CENTER);
        if (r.recording(now)) {
            r.frames++;
            r.sumWork += System.getTimer() - now;
        }
        if (LOOP_MS[r.loop()] == 0) { WatchUi.requestUpdate(); }
    }
}

// The fenix 7X leaves the app on a swipe to the right, which a drag can look like, so only the BACK button may leave.
class DragInputNone extends WatchUi.BehaviorDelegate {
    function initialize() { BehaviorDelegate.initialize(); }
    function onSwipe(e as WatchUi.SwipeEvent) as Boolean { return true; }
    function onBack() as Boolean { return true; }
    function onKeyReleased(e as WatchUi.KeyEvent) as Boolean { return leaveOnBack(e); }
}

function leaveOnBack(e as WatchUi.KeyEvent) as Boolean {
    if (e.getKey() == WatchUi.KEY_ESC) { System.exit(); }
    return true;
}

class DragInputFull extends WatchUi.InputDelegate {
    function initialize() { InputDelegate.initialize(); }
    function onSwipe(e as WatchUi.SwipeEvent) as Boolean { return true; }
    function onKey(e as WatchUi.KeyEvent) as Boolean { return true; }
    function onKeyReleased(e as WatchUi.KeyEvent) as Boolean { return leaveOnBack(e); }
    function onDrag(e as WatchUi.DragEvent) as Boolean {
        var t0 = System.getTimer();
        var r = gRun;
        var p = e.getCoordinates();
        var type = e.getType();
        var dx = p[0] - r.cx;
        var dy = r.cy - p[1];
        if (type == WatchUi.DRAG_TYPE_START || (dx.abs() > 69 && dx.abs() > dy.abs())) { r.sink++; }
        r.steer = dx / 162.0;
        if (r.recording(t0)) {
            r.events++;
            r.evMs += System.getTimer() - t0;
        }
        return true;
    }
}
