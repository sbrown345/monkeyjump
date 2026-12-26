import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.WatchUi;

const IVORY = 0xF2E8D2;
const GILT = 0xC8A050;
const GILT_LIGHT = 0xF0D488;
const GILT_DEEP = 0x6E5020;
const SIGNAL_RED = 0xD8261C;
const SLEEP_IVORY = 0xB8AC96;
const SLEEP_GILT = 0x8A6A30;
const SLEEP_INWARDS = 0.12;

class StationView extends WatchUi.WatchFace {
    var mSleep = false;
    var mBurnsIn = false;
    var mCx = 0;
    var mCy = 0;
    var mR = 0.0;
    var mDateFont as Graphics.FontType = Graphics.FONT_SMALL;
    var mSmallFont as Graphics.FontType = Graphics.FONT_XTINY;
    var mTicks as Array<Array<Graphics.Point2D> > = [];
    var mFacets as Array<Array<Graphics.Point2D> > = [];
    var mFacetColors as Array<Number> = [];
    var mStarX = 0;
    var mStarY = 0.0;
    var mStarSize = 0.0;
    var mHand as Array<Graphics.Point2D> = [[0.0, 0.0], [0.0, 0.0], [0.0, 0.0], [0.0, 0.0]];

    function initialize() {
        WatchFace.initialize();
    }

    function onLayout(dc as Graphics.Dc) as Void {
        mBurnsIn = System.getDeviceSettings().requiresBurnInProtection;
        mCx = dc.getWidth() / 2;
        mCy = dc.getHeight() / 2;
        mR = (mCx < mCy ? mCx : mCy).toFloat();
        var r = mR;
        var date = Graphics.getVectorFont({:face => ["RobotoCondensedBold"], :size => (r * 0.125).toNumber()});
        if (date != null) { mDateFont = date; }
        var small = Graphics.getVectorFont({:face => ["RobotoCondensedBold"], :size => (r * 0.085).toNumber()});
        if (small != null) { mSmallFont = small; }

        mTicks = [];
        for (var i = 0; i < 60; i++) {
            var a = i * Math.PI / 30.0;
            if (i % 5 == 0) {
                mTicks.add(radial(a, r * 0.745, r * 0.93, r * 0.024));
            } else {
                mTicks.add(radial(a, r * 0.875, r * 0.93, r * 0.0065));
            }
        }

        mFacets = [];
        mFacetColors = [];
        for (var q = 0; q < 4; q++) {
            addFacet(GILT_LIGHT, rotate(q * Math.PI / 2.0, [[r * 0.715, 0.0], [r * 0.685, -r * 0.018], [r * 0.655, 0.0], [r * 0.685, r * 0.018]]));
        }
        mStarX = mCx;
        mStarY = mCy - r * 0.38;
        mStarSize = r * 0.15;
        for (var k = 1; k < 8; k += 2) {
            addPoint(k * Math.PI / 4.0, mStarSize * 0.58, mStarSize * 0.2, GILT, GILT_DEEP);
        }
        for (var k = 0; k < 8; k += 2) {
            addPoint(k * Math.PI / 4.0, mStarSize, mStarSize * 0.26, GILT_LIGHT, GILT);
        }
    }

    function addPoint(a as Float, len as Float, waist as Float, light as Number, dark as Number) as Void {
        var w = waist * 0.7071;
        addFacet(light, place(mStarX, mStarY, a, [[0.0, 0.0], [w, -w], [len, 0.0]]));
        addFacet(dark, place(mStarX, mStarY, a, [[0.0, 0.0], [len, 0.0], [w, w]]));
    }

    function addFacet(color as Number, pts as Array<Graphics.Point2D>) as Void {
        mFacetColors.add(color);
        mFacets.add(pts);
    }

    function onEnterSleep() as Void {
        mSleep = true;
        WatchUi.requestUpdate();
    }

