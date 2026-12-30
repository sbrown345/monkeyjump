import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;

const NAVY = 0x22305c;
const CREAM = 0xfff4e2;
const SUNNY = 0xffc42e;
// The colour of each lane's kit, the player's first, as in art/people.py.
const KITS = [0xf4660f, 0x0f9a8c, 0x7434b8, 0x1f55d8, 0xd8202c, 0xf8c414, 0xee4f93, 0xf1f1ec] as Array<Number>;
const AFTER_MS_EACH = 110;

// The words, the pace gauge and the race so far, all in the top half, clear of the fingers.
class Hud {
    private var mWide as Number;
    private var mHigh as Number;

    function initialize(wide as Number, high as Number) {
        mWide = wide;
        mHigh = high;
    }

    function loading(dc as Graphics.Dc, part as Float) as Void {
        dc.setColor(NAVY, NAVY);
        dc.clear();
        say(dc, "MJ FLOODLIT", mWide / 2, mHigh * 2 / 5, Graphics.FONT_SMALL, CREAM);
        panel(dc, mWide / 4, mHigh / 2, mWide / 2, 14, 0x10183a);
        panel(dc, mWide / 4 + 2, mHigh / 2 + 2, 10 + ((mWide / 2 - 14) * part).toNumber(), 10, SUNNY);
    }

    function waiting(dc as Graphics.Dc) as Void {
        say(dc, "WAITING FOR MEMORY", mWide / 2, mHigh * 3 / 5, Graphics.FONT_XTINY, CREAM);
    }

    static function seconds(ms as Number) as String {
        return (ms / 1000.0).format("%.2f");
    }

    private function say(dc as Graphics.Dc, words as String, x as Number, y as Number, font as Graphics.FontDefinition, colour as Number) as Void {
        dc.setColor(colour, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, font, words, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    private function panel(dc as Graphics.Dc, x as Number, y as Number, wide as Number, tall as Number, colour as Number) as Void {
        dc.setColor(colour, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x, y, wide, tall, tall < 60 ? tall / 2 : 26);
    }

    function draw(dc as Graphics.Dc, view as FloodlitView, cast as Cast, ms as Number) as Void {
        var at = view.at;
        var own = view.own;
        var middle = mWide / 2;
        if (at == AT_RUN) {
            panel(dc, middle - 56, 14, 112, 42, NAVY);
            say(dc, own.finish >= 0 ? seconds(own.finish) : (ms / 1000.0).format("%.1f"), middle, 35, Graphics.FONT_SMALL, CREAM);
            order(dc, view);
            if (own.finish < 0) { gauge(dc, own); }
            return;
        }
        if (at == AT_DONE) {
            results(dc, view, cast);
            return;
        }
        var words = at == AT_TITLE ? "MJ FLOODLIT" : at == AT_MARKS ? "ON YOUR MARKS" : at == AT_SET ? "SET" : at == AT_PAUSE ? "PAUSED" : view.out ? "OUT" : "FALSE START";
        var more = at == AT_TITLE || at == AT_PAUSE;
        var y = more ? 62 : 96;
        panel(dc, middle - (more ? 160 : 184), y - 30, more ? 320 : 368, more ? 122 : 60, NAVY);
        say(dc, words, middle, y, Graphics.FONT_SMALL, at == AT_FALSE ? SUNNY : CREAM);
        if (more) {
            say(dc, at == AT_TITLE ? "Tap left, right, left, right" : "Tap to run on", middle, y + 38, Graphics.FONT_XTINY, SUNNY);
            var sound = view.sound;
            if (sound != null) { say(dc, sound.on ? "DOWN: sound off" : "DOWN: sound on", middle, y + 68, Graphics.FONT_XTINY, CREAM); }
        }
    }

    // How far down the track everyone is, for when the leaders are out of the picture.
    private function order(dc as Graphics.Dc, view as FloodlitView) as Void {
        var left = mWide / 2 - 110;
        panel(dc, left - 12, 62, 244, 18, NAVY);
        var places = view.rivals.at;
        for (var i = RUNNERS - 1; i >= 0; i--) {
            var on = (i > 0 ? places[i] : view.own.at) / RACE_M;
            var x = left + 220 * (on > 1 ? 1.0 : on);
            if (i == 0) {
                dc.setColor(CREAM, Graphics.COLOR_TRANSPARENT);
                dc.fillCircle(x, 71, 9);
            }
            dc.setColor(KITS[i], Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(x, 71, i == 0 ? 7 : 5);
        }
    }

    // Left of the green is too slow. The dot on the side whose foot comes next swells as it falls due.
    private function gauge(dc as Graphics.Dc, own as Stride) as Void {
        var ratio = own.ratio;
        var y = 97;
        var wide = 160;
        var left = mWide / 2 - wide / 2;
        panel(dc, left - 40, y - 13, wide + 80, 26, NAVY);
        panel(dc, left, y - 4, wide, 8, 0x5a6a9c);
        dc.setColor(0x58c04a, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(left + wide * 42 / 100, y - 4, wide * 58 / 100, 8);
        var due = own.beat - own.beat.toNumber();
        for (var side = 0; side < 2; side++) {
            var next = own.steps == 0 || side != own.lastSide;
            dc.setColor(next ? SUNNY : 0x5a6a9c, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(side == LEFT ? left - 22 : left + wide + 22, y, next ? 6 + (own.steps == 0 ? 4 : 7 * due * due) : 5);
        }
        if (ratio <= 0) { return; }
        var part = 0.5 + (ratio - 1) * 0.8;
        part = part < 0.02 ? 0.02 : part > 0.98 ? 0.98 : part;
        dc.setColor(CREAM, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(left + (wide * part).toNumber() - 3, y - 9, 6, 18);
    }

    private function results(dc as Graphics.Dc, view as FloodlitView, cast as Cast) as Void {
        var own = view.own;
        panel(dc, 34, 78, mWide - 68, 300, NAVY);
        if (own.finish < 0) {
            say(dc, view.out ? "Two false starts" : "Did not finish", mWide / 2, 190, Graphics.FONT_SMALL, CREAM);
            say(dc, "Tap to run again", mWide / 2, 250, Graphics.FONT_XTINY, SUNNY);
            return;
        }
        var glad = view.place == 1;
        if (cast.ending(glad) == cast.afterBoxes.size() / 2) {
            var many = cast.after.size();
            var each = glad ? AFTER_MS_EACH : AFTER_MS_EACH * 2;
            var at = System.getTimer() / each % many;
            var box = cast.afterBoxes[at + (glad ? 0 : many)];
            dc.drawBitmap(128 - box[2], 358 - box[3], cast.after[at]);
        }
        var x = 302;
        say(dc, glad ? "You won!" : view.place + " of 8", x, 122, Graphics.FONT_SMALL, glad ? SUNNY : CREAM);
        say(dc, seconds(own.finish), x, 180, Graphics.FONT_NUMBER_MILD, CREAM);
        say(dc, view.isBest ? "Your best" : "Best " + seconds(view.best), x, 232, Graphics.FONT_XTINY, 0xb9c4e8);
        say(dc, "Start " + seconds(own.reaction), x, 264, Graphics.FONT_XTINY, 0xb9c4e8);
        say(dc, "Top " + own.topSpeed.format("%.1f") + " m/s", x, 296, Graphics.FONT_XTINY, 0xb9c4e8);
        say(dc, "Tap to run again", x, 340, Graphics.FONT_XTINY, SUNNY);
    }
}
