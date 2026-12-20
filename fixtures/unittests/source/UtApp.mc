import Toybox.Application;
import Toybox.Lang;
import Toybox.System;
import Toybox.Test;
import Toybox.WatchUi;

// Unit-test fixture for mj test: one test per outcome, so the runner's
// PASS / FAIL / ERROR verdicts can be checked against Garmin's (monkeydo -t).

var gSetInInit = 0;

class UtApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); gSetInInit = 7; }
    function getInitialView() { return [new WatchUi.View()]; }
}

function add(a as Number, b as Number) as Number { return a + b; }

(:test)
function testPass(logger as Test.Logger) as Boolean {
    logger.debug("adding");
    Test.assertEqual(add(2, 3), 5);
    Test.assertNotEqual(add(2, 3), 6);
    Test.assert(true);
    return true;
}

(:test)
function testAssertEqualFails(logger as Test.Logger) as Boolean {
    Test.assertEqual(add(2, 2), 5);
    return true;
}

(:test)
function testAssertMessageFails(logger as Test.Logger) as Boolean {
    Test.assertMessage(1 > 2, "one is not more than two");
    return true;
}

(:test)
function testReturnsFalse(logger as Test.Logger) as Boolean {
    return false;
}

(:test)
function testCrashes(logger as Test.Logger) as Boolean {
    var a = new [2];
    var x = a[add(3, 2)];
    return x == 1;
}

(:test)
function testTypesDiffer(logger as Test.Logger) as Boolean {
    Test.assertEqual(1, 1.0);
    return true;
}

(:test)
function testAppInitRan(logger as Test.Logger) as Boolean {
    Test.assertEqual(gSetInInit, 7);
    return true;
}
