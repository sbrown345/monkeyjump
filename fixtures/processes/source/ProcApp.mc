import Toybox.Application;
import Toybox.Background;
import Toybox.Complications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Notifications;
import Toybox.System;
import Toybox.Time;
import Toybox.Timer;
import Toybox.WatchUi;

// One app as its three processes. Storage "mode" picks what goes wrong:
// "unmarked" (the service and the glance use a class that isn't marked for
// them), "hang" (the service never exits), "big" (it outgrows its memory),
// "short" (the app asks for an event every minute).
(:background, :glance)
class ProcApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function onStart(state) {
        System.println(state instanceof Dictionary && state[:launchedFromNotification] != null ? "start from notification " + state[:launchedFromNotification] : "start");
    }

    function onStop(state) { System.println("stop"); }

    function getInitialView() {
        Notifications.registerForNotificationMessages(method(:onMessage));
        try {
            Background.registerForTemporalEvent(new Time.Duration("short".equals(Application.Storage.getValue("mode")) ? 60 : 600));
        } catch (e) {
            System.println("refused: " + e.getErrorMessage());
        }
        System.println("now " + Time.now().value());
        return [new ProcView()];
    }

    function getGlanceView() {
        if ("noglance".equals(Application.Storage.getValue("mode"))) { return null; }
        return [new ProcGlance()];
    }

    function getServiceDelegate() { return [new ProcService()]; }

    function onBackgroundData(data) { System.println("data " + data); }

    function onStorageChanged() { System.println("storage changed, runs " + Application.Storage.getValue("runs")); }

    function onMessage(m as Notifications.NotificationMessage) as Void {
        System.println("message " + m.type + " " + m.action + " " + m.data);
    }
}

(:background)
class ProcService extends System.ServiceDelegate {
    var mKept = null;

    function initialize() { ServiceDelegate.initialize(); }

    function onTemporalEvent() as Void {
        var mode = Application.Storage.getValue("mode");
        var runs = Application.Storage.getValue("runs");
        runs = runs == null ? 1 : runs + 1;
        Application.Storage.setValue("runs", runs);
        System.println("service run " + runs + ", free " + (System.getSystemStats().freeMemory > 40000));
        if ("unmarked".equals(mode)) { new Unmarked().hello(); }
        if ("timer".equals(mode)) { new Timer.Timer(); }
        if ("alias".equals(mode)) {
            var d = {"n" => 1};
            Application.Storage.setValue("alias", d);
            d["n"] = 2;
            var back = Application.Storage.getValue("alias");
            back["n"] = 3;
            System.println("alias " + Application.Storage.getValue("alias")["n"]);
        }
        if ("hang".equals(mode)) { return; }
        if ("big".equals(mode)) { mKept = new [20000]; }
        Notifications.showNotification("Proc", "run " + runs, {
            :body => "the body",
            :data => runs,
            :actions => [{:label => "Open", :data => "open"}, {:label => "Later", :data => "later"}]
        });
        Complications.updateComplication(0, {:value => runs, :shortLabel => "RUNS"});
        Complications.updateComplication(0, {:value => "run " + runs});
        Background.requestApplicationWake("open me");
        method(:finish).invoke(runs);
    }

    function finish(runs as Number) as Void { Background.exit({"runs" => runs}); }
}

(:glance)
class ProcGlance extends WatchUi.GlanceView {
    function initialize() { GlanceView.initialize(); }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(0, 0, Graphics.FONT_GLANCE, "runs " + Application.Storage.getValue("runs"), Graphics.TEXT_JUSTIFY_LEFT);
        System.println("glance " + dc.getWidth() + "x" + dc.getHeight());
        if ("unmarked".equals(Application.Storage.getValue("mode"))) { new Unmarked().hello(); }
    }
}

class Unmarked {
    function hello() as Void { System.println("unmarked"); }
}

class ProcView extends WatchUi.View {
    function initialize() { View.initialize(); }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_MEDIUM, "runs " + Application.Storage.getValue("runs"), Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}
