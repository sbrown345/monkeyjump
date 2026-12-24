import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

module Tinker {
    // One screen of a program: its own, or one that screen() put on top.
    class Screen {
        var on as Dictionary?;
        // The chosen row of each rows(), by title.
        var places as Dictionary = {};
        var page as Number = 0;
        var focus as Number = -1;
        var focusable as Number = 0;
        function initialize(handlers as Dictionary?) { on = handlers; }
    }

    // Parts of a screen that take taps and buttons by themselves. A program calls them in draw(), and they say again on
    // each draw what they do, so nothing has to be taken down.
    class Widgets {
        const MOST_SCREENS = 8;
        const MIDDLE = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        // Hearts, diamonds, clubs and spades as bars on 7 × 7 pixels: left, top, width, height.
        const SUITS = [[1, 0, 2, 1, 4, 0, 2, 1, 0, 1, 7, 2, 1, 3, 5, 1, 2, 4, 3, 1, 3, 5, 1, 1], [3, 0, 1, 7, 2, 1, 3, 5, 1, 2, 5, 3, 0, 3, 7, 1], [2, 0, 3, 2, 0, 2, 3, 3, 4, 2, 3, 3, 3, 2, 1, 5, 2, 6, 3, 1], [3, 0, 1, 7, 2, 1, 3, 1, 1, 2, 5, 1, 0, 3, 7, 2, 2, 6, 3, 1]] as Array<Array<Number>>;
        const KEYS = ["qwertyuiop", "asdfghjkl", "zxcvbnm", "<>"] as Array<String>;
        const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as Array<String>;

        private var mNatives as Natives?;
        private var mScreens as Array<Screen> = [new Screen(null)] as Array<Screen>;
        // [left, top, right, bottom, function, values it gets]
        private var mAreas as Array<Array> = [] as Array<Array>;
        // [first place in the order of focus, how many places, function, values it gets or null for the place itself]
        private var mSpots as Array<Array> = [] as Array<Array>;
        private var mFocusable as Number = 0;
        private var mMustChoose as Boolean = false;
        // [title, how many, function]
        private var mRows as Array?;
        private var mPages as Number = 0;

        function initialize(natives as Natives) { mNatives = natives; }
        function stop() as Void {
            mNatives = null;
            mScreens = [new Screen(null)] as Array<Screen>;
            startDrawing();
        }

        private function own() as Natives { return mNatives as Natives; }
        function top() as Screen { return mScreens[mScreens.size() - 1]; }
        function handlers() as Dictionary? { return top().on; }
        function closeScreen() as Boolean {
            if (mScreens.size() < 2) { return false; }
            mScreens = mScreens.slice(0, -1) as Array<Screen>;
            startDrawing();
            return true;
        }

        function startDrawing() as Void {
            mAreas = [] as Array<Array>;
            mSpots = [] as Array<Array>;
            mFocusable = 0;
            mMustChoose = false;
            mRows = null;
            mPages = 0;
        }

        // Other parts on the screen than at the last draw lose the focus. Says whether the screen has to be drawn again.
        function settle() as Boolean {
            var screen = top(), same = screen.focusable == mFocusable;
            screen.focusable = mFocusable;
            if (same || screen.focus < 0) { return false; }
            screen.focus = -1;
            return true;
        }

        // Returns [function, values] for the player to run, [] when the touch or button was used up here, or null.
        function tap(x as Number, y as Number) as Array? {
            for (var i = mAreas.size() - 1; i >= 0; i--) {
                var a = mAreas[i];
                if (x >= (a[0] as Numeric) && y >= (a[1] as Numeric) && x < (a[2] as Numeric) && y < (a[3] as Numeric)) {
                    top().focus = -1;
                    if (a[5] instanceof Lang.Number) { return moveTo(a[5] as Number); }
                    return [a[4], a[5]];
                }
            }
            return null;
        }

        private function moveTo(row as Number) as Array {
            var rows = mRows as Array, count = rows[1] as Number;
            if (row < 0) { row = 0; }
            if (row >= count) { row = count - 1; }
            top().places[rows[0]] = row;
            return rows[2] == null ? [] : [rows[2], [row]];
        }

        function scroll(by as Number, around as Boolean) as Boolean {
            if (mRows != null) {
                var rows = mRows as Array, count = rows[1] as Number;
                if (count == 0) { return true; }
                var to = (top().places[rows[0]] as Number) + by;
                if (around) { to = (to + count) % count; }
                top().places[rows[0]] = to < 0 ? 0 : to >= count ? count - 1 : to;
                return true;
            }
            if (mPages > 1) {
                top().page = (top().page + (by > 0 ? 1 : mPages - 1)) % mPages;
                return true;
            }
            return false;
        }

