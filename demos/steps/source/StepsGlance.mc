import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Timer;
import Toybox.WatchUi;

(:glance)
class StepsGlance extends WatchUi.GlanceView {
    private var mTimer as Timer.Timer = new Timer.Timer();

    function initialize() {
        GlanceView.initialize();
    }

    function onShow() as Void {
        mTimer.start(method(:refresh), REFRESH_MS, true);
    }

    function onHide() as Void {
        mTimer.stop();
    }

    function refresh() as Void {
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var today = new Today();
        var w = dc.getWidth();
        var h = dc.getHeight();
        var bar = h / 12;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setAntiAlias(true);

        var words = h * 0.36;
        var middle = Graphics.TEXT_JUSTIFY_VCENTER;
        var count = grouped(today.steps);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(0, words, Graphics.FONT_GLANCE_NUMBER, count, Graphics.TEXT_JUSTIFY_LEFT | middle);
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        var after = dc.getTextWidthInPixels(count + " ", Graphics.FONT_GLANCE_NUMBER);
        dc.drawText(after, words, Graphics.FONT_GLANCE, today.steps >= today.goal ? "goal met" : "steps", Graphics.TEXT_JUSTIFY_LEFT | middle);

        var y = h * 0.72;
        dc.setColor(TRACK, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(0, y, w, bar, bar / 2);
        var done = w * today.share();
        if (done >= bar) {
            dc.setColor(ACCENT, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(0, y, done, bar, bar / 2);
        }
    }
}
