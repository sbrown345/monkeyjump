import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

class SeeThroughApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new SeeThroughView()]; }
}

class SeeThroughView extends WatchUi.View {
    function initialize() { View.initialize(); }

    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_WHITE);
        dc.clear();
        dc.drawBitmap(100, 100, WatchUi.loadResource(Rez.Drawables.Ramp));
        dc.drawBitmap(100, 140, WatchUi.loadResource(Rez.Drawables.OwnPalette));
    }
}
