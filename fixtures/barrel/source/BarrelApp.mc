import Toybox.Application;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class BarrelApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        System.println("app: " + WatchUi.loadResource(Rez.Strings.Hello));
        Lib.show();
        return [new WatchUi.View()];
    }
}
