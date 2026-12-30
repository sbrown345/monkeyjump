import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

const MAX_STEP_MS = 100;
// Long enough that a glance at a notification doesn't cost a reload.
const COVERED_MS = 1500;
const RETRY_MS = 700;
const DONE_MS = 1500;
const BEST_KEY = "best";
const CAMERA_BACK = 5.6;
const CAMERA_HIGH = 2.5;
// At speed the camera sinks by these metres and sees wider by these pixels at a metre away, all of it from FAST metres a second.
const CAMERA_SINKS = 0.35;
const CAMERA_WIDENS = 18.0;
const SLOW = 12.0;
const FAST = 40.0;
// Metres it falls back for each metre a second squared of pull, and comes closer under braking.
const CAMERA_LAGS = 0.045;
// The most pixels the picture shakes near top speed, and off the road.
const FAST_SHAKE = 1.3;
const GRASS_SHAKE = 2.6;
// How much of a hill the camera follows. The rest shows, as road rising or dropping ahead.
const CAMERA_NOD = 0.45;
// Radians of turn on the screen for each radian a second that the car turns.
const SHOWN_SPIN = 0.18;
// Radians the car turns on the screen as the front wheels do, before it has gone anywhere.
const SHOWN_STEER = 0.09;
// Parts of the way the camera swings behind the car each millisecond: slow enough that the car is seen to turn first.
const CAMERA_SWING = 0.0036;
// Where the brake is, in parts of the screen.
const BRAKE_FROM = 0.72;
const BRAKE_WIDE = 0.34;
// Nodes between lamps.
const TUNNEL_LAMPS = 4;
const VILLAGE_LAMPS = 8;
const BUMP_CUE = 1.5;

enum { WENT_LEFT = 1, WENT_RIGHT, BOTH_WAYS }
enum { AT_TITLE, AT_RACE, AT_PAUSE, AT_DONE }

class SwitchbackApp extends Application.AppBase {
    private var mView as SwitchbackView?;

    function initialize() {
        AppBase.initialize();
    }

    function onStop(state as Dictionary?) as Void {
        var view = mView;
        if (view != null) { view.pack(); }
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new SwitchbackView();
        mView = view;
        return [view, new SwitchbackInput(view)];
    }
}

class SwitchbackView extends WatchUi.View {
    var at as Number = AT_TITLE;
    var race as Race?;
    var track as Track?;
    var scene as Scene?;
    var sound as Sound?;
    var best as Number = 0;
    var botPlays as Boolean = false;
    var frozen as Boolean = false;
    var ready as Boolean = false;
    private var mBot as Bot = new Bot();
    private var mKit as Kit?;
    private var mCars as Cars?;
    private var mHud as Hud?;
    private var mCovered as Timer.Timer = new Timer.Timer();
    private var mLast as Number = 0;
    private var mRetryAt as Number = 0;
    private var mDoneFor as Number = 0;
    private var mHeading as Float = 0.0;
    private var mPitch as Float = 0.0;
    private var mHeight as Float = 0.0;
    // How high the car is now, and as the camera follows it.
    private var mLevel as Float = 0.0;
    private var mRoll as Float = 0.0;
    private var mYaw as Float = 0.0;
    // How far the camera is behind the car, and how fast the picture is set for, 0 to 1.
    private var mBack as Float = CAMERA_BACK;
    private var mFast as Float = 0.0;
    private var mSightSlope as Float = 0.46;
    private var mSnap as Boolean = true;
    private var mCounted as Number = 0;
    var middle as Number = 0;
    var brakeFrom as Number = 0;
    var brakeWide as Number = 0;
    // The ways the player has steered since the app started.
    var steered as Number = 0;
    private var mScreenHigh as Number = 0;
    private var mCare as Number = CALM;
    private var mRoofed as Boolean = false;
    private var mGate as Number = 0;

    function initialize() {
        View.initialize();
        var saved = Application.Storage.getValue(BEST_KEY);
        if (saved instanceof Number) { best = saved; }
    }

