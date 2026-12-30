import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;

const LOG_MS = 2000;
const MAX_STEP_MS = 70;
const LOAD_MS = 60;
// A message covers the game for less than this, and then nothing has to load again.
const COVERED_MS = 1500;
const RETRY_MS = 500;
// Parts of the screen's width and height where one touch zone ends and the next begins.
const SKY_PART = 0.17;
const TURN_TOP = 0.42;
const PIP_TOP = 0.52;
const PIP_LOW = 0.82;
const SIDE_PART = 0.33;
const STICK_PART = 0.68;

class Town3dApp extends Application.AppBase {
    private var mView as TownView?;

    function initialize() {
        AppBase.initialize();
    }

    function onStop(state as Dictionary?) as Void {
        Trail.print("stop");
        var view = mView;
        if (view != null) { view.pack(); }
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new TownView();
        mView = view;
        return [view, new TownInput(view)];
    }
}

class TownView extends WatchUi.View {
    var walk as Walk?;
    var curtain as Curtain?;
    private var mWorld as World?;
    private var mShown as Boolean = false;
    private var mPause as Pause?;
    private var mCovered as Timer.Timer = new Timer.Timer();
    private var mRetryAt as Number = 0;
    private var mWaiting as Boolean = false;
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
        var turn = (height * TURN_TOP).toNumber();
        var top = (height * PIP_TOP).toNumber();
        var low = (height * PIP_LOW).toNumber();
        var side = (width * SIDE_PART).toNumber();
        return [
            zone("sky", 0, 0, width, sky),
            zone("stick", 0, sky, side, turn - sky),
            zone("stick", width - side, sky, side, turn - sky),
            zone("stick", 0, turn, side, height - turn),
            zone("stick", width - side, turn, side, height - turn),
            zone("stick", side, sky, width - 2 * side, top - sky),
            zone("leap", side, top, width - 2 * side, low - top),
            zone("stick", side, low, width - 2 * side, height - low)
        ] as Array<WatchUi.Drawable>;
    }

    private function zone(name as String, x as Number, y as Number, wide as Number, high as Number) as WatchUi.Selectable {
        return new WatchUi.Selectable({:identifier => name, :locX => x, :locY => y, :width => wide, :height => high});
    }

    function onShow() as Void {
        Trail.print("show");
        mCovered.stop();
        mLast = System.getTimer();
        WatchUi.requestUpdate();
    }

    function onHide() as Void {
        Trail.print("hide");
        var w = walk;
        if (w != null) { w.letGoOfAll(); }
        mCovered.start(method(:pack), COVERED_MS, false);
    }

    // Gives back the graphics memory, which an app under another one keeps otherwise (the watch never calls its onStop).
    function pack() as Void {
        mCovered.stop();
        var w = walk;
        if (w != null) { mPause = w.pause(); }
        walk = null;
        curtain = null;
        var world = mWorld;
        if (world != null) { world.shop.close(); }
        mWorld = null;
        mShown = false;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        try {
            frame(dc);
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            if (!mWaiting) { Trail.print("no memory"); }
            pack();
            mWaiting = true;
            mRetryAt = System.getTimer() + RETRY_MS;
        }
        WatchUi.requestUpdate();
    }

    private function frame(dc as Graphics.Dc) as Void {
        var w = walk;
        var c = curtain;
        if (w == null || c == null) {
            load(dc);
            return;
        }
        var now = System.getTimer();
        var step = now - mLast;
        mLast = now;
        // The GPU draws the picture while the app works out the next one.
        if (!c.shut) { w.draw(dc); }
        c.draw(dc, step);
        if (!c.shut) { w.advance(step > MAX_STEP_MS ? MAX_STEP_MS : step); }
        if (DIAGNOSTICS) { log(now, w); }
    }

    private function load(dc as Graphics.Dc) as Void {
        var world = mWorld;
        var before = mPause;
        if (world == null && mShown && System.getTimer() >= mRetryAt) {
            checkRoom();
            world = new World(dc.getWidth(), dc.getHeight(), before == null ? 0 : before.hour);
            mWaiting = false;
            mWorld = world;
        }
        mShown = true;
        var part = world == null ? 0.0 : world.shop.load(LOAD_MS);
        var middle = dc.getWidth() / 2;
        dc.setColor(0xFFE9A8, 0x142440);
        dc.clear();
        dc.drawText(middle, middle - 24, mWaiting ? Graphics.FONT_XTINY : Graphics.FONT_SMALL, mWaiting ? "WAITING FOR MEMORY" : "TILEWIND 3D", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.setColor(0x2C4470, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(middle - 90, middle + 20, 180, 8);
        dc.setColor(0xF0693C, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(middle - 90, middle + 20, 180 * part, 8);
        if (world != null && part >= 1.0) {
            mLast = System.getTimer();
            var w = new Walk(world, before);
            mPause = null;
            walk = w;
            curtain = new Curtain(w);
        }
    }

    private function log(now as Number, w as Walk) as Void {
        mFrames++;
        if (now - mFrom < LOG_MS) { return; }
        System.println("#F fps=" + (mFrames * 1000 / (now - mFrom)) + " " + w.report() + " free=" + System.getSystemStats().freeMemory);
        mFrames = 0;
        mFrom = now;
    }
}

class TownInput extends WatchUi.BehaviorDelegate {
    private var mView as TownView;
    private var mWide as Number;
    private var mTall as Number;
    private var mSteering as Boolean = false;

    function initialize(view as TownView) {
        BehaviorDelegate.initialize();
        mView = view;
        var settings = System.getDeviceSettings();
        mWide = settings.screenWidth;
        mTall = settings.screenHeight;
    }

    function onKeyPressed(event as WatchUi.KeyEvent) as Boolean {
        var w = mView.walk;
        var key = event.getKey();
        Trail.add("key" + key);
        if (w == null) { return false; }
        if (turnedPage()) { return true; }
        if (key == WatchUi.KEY_ENTER) {
            w.leap();
        } else if (key == WatchUi.KEY_UP) {
            w.pressPush(1);
        } else if (key == WatchUi.KEY_DOWN) {
            w.pressPush(-1);
        } else {
            return false;
        }
        return true;
    }

    function onKeyReleased(event as WatchUi.KeyEvent) as Boolean {
        var w = mView.walk;
        var key = event.getKey();
        Trail.add("up" + key);
        // A long hold of UP ends as KEY_MENU.
        if (w == null || (key != WatchUi.KEY_UP && key != WatchUi.KEY_DOWN && key != WatchUi.KEY_MENU)) { return false; }
        w.releasePush();
        return true;
    }

    function onKey(event as WatchUi.KeyEvent) as Boolean {
        return event.getKey() != WatchUi.KEY_ESC;
    }

    // BACK is under the thumb that steadies the watch while a finger presses UP, so one press isn't enough.
    function onBack() as Boolean {
        var w = mView.walk;
        if (turnedPage()) { return true; }
        var leaves = w == null || w.touring || w.askToLeave();
        Trail.print(leaves ? "back" : "asked");
        return !leaves;
    }

    private function turnedPage() as Boolean {
        var curtain = mView.curtain;
        return curtain != null && curtain.turnPage();
    }

    function onMenu() as Boolean {
        return true;
    }

    function onSelectable(event as WatchUi.SelectableEvent) as Boolean {
        var w = mView.walk;
        if (w == null) { return true; }
        var zone = event.getInstance() as WatchUi.Selectable;
        if (zone.getState() == :stateHighlighted) {
            Trail.add(zone.identifier as String);
            if (turnedPage()) { return true; }
            if ("sky".equals(zone.identifier)) {
                if (w.post.carrying() && !w.touring) {
                    w.post.read();
                } else {
                    (mView.curtain as Curtain).close();
                }
            } else if ("leap".equals(zone.identifier)) {
                w.leap();
            } else {
                steer(w, zone.locX + zone.width / 2, zone.locY + zone.height / 2);
            }
        } else if (zone.getState() == :stateDefault) {
            mSteering = false;
            w.letGo();
        }
        return true;
    }

    // A finger that slides from one zone to the next lights nothing, but sends drags.
    function onDrag(event as WatchUi.DragEvent) as Boolean {
        var w = mView.walk;
        if (w == null) { return true; }
        if (event.getType() == WatchUi.DRAG_TYPE_STOP) {
            mSteering = false;
            w.letGo();
        } else {
            var at = event.getCoordinates();
            if (mSteering || at[1] > mTall * SKY_PART) { steer(w, at[0], at[1]); }
        }
        return true;
    }

    private function steer(w as Walk, x as Numeric, y as Numeric) as Void {
        mSteering = true;
        w.hold(x - mWide / 2, mTall * STICK_PART - y);
    }
}
