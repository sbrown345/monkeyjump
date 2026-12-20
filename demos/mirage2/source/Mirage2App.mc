import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;

const SCENE_COUNT = 6;
const LABEL_MS = 2000;
const LOG_MS = 3000;
const FIRST_STEP_MS = 33;

class Mirage2App extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new Mirage2View();
        return [view, new Mirage2Input(view)];
    }
}

class Mirage2View extends WatchUi.View {
    private var mW as Number = 0;
    private var mH as Number = 0;
    private var mScene as Number = 0;
    private var mPending as Number = -1;
    private var mHighland as SceneHighland?;
    private var mTrench as SceneTrench?;
    private var mKyoto as SceneKyoto?;
    private var mOutrun as SceneOutrun?;
    private var mDragon as SceneDragon?;
    private var mLoom as SceneLoom?;
    private var mLabel as Graphics.BufferedBitmap?;
    private var mLabelUntil as Number = 0;
    private var mLast as Number = 0;
    private var mStatFrames as Number = 0;
    private var mStatWork as Number = 0;
    private var mStatFrom as Number = 0;
    private var mCounter as Graphics.BufferedBitmap?;

    function initialize() {
        View.initialize();
    }

    function onLayout(dc as Graphics.Dc) as Void {
        mW = dc.getWidth();
        mH = dc.getHeight();
        if (mHighland == null) {
            mHighland = new SceneHighland(mW, mH);
            mTrench = new SceneTrench(mW, mH);
            mKyoto = new SceneKyoto(mW, mH);
            mOutrun = new SceneOutrun(mW, mH);
            mDragon = new SceneDragon(mW, mH);
            mLoom = new SceneLoom(mW, mH);
            loadScene(0);
        }
    }

    function onShow() as Void {
        mLast = 0;
        WatchUi.requestUpdate();
    }

    function switchScene(step as Number) as Void {
        var next = (mScene + step + SCENE_COUNT) % SCENE_COUNT;
        mPending = next;
        showLabel(sceneTitle(next));
    }

    function steer(dir as Float) as Void {
        if (mScene == 0) { (mHighland as SceneHighland).onSteer(dir); }
        else if (mScene == 1) { (mTrench as SceneTrench).onSteer(dir); }
        else if (mScene == 2) { (mKyoto as SceneKyoto).onSteer(dir); }
        else if (mScene == 3) { (mOutrun as SceneOutrun).onSteer(dir); }
        else if (mScene == 4) { (mDragon as SceneDragon).onSteer(dir); }
        else { (mLoom as SceneLoom).onSteer(dir); }
    }

    function action() as Void {
        if (mScene == 0) { (mHighland as SceneHighland).onAction(); }
        else if (mScene == 1) { (mTrench as SceneTrench).onAction(); }
        else if (mScene == 2) { (mKyoto as SceneKyoto).onAction(); }
        else if (mScene == 3) { (mOutrun as SceneOutrun).onAction(); }
        else if (mScene == 4) { (mDragon as SceneDragon).onAction(); }
        else { (mLoom as SceneLoom).onAction(); }
    }

    function tapAt(x as Number, y as Number) as Void {
        if (y < mH / 4) {
            switchScene(1);
        } else if (x < mW / 3) {
            steer(-1.0);
        } else if (x > (mW * 2) / 3) {
            steer(1.0);
        } else {
            action();
        }
    }

    private function sceneTitle(id as Number) as String {
        if (id == 0) { return "1/6 Island 3D"; }
        if (id == 1) { return "2/6 Sky Trench"; }
        if (id == 2) { return "3/6 Kyoto Mirror"; }
        if (id == 3) { return "4/6 Sunset Drift"; }
        if (id == 4) { return "5/6 Clockwork"; }
        return "6/6 Loom Cavern";
    }

    private function unloadScene(id as Number) as Void {
        if (id == 0) { (mHighland as SceneHighland).unload(); }
        else if (id == 1) { (mTrench as SceneTrench).unload(); }
        else if (id == 2) { (mKyoto as SceneKyoto).unload(); }
        else if (id == 3) { (mOutrun as SceneOutrun).unload(); }
        else if (id == 4) { (mDragon as SceneDragon).unload(); }
        else { (mLoom as SceneLoom).unload(); }
    }

    private function loadScene(id as Number) as Void {
        mScene = id;
        if (id == 0) { (mHighland as SceneHighland).load(); }
        else if (id == 1) { (mTrench as SceneTrench).load(); }
        else if (id == 2) { (mKyoto as SceneKyoto).load(); }
        else if (id == 3) { (mOutrun as SceneOutrun).load(); }
        else if (id == 4) { (mDragon as SceneDragon).load(); }
        else { (mLoom as SceneLoom).load(); }
        showLabel(sceneTitle(id));
    }

