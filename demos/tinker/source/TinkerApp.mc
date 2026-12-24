import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

class TinkerApp extends Application.AppBase {
    private var mDesk as Desk?;

    function initialize() { AppBase.initialize(); }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var desk = new Desk();
        mDesk = desk;
        var view = new DesktopView(desk);
        return [view, new DesktopDelegate(desk, view)];
    }

    function onStart(state as Dictionary?) as Void {}

    function onStop(state as Dictionary?) as Void {
        if (mDesk != null) { mDesk.close(); }
    }
}
