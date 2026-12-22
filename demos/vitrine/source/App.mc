import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;

const TURN_RATE = 0.45;
const LIGHT_RATE = 0.3;
const LID_SECONDS = 0.8;
const SHORTEST_TIMER_MS = 50;
const PAUSE_MS = 3000;
const LABEL_MS = 1500;
const DIST_STEP = 0.35;
const DIST_CHEST = 3.0;
const DRAG_RATE = 0.012;
const LOG_MS = 3000;
const FIRST_STEP_MS = 33;

class VitrineApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new VitrineView();
        return [view, new VitrineInput(view)];
    }
}

class VitrineView extends WatchUi.View {
    private var mEngine as VitrineEngine?;
    private var mYaw as Float = 0.6;
    private var mPitch as Float = 0.42;
    private var mDist as Float = 3.0;
    private var mDistTarget as Float = 3.0;
    private var mLidT as Float = 0.0;
    private var mLidOpen as Boolean = false;
    private var mLightAz as Float = -0.4;
    private var mMode as Number = MODE_PERSPECTIVE;
    private var mOutlines as Boolean = false;
    private var mLast as Number = 0;
    private var mPauseUntil as Number = 0;
    private var mLabelUntil as Number = 0;
    private var mLabel as Graphics.BufferedBitmap?;
    private var mTimer as Timer.Timer = new Timer.Timer();
    private var mDragX as Number = 0;
    private var mDragY as Number = 0;
    private var mDragEnd as Number = 0;
    private var mDragYaw as Float = 0.0;
    private var mDragPitch as Float = 0.0;
    private var mDragPause as Number = 0;
    private var mModel as Number = 0;
    private var mPending as Number = -1;
    private var mPendingShown as Boolean = false;
    private var mStatFrames as Number = 0;
    private var mStatWork as Number = 0;
    private var mStatFrom as Number = 0;
    private var mCounter as Graphics.BufferedBitmap?;

    function initialize() {
        View.initialize();
    }

    function onLayout(dc as Graphics.Dc) as Void {
        if (mEngine == null) { mEngine = new VitrineEngine(dc.getWidth(), dc.getHeight()); }
    }

    function onShow() as Void {
        mLast = 0;
        WatchUi.requestUpdate();
    }

    function onHide() as Void {
        mTimer.stop();
    }

    function toggleLid() as Void {
        if (mModel != 0) { return; }
        mLidOpen = !mLidOpen;
        wake();
    }

    // A swipe arrives after the drag that made it, so undo that drag's orbit before switching.
    function swipe(step as Number) as Void {
        mYaw = mDragYaw;
        mPitch = mDragPitch;
        mPauseUntil = mDragPause;
        mPending = (mModel + step + MODEL_COUNT) % MODEL_COUNT;
        mPendingShown = false;
        showLabel(mPending == 0 ? "Chest" : modelMesh(mPending).mName);
    }

    function dolly(steps as Number) as Void {
        if (System.getTimer() - mDragEnd < 400) { return; }
        mDistTarget += steps * DIST_STEP;
        if (mDistTarget < DIST_NEAR) { mDistTarget = DIST_NEAR; }
        if (mDistTarget > DIST_FAR) { mDistTarget = DIST_FAR; }
        wake();
    }

    function nextMode() as Void {
        mMode = (mMode + 1) % MODE_COUNT;
        showLabel((["Perspective", "Affine", "Flat"] as Array<String>)[mMode]);
    }

    function toggleOutlines() as Void {
        mOutlines = !mOutlines;
        showLabel(mOutlines ? "Outlines on" : "Outlines off");
    }

