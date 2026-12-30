import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

class MirageUtil {
    // Decoded before it returns: a full pool throws here, where it can be caught. Later, in a draw, it would end the app.
    static function decoded(id as ResourceId) as WatchUi.BitmapResource {
        return (Application.loadResource(id) as Graphics.BitmapReference).get() as WatchUi.BitmapResource;
    }

    static function loadBuf(resId as ResourceId, w as Number, h as Number) as Graphics.BufferedBitmap {
        var bmp = decoded(resId);
        var buf = Graphics.createBufferedBitmap({:width => w, :height => h}).get() as Graphics.BufferedBitmap;
        var dc = buf.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.drawBitmap(0, 0, bmp);
        return buf;
    }

    static function lerpColor(c0 as Number, c1 as Number, t as Float) as Number {
        if (t <= 0.0) { return c0; }
        if (t >= 1.0) { return c1; }
        var r0 = (c0 >> 16) & 255;
        var g0 = (c0 >> 8) & 255;
        var b0 = c0 & 255;
        var r1 = (c1 >> 16) & 255;
        var g1 = (c1 >> 8) & 255;
        var b1 = c1 & 255;
        var r = (r0 + (r1 - r0) * t).toNumber();
        var g = (g0 + (g1 - g0) * t).toNumber();
        var b = (b0 + (b1 - b0) * t).toNumber();
        return (r << 16) | (g << 8) | b;
    }
}

const FINE_TIMES = 3;
const DETAIL_FLICKERS_BELOW = 1.0;

class Mode7Plane {
    private var mXf as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mOpts as Dictionary;
    private var mStrips as Number;
    private var mY0 as Array<Number>;
    private var mY1 as Array<Number>;
    private var mTint as Array<Number>;

    function initialize(strips as Number, horY as Number, endY as Number, fogTint as Number, fogStrength as Float) {
        mStrips = strips;
        mOpts = {:transform => mXf, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        mY0 = new Array<Number>[strips];
        mY1 = new Array<Number>[strips];
        mTint = new Array<Number>[strips];
        var span = (endY - horY).toFloat();
        var prev = horY;
        for (var i = 0; i < strips; i++) {
            var t = (i + 1).toFloat() / strips.toFloat();
            var curve = t * Math.sqrt(t).toFloat();
            var next = horY + (span * curve).toNumber();
            if (next <= prev) { next = prev + 1; }
            if (i == strips - 1) { next = endY; }
            mY0[i] = prev;
            mY1[i] = next;
            var near = (i.toFloat() + 0.5) / strips.toFloat();
            var haze = (1.0 - near) * (1.0 - near) * fogStrength;
            mTint[i] = MirageUtil.lerpColor(0xFFFFFF, fogTint, haze);
            prev = next;
        }
    }

    function draw(dc as Graphics.Dc, map as Graphics.BufferedBitmap, fine as Graphics.BufferedBitmap?, w as Number, horY as Float,
                  camX as Float, camY as Float, camH as Float, yaw as Float, focal as Float, bank as Float) as Void {
        var cx = w * 0.5;
        var fwdX = Math.cos(yaw).toFloat();
        var fwdY = Math.sin(yaw).toFloat();
        var rightX = -fwdY;
        var rightY = fwdX;
        var cr = Math.cos(bank).toFloat();
        var sr = Math.sin(bank).toFloat();
        var xf = mXf;
        var opts = mOpts;
        var y0Arr = mY0;
        var y1Arr = mY1;
        var tintArr = mTint;
        var n = mStrips;

        for (var i = 0; i < n; i++) {
            var y0 = y0Arr[i];
            var y1 = y1Arr[i];
            var yMid = (y0 + y1) * 0.5;
            var dy = yMid - horY;
            if (dy < 2.0) { dy = 2.0; }
            var z = camH * focal / dy;
            var sLat = focal / z;
            var sZ = dy / z;
            var a0 = sLat * rightX;
            var b0 = sLat * rightY;
            var c0 = -sZ * fwdX;
            var d0 = -sZ * fwdY;
            var a = cr * a0 - sr * c0;
            var b = cr * b0 - sr * d0;
            var c = sr * a0 + cr * c0;
            var d = sr * b0 + cr * d0;
            var u0 = camX + fwdX * z;
            var v0 = camY + fwdY * z;
            var ax = cx - sr * dy;
            var ay = horY + cr * dy;
            xf.setMatrix([a, b, ax - a * u0 - b * v0, c, d, ay - c * u0 - d * v0]);
            var ground = map;
            if (fine != null && sZ > DETAIL_FLICKERS_BELOW) {
                ground = fine;
                xf.scale(1.0 / FINE_TIMES, 1.0 / FINE_TIMES);
            }
            opts[:tintColor] = tintArr[i];
            dc.setClip(0, y0, w, y1 - y0);
            dc.drawBitmap2(0, 0, ground, opts);
        }
        dc.clearClip();
    }
}
