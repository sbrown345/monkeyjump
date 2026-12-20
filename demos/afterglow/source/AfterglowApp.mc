import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

class AfterglowApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new AfterglowView();
        return [view, new AfterglowDelegate(view)];
    }
}
