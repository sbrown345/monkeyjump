import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

// The programs on the desktop: six to begin with, then the ones sent from the phone or taken from the store. A sent one
// is in Application.Storage and takes the place of a built-in one with the same id.
class Shelf {
    private const SENT = "sent";
    private const HIDDEN = "hidden";
    private var mSent as Array;
    private var mHidden as Array;
    var apps as Array<Dictionary> = [];

    function initialize() {
        mSent = kept(SENT);
        mHidden = kept(HIDDEN);
        gather();
    }

    private function kept(key as String) as Array {
        var v = Application.Storage.getValue(key);
        return v instanceof Lang.Array ? v : [];
    }

    private function gather() as Void {
        var all = [] as Array<Dictionary>, builtIn = WatchUi.loadResource(Rez.JsonData.Shelf) as Array<Dictionary>;
        for (var i = 0; i < mSent.size(); i++) { all.add(mSent[i] as Dictionary); }
        for (var i = 0; i < builtIn.size(); i++) {
            if (find(mSent, builtIn[i]["id"] as String) < 0 && mHidden.indexOf(builtIn[i]["id"]) < 0) { all.add(builtIn[i]); }
        }
        apps = all;
    }

    private function find(among as Array, id as String) as Number {
        for (var i = 0; i < among.size(); i++) { if (id.equals((among[i] as Dictionary)["id"])) { return i; } }
        return -1;
    }

    function place(id as String) as Number { return find(apps, id); }

    function program(id as String) as Dictionary? {
        var sent = Application.Storage.getValue("app:" + id);
        if (sent != null) { return sent as Dictionary; }
        var at = (WatchUi.loadResource(Rez.JsonData.Ids) as Array).indexOf(id);
        return at < 0 ? null : WatchUi.loadResource(builtInPrograms()[at]) as Dictionary;
    }

    // Puts an app of the store on the desktop.
    function take(app as Dictionary) as Void {
        var id = app["id"] as String;
        if (place(id) >= 0) { return; }
        if (mHidden.indexOf(id) >= 0) {
            mHidden.remove(id);
            Application.Storage.setValue(HIDDEN, mHidden as Application.PropertyValueType);
        } else {
            mSent = [{ "id" => id, "name" => app["name"], "color" => app["color"], "icon" => app["icon"] }].addAll(mSent);
            Application.Storage.setValue(SENT, mSent as Application.PropertyValueType);
        }
        gather();
    }

    // Returns what went wrong, or null.
    function add(program as Dictionary) as String? {
        var id = program["id"], wrong = Tinker.problem(program);
        if (wrong != null) { return wrong; }
        if (!(id instanceof Lang.String) || !(program["name"] instanceof Lang.String) || !(program["color"] instanceof Lang.Number) || !(program["icon"] instanceof Lang.Array)) { return "It has no name, colour or icon"; }
        var at = find(mSent, id), entry = { "id" => id, "name" => program["name"], "color" => program["color"], "icon" => program["icon"] };
        try {
            Application.Storage.setValue("app:" + id, program as Application.PropertyValueType);
            if (at >= 0) { mSent[at] = entry; } else { mSent = [entry].addAll(mSent); }
            Application.Storage.setValue(SENT, mSent as Application.PropertyValueType);
        } catch (e) {
            mSent = kept(SENT);
            if (at < 0) { Application.Storage.deleteValue("app:" + id); }
            return "There is no room for it on the watch";
        }
        gather();
        return null;
    }

    function remove(id as String) as Void {
        var at = find(mSent, id);
        if (at >= 0) {
            var left = [];
            for (var i = 0; i < mSent.size(); i++) { if (i != at) { left.add(mSent[i]); } }
            mSent = left;
            Application.Storage.setValue(SENT, mSent as Application.PropertyValueType);
            Application.Storage.deleteValue("app:" + id);
        } else if (mHidden.indexOf(id) < 0) {
            mHidden.add(id);
            Application.Storage.setValue(HIDDEN, mHidden as Application.PropertyValueType);
        }
        Application.Storage.deleteValue("data:" + id);
        gather();
    }
}
