import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

class M2Util {
    static function loadBuf(resId as ResourceId, w as Number, h as Number) as Graphics.BufferedBitmap {
        var bmp = Application.loadResource(resId) as WatchUi.BitmapResource;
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

class Mode7Band {
    private var mXf as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mOpts as Dictionary;
    private var mStrips as Number;
    private var mY0 as Array<Number>;
    private var mY1 as Array<Number>;
    private var mTint as Array<Number>;
    private var mCeiling as Boolean;

    function initialize(strips as Number, startY as Number, endY as Number, fogTint as Number, fogStrength as Float,
                        ceiling as Boolean, bilinear as Boolean) {
        mStrips = strips;
        mCeiling = ceiling;
        mOpts = {
            :transform => mXf,
            :tintColor => 0xFFFFFF,
            :filterMode => bilinear ? Graphics.FILTER_MODE_BILINEAR : Graphics.FILTER_MODE_POINT
        };
        mY0 = new Array<Number>[strips];
        mY1 = new Array<Number>[strips];
        mTint = new Array<Number>[strips];
        var span = (endY - startY).toFloat();
        if (!ceiling) {
            var prev = startY;
            for (var i = 0; i < strips; i++) {
                var t = (i + 1).toFloat() / strips.toFloat();
                var curve = t * Math.sqrt(t).toFloat();
                var next = startY + (span * curve).toNumber();
                if (next <= prev) { next = prev + 1; }
                if (i == strips - 1) { next = endY; }
                mY0[i] = prev;
                mY1[i] = next;
                var near = (i.toFloat() + 0.5) / strips.toFloat();
                var haze = (1.0 - near) * (1.0 - near) * fogStrength;
                mTint[i] = M2Util.lerpColor(0xFFFFFF, fogTint, haze);
                prev = next;
            }
        } else {
            var prevC = endY;
            for (var i = 0; i < strips; i++) {
                var t = (i + 1).toFloat() / strips.toFloat();
                var curve = t * Math.sqrt(t).toFloat();
                var nextC = endY - (span * curve).toNumber();
                if (nextC >= prevC) { nextC = prevC - 1; }
                if (i == strips - 1) { nextC = startY; }
                mY0[i] = nextC;
                mY1[i] = prevC;
                var near = (i.toFloat() + 0.5) / strips.toFloat();
                var haze = (1.0 - near) * (1.0 - near) * fogStrength;
                mTint[i] = M2Util.lerpColor(0xFFFFFF, fogTint, haze);
                prevC = nextC;
            }
        }
    }

    function draw(dc as Graphics.Dc, map as Graphics.BufferedBitmap, w as Number, horY as Float,
                  camX as Float, camY as Float, camH as Float, yaw as Float, focal as Float) as Void {
        var cx = w * 0.5;
        var fwdX = Math.cos(yaw).toFloat();
        var fwdY = Math.sin(yaw).toFloat();
        var rightX = -fwdY;
        var rightY = fwdX;
        var xf = mXf;
        var opts = mOpts;
        var y0Arr = mY0;
        var y1Arr = mY1;
        var tintArr = mTint;
        var n = mStrips;
        var ceil = mCeiling;

        for (var i = 0; i < n; i++) {
            var y0 = y0Arr[i];
            var y1 = y1Arr[i];
            var yMid = (y0 + y1) * 0.5;
            var dy = ceil ? (horY - yMid) : (yMid - horY);
            if (dy < 3.0) { dy = 3.0; }
            var z = camH * focal / dy;
            var sLat = focal / z;
            var sZ = dy / z;
            var a = sLat * rightX;
            var b = sLat * rightY;
            var c = ceil ? (sZ * fwdX) : (-sZ * fwdX);
            var d = ceil ? (sZ * fwdY) : (-sZ * fwdY);
            var u0 = camX + fwdX * z;
            var v0 = camY + fwdY * z;
            xf.setMatrix([a, b, cx - a * u0 - b * v0, c, d, yMid - c * u0 - d * v0]);
            opts[:tintColor] = tintArr[i];
            dc.setClip(0, y0, w, y1 - y0);
            dc.drawBitmap2(0, 0, map, opts);
        }
        dc.clearClip();
    }
}
