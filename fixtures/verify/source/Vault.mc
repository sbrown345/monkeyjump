import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// A safe with bugs for mj verify to find: UP, UP, DOWN reads a missing prize, a swipe left loses
// count of the turns, a swipe right stops listening, and another on a low battery reads the missing prize.
class VaultApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new VaultView();
        return [view, new VaultInput(view)];
    }
}

class VaultView extends WatchUi.View {
    var mDial as Number = 0;
    var mDeaf as Boolean = false;
    var mPrize as String? = null;

    function initialize() { View.initialize(); }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_MEDIUM, mDial.toString(), Graphics.TEXT_JUSTIFY_CENTER);
    }

    function turn(by as Number) as Void {
        if (by < 0 && mDial == 2) { mDial = (mPrize as String).length(); }
        mDial = (mDial + by + 4) % 4;
        WatchUi.requestUpdate();
    }
}

class VaultInput extends WatchUi.BehaviorDelegate {
    private var mView as VaultView;

    function initialize(view as VaultView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onPreviousPage() as Boolean {
        if (!mView.mDeaf) { mView.turn(1); }
        return true;
    }

    function onNextPage() as Boolean {
        if (!mView.mDeaf) { mView.turn(-1); }
        return true;
    }

    function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
        if (event.getDirection() == WatchUi.SWIPE_LEFT) { mView.mDial += 4; }
        if (event.getDirection() == WatchUi.SWIPE_RIGHT) { mView.mDeaf = true; }
        if (event.getDirection() == WatchUi.SWIPE_RIGHT && System.getSystemStats().battery < 10) { (mView.mPrize as String).length(); }
        return true;
    }
}
