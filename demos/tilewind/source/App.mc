import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;

const LOG_MS = 2000;
const MAX_STEP_MS = 60;

class TilewindApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new TilewindView();
        return [view, new TilewindInput(view)];
    }
}

class TilewindView extends WatchUi.View {
    var trip as Trip?;
    private var mLast as Number = 0;
    private var mFrames as Number = 0;
    private var mFrom as Number = 0;

    function initialize() {
        View.initialize();
    }

    function onShow() as Void {
        mLast = 0;
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var t = trip;
        if (t == null) {
            dc.setColor(0x9AD0F0, 0x142440);
            dc.clear();
            dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_SMALL, "TILEWIND", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            if (mLast > 0) { trip = new Trip(dc.getWidth(), dc.getHeight()); }
            mLast++;
            WatchUi.requestUpdate();
            return;
        }
        var now = System.getTimer();
        var step = now - mLast;
        mLast = now;
        t.advance(step > MAX_STEP_MS ? MAX_STEP_MS : step);
        t.draw(dc);
        if (DIAGNOSTICS) { log(now, t); }
        WatchUi.requestUpdate();
    }

    private function log(now as Number, t as Trip) as Void {
        mFrames++;
        if (now - mFrom < LOG_MS) { return; }
        System.println("#F fps=" + (mFrames * 1000 / (now - mFrom)) + " " + t.report() + " free=" + System.getSystemStats().freeMemory);
        mFrames = 0;
        mFrom = now;
    }
}

class TilewindInput extends WatchUi.BehaviorDelegate {
    private var mView as TilewindView;

    function initialize(view as TilewindView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onKey(event as WatchUi.KeyEvent) as Boolean {
        var t = mView.trip;
        var key = event.getKey();
        if (t == null) { return false; }
        if (key == WatchUi.KEY_ENTER) {
            t.pressGo();
        } else if (key == WatchUi.KEY_UP) {
            t.pressSide(-1);
        } else if (key == WatchUi.KEY_DOWN) {
            t.pressSide(1);
        } else {
            return false;
        }
        return true;
    }

    function onMenu() as Boolean {
        return peel();
    }

    function onHold(event as WatchUi.ClickEvent) as Boolean {
        return peel();
    }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        var t = mView.trip;
        if (t == null) { return false; }
        var x = event.getCoordinates()[0];
        var third = System.getDeviceSettings().screenWidth / 3;
        if (x < third) {
            t.pressSide(-1);
        } else if (x > 2 * third) {
            t.pressSide(1);
        } else {
            t.pressGo();
        }
        return true;
    }

    function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
        var t = mView.trip;
        if (t == null) { return false; }
        var way = event.getDirection();
        if (way == WatchUi.SWIPE_UP) {
            t.daylight.skip(1);
        } else if (way == WatchUi.SWIPE_DOWN) {
            t.daylight.skip(-1);
        } else {
            t.pressSide(way == WatchUi.SWIPE_LEFT ? 1 : -1);
        }
        return true;
    }

    private function peel() as Boolean {
        var t = mView.trip;
        if (t == null) { return false; }
        t.stage.peel();
        return true;
    }
}
