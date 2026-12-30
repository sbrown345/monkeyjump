import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

const MAX_STEP_MS = 120;
// Long enough that a glance at a notification doesn't cost a reload.
const COVERED_MS = 1500;
const RETRY_MS = 700;
const DOWN_MS = 900;
const WORDS_MS = 2200;
const HINT_MS = 4200;
const BEST_KEY = "best";
// The camera looks this far below the way the plane goes, in radians.
const LOOKS_DOWN = 0.09;
// How much of a climb the camera follows. The rest shows, as the plane's nose going up.
const CAMERA_NOD = 0.7;
const CAMERA_LOWEST = 2.2;

enum { AT_READY, AT_FLIGHT, AT_PAUSE, AT_DOWN }

class SkylarkApp extends Application.AppBase {
    private var mView as SkylarkView?;

    function initialize() {
        AppBase.initialize();
    }

    function onStop(state as Dictionary?) as Void {
        var view = mView;
        if (view != null) { view.pack(); }
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new SkylarkView();
        mView = view;
        return [view, new SkylarkInput(view)];
    }
}

class SkylarkView extends WatchUi.View {
    var at as Number = AT_READY;
    var land as Land?;
    var flight as Flight?;
    var course as Course = new Course();
    var scene as Scene?;
    private var mNext as Scene?;
    var sound as Sound?;
    var best as Number = 0;
    var ready as Boolean = false;
    var words as String?;
    var more as String?;
    var wordsColour as Number = PALE;
    // The camera: where it is and points, how far it leans, and how far it looks up.
    var x as Float = 0.0;
    var y as Float = 0.0;
    var h as Float = 0.0;
    var heading as Float = 0.0;
    var lean as Float = 0.0;
    var nod as Float = 0.0;
    private var mThings as Things?;
    private var mPlane as Plane?;
    private var mHud as Hud?;
    private var mCovered as Timer.Timer = new Timer.Timer();
    private var mLast as Number = 0;
    private var mRetryAt as Number = 0;
    private var mWordsFor as Number = 0;
    private var mDownFor as Number = 0;
    private var mHints as Number = 0;
    private var mTurning as Float = 0.0;
    private var mSnap as Boolean = true;
    private var mEven as Boolean = false;
    private var mLoads as Boolean = false;
    private var mTurns as Number = 0;

    function initialize() {
        View.initialize();
        var saved = Application.Storage.getValue(BEST_KEY);
        if (saved instanceof Number) { best = saved; }
    }

    function onLayout(dc as Graphics.Dc) as Void {
        var width = dc.getWidth();
        var height = dc.getHeight();
        // Never drawn. They are the only thing that hears a finger land and lift.
        // They overlap by a pixel: a touch on the edge between two zones reaches neither.
        var zones = [] as Array<WatchUi.Drawable>;
        for (var j = 0; j < 3; j++) {
            for (var i = 0; i < 3; i++) {
                var left = width * i * 36 / 100 - (i == 2 ? width * 8 / 100 : 0);
                var top = height * j * 36 / 100 - (j == 2 ? height * 8 / 100 : 0);
                zones.add(new WatchUi.Selectable({:identifier => j * 3 + i, :locX => left, :locY => top, :width => width * (i == 1 ? 28 : 36) / 100 + 2, :height => height * (j == 1 ? 28 : 36) / 100 + 2}));
            }
        }
        setLayout(zones);
        mHud = new Hud(width, height);
    }

    function onShow() as Void {
        mCovered.stop();
        mLast = System.getTimer();
        WatchUi.requestUpdate();
    }

    function onHide() as Void {
        if (at == AT_FLIGHT) { pause(); }
        mCovered.start(method(:pack), COVERED_MS, false);
    }

    // Gives back the graphics memory, which an app under another one keeps otherwise. The flight itself stays.
    function pack() as Void {
        mCovered.stop();
        scene = null;
        mNext = null;
        mThings = null;
        mPlane = null;
        if (land != null) { (land as Land).forget(); }
        if (mHud != null) { (mHud as Hud).forget(); }
    }

    function pause() as Void {
        at = AT_PAUSE;
        steer(0, 0);
    }

    function steer(turn as Number, pull as Number) as Void {
        var f = flight;
        if (f != null) {
            f.turn = turn;
            f.pull = pull;
        }
    }

