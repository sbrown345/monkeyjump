import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;

const LAMP_YAW = -0.6;
const START_PITCH = 0.46;
const TURN_RATE = 0.35;
const PAUSE_MS = 3000;
const LABEL_MS = 1600;
const LABEL_WIDE = 260;
const LABEL_HIGH = 44;
const LOG_MS = 3000;
const MAX_STEP_MS = 100;
const DRAG_RATE = 0.009;
const HOLD_TURN = 1.2;
const HOLD_TILT = 0.55;
// How fast the camera gets up to speed under a finger, and how slowly a flick runs down.
const GRIP = 7.0;
const COAST = 1.6;
const FLICK_MOST = 3.0;
const FLICK_MS = 120;
// The part of the screen's width and height along each edge that turns or tilts while a finger rests on it.
const EDGE_PART = 0.19;
// A finger on an edge that slides this far drags the table instead.
const SLIDE = 36;
const PITCH_LOW = 0.06;
const PITCH_HIGH = 1.2;
const STATS_MS = 500;
const STATS_HIGH = 76;
const STATS_WIDE = 330;
const ZOOM_LOW = 0.85;
const ZOOM_HIGH = 2.6;
const ZOOM_STEP = 1.25;
const WIDE_ZOOM = 1.15;
const GLIDE = 5.0;
const REST = [0.0, 0.0, 0.3] as Array<Float>;

class Vitrine2App extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new Vitrine2View();
        return [view, new Vitrine2Input(view)];
    }
}

class Vitrine2View extends WatchUi.View {
    private var mScene as Scene?;
    private var mReady as Boolean = false;
    private var mYaw as Float = 0.45;
    private var mPitch as Float = START_PITCH;
    private var mZoom as Float = WIDE_ZOOM;
    private var mZoomTo as Float = WIDE_ZOOM;
    private var mAt as Array<Float> = [REST[0], REST[1], REST[2]] as Array<Float>;
    private var mGoal as Array<Float> = REST;
    private var mChosen as Prop?;
    private var mLast as Number = 0;
    private var mTurnFrom as Number = 0;
    private var mSpin as Float = TURN_RATE;
    private var mTip as Float = 0.0;
    private var mPushTurn as Number = 0;
    private var mPushTilt as Number = 0;
    private var mDragging as Boolean = false;
    private var mDragAt as Number = 0;
    private var mDragX as Number = 0;
    private var mDragY as Number = 0;
    private var mLabel as Graphics.BufferedBitmap?;
    private var mLabelUntil as Number = 0;
    private var mHeld as Boolean = false;
    private var mFrames as Number = 0;
    private var mLogged as Number = 0;
    private var mStats as Graphics.BufferedBitmap?;
    private var mSwapsLogged as Number = 0;
    private var mCounted as Number = 0;
    private var mCountFrom as Number = 0;
    private var mSwapsFrom as Number = 0;
    private var mEdges as Array<WatchUi.Drawable> = [] as Array<WatchUi.Drawable>;
    var placing as Boolean = false;

    function initialize() { View.initialize(); }

    function onLayout(dc as Graphics.Dc) as Void {
        if (mScene == null) { mScene = new Scene(dc.getWidth(), dc.getHeight()); }
        // Never drawn. A finger resting on one costs nothing, while one that slides costs the watch more than the scene does.
        mEdges = edges(dc.getWidth(), dc.getHeight());
        setLayout(mEdges);
    }

    private function edges(width as Number, height as Number) as Array<WatchUi.Drawable> {
        var side = (width * EDGE_PART).toNumber();
        var end = (height * EDGE_PART).toNumber();
        return [
            new WatchUi.Selectable({:identifier => "left", :locX => 0, :locY => 0, :width => side, :height => height}),
            new WatchUi.Selectable({:identifier => "right", :locX => width - side, :locY => 0, :width => side, :height => height}),
            new WatchUi.Selectable({:identifier => "up", :locX => side, :locY => 0, :width => width - 2 * side, :height => end}),
            new WatchUi.Selectable({:identifier => "down", :locX => side, :locY => height - end, :width => width - 2 * side, :height => end})
        ] as Array<WatchUi.Drawable>;
    }

