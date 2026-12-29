import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.Application;
import Toybox.Background;
import Toybox.Communications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Time;
import Toybox.Timer;
import Toybox.UserProfile;
import Toybox.WatchUi;

// MJ System: what the watch does around an app, in one opening that closes by itself. "#S try <step>"
// comes before a step and "#S <step> <answer>" after it. src/lab/system.ts reads the log.
(:background)
module Log {
    function say(text) { System.println("#S " + text + " t=" + System.getTimer()); }

    function remember() {
        try { Application.Storage.setValue("newest", newest()); } catch (e) { say("history threw " + e.getErrorMessage()); }
    }
    // Null when nothing is recorded. The start time stays on the watch, and the log only says if it changed.
    function newest() {
        var all = UserProfile.getUserActivityHistory(), last = null;
        for (var a = all.next(); a != null; a = all.next()) { last = a; }
        return last == null || last.startTime == null ? null : last.startTime.value();
    }
    function history(where) {
        try {
            var now = newest(), was = Application.Storage.getValue("newest");
            say(where + " history " + (now == was || (now != null && now.equals(was)) ? "unchanged" : "has a new activity"));
        } catch (e) { say(where + " history threw " + e.getErrorMessage()); }
    }
    function timer(where) {
        try { say(where + " timerState=" + Activity.getActivityInfo().timerState); }
        catch (e) { say(where + " timerState threw " + e.getErrorMessage()); }
    }
    function forget() { Background.deleteActivityCompletedEvent(); }
}

// Asks for the service half a minute from now, when the app should be closed.
module Later {
    function ask() {
        try {
            Background.registerForActivityCompletedEvent();
            Background.registerForTemporalEvent(Time.now().add(new Time.Duration(30)));
            Log.say("service asked");
        } catch (e) { Log.say("service refused " + e.getErrorMessage()); }
    }
}

module Left {
    var session = null;
    // Stops the app (System Error) on the fenix 9 Pro and in Garmin's simulator, so nothing comes after it.
    function another(where) {
        Log.say("try another while recording");
        try {
            var second = ActivityRecording.createSession({:name => "MJ another"});
            Log.say(where + " another same=" + (second == session) + " recording=" + session.isRecording());
        } catch (e) { Log.say(where + " another threw " + e.getErrorMessage()); }
    }
    function start(where) {
        Log.remember();
        try {
            session = ActivityRecording.createSession({:name => "MJ left"});
            Log.say(where + " left start=" + session.start() + " recording=" + session.isRecording());
        } catch (e) { Log.say(where + " left threw " + e.getErrorMessage()); }
    }
}

(:background)
class SysApp extends Application.AppBase {
    var mOpen = false;
    function initialize() { AppBase.initialize(); }
    function onStart(state) { Log.say("onStart"); }
    function onStop(state) { Log.say("onStop"); }
    function getInitialView() {
        mOpen = true;
        var view = new SysView();
        return [view, new WatchUi.BehaviorDelegate()];
    }
    function getServiceDelegate() { return [new SysService()]; }
    function getSyncDelegate() { Log.say("getSyncDelegate sameApp=" + mOpen); return new SysSync(mOpen); }
    function onBackgroundData(data) { Log.say("onBackgroundData " + data); }
}

(:background)
class SysService extends System.ServiceDelegate {
    function initialize() { ServiceDelegate.initialize(); }
    function onTemporalEvent() as Void {
        Log.say("service temporal");
        Log.history("service");
        Log.timer("service");
        Log.forget();
        Background.exit("temporal");
    }
    function onActivityCompleted(activity) as Void {
        Log.say("service activityCompleted sport=" + activity[:sport]);
        Log.forget();
        Background.exit("activity");
    }
}

