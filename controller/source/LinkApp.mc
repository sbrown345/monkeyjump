import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Timer;
import Toybox.WatchUi;

class LinkApp extends Application.AppBase {
    private var mRadio as Radio?;

    function initialize() { AppBase.initialize(); }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var radio = new Radio();
        mRadio = radio;
        return [new LinkView(radio), new Hand(radio)];
    }

    function onStop(state as Dictionary?) as Void {
        var radio = mRadio;
        if (radio != null) { radio.close(); }
    }
}

class LinkView extends WatchUi.View {
    private const ZONES_ACROSS = 8;
    // Drawing on every event would hold up the next one.
    private const REDRAW_MS = 500;
    private var mRedraw as Timer.Timer = new Timer.Timer();
    private var mRadio as Radio;
    private var mOpened as Boolean = false;

    function initialize(radio as Radio) {
        View.initialize();
        mRadio = radio;
    }

    // Only a Selectable hears a finger land, so an invisible grid of them covers the screen.
    function onLayout(dc as Graphics.Dc) as Void {
        var w = dc.getWidth(), h = dc.getHeight(), zones = [] as Array<WatchUi.Drawable>;
        for (var row = 0; row < ZONES_ACROSS; row++) {
            for (var column = 0; column < ZONES_ACROSS; column++) {
                var x = column * w / ZONES_ACROSS, y = row * h / ZONES_ACROSS;
                zones.add(new WatchUi.Selectable({
                    :locX => x, :locY => y,
                    :width => (column + 1) * w / ZONES_ACROSS - x, :height => (row + 1) * h / ZONES_ACROSS - y
                }));
            }
        }
        setLayout(zones);
        mRadio.setScreen(w, h);
    }

    function onShow() as Void {
        if (!mOpened) { mOpened = true; mRadio.open(); }
        mRedraw.start(method(:redraw), REDRAW_MS, true);
    }

    function onHide() as Void { mRedraw.stop(); }

    function redraw() as Void { if (mRadio.connected) { WatchUi.requestUpdate(); } }

    function onUpdate(dc as Graphics.Dc) as Void {
        var x = dc.getWidth() / 2, h = dc.getHeight(), center = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(x, h * 15 / 100, Graphics.FONT_XTINY, "MJ Link", center);
        dc.setColor(mRadio.connected ? Graphics.COLOR_GREEN : Graphics.COLOR_YELLOW, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, h * 30 / 100, Graphics.FONT_TINY, mRadio.status, center);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, h * 55 / 100, Graphics.FONT_XTINY, mRadio.describe(), center);
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, h * 82 / 100, Graphics.FONT_XTINY, "Hold BACK 2 s to quit", center);
    }
}
