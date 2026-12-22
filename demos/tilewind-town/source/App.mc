import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;

const LOG_MS = 2000;
const MAX_STEP_MS = 60;
// Parts of the screen's width and height where one touch zone ends and the next begins.
const SKY_PART = 0.17;
const WALK_PART = 0.66;
const SIDE_PART = 0.33;

class TownApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new TownView();
        return [view, new TownInput(view)];
    }
}

class TownView extends WatchUi.View {
    var stroll as Stroll?;
    private var mLast as Number = 0;
    private var mFrames as Number = 0;
    private var mFrom as Number = 0;

    function initialize() {
        View.initialize();
    }

    function onLayout(dc as Graphics.Dc) as Void {
        // Never drawn. They are the only thing that hears a finger land and lift.
        setLayout(zones(dc.getWidth(), dc.getHeight()));
    }

    private function zones(width as Number, height as Number) as Array<WatchUi.Drawable> {
        var sky = (height * SKY_PART).toNumber();
        var feet = (height * WALK_PART).toNumber();
        var side = (width * SIDE_PART).toNumber();
        var out = [new WatchUi.Selectable({:identifier => "sky", :locX => 0, :locY => 0, :width => width, :height => sky})] as Array<WatchUi.Drawable>;
        for (var row = 0; row < 2; row++) {
            for (var column = 0; column < 3; column++) {
                out.add(new WatchUi.Selectable({
                    :identifier => "zone",
                    :locX => column == 0 ? 0 : column == 1 ? side : width - side,
                    :locY => row == 0 ? sky : feet,
                    :width => column == 1 ? width - 2 * side : side,
                    :height => row == 0 ? feet - sky : height - feet
                }));
            }
        }
        return out;
    }

    function onShow() as Void {
        mLast = 0;
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var s = stroll;
        if (s == null) {
            dc.setColor(0x9AD0F0, 0x142440);
            dc.clear();
            dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_SMALL, "TILEWIND TOWN", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            if (mLast > 0) { stroll = new Stroll(dc.getWidth(), dc.getHeight()); }
            mLast++;
            WatchUi.requestUpdate();
            return;
        }
        var now = System.getTimer();
        var step = now - mLast;
        mLast = now;
        s.advance(step > MAX_STEP_MS ? MAX_STEP_MS : step);
        s.draw(dc);
        if (DIAGNOSTICS) { log(now, s); }
        WatchUi.requestUpdate();
    }

    private function log(now as Number, s as Stroll) as Void {
        mFrames++;
        if (now - mFrom < LOG_MS) { return; }
        System.println("#F fps=" + (mFrames * 1000 / (now - mFrom)) + " " + s.report() + " free=" + System.getSystemStats().freeMemory);
        mFrames = 0;
        mFrom = now;
    }
}

class TownInput extends WatchUi.BehaviorDelegate {
    private var mView as TownView;
    private var mWide as Number;
    private var mTall as Number;

    function initialize(view as TownView) {
        BehaviorDelegate.initialize();
        mView = view;
        var settings = System.getDeviceSettings();
        mWide = settings.screenWidth;
        mTall = settings.screenHeight;
    }

    function onKey(event as WatchUi.KeyEvent) as Boolean {
        var s = mView.stroll;
        var key = event.getKey();
        if (s == null) { return false; }
        if (key == WatchUi.KEY_ENTER) {
            s.pressGo();
        } else if (key == WatchUi.KEY_UP) {
            s.pressSide(-1);
        } else if (key == WatchUi.KEY_DOWN) {
            s.pressSide(1);
        } else {
            return false;
        }
        return true;
    }

    function onMenu() as Boolean {
        var s = mView.stroll;
        if (s != null) { s.stage.peel(); }
        return true;
    }

    function onSelectable(event as WatchUi.SelectableEvent) as Boolean {
        var s = mView.stroll;
        if (s == null) { return true; }
        var zone = event.getInstance() as WatchUi.Selectable;
        if (zone.getState() == :stateHighlighted) {
            if ("sky".equals(zone.identifier)) {
                s.daylight.skip(1);
            } else {
                steer(s, zone.locX + zone.width / 2, zone.locY + zone.height / 2);
            }
        } else if (zone.getState() == :stateDefault) {
            s.letGo();
        }
        return true;
    }

    // A finger that slides from one zone to the next lights nothing, but sends drags.
    function onDrag(event as WatchUi.DragEvent) as Boolean {
        var s = mView.stroll;
        if (s == null) { return true; }
        if (event.getType() == WatchUi.DRAG_TYPE_STOP) {
            s.letGo();
        } else {
            var at = event.getCoordinates();
            steer(s, at[0], at[1]);
        }
        return true;
    }

    private function steer(s as Stroll, x as Numeric, y as Numeric) as Void {
        if (y < mTall * SKY_PART) { return; }
        var turn = x < mWide * SIDE_PART ? -1 : x > mWide * (1 - SIDE_PART) ? 1 : 0;
        var walk = y < mTall * WALK_PART ? 1 : turn == 0 ? -1 : 0;
        s.hold(walk, turn);
    }
}
