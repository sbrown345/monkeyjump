import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// What Toybox refuses. Every case calls one API with one argument at an edge value and prints the
// exception, so a call mj lets through and Garmin's simulator throws on shows up as a changed line.
// Some calls end the app instead, past any catch: the case is saved first, and the next launch
// reports it as fatal and carries on after it. Garmin's simulator also ends the app when a callback
// returns after catching what came out of Method.invoke, so a finished case is saved as negative.
class ContractApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new ContractView()]; }
}

function thrown(e) as String {
    var name = "Exception";
    if (e instanceof Lang.InvalidValueException) { name = "InvalidValue"; }
    else if (e instanceof Lang.UnexpectedTypeException) { name = "UnexpectedType"; }
    else if (e instanceof Lang.ValueOutOfBoundsException) { name = "ValueOutOfBounds"; }
    else if (e instanceof Lang.InvalidOptionsException) { name = "InvalidOptions"; }
    else if (e instanceof Lang.OperationNotAllowedException) { name = "OperationNotAllowed"; }
    else if (e instanceof Graphics.InvalidPaletteException) { name = "InvalidPalette"; }
    return name + ": " + e.getErrorMessage();
}

function call(m, a) {
    switch (a.size()) {
        case 1: return m.invoke(a[0]);
        case 2: return m.invoke(a[0], a[1]);
        case 3: return m.invoke(a[0], a[1], a[2]);
        case 4: return m.invoke(a[0], a[1], a[2], a[3]);
        case 5: return m.invoke(a[0], a[1], a[2], a[3], a[4]);
        case 6: return m.invoke(a[0], a[1], a[2], a[3], a[4], a[5]);
        case 7: return m.invoke(a[0], a[1], a[2], a[3], a[4], a[5], a[6]);
    }
    return m.invoke();
}

class ContractView extends WatchUi.View {
    var mNames = ["-1", "0", "0.5", "-0.5", "5000", "nan"];
    var mEdges = [-1, 0, 0.5, -0.5, 5000, Math.sqrt(-1.0)];
    var mStep = 0;
    var mCase = 0;
    var mFatal = -1;
    var mDone = 0;
    var mTimer = new Timer.Timer();
    var mBuffer = Graphics.createBufferedBitmap({ :width => 64, :height => 64 }).get();
    var mBitmap = Graphics.createBufferedBitmap({ :width => 32, :height => 32 }).get();
    var mDc = mBuffer.getDc();
    var mMethods = [
        [:drawLine, "drawLine", [5, 5, 20, 20]],
        [:drawPoint, "drawPoint", [5, 5]],
        [:drawRectangle, "drawRectangle", [5, 5, 20, 20]],
        [:fillRectangle, "fillRectangle", [5, 5, 20, 20]],
        [:drawRoundedRectangle, "drawRoundedRectangle", [5, 5, 20, 20, 4]],
        [:fillRoundedRectangle, "fillRoundedRectangle", [5, 5, 20, 20, 4]],
        [:drawCircle, "drawCircle", [20, 20, 9]],
        [:fillCircle, "fillCircle", [20, 20, 9]],
        [:drawEllipse, "drawEllipse", [20, 20, 9, 5]],
        [:fillEllipse, "fillEllipse", [20, 20, 9, 5]],
        [:drawArc, "drawArc", [20, 20, 9, 0, 10, 90]],
        [:setClip, "setClip", [5, 5, 20, 20]],
        [:setPenWidth, "setPenWidth", [2]],
        [:setBlendMode, "setBlendMode", [0]],
        [:setFill, "setFill", [0xFF0000]],
        [:setStroke, "setStroke", [0xFF0000]],
        [:setColor, "setColor", [0xFF0000, 0]],
        [:drawBitmap, "drawBitmap", [5, 5, mBitmap]],
        [:drawScaledBitmap, "drawScaledBitmap", [5, 5, 20, 20, mBitmap]],
        [:drawOffsetBitmap, "drawOffsetBitmap", [5, 5, 4, 4, 8, 8, mBitmap]],
        [:drawText, "drawText", [5, 5, 0, "a", 0]],
        [:getTextDimensions, "getTextDimensions", ["a", 0]],
        [:getTextWidthInPixels, "getTextWidthInPixels", ["a", 0]],
        [:getFontHeight, "getFontHeight", [0]]
    ];
    var mOptions = [
        [:bitmapX, "bitmapX"], [:bitmapY, "bitmapY"], [:bitmapWidth, "bitmapWidth"], [:bitmapHeight, "bitmapHeight"], [:tintColor, "tintColor"], [:filterMode, "filterMode"]
    ];

    function initialize() {
        View.initialize();
        var at = Application.Storage.getValue("case");
        if (at != null && at > 0) { mFatal = at; mDone = at - 1; }
        else if (at != null) { mDone = -at; }
    }
    function onShow() { mTimer.start(method(:next), 50, true); }

    function next() as Void {
        if (mStep < mMethods.size()) { sweep(mMethods[mStep]); }
        else { others(mStep - mMethods.size()); }
        mStep++;
    }

    function report(name as String, m, args) as Void {
        mCase++;
        if (mCase <= mDone) { return; }
        var out = "ok";
        if (mCase == mFatal) { out = "fatal"; }
        else {
            Application.Storage.setValue("case", mCase);
            try { call(m, args); } catch (e) { out = thrown(e); }
            mDc.clearClip();
            mDc.setPenWidth(1);
            mDc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
        }
        System.println("= " + name + " " + out);
        Application.Storage.setValue("case", -mCase);
    }