    // Turns towards the edge under the finger, or tilts over the table or down to it, until letGo().
    function push(edge as Object?) as Void {
        mPushTurn = "left".equals(edge) ? -1 : "right".equals(edge) ? 1 : 0;
        mPushTilt = "up".equals(edge) ? 1 : "down".equals(edge) ? -1 : 0;
    }

    function letGo() as Void {
        if (mPushTurn != 0 || mPushTilt != 0) { mTurnFrom = System.getTimer() + PAUSE_MS; }
        mPushTurn = 0;
        mPushTilt = 0;
    }

    function onShow() as Void {
        mLast = 0;
        WatchUi.requestUpdate();
    }

    function nextMood() as Void {
        if (!mReady) { return; }
        var scene = mScene as Scene;
        scene.nextMood();
        say(MOODS[scene.mood]);
    }

    function openMenu() as Void {
        if (!mReady) { return; }
        letGo();
        WatchUi.pushView(new DebugMenu(self, mScene as Scene), new DebugMenuInput(self, mScene as Scene), WatchUi.SLIDE_LEFT);
    }

    function crowd(many as Number) as Void {
        mChosen = null;
        mGoal = REST;
        mZoomTo = WIDE_ZOOM;
        (mScene as Scene).crowd(many);
    }

    // A tap hangs the lamp over the table while this is on.
    function placeLamp(on as Boolean) as Void {
        placing = on;
        // An edge keeps the taps on it to itself.
        setLayout(on ? [] as Array<WatchUi.Drawable> : mEdges);
        (mScene as Scene).hang(on ? [-0.2, -0.75] as Array<Float> : null);
        if (on) { say("Tap to move the lamp"); }
    }

    function showStats(on as Boolean) as Void {
        mStats = on ? Graphics.createBufferedBitmap({:width => STATS_WIDE, :height => STATS_HIGH}).get() as Graphics.BufferedBitmap : null;
        mCounted = 0;
        mCountFrom = 0;
    }

    function showsStats() as Boolean { return mStats != null; }

    function zoom(by as Float) as Void {
        mZoomTo *= by;
        if (mZoomTo < ZOOM_LOW) { mZoomTo = ZOOM_LOW; }
        if (mZoomTo > ZOOM_HIGH) { mZoomTo = ZOOM_HIGH; }
    }

    // Goes up to the prop under the finger, or back out.
    function choose(x as Number, y as Number) as Void {
        if (!mReady) { return; }
        var scene = mScene as Scene;
        if (placing) {
            var at = scene.under(x, y);
            if (at != null) { scene.hang(at); }
            return;
        }
        var prop = scene.find(x, y);
        if (prop == null || prop == mChosen) {
            mChosen = null;
            mGoal = REST;
            mZoomTo = WIDE_ZOOM;
        } else {
            mChosen = prop;
            mGoal = [prop.x, prop.y, prop.z] as Array<Float>;
            mZoomTo = 1.75 / (prop.kind.half * prop.size);
            if (mZoomTo > ZOOM_HIGH) { mZoomTo = ZOOM_HIGH; }
        }
    }