    private function showLabel(text as String) as Void {
        var label = mLabel;
        if (label == null) {
            label = Graphics.createBufferedBitmap({:width => 300, :height => 34}).get() as Graphics.BufferedBitmap;
            mLabel = label;
        }
        var ldc = label.getDc();
        ldc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        ldc.clear();
        ldc.setFill(Graphics.createColor(195, 12, 16, 26));
        ldc.fillRoundedRectangle(0, 0, 300, 34, 14);
        ldc.setColor(0xFFE6A8, Graphics.COLOR_TRANSPARENT);
        ldc.drawText(150, 17, Graphics.FONT_XTINY, text, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        mLabelUntil = System.getTimer() + LABEL_MS;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        if (mPending >= 0) {
            var next = mPending;
            mPending = -1;
            unloadScene(mScene);
            loadScene(next);
            mLast = 0;
            mStatFrames = 0;
            mStatWork = 0;
            mStatFrom = 0;
        }
        var now = System.getTimer();
        var elapsed = mLast == 0 ? FIRST_STEP_MS : now - mLast;
        mLast = now;
        var dt = elapsed > 100 ? 0.1 : elapsed / 1000.0;

        if (mScene == 0) {
            var s0 = mHighland as SceneHighland;
            s0.update(dt);
            s0.draw(dc);
        } else if (mScene == 1) {
            var s1 = mTrench as SceneTrench;
            s1.update(dt);
            s1.draw(dc);
        } else if (mScene == 2) {
            var s2 = mKyoto as SceneKyoto;
            s2.update(dt);
            s2.draw(dc);
        } else if (mScene == 3) {
            var s3 = mOutrun as SceneOutrun;
            s3.update(dt);
            s3.draw(dc);
        } else if (mScene == 4) {
            var s4 = mDragon as SceneDragon;
            s4.update(dt);
            s4.draw(dc);
        } else {
            var s5 = mLoom as SceneLoom;
            s5.update(dt);
            s5.draw(dc);
        }

        if (now < mLabelUntil && mLabel != null) {
            dc.drawBitmap(mW / 2 - 150, mH - 64, mLabel as Graphics.BufferedBitmap);
        }
        var dotCx = mW / 2;
        for (var d = 0; d < SCENE_COUNT; d++) {
            var dx = dotCx + (d - 2) * 14 - 7;
            dc.setFill(d == mScene ? Graphics.createColor(240, 255, 224, 130) : Graphics.createColor(115, 220, 232, 248));
            dc.fillCircle(dx, 24, d == mScene ? 5 : 3);
        }
        if (DIAGNOSTICS) { stats(dc, now); }
        WatchUi.requestUpdate();
    }

    private function stats(dc as Graphics.Dc, now as Number) as Void {
        if (!DIAGNOSTICS) { return; }
        mStatFrames++;
        mStatWork += System.getTimer() - now;
        if (mStatFrom == 0) { mStatFrom = now; }
        var span = now - mStatFrom;
        if (span >= LOG_MS) {
            var frame = span / mStatFrames.toFloat();
            var work = mStatWork / mStatFrames.toFloat();
            System.println(Lang.format("#M2 scene=$1$ frame=$2$ work=$3$", [mScene, frame.format("%.1f"), work.format("%.1f")]));
            var counter = mCounter;
            if (counter == null) {
                counter = Graphics.createBufferedBitmap({:width => 180, :height => 26}).get() as Graphics.BufferedBitmap;
                mCounter = counter;
            }
            var cdc = counter.getDc();
            cdc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
            cdc.clear();
            cdc.setColor(0xA6DEFF, Graphics.COLOR_TRANSPARENT);
            cdc.drawText(90, 13, Graphics.FONT_XTINY, (1000.0 / frame).format("%.0f") + " fps " + work.format("%.0f") + " ms",
                         Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            mStatFrames = 0;
            mStatWork = 0;
            mStatFrom = now;
        }
        if (mCounter != null) {
            dc.drawBitmap(mW / 2 - 90, 42, mCounter as Graphics.BufferedBitmap);
        }
    }
}

class Mirage2Input extends WatchUi.BehaviorDelegate {
    private var mView as Mirage2View;
    private var mStartHeld as Boolean = false;

    function initialize(view as Mirage2View) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onKeyPressed(event as WatchUi.KeyEvent) as Boolean {
        if (event.getKey() == WatchUi.KEY_ENTER) { mStartHeld = true; }
        return false;
    }

    function onSelect() as Boolean {
        if (mStartHeld) {
            mStartHeld = false;
            mView.action();
        }
        return true;
    }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        var at = event.getCoordinates();
        mView.tapAt(at[0], at[1]);
        return true;
    }

    function onPreviousPage() as Boolean {
        mView.switchScene(-1);
        return true;
    }

    function onNextPage() as Boolean {
        mView.switchScene(1);
        return true;
    }

    function onMenu() as Boolean {
        mView.switchScene(1);
        return true;
    }

    function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
        var dir = event.getDirection();
        if (dir == WatchUi.SWIPE_LEFT) {
            mView.switchScene(1);
            return true;
        }
        if (dir == WatchUi.SWIPE_RIGHT) {
            mView.switchScene(-1);
            return true;
        }
        return false;
    }
}
