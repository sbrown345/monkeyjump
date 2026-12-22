import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const BEST_KEY = "bestRound";
// Before the first letter is picked up.
const NO_LETTER = -1;
const PICK_REACH = 1.2;
const LOWEST_ROOF = 2.4;
// So long after a letter was read, an arrow at the rim shows the way.
const LOST_MS = 45000;
const PAGE_LEAST_MS = 450;
const PAPER = 0xFFF7E6;
const INK = 0x3A2A3C;
const SEAL = 0xD8433A;
const SPLAT = 0x6A4528;

// Where a letter goes. A height is given when Pip has to stand on something there.
class Letter {
    var to as String;
    var clue as Array<String>;
    var short as String;
    var thanks as Array<String>;
    var x as Float;
    var y as Float;
    var z as Float;
    var reach as Float;

    function initialize(name as String, lines as Array<String>, label as String, answer as Array<String>, place as Array<Float>) {
        to = name;
        clue = lines;
        short = label;
        thanks = answer;
        x = place[0];
        y = place[1];
        z = place[2];
        reach = place[3];
    }
}

// One for each hour, from day to dawn.
function letters() as Array<Letter> {
    return [
        new Letter("Clock Keeper", ["Under the big clock."], "FIND THE CLOCK", ["Right on time!"], [-4.4, 10.7, 0.0, 1.9]),
        new Letter("Greengrocer", ["Look for the", "green awning."], "GREEN AWNING", ["Lovely. Mind the turnips."], [6.0, -6.1, 0.0, 1.8]),
        new Letter("The Sweep", ["Blue roof, stone walls.", "Leave it on the ROOF:", "START twice to fly."], "THE BLUE ROOF", ["You flew! Nobody", "ever comes up here."], [11.2, 11.2, 5.4, 3.0]),
        new Letter("The Pigs", ["No street. No number.", "Follow the bells."], "HEAR THE BELLS", ["OINK!", "(Thank you.)"], [MUD[0], MUD[1], 0.0, MUD[2] + 0.4]),
        new Letter("Pip", ["For you! Read it with", "your feet in the", "fountain."], "THE FOUNTAIN", ["Dear Pip, jump on us", "any time you like.", "Love, the pigs"], [0.0, 0.0, 1.2, 2.1])
    ] as Array<Letter>;
}

const TO_PIGS = 3;
const TO_PIP = 4;

// What the curtain shows when it is shut.
class Page {
    var head as String;
    var title as String;
    var lines as Array<String>;
    var muddy as Boolean;
    var pig as Boolean;

    function initialize(above as String, name as String, text as Array<String>, dirty as Boolean, withPig as Boolean) {
        head = above;
        title = name;
        lines = text;
        muddy = dirty;
        pig = withPig;
    }
}

// Pip's round: five letters, and each one delivered brings the next hour.
class Post {
    // Which letter Pip carries. All of them once the round is over.
    var at as Number = NO_LETTER;
    var pages as Array<Page> = [] as Array<Page>;
    // Where a letter floats: the first one to pick up, then the place where each goes.
    var spot as Array<Float>?;
    private var mLetters as Array<Letter> = $.letters();
    private var mMs as Number = 0;
    private var mSearched as Number = 0;
    private var mPig as WatchUi.BitmapResource?;

    function carrying() as Boolean {
        return at >= 0 && at < mLetters.size();
    }

    // Puts the first letter in Pip's way.
    function offer(x as Float, y as Float) as Void {
        at = NO_LETTER;
        spot = [x, y, 0.0] as Array<Float>;
    }

    function calling() as Boolean {
        return at == TO_PIGS;
    }

    function label() as String? {
        if (pages.size() > 0) { return null; }
        return carrying() ? mLetters[at].short : spot != null ? "GET THE LETTER" : null;
    }

    // `standing` is false in the air. True when something was picked up or delivered.
    function advance(ms as Number, x as Float, y as Float, z as Float, standing as Boolean) as Boolean {
        if (pages.size() > 0) { return false; }
        if (!carrying()) {
            var from = spot;
            if (from == null || !near(from[0], from[1], x, y, PICK_REACH) || z > LOWEST_ROOF) { return false; }
            mMs = 0;
            take(0);
            return true;
        }
        mMs += ms;
        mSearched += ms;
        var one = mLetters[at];
        if (!near(one.x, one.y, x, y, one.reach)) { return false; }
        if (one.z > 0 ? !standing || z < one.z / 2 : z > LOWEST_ROOF) { return false; }
        pages.add(new Page("DELIVERED", one.to, one.thanks, at >= TO_PIGS, at >= TO_PIGS));
        if (at + 1 < mLetters.size()) {
            take(at + 1);
        } else {
            finish();
        }
        return true;
    }

