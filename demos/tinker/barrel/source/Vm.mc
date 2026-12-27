import Toybox.Lang;
import Toybox.Math;

module Tinker {
    const MOST_ITEMS = 2000;

    class Func {
        var fn as Number;
        var cells as Array?;
        function initialize(index as Number, taken as Array?) {
            fn = index;
            cells = taken;
        }
    }

    // Runs a compiled program: one accumulator, and one slot for each constant, variable and temporary. It can stop
    // after any instruction and carry on later, because the watch ends an app whose callback runs too long.
    class Vm {
        const FN_FIELDS = 7;
        const MOST_CALLS = 64;
        const MOST_TEXT = 4000;
        const STOP = 1000000;

        var busy as Boolean = false;
        var result as Object?;
        var error as String?;
        var errorAt as Number = 0;
        var left as Number = 0;
        private var mAgain as Boolean = false;
        private var mPutOff as Boolean = false;
        // Steps a built-in function took beyond its own instruction. STOP ends the run.
        var cost as Number = 0;

        private var mCode as Array<Number>;
        private var mFns as Array<Number>;
        private var mSlots as Array;
        private var mCalls as Array;
        private var mDepth as Number = 0;
        private var mPc as Number = 0;
        private var mOne as Array<Method>;
        private var mMany as Array<Method>;

        function initialize(program as Dictionary, natives as Natives, width as Number, height as Number) {
            mCode = program["code"] as Array<Number>;
            mFns = program["fns"] as Array<Number>;
            mOne = oneTable(natives);
            mMany = manyTable(natives);
            natives.vm = self;
            mCalls = new [MOST_CALLS];
            var given = program["slots"] as Array, slots = new [program["size"] as Number];
            for (var i = 0; i < given.size(); i++) {
                var v = given[i];
                slots[i] = v instanceof Lang.Dictionary ? new Func(v["f"] as Number, null) : constant(v);
            }
            slots[3] = width;
            slots[4] = height;
            mSlots = slots;
        }

        // The JSON a program comes in gives a Long for a whole number past 32 bits.
        private function constant(v as Object?) as Object? {
            if (v instanceof Lang.Long) { return v.toFloat(); }
            if (v instanceof Lang.Array) {
                for (var i = 0; i < v.size(); i++) { v[i] = constant(v[i]); }
            }
            return v;
        }

        function start(f as Func, args as Array) as Void {
            enter(f, args, 0, args.size());
            mDepth = 0;
            mPc = mFns[f.fn * FN_FIELDS];
            busy = true;
            result = null;
        }

        function fail(text as String) as Object? {
            if (error == null) { error = text; }
            cost = STOP;
            return null;
        }

        function giveUp(text as String) as Void {
            fail(text);
            errorAt = mPc;
            busy = false;
        }

        // A native function asks for its steps before it starts. Without enough left in this callback, the program pauses
        // and calls it again in the next one. It then runs whatever it costs, so this can't go on for ever.
        function begin(steps as Number) as Boolean {
            if (cost + steps > left && !mAgain) {
                mAgain = true;
                mPutOff = true;
                cost = STOP;
                return false;
            }
            cost += steps;
            return true;
        }

        private function enter(f as Func, from as Array, at as Number, count as Number) as Void {
            var r = mSlots, info = f.fn * FN_FIELDS, params = mFns[info + 1], wanted = mFns[info + 2], cells = f.cells;
            for (var i = 0; i < wanted; i++) { r[params + i] = i < count ? from[at + i] : null; }
            if (cells != null) {
                var boxes = mFns[info + 5];
                for (var i = 0; i < cells.size(); i++) { r[boxes + i] = cells[i]; }
            }
        }

        private function leave(a as Object?, pc as Number, depth as Number, steps as Number) as Boolean {
            result = a;
            mPc = pc;
            mDepth = depth;
            left = steps;
            if (error != null) {
                errorAt = pc - 1;
                busy = false;
            }
            return !busy;
        }

        // Runs up to `steps` instructions, and says whether the program is done.
        function run(steps as Number) as Boolean {
            try {
                return go(steps);
            } catch (e) {
                fail("" + e.getErrorMessage());
                return leave(null, 0, 0, 0);
            }
        }

