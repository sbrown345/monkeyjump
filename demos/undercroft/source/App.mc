import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

const MAX_STEP_MS = 90;
const SIDE_PART = 0.32;
const LOW_PART = 0.80;
// Long enough that a glance at a notification doesn't cost a reload.
const COVERED_MS = 1500;
const RETRY_MS = 700;
// After this many tries it says what is wrong, and goes on trying.
const GIVES_UP = 3;
const ENDED_MS = 900;
const CLIMB_MS = 2600;
// Behind the card, pictures are loaded for this long before the bar is drawn again.
const LOADS_MS = 90;
const NAMES = ["THE OSSUARY", "THE CELLARS", "THE CHAPEL"] as Array<String>;
const BOB = 5;
const BEST_KEY = "best";
// Oil the player has at least on a new floor.
const LEAST_OIL = 60.0;
const BEATS_FROM = 4.0;

enum { AT_TITLE, AT_PLAY, AT_PAUSE, AT_CAUGHT, AT_CLIMB, AT_OUT }

class UndercroftApp extends Application.AppBase {
    private var mView as UndercroftView?;

    function initialize() {
        AppBase.initialize();
    }

    function onStop(state as Dictionary?) as Void {
        var view = mView;
        if (view != null) { view.pack(); }
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new UndercroftView();
        mView = view;
        return [view, new UndercroftInput(view)];
    }
}

class UndercroftView extends WatchUi.View {
    var at as Number = AT_TITLE;
    var world as World?;
    var walls as Walls?;
    var number as Number = 0;
    var frozen as Boolean = false;
    var botPlays as Boolean = false;
    var sound as Sound?;
    var light as Light = new Light();
    var best as Number = 0;
    // Milliseconds and notes of the floors before this one.
    var pastMs as Number = 0;
    var notes as Number = 0;
    // By kind of creature, whether this game's player has been noticed and grabbed by one.
    var met as Array<Boolean> = [false, false] as Array<Boolean>;
    var grabbed as Array<Boolean> = [false, false] as Array<Boolean>;
    // The place of the ground's picture, as Ground counts them.
    var phase as Number = 0;
    // The last frame's length, for DevTools.
    var frameMs as Number = 0;
    private var mBot as Bot = new Bot();
    private var mFailed as Number = 0;
    private var mKit as Kit?;
    private var mCast as Cast?;
    private var mGround as Ground?;
    private var mScreens as Screens?;
    private var mCovered as Timer.Timer = new Timer.Timer();
    private var mLast as Number = 0;
    private var mRetryAt as Number = 0;
    private var mEndedAt as Number = 0;
    private var mBeat as Number = 0;
    // The floor whose stairs are being climbed, whether its climb is over, and whether the player wants to go on.
    private var mFrom as Number = 0;
    private var mClimbed as Boolean = false;
    private var mGoOn as Boolean = false;
    private var mOil as Float = FULL_OIL;

    function initialize() {
        View.initialize();
        var saved = Application.Storage.getValue(BEST_KEY);
        if (saved instanceof Number) { best = saved; }
    }

    function onLayout(dc as Graphics.Dc) as Void {
        var width = dc.getWidth();
        var height = dc.getHeight();
        var side = (width * SIDE_PART).toNumber();
        var low = (height * LOW_PART).toNumber();
        // Never drawn. They are the only thing that hears a finger land and lift.
        setLayout([
            zone("left", 0, 0, side, height), zone("right", width - side, 0, side, height),
            zone("ahead", side, 0, width - 2 * side, low), zone("back", side, low, width - 2 * side, height - low)
        ] as Array<WatchUi.Drawable>);
        mScreens = new Screens(width, height);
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
        if (at == AT_PLAY) { pause(); }
        mCovered.start(method(:pack), COVERED_MS, false);
    }

