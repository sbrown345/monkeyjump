using Toybox.Application;
using Toybox.System;
using Toybox.WatchUi;

class OldView extends WatchUi.View {
    function initialize() { View.initialize(); System.println("view made"); }
}
class OldInput extends WatchUi.BehaviorDelegate {
    function initialize() { BehaviorDelegate.initialize(); System.println("input made"); }
}
class OldWatchApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        System.println("name = " + WatchUi.loadResource(Rez.Strings.AppName));
        return [new OldView(), new OldInput()];
    }
}
