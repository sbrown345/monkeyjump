import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

module Tinker {

    class Player {
        // A step costs up to 85 bytecodes. The watch ends an app at 240,000 in one callback, and older ones at 120,000.
        const SLICE = 1800;
        const DRAW_STEPS = 2200;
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
        // [number, due, ms between or 0, function or method, values it gets]
        private var mTimers as Array<Array> = [];
        private var mNextTimer as Number = 1;
        private var mClock as Timer.Timer = new Timer.Timer();
        private var mSlices as Timer.Timer = new Timer.Timer();
        private var mToast as [String, Graphics.FontType]?;
        private var mToastEnds as Number = 0;
        private var mRunning as Boolean = false;
        private var mShown as Boolean = true;
        private var mDialogs as Number = 0;
        private var mOld as Boolean = (System.getDeviceSettings().monkeyVersion as Array<Number>)[0] < 4;
        private var mSaving as Boolean = false;
        private var mSaveDue as Boolean = false;
        private var mRefreshing as Boolean = false;
        const SAVE_MS = 5000;

        function initialize(what as Dictionary, around as Host) {
            program = what;
            host = around;
            mNatives = new Natives(self);
            var screen = System.getDeviceSettings();
            mVm = new Vm(what, mNatives, screen.screenWidth, screen.screenHeight);
        }

        function start() as Void {
            mRunning = true;
            var wrong = problem(program);
            if (wrong != null) {
                mVm.fail(wrong);
                halt();
                return;
            }
            mNatives.keeper.setAlarms();
            post(new Func(0, null), []);
        }

        function stop() as Void {
            if (!mRunning) { return; }
            if (error == null && mVm.busy) { saveKept(true); }
            else if (error == null) {
                var last = handlerOf(null, "onClose");
                if (last != null) {
                    mNatives.keeper.turnDay();
                    mVm.start(last, []);
                    mVm.run(SLICE);
                }
                if (mVm.error != null) { host.stopped(mVm.error as String, mVm.errorAt); }
                else { saveKept(false); }
            }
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
            while (mDialogs > 0) { uncover(WatchUi.SLIDE_IMMEDIATE); }
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
        }

        function cover(view as WatchUi.Views, delegate as WatchUi.InputDelegates) as Void {
            mDialogs++;
            WatchUi.pushView(view, delegate, WatchUi.SLIDE_LEFT);
        }
        function uncover(slide as WatchUi.SlideType) as Void {
            uncovered();
            WatchUi.popView(slide);
        }
        // The watch closes a question and the keyboard by itself.
        function uncovered() as Void {
            host.touched();
            if (mDialogs > 0) { mDialogs--; }
        }

        // While another view covers it, its timers wait.
        function show(on as Boolean) as Void {
            mShown = on;
            if (on) {
                mDialogs = 0;
                arm();
            } else { mClock.stop(); }
        }

        private function handlerOf(own as Dictionary?, name as String) as Func? {
            if (own != null) { return own[name] instanceof Func ? own[name] as Func : null; }
            var fn = (program["on"] as Dictionary)[name];
            return fn == null ? null : new Func(fn as Number, null);
        }
        function handler(name as String) as Func? { return handlerOf(mNatives.widgets.handlers(), name); }
        function alarmed(name as String) as Void { post(handlerOf(null, "onAlarm"), [name]); }

        private function saveKept(held as Boolean) as Boolean {
            var wrong = mNatives.keeper.save(held);
            if (wrong != null) {
                mVm.fail(wrong);
                halt();
            }
            return wrong == null;
        }
        function saveSoon() as Void {
            mSaveDue = mVm.busy;
            if (mVm.busy) { return; }
            mSaving = false;
            if (error == null) { saveKept(false); }
        }
        function refresh(ms as Number) as Void {
            if (mRefreshing) { return; }
            mRefreshing = true;
            timed(null, ms, false, []);
        }
        function after(ms as Number, f as Method, values as Array) as Number { return timed(f, ms, false, values); }

