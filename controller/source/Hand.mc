import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// Turns what the watch reports into presses, releases and one finger. Every handler returns true, so BACK
// and the back swipe go to the simulated watch instead of closing this app.
class Hand extends WatchUi.InputDelegate {
    private const QUIT_MS = 2000;
    private var mRadio as Radio;
    private var mFingerDown as Boolean = false;
    private var mQuit as Timer.Timer = new Timer.Timer();

    function initialize(radio as Radio) {
        InputDelegate.initialize();
        mRadio = radio;
    }

    function onKeyPressed(e as WatchUi.KeyEvent) as Boolean {
        if (e.getKey() == WatchUi.KEY_ESC) { mQuit.start(method(:quit), QUIT_MS, false); }
        mRadio.send(PRESS, e.getKey(), 0);
        return true;
    }

    function onKeyReleased(e as WatchUi.KeyEvent) as Boolean {
        if (e.getKey() == WatchUi.KEY_ESC) { mQuit.stop(); }
        mRadio.send(RELEASE, e.getKey(), 0);
        return true;
    }

    function onKey(e as WatchUi.KeyEvent) as Boolean { return true; }

    function quit() as Void { System.exit(); }

    function onSelectable(e as WatchUi.SelectableEvent) as Boolean {
        var zone = e.getInstance();
        if (zone.getState() == :stateHighlighted) {
            land((zone.locX + zone.width / 2).toNumber(), (zone.locY + zone.height / 2).toNumber());
        } else {
            lift();
        }
        return true;
    }

    function onDrag(e as WatchUi.DragEvent) as Boolean {
        var at = e.getCoordinates(), type = e.getType();
        if (type == WatchUi.DRAG_TYPE_START) { land(at[0], at[1]); }
        if (mFingerDown) { mRadio.send(MOVE, at[0], at[1]); }
        if (type == WatchUi.DRAG_TYPE_STOP) { lift(); }
        return true;
    }

    // These three come only for a touch exactly on the edge between two zones.
    function onTap(e as WatchUi.ClickEvent) as Boolean {
        var at = e.getCoordinates();
        land(at[0], at[1]);
        lift();
        return true;
    }

    function onHold(e as WatchUi.ClickEvent) as Boolean {
        var at = e.getCoordinates();
        land(at[0], at[1]);
        return true;
    }

    function onRelease(e as WatchUi.ClickEvent) as Boolean {
        lift();
        return true;
    }

    // The drag that made the swipe has already gone, and mj finds the swipe in it.
    function onSwipe(e as WatchUi.SwipeEvent) as Boolean { return true; }

    private function land(x as Number, y as Number) as Void {
        if (mFingerDown) { return; }
        mFingerDown = true;
        mRadio.send(LAND, x, y);
    }

    private function lift() as Void {
        if (!mFingerDown) { return; }
        mFingerDown = false;
        mRadio.send(LIFT, 0, 0);
    }
}
