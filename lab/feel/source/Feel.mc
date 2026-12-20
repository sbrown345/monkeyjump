import Toybox.Activity;
import Toybox.Application;
import Toybox.Attention;
import Toybox.Audio;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

enum Way { PRESS, COMPASS_TEST, COMPASS, BLOW }
const TITLES = ["Hold left or right", "Keep turning, 24 s", "Turn around slowly", "Blow on the watch"] as Array<String>;
const TILES = 4;
const COLUMNS = 19;
const HALF_REACH = 160;
const COMPASS_REACH = 0.175;
const TURN_PX_PER_S = 600.0;
const FULL_BREATH = 6000.0;
const GLIDE_MS = 70.0;
const LOG_MS = 200;
const RATE_MS = 500;
const LIT_MS = 5000;

class FeelApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function onStop(state as Dictionary?) as Void { System.println("#V stop t=" + System.getTimer()); }
    function getInitialView() {
        System.println("#V begin t=" + System.getTimer());
        var view = new FeelView();
        return [view, new FeelInput(view)];
    }
}

class FeelView extends WatchUi.View {
    private var mPage as Way = PRESS;
    private var mTiles as Array<WatchUi.BitmapResource> = [];
    private var mColumns as Array<WatchUi.Selectable> = [];
    private var mW as Number = System.getDeviceSettings().screenWidth;
    private var mH as Number = System.getDeviceSettings().screenHeight;
    private var mScroll as Float = 0.0;
    private var mTarget as Float = 0.0;
    private var mSpot as Float = 0.0;
    private var mHeading as Float?;
    private var mCentre as Float?;
    private var mNote as String = "";
    private var mFinger as Boolean = false;
    private var mEvents as Number = 0;
    private var mLastAt as Number = 0;
    private var mStats as Array<Number> = [0, 0, 0, 0, 0, 0];
    private var mRateAt as Number = 0;
    private var mRateFrames as Number = 0;
    private var mRate as String = "";
    private var mLoggedAt as Number = 0;
    private var mLitAt as Number = -LIT_MS;
    private var mBreath as Breath = new Breath();
    private var mTest as CompassTest?;

    function initialize() {
        View.initialize();
        var each = mW / COLUMNS;
        for (var i = 0; i < COLUMNS; i++) {
            mColumns.add(new WatchUi.Selectable({ :identifier => i, :locX => (mW - COLUMNS * each) / 2 + i * each, :locY => mH / 4, :width => each, :height => mH - mH / 4 }));
        }
    }

    function onLayout(dc as Graphics.Dc) as Void {
        mTiles = [
            WatchUi.loadResource(Rez.Drawables.North), WatchUi.loadResource(Rez.Drawables.East),
            WatchUi.loadResource(Rez.Drawables.South), WatchUi.loadResource(Rez.Drawables.West)
        ] as Array<WatchUi.BitmapResource>;
        setLayout(mColumns as Array<WatchUi.Drawable>);
    }

    function onShow() as Void { mLastAt = 0; WatchUi.requestUpdate(); }
    function onHide() as Void { report(); quiet(); }

    private function quiet() as Void {
        mBreath.stop();
        var test = mTest;
        if (test != null) { test.stop(); }
        mTest = null;
    }

    function turn(by as Number) as Void {
        report();
        quiet();
        mPage = (((mPage as Number) + by + TITLES.size()) % TITLES.size()) as Way;
        mSpot = 0.0; mTarget = 0.0; mHeading = null; mCentre = null; mNote = ""; mFinger = false; mEvents = 0; mLastAt = 0; mRate = ""; mRateAt = 0;
        setLayout((mPage == PRESS ? mColumns : []) as Array<WatchUi.Drawable>);
        if (mPage == BLOW) { mBreath.start(); }
        if (mPage == COMPASS_TEST) { mTest = new CompassTest(); }
        System.println("#V go " + mPage + " " + TITLES[mPage]);
        WatchUi.requestUpdate();
    }

    private function report() as Void {
        var s = mStats;
        System.println("#V " + mPage + " still n=" + s[0] + " ms=" + mean(s[1], s[0]) + " max=" + s[2] + " finger n=" + s[3] + " ms=" + mean(s[4], s[3]) + " max=" + s[5]);
        mStats = [0, 0, 0, 0, 0, 0];
    }

    private function mean(sum as Number, n as Number) as String { return n > 0 ? (sum.toFloat() / n).format("%.1f") : "-"; }

    function dragged() as Void { mEvents++; }

    function landed(column as Number) as Void {
        mFinger = true;
        mTarget = (column - COLUMNS / 2).toFloat() / (COLUMNS / 2);
        System.println("#V land " + column + " t=" + System.getTimer());
    }

    function lifted() as Void { mFinger = false; mTarget = 0.0; }

    function settle() as Void { mCentre = null; }