    function sweep(row) as Void {
        var args = row[2];
        for (var i = 0; i < args.size(); i++) {
            if (!(args[i] instanceof Lang.Number)) { continue; }
            var was = args[i];
            for (var k = 0; k < mEdges.size(); k++) {
                args[i] = mEdges[k];
                report(row[1] + "#" + i + "=" + mNames[k], self has row[0] ? method(row[0]) : mDc.method(row[0]), args);
            }
            args[i] = was;
        }
    }

    // Called from Monkey C: an exception from a native method that invoke() calls itself can't be caught.
    function setPenWidth(w) { mDc.setPenWidth(w); }
    function drawOffsetBitmap(x, y, sx, sy, w, h, b) { mDc.drawOffsetBitmap(x, y, sx, sy, w, h, b); }
    function drawText(x, y, font, text, justify) { mDc.drawText(x, y, font, text, justify); }
    function getTextDimensions(text, font) { return mDc.getTextDimensions(text, font); }
    function getTextWidthInPixels(text, font) { return mDc.getTextWidthInPixels(text, font); }
    function getFontHeight(font) { return mDc.getFontHeight(font); }

    function points(n) {
        var pts = [];
        for (var i = 0; i < n; i++) { pts.add([32 + 20 * Math.cos(i * 6.28 / n), 32 + 20 * Math.sin(i * 6.28 / n)]); }
        return pts;
    }

    function offset(x, w) { mDc.drawOffsetBitmap(5, 5, x, 0, w, 8, mBitmap); }
    function drawOption(o) { mDc.drawBitmap2(0, 0, mBitmap, o); }
    function textureX(v) { return new Graphics.BitmapTexture({ :bitmap => mBitmap, :offsetX => v }); }
    function textureY(v) { return new Graphics.BitmapTexture({ :bitmap => mBitmap, :offsetY => v }); }
    function moveTexture(x, y) { new Graphics.BitmapTexture({ :bitmap => mBitmap }).setOffset(x, y); }
    function buffer(w, h) { return Graphics.createBufferedBitmap({ :width => w, :height => h }); }
    function antiAlias(palette, on) {
        var options = palette ? { :width => 8, :height => 8, :palette => [Graphics.COLOR_TRANSPARENT, 0xFF0000] } : { :width => 8, :height => 8 };
        Graphics.createBufferedBitmap(options).get().getDc().setAntiAlias(on);
    }
    function scaled(s) { var t = new Graphics.AffineTransform(); t.setToScale(s, 1.0); mDc.drawBitmap2(0, 0, mBitmap, { :transform => t }); }
    function flat() { var t = new Graphics.AffineTransform(); t.setToScale(0.0, 1.0); t.invert(); }
    function polygon(n) { mDc.fillPolygon(points(n)); }
    function vector(size) { return Graphics.getVectorFont({ :face => "RobotoCondensedRegular", :size => size }); }
    function timer(ms) { var t = new Timer.Timer(); t.start(method(:nothing), ms, false); t.stop(); }
    function nothing() as Void {}

    function others(at) as Void {
        switch (at) {
            case 0:
                for (var o = 0; o < mOptions.size(); o++) {
                    for (var k = 0; k < mEdges.size(); k++) {
                        report("drawBitmap2:" + mOptions[o][1] + "=" + mNames[k], method(:drawOption), [{ mOptions[o][0] => mEdges[k] }]);
                    }
                }
                break;
            case 1:
                for (var k = 0; k < mEdges.size(); k++) {
                    report("BitmapTexture:offsetX=" + mNames[k], method(:textureX), [mEdges[k]]);
                    report("BitmapTexture:offsetY=" + mNames[k], method(:textureY), [mEdges[k]]);
                    report("setOffset#0=" + mNames[k], method(:moveTexture), [mEdges[k], 0]);
                    report("setOffset#1=" + mNames[k], method(:moveTexture), [0, mEdges[k]]);
                }
                break;
            case 2:
                for (var k = 0; k < mEdges.size(); k++) {
                    report("setToScale#0=" + mNames[k], method(:scaled), [mEdges[k]]);
                }
                report("invert flat", method(:flat), []);
                break;
            case 3:
                var counts = [0, 1, 2, 3, 64, 65, 100];
                for (var k = 0; k < counts.size(); k++) { report("fillPolygon points=" + counts[k], method(:polygon), [counts[k]]); }
                break;
            case 4:
                for (var k = 0; k < mEdges.size(); k++) { report("getVectorFont:size=" + mNames[k], method(:vector), [mEdges[k]]); }
                break;
            case 5:
                for (var k = 0; k < mEdges.size(); k++) { report("Timer.start#1=" + mNames[k], method(:timer), [mEdges[k]]); }
                break;
            case 6:
                for (var k = 0; k < 4; k++) {
                    report("createBufferedBitmap:width=" + mNames[k], method(:buffer), [mEdges[k], 8]);
                    report("createBufferedBitmap:height=" + mNames[k], method(:buffer), [8, mEdges[k]]);
                }
                break;
            case 7:
                var spans = [[31, 1], [32, 1], [33, 1], [24, 8], [25, 8], [31, 8], [0, 32], [0, 33], [32, 0], [-4, 40], [-40, 8], [4, -8]];
                for (var k = 0; k < spans.size(); k++) { report("drawOffsetBitmap x=" + spans[k][0] + " width=" + spans[k][1], method(:offset), spans[k]); }
                break;
            case 8:
                var ways = [[false, false], [false, true], [true, false], [true, true]];
                for (var k = 0; k < ways.size(); k++) { report("setAntiAlias palette=" + ways[k][0] + " on=" + ways[k][1], method(:antiAlias), ways[k]); }
                break;
            case 9:
                Application.Storage.deleteValue("case");
                System.println("done");
                mTimer.stop();
        }
    }
}
