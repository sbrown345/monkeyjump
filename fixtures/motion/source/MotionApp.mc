import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class MotionApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { var view = new MotionView(); return [view, new MotionDelegate(view)]; }
}

class Ball {
    var x = 0;
    function initialize() {}
}

class MotionView extends WatchUi.View {
    var balls = [new Ball(), new Ball(), new Ball(), new Ball()];
    var title = new WatchUi.Text({:text => "Motion", :color => Graphics.COLOR_WHITE, :font => Graphics.FONT_MEDIUM, :justification => Graphics.TEXT_JUSTIFY_CENTER, :locX => 0, :locY => 0});

    function initialize() { View.initialize(); }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        var w = dc.getWidth(), h = dc.getHeight(), r = w / 20;
        title.locX = w / 2;
        title.draw(dc);
        var colors = [Graphics.COLOR_RED, Graphics.COLOR_ORANGE, Graphics.COLOR_GREEN, Graphics.COLOR_BLUE];
        for (var i = 0; i < 4; i++) {
            dc.setColor(colors[i], Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(w * 0.2 + balls[i].x * w * 0.6 / 100, h * (0.4 + i * 0.12), r);
        }
    }

    // One ball for each WatchUi.ANIM_TYPE_*, and the title drops in.
    function race() as Void {
        for (var i = 0; i < 4; i++) { WatchUi.animate(balls[i], :x, i, 0, 100, 1, i == 0 ? method(:arrived) : null); }
        WatchUi.animate(title, :locY, WatchUi.ANIM_TYPE_EASE_OUT, 0, 60, 0.5, null);
    }
    function there() as String { return balls[0].x + " " + balls[1].x + " " + balls[2].x + " " + balls[3].x; }
    function arrived() as Void { System.println("arrived " + there()); }

    function again() as Void { WatchUi.animate(balls[0], :x, 0, 0, 100, 0.3, method(:backAgain)); }
    function backAgain() as Void {
        System.println("back " + balls[0].x);
        WatchUi.animate(balls[0], :x, 0, 100, 0, 0.3, method(:arrived));
    }

    function skip() as Void {
        race();
        WatchUi.cancelAllAnimations();
        System.println("skipped to " + there());
    }

    function cancelWhenDone() as Void { WatchUi.animate(balls[0], :x, 0, 0, 100, 0.2, method(:cancelNow)); }
    function cancelNow() as Void { WatchUi.cancelAllAnimations(); System.println("cancelled"); }

    function nothing() as Void { WatchUi.animate(null, :x, 0, 0, 100, 0.2, null); System.println("asked"); }
    function nope() as Void { WatchUi.animate(balls[0], :nope, 0, 0, 100, 0.2, null); System.println("asked"); }
    function text() as Void { try { WatchUi.animate(balls[0], :x, 0, "a", 100, 0.2, null); } catch (e) { System.println("caught"); } }
}

class MotionDelegate extends WatchUi.BehaviorDelegate {
    var view;
    function initialize(v) { BehaviorDelegate.initialize(); view = v; }
    function onSelect() as Boolean { view.race(); return true; }
}
