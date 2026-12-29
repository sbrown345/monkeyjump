import Toybox.Activity;
import Toybox.ActivityMonitor;
import Toybox.Application;
import Toybox.Application.WatchFaceConfig;
import Toybox.Complications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.SensorHistory;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.UserProfile;
import Toybox.Weather;
import Toybox.WatchUi;

// Complications as a watch face sees them, printed one per line so mj diff
// can compare with Garmin's simulator. Values that Garmin's simulator
// randomises print as their type only.

class CxApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new CxFace(), new CxDelegate()]; }
}

function kind(v) as String {
    if (v == null) { return "null"; }
    if (v instanceof Lang.Number) { return "N"; }
    if (v instanceof Lang.Float) { return "F"; }
    if (v instanceof Lang.String) { return "S"; }
    return "?";
}

function p(name as String, v) as Void {
    System.println(name + " = " + v);
}

class CxFace extends WatchUi.WatchFace {
    var mDone = false;
    var mCallbacks = 0;
    function initialize() { WatchFace.initialize(); }

    function onChanged(id as Complications.Id) as Void {
        mCallbacks++;
        if (mCallbacks > 3) { return; }
        p("cb", id.getType() + " " + kind(Complications.getComplication(id).value));
        if (mCallbacks == 3) { p("done", 1); }
    }

    function leave(type as Complications.Type) as Void { Complications.exitTo(new Complications.Id(type)); }

    function cx(type as Complications.Type) {
        return Complications.getComplication(new Complications.Id(type)).value;
    }

    // Not called at launch: tests call it after editing the watch face's settings.
    function config() as Void {
        var ids = WatchFaceConfig.getIds();
        var s = WatchFaceConfig.getSettings(ids.size() == 0 ? null : ids[0]);
        var cid = s.complicationSettings[0].complicationId;
        p("config", ids.size() + " " + s.styleId + " " + (s.accentColor == null ? null : s.accentColor.color) + " " + s.complicationColor.color + " " + (cid == null ? null : cid.getType()));
        try { s.styleId = 2; WatchFaceConfig.setSettings(null, s); } catch (e) { p("config.bad", e.getErrorMessage()); }
    }

    function subscribe(type as Number) as Void {
        try { p("sub", Complications.subscribeToUpdates(new Complications.Id(type as Complications.Type))); } catch (e) { p("sub.notFound", e instanceof Complications.ComplicationNotFoundException); }
    }

