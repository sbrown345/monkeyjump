import Toybox.Application;
import Toybox.Communications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

class ArityApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new ArityView()]; }
    function onStop(state) {
        Communications.disableConnection();
    }
}

class ArityView extends WatchUi.View {
    function initialize() { View.initialize(); }
    function onUpdate(dc as Dc) as Void {
        dc.clear();
        System.println(Math.sqrt(4.0));
        System.println("never", 1);
        System.println("abc".find());
        dc.drawBitmap2(0, 0, null, null);
        System.println('c'.format("[$1$]", [7]));
        System.println(true.format("[$1$]", [7]));
        System.println((dc == null).format("[$1$]", [7]));
    }
}
