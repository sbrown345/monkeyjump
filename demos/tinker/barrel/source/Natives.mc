import Toybox.Activity;
import Toybox.ActivityMonitor;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Time;
import Toybox.WatchUi;

module Tinker {
    // What a program can call. The names and their order come from companion/api.ts, which also makes Table.mc.
    // A one… function gets its only value, and a many… function finds its `n` values in `r` from `at` on.
    class Natives {
        const SQUARE = 0.92;
        const SORT_COST = 4;

        // A program and its natives need each other, so stop() breaks the circle.
        var vm as Vm?;
        var dc as Graphics.Dc?;
        var buttons as Array = [];
        private var mPlayer as Player?;
        private var mColor as Number = Graphics.COLOR_WHITE;
        private var mBoard as Array<Number>?;
        private var mRound as Boolean = System.getDeviceSettings().screenShape == System.SCREEN_SHAPE_ROUND;

        function initialize(player as Player) { mPlayer = player; }

        function stop() as Void {
            vm = null;
            dc = null;
            buttons = [];
            mPlayer = null;
        }

        function startDrawing(to as Graphics.Dc) as Void {
            dc = to;
            buttons = [];
            mColor = Graphics.COLOR_WHITE;
            to.setColor(mColor, Graphics.COLOR_TRANSPARENT);
            if (to has :setAntiAlias) { to.setAntiAlias(true); }
        }

        private function fail(text as String) as Object? { return (vm as Vm).fail(text); }
        private function text(v as Object?) as String { return (vm as Vm).text(v); }
        private function player() as Player { return mPlayer as Player; }

        private function canvas(name as String) as Graphics.Dc? {
            if (dc == null) { fail(name + "() only works in draw()"); }
            return dc;
        }

        private function number(v as Object?, name as String) as Numeric {
            if (v instanceof Lang.Number || v instanceof Lang.Float) { return v; }
            fail(name + "() needs a number, and got " + text(v));
            return 0;
        }

        private function whole(v as Object?, name as String) as Number { return number(v, name).toNumber(); }

        // Whether the `count` values from `at` on are numbers. Drawing calls check them all at once.
        private function numbers(r as Array, at as Number, count as Number, name as String) as Boolean {
            for (var i = at; i < at + count; i++) {
                var v = r[i];
                if (!(v instanceof Lang.Number || v instanceof Lang.Float)) {
                    fail(name + "() needs a number, and got " + text(v));
                    return false;
                }
            }
            return true;
        }

        function oneMathFloor(v as Object?) as Object? {
            if (v instanceof Lang.Number) { return v; }
            return Math.floor(number(v, "Math.floor").toFloat()).toNumber();
        }
        function oneMathCeil(v as Object?) as Object? { return Math.ceil(number(v, "Math.ceil").toFloat()).toNumber(); }
        function oneMathRound(v as Object?) as Object? { return Math.floor(number(v, "Math.round").toFloat() + 0.5).toNumber(); }
        function oneMathTrunc(v as Object?) as Object? { return whole(v, "Math.trunc"); }
        function oneMathAbs(v as Object?) as Object? {
            var n = number(v, "Math.abs");
            return n < 0 ? -n : n;
        }
        function oneMathSqrt(v as Object?) as Object? {
            var n = number(v, "Math.sqrt");
            return n < 0 ? fail("Math.sqrt() needs a number from 0 up") : Math.sqrt(n).toFloat();
        }
        function oneMathSin(v as Object?) as Object? { return Math.sin(number(v, "Math.sin")).toFloat(); }
        function oneMathCos(v as Object?) as Object? { return Math.cos(number(v, "Math.cos")).toFloat(); }
        function oneRandom(v as Object?) as Object? {
            var n = whole(v, "random");
            return n < 1 ? 0 : (Math.rand() & 0x7fffffff) % n;
        }
        function manyMathRandom(r as Array, at as Number, n as Number) as Object? { return (Math.rand() & 0xffffff) / 16777216.0; }
        function manyMathMin(r as Array, at as Number, n as Number) as Object? { return best(r, at, n, "Math.min", false); }
        function manyMathMax(r as Array, at as Number, n as Number) as Object? { return best(r, at, n, "Math.max", true); }
        private function best(r as Array, at as Number, n as Number, name as String, most as Boolean) as Object? {
            if (!numbers(r, at, n, name)) { return 0; }
            var kept = r[at] as Number;
            for (var i = at + 1; i < at + n; i++) {
                var v = r[i] as Number;
                if (most ? v > kept : v < kept) { kept = v; }
            }
            return kept;
        }
        function manyMathPow(r as Array, at as Number, n as Number) as Object? {
            var x = number(r[at], "Math.pow"), y = number(r[at + 1], "Math.pow");
            var v = Math.pow(x.toFloat(), y.toFloat()).toFloat();
            return x instanceof Lang.Number && y instanceof Lang.Number && y >= 0 && v < 16777216 && v > -16777216 ? Math.round(v).toNumber() : v;
        }
        function manyMathAtan2(r as Array, at as Number, n as Number) as Object? { return Math.atan2(number(r[at], "Math.atan2").toDouble(), number(r[at + 1], "Math.atan2").toDouble()).toFloat(); }

