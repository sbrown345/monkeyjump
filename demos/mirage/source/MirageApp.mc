import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;

const SCENE_COUNT = 4;
const LABEL_MS = 2000;
const LOG_MS = 3000;
const FIRST_STEP_MS = 33;
const RETRY_MS = 700;

class MirageApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new MirageView();
        return [view, new MirageInput(view)];
    }
}

class MirageView extends WatchUi.View {
    private var mW as Number = 0;
    private var mH as Number = 0;
    private var mScene as Number = 0;
    private var mPending as Number = 0;
    private var mRetryAt as Number = 0;
    private var mCloudwing as SceneCloudwing?;
    private var mNoir as SceneNoir?;
    private var mAstrolabe as SceneAstrolabe?;
    private var mCandlekeep as SceneCandlekeep?;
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
        if (mCloudwing == null) {
            mCloudwing = new SceneCloudwing(mW, mH);
            mNoir = new SceneNoir(mW, mH);
            mAstrolabe = new SceneAstrolabe(mW, mH);
            mCandlekeep = new SceneCandlekeep(mW, mH);
        }
    }

    function onShow() as Void {
        mLast = 0;
        WatchUi.requestUpdate();
    }

    function switchScene(step as Number) as Void {
        mPending = (mScene + step + SCENE_COUNT) % SCENE_COUNT;
    }

    function steer(dir as Float) as Void {
        if (mScene == 0) { (mCloudwing as SceneCloudwing).onSteer(dir); }
        else if (mScene == 1) { (mNoir as SceneNoir).onSteer(dir); }
        else if (mScene == 2) { (mAstrolabe as SceneAstrolabe).onSteer(dir); }
        else { (mCandlekeep as SceneCandlekeep).onSteer(dir); }
    }

    function action() as Void {
        if (mScene == 0) { (mCloudwing as SceneCloudwing).onAction(); }
        else if (mScene == 1) { (mNoir as SceneNoir).onAction(); }
        else if (mScene == 2) { (mAstrolabe as SceneAstrolabe).onAction(); }
        else { (mCandlekeep as SceneCandlekeep).onAction(); }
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
        if (id == 0) { return "1/4 Cloudwing"; }
        if (id == 1) { return "2/4 Lantern & Glass"; }
        if (id == 2) { return "3/4 Astrolabe"; }
        return "4/4 Candlekeep";
    }

    private function unloadScene(id as Number) as Void {
        if (id == 0) { (mCloudwing as SceneCloudwing).unload(); }
        else if (id == 1) { (mNoir as SceneNoir).unload(); }
        else if (id == 2) { (mAstrolabe as SceneAstrolabe).unload(); }
        else { (mCandlekeep as SceneCandlekeep).unload(); }
    }

    private function loadScene(id as Number) as Void {
        mScene = id;
        if (id == 0) { (mCloudwing as SceneCloudwing).load(); }
        else if (id == 1) { (mNoir as SceneNoir).load(); }
        else if (id == 2) { (mAstrolabe as SceneAstrolabe).load(); }
        else { (mCandlekeep as SceneCandlekeep).load(); }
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
        WatchUi.requestUpdate();
        if (System.getTimer() < mRetryAt) {
            waiting(dc);
            return;
        }
        try {
            frame(dc);
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            if (mPending < 0) { mPending = mScene; }
            unloadScene(mScene);
            mLabel = null;
            mCounter = null;
            mRetryAt = System.getTimer() + RETRY_MS;
            waiting(dc);
        }
    }

    private function waiting(dc as Graphics.Dc) as Void {
        dc.setColor(0xFFE6A8, 0x0C101A);
        dc.clear();
        dc.drawText(mW / 2, mH / 2, Graphics.FONT_XTINY, "WAITING FOR MEMORY", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    private function frame(dc as Graphics.Dc) as Void {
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
            var s0 = mCloudwing as SceneCloudwing;
            s0.update(dt);
            s0.draw(dc);
        } else if (mScene == 1) {
            var s1 = mNoir as SceneNoir;
            s1.update(dt);
            s1.draw(dc);
        } else if (mScene == 2) {
            var s2 = mAstrolabe as SceneAstrolabe;
            s2.update(dt);
            s2.draw(dc);
        } else {
            var s3 = mCandlekeep as SceneCandlekeep;
            s3.update(dt);
            s3.draw(dc);
        }

        if (now < mLabelUntil && mLabel != null) {
            dc.drawBitmap(mW / 2 - 150, mH - 64, mLabel as Graphics.BufferedBitmap);
        }
        var dotCx = mW / 2;
        for (var d = 0; d < SCENE_COUNT; d++) {
            var dx = dotCx + (d - 1) * 16 - 8;
            dc.setFill(d == mScene ? Graphics.createColor(240, 255, 224, 130) : Graphics.createColor(115, 220, 232, 248));
            dc.fillCircle(dx, 24, d == mScene ? 5 : 3);
        }
        if (DIAGNOSTICS) { stats(dc, now); }
    }

    (:release)
    private function stats(dc as Graphics.Dc, now as Number) as Void {
    }

    (:debug)
    private function stats(dc as Graphics.Dc, now as Number) as Void {
        mStatFrames++;
        mStatWork += System.getTimer() - now;
        if (mStatFrom == 0) { mStatFrom = now; }
        var span = now - mStatFrom;
        if (span >= LOG_MS) {
            var frame = span / mStatFrames.toFloat();
            var work = mStatWork / mStatFrames.toFloat();
            System.println(Lang.format("#M scene=$1$ frame=$2$ work=$3$", [mScene, frame.format("%.1f"), work.format("%.1f")]));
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
            dc.drawBitmap(mW / 2 - 90, 22, mCounter as Graphics.BufferedBitmap);
        }
    }
}

class MirageInput extends WatchUi.BehaviorDelegate {
    private var mView as MirageView;
    private var mStartHeld as Boolean = false;

    function initialize(view as MirageView) {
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