    function onExitSleep() as Void {
        mSleep = false;
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var now = Gregorian.info(Time.now(), Time.FORMAT_MEDIUM);
        var hour = now.hour as Number;
        var min = now.min as Number;
        var sec = now.sec as Number;
        var weekday = (now.day_of_week as String).toUpper();
        var day = (now.day as Number).toString();

        dc.setAntiAlias(true);
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();

        var hourAngle = ((hour % 12) * 60 + min) * Math.PI / 360.0;
        var minuteAngle = (min * 60 + sec) * Math.PI / 1800.0;

        if (mSleep) {
            if (!mBurnsIn) {
                drawSleep(dc, mR, weekday, day, 0.34, hourAngle, minuteAngle);
                return;
            }
            var minute = Time.now().value() / 60;
            drawSleep(dc, sleepRadius(minute), weekday, day, min < 15 || min >= 45 ? 0.34 : -0.34, hourAngle, minuteAngle);
            restRows(dc, minute % 2);
            return;
        }

        var battery = System.getSystemStats().battery;
        drawDial(dc);
        drawDate(dc, weekday, day, mCy + mR * 0.34, GILT, IVORY);
        drawBattery(dc, battery, mCy + mR * 0.52);
        drawHands(dc, hourAngle, minuteAngle);
        drawSeconds(dc, sec * Math.PI / 30.0);
    }

