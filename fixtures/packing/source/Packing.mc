import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class PackingApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new PackingView(), new PackingDelegate()]; }

    function draw(which as Number) as Void {
        var ids = [Rez.Drawables.Raw, Rez.Drawables.Zipped, Rez.Drawables.Palette, Rez.Drawables.Png, Rez.Drawables.YuvPhoto, Rez.Drawables.ZippedNoise];
        gScratch.get().getDc().drawBitmap(0, 0, WatchUi.loadResource(ids[which]));
    }

    function fillPool(limit as Number, side as Number) as Void {
        var held = [];
        var said = "none";
        try {
            while (held.size() < limit) { held.add(Graphics.createBufferedBitmap({ :width => side, :height => side, :colorDepth => 16 }).get()); }
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            said = e.getErrorMessage();
        }
        System.println("held " + held.size() + " " + said);
    }

    function lockThenDraw(count as Number, side as Number, which as Number) as Void {
        var held = [];
        for (var i = 0; i < count; i++) { held.add(Graphics.createBufferedBitmap({ :width => side, :height => side, :colorDepth => 16 }).get()); }
        draw(which);
        held = null;
    }

    function references(n as Number) as Void {
        var refs = [];
        for (var i = 0; i < n; i++) { refs.add(Graphics.createBufferedBitmap({ :width => 512, :height => 256 })); }
        System.println("references " + refs.size());
    }

    function nested() as Void { System.println("nested " + WatchUi.loadResource(Rez.JsonData.Nested)); }
}

var gScratch = Graphics.createBufferedBitmap({ :width => 16, :height => 16 });

class PackingView extends WatchUi.View {
    function initialize() { View.initialize(); }

    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLUE);
        dc.clear();
        var ids = [Rez.Drawables.YuvPhoto, Rez.Drawables.YuvHalf, Rez.Drawables.YuvTiny, Rez.Drawables.Zipped];
        for (var i = 0; i < ids.size(); i++) {
            var b = WatchUi.loadResource(ids[i]);
            System.println("bitmap " + i + " " + b.getWidth() + "x" + b.getHeight());
            dc.drawBitmap(100, 100 + i * 60, b);
        }
        System.println("animation layer " + (WatchUi has :AnimationLayer));
    }
}

class PackingDelegate extends WatchUi.InputDelegate {
    function initialize() { InputDelegate.initialize(); }
    function onKey(evt as KeyEvent) as Boolean {
        if (evt.getKey() == WatchUi.KEY_ENTER) {
            WatchUi.loadResource(Rez.Drawables.ZippedNoise);
        } else if (evt.getKey() == WatchUi.KEY_DOWN) {
            var block = "é";
            for (var i = 0; i < 9; i++) { block += block; }
            for (var j = 0; j < 64; j++) { System.print(block); }
        }
        return true;
    }
}