        function oneString(v as Object?) as Object? { return text(v); }
        function oneNumber(v as Object?) as Object? {
            if (v instanceof Lang.Number || v instanceof Lang.Float) { return v; }
            if (v instanceof Lang.Boolean) { return v ? 1 : 0; }
            if (!(v instanceof Lang.String)) { return null; }
            return v.find(".") == null ? v.toNumber() : v.toFloat();
        }
        function oneParseInt(v as Object?) as Object? {
            var n = oneNumber(v);
            return n == null ? null : (n as Number).toNumber();
        }
        function oneIsNaN(v as Object?) as Object? { return oneNumber(v) == null; }
        function oneTypeof(v as Object?) as Object? {
            if (v == null) { return "undefined"; }
            if (v instanceof Lang.String) { return "string"; }
            if (v instanceof Lang.Boolean) { return "boolean"; }
            if (v instanceof Func) { return "function"; }
            return v instanceof Lang.Number || v instanceof Lang.Float ? "number" : "object";
        }
        function oneCopy(v as Object?) as Object? { return copied(v, 8); }
        private function copied(v as Object?, deep as Number) as Object? {
            if (deep <= 0) { return fail("copy() found lists more than 8 deep, or one inside itself"); }
            if (v instanceof Lang.Array) {
                var out = v.slice(null, null);
                for (var i = 0; i < out.size(); i++) {
                    var item = out[i];
                    if (item instanceof Lang.Array || item instanceof Lang.Dictionary) { out[i] = copied(item, deep - 1); }
                }
                (vm as Vm).cost += out.size() >> 2;
                return out;
            }
            if (v instanceof Lang.Dictionary) {
                var out = {}, keys = v.keys();
                for (var i = 0; i < keys.size(); i++) { out[keys[i]] = copied(v[keys[i]], deep - 1); }
                (vm as Vm).cost += keys.size();
                return out;
            }
            return v;
        }

        private function list(v as Object?, name as String) as Array {
            if (v instanceof Lang.Array) { return v; }
            fail(name + "() needs a list, and got " + text(v));
            return [];
        }

        private function room(size as Number) as Boolean {
            if (size <= 5000) { return true; }
            fail("a list holds 5000 items at most");
            return false;
        }

        function oneLength(v as Object?) as Object? {
            if (v instanceof Lang.Array) { return v.size(); }
            if (v instanceof Lang.String) { return v.length(); }
            if (v instanceof Lang.Dictionary && v["length"] instanceof Lang.Number) { return v["length"]; }
            fail("only lists and texts have a length, and this is " + text(v));
            return 0;
        }
        function oneArray(v as Object?) as Object? {
            var n = whole(v, "Array");
            return n >= 0 && room(n) ? new [n] : [];
        }
        function oneArrayIsArray(v as Object?) as Object? { return v instanceof Lang.Array; }
        function oneObjectKeys(v as Object?) as Object? {
            if (v instanceof Lang.Dictionary) { return v.keys(); }
            var from = list(v, "Object.keys"), out = new [from.size()];
            for (var i = 0; i < out.size(); i++) { out[i] = i; }
            return out;
        }
        function oneObjectValues(v as Object?) as Object? { return v instanceof Lang.Dictionary ? v.values() : list(v, "Object.values").slice(null, null); }
        function oneShuffle(v as Object?) as Object? {
            var a = list(v, "shuffle");
            for (var i = a.size() - 1; i > 0; i--) {
                var j = (Math.rand() & 0x7fffffff) % (i + 1), kept = a[i];
                a[i] = a[j];
                a[j] = kept;
            }
            (vm as Vm).cost += a.size();
            return a;
        }
        function onePop(v as Object?) as Object? {
            var a = list(v, "pop"), size = a.size();
            if (size == 0) { return null; }
            var last = a[size - 1];
            cut(a, size - 1, 1);
            return last;
        }
        function oneShift(v as Object?) as Object? {
            var a = list(v, "shift");
            if (a.size() == 0) { return null; }
            var first = a[0];
            cut(a, 0, 1);
            return first;
        }
        function oneReverse(v as Object?) as Object? {
            var a = list(v, "reverse");
            for (var i = 0, j = a.size() - 1; i < j; i++) {
                var kept = a[i];
                a[i] = a[j];
                a[j] = kept;
                j--;
            }
            return a;
        }