        function start() as Array? {
            var rows = mRows;
            if (rows == null) { return null; }
            return (rows[1] as Number) > 0 ? moveTo(top().places[rows[0]] as Number) : [];
        }

        function focusKey(name as String) as Array? {
            if (mFocusable == 0) { return null; }
            var screen = top(), at = screen.focus < mFocusable ? screen.focus : -1;
            if ("start".equals(name)) {
                if (at < 0 && !mMustChoose) { at = mFocusable - 1; }
                if (at >= 0) {
                    for (var i = 0; i < mSpots.size(); i++) {
                        var s = mSpots[i], place = at - (s[0] as Number);
                        if (place >= 0 && place < (s[1] as Number)) { return [s[2], s[3] == null ? [place] : s[3]]; }
                    }
                }
                at = 0;
            } else if (at < 0) { at = "down".equals(name) ? 0 : mFocusable - 1; }
            else { at = (at + ("down".equals(name) ? 1 : mFocusable - 1)) % mFocusable; }
            screen.focus = at;
            return [];
        }

        // Returns the place in it that has the focus, or -1.
        function spot(count as Number, f as Func?, values as Array?, mustChoose as Boolean) as Number {
            var first = mFocusable, at = top().focus - first;
            mSpots.add([first, count, f, values]);
            mFocusable += count;
            if (mustChoose) { mMustChoose = true; }
            return at >= 0 && at < count ? at : -1;
        }

        function press(words as String, x as Numeric, y as Numeric, w as Numeric, h as Numeric, f as Func?, values as Array, size as Object?, mustChoose as Boolean) as Void {
            var n = own(), to = n.dc as Graphics.Dc, color = n.mColor, font = n.font(size, words), round = h * 0.35;
            to.fillRoundedRectangle(x, y, w, h, round);
            if (spot(1, f, values, mustChoose) == 0) {
                to.setPenWidth(3);
                to.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
                to.drawRoundedRectangle(x - 5, y - 5, w + 10, h + 10, round + 5);
            }
            if (words.length() > 1 && to.getTextWidthInPixels(words, font) > w * 0.9) { font = Graphics.FONT_XTINY; }
            to.setColor(n.readable(color), Graphics.COLOR_TRANSPARENT);
            to.drawText(x + w / 2, y + h / 2, font, fitted(to, words, font, w * 0.94), MIDDLE);
            to.setColor(color, Graphics.COLOR_TRANSPARENT);
            mAreas.add([x, y, x + w, y + h, f, values]);
            n.spend(8);
        }

        function fitted(to as Graphics.Dc, words as String, font as Graphics.FontType, wide as Numeric) as String {
            var needs = to.getTextWidthInPixels(words, font);
            if (needs <= wide || words.length() < 3) { return words; }
            var keep = (words.length() * wide / needs).toNumber() - 1;
            return words.substring(0, keep < 1 ? 1 : keep) + "…";
        }

        // How wide the screen is at a height, with a margin.
        private function wideAt(to as Graphics.Dc, y as Numeric) as Numeric {
            var wide = to.getWidth();
            if (!own().mRound) { return wide * 0.94; }
            var from = (y * 2.0 / to.getHeight() - 1).abs();
            return from >= 1 ? 0 : wide * Math.sqrt(1 - from * from) * 0.94;
        }