    function onLayout(dc as Graphics.Dc) as Void {
        var width = dc.getWidth();
        var height = dc.getHeight();
        mScreenHigh = height;
        middle = width / 2;
        // Never drawn. They are the only thing that hears a finger land and lift.
        // They overlap by a pixel: a touch on the edge between two zones reaches neither.
        var low = (height * BRAKE_FROM).toNumber();
        var side = (width * (1 - BRAKE_WIDE) / 2).toNumber();
        var half = width / 2;
        brakeFrom = low;
        brakeWide = width - 2 * side;
        setLayout([zone("left", 0, 0, half + 1, low + 1), zone("right", half, 0, width - half, low + 1), zone("brake left", 0, low, side + 1, height - low),
            zone("brake", side, low, width - 2 * side + 1, height - low), zone("brake right", width - side, low, side, height - low)] as Array<WatchUi.Drawable>);
        mHud = new Hud(width, height);
    }

    private function zone(name as String, x as Number, y as Number, wide as Number, high as Number) as WatchUi.Selectable {
        return new WatchUi.Selectable({:identifier => name, :locX => x, :locY => y, :width => wide, :height => high});
    }

    function onShow() as Void {
        mCovered.stop();
        mLast = System.getTimer();
        WatchUi.requestUpdate();
    }

    function onHide() as Void {
        if (at == AT_RACE) { pause(); }
        mCovered.start(method(:pack), COVERED_MS, false);
    }

    // Gives back the graphics memory, which an app under another one keeps otherwise. The race itself stays.
    function pack() as Void {
        mCovered.stop();
        scene = null;
        mCars = null;
        mKit = null;
        if (mHud != null) { (mHud as Hud).forget(); }
    }

    function pause() as Void {
        at = AT_PAUSE;
        (mHud as Hud).turnPage();
        if (race != null) { (race as Race).letGo(); }
    }

    private function enter() as Void {
        var made = new Race(track as Track);
        made.allWait = steered != BOTH_WAYS;
        race = made;
        mCars = new Cars(made.rivals);
        mSnap = true;
        mCounted = 0;
        mDoneFor = 0;
        mBot = new Bot();
    }

    // START or UP on any screen, or a finger on the title or the pause screen.
    function go() as Void {
        if (at == AT_RACE) {
            if (race != null) { (race as Race).start(); }
        } else if (at == AT_PAUSE) {
            at = AT_RACE;
            (mHud as Hud).turnPage();
        } else if (scene != null && (at == AT_TITLE || mDoneFor > DONE_MS)) {
            at = AT_RACE;
            (mHud as Hud).turnPage();
            enter();
        }
    }

    // Has the bot drive for the player, for testing. It needs no teaching.
    function letBot(bot as Boolean) as Void {
        if (bot) { steered = BOTH_WAYS; }
        botPlays = bot;
    }

    // Holds the camera still behind a car at a place, for measuring.
    function hold(node as Number, across as Float, degrees as Float) as Void {
        at = AT_RACE;
        var r = race as Race;
        r.car.put(node, across);
        r.car.heading += Math.toRadians(degrees).toFloat();
        r.ms = 1000;
        frozen = true;
        mSnap = true;
        for (var i = 0; i < RIVALS; i++) {
            r.rivals[i].put(node + 4 + 3 * i, i % 2 == 0 ? 2.2 : -2.2);
        }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        try {
            if (scene == null) {
                load(dc);
            } else {
                play(dc, race as Race);
            }
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            pack();
            mRetryAt = System.getTimer() + RETRY_MS;
        }
        WatchUi.requestUpdate();
    }