        // Array.remove() takes out the first item equal to the one it is given. So what has to go moves to the end, as
        // an object no program can hold.
        private function cut(a as Array, from as Number, count as Number) as Void {
            var size = a.size(), left = size - count, kept = a.slice(from + count, null);
            while (size > from) {
                size--;
                a[size] = self;
            }
            for (var i = 0; i < kept.size(); i++) { a[from + i] = kept[i]; }
            for (var i = a.size(); i > left; i--) { a.remove(self); }
        }

        function manyPush(r as Array, at as Number, n as Number) as Object? {
            var a = list(r[at], "push");
            if (!room(a.size() + n - 1)) { return 0; }
            for (var i = 1; i < n; i++) { a.add(r[at + i]); }
            return a.size();
        }
        function manyUnshift(r as Array, at as Number, n as Number) as Object? {
            var a = list(r[at], "unshift");
            if (!room(a.size() + 1)) { return 0; }
            a.add(null);
            for (var i = a.size() - 1; i > 0; i--) { a[i] = a[i - 1]; }
            a[0] = r[at + 1];
            (vm as Vm).cost += a.size() >> 1;
            return a.size();
        }
        function manyIndexOf(r as Array, at as Number, n as Number) as Object? {
            var from = r[at], wanted = r[at + 1];
            if (from instanceof Lang.String) {
                var found = from.find(text(wanted));
                return found == null ? -1 : found;
            }
            var a = list(from, "indexOf"), m = vm as Vm;
            for (var i = 0; i < a.size(); i++) { if (m.same(a[i], wanted)) { return i; } }
            m.cost += a.size();
            return -1;
        }
        function manyIncludes(r as Array, at as Number, n as Number) as Object? { return (manyIndexOf(r, at, n) as Number) >= 0; }

