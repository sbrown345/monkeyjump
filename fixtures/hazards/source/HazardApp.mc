import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Sensor;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// Each problem the fenix 9 Pro hit in practice, in one small app, so the
// simulator and `mj lint` can be tested against them:
//   - Sensor.getInfo() every frame (75-110 ms stall on the watch)
//   - a 20 ms timer (the watch's fastest is 50 ms)
//   - a full-screen fill with a tiny 6x3 BitmapTexture (hung the watch)
//   - a saved setting that crashes the app on every launch (START saves it)
//   - runaway loop (UP) -> watchdog
class HazardView extends WatchUi.View {
    var timer;
    var tex;
    var frames = 0;
    var allocatePoints = false;
    var checkPoints = false;
    var scratchPoint = [0, 0];
    function initialize() { View.initialize(); }
    function onShow() {
        timer = new Timer.Timer();
        timer.start(method(:tick), 20, true);
        var b = Graphics.createBufferedBitmap({ :width => 6, :height => 3 }).get();
        var bd = b.getDc();
        bd.setColor(0x202020, 0x000000);
        bd.clear();
        tex = new Graphics.BitmapTexture({ :bitmap => b });
    }
    function tick() as Void { WatchUi.requestUpdate(); }
    function onUpdate(dc as Dc) as Void {
        frames++;
        var info = Sensor.getInfo();
        dc.setColor(Graphics.COLOR_BLUE, Graphics.COLOR_BLACK);
        dc.clear();
        if (Application.Storage.getValue("crt") == true) {
            dc.setFill(tex);
            dc.fillRectangle(0, 0, 466, 466);
        }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; checkPoints && i < 30; i++) {
            var point = allocatePoints ? [i + 170, 190] : scratchPoint;
            point[0] = i + 170;
            point[1] = 190;
            dc.fillCircle(point[0], point[1], 1);
        }
        dc.drawText(233, 200, Graphics.FONT_MEDIUM, "frame " + frames + " ax " + (info.accel != null ? info.accel[0] : 0), Graphics.TEXT_JUSTIFY_CENTER);
    }
}

class HazardDelegate extends WatchUi.BehaviorDelegate {
    var view;
    function initialize(v) { BehaviorDelegate.initialize(); view = v; }
    function onNextPage() as Boolean {
        view.allocatePoints = view.checkPoints;
        view.checkPoints = true;
        return true;
    }
    function onSelect() as Boolean {
        Application.Storage.setValue("crt", true);
        Application.Storage.setValue("mode", 1);
        return true;
    }
    function onPreviousPage() as Boolean {
        var n = 0;
        while (true) { n++; }
        return true;
    }
}

class HazardApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function onStart(state as Dictionary?) as Void {
        var mode = Application.Storage.getValue("mode");
        System.println("mode " + mode);
        if (mode == 1) {
            var z = 0;
            System.println("bad " + (10 / z));
        }
    }
    function getInitialView() {
        var view = new HazardView();
        return [view, new HazardDelegate(view)];
    }
}

class HazardThing {
    var mDeclared = 0;
    function initialize() {}
}

// Declares the symbol, so the compiler accepts the assignment below (MJ Probe's bench views did the same).
class HazardOther {
    var mUndeclared = 0;
    function initialize() {}
}

// Sets a field HazardThing doesn't declare: the watch stops the app with Symbol Not Found.
function setUndeclaredOn(thing) {
    thing.mUndeclared = 1;
}
function setUndeclaredField() {
    var thing = new HazardThing();
    setUndeclaredOn(thing);
    return thing.mDeclared;
}

class HazardHidden {
    hidden var mSecret = 7;
    var mOpen = 1;
    function initialize() {}
    hidden function secretFn() { return 3; }
    hidden function put(key, value) { return key; }
    function own() { return mSecret + self.mSecret + secretFn(); }
    function peek(other) { return other.mSecret; }
}

class HazardHiddenChild extends HazardHidden {
    function initialize() { HazardHidden.initialize(); }
    function fromChild() { return mSecret + self.mSecret + secretFn(); }
}

// The fenix 9 Pro stops an app that reads another class's hidden field (Symbol Not Found).
function hiddenAllowed() {
    var h = new HazardHidden();
    var c = new HazardHiddenChild();
    return [h.own(), h.peek(new HazardHidden()), c.fromChild(), h.mOpen];
}
// Untyped, as WD Bench's view parameter was: the compiler rejects these when it knows the class.
function readHiddenOn(o) { return o.mSecret; }
function writeHiddenOn(o) { o.mSecret = 2; }
function callHiddenOn(o) { return o.secretFn(); }
function fillDictionary(o) { o.put(1, 2); }
function readHiddenField() { return readHiddenOn(new HazardHidden()); }
function writeHiddenField() { writeHiddenOn(new HazardHidden()); }
function callHiddenMethod() { return callHiddenOn(new HazardHidden()); }

// The fenix 9 Pro drew nothing where a buffer was copied out, cleared and copied back in one callback (firmware 8.26).
function hazardBuffer() as Graphics.BufferedBitmap {
    return Graphics.createBufferedBitmap({ :width => 40, :height => 40 }).get() as Graphics.BufferedBitmap;
}
function shiftGround(clearBetween, copyBack) {
    var ground = hazardBuffer(), spare = hazardBuffer();
    var groundDc = ground.getDc();
    spare.getDc().drawBitmap(0, 0, ground);
    if (clearBetween) { groundDc.clear(); }
    if (copyBack) { groundDc.drawBitmap(4, 0, spare); }
    return true;
}

// Shares a name with a hidden member: storing or passing the Symbol is fine, only the last function reaches the member.
class HazardKey {
    var key;
    function initialize() {}
    function same(x) { return x; }
    function choose() { self.key = same(:mSecret); return key; }
    function chooseThenRead(o) { var chosen = :mSecret; o.mOpen = 3; return chosen; }
    function writeHidden(o) { o.mSecret = same(:mOpen); }
}

// Each stops an app in Garmin's simulator.
function same(x) { return x; }
function hourOf24() { return momentAt(24, 0, 0); }
function minuteOf60() { return momentAt(0, 60, 0); }
function secondOf60() { return momentAt(0, 0, 60); }
function minuteBelow0() { return momentAt(1, -5, 0); }
function momentAt(hour, minute, second) {
    return Toybox.Time.Gregorian.moment({ :year => 2026, :month => 3, :day => 2, :hour => hour, :minute => minute, :second => second }).value();
}
function formatLoneDollar() { return Lang.format("$1$ costs US$", ["a"]); }
function formatNamed() { return Lang.format("$x$", ["a"]); }
function formatThreeDollars() { return Lang.format("$$$", ["a"]); }
function nullKeyGet() { var d = { 1 => 1 }; return d.get(same(null)); }
function nullKeyIndex() { var d = { 1 => 1 }; return d[same(null)]; }
function nullKeyHas() { var d = { 1 => 1 }; return d.hasKey(same(null)); }
function nullKeyPut() { var d = {}; d.put(same(null), 5); return d; }
function nullKeySet() { var d = {}; d[same(null)] = 5; return d; }
function nullKeyRemove() { var d = { 1 => 1 }; d.remove(same(null)); return d; }
function arrayBelow0() { return new [same(-1)]; }
function functionByIndex() { var thing = same(new HazardHidden()); return thing[:own]; }
function hiddenByIndex() { var thing = same(new HazardHidden()); return thing[:mSecret]; }
