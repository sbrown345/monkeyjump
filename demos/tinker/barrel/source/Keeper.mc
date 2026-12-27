import Toybox.Lang;
import Toybox.Time;

module Tinker {
    // Saves what a program keeps by itself: the objects of keep() and keepToday(), and its alarms.
    class Keeper {
        const KEEP = "~keep";
        const TODAY = "~today";
        const ALARMS = "~alarms";

        private var mNatives as Natives?;
        private var mPlayer as Player?;
        private var mKept as Dictionary?;
        private var mToday as Dictionary?;
        private var mFresh as Dictionary?;
        private var mDay as Number = 0;
        private var mHeld as Array?;
        // Name => the second it ends, since 1970.
        private var mAlarms as Dictionary = {};
        // Name => the number of the player's timer for it.
        private var mTimers as Dictionary = {};

        function initialize(natives as Natives, player as Player) {
            mNatives = natives;
            mPlayer = player;
        }
        function stop() as Void {
            mNatives = null;
            mPlayer = null;
        }

        private function own() as Natives { return mNatives as Natives; }
        private function host() as Host { return (mPlayer as Player).host; }

        // The defaults with what was saved over them, where it is still the same kind of value.
        private function filled(into as Dictionary, saved as Object?) as Void {
            if (!(saved instanceof Lang.Dictionary)) { return; }
            var keys = into.keys();
            for (var i = 0; i < keys.size(); i++) {
                var key = keys[i], was = into[key], now = saved[key];
                if (now != null && (was == null || own().oneTypeof(was).equals(own().oneTypeof(now)) && was instanceof Lang.Array == now instanceof Lang.Array)) { into[key] = copyOf(now); }
            }
        }

        function oneKeep(v as Object?) as Object? {
            if (!(v instanceof Lang.Dictionary)) { return own().fail("keep() takes an object, such as keep({ notes: [] })"); }
            if (mKept != null) { return own().fail("keep() works once in an app: put everything in one object"); }
            filled(v, host().load(KEEP));
            mKept = v;
            return v;
        }

        function oneKeepToday(v as Object?) as Object? {
            if (!(v instanceof Lang.Dictionary)) { return own().fail("keepToday() takes an object, such as keepToday({ glasses: 0 })"); }
            if (mToday != null) { return own().fail("keepToday() works once in an app: put everything in one object"); }
            mFresh = copyOf(v) as Dictionary;
            mDay = today();
            var saved = host().load(TODAY);
            if (saved instanceof Lang.Dictionary && saved["day"] == mDay) { filled(v, saved["value"]); }
            mToday = v;
            return v;
        }

        function turnDay() as Void {
            var now = mToday;
            if (now == null || today() == mDay) { return; }
            mDay = today();
            var fresh = copyOf(mFresh) as Dictionary, keys = fresh.keys();
            for (var i = 0; i < keys.size(); i++) { now[keys[i]] = fresh[keys[i]]; }
        }

        function busy() as Boolean { return mKept != null || mToday != null; }

        function hold() as Number {
            var now = [mKept, mDay, mToday], size = weigh(now, 2 * MOST_KEPT);
            mHeld = size < 0 ? null : copyOf(now) as Array;
            return size < 0 ? 0 : size * 3 / 4;
        }
        function letGo() as Void { mHeld = null; }

        // Returns what went wrong, or null.
        function save(held as Boolean) as String? {
            var wrong = null as String?, all = held ? mHeld : [mKept, mDay, mToday];
            if (all == null) { return null; }
            if (all[0] != null) { wrong = write(KEEP, all[0]); }
            if (wrong == null && all[2] != null) { wrong = write(TODAY, { "day" => all[1], "value" => all[2] }); }
            return wrong == null ? null : "keep(): " + wrong;
        }
        private function write(key as String, value as Object?) as String? { return alike(value, host().load(key), 8) ? null : host().save(key, value); }

        private function alike(a as Object?, b as Object?, deep as Number) as Boolean {
            if (deep == 0) { return false; }
            if (a instanceof Lang.Array) {
                if (!(b instanceof Lang.Array) || a.size() != b.size()) { return false; }
                for (var i = 0; i < a.size(); i++) { if (!alike(a[i], b[i], deep - 1)) { return false; } }
                return true;
            }
            if (a instanceof Lang.Dictionary) {
                if (!(b instanceof Lang.Dictionary) || a.size() != b.size()) { return false; }
                var keys = a.keys();
                for (var i = 0; i < keys.size(); i++) { if (!b.hasKey(keys[i]) || !alike(a[keys[i]], b[keys[i]], deep - 1)) { return false; } }
                return true;
            }
            return !(b instanceof Lang.Array) && !(b instanceof Lang.Dictionary) && (own().vm as Vm).same(a, b);
        }

        function setAlarms() as Void {
            var saved = host().load(ALARMS);
            if (!(saved instanceof Lang.Dictionary)) { return; }
            mAlarms = saved;
            var names = saved.keys();
            for (var i = 0; i < names.size(); i++) { wind(names[i] as String); }
        }
        private function wind(name as String) as Void {
            var left = (mAlarms[name] as Number) - Time.now().value();
            // A longer wait would overflow milliseconds. The app winds it again when it is next opened.
            if (left < 1000000) { mTimers[name] = (mPlayer as Player).after(left > 0 ? left * 1000 : 0, method(:ring), [name]); }
        }
        function ring(name as Object?) as Void {
            var ended = mAlarms[name] as Number?;
            if (ended == null) { return; }
            mAlarms.remove(name);
            mTimers.remove(name);
            host().save(ALARMS, mAlarms);
            if (Time.now().value() - ended < 60) {
                own().oneVibrate(1500);
                own().oneBeep(4);
            }
            (mPlayer as Player).alarmed(name as String);
        }
        function manyAlarm(r as Array, at as Number, n as Number) as Object? {
            var name = own().text(r[at]), seconds = own().whole(r[at + 1], "alarm"), timer = mTimers[name];
            if (timer != null) { (mPlayer as Player).forget(timer as Number); }
            mTimers.remove(name);
            mAlarms.remove(name);
            if (seconds > 0) {
                mAlarms[name] = Time.now().value() + seconds;
                wind(name);
            }
            host().save(ALARMS, mAlarms);
            return null;
        }
        function oneAlarmLeft(v as Object?) as Object? {
            var ends = mAlarms[own().text(v)] as Number?;
            if (ends == null) { return null; }
            var left = ends - Time.now().value();
            return left > 0 ? left : 0;
        }
    }

    // Days are numbered from 1 January 1970, by the watch's own calendar.
    function today() as Number {
        var t = Time.Gregorian.info(Time.now(), Time.FORMAT_SHORT);
        return dayNumber(t.year, t.month as Number, t.day);
    }
    function dayNumber(year as Number, month as Number, day as Number) as Number {
        var y = month > 2 ? year : year - 1, era = y / 400, yoe = y - era * 400, doy = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1;
        return era * 146097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719468;
    }
    function dateOf(number as Number) as Dictionary {
        var z = number + 719468, era = z / 146097, doe = z - era * 146097, yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365, doy = doe - (365 * yoe + yoe / 4 - yoe / 100), mp = (5 * doy + 2) / 153, month = mp < 10 ? mp + 3 : mp - 9;
        return { "day" => doy - (153 * mp + 2) / 5 + 1, "month" => month, "year" => yoe + era * 400 + (month <= 2 ? 1 : 0), "weekday" => (number + 4) % 7 };
    }
}
