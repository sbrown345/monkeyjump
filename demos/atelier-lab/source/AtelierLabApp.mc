import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

class AtelierLabApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        return opened();
    }
}

class Input extends WatchUi.InputDelegate {
    private var view as Studies;
    private var lastTap as Number = -500;

    function initialize(v as Studies) {
        InputDelegate.initialize();
        view = v;
    }

    function onKey(e as WatchUi.KeyEvent) as Boolean {
        var key = e.getKey();
        if (key == WatchUi.KEY_ESC) { System.exit(); }
        else if (key == WatchUi.KEY_ENTER) { view.paint = !view.paint; }
        else if (view.paint && key == WatchUi.KEY_UP) { view.zoom = !view.zoom; }
        else if (view.paint && key == WatchUi.KEY_DOWN) { view.toggleStrokes(); }
        else if (key == WatchUi.KEY_UP || key == WatchUi.KEY_DOWN) { view.steer(key == WatchUi.KEY_UP ? 1 : -1); }
        else { return false; }
        return true;
    }

    function onTap(e as WatchUi.ClickEvent) as Boolean {
        lastTap = System.getTimer();
        var point = e.getCoordinates();
        var x = point[0];
        if (view.paint && point[1] >= 363) { view.zoom = !view.zoom; }
        else if (view.paint && point[1] > 100) { view.target = x; }
        else if (view.paint && x >= 233) { view.toggleStrokes(); }
        else if (view.paint || (x > 150 && x < 316)) { view.paint = !view.paint; }
        else { view.steer(x < 233 ? -1 : 1); }
        return true;
    }

    function onRelease(e as WatchUi.ClickEvent) as Boolean {
        if (System.getTimer() - lastTap > 180) { return onTap(e); }
        return true;
    }
}

class Studies extends WatchUi.View {
    var paint as Boolean = false;
    var target as Number = 233;
    var split as Number = 233;
    private var detail as Graphics.BufferedBitmap;
    private var tags as Array<Graphics.BufferedBitmap> = [];
    var zoom as Boolean = false;
    private var isolated as Boolean = false;
    var loaded as Number = 0;
    var rows as Number = 0;
    private var layers as Array<Graphics.BufferedBitmap> = [];
    private var motion as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var slide as {:transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode};
    private var preview as WatchUi.BitmapResource?;
    private var brush as Graphics.FontType;
    private var relief as Graphics.BufferedBitmap;
    private var ink as Array<Number> = [0, 0x080001, 0x100002, 0x180003, 0x200004,
        0x280005, 0x300006, 0x380007, 0x400100];
    private var until as Number = 0;
    private var direction as Number = 1;
    private var shift as Float = 0.0f;

