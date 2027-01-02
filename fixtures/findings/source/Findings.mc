import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Timer;
import Toybox.WatchUi;

class FindingsView extends WatchUi.View {
    var animate = false;
    var buffer = 0;
    var label = false;
    var picture = 0;
    var spin = 0;
    var ticks = 0;
    var presses = 0;
    var timer as Timer.Timer?;
    var bmp as BufferedBitmap?;
    var icon as BitmapResource?;

    function initialize() { View.initialize(); }

    function onShow() as Void {
        timer = new Timer.Timer();
        timer.start(method(:tick), 50, true);
    }

    function onHide() as Void {
        if (timer != null) { timer.stop(); }
    }

    function tick() as Void {
        ticks++;
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        if (animate) { dc.fillRectangle(100 + ticks % 200, 200, 20, 20); }
        if (presses > 0) { dc.fillRectangle(100, 300, 10 * presses, 10); }
        if (buffer > 0) { drawBuffer(dc); }
        if (label) { dc.drawText(233, 100, Graphics.FONT_SMALL, "Score 99", Graphics.TEXT_JUSTIFY_CENTER); }
        if (picture > 0) { drawPictures(dc); }
        var n = spin;
        for (var i = 0; i < n; i++) { }
    }

    function drawPictures(dc as Dc) as Void {
        if (bmp == null) {
            bmp = Graphics.createBufferedBitmap({ :width => 64, :height => 64 }).get() as BufferedBitmap;
            paint(bmp as BufferedBitmap);
        }
        if (icon == null) { icon = WatchUi.loadResource(Rez.Drawables.LauncherIcon) as BitmapResource; }
        var b = bmp as BufferedBitmap;
        var stretch = new Graphics.AffineTransform();
        stretch.setToScale(7.0, 7.0);
        for (var i = 0; i < 6; i++) {
            if (picture == 1) { dc.drawScaledBitmap(0, 0, 448, 448, b); }
            if (picture == 2) { dc.drawBitmap(40 * i, 200, icon as BitmapResource); }
            if (picture == 3) { dc.drawBitmap(40 * i, 200, b); }
            if (picture == 4) { dc.drawBitmap(500, 40 * i, b); }
            if (picture == 5) { dc.drawBitmap2(-300, 0, b, { :bitmapX => 48, :bitmapWidth => 8, :transform => stretch }); }
        }
    }

    function drawBuffer(dc as Dc) as Void {
        var b = bmp;
        if (b == null) {
            b = Graphics.createBufferedBitmap({ :width => 64, :height => 64 }).get() as BufferedBitmap;
            bmp = b;
            paint(b);
        } else if (buffer == 1) {
            paint(b);
        }
        dc.drawBitmap(200, 150, b);
    }

    function paint(b as BufferedBitmap) as Void {
        var bdc = b.getDc();
        bdc.setColor(Graphics.COLOR_RED, Graphics.COLOR_BLACK);
        bdc.clear();
        bdc.fillRectangle(0, 0, 32, 32);
    }
}

class FindingsDelegate extends WatchUi.BehaviorDelegate {
    var view as FindingsView;
    function initialize(v as FindingsView) {
        BehaviorDelegate.initialize();
        view = v;
    }
    function onSelect() as Boolean {
        view.presses++;
        WatchUi.requestUpdate();
        return true;
    }
}

class FindingsApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function getInitialView() as [Views] or [Views, InputDelegates] {
        var v = new FindingsView();
        return [v, new FindingsDelegate(v)];
    }
}
