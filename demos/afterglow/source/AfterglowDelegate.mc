import Toybox.Lang;
import Toybox.WatchUi;

class AfterglowDelegate extends WatchUi.BehaviorDelegate {
    private var view as AfterglowView;

    function initialize(v as AfterglowView) {
        BehaviorDelegate.initialize();
        view = v;
    }

    function onKeyPressed(event as WatchUi.KeyEvent) as Boolean {
        if (event.getKey() != WatchUi.KEY_ENTER) { return false; }
        view.trigger(233, 233);
        return true;
    }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        var xy = event.getCoordinates();
        view.trigger(xy[0], xy[1]);
        return true;
    }

    function onPreviousPage() as Boolean {
        view.turn(-1);
        return true;
    }

    function onNextPage() as Boolean {
        view.turn(1);
        return true;
    }

    function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
        var dir = event.getDirection();
        if (dir == WatchUi.SWIPE_LEFT) { return onNextPage(); }
        if (dir == WatchUi.SWIPE_RIGHT) { return onPreviousPage(); }
        return false;
    }
}
