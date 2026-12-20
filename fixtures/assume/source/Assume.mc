import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class AssumeView extends WatchUi.View {
    var work = 0;
    var frames = 0;
    var sum = 0;

    function initialize() { View.initialize(); }

    function onUpdate(dc as Dc) as Void {
        frames++;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        sum += logic(work);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(100 + frames % 200, 200, 20, 20);
        System.println("frame " + frames + " sum " + sum);
        WatchUi.requestUpdate();
    }

    function logic(n) {
        var s = 0;
        for (var i = 0; i < n; i++) { s += i % 7; }
        return s;
    }

    function rec(n) {
        if (n <= 0) { return 0; }
        return 1 + rec(n - 1);
    }

    function inner() { return logic(50); }

    function outer() { return inner() + inner(); }

    function boom() {
        logic(100);
        throw new Lang.Exception();
    }

    function catcher() {
        try { boom(); } catch (e) { return 1; }
        return 0;
    }
}

class AssumeApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function getInitialView() as [Views] or [Views, InputDelegates] {
        return [new AssumeView()];
    }
}