        function manyRows(r as Array, at as Number, n as Number) as Object? {
            var nat = own(), to = nat.canvas("rows");
            if (to == null) { return null; }
            var title = nat.text(r[at]), items = nat.list(r[at + 1], "rows"), then = n > 2 ? nat.func(r[at + 2], "rows") : null, count = items.size(), places = top().places, chosen = places[title] as Number?;
            if (chosen == null) { chosen = 0; }
            if (chosen >= count) { chosen = count > 0 ? count - 1 : 0; }
            places[title] = chosen;
            mRows = [title, count, then];
            var wide = to.getWidth(), tall = to.getHeight(), high = tall * 0.172, color = nat.mColor;
            for (var i = chosen - 2; i <= chosen + 2; i++) {
                if (i < 0 || i >= count) { continue; }
                var y = tall * 0.53 + (i - chosen) * high;
                if (i == chosen - 2 || y > tall) { continue; }
                var item = items[i], words = item, note = null, done = null, tone = null;
                if (item instanceof Lang.Dictionary) {
                    words = item["text"];
                    note = item["note"];
                    done = item["done"];
                    tone = item["color"];
                }
                var on = i == chosen, room = wideAt(to, y + (i < chosen ? -high : high) * 0.3) * 0.92, ink = on ? nat.readable(color) : i > chosen + 1 ? 0x8a8f98 : 0xd5d9e0, middle = wide / 2, left = middle - room / 2;
                if (on) {
                    to.setColor(color, Graphics.COLOR_TRANSPARENT);
                    to.fillRoundedRectangle(middle - room / 2 - 4, y - high * 0.47, room + 8, high * 0.94, high * 0.3);
                } else if (tone != null) { ink = nat.tint(tone, "rows"); }
                to.setColor(ink, Graphics.COLOR_TRANSPARENT);
                if (done != null) {
                    var size = high * 0.16;
                    to.setPenWidth(3);
                    to.drawCircle(left + size * 2, y, size);
                    if (done == true) { to.fillCircle(left + size * 2, y, size * 0.6); }
                    middle += size * 1.6;
                    room -= size * 4;
                }
                var font = on && note == null ? Graphics.FONT_SMALL : Graphics.FONT_TINY, text = nat.text(words);
                to.drawText(middle, note == null ? y : y - high * 0.17, font, fitted(to, text, font, room * 0.94), MIDDLE);
                if (note != null) { to.drawText(middle, y + high * 0.24, Graphics.FONT_XTINY, fitted(to, nat.text(note), Graphics.FONT_XTINY, room * 0.8), MIDDLE); }
                mAreas.add([0, y - high / 2, wide, y + high / 2, null, i]);
                nat.spend(16);
            }
            if (count == 0) {
                to.setColor(0x8a8f98, Graphics.COLOR_TRANSPARENT);
                to.drawText(wide / 2, tall / 2, Graphics.FONT_TINY, "Nothing here", MIDDLE);
            }
            to.setColor(color, Graphics.COLOR_TRANSPARENT);
            to.drawText(wide / 2, tall * 0.13, Graphics.FONT_TINY, fitted(to, title, Graphics.FONT_TINY, wideAt(to, tall * 0.09)), MIDDLE);
            return null;
        }

        function manyCard(r as Array, at as Number, n as Number) as Object? {
            var nat = own(), to = nat.canvas("card");
            if (to == null) { return null; }
            var title = nat.text(r[at]), value = nat.text(r[at + 1]), wide = to.getWidth(), tall = to.getHeight();
            to.drawText(wide / 2, tall * 0.17, Graphics.FONT_SMALL, fitted(to, title, Graphics.FONT_SMALL, wideAt(to, tall * 0.12)), MIDDLE);
            to.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            var room = wide * 0.86, font = nat.font(4, value);
            if (to.getTextWidthInPixels(value, font) > room) { font = nat.font(3, value); }
            if (to.getTextWidthInPixels(value, font) <= room) { to.drawText(wide / 2, tall * 0.41, font, value, MIDDLE); }
            else { boxed(to, value, wide / 2, tall * 0.4, room, tall * 0.32, Graphics.FONT_SMALL); }
            if (n > 2 && r[at + 2] != null) {
                to.setColor(0xa9aeb8, Graphics.COLOR_TRANSPARENT);
                boxed(to, nat.text(r[at + 2]), wide / 2, tall * 0.62, wide * 0.84, tall * 0.14, Graphics.FONT_TINY);
            }
            to.setColor(nat.mColor, Graphics.COLOR_TRANSPARENT);
            nat.spend(14);
            return null;
        }

        private function boxed(to as Graphics.Dc, words as String, x as Numeric, y as Numeric, w as Numeric, h as Numeric, font as Graphics.FontDefinition) as Void {
            var sizes = [font, Graphics.FONT_TINY, Graphics.FONT_XTINY];
            for (var i = 0; i < 3; i++) {
                var fits = Graphics.fitTextToArea(words, sizes[i], w.toNumber(), h.toNumber(), i == 2);
                if (fits != null) {
                    to.drawText(x, y, sizes[i], fits, MIDDLE);
                    break;
                }
            }
            own().spend(20 + (words.length() >> 2));
        }

