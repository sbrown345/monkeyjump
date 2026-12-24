import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

module Tinker {
    const FORMAT = 1;

    class Player {
        // Well inside the bytecodes a callback may run (Profile limits.watchdog).
        const SLICE = 1800;
        const DRAW_STEPS = 4000;
        const SHORTEST_MS = 50;
        const TOAST_MS = 1800;
        const MOST_WAITING = 12;
        const MOST_TIMERS = 20;

        var host as Host;
        var program as Dictionary;
        var error as String?;
        // exit() was called: the program closes when the function that is running ends.
        var leaving as Boolean = false;
        private var mVm as Vm;
        private var mNatives as Natives;
        private var mWaiting as Array = [];
        private var mThen as Method?;
        // [number, due, ms between or 0, function]
        private var mTimers as Array<Array> = [];
        private var mNextTimer as Number = 1;
        private var mClock as Timer.Timer = new Timer.Timer();
        private var mSlices as Timer.Timer = new Timer.Timer();
        private var mToast as String?;
        private var mToastEnds as Number = 0;
        private var mRunning as Boolean = false;
        private var mShown as Boolean = true;

        function initialize(what as Dictionary, around as Host) {
            program = what;
            host = around;
            mNatives = new Natives(self);
            var screen = System.getDeviceSettings();
            mVm = new Vm(what, mNatives, screen.screenWidth, screen.screenHeight);
        }

        function start() as Void {
            mRunning = true;
            post(new Func(0, null), []);
        }

        function stop() as Void {
            if (!mRunning) { return; }
            mRunning = false;
            mClock.stop();
            mSlices.stop();
            mTimers = [];
            mWaiting = [];
            mThen = null;
            mNatives.stop();
            host.closed();
        }

        function leave() as Void {
            if (!mRunning) { return; }
            stop();
            // One of its menus or questions may be on top.
            if (!mShown) { WatchUi.popView(WatchUi.SLIDE_IMMEDIATE); }
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
        }

        // While another view covers it, its timers wait.
        function show(on as Boolean) as Void {
            mShown = on;
            if (on) { arm(); } else { mClock.stop(); }
        }

        function handler(name as String) as Func? {
            var fn = (program["on"] as Dictionary)[name];
            return fn == null ? null : new Func(fn as Number, null);
        }

        function post(f as Func?, args as Array) as Void {
            if (f == null || !mRunning || mWaiting.size() >= MOST_WAITING) { return; }
            mWaiting.add([f, args]);
            if (!mVm.busy) { work(); }
        }

        function send(name as String, args as Array) as Boolean {
            var f = handler(name);
            post(f, args);
            return f != null;
        }

        function back() as Void {
            var f = handler("onBack");
            if (f == null || error != null || mVm.busy) { leave(); return; }
            mThen = method(:afterBack);
            post(f, []);
        }

        function afterBack(answer as Object?) as Void { if (!mVm.truth(answer)) { leave(); } }

        function work() as Void {
            var steps = SLICE;
            while (mRunning && steps > 0) {
                if (!mVm.busy) {
                    if (mWaiting.size() == 0) { break; }
                    var next = mWaiting[0] as Array;
                    mWaiting = mWaiting.slice(1, null);
                    mVm.start(next[0] as Func, next[1] as Array);
                }
                if (!mVm.run(steps)) { break; }
                if (mVm.error != null) { halt(); return; }
                if (leaving) { leave(); return; }
                steps = mVm.left;
                var then = mThen;
                if (then != null && mWaiting.size() == 0) {
                    mThen = null;
                    then.invoke(mVm.result);
                }
            }
            if (!mRunning) { return; }
            if (mVm.busy || mWaiting.size() > 0) { mSlices.start(method(:work), SHORTEST_MS, false); }
            else { WatchUi.requestUpdate(); }
        }

        private function halt() as Void {
            error = mVm.error;
            mTimers = [];
            mWaiting = [];
            mClock.stop();
            host.stopped(error as String, mVm.errorAt);
            WatchUi.requestUpdate();
        }

        function toast(text as String) as Void {
            mToast = text;
            mToastEnds = System.getTimer() + TOAST_MS;
            every(null, TOAST_MS + SHORTEST_MS, false);
        }

        function every(f as Func?, ms as Number, again as Boolean) as Number {
            if (mTimers.size() >= MOST_TIMERS) { mVm.fail("too many timers: " + MOST_TIMERS + " at most"); return 0; }
            if (ms < SHORTEST_MS) { ms = SHORTEST_MS; }
            mTimers.add([mNextTimer, System.getTimer() + ms, again ? ms : 0, f]);
            mNextTimer++;
            arm();
            return mNextTimer - 1;
        }

        function forget(number as Number) as Void {
            var kept = [] as Array<Array>;
            for (var i = 0; i < mTimers.size(); i++) { if (mTimers[i][0] != number) { kept.add(mTimers[i]); } }
            mTimers = kept;
            arm();
        }