    // Gives back the graphics memory, which an app under another one keeps otherwise. The game itself stays.
    function pack() as Void {
        mCovered.stop();
        leave();
        mKit = null;
        if (mScreens != null) { (mScreens as Screens).forget(); }
    }

    private function leave() as Void {
        walls = null;
        mGround = null;
        mCast = null;
    }

    function pause() as Void {
        at = AT_PAUSE;
        if (world != null) { (world as World).held = MOVE_NONE; }
    }

    private function enter(n as Number) as Void {
        var w = world;
        var level = w != null && number == n ? w.level : null;
        world = null;
        w = null;
        if (level == null) { level = new Level(n); }
        number = n;
        if (mKit != null && (mKit as Kit).floor != n) { leave(); }
        light.enter(n);
        w = new World(level, met, grabbed);
        w.oil = mOil;
        w.say(level.name);
        world = w;
        mBot = new Bot();
        at = AT_PLAY;
        mLast = System.getTimer();
    }

    // START, on any screen.
    function go() as Void {
        var w = world;
        if (at == AT_PLAY) {
            if (w == null || walls == null) { return; }
            if (w.reading != null) {
                w.reading = null;
                w.notesRead++;
            } else {
                w.toggleLamp();
            }
            return;
        }
        if (at == AT_CLIMB) {
            if (mClimbed) { mGoOn = true; } else if (System.getTimer() - mEndedAt > LOADS_MS) { mClimbed = true; }
            return;
        }
        if (at == AT_OUT) {
            if (System.getTimer() - mEndedAt > ENDED_MS) { at = AT_TITLE; }
            return;
        }
        if (walls == null || System.getTimer() - mEndedAt < ENDED_MS) { return; }
        if (at == AT_PAUSE) {
            at = AT_PLAY;
        } else if (at == AT_TITLE) {
            pastMs = 0;
            notes = 0;
            met = [false, false] as Array<Boolean>;
            grabbed = [false, false] as Array<Boolean>;
            mOil = FULL_OIL;
            enter(0);
        } else if (at == AT_CAUGHT) {
            pastMs += (w as World).ms;
            enter(number);
        }
    }

    // Starts on a floor, for testing.
    function begin(n as Number, bot as Boolean) as Void {
        botPlays = bot;
        mOil = FULL_OIL;
        enter(n);
    }

    // Has the bot play for the player, for testing.
    function letBot(bot as Boolean) as Void {
        botPlays = bot;
    }

    // Opens every door and sets the oil, for measuring.
    function furnish(oil as Number) as Void {
        var w = world as World;
        for (var i = 0; i < w.doors.size(); i++) { w.doors[i].open = 1.0; }
        w.oil = oil.toFloat();
        w.lit = oil > 0;
    }

    // As if every creature had noticed the player before, for testing.
    function acquaint() as Void {
        met[LISTENER] = true;
        met[WATCHER] = true;
    }

    // Holds the camera still in a pose, for measuring.
    function hold(column as Number, row as Number, heading as Number, move as Number, tenth as Number) as Void {
        var w = world as World;
        w.column = column;
        w.row = row;
        w.heading = heading;
        w.move = move;
        w.moved = (tenth + 0.5) / PHASES;
        w.saysFor = 0;
        frozen = true;
        at = AT_PLAY;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        try {
            if (at == AT_CLIMB || at == AT_OUT) {
                climb(dc);
            } else if (walls == null) {
                load(dc);
            } else if (at == AT_TITLE) {
                light.flame(System.getTimer());
                (mScreens as Screens).title(dc, mKit as Kit, light, best);
                hush();
            } else {
                play(dc, world as World);
            }
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            pack();
            mFailed++;
            mRetryAt = System.getTimer() + (mFailed < GIVES_UP ? RETRY_MS : 5 * RETRY_MS);
        }
        WatchUi.requestUpdate();
    }

    private function hush() as Void {
        if (sound != null) { (sound as Sound).step(CUE_NONE); }
    }