        function manyButtons(r as Array, at as Number, n as Number) as Object? {
            var nat = own(), to = nat.canvas("buttons");
            if (to == null) { return null; }
            var labels = nat.list(r[at], "buttons"), then = nat.func(r[at + 1], "buttons"), count = labels.size(), wide = to.getWidth(), tall = to.getHeight();
            if (count == 0) { return null; }
            if (count > 3) { return nat.fail("buttons() has room for 3 at most: use choices() or rows() for more"); }
            var gap = wide * 0.025, room = wideAt(to, tall * 0.855) * 0.93, w = count == 1 ? wide * 0.42 : (room - gap * (count - 1)) / count, left = (wide - w * count - gap * (count - 1)) / 2;
            for (var i = 0; i < count; i++) { press(nat.text(labels[i]), left + i * (w + gap), tall * 0.725, w, tall * 0.135, then, [i], 1, false); }
            return null;
        }

        function manyChoices(r as Array, at as Number, n as Number) as Object? {
            var nat = own(), to = nat.canvas("choices");
            if (to == null) { return null; }
            var options = nat.list(r[at + 1], "choices"), then = nat.func(r[at + 2], "choices"), count = options.size(), wide = to.getWidth(), tall = to.getHeight(), color = nat.mColor;
            if (count < 1 || count > 4) { return nat.fail("choices() takes 1 to 4 options: use rows() for more"); }
            var brief = count == 4;
            for (var i = 0; i < count; i++) { if (nat.text(options[i]).length() > 9) { brief = false; } }
            var from = brief ? 0.5 : count == 4 ? 0.42 : count == 3 ? 0.46 : 0.54;
            to.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            boxed(to, nat.text(r[at]), wide / 2, tall * (from + 0.08) / 2, wide * 0.72, tall * (from - 0.1), Graphics.FONT_SMALL);
            to.setColor(color, Graphics.COLOR_TRANSPARENT);
            var high = brief ? 0.165 : count == 4 ? 0.118 : 0.135, step = high + 0.02;
            for (var i = 0; i < count; i++) {
                var y = tall * (from + step * (brief ? i / 2 : i)), w = brief ? wide * 0.335 : wideAt(to, y + tall * high) * 0.96;
                if (w > wide * 0.82) { w = wide * 0.82; }
                press(nat.text(options[i]), brief ? wide * (i % 2 == 0 ? 0.155 : 0.51) : (wide - w) / 2, y, w, tall * high, then, [i], 1, true);
            }
            return null;
        }

        function manyLetters(r as Array, at as Number, n as Number) as Object? {
            var nat = own(), to = nat.canvas("letters");
            if (to == null) { return null; }
            var then = nat.func(r[at], "letters"), colors = n > 1 && r[at + 1] instanceof Lang.Dictionary ? r[at + 1] as Dictionary : {}, wide = to.getWidth(), tall = to.getHeight(), h = tall * 0.115;
            for (var row = 0; row < (n > 2 && r[at + 2] == false ? 3 : 4); row++) {
                var keys = (KEYS[row] as String).toCharArray(), w = wide * (row == 3 ? 0.27 : 0.0875), left = (wide - keys.size() * w) / 2, y = tall * 0.44 + row * h;
                for (var i = 0; i < keys.size(); i++) {
                    var key = keys[i].toString(), tone = colors[key], ink = tone == null ? 0x3a3f4a : nat.tint(tone, "letters"), act = "<".equals(key) || ">".equals(key), x = left + i * w;
                    to.setColor(act ? nat.mColor : ink, Graphics.COLOR_TRANSPARENT);
                    to.fillRoundedRectangle(x + 1, y + 1, w - 3, h - 3, 6);
                    to.setColor(nat.readable(act ? nat.mColor : ink), Graphics.COLOR_TRANSPARENT);
                    to.drawText(x + w / 2, y + h / 2, Graphics.FONT_TINY, act ? ("<".equals(key) ? "DEL" : "OK") : key, MIDDLE);
                    mAreas.add([x, y, x + w, y + h, then, [key]]);
                    spot(1, then, [key], true);
                }
            }
            nat.spend(26 * 7);
            to.setColor(nat.mColor, Graphics.COLOR_TRANSPARENT);
            return null;
        }

        function onePages(v as Object?) as Object? {
            var nat = own(), to = nat.canvas("pages"), count = nat.whole(v, "pages"), screen = top();
            if (to == null) { return 0; }
            mPages = count;
            if (screen.page >= count) { screen.page = 0; }
            for (var i = 0; i < count && count > 1; i++) {
                to.setColor(i == screen.page ? Graphics.COLOR_WHITE : 0x4a4f58, Graphics.COLOR_TRANSPARENT);
                to.fillCircle(to.getWidth() * 0.965, to.getHeight() * (0.5 + (i - (count - 1) / 2.0) * 0.035), to.getWidth() * 0.008);
            }
            to.setColor(nat.mColor, Graphics.COLOR_TRANSPARENT);
            return screen.page;
        }