    // Any button but BACK, or a finger, when nobody is flying. Returns whether it was needed.
    function wake() as Boolean {
        var f = flight;
        if (f == null || scene == null) { return true; }
        if (at == AT_PAUSE) {
            at = AT_FLIGHT;
        } else if (at == AT_READY) {
            at = AT_FLIGHT;
            f.power = POWER_STEPS;
            f.flaps = true;
            mHints = 0;
            say("FULL POWER", "HOLD A SIDE TO TURN", GOLD, HINT_MS);
        } else if (at == AT_DOWN) {
            if (mDownFor > DOWN_MS) { again(); }
        } else {
            return false;
        }
        return true;
    }

    // Back into the air at the last gate, or on the runway if there was none.
    private function again() as Void {
        var f = flight as Flight;
        var n = course.next;
        if (n == 0) {
            f.stand();
            f.power = POWER_STEPS;
            f.flaps = true;
        } else {
            var g = course.gates[n - 1];
            f.fly([g[0], g[1], g[2] < 50 ? 50.0 : g[2]] as Array<Float>, g[3]);
        }
        at = AT_FLIGHT;
        words = null;
        jump();
    }

    function home() as Void {
        (flight as Flight).stand();
        course.restart();
        at = AT_READY;
        words = null;
        jump();
    }

    function setUp() as Void {
        var f = flight as Flight;
        f.setUp();
        if (f.state == ON_GROUND) {
            if (course.done() && course.onRunway) { course.restart(); }
        } else if (f.flaps) {
            say("LANDING", "FLAPS DOWN, LOW POWER", GOLD, WORDS_MS);
        } else {
            say("FULL POWER", null, GOLD, WORDS_MS);
        }
    }

    private function say(what as String, under as String?, colour as Number, ms as Number) as Void {
        words = what;
        more = under;
        wordsColour = colour;
        mWordsFor = ms;
    }

    // Puts the plane somewhere, for testing: metres and degrees.
    function put(east as Numeric, north as Numeric, up as Numeric, degrees as Numeric) as Void {
        (flight as Flight).fly([east.toFloat(), north.toFloat(), up.toFloat()] as Array<Float>, Math.toRadians(degrees).toFloat());
        at = AT_FLIGHT;
        words = null;
        mHints = 9;
        jump();
    }

    // The plane is somewhere else: brings in the land there before it is shown.
    private function jump() as Void {
        var s = scene;
        if (s == null) { return; }
        s.leave();
        mNext = s;
        scene = null;
        ready = false;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        try {
            if (scene == null) {
                load(dc);
            } else {
                play(dc, flight as Flight);
            }
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            pack();
            mRetryAt = System.getTimer() + RETRY_MS;
        }
        WatchUi.requestUpdate();
    }

    private function load(dc as Graphics.Dc) as Void {
        var hud = mHud as Hud;
        var l = land;
        if (l == null || System.getTimer() < mRetryAt) {
            hud.loading(dc, 0.0);
            if (mRetryAt > 0) { hud.waiting(dc); }
            if (l == null) { land = new Land(); }
            return;
        }
        var things = mThings;
        if (things == null) {
            things = new Things(l, dc.getWidth());
            mThings = things;
        }
        var all = l.steps() + things.steps();
        hud.loading(dc, mNext == null ? l.done.toFloat() / all : 1.0);
        if (mRetryAt > 0) { hud.waiting(dc); }
        if (sound == null) { sound = new Sound(); }
        (sound as Sound).idle();
        if (l.done < l.steps()) {
            l.load();
            return;
        }
        if (l.done < all) {
            things.load(l.done - l.steps());
            l.done++;
            return;
        }
        var next = mNext;
        if (next == null) {
            hud.prepare(dc);
            mPlane = new Plane();
            next = new Scene(l, dc.getWidth());
            mNext = next;
            return;
        }
        if (flight == null) {
            var f = new Flight(l);
            f.stand();
            flight = f;
        }
        mSnap = true;
        look(flight as Flight, 0.0);
        if (!next.settle(x, y, h, heading)) { return; }
        mNext = null;
        scene = next;
        mRetryAt = 0;
        mSnap = true;
        mLast = System.getTimer();
        ready = true;
    }

