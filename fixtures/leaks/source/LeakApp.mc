import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

class Node {
    var other;
    var weight;
    function initialize() { weight = new [2000]; }
    function hello() as Void { }
}

class Scene {
    var actor;
    private var mPixels;
    function initialize() {
        actor = new Actor(self);
        mPixels = Graphics.createBufferedBitmap({ :width => 600, :height => 600 }).get();
    }
    function close() { actor = null; }
}

class Actor {
    var scene;
    function initialize(owner) { scene = owner; }
}

class Page extends WatchUi.View {
    var weight;
    var delegate;
    var callback;
    function initialize() { View.initialize(); weight = new [2000]; }
    function hello() as Void { }
}

class PageDelegate extends WatchUi.BehaviorDelegate {
    var page;
    function initialize(view) { BehaviorDelegate.initialize(); page = view; }
}

// One case per timer tick, measured on the next tick: does the memory come back once the app drops it?
class LeakView extends WatchUi.View {
    var cases = [:nothing, :pair, :itself, :ownMethod, :throughArray, :throughDictionary, :weakLink, :brokenLink, :stoppedTimer];
    var names = ["nothing", "pair", "itself", "own method", "through an Array", "through a Dictionary", "weak link", "broken link", "stopped timer"];
    var pages = ["page", "page and delegate", "page holds its delegate", "page holds its own method"];
    var scenes = 0;
    var ranOut = false;
    var step = 0;
    var before = 0;
    var timer;
    var hoard = [];
    function initialize() { View.initialize(); }
    function onLayout(dc as Dc) as Void {
        timer = new Timer.Timer();
        timer.start(method(:tick), 100, true);
    }
    function used() { return System.getSystemStats().usedMemory; }
    function kept() { return used() - before > 5000; }

    function nothing() { var a = new Node(); a.weight[0] = 1; }
    function pair() { var a = new Node(); var b = new Node(); a.other = b; b.other = a; }
    function itself() { var a = new Node(); a.other = a; }
    function ownMethod() { var a = new Node(); a.other = a.method(:hello); }
    function throughArray() { var a = new Node(); a.other = [a]; }
    function throughDictionary() { var a = new Node(); a.other = { "node" => a }; }
    function weakLink() { var a = new Node(); var b = new Node(); a.other = b; b.other = a.weak(); }
    function brokenLink() { var a = new Node(); var b = new Node(); a.other = b; b.other = a; a.other = null; }
    function stoppedTimer() { var a = new Node(); var t = new Timer.Timer(); a.other = t; t.start(a.method(:hello), 1000, true); t.stop(); }

    function tick() as Void {
        var at = step;
        step++;
        if (at <= cases.size()) {
            if (at > 0) { System.println(names[at - 1] + " kept=" + kept()); }
            before = used();
            if (at < cases.size()) { method(cases[at]).invoke(); }
            return;
        }
        at -= cases.size() + 1;
        if (at < pages.size() * 5) {
            var page = at / 5;
            if (at % 5 == 0) {
                before = used();
                open(page);
            } else if (at % 5 == 2) {
                WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            } else if (at % 5 == 4) {
                System.println(pages[page] + " kept=" + kept());
            }
            return;
        }
        at -= pages.size() * 5;
        if (at < 40) {
            load(at >= 20);
            if (at % 20 == 19) {
                System.println((at < 20 ? "closed" : "dropped") + " scenes ran out of graphics memory=" + ranOut);
            }
            return;
        }
        timer.stop();
        System.println("done");
    }
    function open(page) {
        var view = new Page();
        var delegate = page > 0 ? new PageDelegate(view) : null;
        if (page == 2) { view.delegate = delegate; }
        if (page == 3) { view.callback = view.method(:hello); }
        WatchUi.pushView(view, delegate, WatchUi.SLIDE_IMMEDIATE);
    }
    function load(leak) {
        try {
            var scene = new Scene();
            if (!leak) { scene.close(); }
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            ranOut = true;
        }
    }
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
    }
}

class LeakDelegate extends WatchUi.BehaviorDelegate {
    var view;
    function initialize(v) { BehaviorDelegate.initialize(); view = v; }
    function onSelect() as Boolean {
        view.timer.stop();
        view.hoard.add(Graphics.createBufferedBitmap({ :width => 800, :height => 400 }).get());
        return true;
    }
}

class LeakApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var view = new LeakView();
        return [view, new LeakDelegate(view)];
    }
}
