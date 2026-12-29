import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.Application;
import Toybox.Authentication;
import Toybox.Background;
import Toybox.Communications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.PersistedContent;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// Asks its service to be started for everything but the time. Storage "ask" => false leaves that out.
(:background)
class ServiceApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function getInitialView() {
        if (Application.Storage.getValue("ask") != false) {
            Background.registerForStepsEvent();
            Background.registerForSleepEvent();
            Background.registerForWakeEvent();
            Background.registerForActivityCompletedEvent();
            Background.registerForPhoneAppMessageEvent();
            Background.registerForOAuthResponseEvent();
            Background.registerForGoalEvent(Application.GOAL_TYPE_STEPS);
            Background.registerForGoalEvent(Application.GOAL_TYPE_ACTIVE_MINUTES);
        }
        Communications.registerForPhoneAppMessages(method(:onMessage));
        return [new ServiceView(), new ServiceKeys()];
    }

    function signIn() as Void {
        Communications.registerForOAuthMessages(method(:onSignIn));
        askToSignIn();
    }
    function askToSignIn() as Void {
        Communications.makeOAuthRequest("https://accounts.example.com/authorize", {"client_id" => "demo", "redirect_uri" => "http://localhost", "scope" => "read write"}, "http://localhost", Communications.OAUTH_RESULT_TYPE_URL, {"code" => "myCode", "state" => "myState"});
    }
    function onSignIn(msg as Communications.OAuthMessage) as Void { System.println("signed in " + msg.responseCode + " " + msg.data); }

    // The same with the newer module.
    function authenticate() as Void {
        Authentication.registerForOAuthMessages(method(:onAuthenticated));
        Authentication.makeOAuthRequest("https://accounts.example.com/authorize?a=1", {"b" => "2"}, "connectiq://oauth", Authentication.OAUTH_RESULT_TYPE_URL, {"access_token" => "token"});
    }
    function onAuthenticated(msg as Authentication.OAuthMessage) as Void { System.println("authenticated " + msg.data); }

    function getServiceDelegate() { return [new Service()]; }

    function getSyncDelegate() { return new Syncer(); }

    function sync() as Void {
        Communications.startSync2({:message => "Fetching"});
        System.println("asked");
    }

    function onStop(state) { if (Application.Storage.getValue("sync") != null) { System.println("stop"); } }

    function onBackgroundData(data) {
        System.println("data " + data);
        WatchUi.requestUpdate();
    }

    function onMessage(msg as Communications.PhoneAppMessage) as Void { System.println("message " + msg.data); }

    function record() as Void {
        var session = ActivityRecording.createSession({:name => "Run", :sport => Activity.SPORT_RUNNING, :subSport => Activity.SUB_SPORT_TRAIL});
        session.start();
        session.stop();
        session.save();
        System.println("saved");
    }

    function forget() as Void {
        Background.deleteStepsEvent();
        System.println("steps " + Background.getStepsEventRegistered() + ", wake " + Background.getWakeEventRegistered());
    }
}

(:background)
class Service extends System.ServiceDelegate {
    function initialize() { ServiceDelegate.initialize(); }

    function onSteps() as Void { done("steps"); }
    function onSleepTime() as Void { done("sleep"); }
    function onWakeTime() as Void { done("wake"); }
    function onActivityCompleted(activity as {:sport as Activity.Sport, :subSport as Activity.SubSport}) as Void { done("activity " + activity[:sport] + " " + activity[:subSport]); }
    function onGoalReached(goal as Application.GoalType) as Void { done("goal " + goal); }
    function onPhoneAppMessage(msg as Communications.PhoneAppMessage) as Void { done("message " + msg.data); }

    function onOAuthResponse() as Void { Communications.registerForOAuthMessages(method(:onSignIn)); }
    function onSignIn(msg as Communications.OAuthMessage) as Void { done("signed in " + (msg.data as Dictionary)["myCode"]); }

    function done(what as String) as Void {
        Application.Storage.setValue("last", what);
        Background.exit(what);
    }
}

// Storage "sync" says how it goes: "fetch" (one web request), "fail", "hang" (never says it is done) or "no" (not needed).
class Syncer extends Communications.SyncDelegate {
    var mTimer = null;
    var mPart = 0;

    function initialize() { SyncDelegate.initialize(); }

    function isSyncNeeded() as Boolean { return !"no".equals(Application.Storage.getValue("sync")); }

    function onStartSync() as Void {
        if ("fetch".equals(Application.Storage.getValue("sync"))) {
            Communications.makeWebRequest("https://sync.test/data", {}, {:responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON}, method(:onData));
            return;
        }
        mTimer = new Timer.Timer();
        mTimer.start(method(:part), 1000, true);
    }

    function onData(code as Number, data as Dictionary or String or PersistedContent.Iterator or Null) as Void {
        Application.Storage.setValue("last", "got " + code + " " + data);
        Communications.notifySyncProgress(100);
        Communications.notifySyncComplete(null);
    }

    function part() as Void {
        mPart++;
        Communications.notifySyncProgress(mPart * 25);
        var sync = Application.Storage.getValue("sync");
        if (mPart == 3 && !"hang".equals(sync)) { Communications.notifySyncComplete("fail".equals(sync) ? "no room" : null); }
        if (mPart == 4) { mTimer.stop(); }
    }

    function onStopSync() as Void {
        System.println("cancelled");
        Communications.cancelAllRequests();
        Communications.notifySyncComplete(null);
    }
}

class ServiceKeys extends WatchUi.BehaviorDelegate {
    function initialize() { BehaviorDelegate.initialize(); }

    function onSelect() as Boolean {
        (Application.getApp() as ServiceApp).sync();
        return true;
    }

    function onNextPage() as Boolean {
        (Application.getApp() as ServiceApp).signIn();
        return true;
    }
}

class ServiceView extends WatchUi.View {
    function initialize() { View.initialize(); }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var last = Application.Storage.getValue("last");
        dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_MEDIUM, last == null ? "nothing yet" : last, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}
