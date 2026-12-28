import Toybox.Application;
import Toybox.Attention;
import Toybox.Audio;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

class SoundApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new SoundView()]; }
}

// A 0.3 s 440 Hz clip at 500 ms, a 1 kHz tone at 1500 ms, a redraw every 100 ms.
class SoundView extends WatchUi.View {
    var mTick = 0;
    var mTimer = new Timer.Timer();
    function initialize() { View.initialize(); }
    function onShow() { mTimer.start(method(:tick), 100, true); }
    function tick() as Void {
        mTick++;
        if (mTick == 5) { Audio.Output.play(Application.loadResource(Rez.Audios.Hum), 0); }
        if (mTick == 15) { Attention.playTone({ :toneProfile => [new Attention.ToneProfile(1000, 200)] }); }
        WatchUi.requestUpdate();
    }
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(233, 200, Graphics.FONT_MEDIUM, "tick " + mTick, Graphics.TEXT_JUSTIFY_CENTER);
    }
    var mClip = null;
    function playHum(again as Boolean) as Number {
        if (mClip == null || !again) { mClip = Application.loadResource(Rez.Audios.Hum); }
        Audio.Output.play(mClip, 0);
        return Audio.Output.getState();
    }
    function knowsItsId() as Boolean { return (Application.loadResource(Rez.Audios.Hum) as Audio.AudioResource).getId() == Rez.Audios.Hum; }
    function formats() as String { return (Application.loadResource(Rez.Audios.Hum) as Audio.AudioResource).getFormat() + " " + (Application.loadResource(Rez.Audios.OpusA) as Audio.AudioResource).getFormat(); }
    var mStops = 0;
    function listen() as Void { Audio.Output.registerStateChangeHandler(method(:onState)); }
    function onState(state as Audio.Output.PlaybackState) as Void {
        if (state == Audio.Output.PLAYBACK_STOPPED) { mStops++; }
    }
    function work(ms as Number) as Void {
        var from = System.getTimer();
        while (System.getTimer() - from < ms) {}
    }
    function position() as Number { return Audio.Output.getPosition(); }
    function silence() as Void { Audio.Output.stop(); }
    function stopSeek(track as Number, offset as Number) as Void {
        Audio.Output.stop();
        seek(track, offset);
    }
    function seek(track as Number, offset as Number) as Void {
        var id = track == 0 ? Rez.Audios.Hum : (track == 1 ? Rez.Audios.OpusA : Rez.Audios.OpusB);
        Audio.Output.play(Application.loadResource(id), offset);
    }
}
