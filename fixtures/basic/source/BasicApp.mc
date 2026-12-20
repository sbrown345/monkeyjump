import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// Fixture for the monkeyjump VM. Exercises the language (classes, inheritance,
// containers, strings, exceptions, closures via method()) and the core Toybox
// surface (Dc drawing, timers, input delegates, Storage). Prints a line per
// self-test so the VM's output can be compared with Garmin's simulator.

class Shape {
    var name as String;
    function initialize(n as String) { name = n; }
    function area() as Float { return 0.0; }
    function describe() as String { return name + ":" + area().format("%.1f"); }
}

class Rect extends Shape {
    var w as Number;
    var h as Number;
    function initialize(w_ as Number, h_ as Number) {
        Shape.initialize("rect");
        w = w_;
        h = h_;
    }
    function area() as Float { return (w * h).toFloat(); }
}

class Circle extends Shape {
    var r as Float;
    function initialize(r_ as Float) {
        Shape.initialize("circle");
        r = r_;
    }
    function area() as Float { return 3.14159 * r * r; }
}

module Util {
    const SCALE = 3;
    var counter = 0;
    function bump(n as Number) as Number {
        counter += n;
        return counter * SCALE;
    }
}

class BasicView extends WatchUi.View {
    var frames = 0;
    var keys = 0;
    var lastKey = "none";
    var timer as Timer.Timer?;

    function initialize() { View.initialize(); }

    function onShow() as Void {
        timer = new Timer.Timer();
        timer.start(method(:tick), 100, true);
    }

    function onHide() as Void {
        if (timer != null) { timer.stop(); }
    }

    function tick() as Void {
        frames++;
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(233, 233, 100);
        dc.setColor(0x00FF00, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(100, 300, 266, 40);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawLine(0, 0, 465, 465);
        dc.fillPolygon([[233, 40], [260, 90], [206, 90]]);
        dc.drawText(233, 380, Graphics.FONT_SMALL, "f" + frames + " k" + keys + " " + lastKey, Graphics.TEXT_JUSTIFY_CENTER);
    }
}

class BasicDelegate extends WatchUi.BehaviorDelegate {
    var view as BasicView;
    function initialize(v as BasicView) {
        BehaviorDelegate.initialize();
        view = v;
    }
    function onKey(evt as KeyEvent) as Boolean {
        view.keys++;
        view.lastKey = "key" + evt.getKey();
        System.println("KEY " + evt.getKey());
        WatchUi.requestUpdate();
        return true;
    }
    function onTap(evt as ClickEvent) as Boolean {
        var c = evt.getCoordinates();
        System.println("TAP " + c[0] + "," + c[1]);
        return true;
    }
}

class BasicApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function onStart(state as Dictionary?) as Void {
        selfTest();
    }