        function oneScreen(v as Object?) as Object? {
            var nat = own();
            if (v instanceof Func) { v = { "draw" => v }; }
            if (!(v instanceof Lang.Dictionary) || !(v["draw"] instanceof Func)) { return nat.fail("screen() takes a function that draws, or an object such as { draw, onTap }"); }
            if (nat.dc != null) { return nat.fail("screen() only works outside draw(): call it when something is pressed"); }
            if (mScreens.size() >= MOST_SCREENS) { return nat.fail("screen(): too many on top of each other"); }
            mScreens.add(new Screen(v));
            startDrawing();
            return null;
        }
        function manyBack(r as Array, at as Number, n as Number) as Object? {
            if (!closeScreen()) { own().manyExit(r, at, n); }
            return null;
        }

        function manyGauge(r as Array, at as Number, n as Number) as Object? {
            var nat = own(), to = nat.canvas("gauge");
            if (to == null || !nat.numbers(r, at, n, "gauge")) { return null; }
            var part = (r[at] as Numeric).toFloat(), wide = to.getWidth(), tall = to.getHeight(), thick = n > 1 ? r[at + 1] as Numeric : wide * 0.03, radius = (wide < tall ? wide : tall) / 2 - thick / 2 - 3;
            to.setPenWidth(thick.toNumber() < 1 ? 1 : thick.toNumber());
            to.setColor(0x23262d, Graphics.COLOR_TRANSPARENT);
            to.drawCircle(wide / 2, tall / 2, radius);
            to.setColor(nat.mColor, Graphics.COLOR_TRANSPARENT);
            if (part >= 1) { to.drawCircle(wide / 2, tall / 2, radius); }
            else if (part * 360 >= 1) { to.drawArc(wide / 2, tall / 2, radius, Graphics.ARC_CLOCKWISE, 90, (450 - (part * 360).toNumber()) % 360); }
            return null;
        }

        private function limits(values as Array) as Array<Numeric>? {
            var least = null as Numeric?, most = null as Numeric?;
            if (!own().begin(values.size() * 3 / 2)) { return null; }
            for (var i = 0; i < values.size(); i++) {
                var v = values[i];
                if (!(v instanceof Lang.Number || v instanceof Lang.Float)) { continue; }
                if (least == null || v < least) { least = v; }
                if (most == null || v > most) { most = v; }
            }
            return least == null || most == null ? null : [least, most];
        }

        function manyBars(r as Array, at as Number, n as Number) as Object? {
            var nat = own(), to = nat.canvas("bars");
            if (to == null || !nat.numbers(r, at + 1, 4, "bars")) { return null; }
            var values = nat.list(r[at], "bars"), x = r[at + 1] as Numeric, y = r[at + 2] as Numeric, w = r[at + 3] as Numeric, h = r[at + 4] as Numeric, found = limits(values);
            if (found == null) { return null; }
            var most = n > 5 && r[at + 5] != null ? nat.number(r[at + 5], "bars") : found[1], step = w.toFloat() / values.size(), gap = step > 6 ? step * 0.2 : step > 3 ? 1 : 0;
            if (most <= 0) { most = 1; }
            for (var i = 0; i < values.size(); i++) {
                var v = values[i];
                if (!(v instanceof Lang.Number || v instanceof Lang.Float)) { continue; }
                var high = v <= 0 ? 0 : v >= most ? h : h * v.toFloat() / most;
                to.fillRectangle(x + i * step, y + h - high - 1, step - gap < 1 ? 1 : step - gap, high + 1);
            }
            return null;
        }

