import Toybox.Lang;
import Toybox.WatchUi;

class TicTacToeDelegate extends WatchUi.BehaviorDelegate {
    var mView as TicTacToeView;

    function initialize(view as TicTacToeView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    // START comes as onKey, not onSelect: a tap on the watch sends onSelect
    // too, and a tap should play the cell under the finger.
    function onKey(event as KeyEvent) as Boolean {
        if (event.getKey() != WatchUi.KEY_ENTER) {
            return false;
        }
        if (mView.mMe == EMPTY) {
            mView.host();
        } else {
            mView.choose(mView.mCursor);
        }
        return true;
    }

    function onNextPage() as Boolean {
        if (mView.mMe == EMPTY) {
            mView.join();
        } else {
            mView.moveCursor(1);
        }
        return true;
    }

    function onPreviousPage() as Boolean {
        if (mView.mMe != EMPTY) {
            mView.moveCursor(-1);
        }
        return true;
    }

    function onTap(event as ClickEvent) as Boolean {
        if (mView.mMe == EMPTY) {
            return false;
        }
        var xy = event.getCoordinates();
        var cell = mView.cellAt(xy[0], xy[1]);
        if (cell >= 0) {
            mView.moveCursorTo(cell);
            mView.choose(cell);
        }
        return true;
    }
}
