import Toybox.Lang;
import Toybox.WatchUi;

// Turns whatever the watch sends into steps. A step is a finger landing on a side or a button going down on one.
// Nobody has measured what a second finger sends while the first is still down, so a touch that shows itself in any
// other way (a lift, a tap, a release or a drag on a side that no finger was known to be on) counts as one too.
class FloodlitInput extends WatchUi.BehaviorDelegate {
    private const ECHO_MS = 120;
    private var mView as FloodlitView;
    private var mDown as Array<Boolean> = [false, false] as Array<Boolean>;
    private var mHeardAt as Array<Number> = [-1000, -1000] as Array<Number>;
    private var mDragSide as Number = -1;
    private var mPaused as Boolean = false;

    function initialize(view as FloodlitView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    private function note(event as String, side as Number, x as Number) as Void {
        if (DIAGNOSTICS) {
            mView.touches.add(event, mView.now(), side, (mDown[LEFT] ? 1 : 0) + (mDown[RIGHT] ? 2 : 0), x);
        }
    }

    private function sideOf(x as Number) as Number {
        return x < mView.middle ? LEFT : RIGHT;
    }

    private function landed(side as Number) as Void {
        mDown[side] = true;
        mHeardAt[side] = mView.now();
        mView.tap(side);
    }

    // The end of a touch. If its landing was never heard, this is the first the app knows of it.
    private function lifted(side as Number) as Void {
        var now = mView.now();
        if (!mDown[side] && now - mHeardAt[side] > ECHO_MS) { mView.tap(side); }
        mDown[side] = false;
        mHeardAt[side] = now;
    }

    function onSelectable(event as WatchUi.SelectableEvent) as Boolean {
        var zone = event.getInstance();
        var side = (zone.identifier as String).equals("left") ? LEFT : RIGHT;
        var state = zone.getState();
        note(state == :stateHighlighted ? "H" : state == :stateSelected ? "S" : "D", side, -1);
        if (state == :stateHighlighted) {
            landed(side);
        } else if (state == :stateDefault) {
            lifted(side);
        }
        return true;
    }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        return clicked("T", event);
    }

    function onRelease(event as WatchUi.ClickEvent) as Boolean {
        return clicked("R", event);
    }

    function onHold(event as WatchUi.ClickEvent) as Boolean {
        var x = event.getCoordinates()[0];
        var side = sideOf(x);
        note("O", side, x);
        if (!mDown[side]) { landed(side); }
        return true;
    }

    private function clicked(name as String, event as WatchUi.ClickEvent) as Boolean {
        var x = event.getCoordinates()[0];
        note(name, sideOf(x), x);
        lifted(sideOf(x));
        return true;
    }

    function onDrag(event as WatchUi.DragEvent) as Boolean {
        var x = event.getCoordinates()[0];
        var side = sideOf(x);
        var type = event.getType();
        if (type == WatchUi.DRAG_TYPE_STOP) {
            note("E", side, x);
            mDragSide = -1;
            lifted(side);
        } else if (side != mDragSide) {
            note(mDragSide < 0 ? "G" : "V", side, x);
            mDragSide = side;
            if (!mDown[side]) { landed(side); }
        } else if (DIAGNOSTICS) {
            mView.touches.moved();
        }
        return true;
    }

    // Two quick fingers can look like a swipe, and a swipe to the right is BACK on this watch.
    function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
        note("W", -1, event.getDirection() as Number);
        return mView.at != AT_TITLE;
    }

    private function keySide(key as Number) as Number {
        return key == WatchUi.KEY_ENTER ? RIGHT : key == WatchUi.KEY_UP || key == WatchUi.KEY_DOWN || key == WatchUi.KEY_MENU ? LEFT : -1;
    }

    function onKeyPressed(event as WatchUi.KeyEvent) as Boolean {
        var key = event.getKey();
        var side = keySide(key);
        note("K", side, key);
        if (key == WatchUi.KEY_DOWN && mView.quieten()) { return true; }
        if (side >= 0) {
            mView.tap(side);
            return true;
        }
        mPaused = key == WatchUi.KEY_ESC && mView.pause();
        return mPaused;
    }

    function onKeyReleased(event as WatchUi.KeyEvent) as Boolean {
        note("U", keySide(event.getKey()), event.getKey());
        return false;
    }

    function onMenu() as Boolean {
        note("M", -1, -1);
        return true;
    }

    // Only the button pauses or leaves. The press that paused arrives here again when it's let go.
    function onBack() as Boolean {
        note("B", -1, -1);
        if (mPaused) {
            mPaused = false;
            return true;
        }
        return mView.running();
    }

    function onSelect() as Boolean {
        return false;
    }
}