    function drawDial(dc as Graphics.Dc) as Void {
        var r = mR;
        dc.setColor(GILT, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(2);
        dc.drawCircle(mCx, mCy, r - 4);
        dc.setPenWidth(1);
        dc.drawCircle(mCx, mCy, r - 10);
        dc.setColor(GILT_DEEP, Graphics.COLOR_TRANSPARENT);
        dc.drawCircle(mCx, mCy, r * 0.70);
        dc.drawCircle(mStarX, mStarY, mStarSize * 0.66);

        dc.setColor(IVORY, Graphics.COLOR_TRANSPARENT);
        var ticks = mTicks;
        var count = ticks.size();
        for (var i = 0; i < count; i++) {
            dc.fillPolygon(ticks[i]);
        }
        var facets = mFacets;
        var colors = mFacetColors;
        count = facets.size();
        for (var i = 0; i < count; i++) {
            dc.setColor(colors[i], Graphics.COLOR_TRANSPARENT);
            dc.fillPolygon(facets[i]);
        }
    }

    function drawDate(dc as Graphics.Dc, weekday as String, day as String, y as Float, weekdayColor as Number, dayColor as Number) as Void {
        var gap = mR * 0.05;
        var w1 = dc.getTextWidthInPixels(weekday, mDateFont);
        var w2 = dc.getTextWidthInPixels(day, mDateFont);
        var x = mCx - (w1 + gap + w2) / 2.0;
        var just = Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(weekdayColor, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, mDateFont, weekday, just);
        dc.setColor(dayColor, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x + w1 + gap, y, mDateFont, day, just);
    }

    function drawBattery(dc as Graphics.Dc, battery as Float, y as Float) as Void {
        var text = battery.format("%d") + "%";
        var w = mR * 0.10;
        var h = mR * 0.05;
        var gap = mR * 0.035;
        var tw = dc.getTextWidthInPixels(text, mSmallFont);
        var x = mCx - (w + gap + tw) / 2.0;
        var top = y - h / 2.0;
        dc.setColor(GILT, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(1);
        dc.drawRoundedRectangle(x, top, w, h, 2);
        dc.fillRectangle(x + w, top + h * 0.3, 2, h * 0.4);
        dc.setColor(battery <= 15.0 ? SIGNAL_RED : IVORY, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(x + 2, top + 2, (w - 4) * battery / 100.0, h - 4);
        dc.setColor(GILT, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x + w + gap, y, mSmallFont, text, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    function drawHands(dc as Graphics.Dc, hourAngle as Float, minuteAngle as Float) as Void {
        var r = mR;
        var k = r * 0.014;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon(handShape(hourAngle, -r * 0.13 - k, r * 0.53 + k, r * 0.046 + k, r * 0.036 + k));
        dc.fillPolygon(handShape(minuteAngle, -r * 0.15 - k, r * 0.86 + k, r * 0.036 + k, r * 0.024 + k));
        dc.setColor(IVORY, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon(handShape(hourAngle, -r * 0.13, r * 0.53, r * 0.046, r * 0.036));
        dc.fillPolygon(handShape(minuteAngle, -r * 0.15, r * 0.86, r * 0.036, r * 0.024));
        dc.setColor(GILT_DEEP, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon(handShape(hourAngle, r * 0.08, r * 0.47, r * 0.007, r * 0.007));
        dc.fillPolygon(handShape(minuteAngle, r * 0.08, r * 0.80, r * 0.006, r * 0.006));
    }

    function drawSeconds(dc as Graphics.Dc, a as Float) as Void {
        var r = mR;
        dc.setColor(SIGNAL_RED, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon(handShape(a, -r * 0.25, r * 0.60, r * 0.009, r * 0.007));
        dc.fillCircle(mCx + r * 0.60 * Math.sin(a), mCy - r * 0.60 * Math.cos(a), r * 0.058);
        dc.setColor(GILT, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(mCx, mCy, r * 0.042);
        dc.setColor(SIGNAL_RED, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(mCx, mCy, r * 0.026);
    }

    function sleepRadius(minute as Number) as Float {
        var most = (mR * SLEEP_INWARDS).toNumber();
        return mR - (minute % (2 * most) - most).abs();
    }

    function restRows(dc as Graphics.Dc, first as Number) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        for (var y = first; y < dc.getHeight(); y += 2) {
            dc.fillRectangle(0, y, dc.getWidth(), 1);
        }
    }

    function drawSleep(dc as Graphics.Dc, r as Float, weekday as String, day as String, dateY as Float, hourAngle as Float, minuteAngle as Float) as Void {
        dc.setColor(SLEEP_GILT, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < 12; i++) {
            dc.fillPolygon(handShape(i * Math.PI / 6.0, r * 0.87, r * 0.93, r * 0.010, r * 0.010));
        }
        drawDate(dc, weekday, day, mCy + r * dateY, SLEEP_GILT, SLEEP_IVORY);
        dc.setPenWidth(2);
        sleepHand(dc, handShape(hourAngle, r * 0.06, r * 0.53, r * 0.046, r * 0.036));
        sleepHand(dc, handShape(minuteAngle, r * 0.06, r * 0.86, r * 0.036, r * 0.024));
    }

    function radial(a as Float, r0 as Float, r1 as Float, half as Float) as Array<Graphics.Point2D> {
        return rotate(a, [[r0, -half], [r1, -half], [r1, half], [r0, half]]);
    }

    function handShape(a as Float, back as Float, tip as Float, baseHalf as Float, tipHalf as Float) as Array<Graphics.Point2D> {
        var s = Math.sin(a);
        var c = Math.cos(a);
        setHandPoint(0, s, c, back, -baseHalf);
        setHandPoint(1, s, c, tip, -tipHalf);
        setHandPoint(2, s, c, tip, tipHalf);
        setHandPoint(3, s, c, back, baseHalf);
        return mHand;
    }

    function setHandPoint(i as Number, s as Float, c as Float, along as Float, across as Float) as Void {
        var p = mHand[i];
        p[0] = mCx + along * s + across * c;
        p[1] = mCy - along * c + across * s;
    }

    function sleepHand(dc as Graphics.Dc, pts as Array<Graphics.Point2D>) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon(pts);
        dc.setColor(SLEEP_IVORY, Graphics.COLOR_TRANSPARENT);
        var n = pts.size();
        for (var i = 0; i < n; i++) {
            var p = pts[i];
            var q = pts[(i + 1) % n];
            dc.drawLine(p[0], p[1], q[0], q[1]);
        }
    }

    function rotate(a as Float, alongAcross as Array<Graphics.Point2D>) as Array<Graphics.Point2D> {
        return place(mCx, mCy, a, alongAcross);
    }

    function place(x as Numeric, y as Numeric, a as Float, alongAcross as Array<Graphics.Point2D>) as Array<Graphics.Point2D> {
        var s = Math.sin(a);
        var c = Math.cos(a);
        var out = new [alongAcross.size()] as Array<Graphics.Point2D>;
        for (var i = 0; i < alongAcross.size(); i++) {
            var u = alongAcross[i][0];
            var v = alongAcross[i][1];
            out[i] = [x + u * s + v * c, y - u * c + v * s];
        }
        return out;
    }
}
