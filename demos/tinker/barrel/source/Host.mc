import Toybox.Application;
import Toybox.Lang;
import Toybox.System;

module Tinker {
    // What the app around a program does for it. Extend this to give programs in your own app more: call() answers a
    // program's host("name", …).
    class Host {
        private var mKey as String;
        private var mSaved as Dictionary?;

        function initialize(key as String) { mKey = key; }

        function load(key as String) as Object? { return saved()[key]; }

        // Returns what went wrong, or null.
        function save(key as String, value as Object?) as String? {
            if (!plain(value, 8)) { return "only numbers, texts, lists and objects can be kept"; }
            var all = saved(), was = all[key];
            all[key] = value;
            try {
                Application.Storage.setValue(mKey, all as Application.PropertyValueType);
            } catch (e) {
                all[key] = was;
                return "there is no room left";
            }
            return null;
        }

        function call(name as String, values as Array) as Object? { return null; }
        function log(text as String) as Void { System.println(text); }
        // `at` is the instruction it stopped at, or -1.
        function stopped(text as String, at as Number) as Void { System.println("stopped at " + at + ": " + text); }
        function closed() as Void {}

        private function saved() as Dictionary {
            if (mSaved == null) {
                var kept = Application.Storage.getValue(mKey);
                mSaved = kept instanceof Lang.Dictionary ? kept : {};
            }
            return mSaved as Dictionary;
        }

        private function plain(v as Object?, deep as Number) as Boolean {
            if (v == null || v instanceof Lang.Number || v instanceof Lang.Float || v instanceof Lang.String || v instanceof Lang.Boolean) { return true; }
            var items = v instanceof Lang.Array ? v : v instanceof Lang.Dictionary ? v.values() : null;
            if (items == null || deep == 0) { return false; }
            for (var i = 0; i < items.size(); i++) { if (!plain(items[i], deep - 1)) { return false; } }
            return true;
        }
    }
}
