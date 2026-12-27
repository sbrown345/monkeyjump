import Toybox.Application;
import Toybox.Communications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// Web requests against test/web-server.ts, run one after another and
// printed one per line, so mj diff can compare monkeyjump's phone link with
// Garmin's simulator.

const BASE = "http://127.0.0.1:47391";

class WebApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var v = new WebView();
        return [v, new WebDelegate(v)];
    }
}

function less(a as String, b as String) as Boolean {
    var x = a.toCharArray(), y = b.toCharArray();
    for (var i = 0; i < x.size() && i < y.size(); i++) {
        if (x[i].toNumber() != y[i].toNumber()) { return x[i].toNumber() < y[i].toNumber(); }
    }
    return x.size() < y.size();
}

function show(v) as String {
    if (v == null) { return "null"; }
    if (v instanceof Lang.Number) { return "N" + v; }
    if (v instanceof Lang.Long) { return "L" + v; }
    if (v instanceof Lang.Float) { return "F" + v; }
    if (v instanceof Lang.Double) { return "D" + v; }
    if (v instanceof Lang.Boolean) { return "B" + v; }
    if (v instanceof Lang.String) { return "\"" + v + "\""; }
    if (v instanceof Lang.ByteArray) { return "bytes" + v; }
    if (v instanceof Lang.Array) {
        var s = "[";
        for (var i = 0; i < v.size(); i++) { s += (i > 0 ? "," : "") + show(v[i]); }
        return s + "]";
    }
    if (v instanceof Lang.Dictionary) {
        var ks = v.keys();
        for (var i = 1; i < ks.size(); i++) {
            var k = ks[i], j = i - 1;
            while (j >= 0 && less(k.toString(), ks[j].toString())) { ks[j + 1] = ks[j]; j--; }
            ks[j + 1] = k;
        }
        var s = "{";
        for (var i = 0; i < ks.size(); i++) { s += (i > 0 ? "," : "") + show(ks[i]) + ":" + show(v[ks[i]]); }
        return s + "}";
    }
    if (v instanceof WatchUi.BitmapResource || v instanceof Graphics.BitmapReference) { return "bitmap " + v.getWidth() + "x" + v.getHeight(); }
    return "?" + v;
}

class WebDelegate extends WatchUi.BehaviorDelegate {
    var mView;
    function initialize(v) { BehaviorDelegate.initialize(); mView = v; }
    function onSelect() as Boolean { mView.extra(); return true; }
}

class Listener extends Communications.ConnectionListener {
    function initialize() { ConnectionListener.initialize(); }
    function onComplete() as Void { System.println("transmit = complete"); }
    function onError() as Void { System.println("transmit = error"); }
}

class WebView extends WatchUi.View {
    var mExtra = 0;
    var mStep = 0;
    var mName = "";
    var mBurst = 0;
    var mBurstOut = [];

    function initialize() { View.initialize(); }

    function onShow() as Void {
        System.println("esc = a\"b\\c");
        System.println("encodeURL = " + Communications.encodeURL("a b&c=d/é?x~!*'()-._+"));
        next();
    }

    function onUpdate(dc) as Void {}

    function onReceive(code as Number, data) as Void {
        if (data != null && (mName.find("large") == 0 || mName.find("many") == 0 || mName.find("bytes.") == 0 && !(data instanceof Lang.Dictionary))) {
            var n = data instanceof Lang.Dictionary ? data["pad"].length() : data.size();
            System.println(mName + " = " + code + " size " + n);
            next();
            return;
        }
        System.println(mName + " = " + code + " " + show(data));
        next();
    }

    function onReceiveCtx(code as Number, data, ctx) as Void {
        System.println(mName + " = " + code + " " + show(data) + " ctx " + show(ctx));
        next();
    }

    function onCancelled(code as Number, data) as Void {
        System.println(mName + " = " + code + " " + show(data));
    }

    function onBurst(code as Number, data) as Void {
        mBurstOut.add(code);
        mBurst--;
        if (mBurst == 0) {
            System.println(mName + " = " + show(mBurstOut));
            next();
        }
    }

    function get(name as String, path as String, params, options) as Void {
        mName = name;
        try {
            Communications.makeWebRequest(BASE + path, params, options, method(:onReceive));
        } catch (e) {
            System.println(name + " threw " + e.getErrorMessage());
            next();
        }
    }

