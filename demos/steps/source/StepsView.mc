import Toybox.ActivityMonitor;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Timer;
import Toybox.WatchUi;

const PAST_DAYS = 6;

class StepsView extends WatchUi.View {
    private var mTimer as Timer.Timer = new Timer.Timer();
    private var mPast as Array<Number> = [];

    function initialize() {
        View.initialize();
    }

    function onShow() as Void {
        mPast = [];
        var days = ActivityMonitor.getHistory();
        for (var i = days.size() < PAST_DAYS ? days.size() - 1 : PAST_DAYS - 1; i >= 0; i--) {
            var steps = days[i].steps;
            mPast.add(steps == null ? 0 : steps);
        }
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
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var r = cx < cy ? cx : cy;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setAntiAlias(true);
        drawRing(dc, cx, cy, r, today.share());

        var centred = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, cy - r * 0.26, Graphics.FONT_NUMBER_MEDIUM, today.steps.toString(), centred);
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, cy + r * 0.06, Graphics.FONT_XTINY, "of " + grouped(today.goal) + " steps", centred);
        drawWeek(dc, cx, cy + r * 0.62, r, today);
    }

    private function drawRing(dc as Graphics.Dc, cx as Number, cy as Number, r as Number, share as Float) as Void {
        var pen = r / 12;
        dc.setPenWidth(pen);
        dc.setColor(TRACK, Graphics.COLOR_TRANSPARENT);
        dc.drawCircle(cx, cy, r - pen);
        var degrees = (360 * share).toNumber();
        if (degrees == 0) { return; }
        dc.setColor(ACCENT, Graphics.COLOR_TRANSPARENT);
        if (degrees == 360) {
            dc.drawCircle(cx, cy, r - pen);
        } else {
            dc.drawArc(cx, cy, r - pen, Graphics.ARC_CLOCKWISE, 90, 90 - degrees);
        }
    }

    private function drawWeek(dc as Graphics.Dc, cx as Number, bottom as Float, r as Number, today as Today) as Void {
        var most = today.steps > today.goal ? today.steps : today.goal;
        for (var i = 0; i < mPast.size(); i++) {
            if (mPast[i] > most) { most = mPast[i]; }
        }
        var wide = r * 0.09;
        var step = r * 0.14;
        var x = cx - (mPast.size() * step + wide) / 2;
        dc.setColor(Graphics.COLOR_DK_GRAY, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < mPast.size(); i++) {
            drawDay(dc, x + i * step, bottom, wide, r * 0.36 * mPast[i] / most);
        }
        dc.setColor(ACCENT, Graphics.COLOR_TRANSPARENT);
        drawDay(dc, x + mPast.size() * step, bottom, wide, r * 0.36 * today.steps / most);
    }

    private function drawDay(dc as Graphics.Dc, x as Float, bottom as Float, wide as Float, tall as Float) as Void {
        var h = tall < wide ? wide : tall;
        dc.fillRoundedRectangle(x, bottom - h, wide, h, wide / 3);
    }
}
