import Toybox.Activity;
import Toybox.Application;
import Toybox.Attention;
import Toybox.Audio;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.Position;
import Toybox.Sensor;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

enum { CIRCLES, PRESSES, NOISE, WRIST, SCROLL, RAW, DONE }
const SAY = ["Draw circles\nlow on the screen", "Now press anywhere low,\nshort and long", "Finger off. Blow on the\nwatch, on and off", "Turn your wrist\nlike a wheel", "Slide up and down\nlow on the screen", "Press anywhere low\na few more times", "Done, thank you.\nBACK to leave"];

enum { ALWAYS_ON, ALWAYS_OFF, OFF_IN_EVENT, OFF_IN_FRAME, BLINK }
enum { FROM_UPDATE, FROM_TIMER, FROM_ANIMATION, NO_REDRAW }
enum { PLAIN, NO_DELEGATE, ZONES, BUSY_HANDLER }

typedef TouchPolicy as Number;
typedef OffMs as Number;
typedef Loop as Number;
typedef Handler as Number;
typedef FingerPart as [String, TouchPolicy, OffMs, Loop, Handler];
const PARTS = [
    ["on1", ALWAYS_ON, 0, FROM_UPDATE, PLAIN],
    ["busyHandler", ALWAYS_ON, 0, FROM_UPDATE, BUSY_HANDLER],
    ["nodelegate", ALWAYS_ON, 0, FROM_UPDATE, NO_DELEGATE],
    ["zones", ALWAYS_ON, 0, FROM_UPDATE, ZONES],
    ["timer", ALWAYS_ON, 0, FROM_TIMER, PLAIN],
    ["animation", ALWAYS_ON, 0, FROM_ANIMATION, PLAIN],
    ["noredraw", ALWAYS_ON, 0, NO_REDRAW, PLAIN],
    ["on2", ALWAYS_ON, 0, FROM_UPDATE, PLAIN],
    ["event100", OFF_IN_EVENT, 100, FROM_UPDATE, PLAIN],
    ["frame100", OFF_IN_FRAME, 100, FROM_UPDATE, PLAIN],
    ["event50", OFF_IN_EVENT, 50, FROM_UPDATE, PLAIN],
    ["event200", OFF_IN_EVENT, 200, FROM_UPDATE, PLAIN],
    ["blink", BLINK, 100, FROM_UPDATE, PLAIN],
    ["off", ALWAYS_OFF, 0, FROM_UPDATE, PLAIN],
    ["noredrawOff", ALWAYS_OFF, 0, NO_REDRAW, PLAIN]
] as Array<FingerPart>;
const PART_MS = 5000;
const SETTLE_MS = 600;
const QUIET_MS = 1200;
const TOUCH_AGAIN = "Lift your finger, then\ndraw circles again";
// Every third event is slow: more would leave the watch no time to draw a frame.
const HANDLER_MS = 5;
const HANDLER_EVERY = 3;
const BACKLOG_GAP_MS = 25;
const GAP_BELOW_MS = [3, 6, 9, 12, 16, 100000];
const PRESS_MS = 20000;
const PRESS_LINES = 160;
const WORK = 900;
const TICK_MS = 50;
const ZONES_ACROSS = 7;

typedef AccelHz as Number;
typedef GyroHz as Number;
typedef MagnetHz as Number;
const SENSES = [
    ["heading", 0, 0, 0], ["headingWarm", 0, 0, 50], ["position", 0, 0, 0],
    ["info", 0, 0, 0], ["infoMag", 0, 0, 50], ["infoAccelMag", 100, 0, 50], ["infoGyro", 100, 100, 0], ["infoAll", 100, 100, 50],
    ["again", 100, 100, 0], ["batches", 100, 100, 0]
] as Array<[String, AccelHz, GyroHz, MagnetHz]>;
const WARM_UP_MS = 1500;
const SENSE_MS = 5000;
const WINDOWS_MS = [50, 100];
const NOISE_MS = 5000;
const LIT_MS = 5000;
const SCROLL_MS = 12000;
const RAW_MS = 8000;
const ANIMATION_S = 60.0;
const OVERDUE_MS = 1000;
const ROWS = 97;
const ROW_HEIGHT = 16;
const STILL_AFTER_MS = 250;

var gTest as FingerTest = new FingerTest();

function setTouch(on as Boolean) as Void {
    WatchUi.configureTouchEvents({ :enabled => on });
}

