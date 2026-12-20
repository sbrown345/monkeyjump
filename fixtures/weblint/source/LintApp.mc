import Toybox.Application;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.WatchUi;

// Each call breaks one rule `mj lint` checks for web requests; runs nowhere.

class LintApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new WatchUi.View()]; }

    function onPlain(code as Number, data) as Void {}
    function onWithContext(code as Number, data, ctx) as Void {}

    function calls(url as String) as Void {
        Communications.makeWebRequest(url, null, null, method(:onPlain));
        Communications.makeWebRequest(url, {}, { :method => Communications.HTTP_REQUEST_METHOD_POST, :headers => { "Content-Type" => "application/json" } }, method(:onPlain));
        Communications.makeWebRequest(url, {}, { :headers => { "X-Count" => 3 } }, method(:onPlain));
        Communications.makeWebRequest(url, { "n" => 5 }, { :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_OCTET_STREAM }, method(:onPlain));
        Communications.makeWebRequest(url, {}, { :context => 1 }, method(:onWithContext));
        Communications.makeWebRequest("http://example.com/plain", {}, {}, method(:onPlain));
        Communications.makeImageRequest(url, null, { :maxWidth => 20 }, method(:onPlain));
        Communications.makeWebRequest(url, { "n" => "5" }, { :body => "x", :headers => { "Content-Type" => "text/plain" } }, method(:onPlain));
    }
}