    private function play(dc as Graphics.Dc, f as Flight) as Void {
        var now = System.getTimer();
        var ms = now - mLast;
        mLast = now;
        if (ms > MAX_STEP_MS) { ms = MAX_STEP_MS; }
        if (at == AT_FLIGHT) {
            var ox = f.x;
            var oy = f.y;
            f.step(ms / 1000.0);
            if (f.state == IN_AIR && meetsBridge(ox, oy, f.x, f.y, f.h)) { f.crash(HIT_BRIDGE); }
            tell(f, f.touched);
            if (words != null) {
                mWordsFor -= ms;
                if (mWordsFor <= 0) { words = null; }
            }
        } else {
            if (at == AT_DOWN) { mDownFor += ms; }
            if (sound != null) { (sound as Sound).idle(); }
        }
        var s = scene as Scene;
        look(f, ms / 1000.0);
        var soon = f.state == ON_GROUND || at != AT_FLIGHT ? 0.0 : s.far.lead();
        // Where the bank that is held will take it, not only where it turns now.
        var turning = f.state != IN_AIR ? 0.0 : mTurning * 0.7 + (f.turn == 0 ? 0.0 : f.turn * 14.0 / f.speed) * 0.3;
        var way = heading + turning * soon / 2;
        var plane = mPlane as Plane;
        // The slow work takes turns, one job a frame: a new sound, a new look of the plane, the plans of the ground, and the far land with whatever has to be loaded.
        var snd = sound as Sound;
        var busy = plane.choose(f, lean, h - f.h) || snd.started;
        snd.started = false;
        if (!busy) {
            mEven = !mEven;
            if (!mEven) {
                mTurns = (mTurns + 1) % (turning.abs() > TURNING || s.busy() ? 4 : 2);
                mLoads = mTurns == 0 && !s.far.late(heading, turning);
            }
        }
        var spare = !busy && !mEven && !s.follow(x, y, h, heading, mLoads);
        if (spare || (mEven && !busy && turning.abs() > TURNING)) {
            s.ahead(x + f.speed * soon * Math.sin(way).toFloat(), y + f.speed * soon * Math.cos(way).toFloat(), h + f.speed * soon * Math.sin(f.climb).toFloat(), heading, turning, spare);
        }
        s.draw(dc, x, y, h, heading, -lean, FOCAL * Math.tan(nod - LOOKS_DOWN).toFloat(), mEven && !busy);
        (mThings as Things).draw(dc, s, x, y, h, heading, course);
        plane.shadow(dc, s, f, land as Land, h, x, y);
        if (f.state != CRASHED) { plane.draw(dc, s, f, lean, h - f.h, at == AT_FLIGHT ? ms : 0); }
        if (f.state == CRASHED) { burst(dc, s, f); }
        (mHud as Hud).over(dc, self, f, course, s);
    }

    private function look(f as Flight, dt as Float) as Void {
        if (mSnap) {
            mSnap = false;
            heading = wrapped(f.heading);
            lean = f.bank * CAMERA_LEAN;
            nod = f.climb * CAMERA_NOD;
            mTurning = 0.0;
        }
        var part = dt * 2.9;
        var turned = wrapped(f.heading - heading) * (part > 1 ? 1.0 : part);
        heading = wrapped(heading + turned);
        if (dt > 0) { mTurning += (turned / dt - mTurning) * 0.4; }
        part = dt * 9;
        if (part > 1) { part = 1.0; }
        lean += (f.bank * CAMERA_LEAN - lean) * part;
        nod += (f.climb * CAMERA_NOD - nod) * part * 0.6;
        x = f.x - CAMERA_BACK * Math.sin(heading).toFloat();
        y = f.y - CAMERA_BACK * Math.cos(heading).toFloat();
        h = f.h + CAMERA_UP - CAMERA_BACK * Math.sin(nod).toFloat();
        var least = (land as Land).height(x, y) + CAMERA_LOWEST;
        if (h < least) { h = least; }
    }

    private function burst(dc as Graphics.Dc, s as Scene, f as Flight) as Void {
        var t = mDownFor / 1000.0;
        if (t > 2.5) { return; }
        var half = dc.getWidth() / 2;
        var low = s.level + FOCAL * (h - f.h) / CAMERA_BACK;
        var wet = f.hit == HIT_WATER;
        for (var i = 0; i < 9; i++) {
            var a = i * 0.7 + 0.3;
            var far = (30 + 9 * (i % 4)) * (1 - 1 / (1 + 6 * t));
            var px = Math.cos(a).toFloat() * far * 1.5;
            var py = low - (Math.sin(a).toFloat().abs()) * far * 1.6 - (wet ? 0 : 26 * t);
            var size = (wet ? 13 : 22) * (0.4 + t) * (i % 3 + 2) / 3;
            var thin = (200 * (1 - t / 2.5)).toNumber();
            var hot = t < 0.35 && i % 2 == 0;
            dc.setFill(wet ? Graphics.createColor(thin, 214, 228, 244) : hot ? Graphics.createColor(thin, 255, 170, 60) : Graphics.createColor(thin, 62 + 8 * i, 58 + 7 * i, 56 + 7 * i));
            dc.fillCircle(half + s.rollCos * px - s.rollSin * py, half + s.rollSin * px + s.rollCos * py, size);
        }
    }

