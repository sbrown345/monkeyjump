import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// The fenix 9 Pro's AA seam page (MJ Probe 97807b5287, page 9) in small: two
// anti-aliased polygons sharing a horizontal edge, and a slanted edge.
class AaApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new AaView()]; }
}

class AaView extends WatchUi.View {
    function initialize() { View.initialize(); }
    var mode = 0;
    function sample(n as Number) as Void {
        mode = n;
        WatchUi.requestUpdate();
    }
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        if (mode > 0) {
            if (mode == 1) {
                var image = Graphics.createBufferedBitmap({ :width => 40, :height => 20 }).get();
                var tmp = Graphics.createBufferedBitmap({ :width => 40, :height => 20 }).get();
                image.getDc().setColor(0xffffff, 0xffffff);
                image.getDc().clear();
                tmp.getDc().drawBitmap(0, 0, image);
                var matrix = new Graphics.AffineTransform();
                matrix.setMatrix([0, -1, 110, 1, 0, 100]);
                dc.setClip(100, 100, 10, 10);
                dc.drawBitmap2(0, 0, image, { :transform => matrix, :filterMode => Graphics.FILTER_MODE_BILINEAR });
                dc.drawBitmap(100, 100, image);
                dc.drawScaledBitmap(100, 100, 20, 10, image);
                dc.drawOffsetBitmap(100, 100, 0, 0, 10, 10, image);
                dc.drawBitmap(120, 100, image);
                dc.clearClip();
            }
            return;
        }
        dc.setAntiAlias(true);
        dc.setColor(0x8A5A2E, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon([[150, 150], [300, 150], [300, 200], [150, 200]]);
        dc.fillPolygon([[150, 200], [300, 200], [300, 250], [150, 250]]);
        dc.fillPolygon([[320, 150], [400, 250], [320, 250]]);
        dc.setAntiAlias(false);
        var red = Graphics.createColor(0x80, 255, 0, 0);
        dc.setColor(red, Graphics.COLOR_BLACK);
        dc.fillRectangle(150, 300, 40, 20);
        dc.setFill(0xFF0000);
        dc.fillRectangle(200, 300, 40, 20);
        dc.setFill(red);
        dc.fillRectangle(250, 300, 40, 20);
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.fillRectangle(300, 300, 40, 20);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.fillRectangle(150, 340, 140, 20);
        var buf = Graphics.createBufferedBitmap({ :width => 40, :height => 20 }).get();
        buf.getDc().setFill(red);
        buf.getDc().fillRectangle(0, 0, 40, 20);
        dc.drawBitmap(150, 340, buf);
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(200, 340, buf);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
        dc.drawBitmap2(250, 340, buf, { :blendMode => Graphics.BLEND_MODE_ADDITIVE });
        var green = Graphics.createBufferedBitmap({ :width => 40, :height => 20 }).get();
        var gd = green.getDc();
        gd.setColor(0x00AA44, 0x00AA44);
        gd.clear();
        gd.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        gd.setFill(red);
        gd.fillRectangle(0, 0, 40, 20);
        dc.drawBitmap(300, 340, green);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.fillRectangle(150, 380, 90, 20);
        dc.setBlendMode(Graphics.BLEND_MODE_SOURCE);
        dc.drawBitmap(150, 380, buf);
        dc.setBlendMode(Graphics.BLEND_MODE_MULTIPLY);
        dc.drawBitmap(200, 380, buf);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
        var white = Graphics.createBufferedBitmap({ :width => 40, :height => 20 }).get();
        white.getDc().setColor(Graphics.COLOR_WHITE, Graphics.COLOR_WHITE);
        white.getDc().clear();
        dc.drawBitmap(250, 380, white);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.fillRectangle(200, 40, 41, 40);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.fillRectangle(300, 380, 40, 20);
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawScaledBitmap(300, 380, 40, 20, buf);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
        var jpeg = Application.loadResource(Rez.Drawables.PackedJpeg);
        if (jpeg != null) {
            dc.drawScaledBitmap(200, 40, 40, 40, jpeg);
        }
        dc.drawScaledBitmap(260, 40, 40, 40, Application.loadResource(Rez.Drawables.PackedPng));
        var wide = Application.loadResource(Rez.Drawables.WideJpeg);
        if (wide != null) {
            dc.drawBitmap(72, 100, wide);
        }
        var tall = Application.loadResource(Rez.Drawables.TallJpeg);
        if (tall != null) {
            dc.drawBitmap(100, 130, tall);
        }
    }
}