    private function load(dc as Graphics.Dc) as Void {
        var hud = mHud as Hud;
        var t = track;
        if (t == null || System.getTimer() < mRetryAt) {
            hud.loading(dc, 0.0);
            if (mRetryAt > 0) { hud.waiting(dc); }
            if (t == null) { track = new Track(); }
            return;
        }
        var kit = mKit;
        if (kit == null) {
            kit = new Kit(t.stretches, t.slants, t.views, t.cars, t.carShade);
            mKit = kit;
        }
        kit.load();
        hud.loading(dc, kit.done.toFloat() / kit.steps());
        if (mRetryAt > 0) { hud.waiting(dc); }
        if (sound == null) { sound = new Sound(); }
        (sound as Sound).idle();
        if (kit.done < kit.steps()) { return; }
        hud.prepare(dc);
        scene = new Scene(t, kit, dc.getWidth(), dc.getHeight());
        if (race == null) {
            enter();
        } else {
            mCars = new Cars((race as Race).rivals);
        }
        mRetryAt = 0;
        mSnap = true;
        mLast = System.getTimer();
        ready = true;
    }

    private function play(dc as Graphics.Dc, r as Race) as Void {
        var now = System.getTimer();
        var ms = now - mLast;
        mLast = now;
        if (ms > MAX_STEP_MS) { ms = MAX_STEP_MS; }
        if (!frozen && at != AT_PAUSE) {
            if (at == AT_TITLE || botPlays || r.done) {
                mBot.advance(r);
            } else if (r.moving && r.turn != 0.0) {
                steered |= r.turn < 0 ? WENT_LEFT : WENT_RIGHT;
            }
            r.step(ms);
        }
        aim(r, ms);
        var s = scene as Scene;
        s.draw(dc, mCars as Cars, r.car.total);
        var hud = mHud as Hud;
        if (at == AT_RACE) { hud.dials(dc, r); }
        s.send(dc);
        player(dc, s, r, ms);
        hud.over(dc, self, r);
        // What the picture doesn't wait for, while the GPU still draws it.
        if (!frozen && at != AT_PAUSE) {
            r.think(ms);
            hear(r);
            buzz(r);
            if (r.done) { finish(r, ms); }
        } else if (sound != null) {
            (sound as Sound).idle();
        }
    }

    private function finish(r as Race, ms as Number) as Void {
        if (at == AT_TITLE) {
            enter();
            return;
        }
        if (mDoneFor == 0) {
            for (var i = 0; i < r.laps.size(); i++) {
                if (best == 0 || r.laps[i] < best) { best = r.laps[i]; }
            }
            Application.Storage.setValue(BEST_KEY, best);
        }
        mDoneFor += ms;
        if (mDoneFor > DONE_MS) { at = AT_DONE; }
    }

    // At the braking point the watch shakes the wrist, for a driver who looks at the road.
    private function buzz(r as Race) as Void {
        var care = r.care;
        if (care == BRAKE_NOW && mCare != BRAKE_NOW && !r.braking && at == AT_RACE && Attention has :vibrate) {
            Attention.vibrate([new Attention.VibeProfile(70, 120)] as Array<Attention.VibeProfile>);
        }
        mCare = care;
    }

    private function hear(r as Race) as Void {
        var s = sound;
        if (s == null) { return; }
        if (at == AT_TITLE) {
            s.idle();
        } else if (r.ms < 0) {
            var count = (r.ms + COUNT_MS) / 1000 + 1;
            if (count != mCounted) { s.cue(CUE_COUNT); }
            mCounted = count;
        } else if (mCounted < 9) {
            s.cue(CUE_GO);
            mCounted = 9;
        } else if (r.car.hit > BUMP_CUE) {
            s.crash();
        } else if (r.lap != mCounted - 8 && r.lap > 1) {
            mCounted = r.lap + 8;
            s.cue(r.done ? CUE_END : CUE_LAP);
        } else if (!r.done) {
            var car = r.car;
            // Something overhead: the gate over the line, and both ends of the tunnel.
            var flags = (track as Track).flags;
            var roofed = (flags[car.node / 2] & ROOFED) != 0;
            var gate = car.total / NODES;
            if (r.passed || roofed != mRoofed || gate != mGate) { s.whoosh(car); }
            mRoofed = roofed;
            mGate = gate;
            s.engine(car, !r.braking);
        }
        r.car.hit = 0.0;
    }

