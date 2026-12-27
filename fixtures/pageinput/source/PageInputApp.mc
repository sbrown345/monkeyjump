import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Sensor;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

class PageInputApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] { return [new PageInputView(), new PageInput()]; }
}

class PageInputView extends WatchUi.View {
    private const SAY_EVERY_MS = 500;
    private var mLast as String = "";
    private var mClock as Timer.Timer = new Timer.Timer();

    function initialize() { View.initialize(); }

    function onShow() as Void { mClock.start(method(:say), SAY_EVERY_MS, true); }

    function say() as Void {
        var info = Sensor.getInfo(), now = "accel " + info.accel + " heart " + info.heartRate + " hour " + System.getClockTime().hour;
        if (!now.equals(mLast)) { System.println(now); }
        mLast = now;
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_SMALL, mLast.substring(0, 20) as String, Graphics.TEXT_JUSTIFY_CENTER);
    }
}

class PageInput extends WatchUi.InputDelegate {
    function initialize() { InputDelegate.initialize(); }

    function onKeyPressed(event as WatchUi.KeyEvent) as Boolean {
        System.println("pressed " + event.getKey());
        return true;
    }

    function onKeyReleased(event as WatchUi.KeyEvent) as Boolean {
        System.println("released " + event.getKey());
        return true;
    }
}