        private function part(r as Array, at as Number, n as Number, size as Number, name as String) as Array<Number> {
            var from = n > 1 && r[at + 1] != null ? whole(r[at + 1], name) : 0, to = n > 2 && r[at + 2] != null ? whole(r[at + 2], name) : size;
            if (from < 0) { from = from + size < 0 ? 0 : from + size; }
            if (to < 0) { to += size; }
            if (to > size) { to = size; }
            return [from, to];
        }
        function manySlice(r as Array, at as Number, n as Number) as Object? {
            var v = r[at];
            if (v instanceof Lang.String) {
                var of = part(r, at, n, v.length(), "slice");
                return of[0] < of[1] ? v.substring(of[0], of[1]) : "";
            }
            var a = list(v, "slice"), of = part(r, at, n, a.size(), "slice");
            return of[0] < of[1] ? a.slice(of[0], of[1]) : [];
        }
        function manySplice(r as Array, at as Number, n as Number) as Object? {
            var a = list(r[at], "splice"), size = a.size(), from = whole(r[at + 1], "splice");
            if (from < 0) { from = from + size < 0 ? 0 : from + size; }
            if (from > size) { from = size; }
            var count = n > 2 ? whole(r[at + 2], "splice") : size - from;
            if (count < 0) { count = 0; }
            if (count > size - from) { count = size - from; }
            if (!room(size + n)) { return []; }
            var gone = count > 0 ? a.slice(from, from + count) : [], after = from + count < size ? a.slice(from + count, null) : [];
            if (from < size) { cut(a, from, size - from); }
            for (var i = 3; i < n; i++) { a.add(r[at + i]); }
            a.addAll(after);
            (vm as Vm).cost += size;
            return gone;
        }
        function manyJoin(r as Array, at as Number, n as Number) as Object? {
            var a = list(r[at], "join"), between = n > 1 ? text(r[at + 1]) : ",", out = "";
            for (var i = 0; i < a.size(); i++) {
                out += (i > 0 ? between : "") + (a[i] == null ? "" : text(a[i]));
                if (out.length() > 4000) { return fail("a text holds 4000 characters at most"); }
            }
            (vm as Vm).cost += a.size() * 2;
            return out;
        }
        function manyConcat(r as Array, at as Number, n as Number) as Object? {
            var a = list(r[at], "concat").slice(null, null), more = r[at + 1];
            if (more instanceof Lang.Array) { if (room(a.size() + more.size())) { a.addAll(more); } } else { a.add(more); }
            return a;
        }
        function manyFill(r as Array, at as Number, n as Number) as Object? {
            var a = list(r[at], "fill"), v = r[at + 1];
            for (var i = 0; i < a.size(); i++) { a[i] = v; }
            (vm as Vm).cost += a.size() >> 1;
            return a;
        }
        function manySort(r as Array, at as Number, n as Number) as Object? {
            var a = list(r[at], "sort"), m = vm as Vm, steps = 0;
            for (var i = 1; i < a.size(); i++) {
                var v = a[i], j = i - 1;
                while (j >= 0 && after(m, a[j], v)) {
                    a[j + 1] = a[j];
                    j--;
                    steps++;
                }
                a[j + 1] = v;
                if (steps > 2000) { return fail("sort() without a function is for short lists"); }
            }
            m.cost += steps * SORT_COST;
            return a;
        }
        private function after(m as Vm, a as Object?, b as Object?) as Boolean {
            if (m.isNumber(a) && m.isNumber(b)) { return (a as Number) > (b as Number); }
            return m.text(a).compareTo(m.text(b)) > 0;
        }

        function oneToUpperCase(v as Object?) as Object? { return text(v).toUpper(); }
        function oneToLowerCase(v as Object?) as Object? { return text(v).toLower(); }
        function oneTrim(v as Object?) as Object? {
            var s = text(v), from = 0, to = s.length();
            while (from < to && " ".equals(s.substring(from, from + 1))) { from++; }
            while (to > from && " ".equals(s.substring(to - 1, to))) { to--; }
            return from < to ? s.substring(from, to) : "";
        }
        function manySplit(r as Array, at as Number, n as Number) as Object? {
            var rest = text(r[at]), by = text(r[at + 1]), out = [];
            if (by.length() == 0) {
                for (var i = 0; i < rest.length(); i++) { out.add(rest.substring(i, i + 1)); }
            } else {
                var found = rest.find(by);
                while (found != null) {
                    out.add(found > 0 ? rest.substring(0, found) : "");
                    var next = found + by.length();
                    rest = next < rest.length() ? rest.substring(next, rest.length()) as String : "";
                    found = rest.find(by);
                }
                out.add(rest);
            }
            (vm as Vm).cost += out.size();
            return out;
        }
        function manySubstring(r as Array, at as Number, n as Number) as Object? {
            var s = text(r[at]), of = part(r, at, n, s.length(), "substring");
            return of[0] < of[1] ? s.substring(of[0], of[1]) : "";
        }
        function manyCharAt(r as Array, at as Number, n as Number) as Object? {
            var s = text(r[at]), i = whole(r[at + 1], "charAt");
            return i >= 0 && i < s.length() ? s.substring(i, i + 1) : "";
        }
        function manyStartsWith(r as Array, at as Number, n as Number) as Object? {
            var found = text(r[at]).find(text(r[at + 1]));
            return found != null && found == 0;
        }
        function manyPadStart(r as Array, at as Number, n as Number) as Object? {
            var s = text(r[at]), size = whole(r[at + 1], "padStart"), with = n > 2 ? text(r[at + 2]) : " ";
            if (with.length() == 0 || size > 200) { return s; }
            while (s.length() < size) { s = with + s; }
            return s;
        }
        function manyRepeat(r as Array, at as Number, n as Number) as Object? {
            var s = text(r[at]), times = whole(r[at + 1], "repeat"), out = "";
            if (times * s.length() > 4000) { return fail("a text holds 4000 characters at most"); }
            for (var i = 0; i < times; i++) { out += s; }
            (vm as Vm).cost += times > 0 ? times : 0;
            return out;
        }
        function manyReplace(r as Array, at as Number, n as Number) as Object? {
            var s = text(r[at]), old = text(r[at + 1]), found = s.find(old);
            if (found == null) { return s; }
            var end = found + old.length();
            return (found > 0 ? s.substring(0, found) : "") + text(r[at + 2]) + (end < s.length() ? s.substring(end, s.length()) : "");
        }
        function manyToFixed(r as Array, at as Number, n as Number) as Object? {
            var digits = n > 1 ? whole(r[at + 1], "toFixed") : 0;
            if (digits < 0 || digits > 6) { return fail("toFixed() takes 0 to 6"); }
            return number(r[at], "toFixed").toFloat().format("%." + digits + "f");
        }

