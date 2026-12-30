import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;

const NAMES = ["Lantern & sonar", "Palette depth", "Sideways rays", "Turning tower", "Rolling log", "Ridge cards",
    "Tiny planet", "Toy city", "Doorway postcards", "Night drive", "Floor that remembers", "Focus pull"];
const LOG_MS = 3000;
const FIRST_STEP_MS = 33;
const LONGEST_STEP_MS = 100;
const RETRY_MS = 700;

class CuriosApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new CuriosView();
        return [view, new CuriosInput(view)];
    }
}

class CuriosView extends WatchUi.View {
    private var mW as Number = 0;
    private var mH as Number = 0;
    private var mAt as Number = 0;
    private var mWanted as Number = 0;
    private var mCurio as Curio?;
    private var mTitled as Boolean = false;
    private var mRetryAt as Number = 0;
    private var mLast as Number = 0;
    private var mFrames as Number = 0;
    private var mWork as Number = 0;
    private var mFrom as Number = 0;

    function initialize() { View.initialize(); }

    function onLayout(dc as Graphics.Dc) as Void {
        mW = dc.getWidth();
        mH = dc.getHeight();
    }

    function onShow() as Void {
        mLast = 0;
        WatchUi.requestUpdate();
    }

    function go(to as Number) as Void {
        mWanted = (to + NAMES.size()) % NAMES.size();
        mCurio = null;
        mRetryAt = 0;
        WatchUi.requestUpdate();
    }

    function step(by as Number) as Void { go(mWanted + by); }

    function press() as Void {
        var curio = mCurio;
        if (curio == null) { return; }
        try {
            curio.press();
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            pack();
        }
    }

    private function pack() as Void {
        mCurio = null;
        mRetryAt = System.getTimer() + RETRY_MS;
    }

    function tap(x as Number, y as Number) as Void {
        var curio = mCurio;
        if (curio == null) { return; }
        try {
            curio.tap(x, y);
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            pack();
        }
    }

    private function make(which as Number) as Curio {
        switch (which) {
            case 0: return new Tunnel(mW, mH);
            case 1: return new Crypt(mW, mH);
            case 2: return new Shaft(mW, mH);
            case 3: return new Tower(mW, mH);
            case 4: return new Village(mW, mH);
            case 5: return new Ridges(mW, mH);
            case 6: return new Planet(mW, mH);
            case 7: return new City(mW, mH);
            case 8: return new Doorways(mW, mH);
            case 9: return new Drive(mW, mH);
            case 10: return new Arena(mW, mH);
        }
        return new Focus(mW, mH);
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        WatchUi.requestUpdate();
        if (System.getTimer() < mRetryAt) {
            say(dc, "WAITING FOR MEMORY");
            return;
        }
        try {
            frame(dc);
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            pack();
            say(dc, "WAITING FOR MEMORY");
        }
    }

    private function say(dc as Graphics.Dc, words as String) as Void {
        dc.setColor(0xE8DCC8, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(mW / 2, mH / 2, Graphics.FONT_XTINY, words, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    private function frame(dc as Graphics.Dc) as Void {
        var curio = mCurio;
        if (curio == null) {
            if (mAt != mWanted || !mTitled) {
                mAt = mWanted;
                mTitled = true;
                say(dc, NAMES[mAt]);
                return;
            }
            curio = make(mAt);
            mCurio = curio;
            mLast = 0;
            mFrames = 0;
        }
        var now = System.getTimer();
        var passed = mLast == 0 ? FIRST_STEP_MS : now - mLast;
        mLast = now;
        var dt = (passed > LONGEST_STEP_MS ? LONGEST_STEP_MS : passed) / 1000.0;
        curio.time += dt;
        curio.update(dt);
        curio.draw(dc);
        if (DIAGNOSTICS) { log(now); }
    }

    private function log(now as Number) as Void {
        if (mFrames == 0) {
            mFrom = now;
            mWork = 0;
        }
        mFrames++;
        mWork += System.getTimer() - now;
        if (now - mFrom < LOG_MS) { return; }
        System.println(Lang.format("curio $1$: $2$ fps, $3$ ms of code", [NAMES[mAt], (1000.0 * (mFrames - 1) / (now - mFrom)).format("%.1f"), (mWork / mFrames.toFloat()).format("%.1f")]));
        mFrames = 0;
    }
}

class CuriosInput extends WatchUi.BehaviorDelegate {
    private var mView as CuriosView;
    private var mFromKey as Boolean = false;

    function initialize(view as CuriosView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onKeyPressed(event as WatchUi.KeyEvent) as Boolean {
        if (event.getKey() == WatchUi.KEY_ENTER) { mFromKey = true; }
        return false;
    }

    function onSelect() as Boolean {
        if (mFromKey) {
            mFromKey = false;
            mView.press();
        }
        return true;
    }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        var at = event.getCoordinates();
        mView.tap(at[0], at[1]);
        return true;
    }

    function onPreviousPage() as Boolean {
        mView.step(-1);
        return true;
    }

    function onNextPage() as Boolean {
        mView.step(1);
        return true;
    }
}