        function manyPlot(r as Array, at as Number, n as Number) as Object? {
            var nat = own(), to = nat.canvas("plot");
            if (to == null || !nat.numbers(r, at + 1, 4, "plot")) { return null; }
            var values = nat.list(r[at], "plot"), x = r[at + 1] as Numeric, y = r[at + 2] as Numeric, w = r[at + 3] as Numeric, h = r[at + 4] as Numeric, found = limits(values);
            if (found == null) { return null; }
            var least = found[0], span = (found[1] - least).toFloat(), step = values.size() > 1 ? w.toFloat() / (values.size() - 1) : 0, lastX = null as Numeric?, lastY = 0 as Numeric;
            to.setPenWidth(n > 5 ? nat.whole(r[at + 5], "plot") : 4);
            for (var i = 0; i < values.size(); i++) {
                var v = values[i];
                if (!(v instanceof Lang.Number || v instanceof Lang.Float)) {
                    lastX = null;
                    continue;
                }
                var atX = x + i * step, atY = span == 0 ? y + h / 2 : y + h - h * (v - least) / span;
                if (lastX != null) { to.drawLine(lastX, lastY, atX, atY); } else if (i == values.size() - 1) { to.fillCircle(atX, atY, 4); }
                lastX = atX;
                lastY = atY;
            }
            return null;
        }

        function manyPixels(r as Array, at as Number, n as Number) as Object? {
            var nat = own(), to = nat.canvas("pixels");
            if (to == null || !nat.numbers(r, at + 1, 3, "pixels")) { return null; }
            var rows = nat.list(r[at], "pixels"), px = r[at + 3] as Numeric, colors = n > 4 ? r[at + 4] : null, wide = 0;
            for (var i = 0; i < rows.size(); i++) { if (nat.text(rows[i]).length() > wide) { wide = nat.text(rows[i]).length(); } }
            if (!nat.begin(rows.size() * wide)) { return null; }
            var left = (r[at + 1] as Numeric) - wide * px / 2, high = (r[at + 2] as Numeric) - rows.size() * px / 2;
            for (var row = 0; row < rows.size(); row++) {
                var letters = nat.text(rows[row]).toCharArray(), from = 0;
                for (var i = 1; i <= letters.size(); i++) {
                    var c = letters[from];
                    if (i < letters.size() && letters[i] == c) { continue; }
                    if (c != '.' && c != ' ') {
                        var tone = colors instanceof Lang.Dictionary ? colors[c.toString()] : null;
                        to.setColor(tone == null ? nat.mColor : nat.tint(tone, "pixels"), Graphics.COLOR_TRANSPARENT);
                        var x = (left + from * px).toNumber(), y = (high + row * px).toNumber();
                        to.fillRectangle(x, y, (left + i * px).toNumber() - x, (high + (row + 1) * px).toNumber() - y);
                    }
                    from = i;
                }
            }
            to.setColor(nat.mColor, Graphics.COLOR_TRANSPARENT);
            return null;
        }

        function manyPlayingCard(r as Array, at as Number, n as Number) as Object? {
            var nat = own(), to = nat.canvas("playingCard");
            if (to == null || !nat.numbers(r, at + 1, 3, "playingCard")) { return null; }
            var card = r[at], h = r[at + 3] as Numeric, w = h * 0.7, x = (r[at + 1] as Numeric) - w / 2, y = (r[at + 2] as Numeric) - h / 2;
            to.setColor(card == null ? 0x3558a8 : 0xf6f3ea, Graphics.COLOR_TRANSPARENT);
            to.fillRoundedRectangle(x, y, w, h, h * 0.09);
            to.setPenWidth(2);
            to.setColor(card == null ? 0x8fb0f0 : 0x9a968a, Graphics.COLOR_TRANSPARENT);
            to.drawRoundedRectangle(card == null ? x + h * 0.06 : x, card == null ? y + h * 0.06 : y, card == null ? w - h * 0.12 : w, card == null ? h - h * 0.12 : h, h * 0.07);
            if (card != null) {
                var c = nat.whole(card, "playingCard"), suit = SUITS[(c / 13).abs() % 4], px = h * 0.052;
                to.setColor((c / 13) % 4 < 2 ? 0xc62f3b : 0x20242c, Graphics.COLOR_TRANSPARENT);
                to.drawText(x + w / 2, y + h * 0.3, h > to.getHeight() * 0.26 ? Graphics.FONT_MEDIUM : h > to.getHeight() * 0.17 ? Graphics.FONT_TINY : Graphics.FONT_XTINY, RANKS[c.abs() % 13], MIDDLE);
                var left = x + w / 2 - 3.5 * px, high = y + h * 0.54;
                for (var i = 0; i < suit.size(); i += 4) { to.fillRectangle(left + suit[i] * px, high + suit[i + 1] * px, suit[i + 2] * px + 0.6, suit[i + 3] * px + 0.6); }
            }
            to.setColor(nat.mColor, Graphics.COLOR_TRANSPARENT);
            nat.spend(12);
            return null;
        }
    }
}