        private function go(steps as Number) as Boolean {
            var one = mOne, many = mMany, c = mCode, r = mSlots, fns = mFns, calls = mCalls, a = result, pc = mPc, sp = mDepth;
            cost = 0;
            while (steps > 0) {
                var i = c[pc] as Number, op = i & 63;
                pc++;
                steps--;
                if (op < 16) {
                    if (op < 8) {
                        if (op < 4) {
                            if (op < 2) {
                                if (op == 0) { a = r[i >> 6]; } else { r[i >> 6] = a; }
                            } else if (op == 2) { a = i >> 6; } else { pc = i >> 6; }
                        } else if (op < 6) {
                            if (op == 4) {
                                var s = (i >> 6) & 8191, v = (r[s] as Number) + 1;
                                r[s] = v;
                                if (v < (r[c[pc] as Number] as Number)) { pc = i >> 19; } else { pc++; }
                            } else {
                                var o = r[(i >> 6) & 8191], k = r[i >> 19];
                                if (o instanceof Lang.Array && k instanceof Lang.Number) { a = k >= 0 && k < o.size() ? o[k] : null; }
                                else {
                                    a = get(o, k);
                                    steps -= cost;
                                }
                            }
                        } else {
                            var b = r[i >> 6];
                            if (op == 6 || (a instanceof Lang.Number && b instanceof Lang.Number)) { a = (a as Number) + (b as Number); }
                            else {
                                a = add(a, b);
                                if (cost > 0) {
                                    steps -= cost;
                                    cost = 0;
                                }
                            }
                        }
                    } else if (op < 12) {
                        var b = r[(i >> 6) & 8191] as Number;
                        if (op < 10) {
                            if (op == 8) { if ((a as Number) < b) { pc = i >> 19; } } else if ((a as Number) >= b) { pc = i >> 19; }
                        } else if (op == 10) { if ((a as Number) <= b) { pc = i >> 19; } } else if ((a as Number) > b) { pc = i >> 19; }
                    } else if (op < 14) {
                        var is = (a instanceof Lang.Number || a instanceof Lang.Float) && (a as Number) == ((i >> 6) & 8191);
                        if (is == (op == 12)) { pc = i >> 19; }
                    } else if (op == 14) {
                        var s = (i >> 6) & 8191;
                        r[s] = (r[s] as Number) + (i >> 19);
                    } else {
                        var s = i >> 6;
                        r[s] = (r[s] as Number) + (a as Number);
                    }
                } else if (op < 32) {
                    if (op < 24) {
                        if (op < 20) {
                            var n = (i >> 6) & 8191;
                            if (op < 18) {
                                if (op == 16) { if ((a as Number) < n) { pc = i >> 19; } } else if ((a as Number) >= n) { pc = i >> 19; }
                            } else if (op == 18) { if ((a as Number) <= n) { pc = i >> 19; } } else if ((a as Number) > n) { pc = i >> 19; }
                        } else if (op < 22) {
                            if (op == 20) { a = (a as Number) - (r[i >> 6] as Number); } else { a = (a as Number) * (r[i >> 6] as Number); }
                        } else if (op == 22) { a = (a as Number) + (i >> 6); }
                        else {
                            var b = r[i >> 6];
                            if (isNumber(a) && isNumber(b)) { a = (a as Number) - (b as Number); }
                            else {
                                fail("- needs two numbers, and got " + show(a) + " and " + show(b));
                                break;
                            }
                        }
                    } else if (op < 28) {
                        var yes = a instanceof Lang.Boolean ? a : truth(a);
                        if (yes == ((op & 1) == 1)) { pc = i >> 6; }
                    } else if (op < 30) {
                        if (same(a, r[(i >> 6) & 8191]) == (op == 28)) { pc = i >> 19; }
                    } else {
                        var v = op == 30 ? a : r[i >> 6];
                        if (!(v instanceof Lang.Number || v instanceof Lang.Float)) {
                            fail("this needs a number, and got " + show(v) + (v instanceof Lang.String ? ". Use a.localeCompare(b) to put texts in order" : ""));
                            break;
                        }
                    }
                } else if (op < 40) {
                    if (op < 36) {
                        if (op == 32) {
                            if (sp >= MOST_CALLS) { fail("too many calls inside each other: does a function call itself for ever?"); break; }
                            calls[sp] = pc;
                            sp++;
                            pc = i >> 6;
                        } else if (op == 33) {
                            if (sp == 0) {
                                busy = false;
                                break;
                            }
                            sp--;
                            var back = calls[sp];
                            if (back instanceof Lang.Number) { pc = back; }
                            else {
                                var kept = (back as Array)[2] as Array, from = (back as Array)[1] as Number;
                                for (var k = 0; k < kept.size(); k++) { r[from + k] = kept[k]; }
                                pc = (back as Array)[0] as Number;
                                calls[sp] = null;
                            }
                        } else {
                            left = steps;
                            if (op == 34) {
                                if (i < 64 && a instanceof Lang.Array) { a = a.size(); } else { a = one[i >> 6].invoke(a); }
                            } else { a = many[(i >> 19) & 255].invoke(r, (i >> 6) & 8191, i >> 27); }
                            if (cost > 0) {
                                steps -= cost;
                                cost = 0;
                                if (mPutOff) {
                                    mPutOff = false;
                                    pc--;
                                } else { mAgain = false; }
                            }
                        }
                    } else if (op == 36) {
                        if (!(a instanceof Func)) { fail("this isn't a function, so it can't be called: " + show(a)); break; }
                        if (sp >= MOST_CALLS) { fail("too many calls inside each other: does a function call itself for ever?"); break; }
                        var info = a.fn * FN_FIELDS, from = fns[info + 3], to = fns[info + 4];
                        calls[sp] = to > 0 ? [pc, from, r.slice(from, to)] : pc;
                        sp++;
                        enter(a, r, (i >> 6) & 8191, i >> 19);
                        pc = fns[info];
                    } else if (op == 37) {
                        put(r[(i >> 6) & 8191], r[i >> 19], a);
                        steps -= cost;
                    } else if (op == 38) {
                        a = get(r[i >> 6], a);
                        steps -= cost;
                    } else { a = (a as Number) % (i >> 6); }
                } else if (op < 48) {
                    if (op < 44) {
                        if (op < 42) {
                            a = divide(a, r[i >> 6], op == 40);
                            steps -= cost;
                        } else if (op == 42) {
                            a = get(a, r[i >> 6]);
                            steps -= cost;
                        } else {
                            var from = (i >> 6) & 8191, n = i >> 19;
                            a = n == 0 ? [] : r.slice(from, from + n);
                        }
                    } else if (op == 44) { a = {}; }
                    else if (op == 45) { a = -(a as Number); }
                    else if (op == 46) {
                        if (a instanceof Lang.Float) { a = a.toNumber(); }
                        else if (a instanceof Lang.Boolean || a == null) { a = truth(a) ? 1 : 0; }
                        else if (!(a instanceof Lang.Number)) { fail("this needs a whole number, and got " + show(a)); break; }
                    } else { a = [a]; }
                } else if (op < 51) {
                    if (op == 48) { a = (r[i >> 6] as Array)[0]; }
                    else if (op == 49) {
                        var cell = r[i >> 6] as Array;
                        cell[0] = a;
                    }
                    else {
                        var fn = i >> 19, from = (i >> 6) & 8191;
                        a = new Func(fn, r.slice(from, from + fns[fn * FN_FIELDS + 6]));
                    }
                } else {
                    var x = a as Number, y = r[i >> 6] as Number;
                    if (op == 51) { a = x & y; } else if (op == 52) { a = x | y; } else if (op == 53) { a = x ^ y; } else if (op == 54) { a = x << (y & 31); } else { a = x >> (y & 31); }
                }
            }
            return leave(a, pc, sp, steps);
        }

