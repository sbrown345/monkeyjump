import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.Application;
import Toybox.Background;
import Toybox.Communications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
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
        }
        Communications.registerForPhoneAppMessages(method(:onMessage));
        return [new ServiceView()];
    }

    function getServiceDelegate() { return [new Service()]; }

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
    function onPhoneAppMessage(msg as Communications.PhoneAppMessage) as Void { done("message " + msg.data); }

    function done(what as String) as Void {
        Application.Storage.setValue("last", what);
        Background.exit(what);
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
