import Toybox.Application;
import Toybox.Communications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

class SyncApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function getInitialView() {
        if (Application.Storage.getValue("token") != null) {
            var v = new SyncView();
            return [v, new SyncDelegate(v)];
        }
        var p = new PairView();
        return [p, new PairDelegate(p)];
    }
}

module Api {
    function headers() as Dictionary {
        var h = { "Content-Type" => Communications.REQUEST_CONTENT_TYPE_JSON };
        var token = Application.Storage.getValue("token");
        if (token != null) { h["Authorization"] = "Bearer " + token; }
        return h;
    }

    function url(path as String) as String {
        var base = Application.Properties.getValue("ServerUrl");
        return (base instanceof String ? base : "") + path;
    }

    function post(path as String, body as Dictionary, cb as Method) as Void {
        Communications.makeWebRequest(url(path), body, {
            :method => Communications.HTTP_REQUEST_METHOD_POST,
            :headers => headers(),
            :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
        }, cb);
    }

    function get(path as String, params as Dictionary, cb as Method) as Void {
        Communications.makeWebRequest(url(path), params, {
            :method => Communications.HTTP_REQUEST_METHOD_GET,
            :headers => headers(),
            :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
        }, cb);
    }
}

function field(data, key as String) {
    return data instanceof Dictionary ? data[key] : null;
}

class PairView extends WatchUi.View {
    var mStatus = "Getting a code";
    var mCode = null;
    var mPollToken = null;
    var mRuns = [];
    var mModules = 0;
    var mTimer = null;
    var mBusy = false;

    function initialize() { View.initialize(); }

    function onShow() as Void {
        if (mPollToken == null) { start(); }
        else { startPolling(); }
    }

    function onHide() as Void {
        if (mTimer != null) { mTimer.stop(); }
    }

    function start() as Void {
        mPollToken = null;
        mCode = null;
        mStatus = "Getting a code";
        WatchUi.requestUpdate();
        Api.post("/api/pair/start", {}, method(:onStart));
    }

    // Each QR row arrives as a string of 0s and 1s; keep only the dark runs
    // as [row, column, length] so a frame is one rectangle per run.
    function onStart(code as Number, data) as Void {
        var rows = field(data, "qr");
        if (code != 200 || !(rows instanceof Array)) {
            mStatus = "No connection (" + code + ")";
            WatchUi.requestUpdate();
            return;
        }
        mCode = field(data, "code");
        mPollToken = field(data, "pollToken");
        mModules = rows.size();
        mRuns = [];
        for (var r = 0; r < rows.size(); r++) {
            var chars = rows[r].toCharArray();
            var c = 0;
            while (c < chars.size()) {
                if (chars[c] == '1') {
                    var start = c;
                    while (c < chars.size() && chars[c] == '1') { c++; }
                    mRuns.add([r, start, c - start]);
                } else {
                    c++;
                }
            }
        }
        mStatus = "Scan to link";
        System.println("pair code " + mCode + " " + field(data, "url"));
        startPolling();
        WatchUi.requestUpdate();
    }

    function startPolling() as Void {
        if (mTimer == null) { mTimer = new Timer.Timer(); }
        mTimer.start(method(:poll), 3000, true);
    }

    function poll() as Void {
        if (mBusy || mPollToken == null) { return; }
        mBusy = true;
        Api.post("/api/pair/poll", { "pollToken" => mPollToken }, method(:onPoll));
    }

    function onPoll(code as Number, data) as Void {
        mBusy = false;
        var status = field(data, "status");
        if (code == 200 && "paired".equals(status)) {
            mTimer.stop();
            Application.Storage.setValue("token", field(data, "token"));
            System.println("paired");
            var v = new SyncView();
            WatchUi.switchToView(v, new SyncDelegate(v), WatchUi.SLIDE_LEFT);
        } else if ("expired".equals(status) || "unknown".equals(status)) {
            start();
        }
    }