    // Not called at launch: tests call it after changing the watch's state.
    function report() as Void {
        var clock = System.getClockTime();
        var now = Gregorian.info(Time.now(), Time.FORMAT_SHORT);
        var today = Gregorian.info(Time.today(), Time.FORMAT_SHORT);
        var a = Activity.getActivityInfo();
        p("clock", clock.hour + ":" + clock.min + ":" + clock.sec + " off " + clock.timeZoneOffset + " dst " + clock.dst);
        p("info", now.year + "-" + now.month + "-" + now.day + " " + now.hour + ":" + now.min + " today " + today.day + " " + today.hour + ":" + today.min);
        p("stats", System.getSystemStats().battery + " " + System.getSystemStats().charging);
        p("activity", a.currentHeartRate + " " + a.altitude + " " + (a.currentLocation == null ? "nofix" : a.currentLocation.toDegrees()[0].format("%.2f")));
        p("monitor", ActivityMonitor.getInfo().steps + " " + ActivityMonitor.getInfo().stressScore);
        var now2 = Weather.getCurrentConditions();
        var hours = Weather.getHourlyForecast();
        var days = Weather.getDailyForecast();
        p("weather", now2 == null ? "none" : now2.temperature + " " + now2.condition);
        p("forecast", hours == null ? "none" : hours.size() + " " + hours[0].temperature + " " + hours[5].temperature + " " + days[1].highTemperature + " " + days[2].condition);
        var user = UserProfile.getProfile();
        var hr = SensorHistory.getHeartRateHistory({ :period => 2, :order => SensorHistory.ORDER_OLDEST_FIRST });
        var first = hr.next();
        p("history", (first == null ? "none" : first.data + " " + hr.getMax() + " " + hr.getNewestSampleTime().subtract(first.when).value()) + " " + SensorHistory.getTemperatureHistory({}).next().data);
        p("profile", user.weight + " " + user.birthYear + " " + user.sleepTime.value() + " " + UserProfile.getHeartRateZones(UserProfile.HR_ZONE_SPORT_GENERIC)[5]);
        p("cx", cx(Complications.COMPLICATION_TYPE_BATTERY) + " " + cx(Complications.COMPLICATION_TYPE_STEPS) + " " + cx(Complications.COMPLICATION_TYPE_SUNRISE) + " " + cx(Complications.COMPLICATION_TYPE_DATE) + " " + cx(Complications.COMPLICATION_TYPE_SLEEP_SCORE) + " " + cx(Complications.COMPLICATION_TYPE_CURRENT_TEMPERATURE) + " " + cx(Complications.COMPLICATION_TYPE_FORECAST_WEATHER_1DAY) + " " + cx(Complications.COMPLICATION_TYPE_HIGH_LOW_TEMPERATURE) + " " + cx(Complications.COMPLICATION_TYPE_VO2MAX_RUN));
        p("callbacks", mCallbacks);
    }

    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        if (mDone) { return; }
        mDone = true;
        var badge = new WatchUi.Layer({ :locX => 100, :locY => 100, :width => 60, :height => 40 });
        badge.getDc().setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
        badge.getDc().fillRectangle(0, 0, 30, 40);
        addLayer(badge);
        var it = Complications.getComplications();
        var n = 0;
        for (var c = it.next(); c != null; c = it.next()) {
            var shortLabel = c.getType() == Complications.COMPLICATION_TYPE_DATE || c.getType() == Complications.COMPLICATION_TYPE_WEEKDAY_MONTHDAY ? kind(c.shortLabel) : c.shortLabel;
            p("cx." + c.getType(), c.complicationId.getType() + " " + c.longLabel + " " + shortLabel + " " + c.unit + " " + kind(c.value) + " " + c.ranges + " " + c.getIcon());
            n++;
        }
        p("count", n);
        var bat = new Complications.Id(Complications.COMPLICATION_TYPE_BATTERY);
        var c1 = Complications.getComplication(bat);
        p("id.equals", bat.equals(new Complications.Id(Complications.COMPLICATION_TYPE_BATTERY)) + " " + bat.equals(new Complications.Id(Complications.COMPLICATION_TYPE_STEPS)) + " " + bat.equals(c1.complicationId) + " " + bat.equals(null) + " " + bat.equals(1));
        p("fresh", (c1 == Complications.getComplication(bat)) + " " + c1.equals(Complications.getComplication(bat)));
        try { var t = new Complications.Id(Complications.COMPLICATION_TYPE_INVALID); p("invalid", t.getType()); Complications.getComplication(t); p("invalid.get", "ok"); } catch (e) { p("invalid.get", e instanceof Complications.ComplicationNotFoundException); }
        p("sub.beforeRegister", Complications.subscribeToUpdates(new Complications.Id(Complications.COMPLICATION_TYPE_STEPS)));
        Complications.registerComplicationChangeCallback(method(:onChanged));
        p("sub.hr", Complications.subscribeToUpdates(new Complications.Id(Complications.COMPLICATION_TYPE_HEART_RATE)));
        p("sub.bat", Complications.subscribeToUpdates(bat));
        p("sub.callbacksYet", mCallbacks);
    }
}

class CxDelegate extends WatchUi.WatchFaceDelegate {
    function initialize() { WatchFaceDelegate.initialize(); }
    function onWatchFaceConfigEdited(options) as Void {
        p("edited", options[:type] + " " + options[:committed]);
    }
}