    function drag(x as Number, y as Number, type as Number) as Void {
        var now = System.getTimer();
        // A resting finger sends a few drag events too.
        if (mPushTurn != 0 || mPushTilt != 0) {
            if (type == WatchUi.DRAG_TYPE_START) {
                mDragX = x;
                mDragY = y;
                return;
            }
            if (type == WatchUi.DRAG_TYPE_STOP) {
                letGo();
                return;
            }
            if ((x - mDragX).abs() < SLIDE && (y - mDragY).abs() < SLIDE) { return; }
            letGo();
            type = WatchUi.DRAG_TYPE_START;
        }
        if (type == WatchUi.DRAG_TYPE_START) {
            mSpin = 0.0;
            mTip = 0.0;
        } else {
            var turn = (mDragX - x) * DRAG_RATE;
            var ms = now - mDragAt;
            mYaw += turn;
            mPitch += (y - mDragY) * DRAG_RATE;
            if (ms > 0 && turn != 0) {
                mSpin += (turn * 1000 / ms - mSpin) * 0.4;
            }
            if (type == WatchUi.DRAG_TYPE_STOP) {
                if (ms > FLICK_MS) { mSpin = 0.0; }
                if (mSpin > FLICK_MOST) { mSpin = FLICK_MOST; }
                if (mSpin < -FLICK_MOST) { mSpin = -FLICK_MOST; }
            }
        }
        if (type == WatchUi.DRAG_TYPE_START || x != mDragX || y != mDragY) { mDragAt = now; }
        mDragging = type != WatchUi.DRAG_TYPE_STOP;
        mTurnFrom = now + PAUSE_MS;
        mDragX = x;
        mDragY = y;
    }

    // Holds the camera and the lamp still for a screenshot.
    function pose(yaw as Float, pitch as Float, lamp as Float) as Void {
        mYaw = yaw;
        mPitch = pitch;
        (mScene as Scene).swing(lamp);
        mHeld = true;
    }