class FingerTest {
    var stage as Number = CIRCLES;
    var part as Number = 0;
    var partAt as Number = -1;
    var sink as Number = 0;
    var loops as Number = 0;
    var loopAt as Number = 0;
    var sumMs as Number = 0;
    var longest as Number = 0;
    var types as Array<Number> = [0, 0, 0];
    var zones as Number = 0;
    var events as Number = 0;
    var travel as Number = 0;
    var lastX as Number = -1;
    var lastY as Number = -1;
    var touchOn as Boolean = true;
    var heard as Boolean = false;
    var heardAt as Number = 0;
    var switchedAt as Number = 0;
    var switches as Number = 0;
    var switchMs as Number = 0;
    var waits as Number = 0;
    var waitMs as Number = 0;
    var waitMax as Number = 0;
    var pressLines as Number = 0;
    var lastEventAt as Number = -1;
    var gaps as Array<Number> = [0, 0, 0, 0, 0, 0];
    var refused as Number = 0;
    var wasSlow as Number = 0;
    var gapN as Array<Number> = [0, 0];
    var gapMs as Array<Number> = [0, 0];
    var error as String = "";

    function initialize() {}

    function here() as FingerPart { return PARTS[part]; }

    function counting(now as Number) as Boolean {
        return stage == CIRCLES && partAt >= 0 && now - partAt >= SETTLE_MS;
    }

    function touch(on as Boolean) as Void {
        if (on == touchOn) { return; }
        var t0 = System.getTimer();
        try {
            var ok = WatchUi.configureTouchEvents({ :enabled => on });
            if (!ok || WatchUi.getTouchEventsConfiguration()[:enabled] != on) { refused++; }
        } catch (e) {
            error = e.getErrorMessage() as String;
        }
        var t1 = System.getTimer();
        touchOn = on;
        heard = false;
        switchedAt = t1;
        if (counting(t0)) { switches++; switchMs += t1 - t0; }
    }

    function lostFinger(now as Number) as Boolean {
        return stage == CIRCLES && partAt >= 0 && here()[1] != ALWAYS_OFF && here()[4] != NO_DELEGATE && now - heardAt > QUIET_MS;
    }

    function beginPart(now as Number) as Void {
        heardAt = now;
        partAt = now;
        loops = 0; loopAt = 0; sumMs = 0; longest = 0;
        types = [0, 0, 0]; zones = 0; events = 0; travel = 0; lastX = -1;
        lastEventAt = -1; gaps = [0, 0, 0, 0, 0, 0]; refused = 0; wasSlow = 0; gapN = [0, 0]; gapMs = [0, 0];
        switches = 0; switchMs = 0; waits = 0; waitMs = 0; waitMax = 0;
        error = "";
        touch(here()[1] != ALWAYS_OFF);
        System.println("#F go " + here()[0]);
    }

    function mean(sum as Number, n as Number) as String {
        return n > 0 ? (sum.toFloat() / n).format("%.1f") : "-";
    }

    function reportPart() as Void {
        System.println("#F " + here()[0] + " n=" + loops + " ms=" + mean(sumMs, loops) + " max=" + longest +
            " ev=" + types[0] + "/" + types[1] + "/" + types[2] + " zones=" + zones + " px=" + travel +
            " sw=" + switches + " swMs=" + switchMs + " heard=" + waits + " after=" + mean(waitMs, waits) + " afterMax=" + waitMax +
            " gaps=" + gaps[0] + "/" + gaps[1] + "/" + gaps[2] + "/" + gaps[3] + "/" + gaps[4] + "/" + gaps[5] + " gap=" + mean(gapMs[0], gapN[0]) + " gapAfterSlow=" + mean(gapMs[1], gapN[1]) + " refused=" + refused +
            (error.equals("") ? "" : " err=" + error));
    }

