import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.Sensor;
import Toybox.SensorHistory;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.Timer;
import Toybox.UserProfile;
import Toybox.WatchUi;

// The three places an app keeps data, and a compass fed by sensor events.
class WatchDataApp extends Application.AppBase {
    var mView as WatchDataView = new WatchDataView();

    function initialize() { AppBase.initialize(); }

    function onStart(state) {
        var opened = Application.Storage.getValue("opened");
        Application.Storage.setValue("opened", opened == null ? 1 : (opened as Number) + 1);
        setProperty("before24", "kept");
        Sensor.enableSensorEvents(mView.method(:onSensor));
    }

    function getInitialView() { return [mView, new WatchDataDelegate()]; }

    function past() as Void {
        var history = UserProfile.getUserActivityHistory();
        for (var one = history.next(); one != null; one = history.next()) {
            var day = one.startTime == null ? null : Gregorian.info(one.startTime, Time.FORMAT_SHORT);
            System.println("past " + one.type + " " + one.distance + " " + (one.duration == null ? null : one.duration.value()) + " " + (day == null ? null : day.day + " at " + day.hour));
        }
        System.println("no more");
    }

    function installed(uri as String) as Void { System.println(System.isAppInstalled(uri) ? "installed" : "not installed"); }

    function onSettingsChanged() {
        System.println("settings " + Application.Properties.getValue("units") + " " + Application.Properties.getValue("goal"));
        WatchUi.requestUpdate();
    }
}

class WatchDataDelegate extends WatchUi.BehaviorDelegate {
    function initialize() { BehaviorDelegate.initialize(); }

    function onSelect() {
        Application.Properties.setValue("goal", (Application.Properties.getValue("goal") as Number) + 1);
        WatchUi.requestUpdate();
        return true;
    }
}

class WatchDataView extends WatchUi.View {
    var mHeading as Float = 0.0f;
    var mEvents as Number = 0;

    function initialize() { View.initialize(); }

    function onSensor(info as Sensor.Info) as Void {
        mEvents++;
        if (info.heading != null) { mHeading = info.heading as Float; }
        System.println("sensor " + System.getTimer() + " " + Math.round(Math.toDegrees(mHeading)).toNumber());
        WatchUi.requestUpdate();
    }

    function onShow() { System.println("show"); }

    function onHide() { System.println("hide"); }

    function onUpdate(dc as Dc) as Void {
        var cx = dc.getWidth() / 2, cy = dc.getHeight() / 2, r = cx * 0.8;
        var profile = UserProfile.getProfile(), zones = UserProfile.getHeartRateZones(UserProfile.HR_ZONE_SPORT_GENERIC);
        var newest = SensorHistory.getHeartRateHistory({:period => 1}).next();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.fillCircle(cx - r * Math.sin(mHeading), cy - r * Math.cos(mHeading), 12);
        var lines = [
            Application.Properties.getValue("goal") + " " + Application.Properties.getValue("units"),
            "opened " + Application.Storage.getValue("opened") + "x",
            profile.weight + " g, " + profile.birthYear,
            "zone 1 from " + zones[0],
            "was " + (newest == null ? "-" : newest.data) + " bpm",
        ];
        for (var i = 0; i < lines.size(); i++) {
            dc.drawText(cx, cy + (i - 2) * 44, Graphics.FONT_XTINY, lines[i], Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }
    }
}
