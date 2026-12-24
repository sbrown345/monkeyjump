import Toybox.Activity;
import Toybox.Lang;
import Toybox.Math;
import Toybox.Position;
import Toybox.Sensor;
import Toybox.SensorHistory;
import Toybox.System;
import Toybox.Time;
import Toybox.Weather;

// What a program reads from the watch that needs a permission.
class Sense {
    private const G = 1000.0;
    private const HOURS = 12;
    private var mPlace as Position.Location?;
    private var mLooking as Boolean = false;

    function stop() as Void {
        if (mLooking) { Position.enableLocationEvents(Position.LOCATION_DISABLE, method(:onPlace)); }
        mLooking = false;
    }

    function onPlace(info as Position.Info) as Void { if (info.accuracy != Position.QUALITY_NOT_AVAILABLE) { mPlace = info.position; } }

    function read(name as String, values as Array) as Object? {
        if ("tilt".equals(name)) {
            var way = Sensor.getInfo().accel;
            return way == null ? null : { "x" => way[0] / G, "y" => way[1] / G, "z" => way[2] / G };
        }
        if ("compass".equals(name)) {
            var heading = Sensor.getInfo().heading;
            if (heading == null) { return null; }
            var turn = heading * 180 / Math.PI;
            return (turn < 0 ? turn + 360 : turn).toFloat();
        }
        if ("place".equals(name)) {
            if (!mLooking) {
                mLooking = true;
                Position.enableLocationEvents(Position.LOCATION_CONTINUOUS, method(:onPlace));
            }
            var spot = mPlace;
            if (spot == null) { return null; }
            var at = spot.toDegrees();
            return { "lat" => at[0].toFloat(), "lon" => at[1].toFloat() };
        }
        if ("altitude".equals(name)) {
            var info = Activity.getActivityInfo();
            return info == null ? null : info.altitude;
        }
        if ("pressure".equals(name)) {
            var info = Activity.getActivityInfo(), pascals = info == null ? null : info.ambientPressure;
            return pascals == null ? null : pascals / 100;
        }
        if ("weather".equals(name)) { return Toybox has :Weather ? weather() : null; }
        if ("sun".equals(name)) { return Toybox has :Weather && Weather has :getSunrise ? sun() : null; }
        if ("history".equals(name)) { return Toybox has :SensorHistory ? history(values[0] as String, values[1] as Number) : []; }
        return :none;
    }

    private function weather() as Dictionary? {
        var now = Weather.getCurrentConditions(), hours = Weather.getHourlyForecast(), temps = [], rains = [];
        if (now == null) { return null; }
        for (var i = 0; hours != null && i < hours.size() && i < HOURS; i++) {
            temps.add(hours[i].temperature);
            rains.add(hours[i].precipitationChance);
        }
        var wind = now.windSpeed;
        return { "temp" => now.temperature, "feels" => now.feelsLikeTemperature, "low" => now.lowTemperature, "high" => now.highTemperature, "rain" => now.precipitationChance, "wind" => wind == null ? null : wind * 3.6, "humidity" => now.relativeHumidity, "temps" => temps, "rains" => rains };
    }

    private function sun() as Dictionary? {
        var now = Weather.getCurrentConditions(), spot = mPlace;
        if (spot == null && now != null) { spot = now.observationLocationPosition; }
        if (spot == null) { return null; }
        var rise = Weather.getSunrise(spot, Time.now()), set = Weather.getSunset(spot, Time.now());
        return rise == null || set == null ? null : { "rise" => minutes(rise), "set" => minutes(set) };
    }
    private function minutes(moment as Time.Moment) as Number {
        var t = Time.Gregorian.info(moment, Time.FORMAT_SHORT);
        return t.hour * 60 + t.min;
    }

    private function history(kind as String, count as Number) as Array {
        var out = [], what = { :period => count, :order => SensorHistory.ORDER_NEWEST_FIRST }, found = null as SensorHistory.SensorHistoryIterator?;
        if ("heart".equals(kind) && SensorHistory has :getHeartRateHistory) { found = SensorHistory.getHeartRateHistory(what); }
        else if ("stress".equals(kind) && SensorHistory has :getStressHistory) { found = SensorHistory.getStressHistory(what); }
        else if ("body battery".equals(kind) && SensorHistory has :getBodyBatteryHistory) { found = SensorHistory.getBodyBatteryHistory(what); }
        else if ("altitude".equals(kind) && SensorHistory has :getElevationHistory) { found = SensorHistory.getElevationHistory(what); }
        else if ("pressure".equals(kind) && SensorHistory has :getPressureHistory) { found = SensorHistory.getPressureHistory(what); }
        else if ("temperature".equals(kind) && SensorHistory has :getTemperatureHistory) { found = SensorHistory.getTemperatureHistory(what); }
        for (var sample = found == null ? null : found.next(); sample != null && out.size() < count; sample = (found as SensorHistory.SensorHistoryIterator).next()) { out.add(sample.data); }
        return out.reverse();
    }
}
