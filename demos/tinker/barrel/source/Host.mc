import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;

module Tinker {
    const MOST_KEPT = 1500;

    // How many values are in a value, or -1 for more than `most` or for lists more than 8 deep.
    function weigh(v as Object?, most as Number) as Number { return weighed(v, most, 9); }
    function weighed(v as Object?, most as Number, deep as Number) as Number {
        var items = v instanceof Lang.Array ? v : v instanceof Lang.Dictionary ? v.values() : null, n = 1;
        if (items == null) { return 1; }
        if (deep == 0 || items.size() >= most) { return -1; }
        for (var i = 0; i < items.size(); i++) {
            var item = items[i], more = item instanceof Lang.Array || item instanceof Lang.Dictionary ? weighed(item, most - n, deep - 1) : 1;
            n += more;
            if (more < 0 || n > most) { return -1; }
        }
        return n;
    }

    function copyOf(v as Object?) as Object? {
        if (v instanceof Lang.Array) {
            var out = v.slice(null, null);
            for (var i = 0; i < out.size(); i++) {
                var item = out[i];
                if (item instanceof Lang.Array || item instanceof Lang.Dictionary) { out[i] = copyOf(item); }
            }
            return out;
        }
        if (v instanceof Lang.Dictionary) {
            var out = {}, keys = v.keys();
            for (var i = 0; i < keys.size(); i++) { out[keys[i]] = copyOf(v[keys[i]]); }
            return out;
        }
        return v;
    }

    // What the app around a program does for it. Extend this to give programs in your own app more: call() answers a
    // program's host("name", …).
    class Host {
        private var mKey as String;
        private var mSaved as Dictionary?;

        function initialize(key as String) { mKey = key; }

        function load(key as String) as Object? { return saved()[key]; }

        // Returns what went wrong, or null.
        function save(key as String, value as Object?) as String? {
            if (weigh(value, MOST_KEPT) < 0) { return "it holds more than " + MOST_KEPT + " values, or lists more than 8 deep"; }
            if (!plain(value)) { return "only numbers, texts, lists and objects can be kept"; }
            var all = saved(), was = all[key];
            all[key] = copyOf(value);
            try {
                Application.Storage.setValue(mKey, all as Application.PropertyValueType);
            } catch (e) {
                all[key] = was;
                return "there is no room left";
            }
            return null;
        }

        function call(name as String, values as Array) as Object? { return null; }
        // Answers tilt(), compass(), place(), altitude(), pressure(), weather(), sun() and history(), which need
        // permissions that not every app wants to ask for. :none stops the program with a message.
        function sense(name as String, values as Array) as Object? { return :none; }
        // Says the words of speak() (companion/voice.ts lists them), or returns why it can't.
        function speak(words as Array<String>) as String? { return "speak(): the app around this one has no voice"; }
        function touched() as Void {}
        // Draws over the program, such as a switch for the voice, and takes the taps that are for it.
        function drawOver(dc as Graphics.Dc) as Void {}
        function tapped(x as Number, y as Number) as Boolean { return false; }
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

        private function plain(v as Object?) as Boolean {
            if (v == null || v instanceof Lang.Number || v instanceof Lang.Float || v instanceof Lang.String || v instanceof Lang.Boolean) { return true; }
            var items = v instanceof Lang.Array ? v : v instanceof Lang.Dictionary ? v.values() : null;
            if (items == null) { return false; }
            for (var i = 0; i < items.size(); i++) { if (!plain(items[i])) { return false; } }
            return true;
        }
    }
}