    // Rides behind the car and looks where it's going, so that a slide shows its side.
    private function aim(r as Race, ms as Number) as Void {
        var car = r.car;
        var t = track as Track;
        var s = scene as Scene;
        var way = car.heading + (car.speed > 4 ? 0.7 * Math.atan2(car.slide, car.speed).toFloat() : 0.0);
        var node = car.node;
        var hs = t.hs;
        var slope = (hs[(node + 5) % NODES] - hs[(node + NODES - 1) % NODES]) / (6 * NODE_STEP);
        var level = car.height();
        mLevel = level;
        var lean = car.swing * 0.006 + car.steer * 0.02;
        if (mSnap) {
            mHeading = way;
            mPitch = slope;
            mHeight = level;
            mRoll = 0.0;
            mSnap = false;
        }
        var part = ms * CAMERA_SWING;
        var to = mHeading;
        var off = way - to;
        if (off > TURN / 2 || off < -TURN / 2) { off -= Math.floor(off / TURN + 0.5).toFloat() * TURN; }
        to += off * part;
        mHeading = to;
        part = ms * 0.009;
        if (part > 1) { part = 1.0; }
        var pitch = mPitch;
        pitch += (slope - pitch) * part * 0.7;
        mPitch = pitch;
        var high = mHeight;
        high += (level - high) * part;
        mHeight = high;
        var roll = mRoll;
        mRoll = roll + (lean - roll) * part;
        var speed = car.speed;
        var fast = (speed - SLOW) / (FAST - SLOW);
        if (fast < 0) { fast = 0.0; }
        if (fast > 1) { fast = 1.0; }
        part = ms * 0.004;
        fast = mFast + (fast - mFast) * part;
        mFast = fast;
        var back = mBack;
        back += (CAMERA_BACK + car.pull * CAMERA_LAGS - back) * part;
        mBack = back;
        s.back = back;
        var focal = FOCAL - CAMERA_WIDENS * fast;
        s.focal = focal;
        s.metresSeenASidePerMetre = middle / focal;
        var shake = car.onGrass ? (speed < 15 ? speed / 15 : 1.0) * GRASS_SHAKE : fast > 0.8 ? (fast - 0.8) * 5 * FAST_SHAKE : 0.0;
        if (shake != 0) { shake *= Math.sin(mLast % 10000 * 0.09).toFloat(); }
        s.heading = to;
        var sin = Math.sin(to).toFloat();
        var cos = Math.cos(to).toFloat();
        s.sin = sin;
        s.cos = cos;
        s.x = car.x - back * sin;
        s.y = car.y - back * cos;
        s.h = high + CAMERA_HIGH - CAMERA_SINKS * fast - back * pitch * 0.5;
        s.horizon = HORIZON * mScreenHigh + pitch * CAMERA_NOD * focal + shake;
        s.node = (node + NODES - 1) % NODES;
    }