    function dragged(e as WatchUi.DragEvent) as Void {
        var now = System.getTimer();
        if (stage == PRESSES || stage == RAW) {
            if (e.getType() != WatchUi.DRAG_TYPE_CONTINUE || !heard) { pressed("drag" + e.getType(), e.getCoordinates()); }
            heard = e.getType() == WatchUi.DRAG_TYPE_CONTINUE;
            return;
        }
        if (partAt < 0) { beginPart(now); WatchUi.requestUpdate(); return; }
        var at = e.getCoordinates();
        if (counting(now)) {
            if (lastEventAt >= 0) {
                var i = 0;
                while (now - lastEventAt >= GAP_BELOW_MS[i]) { i++; }
                gaps[i]++;
                if (now - lastEventAt < BACKLOG_GAP_MS) { gapN[wasSlow]++; gapMs[wasSlow] += now - lastEventAt; }
            }
            lastEventAt = now;
            wasSlow = here()[4] == BUSY_HANDLER && events % HANDLER_EVERY == 0 && now - partAt < PART_MS ? 1 : 0;
            while (wasSlow == 1 && System.getTimer() - now < HANDLER_MS) { sink++; }
            types[e.getType() as Number]++;
            events++;
            if (lastX >= 0) { travel += (at[0] - lastX).abs() + (at[1] - lastY).abs(); }
            if (!heard && switches > 0) {
                var wait = now - switchedAt;
                waits++;
                waitMs += wait;
                if (wait > waitMax) { waitMax = wait; }
            }
        }
        lastX = at[0];
        lastY = at[1];
        heard = true;
        heardAt = now;
        if (here()[1] == OFF_IN_EVENT) { touch(false); }
    }

    function pressed(what as String, at as Array<Number>?) as Void {
        if ((stage != PRESSES && stage != RAW) || pressLines >= PRESS_LINES) { return; }
        pressLines++;
        System.println("#P " + (System.getTimer() - partAt) + " " + what + (at == null ? "" : " " + at[0] + "," + at[1]));
    }

    function step(now as Number) as Boolean {
        if (counting(now)) {
            if (loopAt > 0) {
                var gap = now - loopAt;
                loops++;
                sumMs += gap;
                if (gap > longest) { longest = gap; }
            }
            loopAt = now;
        }
        var policy = here()[1];
        if (!touchOn && policy != ALWAYS_OFF && now - switchedAt >= here()[2]) {
            touch(true);
        } else if (touchOn && ((policy == OFF_IN_FRAME && heard) || (policy == BLINK && now - switchedAt > 0))) {
            touch(false);
        }
        if (now - partAt < PART_MS) { return false; }
        reportPart();
        part++;
        if (part < PARTS.size()) {
            beginPart(now);
        } else {
            part = 0;
            touch(true);
            stage = PRESSES;
            partAt = now;
            System.println("#F presses");
        }
        buzz();
        return true;
    }

    // A frame between two events would count as a gap between them.
    function work() as Void {
        lastEventAt = -1;
        var s = sink;
        for (var i = 0; i < WORK; i++) { s = (s * 31 + i) % 65521; }
        sink = s;
    }
}

function buzz() as Void {
    if (gTest.stage == CIRCLES) { return; }
    if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(60, 200)]); }
}

function drawProgress(dc as Graphics.Dc, share as Float) as Void {
    var w = dc.getWidth(), h = dc.getHeight();
    dc.setColor(Graphics.COLOR_GREEN, Graphics.COLOR_TRANSPARENT);
    dc.setPenWidth(8);
    if (share > 0.01) { dc.drawArc(w / 2, h / 2, w / 2 - 6, Graphics.ARC_CLOCKWISE, 90, 90 - (share * 360).toNumber()); }
    dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
    dc.drawText(w / 2, h / 5, Graphics.FONT_XTINY, gTest.lostFinger(System.getTimer()) ? TOUCH_AGAIN : SAY[gTest.stage], Graphics.TEXT_JUSTIFY_CENTER);
}

class FingerApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function onStop(state as Dictionary?) as Void { try { setTouch(true); } catch (e) {} }
    function getInitialView() {
        System.println("#F begin t=" + System.getTimer());
        return [new FingerView(false), new FingerInput()];
    }
}

class FingerView extends WatchUi.View {
    var locX as Number = 0;
    var mRaw as Boolean = false;
    private var mZones as Boolean;
    private var mTimer as Timer.Timer?;
    private var mSense as Sense?;
    private var mMic as Mic?;
    private var mLitAt as Number = 0;

    function initialize(zones as Boolean) {
        View.initialize();
        mZones = zones;
    }

    function onLayout(dc as Graphics.Dc) as Void {
        if (!mZones) { return; }
        var w = dc.getWidth(), h = dc.getHeight();
        var each = w / ZONES_ACROSS;
        var zones = [] as Array<WatchUi.Drawable>;
        for (var i = 0; i < ZONES_ACROSS; i++) {
            zones.add(new WatchUi.Selectable({
                :identifier => i, :locX => i * each, :locY => h / 2, :width => each, :height => h / 2,
                :stateDefault => Graphics.COLOR_BLACK, :stateHighlighted => Graphics.COLOR_DK_BLUE,
                :stateSelected => Graphics.COLOR_DK_GREEN, :stateDisabled => Graphics.COLOR_BLACK
            }));
        }
        setLayout(zones);
    }