        function get(o as Object?, k as Object?) as Object? {
            if (o instanceof Lang.Array) {
                var at = wholeIndex(k);
                return at != null && at >= 0 && at < o.size() ? o[at] : null;
            }
            if (o instanceof Lang.Dictionary) {
                var v = k == null ? null : o[k];
                return v != null || k == null ? v : o[keyIn(o, k)];
            }
            if (o instanceof Lang.String) {
                var at = wholeIndex(k);
                return at != null && at >= 0 && at < o.length() ? o.substring(at, at + 1) : null;
            }
            return fail("can't read " + show(k) + " of " + show(o));
        }

        // JavaScript has one key for 1 and "1", where a Dictionary has two.
        private function keyIn(o as Dictionary, k as Object) as Object {
            if (o.hasKey(k)) { return k; }
            var other = null;
            if (k instanceof Lang.Number) { other = k.toString(); }
            else if (k instanceof Lang.String) {
                var n = k.toNumber();
                if (n != null && n.toString().equals(k)) { other = n; }
            }
            return other != null && o.hasKey(other) ? other : k;
        }

        private function wholeIndex(k as Object?) as Number? {
            if (k instanceof Lang.Number) { return k; }
            if (k instanceof Lang.Float) { return k == k.toNumber() ? k.toNumber() : null; }
            if (k instanceof Lang.String) { return k.toNumber(); }
            return null;
        }

