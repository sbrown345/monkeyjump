import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Timer;
import Toybox.WatchUi;

const AFTER_FRAME_MS = 50;
const RETRY_MS = 2000;

function opened() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
    try {
        var view = new Painting();
        return [view, new Controls(view)];
    } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
        return [new Waiting()];
    }
}

// Decoded before it returns: a full pool throws here, where it can be caught. Later, in a draw, it would end the app.
function decoded(id as ResourceId) as WatchUi.BitmapResource {
    return (Application.loadResource(id) as Graphics.BitmapReference).get() as WatchUi.BitmapResource;
}

class Waiting extends WatchUi.View {
    private var mTimer as Timer.Timer = new Timer.Timer();

    function initialize() { View.initialize(); }

    function takeOver() as Void { mTimer.start(method(:show), AFTER_FRAME_MS, false); }

    function show() as Void { WatchUi.switchToView(self, null, WatchUi.SLIDE_IMMEDIATE); }

    function onShow() as Void { mTimer.start(method(:retry), RETRY_MS, true); }

    function onHide() as Void { mTimer.stop(); }

    function retry() as Void {
        var next = opened();
        if (next.size() == 2) { WatchUi.switchToView(next[0], next[1], WatchUi.SLIDE_IMMEDIATE); }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(0xffdc96, 0x111029);
        dc.clear();
        dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_XTINY, "WAITING FOR MEMORY", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}
