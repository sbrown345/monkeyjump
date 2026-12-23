import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// For mj verify --full-pool and --saves: onUpdate survives a full graphics pool, START doesn't, and UP crashes only in
// a game saved on level 3. One of its fills fades out, and the other has no alpha by mistake.
class FullApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new FullView();
        return [view, new FullInput(view)];
    }
}

function picture(side as Number) as Graphics.BufferedBitmap {
    return Graphics.createBufferedBitmap({:width => side, :height => side}).get() as Graphics.BufferedBitmap;
}

class FullView extends WatchUi.View {
    var mBack as Graphics.BufferedBitmap?;
    var mPanel as Graphics.BufferedBitmap?;
    private var mAlpha as Number = 0;

    function initialize() { View.initialize(); }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        try {
            if (mBack == null) { mBack = $.picture(900); }
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            mBack = null;
        }
        dc.setFill(mAlpha << 24 | 0x2A2430);
        dc.fillRectangle(0, 0, 100, 100);
        dc.setFill(0x2A2430);
        dc.fillRectangle(100, 100, 100, 100);
        mAlpha = mAlpha == 0 ? 0x80 : 0;
    }
}

class FullInput extends WatchUi.BehaviorDelegate {
    private var mView as FullView;

    function initialize(view as FullView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onKey(event as WatchUi.KeyEvent) as Boolean {
        if (event.getKey() == WatchUi.KEY_ENTER) { mView.mPanel = $.picture(200); }
        if (event.getKey() == WatchUi.KEY_UP && 3.equals(Application.Storage.getValue("level"))) { ([] as Array<Number>)[3].toString(); }
        WatchUi.requestUpdate();
        return event.getKey() != WatchUi.KEY_ESC;
    }
}