class SysSync extends Communications.SyncDelegate {
    const FINISH = 4;
    var mSameApp; var mTimer = null; var mPart = 0;
    function initialize(sameApp) { SyncDelegate.initialize(); mSameApp = sameApp; }
    function isSyncNeeded() as Boolean { Log.say("isSyncNeeded"); return true; }
    function onStartSync() as Void {
        Log.say("onStartSync");
        mTimer = new Timer.Timer();
        mTimer.start(method(:part), 1000, true);
    }
    function part() as Void {
        mPart++;
        if (mPart == 1) { Log.timer("sync"); }
        if (mPart < FINISH) { Communications.notifySyncProgress(mPart * 25); }
        // The app may not come back, so an activity that nobody saves is left here too.
        if (mPart == 2 && !mSameApp) { Left.start("sync"); }
        if (mPart == FINISH) { Later.ask(); finish(); }
        if (mPart > FINISH) { Log.say("sync alive after complete"); }
        if (mPart == FINISH + 3) { mTimer.stop(); if (!mSameApp) { Left.another("sync"); } }
    }
    function finish() {
        Log.say("try notifySyncComplete");
        Communications.notifySyncComplete(null);
        Log.say("notifySyncComplete returned");
    }
    function onStopSync() as Void { Log.say("onStopSync"); if (mTimer != null) { mTimer.stop(); } Later.ask(); finish(); }
}

class Dot {
    var x = 0;
    function initialize() {}
}

class SysView extends WatchUi.View {
    const TICK_MS = 100;
    // What runs, and how long after the one before it. A launch carries on after the last one that began.
    const STEPS = [[:answers, 500], [:race, 200], [:raced, 1800], [:startAndCancel, 100], [:cancel, 300], [:cancelled, 1200], [:record, 100], [:recordAgain, 2000], [:recordBoth, 1000], [:discard, 1500], [:sync, 500], [:stillOpen, 5000], [:leave, 15000], [:another, 3000], [:close, 500], [:stillHere, 5000]];
    var mTimer = null; var mNext = 0; var mAt = 0;
    var mDots = [new Dot(), new Dot(), new Dot(), new Dot()];
    var mRacing = false; var mFrom = 0; var mFrames = 0; var mSeen = "";
    var mFirst = null; var mSecond = null;

    function initialize() { View.initialize(); }

    function onShow() as Void {
        Log.say("onShow");
        if (mTimer != null) { return; }
        var asked = Application.Storage.getValue("askedToSyncAt"), now = Time.now().value(), next = Application.Storage.getValue("next");
        if (next != null && next < STEPS.size()) { mNext = next; }
        var settings = System.getDeviceSettings();
        Log.say("launch fw=" + settings.firmwareVersion + " step=" + mNext + (asked == null ? "" : " sinceSync=" + (now - asked)) + " phone=" + settings.phoneConnected + " at=" + now);
        Application.Storage.deleteValue("askedToSyncAt");
        Log.forget();
        Log.timer("launch");
        if (mNext > 0) { Log.history("launch"); }
        mAt = System.getTimer();
        mTimer = new Timer.Timer();
        mTimer.start(method(:tick), TICK_MS, true);
    }
    function onHide() as Void { Log.say("onHide"); }

    function tick() as Void {
        if (mNext >= STEPS.size() || System.getTimer() - mAt < STEPS[mNext][1]) { return; }
        var step = STEPS[mNext][0];
        mNext++;
        Application.Storage.setValue("next", mNext);
        mAt = System.getTimer();
        method(step).invoke();
        WatchUi.requestUpdate();
    }

    function answers() {
        Log.say("try answers");
        Log.remember();
        if (System has :isAppInstalled) {
            installed("self", "manifest-id://5d2e8c1b-7a4f-4e0c-9b3d-6f8a1c5e7092");
            installed("unknown", "manifest-id://00000000-0000-4000-8000-000000000001");
            installed("nonsense", "nonsense");
        }
        try {
            var all = UserProfile.getUserActivityHistory(), a = all.next(), n = 0, order = "", last = null;
            var ageDays = a == null || a.startTime == null ? null : (Time.now().value() - a.startTime.value()) / 86400;
            while (a != null && n < 200) {
                var at = a.startTime == null ? null : a.startTime.value();
                if (n < 6 && last != null && at != null) { order += at < last ? "older," : "newer,"; }
                last = at;
                n++;
                a = all.next();
            }
            Log.say("history count=" + n + " firstIsDaysOld=" + ageDays + " next=" + order);
        } catch (e) { Log.say("history threw " + e.getErrorMessage()); }
    }
    function installed(who, uri) {
        try { Log.say("installed " + who + "=" + System.isAppInstalled(uri)); } catch (e) { Log.say("installed " + who + " threw " + e.getErrorMessage()); }
    }