    private function load(dc as Graphics.Dc) as Void {
        var screens = mScreens as Screens;
        if (System.getTimer() < mRetryAt) {
            screens.loading(dc, 0.0);
            if (mFailed >= GIVES_UP) { screens.tooBig(dc); }
            return;
        }
        screens.loading(dc, ready());
        if (sound == null) { sound = new Sound(); }
        hush();
        fetch(dc);
    }

    private function ready() as Float {
        var kit = mKit;
        return walls != null ? 1.0 : kit == null || kit.floor != number ? 0.0 : 0.99 * kit.done / kit.steps();
    }

    private function fetch(dc as Graphics.Dc) as Void {
        if (walls != null || System.getTimer() < mRetryAt) { return; }
        var kit = mKit;
        if (kit == null) {
            kit = new Kit(number);
            mKit = kit;
        }
        kit.aim(number);
        if (kit.done < kit.steps()) {
            kit.load();
            return;
        }
        var width = dc.getWidth();
        var height = dc.getHeight();
        mGround = new Ground(kit, width, height);
        mCast = new Cast(kit);
        walls = new Walls(kit, width, height);
        mFailed = 0;
        mLast = System.getTimer();
    }

    // Up the stairs, and then the card, while the next floor's pictures take the place of the last one's.
    private function climb(dc as Graphics.Dc) as Void {
        var now = System.getTimer();
        var since = now - mEndedAt;
        var screens = mScreens as Screens;
        hush();
        if (at == AT_CLIMB && !mClimbed && since < CLIMB_MS) {
            screens.climbing(dc, mFrom, since.toFloat() / CLIMB_MS);
            fetch(dc);
            return;
        }
        mClimbed = true;
        if (mFrom == LEVELS - 1) {
            if (at == AT_CLIMB) {
                at = AT_OUT;
                mEndedAt = now;
                if (sound != null) { (sound as Sound).play(CUE_DAWN); }
            }
            screens.out(dc, pastMs, best, notes);
        } else {
            screens.climbed(dc, NAMES[number], ready());
        }
        while (walls == null && now >= mRetryAt && System.getTimer() - now < LOADS_MS) { fetch(dc); }
        if (mGoOn && walls != null && at == AT_CLIMB) { enter(number); }
    }

    private function play(dc as Graphics.Dc, w as World) as Void {
        var now = System.getTimer();
        var ms = now - mLast;
        mLast = now;
        frameMs = ms;
        if (ms > MAX_STEP_MS) { ms = MAX_STEP_MS; }
        var screens = mScreens as Screens;
        if (at == AT_CAUGHT) {
            screens.caught(dc, w, mKit as Kit, now - mEndedAt);
        } else {
            if (botPlays && w.reading != null) { go(); }
            if (at == AT_PLAY && !frozen && w.reading == null) {
                if (botPlays) { mBot.advance(w, ms); }
                w.advance(ms);
                heart(w, ms);
            }
            if (w.grabbedFor > 0) { screens.grabbed(dc, w, GRAB_MS - w.grabbedFor); } else { picture(dc, w); }
        }
        if (sound != null) { (sound as Sound).step(w.cue); }
        w.cue = CUE_NONE;
        if (at == AT_PLAY && w.over != OVER_NOT) { end(w, now); }
    }

    // The player's own heart, on the wrist, when something is close.
    private function heart(w as World, ms as Number) as Void {
        mBeat -= ms;
        if (mBeat > 0 || w.nearest > BEATS_FROM || sound == null) { return; }
        mBeat = 380 + (w.nearest * 230).toNumber();
        (sound as Sound).beat(w.nearest < 2 ? 60 : 30);
    }

