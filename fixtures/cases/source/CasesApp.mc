import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.SensorLogging;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// Storage "case" picks what the app does.
function isCase(name as String) as Boolean { return name.equals(Application.Storage.getValue("case")); }

function say(text as String) as Void {
    System.println(text);
    if (isCase("exit in " + text)) { System.exit(); }
}

class CasesApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); say("initialize"); }
    function onStart(state) { say("onStart"); }
    function onStop(state) { say("onStop"); }
    function getInitialView() { say("getInitialView"); return [new Named("A"), new Asked()]; }
}

class Named extends WatchUi.View {
    var mName as String;
    var mFirst as Timer.Timer = new Timer.Timer();
    var mSecond as Timer.Timer = new Timer.Timer();

    function initialize(name as String) { View.initialize(); mName = name; }

    function onLayout(dc) { say(mName + " onLayout"); }

    function onShow() {
        say(mName + " onShow");
        if (!mName.equals("A")) { return; }
        if (isCase("layers")) { addLayers(); }
        if (isCase("switch when covered")) { mFirst.start(method(:next), 1000, false); }
        if (isCase("exit after push")) {
            mFirst.start(method(:pushAndExit), 500, false);
            mSecond.start(method(:late), 501, false);
        }
    }

    function onHide() { say(mName + " onHide"); }

    function onUpdate(dc) {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        say(mName + " onUpdate");
    }

    function addLayers() as Void {
        for (var i = 0; i < 30; i++) {
            try {
                addLayer(new WatchUi.Layer({:locX => 0, :locY => 0, :width => 400, :height => 400}));
            } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
                say("no room for another layer");
                clearLayers();
                return;
            }
        }
        say("30 layers");
    }

    function next() as Void {
        say("switch");
        WatchUi.switchToView(new Named("B"), null, WatchUi.SLIDE_IMMEDIATE);
    }

    function pushAndExit() as Void {
        WatchUi.pushView(new Named("B"), null, WatchUi.SLIDE_IMMEDIATE);
        for (var i = 0; i < 3000; i++) {}
        say("exit");
        System.exit();
    }

    function late() as Void { say("late timer"); }
}

class Asked extends WatchUi.BehaviorDelegate {
    var mLogger as SensorLogging.SensorLogger?;
    var mSession as ActivityRecording.Session?;

    function initialize() { BehaviorDelegate.initialize(); }

    function onNextPage() as Boolean { say("next page"); return true; }

    function onSelect() as Boolean {
        say("select");
        if (isCase("bad getSize") || isCase("bad getValue")) {
            WatchUi.pushView(new WatchUi.Picker({:pattern => [new Broken()]}), new WatchUi.PickerDelegate(), WatchUi.SLIDE_IMMEDIATE);
        }
        if (isCase("elapsed time")) { say("elapsed " + Activity.getActivityInfo().elapsedTime); }
        if (isCase("record") && mSession == null) {
            mLogger = new SensorLogging.SensorLogger({:accelerometer => {:enabled => true}});
            mSession = ActivityRecording.createSession({:name => "Run", :sensorLogger => mLogger});
            mSession.start();
        } else if (isCase("record")) {
            mSession.save();
            say("samples " + mLogger.getStats().sampleCount);
        }
        if (isCase("old menu")) {
            var menu = new WatchUi.Menu();
            menu.setTitle(Rez.Strings.AppName);
            menu.addItem(Rez.Strings.Runs, :runs);
            menu.addItem("Walks", :walks);
            WatchUi.pushView(menu, new Chosen(), WatchUi.SLIDE_IMMEDIATE);
        }
        return true;
    }
}

class Chosen extends WatchUi.MenuInputDelegate {
    function initialize() { MenuInputDelegate.initialize(); }
    function onMenuItem(item as Symbol) as Void { say(item == :runs ? "runs chosen" : "walks chosen"); }
}

class Broken extends WatchUi.PickerFactory {
    function initialize() { PickerFactory.initialize(); }
    function getSize() as Number { return isCase("bad getSize") ? nothing().toNumber() : 2; }
    function getValue(index as Number) as Object? { return nothing().toNumber(); }
    function getDrawable(index as Number, selected as Boolean) as WatchUi.Drawable? { return null; }
    private function nothing() as Object? { return null; }
}