    function onShow() as Void {
        var t = new Timer.Timer();
        t.start(method(:tick), TICK_MS, true);
        mTimer = t;
        if (gTest.stage == SCROLL) { beginRaw(); }
        if (gTest.stage == CIRCLES && gTest.partAt >= 0 && gTest.here()[3] == FROM_ANIMATION) {
            WatchUi.animate(self, :locX, WatchUi.ANIM_TYPE_LINEAR, 0, 1000, ANIMATION_S, null);
        }
    }

    private function beginRaw() as Void {
        gTest.stage = RAW;
        gTest.partAt = System.getTimer();
        gTest.pressLines = 0;
        System.println("#F raw");
        buzz();
    }

    private function finish() as Void {
        gTest.stage = DONE;
        System.println("#F done");
        buzz();
        WatchUi.requestUpdate();
    }

    private function startScroll() as Void {
        gTest.stage = SCROLL;
        gTest.partAt = System.getTimer();
        if (!(WatchUi has :CustomMenu)) { beginRaw(); return; }
        var rows = new WatchUi.CustomMenu(ROW_HEIGHT, Graphics.COLOR_BLACK, { :focus => ROWS / 2, :foreground => new ScrollFront(), :dividerType => null, :theme => null });
        for (var i = 0; i < ROWS; i++) { rows.addItem(new ScrollRow(i)); }
        WatchUi.pushView(rows, new WatchUi.Menu2InputDelegate(), WatchUi.SLIDE_IMMEDIATE);
    }

    function onHide() as Void {
        var t = mTimer;
        if (t != null) { t.stop(); }
        mTimer = null;
        WatchUi.cancelAllAnimations();
    }

    function tick() as Void {
        var test = gTest;
        var now = System.getTimer();
        if (test.stage >= NOISE && test.stage < DONE && now - mLitAt >= LIT_MS) {
            mLitAt = now;
            try { Attention.backlight(true); } catch (e) {}
        }
        if (test.stage == PRESSES && now - test.partAt >= PRESS_MS) {
            test.stage = NOISE;
            test.partAt = now;
            System.println("#F noise");
            buzz();
            mMic = new Mic();
            WatchUi.requestUpdate();
        } else if (test.stage == CIRCLES && test.partAt >= 0 && test.here()[3] != FROM_UPDATE) {
            if (test.here()[3] == FROM_TIMER) { WatchUi.requestUpdate(); return; }
            if (test.here()[3] == FROM_ANIMATION) {
                if (now - test.partAt > PART_MS + OVERDUE_MS) { WatchUi.requestUpdate(); }
                return;
            }
            test.work();
            if (test.step(now)) { change(); }
        } else if (test.stage == RAW && !mRaw) {
            change();
        } else if (test.stage == RAW && now - test.partAt >= RAW_MS) {
            finish();
        } else if (test.stage == PRESSES || test.stage == RAW || test.partAt < 0) {
            WatchUi.requestUpdate();
        }
    }

    function change() as Void {
        var test = gTest;
        if (test.stage == RAW) {
            var raw = new FingerView(false);
            raw.mRaw = true;
            WatchUi.switchToView(raw, new RawInput(), WatchUi.SLIDE_IMMEDIATE);
            return;
        }
        var kind = test.stage == PRESSES ? ZONES : test.stage == CIRCLES ? test.here()[4] : PLAIN;
        WatchUi.switchToView(new FingerView(kind == ZONES), kind == NO_DELEGATE ? null : new FingerInput(), WatchUi.SLIDE_IMMEDIATE);
    }

