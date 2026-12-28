import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

const SMALLEST = 64;
const BIGGEST = 512;
// Two of the smallest buffers hold less than the picture needs, and 60 hold more.
const TOO_FEW = 2;
const ENOUGH = 60;

// Uses a file's picture while locked buffers leave too little of the graphics pool to decode it. Some ways end the app, so each launch tries the next one, and it needs no input.
class PoolDrawApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] { return [new PoolDrawView()]; }
}

class PoolDrawView extends WatchUi.View {
    private var mHeld as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    private var mSmall as Graphics.BufferedBitmap = locked(16);
    private var mDone as Boolean = false;

    function initialize() { View.initialize(); }

    private function locked(side as Number) as Graphics.BufferedBitmap {
        return Graphics.createBufferedBitmap({:width => side, :height => side, :colorDepth => 16}).get() as Graphics.BufferedBitmap;
    }

    // Locks the whole pool but the room of this many of the smallest buffers.
    private function fill(free as Number) as Void {
        mHeld = [] as Array<Graphics.BufferedBitmap>;
        var spare = [] as Array<Graphics.BufferedBitmap>;
        for (var i = 0; i < free; i++) { spare.add(locked(SMALLEST)); }
        more();
    }

    private function more() as Void {
        for (var side = BIGGEST; side >= SMALLEST; side /= 2) {
            try {
                while (true) { mHeld.add(locked(side)); }
            } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {}
        }
    }

    private function use(way as Number, dc as Graphics.Dc) as String {
        var small = mSmall.getDc();
        fill(way == 7 || way == 8 ? ENOUGH : TOO_FEW);
        var it = WatchUi.loadResource(Rez.Drawables.Wide) as Graphics.BitmapReference;
        if (way == 0) { return "getWidth " + it.getWidth(); }
        if (way == 1) { return "get " + (it.get() != null); }
        if (way == 2) { small.drawBitmap(0, 0, it); }
        if (way == 3) { small.drawBitmap2(0, 0, it, {:bitmapWidth => 8, :bitmapHeight => 8}); }
        if (way == 4) { small.drawScaledBitmap(0, 0, 8, 8, it); }
        if (way == 5) { small.drawOffsetBitmap(0, 0, 0, 0, 8, 8, it); }
        if (way == 6) { dc.drawBitmap(0, 0, it); }
        if (way == 7) {
            it.getWidth();
            more();
            small.drawBitmap(0, 0, it);
        }
        if (way == 8) {
            var kept = it.get() as WatchUi.BitmapResource;
            more();
            small.drawBitmap(0, 0, kept);
        }
        return "drew";
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.clear();
        if (mDone) { return; }
        mDone = true;
        var known = Application.Storage.getValue("way");
        var way = known == null ? 0 : known as Number;
        Application.Storage.setValue("way", way + 1);
        var said = "";
        try {
            said = use(way, dc);
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            said = "OutOfGraphicsMemoryException";
        } catch (e) {
            said = "another exception: " + e.getErrorMessage();
        }
        System.println("way " + way + ": " + said);
        WatchUi.requestUpdate();
    }
}
