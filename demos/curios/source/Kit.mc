import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

typedef Looks as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode, :tintColor as Graphics.ColorType };
typedef SliceLooks as {
    :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number,
    :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode, :tintColor as Graphics.ColorType
};

typedef Placing as [Float, Float, Float, Float, Float, Float];

const TURN = 6.2831853;

module Kit {
    var indexColours as Array<Number>?;

    function numberColours() as Array<Number> {
        var made = indexColours;
        if (made == null) {
            made = new Array<Number>[256];
            for (var i = 0; i < 256; i++) {
                made[i] = ((i >> 5) * 32) << 16 | (((i >> 2) & 7) * 32) << 8 | (i & 3) * 64;
            }
            indexColours = made;
        }
        return made;
    }

    // Decoded before it returns: a full pool throws here, where it can be caught. Later, in a draw, it would end the app.
    function stock(id as ResourceId) as WatchUi.BitmapResource {
        return (WatchUi.loadResource(id) as Graphics.BitmapReference).get() as WatchUi.BitmapResource;
    }

    function tables(id as ResourceId) as Array<Array<Number>> {
        return Application.loadResource(id) as Array<Array<Number>>;
    }

    // A picture of palette numbers. They are copied while the buffer still has the colours they were saved as.
    function numbered(id as ResourceId, palette as Array<Number>) as Graphics.BufferedBitmap {
        var from = stock(id);
        var buffer = Graphics.createBufferedBitmap({:width => from.getWidth(), :height => from.getHeight(), :palette => numberColours()}).get() as Graphics.BufferedBitmap;
        buffer.getDc().drawBitmap(0, 0, from);
        buffer.setPalette(palette);
        return buffer;
    }

    function solid(id as ResourceId) as Graphics.BufferedBitmap {
        var from = stock(id);
        var buffer = Graphics.createBufferedBitmap({:width => from.getWidth(), :height => from.getHeight()}).get() as Graphics.BufferedBitmap;
        buffer.getDc().drawBitmap(0, 0, from);
        return buffer;
    }

    function cutout(id as ResourceId, blending as Graphics.AlphaBlending) as Graphics.BufferedBitmap {
        var from = stock(id);
        var buffer = Graphics.createBufferedBitmap({:width => from.getWidth(), :height => from.getHeight(), :alphaBlending => blending}).get() as Graphics.BufferedBitmap;
        var dc = buffer.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.drawBitmap(0, 0, from);
        return buffer;
    }

    function cutouts(ids as Array<ResourceId>, blending as Graphics.AlphaBlending) as Array<Graphics.BufferedBitmap> {
        var all = new Array<Graphics.BufferedBitmap>[ids.size()];
        for (var i = 0; i < all.size(); i++) { all[i] = cutout(ids[i], blending); }
        return all;
    }

    function looks() as Looks {
        return {:transform => new Graphics.AffineTransform(), :filterMode => Graphics.FILTER_MODE_BILINEAR, :tintColor => 0xFFFFFF};
    }

    function sliceLooks() as SliceLooks {
        return {:bitmapX => 0, :bitmapY => 0, :bitmapWidth => 1, :bitmapHeight => 1, :transform => new Graphics.AffineTransform(), :filterMode => Graphics.FILTER_MODE_BILINEAR, :tintColor => 0xFFFFFF};
    }

    // Draws a picture stretched into this box.
    function put(dc as Graphics.Dc, picture as Graphics.BufferedBitmap, look as Looks, x as Float, y as Float, wide as Float, high as Float, tint as Graphics.ColorType) as Void {
        (look[:transform] as Graphics.AffineTransform).setMatrix([wide / picture.getWidth(), 0.0, x, 0.0, high / picture.getHeight(), y]);
        look[:tintColor] = tint;
        dc.drawBitmap2(0, 0, picture, look);
    }

    // Draws a picture turned round its own middle.
    function spin(dc as Graphics.Dc, picture as Graphics.BufferedBitmap, look as Looks, x as Float, y as Float, scale as Float, angle as Float, tint as Graphics.ColorType) as Void {
        var c = Math.cos(angle).toFloat() * scale;
        var s = Math.sin(angle).toFloat() * scale;
        var w = picture.getWidth() * 0.5;
        var h = picture.getHeight() * 0.5;
        (look[:transform] as Graphics.AffineTransform).setMatrix([c, -s, x - c * w + s * h, s, c, y - s * w - c * h]);
        look[:tintColor] = tint;
        dc.drawBitmap2(0, 0, picture, look);
    }

    function grey(level as Float) as Number {
        var v = level < 0 ? 0 : level > 1 ? 255 : (level * 255).toNumber();
        return v << 16 | v << 8 | v;
    }

    function mix(from as Number, to as Number, part as Float) as Number {
        if (part <= 0) { return from; }
        if (part >= 1) { return to; }
        var k = (part * 256).toNumber();
        var j = 256 - k;
        return (((from >> 16 & 255) * j + (to >> 16 & 255) * k) >> 8) << 16
            | (((from >> 8 & 255) * j + (to >> 8 & 255) * k) >> 8) << 8
            | ((from & 255) * j + (to & 255) * k) >> 8;
    }

    function wrap(value as Float, size as Float) as Float {
        return (value - Math.floor(value / size) * size).toFloat();
    }

    function roll() as Float {
        return (Math.rand() & 0xFFFF) / 65536.0;
    }
}

// One curio. Its pictures live only as long as it is on show.
class Curio {
    var w as Number;
    var h as Number;
    var time as Float = 0.0;

    function initialize(wide as Number, high as Number) {
        w = wide;
        h = high;
    }

    function update(dt as Float) as Void {}
    function draw(dc as Graphics.Dc) as Void {}
    function press() as Void {}
    function tap(x as Number, y as Number) as Void { press(); }
}