    function onUpdate(dc as Dc) as Void {
        var w = dc.getWidth(), h = dc.getHeight();
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.1, Graphics.FONT_XTINY, mStatus, Graphics.TEXT_JUSTIFY_CENTER);
        if (mModules == 0) { return; }
        var quiet = 2;
        var m = ((w < h ? w : h) * 0.56 / (mModules + 2 * quiet)).toNumber();
        var side = m * (mModules + 2 * quiet);
        var x0 = (w - side) / 2, y0 = (h - side) / 2 - h * 0.03;
        dc.fillRectangle(x0, y0, side, side);
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < mRuns.size(); i++) {
            var run = mRuns[i];
            dc.fillRectangle(x0 + (quiet + run[1]) * m, y0 + (quiet + run[0]) * m, run[2] * m, m);
        }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, y0 + side + h * 0.02, Graphics.FONT_SMALL, mCode, Graphics.TEXT_JUSTIFY_CENTER);
    }
}

class PairDelegate extends WatchUi.BehaviorDelegate {
    var mView;
    function initialize(v) { BehaviorDelegate.initialize(); mView = v; }
    function onSelect() as Boolean { mView.start(); return true; }
}

class SyncView extends WatchUi.View {
    var mItems as Dictionary = {};
    var mVersion = 0;
    var mStatus = "Syncing";
    var mTimer = null;

    function initialize() {
        View.initialize();
        var items = Application.Storage.getValue("items");
        if (items instanceof Dictionary) { mItems = items; }
        var version = Application.Storage.getValue("version");
        if (version instanceof Number) { mVersion = version; }
    }

    function onShow() as Void {
        pull();
        if (mTimer == null) { mTimer = new Timer.Timer(); }
        mTimer.start(method(:pull), 30000, true);
    }

    function onHide() as Void {
        if (mTimer != null) { mTimer.stop(); }
    }

    function pull() as Void {
        Api.get("/api/sync", { "since" => mVersion }, method(:onPull));
    }

    function onPull(code as Number, data) as Void {
        if (code == 401) { unpair(); return; }
        var items = field(data, "items");
        if (code != 200 || !(items instanceof Array)) {
            mStatus = "Offline (" + code + ")";
            WatchUi.requestUpdate();
            return;
        }
        for (var i = 0; i < items.size(); i++) {
            var key = field(items[i], "key"), value = field(items[i], "value");
            if (value == null) { mItems.remove(key); } else { mItems[key] = value; }
        }
        mVersion = field(data, "version");
        Application.Storage.setValue("items", mItems);
        Application.Storage.setValue("version", mVersion);
        mStatus = "Synced";
        System.println("synced v" + mVersion + " " + mItems.size() + " items");
        if (field(data, "more") == true) { pull(); }
        WatchUi.requestUpdate();
    }

    function tap() as Void {
        var taps = mItems["taps"];
        taps = (taps instanceof Number ? taps : 0) + 1;
        mItems["taps"] = taps;
        mStatus = "Sending";
        WatchUi.requestUpdate();
        Api.post("/api/sync", { "items" => { "taps" => taps } }, method(:onPush));
    }

    function onPush(code as Number, data) as Void {
        if (code == 401) { unpair(); return; }
        if (code == 200) { pull(); } else { mStatus = "Not sent (" + code + ")"; WatchUi.requestUpdate(); }
    }

    function unpair() as Void {
        Application.Storage.deleteValue("token");
        Application.Storage.deleteValue("items");
        Application.Storage.deleteValue("version");
        var p = new PairView();
        WatchUi.switchToView(p, new PairDelegate(p), WatchUi.SLIDE_RIGHT);
    }

    function onUpdate(dc as Dc) as Void {
        var w = dc.getWidth(), h = dc.getHeight();
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.12, Graphics.FONT_XTINY, mStatus + " · v" + mVersion, Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        var keys = mItems.keys();
        var lineH = dc.getFontHeight(Graphics.FONT_SMALL);
        var y = h * 0.24;
        for (var i = 0; i < keys.size() && i < 6; i++) {
            dc.drawText(w / 2, y, Graphics.FONT_SMALL, keys[i] + ": " + mItems[keys[i]], Graphics.TEXT_JUSTIFY_CENTER);
            y += lineH;
        }
        if (keys.size() == 0) {
            dc.drawText(w / 2, h / 2, Graphics.FONT_SMALL, "Nothing yet", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.82, Graphics.FONT_XTINY, "SELECT: +1 tap", Graphics.TEXT_JUSTIFY_CENTER);
    }
}

class SyncDelegate extends WatchUi.BehaviorDelegate {
    var mView;
    function initialize(v) { BehaviorDelegate.initialize(); mView = v; }
    function onSelect() as Boolean { mView.tap(); return true; }
    function onMenu() as Boolean { mView.unpair(); return true; }
}