        // Runs what a widget answered: [function, values], or [] when there is nothing to run.
        private function answer(what as Array?) as Boolean {
            if (what == null) { return false; }
            if (what.size() > 0 && what[0] != null) { post(what[0] as Func, what[1] as Array); } else { WatchUi.requestUpdate(); }
            return true;
        }
        function key(name as String) as Boolean {
            if (error != null) { return false; }
            host.touched();
            var widgets = mNatives.widgets;
            if ("start".equals(name) ? answer(widgets.start()) : widgets.scroll("up".equals(name) ? -1 : 1, true)) {
                WatchUi.requestUpdate();
                return true;
            }
            return send("onButton", [name]) || answer(widgets.focusKey(name));
        }
        function swipe(way as String) as Boolean {
            host.touched();
            var up = "up".equals(way);
            if (error == null && (up || "down".equals(way)) && mNatives.widgets.scroll(up ? 3 : -3, false)) {
                WatchUi.requestUpdate();
                return true;
            }
            return send("onSwipe", [way]);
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
            host.touched();
            var f = handler("onBack");
            if (f == null && error == null && !mVm.busy && mNatives.widgets.closeScreen()) {
                WatchUi.requestUpdate();
                return;
            }
            if (f == null || error != null || mVm.busy) { leave(); return; }
            mThen = method(:afterBack);
            post(f, []);
        }

        function menu() as Boolean {
            host.touched();
            return send("onMenu", []);
        }

        function afterBack(answer as Object?) as Void {
            if (mVm.truth(answer)) { return; }
            if (mNatives.widgets.closeScreen()) { WatchUi.requestUpdate(); } else { leave(); }
        }

        private function holdAndStart(f as Func, args as Array) as Number {
            var keeper = mNatives.keeper, steps = 0;
            keeper.turnDay();
            if (mSaving) { steps = keeper.hold(); } else { keeper.letGo(); }
            mVm.start(f, args);
            return steps;
        }