    private function read(now as Number, ms as Number) as Void {
        var log = now - mLoggedAt >= LOG_MS;
        if (log) { mLoggedAt = now; }
        var ease = ms / (GLIDE_MS + ms);
        if (mPage == PRESS) {
            mSpot += (mTarget - mSpot) * ease;
            mScroll += mSpot * TURN_PX_PER_S * ms / 1000;
        } else if (mPage == BLOW) {
            mSpot += (mBreath.level / FULL_BREATH * 2 - 1 - mSpot) * ease;
            mNote = mBreath.error.equals("") ? mBreath.level.toString() : mBreath.error;
            if (log) { System.println("#B " + now + " " + mNote); }
        } else {
            var info = Activity.getActivityInfo();
            var reading = info == null ? null : info.currentHeading;
            var test = mTest;
            if (test != null) {
                test.step(now, reading);
                mNote = test.note();
            }
            if (log && test == null) { System.println("#H " + now + " " + (reading == null ? "null" : reading.format("%.3f"))); }
            if (reading == null) { mNote = "no compass"; return; }
            var heading = mHeading;
            heading = heading == null ? reading : heading + wrapped(reading - heading) * ease;
            mHeading = heading;
            var centre = mCentre;
            if (centre == null) { centre = heading; mCentre = heading; }
            mSpot = wrapped(heading - centre) / COMPASS_REACH;
            mScroll = heading / (2 * Math.PI).toFloat() * TILES * mW;
        }
    }

    private function wrapped(angle as Float) as Float {
        var a = angle;
        while (a > Math.PI) { a -= 2 * Math.PI; }
        while (a < -Math.PI) { a += 2 * Math.PI; }
        return a.toFloat();
    }