    function selfTest() as Void {
        // arithmetic and types
        var a = 7, b = 3;
        System.println("ARITH " + (a + b) + " " + (a - b) + " " + (a * b) + " " + (a / b) + " " + (a % b) + " " + (a << 2) + " " + (a >> 1) + " " + (a & b) + " " + (a | b) + " " + (a ^ b));
        System.println("FLOAT " + (7.0 / 2) + " " + (1.5 * 2).format("%.2f") + " " + (10 / 4.0));
        System.println("LONG " + (2147483647l + 1) + " " + (5l * 3));
        System.println("DOUBLE " + (1.0d / 3).format("%.6f"));
        System.println("CMP " + (a > b) + " " + (a == 7) + " " + (a != b) + " " + (a <= b) + " " + (null == null));
        // strings
        var s = "Hello, World";
        System.println("STR " + s.length() + " " + s.substring(0, 5) + " " + s.find("World") + " " + s.toUpper() + " " + s.toLower());
        System.println("CHAR " + 'A' + " " + s.toCharArray()[1] + " " + ('a'.toNumber()));
        System.println("CONV " + "42".toNumber() + " " + "3.5".toFloat() + " " + 65.toChar() + " " + 255.format("%02X"));
        // arrays and dictionaries
        var arr = [1, 2, 3] as Array<Number>;
        arr.add(4);
        arr.addAll([5, 6]);
        arr.remove(2);
        System.println("ARR " + arr.size() + " " + arr + " " + arr.indexOf(4) + " " + arr.slice(1, 3));
        var dict = { "a" => 1, :b => 2, 3 => "three" };
        dict.put("d", 4);
        System.println("DICT " + dict.size() + " " + dict["a"] + " " + dict[:b] + " " + dict[3] + " " + dict.hasKey("d") + " " + dict.get("zz"));
        var bytes = new [4]b;
        bytes[0] = 0xFF;
        bytes[1] = 0x10;
        System.println("BYTES " + bytes.size() + " " + bytes[0] + " " + bytes[1]);
        var arr2 = new Array<Number>[3];
        arr2[1] = 9;
        System.println("NEWA " + arr2);
        // objects and polymorphism
        var shapes = [new Rect(3, 4), new Circle(2.0)] as Array<Shape>;
        for (var i = 0; i < shapes.size(); i++) {
            System.println("SHAPE " + shapes[i].describe() + " " + (shapes[i] instanceof Rect));
        }
        // modules
        Util.bump(2);
        System.println("MODULE " + Util.bump(3) + " " + Util.counter + " " + Util.SCALE);
        // control flow
        var sum = 0;
        var j = 0;
        while (true) {
            j++;
            if (j % 2 == 0) { continue; }
            if (j > 9) { break; }
            sum += j;
        }
        do { sum += 100; } while (sum < 0);
        switch (sum) {
            case 125: System.println("SWITCH 125"); break;
            default: System.println("SWITCH other " + sum);
        }
        var t = sum > 100 ? "big" : "small";
        System.println("TERNARY " + t);
        // exceptions
        try {
            throw new Lang.InvalidValueException("bad");
        } catch (e instanceof Lang.InvalidValueException) {
            System.println("CATCH " + e.getErrorMessage());
        } finally {
            System.println("FINALLY");
        }
        // method references and has checks
        var m = method(:helper);
        System.println("METHOD " + m.invoke(5));
        System.println("HAS " + (self has :helper) + " " + (self has :nothing) + " " + (Toybox has :Graphics));
        // math & system
        System.println("MATH " + Toybox.Math.sqrt(16) + " " + Toybox.Math.floor(2.7) + " " + (-5).abs());
        var settings = System.getDeviceSettings();
        System.println("DEVICE " + settings.screenWidth + "x" + settings.screenHeight + " " + settings.screenShape);
        // storage
        Application.Storage.setValue("k", 42);
        System.println("STORAGE " + Application.Storage.getValue("k"));
        var list = WatchUi.loadResource(Rez.JsonData.List) as Array;
        var table = WatchUi.loadResource(Rez.JsonData.Table) as Dictionary;
        System.println("JSON " + list + " " + (list[2] instanceof Float) + " " + table["a"] + table["b"] + table["d"] + " " + (list == WatchUi.loadResource(Rez.JsonData.List)));
        System.println("DONE");
    }

    function helper(x as Number) as Number { return x * 11; }

    function bufferedBitmapBytes(keepRef as Boolean) as Number {
        var keep = new [100];
        var used = System.getSystemStats().usedMemory;
        for (var i = 0; i < keep.size(); i++) {
            var ref = Graphics.createBufferedBitmap({ :width => 8, :height => 8 });
            keep[i] = keepRef ? ref : ref.get();
        }
        return (System.getSystemStats().usedMemory - used) / keep.size();
    }

    function poolChurn(keep as Number) as Number {
        for (var i = 0; i < 10; i++) {
            var ref = Graphics.createBufferedBitmap({ :width => 400, :height => 400 });
            if (i < keep) { gPool.add(ref); }
        }
        return gPool.size();
    }

    function poolIcons() as Void {
        WatchUi.pushView(new PoolIcons(), null, WatchUi.SLIDE_IMMEDIATE);
    }

    function poolSurface(w as Number, h as Number, depth as Number, alpha as Number, colors as Number) as Void {
        var opts = {:width => w, :height => h};
        if (depth > 0) { opts[:colorDepth] = depth; }
        if (alpha >= 0) { opts[:alphaBlending] = alpha; }
        if (colors > 0) {
            var palette = [];
            for (var j = 0; j < colors; j++) { palette.add(j * 0x010101); }
            opts[:palette] = palette;
        }
        gPool.add(Graphics.createBufferedBitmap(opts).get());
    }

    function poolDrop() as Void { gPool = []; }

    function getInitialView() as [Views] or [Views, InputDelegates] {
        var v = new BasicView();
        return [v, new BasicDelegate(v)];
    }
}

var gPool = [];

class PoolIcons extends WatchUi.View {
    var first = WatchUi.loadResource(Rez.Drawables.LauncherIcon);
    var second = WatchUi.loadResource(Rez.Drawables.LauncherIcon);

    function initialize() { View.initialize(); }

    function onUpdate(dc as Dc) as Void {
        dc.drawBitmap(120, 180, first);
        dc.drawBitmap(240, 180, second);
    }
}