    // Run with a button press: Garmin's simulator can't check these (image
    // requests go through Garmin's image service).
    function extra() as Void {
        mExtra++;
        switch (mExtra) {
            case 1:
                var s = System.getDeviceSettings();
                System.println("settings = " + s.phoneConnected + " " + s.connectionAvailable + " " + s.connectionInfo[:bluetooth].state);
                mName = "image";
                Communications.makeImageRequest(BASE + "/image.png", null, { :maxWidth => 20, :maxHeight => 20 }, method(:onImage));
                break;
            case 2:
                mName = "image.small";
                Communications.makeImageRequest(BASE + "/image.png", null, { :maxWidth => 400, :maxHeight => 400 }, method(:onImage));
                break;
            case 3:
                mName = "image.404";
                Communications.makeImageRequest(BASE + "/missing", null, { :maxWidth => 20, :maxHeight => 20 }, method(:onImage));
                break;
            case 4:
                mName = "image.notimage";
                Communications.makeImageRequest(BASE + "/text", null, { :maxWidth => 20, :maxHeight => 20, :palette => [0xFF0000, 0x0000FF] }, method(:onImage));
                break;
            case 5:
                Communications.openWebPage(BASE + "/page", { "q" => "a b" }, null);
                Communications.registerForOAuthMessages(method(:onOAuth));
                Communications.makeOAuthRequest("https://auth.example/authorize", {}, "https://auth.example/done", Communications.OAUTH_RESULT_TYPE_URL, { "code" => "myCode" });
                break;
            case 6:
                Communications.checkWifiConnection(method(:onCheck));
                Communications.checkLteConnection(method(:onCheck));
                Communications.transmit("hi", {}, new Listener());
                break;
        }
    }

    function onImage(code as Number, data) as Void {
        System.println(mName + " = " + code + " " + show(data));
        extra();
    }

    function onOAuth(msg) as Void {
        System.println("oauth = " + msg.responseCode + " " + show(msg.data));
        extra();
    }

    function onCheck(result) as Void {
        System.println("check = " + show(result[:wifiAvailable]) + show(result[:lteAvailable]) + " " + result[:errorCode]);
    }

    function throws(name as String, path as String, params, options) as Void {
        try {
            Communications.makeWebRequest(BASE + path, params, options, method(:onReceive));
            System.println(name + " did not throw");
        } catch (e) {
            System.println(name + " threw " + e.getErrorMessage());
        }
    }