        private var mTints as Dictionary = {};
        private function tint(v as Object?, who as String) as Number {
            if (!(v instanceof Lang.String)) { return whole(v, who); }
            var known = mTints[v] as Number?;
            if (known != null) { return known; }
            var size = v.length(), digits = v.substring(1, size) as String;
            if (size == 4) {
                var a = digits.substring(0, 1), b = digits.substring(1, 2), c = digits.substring(2, 3);
                digits = "" + a + a + b + b + c + c;
            }
            var color = "#".equals(v.substring(0, 1)) && digits.length() == 6 ? digits.toNumberWithBase(16) : null;
            if (color == null) {
                fail(who + "() takes a colour such as RED or \"#ff8800\", and got \"" + v + "\"");
                return 0;
            }
            if (mTints.size() < 64) { mTints[v] = color; }
            return color;
        }
        function oneColor(v as Object?) as Object? {
            var to = canvas("color");
            if (to == null) { return null; }
            mColor = tint(v, "color");
            to.setColor(mColor, Graphics.COLOR_TRANSPARENT);
            return null;
        }
        function oneClear(v as Object?) as Object? {
            var to = canvas("clear"), c = tint(v, "clear");
            if (to == null) { return null; }
            to.setColor(c, c);
            to.clear();
            to.setColor(mColor, Graphics.COLOR_TRANSPARENT);
            return null;
        }

        private function font(size as Object?, words as String) as Graphics.FontType {
            if (!(size instanceof Lang.Number)) { return Graphics.FONT_SMALL; }
            if (size == 0) { return Graphics.FONT_XTINY; }
            if (size == 1) { return Graphics.FONT_TINY; }
            if (size == 2) { return Graphics.FONT_SMALL; }
            if (size == 3) { return Graphics.FONT_LARGE; }
            // Garmin's number fonts have digits and a few signs, and draw a box for anything else.
            var letters = words.toCharArray();
            for (var i = 0; i < letters.size(); i++) {
                var c = letters[i].toNumber();
                if (!(c >= 48 && c <= 58) && c != 45 && c != 46) { return Graphics.FONT_LARGE; }
            }
            return Graphics.FONT_NUMBER_HOT;
        }

