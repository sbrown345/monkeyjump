import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.Application;
import Toybox.FitContributor;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

class RecApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function getInitialView() { return [new RecView()]; }
}

// Records by itself: 3 s, a lap, 2 s, a pause of 2 s, 2 s more, then saves.
class RecView extends WatchUi.View {
    var mSession;
    var mJumps;
    var mPair;
    var mLapNote;
    var mTotal;
    var mTick = 0;
    var mTimer = new Timer.Timer();

    function initialize() { View.initialize(); }

    function onShow() {
        mSession = ActivityRecording.createSession({:name => "Jumping", :sport => Activity.SPORT_TRAINING, :subSport => Activity.SUB_SPORT_CARDIO_TRAINING});
        mSession.setTimerEventListener(method(:onTimerEvent));
        mJumps = mSession.createField("jumps", 0, FitContributor.DATA_TYPE_UINT16, {:units => "n"});
        mPair = mSession.createField("pair", 1, FitContributor.DATA_TYPE_FLOAT, {:count => 2});
        mLapNote = mSession.createField("lap_note", 2, FitContributor.DATA_TYPE_STRING, {:count => 8, :mesgType => FitContributor.MESG_TYPE_LAP});
        mTotal = mSession.createField("total", 3, FitContributor.DATA_TYPE_SINT32, {:mesgType => FitContributor.MESG_TYPE_SESSION, :units => "n"});
        System.println("lap before start " + mSession.addLap());
        System.println("start " + mSession.start());
        mTimer.start(method(:onTick), 1000, true);
    }

    function onTick() as Void {
        mTick++;
        mJumps.setData(mTick * 10);
        mPair.setData([mTick + 0.5, mTick + 0.25]);
        mTotal.setData(-mTick);
        if (mTick == 3) {
            mLapNote.setData("first");
            System.println("lap " + mSession.addLap());
            mLapNote.setData("second");
        } else if (mTick == 5) {
            System.println("stop " + mSession.stop());
            System.println("lap while stopped " + mSession.addLap());
        } else if (mTick == 7) {
            System.println("start again " + mSession.start());
        } else if (mTick == 9) {
            mTimer.stop();
            System.println("stop " + mSession.stop());
            System.println("save " + mSession.save());
        }
        WatchUi.requestUpdate();
    }

    function onTimerEvent(event as ActivityRecording.TimerEventType, data as Dictionary) as Void {
        var text = "event " + event + " at " + mTick;
        if (data != null) {
            var keys = [:elapsedDistance, :averageSpeed, :maxSpeed, :startTime, :elapsedTime, :timerTime];
            for (var i = 0; i < keys.size(); i++) { text += " " + (data.hasKey(keys[i]) ? (data[keys[i]] == null ? "null" : i == 3 ? "moment" : i > 3 ? data[keys[i]] / 1000 : data[keys[i]]) : "-"); }
        }
        System.println(text);
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_MEDIUM, "tick " + mTick, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}
