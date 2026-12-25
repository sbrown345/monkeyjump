import Toybox.Lang;
import Toybox.System;

// What the watch sent, in the order it came, to be read from the log after an ordinary race.
// Each entry is ms:EVENT+SIDE, then which sides were down as the app knows it, then x where the watch gave one.
// H a zone lit, S chosen, D plain again, T tap, O hold, R release, G drag began, V it crossed the middle, E it ended,
// W swipe, K key down, U key up, M menu, B back.
class Touches {
    private const EVENTS = "HSDTORGVEWKUMB";
    private const MOST = 700;
    private const PER_LINE = 12;
    private var mAll as Array<Number> = [] as Array<Number>;
    private var mPrinted as Number = -1;
    private var mMoves as Number = 0;
    private var mLost as Number = 0;

    function add(event as String, ms as Number, side as Number, down as Number, x as Number) as Void {
        if (mPrinted >= 0) { return; }
        if (mAll.size() >= 3 * MOST) {
            mLost++;
            return;
        }
        mAll.add(ms);
        mAll.add((EVENTS.find(event) as Number) << 8 | (side + 1) << 4 | down);
        mAll.add(x);
    }

    // Drag events are too many to keep one by one.
    function moved() as Void {
        mMoves++;
    }

    function clear() as Void {
        mAll = [] as Array<Number>;
        mPrinted = -1;
        mMoves = 0;
        mLost = 0;
    }

    function start(title as String) as Void {
        System.println(title + " events=" + mAll.size() / 3 + " moves=" + mMoves + " lost=" + mLost);
        mPrinted = 0;
    }

    // One line a frame, as printing is slow.
    function print() as Void {
        var from = mPrinted;
        if (from < 0 || from >= mAll.size()) { return; }
        var line = "";
        var to = from + 3 * PER_LINE;
        if (to > mAll.size()) { to = mAll.size(); }
        for (var i = from; i < to; i += 3) {
            var what = mAll[i + 1];
            var side = (what >> 4 & 15) - 1;
            line += mAll[i] + ":" + EVENTS.substring(what >> 8, (what >> 8) + 1) + (side < 0 ? "-" : side == LEFT ? "L" : "R") + (what & 15);
            if (mAll[i + 2] >= 0) { line += "x" + mAll[i + 2]; }
            line += " ";
        }
        System.println(line);
        mPrinted = to;
    }
}
