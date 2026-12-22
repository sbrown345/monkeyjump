import Toybox.ActivityMonitor;
import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

(:glance)
const ACCENT = 0x3FD08A;
(:glance)
const TRACK = 0x2A3A33;
(:glance)
const REFRESH_MS = 1000;

(:glance)
class StepsApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        return [new StepsView()];
    }

    function getGlanceView() as [WatchUi.GlanceView] or [WatchUi.GlanceView, WatchUi.GlanceViewDelegate] or Null {
        return [new StepsGlance()];
    }
}

(:glance)
class Today {
    var steps as Number;
    var goal as Number;

    function initialize() {
        var info = ActivityMonitor.getInfo();
        var walked = info.steps;
        var wanted = info.stepGoal;
        steps = walked == null ? 0 : walked;
        goal = wanted == null || wanted < 1 ? 10000 : wanted;
    }

    function share() as Float {
        var part = steps.toFloat() / goal;
        return part > 1.0 ? 1.0 : part;
    }
}

(:glance)
function grouped(n as Number) as String {
    return n < 1000 ? n.toString() : (n / 1000) + "," + (n % 1000).format("%03d");
}
