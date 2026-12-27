import Toybox.Communications;
import Toybox.Lang;
import Toybox.WatchUi;

class SentListener extends Communications.ConnectionListener {
    function initialize() { ConnectionListener.initialize(); }
    function onComplete() as Void {}
    function onError() as Void {}
}

class DeskHost extends Tinker.Host {
    private var mDesk as Desk;
    private var mId as String;
    private var mSense as Sense = new Sense();
    function initialize(desk as Desk, id as String) {
        Host.initialize("data:" + id);
        mDesk = desk;
        mId = id;
    }
    function log(text as String) as Void { mDesk.tell({ "say" => "log", "id" => mId, "text" => text }); }
    function stopped(text as String, at as Number) as Void { mDesk.tell({ "say" => "stopped", "id" => mId, "text" => text, "at" => at }); }
    // Tinker has no recorded voice of its own, so it shows the words.
    function speak(words as Array<String>) as String? {
        var line = "";
        for (var i = 0; i < words.size(); i++) { line += (i > 0 ? " " : "") + words[i]; }
        log("says " + line);
        if (WatchUi has :showToast) { WatchUi.showToast(line, null); }
        return null;
    }
    function sense(name as String, values as Array) as Object? { return mSense.read(name, values); }
    function closed() as Void {
        mSense.stop();
        mDesk.closed(mId);
    }
}

class Desk {
    const PER_PAGE = 6;

    var shelf as Shelf = new Shelf();
    var chosen as Number = 0;
    private var mPlayer as Tinker.Player?;

    function initialize() { Communications.registerForPhoneAppMessages(method(:onPhone)); tellApps(); }

    function close() as Void { if (mPlayer != null) { mPlayer.stop(); } }

    function move(by as Number) as Void {
        var count = shelf.apps.size();
        if (count == 0) { return; }
        chosen = (chosen + by + count) % count;
        WatchUi.requestUpdate();
    }

    function open(id as String) as Void {
        var program = shelf.program(id);
        if (program == null) { return; }
        if (mPlayer != null) { mPlayer.leave(); }
        var at = shelf.place(id);
        if (at >= 0) { chosen = at; }
        tell({ "say" => "opened", "id" => id });
        mPlayer = Tinker.open(program, new DeskHost(self, id));
    }

    function closed(id as String) as Void {
        mPlayer = null;
        tell({ "say" => "closed", "id" => id });
    }

    function remove(id as String) as Void {
        shelf.remove(id);
        settle();
    }

    function take(app as Dictionary) as Void {
        shelf.take(app);
        settle();
        open(app["id"] as String);
    }

    private function settle() as Void {
        if (chosen >= shelf.apps.size()) { chosen = 0; }
        tellApps();
        WatchUi.requestUpdate();
    }

    function onPhone(message as Communications.PhoneAppMessage) as Void {
        var said = message.data;
        if (!(said instanceof Lang.Dictionary)) { return; }
        var what = said["do"], id = said["id"];
        if ("install".equals(what) && said["app"] instanceof Lang.Dictionary) {
            var app = said["app"] as Dictionary, wrong = shelf.add(app);
            tell({ "say" => "installed", "id" => app["id"], "wrong" => wrong });
            if (wrong != null) { return; }
            settle();
            if (said["open"] == true) { open(app["id"] as String); }
        } else if ("open".equals(what) && id instanceof Lang.String) { open(id); }
        else if ("remove".equals(what) && id instanceof Lang.String) {
            if (mPlayer != null) { mPlayer.leave(); }
            remove(id);
        } else if ("revert".equals(what) && id instanceof Lang.String) {
            if (shelf.revert(id)) {
                if (mPlayer != null) { mPlayer.leave(); }
                settle();
            }
        } else if ("list".equals(what)) { tellApps(); }
    }

    private function tellApps() as Void {
        var all = [], apps = shelf.apps;
        for (var i = 0; i < apps.size(); i++) { all.add({ "id" => apps[i]["id"], "name" => apps[i]["name"] }); }
        tell({ "say" => "apps", "apps" => all });
    }

    function tell(what as Dictionary) as Void { Communications.transmit(what as Lang.Object, null, new SentListener()); }
}