    private function player(dc as Graphics.Dc, s as Scene, r as Race, ms as Number) as Void {
        var car = r.car;
        var node = car.node;
        var down = s.h - mLevel;
        // Shown more than it is, or a car seen from behind looks as if it drove straight on.
        var yaw = car.heading - s.heading + SHOWN_SPIN * car.spin + SHOWN_STEER * car.steer;
        if (yaw > TURN / 2 || yaw < -TURN / 2) { yaw -= Math.floor(yaw / TURN + 0.5).toFloat() * TURN; }
        var part = ms * 0.014;
        if (part > 1) { part = 1.0; }
        yaw = mYaw + (yaw - mYaw) * part;
        mYaw = yaw;
        s.glow(dc, yaw * 0.4);
        // Braking drops the nose and shows more of the roof.
        var t = track as Track;
        var slope = (t.hs[(node + 1) % NODES] - t.hs[node]) / NODE_STEP;
        mSightSlope += (down / s.back + slope - car.pull * 0.006 - mSightSlope) * part;
        var piece = t.pieces[node / 2];
        var flags = t.flags[node / 2];
        var tint = piece[0];
        var sweep = -1.0;
        if (flags != 0) {
            var every = flags == ROOFED ? TUNNEL_LAMPS : VILLAGE_LAMPS;
            // The village's lamps stand on the second of every four sections.
            var passed = (node + car.past + every - (flags == ROOFED ? 0 : 2)) / every;
            passed -= passed.toNumber();
            if (passed < 0.6) { sweep = passed / 0.6; }
            if (flags == ROOFED) {
                var bright = 1 - 0.42 * passed;
                tint = (255 * bright).toNumber() << 16 | (222 * bright).toNumber() << 8 | (175 * bright).toNumber();
            }
        }
        s.player(dc, down, yaw, mSightSlope, mRoll, tint, r.braking, sweep);
        if (car.speed > 6) {
            if (car.rubs != 0) {
                s.spray(dc, down, car.rubs, true, mLast);
            } else if (car.onGrass) {
                s.spray(dc, down, car.across < 0 ? -1 : 1, false, mLast);
            }
        }
    }
}

class SwitchbackInput extends WatchUi.BehaviorDelegate {
    private var mView as SwitchbackView;
    private var mZone as String = "";

    function initialize(view as SwitchbackView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onKeyPressed(event as WatchUi.KeyEvent) as Boolean {
        var key = event.getKey();
        var view = mView;
        var racing = view.at == AT_RACE;
        if (key == WatchUi.KEY_UP) {
            if (!racing) { view.go(); }
            if (racing && view.race != null) { (view.race as Race).gas(true); }
            return true;
        }
        if (key == WatchUi.KEY_ENTER || (key == WatchUi.KEY_DOWN && view.at == AT_TITLE)) {
            view.go();
            return true;
        }
        if (key != WatchUi.KEY_DOWN) { return false; }
        if (view.at == AT_PAUSE && view.sound != null) { (view.sound as Sound).toggle(); }
        if (racing && view.race != null) { (view.race as Race).brake(); }
        return true;
    }

    // The watch lets go of a long UP as KEY_MENU.
    function onKeyReleased(event as WatchUi.KeyEvent) as Boolean {
        var key = event.getKey();
        if (key != WatchUi.KEY_UP && key != WatchUi.KEY_MENU) { return false; }
        if (mView.race != null) { (mView.race as Race).gas(false); }
        return true;
    }

    function onMenu() as Boolean {
        return true;
    }

    function onBack() as Boolean {
        if (mView.at != AT_RACE) { return false; }
        mView.pause();
        return true;
    }

    function onSelectable(event as WatchUi.SelectableEvent) as Boolean {
        var zone = event.getInstance();
        var landed = zone.getState() == :stateHighlighted;
        if (landed && (mView.at == AT_TITLE || mView.at == AT_PAUSE)) { mView.go(); }
        var r = mView.race;
        if (r == null || mView.at != AT_RACE) { return true; }
        var name = zone.identifier as String;
        if (landed) {
            mZone = name;
            r.turn = name.find("left") != null ? -1.0 : name.find("right") != null ? 1.0 : 0.0;
            r.pedal = name.find("brake") != null;
        } else if (name.equals(mZone)) {
            r.turn = 0.0;
            r.pedal = false;
        }
        return true;
    }

    // A finger that slides into another zone lights nothing.
    function onDrag(event as WatchUi.DragEvent) as Boolean {
        var r = mView.race;
        if (r == null || mView.at != AT_RACE) { return false; }
        var at = event.getCoordinates();
        var lifted = event.getType() == WatchUi.DRAG_TYPE_STOP;
        var off = at[0] - mView.middle;
        r.pedal = !lifted && at[1] >= mView.brakeFrom;
        r.turn = lifted || (r.pedal && off.abs() * 2 < mView.brakeWide) ? 0.0 : off < 0 ? -1.0 : 1.0;
        return true;
    }
}