    private function tell(f as Flight, met as Boolean) as Void {
        var s = sound as Sound;
        if (f.state == CRASHED) {
            at = AT_DOWN;
            mDownFor = 0;
            say(f.hit == HIT_WATER ? "IN THE WATER" : f.hit == HIT_TREES ? "IN THE TREES" : f.hit == HIT_BRIDGE ? "THE VIADUCT" : "CRASHED", "TAP TO FLY AGAIN", RED, HINT_MS);
            s.cue(f.hit == HIT_WATER ? CUE_SPLASH : CUE_CRASH, 700);
            buzz(100, 300);
            return;
        }
        if (met) {
            land_(f, s);
            return;
        }
        var did = course.check(f);
        if (did == GATE_TAKEN) {
            say(course.taken + " OF " + course.gates.size(), course.done() ? "NOW LAND ON THE RUNWAY" : null, GOLD, course.done() ? HINT_MS : WORDS_MS);
            s.cue(CUE_GATE, 450);
            buzz(60, 80);
        } else if (did == GATE_MISSED) {
            say("MISSED", course.done() ? "NOW LAND ON THE RUNWAY" : "ON TO THE NEXT", PALE, WORDS_MS);
            s.cue(CUE_MISSED, 350);
        } else {
            s.engine(f);
        }
        if (words == null && mHints < 2 && f.state == IN_AIR && f.above > 12) {
            mHints++;
            if (mHints == 1) {
                say("IN THE AIR", "HOLD TOP OR BOTTOM", GOLD, HINT_MS);
            } else {
                say("GOLD RINGS", "FOLLOW THE ARROW", GOLD, HINT_MS);
            }
        }
    }

    private function land_(f as Flight, s as Sound) as Void {
        course.touch(f);
        s.cue(course.onRunway ? CUE_LANDED : CUE_TOUCH, course.onRunway ? 1100 : 450);
        buzz(80, 120);
        var under = course.sink.format("%.1f") + " M/S DOWN, " + course.askew + "\u00B0 OFF";
        if (!course.onRunway) {
            say("DOWN SAFELY", "START TAKES OFF", PALE, HINT_MS);
            return;
        }
        if (course.done()) {
            var got = course.score();
            say(got > best ? "BEST: " + got : "SCORE " + got, under, GREEN, HINT_MS * 2);
            if (got > best) {
                best = got;
                Application.Storage.setValue(BEST_KEY, best);
            }
        } else {
            say("LANDING " + course.marks, under, GREEN, HINT_MS);
        }
    }

    private function buzz(strong as Number, ms as Number) as Void {
        if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(strong, ms)] as Array<Attention.VibeProfile>); }
    }
}

class SkylarkInput extends WatchUi.BehaviorDelegate {
    private var mView as SkylarkView;
    private var mZone as Number = -1;

    function initialize(view as SkylarkView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onKeyPressed(event as WatchUi.KeyEvent) as Boolean {
        var key = event.getKey();
        var view = mView;
        if (key != WatchUi.KEY_ENTER && key != WatchUi.KEY_UP && key != WatchUi.KEY_DOWN) { return false; }
        if (view.at == AT_PAUSE && view.scene != null && key != WatchUi.KEY_ENTER) {
            if (key == WatchUi.KEY_UP) {
                view.home();
            } else if (view.sound != null) {
                (view.sound as Sound).toggle();
            }
            return true;
        }
        if (view.wake()) { return true; }
        if (key == WatchUi.KEY_ENTER) {
            view.setUp();
        } else {
            (view.flight as Flight).throttle(key == WatchUi.KEY_UP ? 1 : -1);
        }
        return true;
    }

    function onBack() as Boolean {
        if (mView.at == AT_FLIGHT || mView.at == AT_DOWN) {
            if (mView.at == AT_DOWN) { mView.home(); } else { mView.pause(); }
            return true;
        }
        return false;
    }

    function onSelectable(event as WatchUi.SelectableEvent) as Boolean {
        var zone = event.getInstance();
        var which = zone.identifier as Number;
        if (zone.getState() == :stateHighlighted) {
            mZone = which;
            mView.wake();
            if (mView.at == AT_FLIGHT) { mView.steer(which % 3 - 1, 1 - which / 3); }
        } else if (which == mZone) {
            mZone = -1;
            mView.steer(0, 0);
        }
        return true;
    }
}