    private function share(now as Number) as Float {
        var test = gTest;
        return test.stage == DONE ? 1.0 : test.partAt < 0 ? 0.0 :
            test.stage == RAW ? (now - test.partAt).toFloat() / RAW_MS :
            test.stage == SCROLL ? (now - test.partAt).toFloat() / SCROLL_MS :
            test.stage == CIRCLES ? (test.part * PART_MS + now - test.partAt).toFloat() / (PARTS.size() * PART_MS) :
            test.stage == PRESSES ? (now - test.partAt).toFloat() / PRESS_MS :
            test.stage == NOISE ? (now - test.partAt).toFloat() / (WINDOWS_MS.size() * NOISE_MS) : (mSense as Sense).share(now);
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var test = gTest;
        var now = System.getTimer();
        var w = dc.getWidth(), h = dc.getHeight();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        if (mZones) { View.onUpdate(dc); }
        if (test.stage == CIRCLES && test.partAt >= 0) {
            test.work();
        }
        var sense = mSense;
        if (test.stage == WRIST && sense != null && sense.step(now)) {
            buzz();
            startScroll();
            return;
        } else if (test.stage == NOISE && mMic != null && (mMic as Mic).step(now)) {
            test.stage = WRIST;
            System.println("#F wrist");
            sense = new Sense();
            mSense = sense;
            buzz();
        }
        drawProgress(dc, share(now));
        if (test.stage == CIRCLES) {
            dc.setColor(Graphics.COLOR_DK_GRAY, Graphics.COLOR_TRANSPARENT);
            dc.drawCircle(w / 2, h * 2 / 3, h / 6);
        }
        if (test.stage == CIRCLES && test.partAt >= 0 && test.here()[3] != NO_REDRAW) {
            if (test.step(now)) { change(); } else if (test.here()[3] == FROM_UPDATE) { WatchUi.requestUpdate(); }
        } else if (test.stage == WRIST || test.stage == NOISE) {
            WatchUi.requestUpdate();
        }
    }
}

class FingerInput extends WatchUi.InputDelegate {
    function initialize() { InputDelegate.initialize(); }
    function onDrag(e as WatchUi.DragEvent) as Boolean { gTest.dragged(e); return true; }
    function onTap(e as WatchUi.ClickEvent) as Boolean { gTest.pressed("tap", e.getCoordinates()); return true; }
    function onHold(e as WatchUi.ClickEvent) as Boolean { gTest.pressed("hold", e.getCoordinates()); return true; }
    function onRelease(e as WatchUi.ClickEvent) as Boolean { gTest.pressed("release", e.getCoordinates()); return true; }
    function onKeyPressed(e as WatchUi.KeyEvent) as Boolean { gTest.pressed("down" + e.getKey(), null); return false; }
    function onKeyReleased(e as WatchUi.KeyEvent) as Boolean { gTest.pressed("up" + e.getKey(), null); return false; }
    function onSwipe(e as WatchUi.SwipeEvent) as Boolean { gTest.pressed("swipe" + e.getDirection(), null); return true; }
    function onSelectable(e as WatchUi.SelectableEvent) as Boolean {
        var zone = e.getInstance();
        var state = zone.getState();
        if (gTest.counting(System.getTimer())) { gTest.zones++; }
        gTest.pressed("zone" + zone.identifier + (state == :stateHighlighted ? " lit" : state == :stateSelected ? " chosen" : state == :stateDefault ? " plain" : " other"), null);
        return true;
    }
}

class Sense {
    private var mWay as Number = -1;
    private var mAt as Number = 0;
    private var mFrames as Number = 0;
    private var mReads as Number = 0;
    private var mReadMs as Number = 0;
    private var mNew as Number = 0;
    private var mNewAt as Number = 0;
    private var mStale as Number = 0;
    private var mLast as String = "";
    private var mCalls as Number = 0;
    private var mSamples as Number = 0;
    private var mStamps as String = "";
    private var mAgain as Number = 0;
    private var mError as String = "";

    function initialize() { next(System.getTimer()); }

    function share(now as Number) as Float {
        return (mWay * SENSE_MS + now - mAt).toFloat() / (SENSES.size() * SENSE_MS);
    }

    function onData(data as Sensor.SensorData) as Void {
        mCalls++;
        var a = data.accelerometerData;
        var g = data.gyroscopeData;
        var x = g != null ? g.x : a != null ? a.x : null;
        if (x != null) { mSamples += x.size(); }
        if (a != null && a has :timestamp && mCalls <= 3) {
            var stamps = a.timestamp;
            if (stamps != null && stamps.size() > 0) {
                mStamps += " " + (System.getTimer() - mAt) + ":" + stamps[0] + ".." + stamps[stamps.size() - 1];
            }
        }
    }