    private function end(w as World, now as Number) as Void {
        mEndedAt = now;
        if (w.over == OVER_CAUGHT) {
            at = AT_CAUGHT;
            return;
        }
        pastMs += w.ms;
        notes += w.notesRead;
        mOil = w.oil < LEAST_OIL ? LEAST_OIL : w.oil;
        at = AT_CLIMB;
        mFrom = number;
        mClimbed = false;
        mGoOn = false;
        world = null;
        leave();
        number = (number + 1) % LEVELS;
        if (mFrom < LEVELS - 1) { return; }
        if (best == 0 || pastMs < best) {
            best = pastMs;
            Application.Storage.setValue(BEST_KEY, best);
        }
    }

    private function picture(dc as Graphics.Dc, w as World) as Void {
        var made = walls as Walls;
        var pose = w.pose();
        var tenth = pose[4];
        var angle = pose[2] * QUARTER;
        var forward = -BACK;
        if (pose[3] == 1) { angle += QUARTER * tenth / PHASES; } else { forward += tenth.toFloat() / PHASES; }
        phase = pose[3] == 1 && tenth > 0 ? PHASES + tenth - 1 : tenth;
        var s = Math.sin(angle).toFloat();
        var c = Math.cos(angle).toFloat();
        made.x = pose[0] + 0.5 + s * forward;
        made.y = pose[1] + 0.5 + c * forward;
        made.sin = s;
        made.cos = c;
        made.sector = (pose[2] * 2 + (pose[3] == 1 ? tenth * 2 / PHASES : 0)) % SECTORS;
        var swing = w.move == MOVE_AHEAD || w.move == MOVE_BACK ? Math.sin(TAU / 2 * tenth / PHASES).toFloat() : 0.0;
        var bob = (BOB * swing).toNumber() + (w.bump > 0 ? 4 : 0);
        made.heading = pose[2];
        made.pose = phase;
        made.horizon = dc.getHeight() / 2.0 + bob;
        light.gather(w, tenth);
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        (mGround as Ground).draw(dc, light, phase, bob);
        var ajar = 1;
        for (var i = 0; i < w.doors.size(); i++) {
            if (w.doors[i].open > 0) { ajar |= 2 << i; }
        }
        var cast = mCast as Cast;
        cast.gather(w, made.x, made.y, made.sector);
        cast.pools(dc, made);
        made.draw(dc, w.level, ajar, cast, light);
        (mScreens as Screens).over(dc, self, w, mKit as Kit, light, swing);
    }
}

class UndercroftInput extends WatchUi.BehaviorDelegate {
    private var mView as UndercroftView;

    function initialize(view as UndercroftView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onKeyPressed(event as WatchUi.KeyEvent) as Boolean {
        var key = event.getKey();
        if (key == WatchUi.KEY_ENTER) {
            mView.go();
            return true;
        }
        var w = mView.world;
        if (mView.at == AT_PAUSE && key == WatchUi.KEY_DOWN && mView.sound != null) { (mView.sound as Sound).toggle(); }
        if (mView.at != AT_PLAY || w == null) { return false; }
        if (key == WatchUi.KEY_UP) { w.ask(MOVE_AHEAD); }
        if (key == WatchUi.KEY_DOWN) { w.ask(MOVE_RIGHT); }
        return key == WatchUi.KEY_UP || key == WatchUi.KEY_DOWN;
    }

    function onBack() as Boolean {
        if (mView.at != AT_PLAY) { return false; }
        mView.pause();
        return true;
    }

    function onSelectable(event as WatchUi.SelectableEvent) as Boolean {
        var w = mView.world;
        if (w == null || mView.at != AT_PLAY) { return false; }
        if (event.getInstance().getState() != :stateHighlighted) {
            w.held = MOVE_NONE;
            return true;
        }
        var name = event.getInstance().identifier as String;
        var want = name.equals("left") ? MOVE_LEFT : name.equals("right") ? MOVE_RIGHT : name.equals("back") ? MOVE_BACK : MOVE_AHEAD;
        if (w.move == MOVE_NONE) { w.ask(want); }
        w.held = want;
        return true;
    }
}