        function manyText(r as Array, at as Number, n as Number) as Object? {
            var to = canvas("text");
            if (to == null || !numbers(r, at + 1, 2, "text")) { return null; }
            var words = text(r[at]), align = n > 4 && r[at + 4] instanceof Lang.Number ? r[at + 4] as Number : Graphics.TEXT_JUSTIFY_CENTER;
            to.drawText(r[at + 1], r[at + 2], font(n > 3 ? r[at + 3] : 2, words), words, align | Graphics.TEXT_JUSTIFY_VCENTER);
            return null;
        }
        function manyParagraph(r as Array, at as Number, n as Number) as Object? {
            var to = canvas("paragraph");
            if (to == null || !numbers(r, at + 1, 4, "paragraph")) { return null; }
            var words = text(r[at]), w = r[at + 3] as Number, h = r[at + 4] as Number, size = font(n > 5 ? r[at + 5] : 1, words);
            var fitted = Graphics.fitTextToArea(words, size, w.toNumber(), h.toNumber(), true);
            if (fitted != null) { to.drawText((r[at + 1] as Number) + w / 2, (r[at + 2] as Number) + h / 2, size, fitted, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER); }
            (vm as Vm).cost += words.length() >> 2;
            return null;
        }
        function manyRect(r as Array, at as Number, n as Number) as Object? {
            var to = canvas("rect");
            if (to == null || !numbers(r, at, n, "rect")) { return null; }
            if (n > 4 && (r[at + 4] as Number) > 0) { to.fillRoundedRectangle(r[at], r[at + 1], r[at + 2], r[at + 3], r[at + 4]); } else { to.fillRectangle(r[at], r[at + 1], r[at + 2], r[at + 3]); }
            return null;
        }
        private function pen(to as Graphics.Dc, r as Array, at as Number, n as Number, place as Number, otherwise as Number) as Void {
            var wide = n > place ? (r[at + place] as Number).toNumber() : otherwise;
            to.setPenWidth(wide < 1 ? 1 : wide);
        }
        function manyBox(r as Array, at as Number, n as Number) as Object? {
            var to = canvas("box");
            if (to == null || !numbers(r, at, n, "box")) { return null; }
            pen(to, r, at, n, 5, 2);
            if (n > 4 && (r[at + 4] as Number) > 0) { to.drawRoundedRectangle(r[at], r[at + 1], r[at + 2], r[at + 3], r[at + 4]); } else { to.drawRectangle(r[at], r[at + 1], r[at + 2], r[at + 3]); }
            return null;
        }
        function manyCircle(r as Array, at as Number, n as Number) as Object? {
            var to = canvas("circle");
            if (to != null && numbers(r, at, 3, "circle") && (r[at + 2] as Number) > 0) { to.fillCircle(r[at], r[at + 1], r[at + 2]); }
            return null;
        }
        function manyRing(r as Array, at as Number, n as Number) as Object? {
            var to = canvas("ring");
            if (to == null || !numbers(r, at, n, "ring") || (r[at + 2] as Number) <= 0) { return null; }
            pen(to, r, at, n, 3, 2);
            to.drawCircle(r[at], r[at + 1], r[at + 2]);
            return null;
        }
        // The watch measures degrees anticlockwise from 3 o'clock.
        function manyArc(r as Array, at as Number, n as Number) as Object? {
            var to = canvas("arc");
            if (to == null || !numbers(r, at, n, "arc")) { return null; }
            var from = r[at + 3] as Number, until = r[at + 4] as Number;
            if (until <= from || (r[at + 2] as Number) <= 0) { return null; }
            pen(to, r, at, n, 5, 8);
            if (until - from >= 360) { to.drawCircle(r[at], r[at + 1], r[at + 2]); }
            else { to.drawArc(r[at], r[at + 1], r[at + 2], Graphics.ARC_CLOCKWISE, turned(from), turned(until)); }
            return null;
        }
        private function turned(degrees as Numeric) as Number {
            var d = (90 - degrees.toNumber()) % 360;
            return d < 0 ? d + 360 : d;
        }
        function manyLine(r as Array, at as Number, n as Number) as Object? {
            var to = canvas("line");
            if (to == null || !numbers(r, at, n, "line")) { return null; }
            pen(to, r, at, n, 4, 2);
            to.drawLine(r[at], r[at + 1], r[at + 2], r[at + 3]);
            return null;
        }

        private function readable(on as Number) as Number {
            return ((on >> 16) & 255) * 3 + ((on >> 8) & 255) * 6 + (on & 255) > 1500 ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        }