    private function listen() as Void {
        var way = SENSES[mWay];
        if (way[1] + way[2] + way[3] == 0) { return; }
        var options = { :period => 1 };
        if (way[1] > 0) { options[:accelerometer] = { :enabled => true, :sampleRate => way[1], :includeTimestamps => true }; }
        if (way[2] > 0) { options[:gyroscope] = { :enabled => true, :sampleRate => way[2], :includeTimestamps => true }; }
        if (way[3] > 0) { options[:magnetometer] = { :enabled => true, :sampleRate => way[3] }; }
        if (way[0].equals("batches")) { options[:synchronous] = true; }
        try {
            Sensor.registerSensorDataListener(method(:onData), options as Dictionary);
        } catch (e) {
            mError = e.getErrorMessage() as String;
        }
    }

    private function stopListening() as Void {
        try { Sensor.unregisterSensorDataListener(); } catch (e) {}
    }

    private function next(now as Number) as Void {
        stopListening();
        mWay++;
        mAt = now;
        mFrames = 0; mReads = 0; mReadMs = 0; mNew = 0; mNewAt = now; mStale = 0; mLast = "";
        mCalls = 0; mSamples = 0; mStamps = ""; mAgain = now; mError = "";
        if (mWay < SENSES.size()) { listen(); }
    }

    private function read(name as String) as Object? {
        if (name.find("info") == 0) {
            var info = Sensor.getInfo();
            return [info.accel, info.mag];
        }
        if (name.find("heading") == 0) {
            var now = Activity.getActivityInfo();
            return now == null ? null : [now.currentHeading, now.track];
        }
        return name.equals("position") ? Position.getInfo().heading : null;
    }

    function step(now as Number) as Boolean {
        var name = SENSES[mWay][0];
        var t0 = System.getTimer();
        var got = read(name);
        var t1 = System.getTimer();
        if (now - mAt >= WARM_UP_MS) {
            mFrames++;
            if (got != null) {
                mReads++;
                mReadMs += t1 - t0;
                var text = got.toString();
                if (!text.equals(mLast)) {
                    if (mNew > 0 && now - mNewAt > mStale) { mStale = now - mNewAt; }
                    mNew++;
                    mNewAt = now;
                    mLast = text;
                }
            }
        }
        if (name.equals("again") && now - mAgain >= 150) {
            mAgain = now;
            stopListening();
            listen();
        }
        if (now - mAt < SENSE_MS) { return false; }
        System.println("#W " + name + " reads=" + mReads + " ms=" + gTest.mean(mReadMs, mReads) + " new=" + mNew + " stale=" + mStale +
            " frame=" + gTest.mean(SENSE_MS - WARM_UP_MS, mFrames) + " last=" + mLast + " calls=" + mCalls + " samples=" + mSamples +
            (mStamps.equals("") ? "" : " stamps" + mStamps) + (mError.equals("") ? "" : " err=" + mError));
        next(now);
        return mWay >= SENSES.size();
    }
}

// Keeps only how loud each window was, never the sound.
class Mic {
    private const HZ = 8000;
    private const HEADER = 44;
    private var mWindow as Number = -1;
    private var mAt as Number = 0;
    private var mGot as Number = 0;
    private var mFirst as Number = 0;
    private var mLast as Number = 0;
    private var mWorst as Number = 0;
    private var mReadMs as Number = 0;
    private var mQuiet as Number = 0;
    private var mLoud as Number = 0;
    private var mFrames as Number = 0;
    private var mError as String = "";

    function initialize() { next(System.getTimer()); }

    private function next(now as Number) as Void {
        mWindow++;
        mAt = now;
        mGot = 0; mFirst = 0; mLast = now; mWorst = 0; mReadMs = 0; mQuiet = 99999; mLoud = 0; mFrames = 0; mError = "";
        if (mWindow >= WINDOWS_MS.size()) { return; }
        try {
            Audio.Capture.initializeAudioCapture(self, {
                :format => { :containerFormat => Audio.CONTAINER_WAV, :codec => Audio.CODEC_LPCM, :frequency => Audio.FREQ_8_KHZ, :channels => Audio.CHANNEL_MONO },
                :windowSize => HEADER + 2 * HZ * WINDOWS_MS[mWindow] / 1000,
                :windowFilledBehavior => Audio.Capture.WINDOW_FILLED_CONTINUE
            });
            Audio.Capture.start();
        } catch (e) {
            mError = e.getErrorMessage() as String;
        }
    }

