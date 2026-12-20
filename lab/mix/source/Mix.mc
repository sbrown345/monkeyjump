import Toybox.Application;
import Toybox.Audio;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// MJ Mix: does the watch's own music player keep playing while an app plays
// effects through Audio.Output? Start a track in the music player first. The
// app plays an effect every second and asks what the music did; answers are
// buttons (UP, DOWN, START). Lines start "#M".
const EFFECT_EVERY_MS = 1000;
const QUESTIONS = [
    ["While the beeps play,", "the music: UP keeps playing", "DOWN stopped  START quieter"],
    ["Beeps stopped. Music:", "UP plays again  DOWN still", "stopped  START never stopped"],
];
const ASK_AFTER_MS = [8000, 4000];

class MixApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function onStart(state) { System.println("#M start t=" + System.getTimer()); }
    function onStop(state) { System.println("#M stop t=" + System.getTimer()); }
    function getInitialView() {
        var v = new MixView();
        return [v, new MixDelegate(v)];
    }
}

class MixView extends WatchUi.View {
    var mSfx;
    var mTm;
    var mPlays = 0;
    var mStep = 0;
    var mStepAt = 0;
    var mAsking = false;
    var mDone = false;

    function initialize() {
        View.initialize();
        mSfx = Application.loadResource(Rez.Audios.Sfx);
        Audio.Output.registerStateChangeHandler(method(:onState));
    }

    function onState(state as Audio.Output.PlaybackState) as Void { System.println("#M state t=" + System.getTimer() + " s=" + state); }

    function onShow() as Void {
        if (mTm != null) { return; }
        mStepAt = System.getTimer();
        mTm = new Timer.Timer();
        mTm.start(method(:tick), EFFECT_EVERY_MS, true);
    }

    function tick() as Void {
        if (mStep == 0) {
            var t0 = System.getTimer();
            Audio.Output.play(mSfx, 0);
            mPlays++;
            System.println("#M play n=" + mPlays + " ms=" + (System.getTimer() - t0));
        }
        if (!mDone && !mAsking && System.getTimer() - mStepAt > ASK_AFTER_MS[mStep]) { mAsking = true; }
        WatchUi.requestUpdate();
    }

    function answer(a as Number) as Void {
        if (!mAsking) { return; }
        System.println("#M q=" + mStep + " a=" + a);
        mAsking = false;
        mStep++;
        mStepAt = System.getTimer();
        if (mStep == 1) { Audio.Output.stop(); }
        if (mStep >= QUESTIONS.size()) { mDone = true; }
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var cx = dc.getWidth() / 2;
        dc.drawText(cx, 70, Graphics.FONT_SMALL, "MJ Mix", Graphics.TEXT_JUSTIFY_CENTER);
        if (mDone) {
            dc.drawText(cx, 170, Graphics.FONT_SMALL, "Thanks. Press BACK:", Graphics.TEXT_JUSTIFY_CENTER);
            dc.drawText(cx, 210, Graphics.FONT_SMALL, "does the music", Graphics.TEXT_JUSTIFY_CENTER);
            dc.drawText(cx, 250, Graphics.FONT_SMALL, "come back after?", Graphics.TEXT_JUSTIFY_CENTER);
            return;
        }
        dc.drawText(cx, 120, Graphics.FONT_XTINY, mStep == 0 ? "a beep every second: " + mPlays : "beeps stopped", Graphics.TEXT_JUSTIFY_CENTER);
        if (!mAsking) {
            dc.drawText(cx, 200, Graphics.FONT_SMALL, "listen...", Graphics.TEXT_JUSTIFY_CENTER);
            return;
        }
        for (var i = 0; i < 3; i++) {
            dc.drawText(cx, 170 + i * 40, Graphics.FONT_XTINY, QUESTIONS[mStep][i], Graphics.TEXT_JUSTIFY_CENTER);
        }
    }
}

class MixDelegate extends WatchUi.BehaviorDelegate {
    var mView;
    function initialize(v) { BehaviorDelegate.initialize(); mView = v; }
    function onPreviousPage() as Boolean { mView.answer(1); return true; }
    function onNextPage() as Boolean { mView.answer(2); return true; }
    function onSelect() as Boolean { mView.answer(3); return true; }
}
