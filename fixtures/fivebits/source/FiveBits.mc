import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// A ramp of red, green, blue and grey from a PNG-packed file: straight on the screen, by way of a buffer with one bit
// of alpha, and multiplied with a colour in that buffer.
class FiveBitsApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] { return [new FiveBitsView()]; }
}

class FiveBitsView extends WatchUi.View {
    function initialize() { View.initialize(); }

    function onUpdate(dc as Graphics.Dc) as Void {
        var ramp = WatchUi.loadResource(Rez.Drawables.Ramp) as WatchUi.BitmapResource;
        var buffer = Graphics.createBufferedBitmap({:width => 256, :height => 48, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        var to = buffer.getDc();
        to.drawBitmap(0, 0, ramp);
        to.setColor(0x9A7F5C, 0x9A7F5C);
        to.fillRectangle(0, 24, 256, 24);
        to.setBlendMode(Graphics.BLEND_MODE_MULTIPLY);
        to.drawBitmap(0, 24, ramp);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawBitmap(105, 88, ramp);
        dc.drawBitmap(105, 136, buffer);
    }
}