    function onData(sound as ByteArray) as Void {
        var now = System.getTimer();
        if (mGot == 0) { mFirst = now - mAt; } else if (now - mLast > mWorst) { mWorst = now - mLast; }
        mLast = now;
        mGot++;
        var sum = 0, n = 0;
        for (var i = HEADER; i + 1 < sound.size(); i += 32) {
            sum += (sound.decodeNumber(Lang.NUMBER_FORMAT_SINT16, { :offset => i, :endianness => Lang.ENDIAN_LITTLE }) as Number).abs();
            n++;
        }
        if (n > 0) {
            var level = sum / n;
            if (level < mQuiet) { mQuiet = level; }
            if (level > mLoud) { mLoud = level; }
        }
        mReadMs += System.getTimer() - now;
    }

    function onError(error as Audio.Capture.Error) as Void { mError = "error " + error; }
    function onComplete() as Void {}

    function step(now as Number) as Boolean {
        mFrames++;
        if (now - mAt < NOISE_MS) { return false; }
        try { Audio.Capture.stop(); } catch (e) {}
        System.println("#M window=" + WINDOWS_MS[mWindow] + " got=" + mGot + " first=" + mFirst + " worst=" + mWorst +
            " readMs=" + gTest.mean(mReadMs, mGot) + " quiet=" + mQuiet + " loud=" + mLoud +
            " frame=" + gTest.mean(now - mAt, mFrames) + (mError.equals("") ? "" : " err=" + mError));
        next(now);
        return mWindow >= WINDOWS_MS.size();
    }
}

var gFocus as Number = -1;
var gTopRow as Number = ROWS;
var gEndRow as Number = -1;

// A row of a native menu that nobody sees: which rows the watch draws says
// how far the finger has scrolled, without a drag event.
class ScrollRow extends WatchUi.CustomMenuItem {
    private var mRow as Number;
    function initialize(row as Number) {
        CustomMenuItem.initialize(row, {});
        mRow = row;
    }
    function draw(dc as Graphics.Dc) as Void {
        if (isFocused()) { gFocus = mRow; }
        if (mRow < gTopRow) { gTopRow = mRow; }
        if (mRow > gEndRow) { gEndRow = mRow; }
    }
}

class ScrollFront extends WatchUi.Drawable {
    private var mFrames as Array<Number> = [0, 0];
    private var mMs as Array<Number> = [0, 0];
    private var mLastAt as Number = 0;
    private var mMovedAt as Number = 0;
    private var mSeen as Array<Number> = [-1, -1, -1];
    private var mChanges as Array<Number> = [0, 0, 0];
    private var mOver as Boolean = false;

    function initialize() { Drawable.initialize({}); }

    function draw(dc as Graphics.Dc) as Void {
        var now = System.getTimer();
        var rows = [gFocus, gTopRow, gEndRow];
        for (var i = 0; i < 3; i++) {
            if (rows[i] != mSeen[i]) { mChanges[i]++; mMovedAt = now; }
        }
        mSeen = rows;
        gTopRow = ROWS;
        gEndRow = -1;
        var moving = now - mMovedAt < STILL_AFTER_MS ? 1 : 0;
        if (mLastAt > 0) { mFrames[moving]++; mMs[moving] += now - mLastAt; }
        mLastAt = now;
        dc.clearClip();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        gTest.work();
        var spent = now - gTest.partAt;
        drawProgress(dc, spent.toFloat() / SCROLL_MS);
        if (spent < SCROLL_MS) { WatchUi.requestUpdate(); return; }
        if (mOver) { return; }
        mOver = true;
        System.println("#N still n=" + mFrames[0] + " ms=" + gTest.mean(mMs[0], mFrames[0]) + " moving n=" + mFrames[1] + " ms=" + gTest.mean(mMs[1], mFrames[1]) +
            " focus=" + mChanges[0] + " top=" + mChanges[1] + " end=" + mChanges[2] + " last=" + mSeen[0] + "/" + mSeen[1] + "/" + mSeen[2]);
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
    }
}

// Garmin says not to override handleEvent. It is the one place that could
// show a touch-down the watch sends and InputDelegate drops.
class RawInput extends FingerInput {
    function initialize() { FingerInput.initialize(); }
    function handleEvent(e as WatchUi.InputEvent) as Boolean {
        if (!(e.event instanceof WatchUi.DragEvent)) {
            gTest.pressed("raw symbol=" + e.symbol + " behavior=" + e.behavior + " event=" + (e.event != null), null);
        }
        return FingerInput.handleEvent(e);
    }
}