    private function say(text as String) as Void {
        var label = mLabel;
        if (label == null) {
            label = Graphics.createBufferedBitmap({:width => LABEL_WIDE, :height => LABEL_HIGH}).get() as Graphics.BufferedBitmap;
            mLabel = label;
        }
        var dc = label.getDc();
        dc.setColor(0xFFE9B0, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.drawText(LABEL_WIDE / 2, LABEL_HIGH / 2, Graphics.FONT_TINY, text, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        mLabelUntil = System.getTimer() + LABEL_MS;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var scene = mScene as Scene;
        if (!mReady) {
            drawLoading(dc, scene.load());
            WatchUi.requestUpdate();
            return;
        }
        var now = System.getTimer();
        var ms = mLast == 0 ? 0 : now - mLast;
        mLast = now;
        move(now, (ms > MAX_STEP_MS ? MAX_STEP_MS : ms) / 1000.0);
        scene.look(mYaw, mPitch, mAt, mZoom);
        scene.build();
        scene.draw(dc);
        drawStats(dc, now, scene);
        if (now < mLabelUntil) {
            dc.drawBitmap((dc.getWidth() - LABEL_WIDE) / 2, dc.getHeight() * 17 / 20 - LABEL_HIGH / 2, mLabel as Graphics.BufferedBitmap);
        }
        if (DIAGNOSTICS) { log(now, scene); }
        WatchUi.requestUpdate();
    }

    private function drawStats(dc as Graphics.Dc, now as Number, scene as Scene) as Void {
        var board = mStats;
        if (board == null) { return; }
        if (mCountFrom == 0) {
            mCountFrom = now;
            mSwapsFrom = scene.swaps;
        } else {
            mCounted++;
        }
        var ms = now - mCountFrom;
        if (ms >= STATS_MS && mCounted > 0) {
            var on = board.getDc();
            on.setColor(0xA8E8C0, Graphics.COLOR_TRANSPARENT);
            on.clear();
            var frame = ms.toFloat() / mCounted;
            on.drawText(STATS_WIDE / 2, 0, Graphics.FONT_XTINY, (1000 / frame).format("%.1f") + " fps, " + frame.format("%.1f") + " ms", Graphics.TEXT_JUSTIFY_CENTER);
            on.drawText(STATS_WIDE / 2, STATS_HIGH / 2, Graphics.FONT_XTINY, scene.props.size() + " objects, " + (scene.swaps - mSwapsFrom) * 1000 / ms + " swaps/s", Graphics.TEXT_JUSTIFY_CENTER);
            mCounted = 0;
            mCountFrom = now;
            mSwapsFrom = scene.swaps;
        }
        dc.drawBitmap((dc.getWidth() - STATS_WIDE) / 2, dc.getHeight() / 14, board);
    }

    private function drawLoading(dc as Graphics.Dc, part as Float) as Void {
        dc.setColor(0x4A3A20, Graphics.COLOR_BLACK);
        dc.clear();
        var middle = dc.getWidth() / 2;
        dc.setPenWidth(6);
        dc.drawCircle(middle, middle, middle / 4);
        dc.setColor(0xFFC860, Graphics.COLOR_TRANSPARENT);
        dc.drawArc(middle, middle, middle / 4, Graphics.ARC_CLOCKWISE, 90, 90 - (part * 359).toNumber());
        dc.setPenWidth(1);
        mReady = part >= 1.0;
    }

    private function move(now as Number, seconds as Float) as Void {
        if (!mHeld) {
            if (!mDragging) { steer(now, seconds); }
            if (mPitch < PITCH_LOW) { mPitch = PITCH_LOW; }
            if (mPitch > PITCH_HIGH) { mPitch = PITCH_HIGH; }
        }
        var share = GLIDE * seconds;
        if (share > 1) { share = 1.0; }
        mZoom += (mZoomTo - mZoom) * share;
        for (var k = 0; k < 3; k++) { mAt[k] += (mGoal[k] - mAt[k]) * share; }
    }

    private function steer(now as Number, seconds as Float) as Void {
        var pushed = mPushTurn != 0 || mPushTilt != 0;
        var goal = pushed ? mPushTurn * HOLD_TURN : now >= mTurnFrom ? TURN_RATE : 0.0;
        var share = (pushed ? GRIP : COAST) * seconds;
        if (share > 1) { share = 1.0; }
        mSpin += (goal - mSpin) * share;
        share = GRIP * seconds;
        if (share > 1) { share = 1.0; }
        mTip += (mPushTilt * HOLD_TILT - mTip) * share;
        mYaw += mSpin * seconds;
        mPitch += mTip * seconds;
    }

    private function log(now as Number, scene as Scene) as Void {
        mFrames++;
        if (now - mLogged < LOG_MS) { return; }
        System.println("#V frame=" + ((now - mLogged) / mFrames) + " swaps=" + (scene.swaps - mSwapsLogged) + " free=" + System.getSystemStats().freeMemory);
        mSwapsLogged = scene.swaps;
        mFrames = 0;
        mLogged = now;
    }
}

class Vitrine2Input extends WatchUi.BehaviorDelegate {
    private var mView as Vitrine2View;

    function initialize(view as Vitrine2View) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onKey(event as WatchUi.KeyEvent) as Boolean {
        var key = event.getKey();
        if (key == WatchUi.KEY_ENTER) {
            mView.nextMood();
        } else if (key == WatchUi.KEY_UP) {
            mView.zoom(ZOOM_STEP);
        } else if (key == WatchUi.KEY_DOWN) {
            mView.zoom(1 / ZOOM_STEP);
        } else {
            return false;
        }
        return true;
    }

    function onMenu() as Boolean {
        mView.openMenu();
        return true;
    }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        var at = event.getCoordinates();
        mView.choose(at[0], at[1]);
        return true;
    }

    function onSelectable(event as WatchUi.SelectableEvent) as Boolean {
        var edge = event.getInstance();
        if (edge.getState() == :stateHighlighted) {
            mView.push(edge.identifier);
        } else if (edge.getState() == :stateDefault) {
            mView.letGo();
        }
        return true;
    }

    function onDrag(event as WatchUi.DragEvent) as Boolean {
        var at = event.getCoordinates();
        mView.drag(at[0], at[1], event.getType());
        return true;
    }

    // The drag that made a swipe has already turned the camera.
    function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
        return event.getDirection() != WatchUi.SWIPE_RIGHT;
    }
}
