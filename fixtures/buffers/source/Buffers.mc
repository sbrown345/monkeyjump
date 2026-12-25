import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

class BuffersApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new BuffersView()]; }
}

class BuffersView extends WatchUi.View {
    function initialize() { View.initialize(); }

    function strip(options as Dictionary, colours as Array<Number>, rowHeight as Number) as Graphics.BufferedBitmap {
        var buffer = Graphics.createBufferedBitmap(options).get() as Graphics.BufferedBitmap;
        var dc = buffer.getDc();
        for (var i = 0; i < colours.size(); i++) {
            dc.setColor(colours[i], Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(0, i * rowHeight, 16, rowHeight);
        }
        return buffer;
    }

    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        var fourBit = strip({ :width => 16, :height => 10, :colorDepth => 4 }, [0xFF0000, 0x0055AA], 5);
        dc.drawBitmap(100, 60, fourBit);
        dc.drawBitmap2(100, 100, fourBit, {});
        var palette = [0x0B0704, 0x140D07, 0x1C1209, 0x24180C, 0x2D1D0F, 0x352312, 0x3E2815, 0x462E17, 0x4F331A, 0x57391D, 0x603E20, 0x684423, 0x714926, 0x794F28, 0x82542B, 0x8A5A2E] as Array<Number>;
        dc.drawBitmap(100, 140, strip({ :width => 16, :height => 18, :palette => palette }, [0x60FF00, 0x585858, 0x282828], 6));
    }
}