    private function near(ax as Float, ay as Float, x as Float, y as Float, reach as Float) as Boolean {
        return (ax - x) * (ax - x) + (ay - y) * (ay - y) < reach * reach;
    }

    private function take(which as Number) as Void {
        at = which;
        mSearched = 0;
        var one = mLetters[which];
        spot = which == TO_PIGS ? null : [one.x, one.y, one.z] as Array<Float>;
        read();
    }

    function read() as Void {
        var one = mLetters[at];
        pages.add(new Page("LETTER " + (at + 1) + " OF " + mLetters.size(), one.to, one.clue, at == TO_PIP, false));
    }

    private function finish() as Void {
        at = mLetters.size();
        spot = null;
        var best = Application.Storage.getValue(BEST_KEY) as Number?;
        var first = best == null || mMs < best;
        if (first) { Application.Storage.setValue(BEST_KEY, mMs); }
        pages.add(new Page("ROUND DONE", clock(mMs), [first ? "Your best round yet!" : "Best: " + clock(best as Number)] as Array<String>, false, true));
    }

    private function clock(ms as Number) as String {
        return ms / 60000 + ":" + (ms / 1000 % 60).format("%02d");
    }

    // Points along the rim to where the letter goes: at the pigs with every ring of their bells, elsewhere for the lost.
    function drawWay(dc as Graphics.Dc, eye as Eye, ringing as Boolean) as Void {
        if (!carrying() || !(calling() ? ringing : mSearched > LOST_MS)) { return; }
        var one = mLetters[at];
        var way = Math.atan2(one.x - eye.x, one.y - eye.y) - eye.heading;
        var s = Math.sin(way);
        var c = Math.cos(way);
        var middle = dc.getWidth() / 2;
        var tip = middle - 8;
        var base = middle - 38;
        dc.setFill(0xFFFFC636);
        dc.fillPolygon([
            [middle + s * tip, middle - c * tip],
            [middle + s * base + c * 24, middle - c * base + s * 24],
            [middle + s * base - c * 24, middle - c * base - s * 24]
        ] as Array<Graphics.Point2D>);
    }

    function drawPage(dc as Graphics.Dc, ready as Boolean) as Void {
        var page = pages[0];
        var wide = dc.getWidth();
        var middle = wide / 2;
        var left = (wide * 0.13).toNumber();
        var top = (wide * 0.25).toNumber();
        var high = (wide * 0.48).toNumber();
        var centred = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(0xFFE9A8, CURTAIN);
        dc.clear();
        dc.drawText(middle, wide * 0.17, Graphics.FONT_XTINY, page.head, centred);
        dc.setColor(PAPER, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(left, top, wide - 2 * left, high, 14);
        dc.setPenWidth(4);
        dc.setColor(SEAL, Graphics.COLOR_TRANSPARENT);
        dc.drawRoundedRectangle(left + 7, top + 7, wide - 2 * left - 14, high - 14, 9);
        if (page.muddy) {
            dc.setColor(SPLAT, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(left + 26, top + 24, 19);
            dc.fillCircle(left + 52, top + 14, 9);
            dc.fillCircle(left + 14, top + 54, 7);
            dc.fillCircle(wide - left - 22, top + high - 52, 13);
            dc.fillCircle(wide - left - 42, top + high - 20, 17);
        }
        dc.setColor(INK, Graphics.COLOR_TRANSPARENT);
        dc.drawText(middle, top + high * 0.22, Graphics.FONT_SMALL, page.title, centred);
        var row = Graphics.getFontHeight(Graphics.FONT_XTINY);
        var y = top + high * 0.64 - (page.lines.size() - 1) * row / 2;
        for (var i = 0; i < page.lines.size(); i++) { dc.drawText(middle, y + i * row, Graphics.FONT_XTINY, page.lines[i], centred); }
        if (page.pig) {
            var pig = mPig;
            if (pig == null) {
                pig = WatchUi.loadResource(Rez.Drawables.Pig3x1) as WatchUi.BitmapResource;
                mPig = pig;
            }
            dc.drawBitmap(middle - pig.getWidth() / 2, top + high - 14, pig);
        } else if (ready) {
            dc.setColor(0x9FB0D8, Graphics.COLOR_TRANSPARENT);
            dc.drawText(middle, wide * 0.82, Graphics.FONT_XTINY, "PRESS TO GO", centred);
        }
    }
}