    private function count(now as Number) as Number {
        var ms = mLastAt > 0 ? now - mLastAt : 0;
        if (mLastAt > 0) {
            var at = mEvents > 0 ? 3 : 0;
            mStats[at]++;
            mStats[at + 1] += ms;
            if (ms > mStats[at + 2]) { mStats[at + 2] = ms; }
        }
        mEvents = 0;
        mLastAt = now;
        mRateFrames++;
        if (mRateAt == 0) { mRateAt = now; mRateFrames = 0; }
        else if (now - mRateAt >= RATE_MS) {
            mRate = (mRateFrames * 1000 / (now - mRateAt)) + " fps";
            mRateAt = now;
            mRateFrames = 0;
        }
        return ms;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var now = System.getTimer();
        var ms = count(now);
        if (now - mLitAt >= LIT_MS) {
            mLitAt = now;
            try { Attention.backlight(true); } catch (e) {}
        }
        read(now, ms);
        var c = mW / 2;
        panorama(dc);
        var font = Graphics.FONT_XTINY;
        var line = dc.getFontHeight(font);
        var top = mH / 14;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, top, mW, 3 * line + 48);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(c, top, font, ((mPage as Number) + 1) + " of " + TITLES.size(), Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(c, top + line, font, TITLES[mPage], Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(c, top + 2 * line, font, mRate + (mNote.equals("") ? "" : "   " + mNote), Graphics.TEXT_JUSTIFY_CENTER);
        var y = top + 3 * line + 22;
        var spot = mSpot < -1 ? -1.0 : mSpot > 1 ? 1.0 : mSpot;
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(c - 1, y - 20, 3, 40);
        dc.setColor(mFinger ? Graphics.COLOR_GREEN : Graphics.COLOR_ORANGE, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(c + (spot * HALF_REACH).toNumber(), y, 18);
        var test = mTest;
        if (test != null) { test.work(); }
        WatchUi.requestUpdate();
    }

    private function panorama(dc as Graphics.Dc) as Void {
        var around = TILES * mW;
        var x = Math.floor(mScroll).toNumber() % around;
        if (x < 0) { x += around; }
        var tile = x / mW;
        var left = tile * mW - x;
        dc.drawBitmap(left, 0, mTiles[tile]);
        if (left < 0) { dc.drawBitmap(left + mW, 0, mTiles[(tile + 1) % TILES]); }
    }
}

class CompassTest {
    private const PARTS = ["busy + music", "busy", "music", "idle"] as Array<String>;
    private const PART_MS = 6000;
    private const BUSY_MS = 30;
    private var mPart as Number = -1;
    private var mAt as Number = 0;
    private var mReads as Number = 0;
    private var mNew as Number = 0;
    private var mFirst as Number = -1;
    private var mLast as Float?;
    private var mMusic as Audio.AudioResource?;
    private var mFrozen as String = "";
    private var mError as String = "";
    private var mSink as Number = 0;

    function initialize() { next(); }

    function note() as String {
        if (mPart < PARTS.size()) { return PARTS[mPart]; }
        return mFrozen.equals("") ? "never froze" : "froze:" + mFrozen;
    }

    function step(now as Number, reading as Float?) as Void {
        if (mPart >= PARTS.size()) { return; }
        mReads++;
        if (reading != null) {
            if (mLast != null && mLast != reading) {
                mNew++;
                if (mFirst < 0) { mFirst = now - mAt; }
            }
            mLast = reading;
        }
        if (now - mAt >= PART_MS) { report(); next(); }
    }

    function work() as Void {
        if (mPart > 1) { return; }
        var end = System.getTimer() + BUSY_MS;
        while (System.getTimer() < end) { mSink++; }
    }

    function stop() as Void {
        if (mPart < PARTS.size()) { report(); }
        mPart = PARTS.size();
        silence();
    }

    private function report() as Void {
        if (mNew < 8) { mFrozen += " " + (mPart + 1); }
        var last = mLast;
        System.println("#C " + PARTS[mPart] + " ms=" + (System.getTimer() - mAt) + " new=" + mNew + "/" + mReads + " first=" + mFirst +
            " last=" + (last == null ? "null" : last.format("%.3f")) + (mError.equals("") ? "" : " err=" + mError));
    }

    private function next() as Void {
        silence();
        mPart++;
        mReads = 0; mNew = 0; mFirst = -1; mError = "";
        if (mPart == 0 || mPart == 2) {
            try {
                var music = mMusic;
                if (music == null) {
                    music = Application.loadResource(Rez.Audios.Music) as Audio.AudioResource;
                    mMusic = music;
                }
                Audio.Output.play(music, 0);
            } catch (e) { mError = e.getErrorMessage() as String; }
        }
        mAt = System.getTimer();
    }

    private function silence() as Void { try { Audio.Output.stop(); } catch (e) {} }
}

class FeelInput extends WatchUi.InputDelegate {
    private var mView as FeelView;
    function initialize(view as FeelView) { InputDelegate.initialize(); mView = view; }
    private function log(what as String) as Void { System.println("#V " + what + " t=" + System.getTimer()); }
    function onKeyPressed(e as WatchUi.KeyEvent) as Boolean {
        var key = e.getKey();
        log("key " + key);
        if (key == WatchUi.KEY_ENTER || key == WatchUi.KEY_DOWN) { mView.turn(1); return true; }
        if (key == WatchUi.KEY_UP) { mView.turn(-1); return true; }
        return false;
    }
    function onDrag(e as WatchUi.DragEvent) as Boolean {
        if (e.getType() != WatchUi.DRAG_TYPE_CONTINUE) { log("drag " + e.getType() + " " + e.getCoordinates()); }
        mView.dragged();
        return true;
    }
    function onTap(e as WatchUi.ClickEvent) as Boolean { mView.settle(); return true; }
    function onRelease(e as WatchUi.ClickEvent) as Boolean { mView.settle(); return true; }
    function onSwipe(e as WatchUi.SwipeEvent) as Boolean { log("swipe " + e.getDirection()); return true; }
    function onSelectable(e as WatchUi.SelectableEvent) as Boolean {
        var column = e.getInstance();
        if (column.getState() == :stateHighlighted) { mView.landed(column.identifier as Number); }
        else if (column.getState() == :stateDefault) { mView.lifted(); }
        return true;
    }
}

// Keeps only how loud each window was, never the sound.
class Breath {
    private const HEADER = 44;
    private const WINDOW_SAMPLES = 400;
    var level as Number = 0;
    var error as String = "";
    private var mOn as Boolean = false;

    function initialize() {}

    function start() as Void {
        error = "";
        try {
            Audio.Capture.initializeAudioCapture(self, {
                :format => { :containerFormat => Audio.CONTAINER_WAV, :codec => Audio.CODEC_LPCM, :frequency => Audio.FREQ_8_KHZ, :channels => Audio.CHANNEL_MONO },
                :windowSize => HEADER + 2 * WINDOW_SAMPLES,
                :windowFilledBehavior => Audio.Capture.WINDOW_FILLED_CONTINUE
            });
            Audio.Capture.start();
            mOn = true;
        } catch (e) { error = e.getErrorMessage() as String; }
    }

    function stop() as Void {
        if (!mOn) { return; }
        mOn = false;
        level = 0;
        try { Audio.Capture.stop(); } catch (e) {}
    }

    function onData(sound as ByteArray) as Void {
        var sum = 0, n = 0;
        for (var i = HEADER; i + 1 < sound.size(); i += 32) {
            sum += (sound.decodeNumber(Lang.NUMBER_FORMAT_SINT16, { :offset => i, :endianness => Lang.ENDIAN_LITTLE }) as Number).abs();
            n++;
        }
        if (n > 0) { level = sum / n; }
    }

    function onError(e as Audio.Capture.Error) as Void { error = "error " + e; }
    function onComplete() as Void {}
}