    function initialize() {
        View.initialize();
        slide = {:transform => motion, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        preview = decoded(Rez.Drawables.Preview);
        for (var i = 0; i < 6; i++) {
            var plane = (i == 0 || i >= 4)
                ? Graphics.createBufferedBitmap({:width => 480, :height => 480, :colorDepth => 16}).get() as Graphics.BufferedBitmap
                : Graphics.createBufferedBitmap({:width => 480, :height => 480}).get() as Graphics.BufferedBitmap;
            var dc = plane.getDc();
            dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
            dc.clear();
            layers.add(plane);
        }
        detail = Graphics.createBufferedBitmap({:width => 156, :height => 156, :colorDepth => 16}).get() as Graphics.BufferedBitmap;
        brush = WatchUi.loadResource(Rez.Fonts.Brush) as Graphics.FontType;
        relief = Graphics.createBufferedBitmap({:width => 480, :height => 480, :palette => ink}).get() as Graphics.BufferedBitmap;
        var pen = relief.getDc();
        pen.setColor(0, 0);
        pen.clear();
    }

    function steer(sign as Number) as Void {
        direction = sign;
        until = System.getTimer() + 1500;
    }

    function toggleStrokes() as Void {
        isolated = !isolated;
        if (target > 244) { target = 233; }
    }

    private function build() as Void {
        if (tags.size() < 6) {
            tags.add(tag(["Original", "Oil paint", "3x detail", "Zoom out", "Strokes", "4 sliding layers"][tags.size()]));
        }
        if (loaded < STRIPS.size()) {
            while (STRIPS[loaded] == null) { loaded++; }
            var tile = decoded(STRIPS[loaded] as ResourceId);
            layers[loaded / 16].getDc().drawBitmap(0, (loaded % 16) * 30, tile);
            loaded++;
        } else if (rows < 80) {
            var pen = relief.getDc();
            var start = System.getTimer();
            do {
                var line = strokes(rows);
                for (var j = 0; j < 8; j++) {
                    pen.setColor(ink[j + 1], Graphics.COLOR_TRANSPARENT);
                    pen.drawText((rows % 2) * 3, rows * 6 - 1, brush, line[j], Graphics.TEXT_JUSTIFY_LEFT);
                }
                rows++;
            } while (rows < 80 && System.getTimer() - start < 16);
        }
    }

    private function tag(title as String) as Graphics.BufferedBitmap {
        var font = Graphics.FONT_XTINY;
        var half = relief.getDc().getTextWidthInPixels(title, font) / 2 + 13;
        var image = Graphics.createBufferedBitmap({:width => 2*half, :height => 38}).get() as Graphics.BufferedBitmap;
        var dc = image.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.setFill(0xe4121022);
        dc.fillRoundedRectangle(0, 0, half*2, 38, 19);
        dc.setColor(0xffecc0, Graphics.COLOR_TRANSPARENT);
        dc.drawText(half, 19, font, title, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        return image;
    }

    private function label(dc as Graphics.Dc, x as Number, y as Number, index as Number) as Void {
        var image = tags[index];
        dc.drawBitmap(x - image.getWidth()/2, y - 19, image);
    }

    private function painting(dc as Graphics.Dc, now as Number) as Void {
        var delta = target - split;
        split += (delta > -6 && delta < 6) ? delta : delta / 5;
        var cropX = 229;
        var cropY = 221;
        if (split > 0) {
            dc.setClip(0, 0, split, 466);
            if (zoom) { dc.drawScaledBitmap(-3*cropX, -3*cropY, 1440, 1440, layers[4]); }
            else { dc.drawBitmap(-7, -7, layers[4]); }
        }
        if (split < 466) {
            dc.setClip(split, 0, 466 - split, 466);
            var surface = zoom ? detail.getDc() : dc;
            var x = zoom ? -cropX : -7;
            var y = zoom ? -cropY : -7;
            if (isolated) {
                surface.setColor(0x151127, 0x151127);
                surface.fillRectangle(0, 0, 466, 466);
            } else {
                surface.drawBitmap(x, y, layers[5]);
            }
            if (rows == 80) {
                ink[0] = Graphics.COLOR_TRANSPARENT;
                for (var j = 0; j < 8; j++) {
                    var a = Math.cos(now * 0.0014 - j * Math.PI / 8);
                    var value = (83 * a * a * a * a * a * a).toNumber();
                    if (isolated) { value = 46 + value * 2; }
                    ink[j + 1] = ((value & 248) << 16) | (((value * 7 / 8) & 252) << 8) | ((value * 5 / 8) & 248) | ((j + 1) & 7) | (((j + 1) >> 3) << 8);
                }
                relief.setPalette(ink);
                surface.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
                surface.drawBitmap(x, y, relief);
                surface.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
            }
            if (zoom) { dc.drawScaledBitmap(0, 0, 468, 468, detail); }
        }
        dc.clearClip();
        dc.setPenWidth(3);
        dc.setColor(0x25192a, Graphics.COLOR_TRANSPARENT);
        dc.drawLine(split, 0, split, 466);
        dc.setPenWidth(1);
        dc.setColor(0xffdc90, Graphics.COLOR_TRANSPARENT);
        dc.drawLine(split, 0, split, 466);
        if (split >= 222) { label(dc, 152, 70, 0); }
        if (split <= 244) { label(dc, 314, 70, isolated ? 4 : 1); }
        label(dc, 233, 395, zoom ? 3 : 2);
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        try {
            frame(dc);
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            new Waiting().takeOver();
        }
    }

    private function frame(dc as Graphics.Dc) as Void {
        var now = System.getTimer();
        var goal = now < until ? direction * 0.89f + Math.sin(now * 0.0025).toFloat() * 0.11f : Math.sin(now * 0.0012).toFloat();
        shift += (goal - shift) * 0.11f;
        build();
        if (loaded >= 64) { preview = null; }
        if (loaded < 64) {
            var zoom = loaded / 5;
            dc.drawScaledBitmap(-zoom, -zoom, 466 + 2 * zoom, 466 + 2 * zoom, preview as WatchUi.BitmapResource);
            dc.setColor(0xffdc84, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(3);
            dc.drawArc(233, 233, 229, Graphics.ARC_CLOCKWISE, 90, 90 - loaded * 360 / 64);
        } else if (paint && loaded >= STRIPS.size()) {
            painting(dc, now);
        } else {
            for (var i = 0; i < 4; i++) {
                if (i == 1) {
                    dc.drawBitmap(-7, -7, layers[i]);
                } else {
                    motion.setToTranslation(shift * (i * 6 - 6), 0.0f);
                    dc.drawBitmap2(-7, -7, layers[i], slide);
                }
            }
            label(dc, 233, 395, 5);
        }
        WatchUi.requestUpdate();
    }
}
