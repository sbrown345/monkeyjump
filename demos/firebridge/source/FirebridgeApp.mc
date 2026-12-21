import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;

const FIRST_STEP_MS = 33;
const LOG_MS = 2000;

class FirebridgeApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new FirebridgeView();
        return [view, new FirebridgeInput(view)];
    }
}

class FirebridgeView extends WatchUi.View {
    private var mScene as FirebridgeScene?;
    private var mLast as Number = 0;
    private var mStatFrames as Number = 0;
    private var mStatWork as Number = 0;
    private var mStatFrom as Number = 0;

    function initialize() {
        View.initialize();
    }

    function onLayout(dc as Graphics.Dc) as Void {
        if (mScene == null) {
            mScene = new FirebridgeScene(dc.getWidth(), dc.getHeight());
            (mScene as FirebridgeScene).load();
        }
    }

    function onShow() as Void {
        mLast = 0;
        WatchUi.requestUpdate();
    }

    function onHide() as Void {
        var s = mScene;
        if (s != null) { s.stopAudio(); }
    }

    function onTapShot(x as Number, y as Number) as Void {
        var s = mScene;
        if (s != null) { s.onTapAt(x, y); }
    }

    function onFireNearest() as Void {
        var s = mScene;
        if (s != null) { s.triggerSmartShot(); }
    }

    function onJump() as Void {
        var s = mScene;
        if (s != null) { s.triggerJump(); }
    }

    function onGrenade() as Void {
        var s = mScene;
        if (s != null) { s.triggerGrenade(); }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var now = System.getTimer();
        var dtMs = mLast == 0 ? FIRST_STEP_MS : now - mLast;
        if (dtMs < 1) { dtMs = 1; }
        if (dtMs > 80) { dtMs = 80; }
        mLast = now;

        var s = mScene;
        if (s != null) {
            s.update(dtMs.toFloat() / 1000.0);
            s.draw(dc);
        }

        if (DIAGNOSTICS) {
            var work = System.getTimer() - now;
            if (mStatFrom == 0) { mStatFrom = now; }
            mStatFrames++;
            mStatWork += work;
            var elapsed = now - mStatFrom;
            if (elapsed >= LOG_MS) {
                var fps = (mStatFrames * 1000) / elapsed;
                var avgWork = mStatWork / mStatFrames;
                System.println("fps=" + fps + " work=" + avgWork + "ms");
                mStatFrames = 0;
                mStatWork = 0;
                mStatFrom = now;
            }
        }

        WatchUi.requestUpdate();
    }
}

class FirebridgeInput extends WatchUi.BehaviorDelegate {
    private var mView as FirebridgeView;

    function initialize(view as FirebridgeView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onKey(evt as WatchUi.KeyEvent) as Boolean {
        var k = evt.getKey();
        if (k == WatchUi.KEY_ENTER) {
            mView.onFireNearest();
            return true;
        }
        if (k == WatchUi.KEY_UP) {
            mView.onJump();
            return true;
        }
        if (k == WatchUi.KEY_DOWN) {
            mView.onGrenade();
            return true;
        }
        if (k == WatchUi.KEY_ESC) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            return true;
        }
        return false;
    }

    function onTap(evt as WatchUi.ClickEvent) as Boolean {
        var c = evt.getCoordinates();
        mView.onTapShot(c[0], c[1]);
        return true;
    }
}
