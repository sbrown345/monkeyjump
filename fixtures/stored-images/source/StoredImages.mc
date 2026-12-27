import Toybox.Application;
import Toybox.Complications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class StoredImagesApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new StoredImagesView()]; }
}

function drawn(size, options) {
    options.put(:width, size);
    options.put(:height, size);
    var made = Graphics.createBufferedBitmap(options);
    var dc = made.get().getDc();
    dc.setColor(0x0000FF, 0x00FF00);
    dc.clear();
    dc.fillCircle(size / 2, size / 2, size / 3);
    return made;
}

function kindOf(v) {
    if (v == null) { return "null"; }
    if (v instanceof Array) { return "[" + kindOf(v[0]) + "]"; }
    if (v instanceof Dictionary) { return "{" + kindOf(v["a"]) + "}"; }
    if (v instanceof Graphics.BufferedBitmapReference) { return "BufferedBitmapReference " + v.getWidth(); }
    if (v instanceof Graphics.BitmapReference) { return "BitmapReference " + v.getWidth(); }
    if (v instanceof Graphics.BufferedBitmap) { return "BufferedBitmap " + v.getWidth(); }
    if (v instanceof WatchUi.BitmapResource) { return "BitmapResource " + v.getWidth(); }
    if (v instanceof Complications.Id) { return "Complications.Id " + v.getType(); }
    return "other";
}

class StoredImagesView extends WatchUi.View {
    const NAMES = ["resource ref", "resource", "drawn ref", "drawn", "drawn palette", "drawn small", "from resource", "array", "dictionary", "array drawn", "big ref", "big drawn", "heart rate id"];
    var mAt = 0;
    var mRows = [];
    var mBack = [];

    function initialize() { View.initialize(); }

    function make(i) {
        if (i == 0) { return WatchUi.loadResource(Rez.Drawables.Small); }
        if (i == 1) { return WatchUi.loadResource(Rez.Drawables.Small).get(); }
        if (i == 2) { return drawn(64, {}); }
        if (i == 3) { return drawn(64, {}).get(); }
        if (i == 4) { return drawn(64, {:palette => [0x0000FF, 0x00FF00]}).get(); }
        if (i == 5) { return drawn(8, {}).get(); }
        if (i == 6) { return Graphics.createBufferedBitmap({:bitmapResource => WatchUi.loadResource(Rez.Drawables.Small)}); }
        if (i == 7) { return [WatchUi.loadResource(Rez.Drawables.Small)]; }
        if (i == 8) { return {"a" => WatchUi.loadResource(Rez.Drawables.Small)}; }
        if (i == 9) { return [drawn(64, {}).get()]; }
        if (i == 10) { return WatchUi.loadResource(Rez.Drawables.Big); }
        if (i == 11) { return drawn(300, {}).get(); }
        return new Complications.Id(Complications.COMPLICATION_TYPE_HEART_RATE);
    }

    function attempt(i) {
        var key = "image" + i;
        var before = "";
        try { before = kindOf(Application.Storage.getValue(key)); } catch (e) { before = "threw " + e.getErrorMessage(); }
        var said = "";
        var back = null;
        try {
            Application.Storage.setValue(key, make(i));
            back = Application.Storage.getValue(key);
            said = kindOf(back);
        } catch (e) { said = "threw " + e.getErrorMessage(); }
        if (back instanceof Array) { back = back[0]; } else if (back instanceof Dictionary) { back = back["a"]; }
        mBack.add(back);
        mRows.add(said);
        System.println(NAMES[i] + ": " + said);
        System.println(NAMES[i] + " left by the last launch: " + before);
    }

    function onUpdate(dc) {
        if (mAt < NAMES.size()) { attempt(mAt); mAt++; WatchUi.requestUpdate(); }
        dc.setColor(0xFFFFFF, 0x000000);
        dc.clear();
        for (var i = 0; i < mRows.size(); i++) {
            var y = 50 + 28 * i;
            var ok = mRows[i].find("threw") == null;
            dc.setColor(ok ? 0x00FF00 : 0xFF5555, -1);
            dc.drawText(255, y, Graphics.FONT_XTINY, NAMES[i], Graphics.TEXT_JUSTIFY_RIGHT);
            if (mBack[i] == null || mBack[i] instanceof Complications.Id) { dc.drawText(270, y, Graphics.FONT_XTINY, mBack[i] == null ? "NO" : "YES", Graphics.TEXT_JUSTIFY_LEFT); continue; }
            dc.setClip(270, y, 60, 26);
            dc.drawBitmap(270, y, mBack[i]);
            dc.clearClip();
        }
    }
}
