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

// The colours of mj's logo and DevTools.
const NIGHT = 0x0F172A;
const SLIME = 0xA6E22E;
const TEXT = 0xE8EDF6;
const QUIET = 0x97A5BD;
const TRAIL_PERCENT = [[25, 26], [28, 20], [33, 15]] as Array<[Number, Number]>;

class LinkView extends WatchUi.View {
    private const ZONES_ACROSS = 8;
    // Drawing on every event would hold up the next one.
    private const REDRAW_MS = 500;
    private var mRedraw as Timer.Timer = new Timer.Timer();
    private var mRadio as Radio;
    private var mSlime as WatchUi.BitmapResource;
    private var mTrail as Number = 0;
    private var mOpened as Boolean = false;

    function initialize(radio as Radio) {
        View.initialize();
        mRadio = radio;
        mSlime = WatchUi.loadResource(Rez.Drawables.Slime) as WatchUi.BitmapResource;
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

    function redraw() as Void { if (mRadio.connected || mRadio.trying) { WatchUi.requestUpdate(); } }

    function onUpdate(dc as Graphics.Dc) as Void {
        var w = dc.getWidth(), x = w / 2, h = dc.getHeight(), center = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(TEXT, NIGHT);
        dc.clear();
        dc.drawBitmap(x - mSlime.getWidth() / 2, h * 17 / 100 - mSlime.getHeight() / 2, mSlime);
        if (mRadio.trying) { drawTrail(dc, w, h); }
        dc.setColor(mRadio.connected ? SLIME : TEXT, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, h * 35 / 100, Graphics.FONT_TINY, mRadio.status, center);
        dc.setColor(TEXT, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, h * 58 / 100, Graphics.FONT_XTINY, mRadio.describe(), center);
        dc.setColor(QUIET, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, h * 85 / 100, Graphics.FONT_XTINY, "Hold BACK 2 s to quit", center);
    }

    // The logo's three dots, lit one more at a time.
    private function drawTrail(dc as Graphics.Dc, w as Number, h as Number) as Void {
        mTrail = (mTrail + 1) % (TRAIL_PERCENT.size() + 1);
        dc.setColor(SLIME, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < mTrail; i++) {
            var dot = TRAIL_PERCENT[i];
            dc.fillCircle(w * dot[0] / 100, h * dot[1] / 100, w * (i + 6) / 600);
        }
    }
}