    private function showLabel(text as String) as Void {
        var label = mLabel;
        if (label == null) {
            label = Graphics.createBufferedBitmap({:width => 220, :height => 40}).get() as Graphics.BufferedBitmap;
            mLabel = label;
        }
        var dc = label.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.setColor(0xFFE9B0, Graphics.COLOR_TRANSPARENT);
        dc.drawText(110, 20, Graphics.FONT_SMALL, text, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        mLabelUntil = System.getTimer() + LABEL_MS;
        wake();
    }

    function drag(x as Number, y as Number, type as Number) as Void {
        var now = System.getTimer();
        if (type == WatchUi.DRAG_TYPE_STOP) { mDragEnd = now; }
        if (type == WatchUi.DRAG_TYPE_START) {
            mDragYaw = mYaw;
            mDragPitch = mPitch;
            mDragPause = mPauseUntil;
        } else if (x != mDragX || y != mDragY) {
            mYaw -= (x - mDragX) * DRAG_RATE;
            mPitch += (y - mDragY) * DRAG_RATE;
            if (mPitch < PITCH_MIN) { mPitch = PITCH_MIN; }
            if (mPitch > PITCH_MAX) { mPitch = PITCH_MAX; }
            mPauseUntil = now + PAUSE_MS;
            wake();
        }
        mDragX = x;
        mDragY = y;
    }

    function pose(yaw as Float, pitch as Float) as Void {
        mYaw = yaw;
        mPitch = pitch;
        mLightAz = yaw - 0.9;
        mPauseUntil = System.getTimer() + PAUSE_MS;
        wake();
    }

    private function wake() as Void {
        mTimer.stop();
        WatchUi.requestUpdate();
    }

    function resume() as Void {
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        if (mPending >= 0) {
            var engine = mEngine as VitrineEngine;
            if (!mPendingShown) {
                engine.unload();
                engine.drawBackdrop(dc);
                dc.drawBitmap(dc.getWidth() / 2 - 110, dc.getHeight() / 2 - 20, mLabel as Graphics.BufferedBitmap);
                mPendingShown = true;
                WatchUi.requestUpdate();
                return;
            }
            var mesh = engine.load(mPending);
            mModel = mPending;
            mPending = -1;
            mLidOpen = false;
            mLidT = 0.0;
            mDistTarget = mesh == null ? DIST_CHEST : mesh.mDist;
            mDist = mDistTarget;
            mLast = 0;
            mLabelUntil = System.getTimer() + LABEL_MS;
        }
        var now = System.getTimer();
        var last = mLast;
        var elapsed = last == 0 ? FIRST_STEP_MS : now - last;
        mLast = now;
        var seconds = elapsed > 100 ? 0.1 : elapsed / 1000.0;
        var moving = false;
        var yaw = mYaw;
        var lightAz = mLightAz;
        var pauseUntil = mPauseUntil;
        if (now >= pauseUntil) {
            yaw += TURN_RATE * seconds;
            if (yaw > 6.2831853) { yaw -= 6.2831853; }
            mYaw = yaw;
            lightAz += LIGHT_RATE * seconds;
            if (lightAz > 6.2831853) { lightAz -= 6.2831853; }
            mLightAz = lightAz;
            moving = true;
        }
        var lidT = mLidT;
        var target = mLidOpen ? 1.0 : 0.0;
        if (lidT != target) {
            var step = seconds / LID_SECONDS;
            if (lidT < target) {
                lidT = lidT + step > target ? target : lidT + step;
            } else {
                lidT = lidT - step < target ? target : lidT - step;
            }
            mLidT = lidT;
            moving = true;
        }
        var dist = mDist;
        var distTarget = mDistTarget;
        if (dist != distTarget) {
            var gap = distTarget - dist;
            if (gap > 0.002 || gap < -0.002) {
                var k = seconds * 8.0;
                dist += gap * (k > 1.0 ? 1.0 : k);
                moving = true;
            } else {
                dist = distTarget;
            }
            mDist = dist;
        }
        var labelUntil = mLabelUntil;
        var eased = lidT * lidT * (3.0 - 2.0 * lidT);
        var engine = mEngine as VitrineEngine;
        if (engine.hasModel()) {
            engine.drawModel(dc, yaw, mPitch, dist, lightAz, mMode, mOutlines);
        } else {
            engine.draw(dc, yaw, mPitch, dist, eased * LID_OPEN, lightAz, mMode, mOutlines);
        }
        if (now < labelUntil) {
            dc.drawBitmap(dc.getWidth() / 2 - 110, dc.getHeight() - 92, mLabel as Graphics.BufferedBitmap);
        }
        if (DIAGNOSTICS) { stats(dc, engine, now, elapsed); }
        if (moving) {
            WatchUi.requestUpdate();
        } else {
            mLast = 0;
            var wakeAt = now < labelUntil && labelUntil < pauseUntil ? labelUntil : pauseUntil;
            if (now < wakeAt) {
                mTimer.start(method(:resume), wakeAt - now < SHORTEST_TIMER_MS ? SHORTEST_TIMER_MS : wakeAt - now, false);
            }
        }
    }

    private function stats(dc as Graphics.Dc, engine as VitrineEngine, now as Number, elapsed as Number) as Void {
        mStatFrames++;
        mStatWork += System.getTimer() - now;
        if (mStatFrom == 0) { mStatFrom = now; }
        var span = now - mStatFrom;
        if (span >= LOG_MS) {
            var frame = span / mStatFrames.toFloat();
            var work = mStatWork / mStatFrames.toFloat();
            System.println(Lang.format("#V frame=$1$ work=$2$ quads=$3$ draws=$4$ mode=$5$ lid=$6$ model=$7$", [
                frame.format("%.1f"), work.format("%.1f"), engine.mVisible, engine.mDraws, mMode, mLidT.format("%.2f"), mModel]));
            var counter = mCounter;
            if (counter == null) {
                counter = Graphics.createBufferedBitmap({:width => 200, :height => 26}).get() as Graphics.BufferedBitmap;
                mCounter = counter;
            }
            var cdc = counter.getDc();
            cdc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
            cdc.clear();
            cdc.setColor(0x9FD8FF, Graphics.COLOR_TRANSPARENT);
            cdc.drawText(100, 13, Graphics.FONT_XTINY, (1000.0 / frame).format("%.0f") + " fps " + work.format("%.0f") + " ms",
                         Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            mStatFrames = 0;
            mStatWork = 0;
            mStatFrom = now;
        }
        if (mCounter != null) {
            dc.drawBitmap(dc.getWidth() / 2 - 100, 30, mCounter as Graphics.BufferedBitmap);
        }
    }
}

class VitrineInput extends WatchUi.BehaviorDelegate {
    private var mView as VitrineView;
    private var mStartHeld as Boolean = false;

    function initialize(view as VitrineView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    // On the fenix 9 Pro a screen tap arrives as onSelect with no onKeyPressed before it (MJ Input bench), so the
    // press tells START from a tap.
    function onKeyPressed(event as WatchUi.KeyEvent) as Boolean {
        if (event.getKey() == WatchUi.KEY_ENTER) { mStartHeld = true; }
        return false;
    }

    function onSelect() as Boolean {
        if (mStartHeld) {
            mStartHeld = false;
            mView.toggleLid();
        } else {
            mView.toggleOutlines();
        }
        return true;
    }

    function onPreviousPage() as Boolean {
        mView.dolly(-1);
        return true;
    }

    function onNextPage() as Boolean {
        mView.dolly(1);
        return true;
    }

    function onMenu() as Boolean {
        mView.nextMode();
        return true;
    }

    function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
        var direction = event.getDirection();
        if (direction == WatchUi.SWIPE_LEFT) {
            mView.swipe(1);
            return true;
        }
        if (direction == WatchUi.SWIPE_RIGHT) {
            mView.swipe(-1);
            return true;
        }
        return false;
    }

    function onDrag(event as WatchUi.DragEvent) as Boolean {
        var at = event.getCoordinates();
        mView.drag(at[0], at[1], event.getType());
        return true;
    }
}
