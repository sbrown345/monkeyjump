import Toybox.Application;
import Toybox.System;
import Toybox.WatchUi;
import Toybox.Timer;

class PerfLintApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function getInitialView() {
        return [new PerfLintView(), new PerfLintDelegate()];
    }
}

class Sample {
    function initialize() {}
    function read(i) { return i + 1; }
}

class PerfLintView extends WatchUi.View {
    var fixed = 3;
    var changing = 0;
    var indirect = 0;
    var sample;
    var timer;

    function initialize() {
        View.initialize();
        sample = new Sample();
        timer = new Timer.Timer();
    }

    function onShow() {
        System.getDeviceSettings();
        timer.start(method(:tick), 100, false);
        if (DIAGNOSTICS) { System.println("debug only"); }
    }

    function tick() {
        System.println(patterns(2));
    }

    function updateIndirect() {
        indirect += 1;
    }

    function patterns(n) {
        var array = [1, 2, 3];
        var dict = {};
        var str = "";
        var sum = 0;
        for (var i = 0; i < array.size(); i++) {
            var x = fixed + fixed;
            changing += x;
            updateIndirect();
            sum += indirect + changing;
            for (var j = 0; stillRunning(j, n); j++) {
                var copy = [i, x];
                var entries = {:index => j};
                var literal = [4, 5];
                var constants = {:fixed => 1};
                var object = new Sample();
                var f = sample.read(j).toFloat();
                var k = f.toNumber();
                dict[k] = object.read(copy[0] + literal[1] + entries[:index] + constants[:fixed]);
                dict.put(j, k);
                array[j] = k;
                str = str + "x";
                sum += dict[k];
            }
        }
        return str + sum;
    }

    function stillRunning(i, n) {
        return i < n;
    }

    function unusedLogger() {
        System.println("unused");
    }

    function dynamic(callback) {
        return callback.invoke();
    }

    function onUpdate(dc) {
        Application.Storage.getValue("frame");
        bridge();
    }

    function bridge() {
        Application.Storage.setValue("watch", System.getDeviceSettings().screenWidth);
        Launch.start();
    }
}

class PerfLintDelegate extends WatchUi.InputDelegate {
    function initialize() { InputDelegate.initialize(); }

    function onKey(evt) {
        Launch.enter();
        return true;
    }

    function onSwipe(evt) {
        return recurseA(2);
    }

    function recurseA(n) {
        return n > 0 && recurseB(n - 1);
    }

    function recurseB(n) {
        return recurseA(n);
    }
}

module Launch {
    function start() { enter(); }
    function enter() {
        level1(
            0, 1, 2, 3, 4, 5, 6, 7, 8,
            9, 10, 11, 12, 13, 14, 15, 16, 17,
            18, 19, 20, 21, 22, 23, 24, 25, 26,
            27, 28, 29, 30, 31, 32, 33, 34, 35,
            36, 37, 38, 39, 40, 41, 42
        );
    }

    function level1(
            a0, a1, a2, a3, a4, a5, a6, a7, a8,
            a9, a10, a11, a12, a13, a14, a15, a16, a17,
            a18, a19, a20, a21, a22, a23, a24, a25, a26,
            a27, a28, a29, a30, a31, a32, a33, a34, a35,
            a36, a37, a38, a39, a40, a41, a42
    ) {
        level2(
            a0, a1, a2, a3, a4, a5, a6, a7, a8,
            a9, a10, a11, a12, a13, a14, a15, a16, a17,
            a18, a19, a20, a21, a22, a23, a24, a25, a26,
            a27, a28, a29, a30, a31, a32, a33, a34, a35,
            a36, a37, a38, a39, a40, a41, a42
        );
    }

    function level2(
            a0, a1, a2, a3, a4, a5, a6, a7, a8,
            a9, a10, a11, a12, a13, a14, a15, a16, a17,
            a18, a19, a20, a21, a22, a23, a24, a25, a26,
            a27, a28, a29, a30, a31, a32, a33, a34, a35,
            a36, a37, a38, a39, a40, a41, a42
    ) {
        level3(
            a0, a1, a2, a3, a4, a5, a6, a7, a8,
            a9, a10, a11, a12, a13, a14, a15, a16, a17,
            a18, a19, a20, a21, a22, a23, a24, a25, a26,
            a27, a28, a29, a30, a31, a32, a33, a34, a35,
            a36, a37, a38, a39, a40, a41, a42
        );
    }

    function level3(
            a0, a1, a2, a3, a4, a5, a6, a7, a8,
            a9, a10, a11, a12, a13, a14, a15, a16, a17,
            a18, a19, a20, a21, a22, a23, a24, a25, a26,
            a27, a28, a29, a30, a31, a32, a33, a34, a35,
            a36, a37, a38, a39, a40, a41, a42
    ) {
        level4(
            a0, a1, a2, a3, a4, a5, a6, a7, a8,
            a9, a10, a11, a12, a13, a14, a15, a16, a17,
            a18, a19, a20, a21, a22, a23, a24, a25, a26,
            a27, a28, a29, a30, a31, a32, a33, a34, a35,
            a36, a37, a38, a39, a40, a41, a42
        );
    }

    function level4(
            a0, a1, a2, a3, a4, a5, a6, a7, a8,
            a9, a10, a11, a12, a13, a14, a15, a16, a17,
            a18, a19, a20, a21, a22, a23, a24, a25, a26,
            a27, a28, a29, a30, a31, a32, a33, a34, a35,
            a36, a37, a38, a39, a40, a41, a42
    ) {
        level5(
            a0, a1, a2, a3, a4, a5, a6, a7, a8,
            a9, a10, a11, a12, a13, a14, a15, a16, a17,
            a18, a19, a20, a21, a22, a23, a24, a25, a26,
            a27, a28, a29, a30, a31, a32, a33, a34, a35,
            a36, a37, a38, a39, a40, a41, a42
        );
    }

    function level5(
            a0, a1, a2, a3, a4, a5, a6, a7, a8,
            a9, a10, a11, a12, a13, a14, a15, a16, a17,
            a18, a19, a20, a21, a22, a23, a24, a25, a26,
            a27, a28, a29, a30, a31, a32, a33, a34, a35,
            a36, a37, a38, a39, a40, a41, a42
    ) {
        System.println(a0 + a42);
    }
}

(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;