        function work() as Void {
            var steps = mOld ? SLICE / 2 : SLICE;
            if (mSaveDue && !mVm.busy) {
                saveSoon();
                steps = 0;
            }
            while (mRunning && steps > 0) {
                if (!mVm.busy) {
                    if (mSaveDue || mWaiting.size() == 0) { break; }
                    var next = mWaiting[0] as Array;
                    mWaiting = mWaiting.slice(1, null);
                    steps -= holdAndStart(next[0] as Func, next[1] as Array);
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
            if (!mRunning || error != null) { return; }
            if (mVm.busy || mWaiting.size() > 0) { mSlices.start(method(:work), SHORTEST_MS, false); }
            else {
                WatchUi.requestUpdate();
                if (mSaveDue) { mSlices.start(method(:work), SHORTEST_MS, false); }
                else if (!mSaving && mNatives.keeper.busy()) {
                    mSaving = true;
                    timed(method(:saveSoon), SAVE_MS, false, []);
                }
            }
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
            mToast = shortened(text, System.getDeviceSettings().screenWidth * 0.58);
            mToastEnds = System.getTimer() + TOAST_MS;
            timed(null, TOAST_MS + SHORTEST_MS, false, []);
        }

        function every(f as Func?, ms as Number, again as Boolean) as Number {
            if (mTimers.size() >= MOST_TIMERS) { mVm.fail("too many timers: " + MOST_TIMERS + " at most"); return 0; }
            return timed(f, ms, again, []);
        }
        private function timed(f as Func or Method or Null, ms as Number, again as Boolean, values as Array) as Number {
            if (ms < SHORTEST_MS) { ms = SHORTEST_MS; }
            mTimers.add([mNextTimer, System.getTimer() + ms, again ? ms : 0, f, values]);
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
                if (on) { calls.add([t[3], t[4]]); }
                if (on && ms > 0) {
                    var next = (t[1] as Number) + ms;
                    t[1] = next - now < 0 ? now + ms : next;
                }
                if (!on || ms > 0) { kept.add(t); }
            }
            mTimers = kept;
            for (var i = 0; i < calls.size() && mRunning; i++) {
                var f = (calls[i] as Array)[0], values = (calls[i] as Array)[1] as Array;
                if (f == null) { WatchUi.requestUpdate(); }
                else if (f instanceof Lang.Method) { if (values.size() > 0) { f.invoke(values[0]); } else { f.invoke(); } }
                else if (!isWaiting(f as Func)) { post(f as Func, values); }
            }
            arm();
        }

        private function isWaiting(f as Func) as Boolean {
            for (var i = 0; i < mWaiting.size(); i++) { if ((mWaiting[i] as Array)[0] == f) { return true; } }
            return false;
        }

        function tap(x as Number, y as Number) as Boolean {
            if (error != null) { return false; }
            host.touched();
            if (host.tapped(x, y)) { WatchUi.requestUpdate(); return true; }
            if (answer(mNatives.widgets.tap(x, y)) || answer(mNatives.tapCell(x, y))) { return true; }
            return send("onTap", [x, y]);
        }

        function draw(dc as Graphics.Dc) as Void {
            dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
            dc.clear();
            mRefreshing = false;
            var wide = dc.getWidth(), tall = dc.getHeight(), f = handler("draw");
            if (error == null && mRunning && !mVm.busy && f != null) {
                mNatives.keeper.turnDay();
                mNatives.startDrawing(dc);
                mVm.start(f, []);
                if (!mVm.run(mOld ? DRAW_STEPS / 2 : DRAW_STEPS)) { mVm.giveUp("draw() takes too long: work things out when something happens, and only draw them here"); }
                mNatives.dc = null;
                if (mVm.error != null) { halt(); }
                else if (mNatives.widgets.settle()) { WatchUi.requestUpdate(); }
            } else if (mVm.busy && error == null) {
                dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
                dc.drawText(wide / 2, tall / 2, Graphics.FONT_MEDIUM, "…", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            }
            if (error != null) { drawError(dc, wide, tall); return; }
            host.drawOver(dc);
            var toast = mToast;
            if (toast == null) { return; }
            if (System.getTimer() >= mToastEnds) { mToast = null; return; }
            var words = toast[0], font = toast[1], size = dc.getTextDimensions(words, font), foot = tall * 0.87;
            var w = size[0] + tall / 12, h = size[1] > tall / 9 ? size[1] : tall / 9;
            dc.setColor(0x2f343d, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle((wide - w) / 2, foot - h, w, h, tall / 18);
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            dc.drawText(wide / 2, foot - h / 2, font, words, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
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

    // One line of the tiny font, or two of the smallest, ending in "..." if that is still too narrow.
    function shortened(words as String, wide as Numeric) as [String, Graphics.FontType] {
        var line = Graphics.fitTextToArea(words, Graphics.FONT_TINY, wide.toNumber(), Graphics.getFontHeight(Graphics.FONT_TINY), false);
        if (line != null) { return [line, Graphics.FONT_TINY]; }
        line = Graphics.fitTextToArea(words, Graphics.FONT_XTINY, wide.toNumber(), 5 * Graphics.getFontHeight(Graphics.FONT_XTINY) / 2, true);
        return [line == null ? "" : line, Graphics.FONT_XTINY];
    }

    // Why this barrel can't run it, or null. A newer compiler can make programs an older barrel doesn't know.
    function problem(program as Object?) as String? {
        if (!(program instanceof Lang.Dictionary) || !(program["code"] instanceof Lang.Array) || !(program["slots"] instanceof Lang.Array) || !(program["fns"] instanceof Lang.Array) || !(program["on"] instanceof Lang.Dictionary) || !(program["size"] instanceof Lang.Number)) { return "This isn't a compiled program"; }
        return LANGUAGE.equals(program["v"]) ? null : "This was made for another version of Tinker. Run it again from the editor";
    }

    function open(program as Dictionary, host as Host) as Player {
        var player = new Player(program, host), view = new ProgramView(player);
        WatchUi.pushView(view, new ProgramDelegate(player), WatchUi.SLIDE_LEFT);
        player.start();
        return player;
    }
}