    function next() as Void {
        mStep++;
        var POST = Communications.HTTP_REQUEST_METHOD_POST;
        var PUT = Communications.HTTP_REQUEST_METHOD_PUT;
        var DELETE = Communications.HTTP_REQUEST_METHOD_DELETE;
        var JSONT = Communications.REQUEST_CONTENT_TYPE_JSON;
        var URLT = Communications.REQUEST_CONTENT_TYPE_URL_ENCODED;
        var dict = { "a" => 1, "b" => "x y&z", "c" => true, "d" => 2.5, "e" => null, "f" => [1, "two"], "g" => { "h" => 3l } };
        switch (mStep) {
            case 1: get("json.auto", "/json", null, {}); break;
            case 2: get("json.typed", "/json", null, { :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON }); break;
            case 3: get("get.params", "/echo", { "a" => 1, "b" => "x y&z", "c" => true, "d" => 2.5 }, {}); break;
            case 4: get("get.params.json", "/echo", { "a" => 1 }, { :headers => { "Content-Type" => JSONT } }); break;
            case 5: get("post.default", "/echo", dict, { :method => POST }); break;
            case 6: get("post.json", "/echo", dict, { :method => POST, :headers => { "Content-Type" => JSONT } }); break;
            case 7: get("post.urlenc", "/echo", { "a" => 1, "b" => "x y&z" }, { :method => POST, :headers => { "Content-Type" => URLT } }); break;
            case 8: get("put.json", "/echo", { "a" => 1 }, { :method => PUT, :headers => { "Content-Type" => JSONT } }); break;
            case 9: get("delete.plain", "/echo", { "a" => 1 }, { :method => DELETE }); break;
            case 10: get("delete.json", "/echo", { "a" => 1 }, { :method => DELETE, :headers => { "Content-Type" => JSONT } }); break;
            case 11: get("post.body", "/echo", { "q" => "1 2" }, { :method => POST, :body => "raw body", :headers => { "Content-Type" => "text/plain" } }); break;
            case 12: get("post.bytes", "/echo", null, { :method => POST, :body => [104, 105]b, :headers => { "Content-Type" => "application/octet-stream" } }); break;
            case 13: get("header.custom", "/echo", null, { :headers => { "X-MJ" => "v1" } }); break;
            case 14: get("header.number", "/echo", null, { :headers => { "X-MJ" => 7 } }); break;
            case 15: get("post.nested", "/echo", { "list" => [1, [2, 3]], "o" => { "p" => "q" } }, { :method => POST, :headers => { "Content-Type" => JSONT } }); break;
            case 16: get("text.auto", "/text", null, {}); break;
            case 17: get("text.typed", "/text", null, { :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_TEXT_PLAIN }); break;
            case 18: get("text.as.json", "/text", null, { :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON }); break;
            case 19: get("json.as.text", "/json", null, { :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_TEXT_PLAIN }); break;
            case 20: get("bytes.typed", "/bytes", null, { :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_OCTET_STREAM }); break;
            case 21: get("bytes.auto", "/bytes", null, {}); break;
            case 22: get("json.as.bytes", "/json", null, { :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_OCTET_STREAM }); break;
            case 23: get("status.404", "/missing", null, {}); break;
            case 24: get("status.500", "/fail", null, {}); break;
            case 25: get("notjson", "/notjson", null, {}); break;
            case 26: get("html.auto", "/html", null, {}); break;
            case 27: get("urlenc.auto", "/urlenc", null, {}); break;
            case 28: get("urlenc.typed", "/urlenc", null, { :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_URL_ENCODED }); break;
            case 29: get("charset", "/charset", null, {}); break;
            case 30: get("array", "/array", null, {}); break;
            case 31: get("empty", "/empty", null, {}); break;
            case 32: get("nocontent", "/nocontent", null, {}); break;
            case 33: get("redirect", "/redirect", null, {}); break;
            case 34: get("large.8k", "/large", { "n" => 8000 }, {}); break;
            case 35: get("large.20k", "/large", { "n" => 20000 }, {}); break;
            case 36: get("large.60k", "/large", { "n" => 60000 }, {}); break;
            case 37: get("large.200k", "/large", { "n" => 200000 }, {}); break;
            case 38:
                mName = "nohost";
                Communications.makeWebRequest("http://nohost.invalid/x", null, {}, method(:onReceive));
                break;
            case 39:
                mName = "refused";
                Communications.makeWebRequest("http://127.0.0.1:1/x", null, {}, method(:onReceive));
                break;
            case 40:
                mName = "badurl";
                try {
                    Communications.makeWebRequest("not a url", null, {}, method(:onReceive));
                } catch (e) {
                    System.println("badurl threw " + e.getErrorMessage());
                    next();
                }
                break;
            case 41:
                mName = "context";
                Communications.makeWebRequest(BASE + "/json", null, { :context => [7, "c"] }, method(:onReceiveCtx));
                break;
            case 42:
                mName = "burst";
                mBurst = 6;
                mBurstOut = [];
                for (var i = 0; i < 6; i++) {
                    Communications.makeWebRequest(BASE + "/slow", { "ms" => 300 }, {}, method(:onBurst));
                }
                break;
            case 43: get("large.10k", "/large", { "n" => 10000 }, {}); break;
            case 44: get("large.12k", "/large", { "n" => 12000 }, {}); break;
            case 45: get("large.14k", "/large", { "n" => 14000 }, {}); break;
            case 46: get("large.16k", "/large", { "n" => 16000 }, {}); break;
            case 47: get("large.18k", "/large", { "n" => 18000 }, {}); break;
            case 48: get("many.1000", "/many", { "n" => 1000 }, {}); break;
            case 49: get("many.2000", "/many", { "n" => 2000 }, {}); break;
            case 50: get("many.3000", "/many", { "n" => 3000 }, {}); break;
            case 51: next(); break;
            case 52: next(); break;
            case 53: next(); break;
            case 54: next(); break;
            case 55: next(); break;
            case 56: get("many.3300", "/many", { "n" => 3300 }, {}); break;
            case 57: get("many.3500", "/many", { "n" => 3500 }, {}); break;
            case 58: get("bytes.200k", "/zeros", { "n" => "200000" }, { :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_OCTET_STREAM }); break;
            case 59: next(); break;
            case 60: get("text.as.bytes", "/text", null, { :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_OCTET_STREAM }); break;
            case 61: get("post.floats", "/echo", { "f" => 0.1, "d" => 0.1d, "w" => 1.0, "l" => 3000000000l, "q" => "q\"é\n/", "arr" => [1.5] }, { :method => POST, :headers => { "Content-Type" => JSONT } }); break;
            case 62: get("get.floats", "/echo", { "f" => 0.1, "d" => 0.1d, "w" => 1.0, "arr" => [1.5], "q" => "é/~!*'()" }, {}); break;
            case 63: get("post.symbol", "/echo", { "s" => :sym }, { :method => POST, :headers => { "Content-Type" => JSONT } }); break;
            case 64: get("header.string.ctype", "/echo", { "a" => "1" }, { :method => POST, :headers => { "Content-Type" => "application/json" } }); break;
            case 65:
                mName = "cancel";
                Communications.makeWebRequest(BASE + "/slow", { "ms" => 1500 }, {}, method(:onCancelled));
                Communications.cancelAllRequests();
                System.println("cancel returned");
                throws("bytes.12k", "/zeros", { "n" => 12000 }, { :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_OCTET_STREAM });
                throws("bytes.post.number", "/echo", { "n" => 1 }, { :method => Communications.HTTP_REQUEST_METHOD_POST, :body => "x" });
                System.println("done");
                break;
            default:
                System.println("done");
        }
    }
}