    // One dot for each WatchUi.ANIM_TYPE_*.
    function race() {
        Log.say("try race");
        mRacing = true; mFrames = 0; mSeen = ""; mFrom = System.getTimer();
        for (var i = 0; i < 4; i++) { WatchUi.animate(mDots[i], :x, i, 0, 1000, 1, i == 0 ? method(:arrived) : null); }
    }
    function places() { return mDots[0].x.toNumber() + "/" + mDots[1].x.toNumber() + "/" + mDots[2].x.toNumber() + "/" + mDots[3].x.toNumber(); }
    function arrived() as Void { Log.say("race callback after=" + (System.getTimer() - mFrom) + " at=" + places()); }
    function raced() { mRacing = false; Log.say("race frames=" + mFrames + mSeen); }

    function startAndCancel() { Log.say("try cancel"); mDots[0].x = 0; WatchUi.animate(mDots[0], :x, 0, 0, 1000, 1, method(:cancelCallback)); }
    function cancelCallback() as Void { Log.say("cancel callback at=" + mDots[0].x.toNumber()); }
    function cancel() { var was = mDots[0].x.toNumber(); WatchUi.cancelAllAnimations(); Log.say("cancel from=" + was + " to=" + mDots[0].x.toNumber()); }
    function cancelled() { Log.say("cancel later=" + mDots[0].x.toNumber()); }

    function record() {
        Log.say("try record");
        try {
            mFirst = ActivityRecording.createSession({:name => "MJ one"});
            Log.say("record start=" + mFirst.start() + " recording=" + mFirst.isRecording());
        } catch (e) { Log.say("record threw " + e.getErrorMessage()); }
        Log.timer("record");
    }
    // In Garmin's simulator the first session is saved here, and calling it again stops the app.
    function recordAgain() {
        if (mFirst == null) { return; }
        Log.say("try second");
        try {
            Log.say("second firstStopped=" + mFirst.stop());
            mSecond = ActivityRecording.createSession({:name => "MJ two"});
            Log.say("second same=" + (mSecond == mFirst) + " recording=" + mSecond.isRecording());
        } catch (e) { Log.say("second threw " + e.getErrorMessage()); }
        Log.history("second");
    }
    function recordBoth() {
        if (mSecond == null) { return; }
        try { Log.say("second start=" + mSecond.start() + " recording=" + mSecond.isRecording()); }
        catch (e) { Log.say("second start threw " + e.getErrorMessage()); }
    }
    function discard() {
        if (mFirst == null) { return; }
        Log.say("try discard");
        try { Log.say("discard=" + (mSecond != null ? mSecond : mFirst).discard()); }
        catch (e) { Log.say("discard threw " + e.getErrorMessage()); }
        mFirst = null; mSecond = null;
        Log.timer("discard");
        Log.history("discard");
    }

    function sync() {
        Application.Storage.setValue("askedToSyncAt", Time.now().value());
        Log.say("try startSync");
        try {
            if (Communications has :startSync2) { Communications.startSync2({:message => "MJ System"}); } else { Communications.startSync(); }
            Log.say("startSync returned");
        } catch (e) { Log.say("startSync threw " + e.getErrorMessage()); }
    }
    function stillOpen() { Log.say("startSync left the app open"); }

    function leave() { Application.Storage.deleteValue("askedToSyncAt"); Later.ask(); Left.start("app"); }
    function another() { Application.Storage.deleteValue("next"); Left.another("app"); }
    function close() { Application.Storage.deleteValue("next"); Log.say("try exit"); System.exit(); }
    function stillHere() { Log.say("exit left the app open"); }

    function onUpdate(dc as Graphics.Dc) as Void {
        if (mRacing) {
            mFrames++;
            if (mFrames <= 60 && mFrames % 4 == 1) { mSeen += " " + (System.getTimer() - mFrom) + ":" + places(); }
        }
        var w = dc.getWidth(), h = dc.getHeight();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(w / 2, h * 0.3, Graphics.FONT_SMALL, "MJ System", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.drawText(w / 2, h * 0.68, Graphics.FONT_XTINY, "Leave me alone.\nI close by myself.", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.setColor(Graphics.COLOR_BLUE, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < 4; i++) { dc.fillCircle(w * (0.2 + mDots[i].x * 0.0006), h * (0.42 + i * 0.04), w / 60); }
    }
}