        private function put(o as Object?, k as Object?, v as Object?) as Void {
            if (o instanceof Lang.Array) {
                var at = wholeIndex(k), size = o.size();
                if (at == null || at < 0) { fail("a list has no place " + show(k)); }
                else if (at < size) { o[at] = v; }
                else if (at >= MOST_ITEMS) { fail("a list holds " + MOST_ITEMS + " items at most"); }
                else {
                    while (size < at) {
                        o.add(null);
                        size++;
                    }
                    o.add(v);
                }
            } else if (o instanceof Lang.Dictionary && k != null) { o[keyIn(o, k)] = v; }
            else { fail("can't set " + show(k) + " of " + show(o)); }
        }

        private function add(a as Object?, b as Object?) as Object? {
            if (isNumber(a) && isNumber(b)) { return (a as Number) + (b as Number); }
            if (a instanceof Lang.String || b instanceof Lang.String) {
                var x = text(a), y = text(b);
                if (x.length() + y.length() > MOST_TEXT) { return fail("a text holds " + MOST_TEXT + " characters at most"); }
                return x + y;
            }
            return fail("+ needs numbers or text, and got " + show(a) + " and " + show(b));
        }

        private function divide(a as Object?, b as Object?, whole as Boolean) as Object? {
            if (!isNumber(a) || !isNumber(b)) { return fail((whole ? "/" : "%") + " needs two numbers, and got " + show(a) + " and " + show(b)); }
            if ((b as Number) == 0) { return fail("can't divide by zero"); }
            if (a instanceof Lang.Number && b instanceof Lang.Number) {
                if (!whole) { return a % b; }
                return a % b == 0 ? a / b : a.toFloat() / b;
            }
            var x = (a as Number).toFloat(), y = (b as Number).toFloat();
            return whole ? x / y : x - y * (x / y).toNumber();
        }

        function isNumber(v as Object?) as Boolean { return v instanceof Lang.Number || v instanceof Lang.Float; }

        function truth(v as Object?) as Boolean {
            if (v instanceof Lang.Boolean) { return v; }
            if (v == null) { return false; }
            if (isNumber(v)) { return (v as Number) != 0; }
            return !(v instanceof Lang.String) || v.length() > 0;
        }

        function same(a as Object?, b as Object?) as Boolean {
            if (a == null || b == null) { return a == null && b == null; }
            if (a instanceof Lang.String) { return b instanceof Lang.String && a.equals(b); }
            if (isNumber(a)) { return isNumber(b) && (a as Number) == (b as Number); }
            if (a instanceof Lang.Boolean) { return b instanceof Lang.Boolean && a == b; }
            return !(b instanceof Lang.String || b instanceof Lang.Boolean || isNumber(b)) && a == b;
        }

        // As JavaScript writes it: no zeros after a whole number.
        function text(v as Object?) as String { return written(v, 3, false); }

        function show(v as Object?) as String { return written(v, 1, true); }

        private function written(v as Object?, deep as Number, quoted as Boolean) as String {
            if (v == null) { return "null"; }
            if (v instanceof Lang.String) { return quoted ? "\"" + (v.length() > 24 ? v.substring(0, 24) + "…" : v) + "\"" : v; }
            if (v instanceof Lang.Float) {
                if (v >= 2147483648.0 || v <= -2147483648.0) { return v.format("%.0f"); }
                if (v == v.toNumber()) { return v.toNumber().toString(); }
                var digits = v.format("%.5f"), end = digits.length();
                while (end > 1 && "0".equals(digits.substring(end - 1, end))) { end--; }
                return digits.substring(0, end) as String;
            }
            if (v instanceof Func) { return "a function"; }
            if (v instanceof Lang.Array) {
                if (deep <= 0) { return "a list"; }
                var out = "";
                for (var i = 0; i < v.size() && out.length() < MOST_TEXT; i++) { out += (i > 0 ? "," : "") + written(v[i], deep - 1, false); }
                cost += v.size();
                return quoted ? "[" + out + "]" : out;
            }
            if (v instanceof Lang.Dictionary) {
                if (deep <= 0) { return "an object"; }
                var keys = v.keys(), out = "";
                for (var i = 0; i < keys.size() && out.length() < MOST_TEXT; i++) { out += (i > 0 ? ", " : "") + keys[i] + ": " + written(v[keys[i]], deep - 1, true); }
                return "{" + out + "}";
            }
            return v.toString();
        }
    }
}