        // One timer of the watch's does for all of the program's, because an app only gets a few.
        private function arm() as Void {
            mClock.stop();
            if (mTimers.size() == 0 || !mRunning || !mShown) { return; }
            var now = System.getTimer(), first = 0x7fffffff;
            for (var i = 0; i < mTimers.size(); i++) {
                var wait = (mTimers[i][1] as Number) - now;
                if (wait < first) { first = wait; }
            }
            mClock.start(method(:ring), first < SHORTEST_MS ? SHORTEST_MS : first, false);
        }

        function ring() as Void {
            var now = System.getTimer(), due = mTimers, kept = [] as Array<Array>, calls = [];
            for (var i = 0; i < due.size(); i++) {
                var t = due[i], ms = t[2] as Number, on = now - (t[1] as Number) >= -5;
                if (on) { calls.add(t[3]); }
                if (on && ms > 0) {
                    var next = (t[1] as Number) + ms;
                    t[1] = next - now < 0 ? now + ms : next;
                }
                if (!on || ms > 0) { kept.add(t); }
            }
            mTimers = kept;
            for (var i = 0; i < calls.size(); i++) {
                if (calls[i] == null) { WatchUi.requestUpdate(); } else if (!isWaiting(calls[i] as Func)) { post(calls[i] as Func, []); }
            }
            arm();
        }

        private function isWaiting(f as Func) as Boolean {
            for (var i = 0; i < mWaiting.size(); i++) { if ((mWaiting[i] as Array)[0] == f) { return true; } }
            return false;
        }

        function tap(x as Number, y as Number) as Boolean {
            if (error != null) { return false; }
            var buttons = mNatives.buttons;
            for (var i = buttons.size() - 1; i >= 0; i--) {
                var b = buttons[i] as Array;
                if (x >= (b[0] as Numeric) && y >= (b[1] as Numeric) && x < (b[2] as Numeric) && y < (b[3] as Numeric)) {
                    if (b[4] instanceof Func) { post(b[4] as Func, []); }
                    return true;
                }
            }
            return send("onTap", [x, y]);
        }

        function draw(dc as Graphics.Dc) as Void {
            dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
            dc.clear();
            var wide = dc.getWidth(), tall = dc.getHeight(), f = handler("draw");
            if (error == null && mRunning && !mVm.busy && f != null) {
                mNatives.startDrawing(dc);
                mVm.start(f, []);
                if (!mVm.run(DRAW_STEPS)) { mVm.fail("draw() takes too long: work things out when something happens, and only draw them here"); mVm.run(1); }
                mNatives.dc = null;
                if (mVm.error != null) { halt(); }
            } else if (mVm.busy && error == null) {
                dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
                dc.drawText(wide / 2, tall / 2, Graphics.FONT_MEDIUM, "…", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            }
            if (error != null) { drawError(dc, wide, tall); return; }
            var words = mToast;
            if (words == null) { return; }
            if (System.getTimer() >= mToastEnds) { mToast = null; return; }
            var w = dc.getTextWidthInPixels(words, Graphics.FONT_TINY) + tall / 12, h = tall / 9;
            dc.setColor(0x2f343d, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle((wide - w) / 2, tall * 0.76, w, h, h / 2);
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            dc.drawText(wide / 2, tall * 0.76 + h / 2, Graphics.FONT_TINY, words, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }

        private function drawError(dc as Graphics.Dc, wide as Number, tall as Number) as Void {
            var middle = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
            dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
            dc.clear();
            dc.setColor(0xff5a5f, Graphics.COLOR_TRANSPARENT);
            dc.drawText(wide / 2, tall * 0.2, Graphics.FONT_SMALL, "Stopped", middle);
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            var fitted = Graphics.fitTextToArea(error as String, Graphics.FONT_TINY, (wide * 0.76).toNumber(), (tall * 0.46).toNumber(), true);
            if (fitted != null) { dc.drawText(wide / 2, tall / 2, Graphics.FONT_TINY, fitted, middle); }
            dc.setColor(0x8a8f98, Graphics.COLOR_TRANSPARENT);
            dc.drawText(wide / 2, tall * 0.84, Graphics.FONT_XTINY, "Back to close", middle);
        }
    }

    // Why this barrel can't run it, or null. A newer compiler can make programs an older barrel doesn't know.
    function problem(program as Object?) as String? {
        if (!(program instanceof Lang.Dictionary) || !(program["code"] instanceof Lang.Array) || !(program["slots"] instanceof Lang.Array) || !(program["fns"] instanceof Lang.Array) || !(program["on"] instanceof Lang.Dictionary) || !(program["size"] instanceof Lang.Number)) { return "This isn't a compiled program"; }
        return FORMAT.equals(program["v"]) ? null : "This program was made for another version";
    }

    function open(program as Dictionary, host as Host) as Player {
        var player = new Player(program, host), view = new ProgramView(player);
        WatchUi.pushView(view, new ProgramDelegate(player), WatchUi.SLIDE_LEFT);
        player.start();
        return player;
    }
}
