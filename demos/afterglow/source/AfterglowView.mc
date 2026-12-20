import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class AfterglowView extends WatchUi.View {
    private const TITLES = ["SUN EATER", "MEDUSA", "QUICKSILVER", "SLIPSTREAM"];
    private const ACTIONS = ["feed", "pulse", "reshape", "boost"];
    private const COLORS = [0xffaf62, 0x74ffea, 0xff8ddf, 0xedff88];
    private var scenes as Array<Scene?> = [null, null, null, null];
    var scene as Scene;
    private var epoch as Number;
    private var hint as Graphics.BufferedBitmap;
    private var shown as Number;
    private var nav as Graphics.BufferedBitmap;
    var page as Number = 0;

    function initialize() {
        View.initialize();
        scene = new Horizon();
        scenes[0] = scene;
        hint = caption();
        nav = navigation();
        epoch = System.getTimer();
        shown = 0;
    }

    private function caption() as Graphics.BufferedBitmap {
        var buf = Graphics.createBufferedBitmap({:width => 300, :height => 82}).get() as Graphics.BufferedBitmap;
        var dc = buf.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.setFill(0xe3050716);
        dc.fillRoundedRectangle(19, 0, 262, 75, 28);
        dc.setColor(COLORS[page], Graphics.COLOR_TRANSPARENT);
        dc.drawText(150, 4, Graphics.FONT_XTINY, TITLES[page], Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(0xffffff, Graphics.COLOR_TRANSPARENT);
        dc.drawText(150, 35, Graphics.FONT_XTINY, "Tap to " + ACTIONS[page], Graphics.TEXT_JUSTIFY_CENTER);
        return buf;
    }

    private function navigation() as Graphics.BufferedBitmap {
        var buf = Graphics.createBufferedBitmap({:width => 140, :height => 31}).get() as Graphics.BufferedBitmap;
        var dc = buf.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.setFill(0xca050716);
        dc.fillRoundedRectangle(0, 0, 140, 31, 15);
        dc.setPenWidth(2);
        dc.setColor(0xdbe5fe, Graphics.COLOR_TRANSPARENT);
        dc.drawLine(22, 9, 16, 15);
        dc.drawLine(16, 15, 22, 21);
        dc.drawLine(118, 9, 124, 15);
        dc.drawLine(124, 15, 118, 21);
        var count = scenes.size();
        for (var i = 0; i < count; i++) {
            dc.setColor(i == page ? COLORS[page] : 0x7987a3, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(40 + 20 * i, 15, i == page ? 6 : 3);
        }
        return buf;
    }

    function turn(step as Number) as Void {
        page = (page + step + scenes.size()) % scenes.size();
        var next = scenes[page];
        if (next == null) {
            if (page == 1) { next = new Medusa(); }
            else if (page == 2) { next = new Mercury(); }
            else { next = new Slipstream(); }
            scenes[page] = next;
        }
        scene = next;
        hint = caption();
        nav = navigation();
        shown = System.getTimer() - epoch;
    }

    function trigger(x as Number, y as Number) as Void {
        var now = System.getTimer() - epoch;
        if (now - shown < 3200 && y < 60 && x >= 150 && x <= 316) {
            turn(x < 233 ? -1 : 1);
            return;
        }
        scene.trigger(x, y, now);
        shown = -5000;
        if (DIAGNOSTICS) { System.println(TITLES[page] + " " + scene.strikes); }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var now = System.getTimer() - epoch;
        scene.draw(dc, now);
        if (now - shown < 3200) {
            dc.drawBitmap(83, 348, hint);
            dc.drawBitmap(163, 17, nav);
        }
        WatchUi.requestUpdate();
    }
}