        function manyButton(r as Array, at as Number, n as Number) as Object? {
            var to = canvas("button");
            if (to == null || !numbers(r, at + 1, 4, "button")) { return null; }
            var words = text(r[at]), x = r[at + 1] as Number, y = r[at + 2] as Number, w = r[at + 3] as Number, h = r[at + 4] as Number;
            to.fillRoundedRectangle(x, y, w, h, h * 0.35);
            to.setColor(readable(mColor), Graphics.COLOR_TRANSPARENT);
            to.drawText(x + w / 2, y + h / 2, font(n > 6 ? r[at + 6] : 1, words), words, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            to.setColor(mColor, Graphics.COLOR_TRANSPARENT);
            buttons.add([x, y, x + w, y + h, r[at + 5]]);
            return null;
        }

        function manyGrid(r as Array, at as Number, n as Number) as Object? {
            var to = canvas("grid");
            if (to == null) { return null; }
            var cells = list(r[at], "grid"), columns = whole(r[at + 1], "grid"), colors = list(r[at + 2], "grid"), labels = n > 3 ? r[at + 3] : null, m = vm as Vm;
            if (columns < 1 || cells.size() == 0) { return null; }
            var rows = (cells.size() + columns - 1) / columns, wide = to.getWidth(), tall = to.getHeight(), size;
            if (mRound) { size = wide * SQUARE / Math.sqrt(columns * columns + rows * rows); }
            else { size = wide * SQUARE / columns < tall * SQUARE / rows ? wide * SQUARE / columns : tall * SQUARE / rows; }
            size = size.toNumber();
            if (size < 1) { return null; }
            var left = (wide - size * columns) / 2, top = (tall - size * rows) / 2, gap = size > 12 ? size / 14 + 1 : size > 4 ? 1 : 0, corner = size / 7;
            mBoard = [left, top, size, columns, cells.size()];
            var letters = size > 70 ? Graphics.FONT_LARGE : size > 44 ? Graphics.FONT_SMALL : Graphics.FONT_XTINY;
            for (var i = 0; i < cells.size(); i++) {
                var v = cells[i], c = v instanceof Lang.Number && v >= 0 && v < colors.size() ? tint(colors[v], "grid") : null, x = left + i % columns * size, y = top + i / columns * size;
                var words = labels instanceof Lang.Array && v instanceof Lang.Number ? (v >= 0 && v < labels.size() ? labels[v] : null) : v instanceof Lang.String ? v : null;
                if (c == null && v instanceof Lang.String && colors.size() > 0) { c = tint(colors[0], "grid"); }
                if (c instanceof Lang.Number) {
                    to.setColor(c, Graphics.COLOR_TRANSPARENT);
                    if (size > 12) { to.fillRoundedRectangle(x, y, size - gap, size - gap, corner); } else { to.fillRectangle(x, y, size - gap, size - gap); }
                }
                if (words != null && !"".equals(words)) {
                    to.setColor(c instanceof Lang.Number ? readable(c) : mColor, Graphics.COLOR_TRANSPARENT);
                    to.drawText(x + (size - gap) / 2, y + (size - gap) / 2, letters, m.text(words), Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
                }
            }
            to.setColor(mColor, Graphics.COLOR_TRANSPARENT);
            m.cost += cells.size() * 2;
            return null;
        }
        function manyCellAt(r as Array, at as Number, n as Number) as Object? {
            var b = mBoard, x = whole(r[at], "cellAt"), y = whole(r[at + 1], "cellAt");
            if (b == null || x < b[0] || y < b[1]) { return -1; }
            var column = (x - b[0]) / b[2], i = (y - b[1]) / b[2] * b[3] + column;
            return column < b[3] && i < b[4] ? i : -1;
        }

        function manyList(r as Array, at as Number, n as Number) as Object? {
            var to = canvas("list");
            if (to == null) { return null; }
            var items = list(r[at], "list"), chosen = whole(r[at + 1], "list"), wide = to.getWidth(), tall = to.getHeight(), high = tall / 6;
            for (var i = chosen - 2; i <= chosen + 2; i++) {
                if (i < 0 || i >= items.size()) { continue; }
                var y = tall / 2 + (i - chosen) * high;
                if (i == chosen) {
                    to.fillRoundedRectangle(wide * 0.06, y - high * 0.46, wide * 0.88, high * 0.92, high * 0.3);
                    to.setColor(readable(mColor), Graphics.COLOR_TRANSPARENT);
                } else { to.setColor(i == chosen - 1 || i == chosen + 1 ? 0xb8bdc6 : 0x6b7078, Graphics.COLOR_TRANSPARENT); }
                if (i != chosen - 2 || n < 3) { to.drawText(wide / 2, y, i == chosen ? Graphics.FONT_SMALL : Graphics.FONT_TINY, short(text(items[i])), Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER); }
                to.setColor(mColor, Graphics.COLOR_TRANSPARENT);
            }
            if (n > 2) { to.drawText(wide / 2, tall * 0.13, Graphics.FONT_TINY, text(r[at + 2]), Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER); }
            return null;
        }
        private function short(words as String) as String { return words.length() > 22 ? words.substring(0, 21) + "…" : words; }

        function manyClock(r as Array, at as Number, n as Number) as Object? { return clockText(); }
        function manyTime(r as Array, at as Number, n as Number) as Object? {
            var t = Time.Gregorian.info(Time.now(), Time.FORMAT_SHORT);
            return { "hour" => t.hour, "minute" => t.min, "second" => t.sec, "day" => t.day, "month" => t.month, "year" => t.year, "weekday" => (t.day_of_week as Number) - 1 };
        }
        function manyNow(r as Array, at as Number, n as Number) as Object? { return System.getTimer(); }
        function manySteps(r as Array, at as Number, n as Number) as Object? { return ActivityMonitor.getInfo().steps; }
        function manyHeart(r as Array, at as Number, n as Number) as Object? {
            var info = Activity.getActivityInfo();
            return info == null ? null : info.currentHeartRate;
        }
        function manyBattery(r as Array, at as Number, n as Number) as Object? { return System.getSystemStats().battery.toNumber(); }
        function oneVibrate(v as Object?) as Object? {
            var ms = whole(v, "vibrate");
            if (Attention has :vibrate && ms > 0) { Attention.vibrate([new Attention.VibeProfile(60, ms > 2000 ? 2000 : ms)]); }
            return null;
        }
        function oneBeep(v as Object?) as Object? {
            var kind = whole(v, "beep"), tones = [Attention.TONE_KEY, Attention.TONE_START, Attention.TONE_SUCCESS, Attention.TONE_FAILURE, Attention.TONE_LOUD_BEEP];
            if (Attention has :playTone) { Attention.playTone(tones[kind < 0 || kind > 4 ? 0 : kind]); }
            return null;
        }

        private function func(v as Object?, name as String) as Func? {
            if (v == null || v instanceof Func) { return v; }
            fail(name + "() needs a function, and got " + text(v));
            return null;
        }

        function oneToast(v as Object?) as Object? {
            player().toast(text(v));
            return null;
        }
        function oneConsoleLog(v as Object?) as Object? {
            player().host.log(text(v));
            return null;
        }
        function manyExit(r as Array, at as Number, n as Number) as Object? {
            player().leaving = true;
            return null;
        }
        function manySetInterval(r as Array, at as Number, n as Number) as Object? { return player().every(func(r[at], "setInterval"), whole(r[at + 1], "setInterval"), true); }
        function manySetTimeout(r as Array, at as Number, n as Number) as Object? { return player().every(func(r[at], "setTimeout"), whole(r[at + 1], "setTimeout"), false); }
        function oneClearInterval(v as Object?) as Object? {
            if (v instanceof Lang.Number) { player().forget(v); }
            return null;
        }
        function manySave(r as Array, at as Number, n as Number) as Object? {
            var wrong = player().host.save(text(r[at]), r[at + 1]);
            return wrong == null ? null : fail("save(): " + wrong);
        }
        function manyLoad(r as Array, at as Number, n as Number) as Object? {
            var v = player().host.load(text(r[at]));
            return v == null && n > 1 ? r[at + 1] : copied(v, 8);
        }
        function manyMenu(r as Array, at as Number, n as Number) as Object? {
            var items = list(r[at + 1], "menu"), names = [], then = func(r[at + 2], "menu");
            for (var i = 0; i < items.size() && i < 60; i++) { names.add(text(items[i])); }
            if (names.size() > 0) { showMenu(player(), text(r[at]), names, then); }
            return null;
        }
        function manyAsk(r as Array, at as Number, n as Number) as Object? {
            if (!showKeyboard(player(), text(r[at]), func(r[at + 1], "ask"))) { fail("ask(): this watch has no keyboard for apps"); }
            return null;
        }
        function manyConfirm(r as Array, at as Number, n as Number) as Object? {
            showQuestion(player(), text(r[at]), func(r[at + 1], "confirm"));
            return null;
        }
        function manyHost(r as Array, at as Number, n as Number) as Object? { return player().host.call(text(r[at]), r.slice(at + 1, at + n)); }
    }

    function clockText() as String {
        var now = System.getClockTime(), hour = now.hour;
        if (!System.getDeviceSettings().is24Hour) { hour = hour % 12 == 0 ? 12 : hour % 12; }
        return hour + ":" + now.min.format("%02d");
    }
}
