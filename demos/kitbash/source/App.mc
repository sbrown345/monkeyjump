import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

const MAX_STEP_MS = 70;
const MAX_REAL_MS = 150;
const SIDE_PART = 0.34;
const LOW_PART = 0.78;
// Long enough that a glance at a notification doesn't cost a reload.
const COVERED_MS = 1500;
const RETRY_MS = 700;
const ENDED_MS = 900;
// How far the water rises and falls, in squares.
const SWELL = 0.012;
const SWELL_MS = 420.0;
const RINGS = 2;
const RING_MS = 2600.0;
const RING_WIDE = 0.55;
const INNER_RING = 0.6;
const INNER_UNTIL = 0.5;
const RING_LIGHT = 105;
const RING_COLOUR = 0xB8C8D0;
const WET = 0x1A1511;
const WET_PIXELS_AT_ONE_SQUARE = 8;
const BANK_NEAREST = 0.25;
const BANK_FARTHEST = 2.2;
// The levels of the game itself. Only a debug build lists any after them.
const LEVELS = 6;
// On the title, a level loads only once the presses have stopped for so long.
const SETTLES_MS = 500;
const BEST_KEY = "best" + LEVELS;
const SWIPED_KEY = "swiped";
const LEAST_CARRIED_ROCKETS = 2;
// How much of the light is left once the lamps are out.
const DARK_PART = 0.2;
// What a rank has more for being below the floor that the eye is above, for being outside the rooms that the viewer is in, and for being across the line of the ramp's east side.
const LOWER = 512;
const OUTSIDE = 256;
const ACROSS = 64;
// In a hall, from above: in a room that opens off it.
const BEYOND = 128;

const KERB = 0x2C2A34;
// About the ramp's own colour, for between its strips and its sides.
const UNDER_RAMP = 0x4A414C;
const KERB_WIDE = 0.1;
const KERB_NEAREST = 0.2;

enum { AT_TITLE, AT_PLAY, AT_PAUSE, AT_DEAD, AT_CLEAR, AT_WON }

(:debug)
function listed() as Number {
    return levelNames().size();
}

(:release)
function listed() as Number {
    return LEVELS;
}

class KitbashApp extends Application.AppBase {
    private var mView as KitbashView?;

    function initialize() {
        AppBase.initialize();
    }

    function onStop(state as Dictionary?) as Void {
        var view = mView;
        if (view != null) { view.pack(); }
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new KitbashView();
        mView = view;
        return [view, new KitbashInput(view)];
    }
}

class KitbashView extends WatchUi.View {
    var at as Number = AT_TITLE;
    var world as World?;
    var walls as Walls?;
    var number as Number = 0;
    var frozen as Boolean = false;
    var botPlays as Boolean = false;
    var sound as Sound?;
    // Milliseconds and kills of the levels before this one.
    var pastMs as Number = 0;
    var best as Number = 0;
    // The level that the title offers, and that with its name.
    var chosen as Number = 0;
    var offer as String = "";
    // The level this run started at. Only one from the first can set the best time.
    var first as Number = 0;
    var touch as Touch = new Touch();
    private var mKnowsSwipe as Boolean;
    private var mBot as Bot?;
    private var mHall as Hall?;
    private var mKit as Kit?;
    private var mCast as Cast?;
    private var mLights as Lights?;
    // One for each of the level's floors and ceilings, in Kit's order.
    private var mHasWater as Boolean = false;
    private var mDrops as Number = 0;
    private var mDropX as Array<Float> = [0.0, 0.0] as Array<Float>;
    private var mDropY as Array<Float> = [0.0, 0.0] as Array<Float>;
    private var mDropAt as Array<Number> = [-RING_MS.toNumber(), -RING_MS.toNumber()] as Array<Number>;
    private var mPlans as Array<Plan> = [] as Array<Plan>;
    private var mFloors as Array<Strips> = [] as Array<Strips>;
    private var mRamp as Strips?;
    private var mSunk as Strips?;
    private var mShone as Float = 0.0;
    // How high the ceiling is, but for over a raised room.
    private var mRoof as Float = WALL;
    private var mBright as Float = 1.0;
    private var mSky as Sky?;
    private var mScreens as Screens?;
    private var mCovered as Timer.Timer = new Timer.Timer();
    private var mLast as Number = 0;
    private var mRetryAt as Number = 0;
    private var mEndedAt as Number = 0;
    private var mChosenAt as Number = 0;
    private var mCarryHealth as Number = FULL_HEALTH;
    private var mCarryAmmo as Number = FIRST_AMMO;
    private var mCarryRockets as Number = FIRST_ROCKETS;

    function initialize() {
        View.initialize();
        var saved = Application.Storage.getValue(BEST_KEY);
        if (saved instanceof Number) { best = saved; }
        mKnowsSwipe = Application.Storage.getValue(SWIPED_KEY) != null;
        choose(0);
    }

    // On the title, so many levels further on.
    function choose(by as Number) as Void {
        chosen = (chosen + by + listed()) % listed();
        offer = (chosen + 1) + " " + levelNames()[chosen];
        mChosenAt = System.getTimer();
        forgetWords();
    }

    // Before there are more, as The Yard leaves little graphics memory for them.
    private function forgetWords() as Void {
        if (mScreens != null) { (mScreens as Screens).forget(); }
    }

    // Back to the title, from any other screen.
    function leave() as Void {
        chosen = at == AT_WON ? first : number;
        choose(0);
        at = AT_TITLE;
        touch.forget();
        refill();
        enter(chosen);
    }

    private function refill() as Void {
        pastMs = 0;
        mCarryHealth = FULL_HEALTH;
        mCarryAmmo = FIRST_AMMO;
        mCarryRockets = FIRST_ROCKETS;
    }

    function onLayout(dc as Graphics.Dc) as Void {
        var width = dc.getWidth();
        var height = dc.getHeight();
        var side = (width * SIDE_PART).toNumber();
        var low = (height * LOW_PART).toNumber();
        // Never drawn. They are the only thing that hears a finger land and lift.
        setLayout([
            zone("left", 0, 0, side, low), zone("right", width - side, 0, side, low),
            zone("strafe left", 0, low, side, height - low), zone("strafe right", width - side, low, side, height - low),
            zone("walk", side, 0, width - 2 * side, low), zone("back", side, low, width - 2 * side, height - low)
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
        walls = null;
        strike();
        mKit = null;
        mLights = null;
        mCast = null;
        forgetWords();
    }

    private function strike() as Void {
        mPlans = [] as Array<Plan>;
        mFloors = [] as Array<Strips>;
        mRamp = null;
        mSunk = null;
        mShone = 0.0;
        mSky = null;
        mHall = null;
    }

    function pause() as Void {
        at = AT_PAUSE;
        touch.forget();
        var w = world;
        if (w != null) {
            w.walk = 0.0;
            w.turn = 0.0;
            w.strafe = 0.0;
        }
    }

    private function enter(n as Number) as Void {
        forgetWords();
        if (world != null && number != n) {
            walls = null;
            mCast = null;
            strike();
            world = null;
            number = n;
            // The next update loads it. A caller may still hold the old one, and there's no room for two.
            return;
        }
        number = n;
        var old = world;
        var level = old == null ? new Level(n) : old.level;
        var w = new World(level);
        w.health = mCarryHealth;
        w.ammo = mCarryAmmo;
        w.rockets = mCarryRockets;
        w.knowsSwipe = mKnowsSwipe || at != AT_PLAY;
        w.say(level.name);
        world = w;
        mBot = new Bot(level.cells.size());
    }

    // START, on any screen.
    function go() as Void {
        if (at == AT_PLAY) {
            var w = world;
            if (w != null && walls != null) { w.fire(); }
            return;
        }
        if (System.getTimer() - mEndedAt < ENDED_MS) { return; }
        if (at == AT_PAUSE) {
            at = AT_PLAY;
            return;
        }
        if (at == AT_WON) {
            leave();
            return;
        }
        var n = number;
        if (at == AT_CLEAR) {
            var w = world as World;
            n++;
            pastMs += w.ms;
            mCarryHealth = w.health < FULL_HEALTH / 2 ? FULL_HEALTH / 2 : w.health;
            mCarryAmmo = w.ammo < FIRST_AMMO ? FIRST_AMMO : w.ammo;
            mCarryRockets = w.rockets < LEAST_CARRIED_ROCKETS ? LEAST_CARRIED_ROCKETS : w.rockets;
        } else if (at == AT_TITLE) {
            refill();
            n = chosen;
            first = n;
        }
        at = AT_PLAY;
        enter(n);
    }

    function swipe() as Void {
        var w = world;
        if (at != AT_PLAY || w == null || walls == null) { return; }
        w.change();
        if (!mKnowsSwipe && w.weapon == LAUNCHER) {
            mKnowsSwipe = true;
            w.knowsSwipe = true;
            Application.Storage.setValue(SWIPED_KEY, true);
        }
    }

    // Starts at a level, for testing.
    function begin(n as Number, bot as Boolean) as Void {
        at = AT_PLAY;
        first = n;
        letBot(bot);
        enter(n);
    }

    // Has the bot play for the player, for testing.
    function letBot(bot as Boolean) as Void {
        botPlays = bot;
    }

    // Holds the camera still at a place, for measuring. As in the baked lists, a hall's gallery is LEVEL_HIGH rows further on.
    function hold(x as Float, y as Float, degrees as Float, open as Float) as Void {
        var w = world as World;
        w.x = x;
        w.y = y < LEVEL_HIGH ? y : y - LEVEL_HIGH;
        w.z = w.level.height(x, w.y, y < LEVEL_HIGH ? 0.0 : w.level.raised);
        w.heading = Math.toRadians(degrees).toFloat();
        for (var i = 0; i < w.doors.size(); i++) { w.doors[i].open = open; }
        w.sprung = false;
        w.shots = [] as Array<Shot>;
        w.flying = [] as Array<Rocket>;
        w.blasts = [] as Array<Remains>;
        w.lightFor = 0;
        frozen = true;
        at = AT_PLAY;
    }

    // Hangs a fireball in the held view, so many squares to the right and ahead, for measuring.
    function hang(aside as Float, ahead as Float, cold as Boolean) as Void {
        var w = world as World;
        var s = Math.sin(w.heading).toFloat();
        var c = Math.cos(w.heading).toFloat();
        w.shots.add(new Shot(w.x + aside * c + ahead * s, w.y + ahead * c - aside * s, w.z + SHOT_HEIGHT, 0.0, 0.0, 0.0, cold));
    }

    // Hangs a rocket in the held view, or its explosion, up to `ahead` squares off in the open, for measuring.
    function loose(ahead as Float, bursts as Boolean) as Void {
        var w = world as World;
        var s = Math.sin(w.heading).toFloat();
        var c = Math.cos(w.heading).toFloat();
        while (ahead > 0.4 && !w.level.clear(w.x, w.y, w.z + EYE, w.x + s * (ahead + 0.2), w.y + c * (ahead + 0.2), w.z + EYE, w.doors)) { ahead -= 0.1; }
        var r = new Rocket(w.x + s * ahead, w.y + c * ahead, w.z + FLIGHT_HEIGHT, s, c, 0.0);
        r.gone = ahead;
        if (bursts) {
            w.blasts.add(new Remains(r.x, r.y, r.z, false));
        } else {
            w.flying.add(r);
        }
    }

    // Keeps the held view lit by a shot that has just been fired, for measuring.
    function flare() as Void {
        (world as World).lightFor = LIGHT_MS;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        try {
            if (at == AT_TITLE) { settle(); }
            if (walls == null) {
                prepare(dc);
            } else {
                play(world as World);
                picture(dc, world as World);
                if (mHall != null) { (mHall as Hall).draw(dc, walls as Walls, mCast as Cast, mLights as Lights); }
                (mScreens as Screens).over(dc, self, world as World, mKit as Kit, mLights as Lights);
                end(world as World);
            }
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            pack();
            mRetryAt = System.getTimer() + RETRY_MS;
        }
        WatchUi.requestUpdate();
    }

    // Lets go of the level behind the title once another has been chosen.
    private function settle() as Void {
        if (chosen != number && System.getTimer() - mChosenAt >= SETTLES_MS) { enter(chosen); }
    }

    private function prepare(dc as Graphics.Dc) as Void {
        if (world != null && (at != AT_TITLE || chosen == number)) {
            load(dc);
            return;
        }
        // Reading a level is long enough without the first of its pictures.
        if (world == null) { enter(number); }
        (mScreens as Screens).loading(dc, self, 0.0);
    }

    private function load(dc as Graphics.Dc) as Void {
        var screens = mScreens as Screens;
        var w = world as World;
        if (System.getTimer() < mRetryAt) {
            screens.loading(dc, self, 0.0);
            screens.waiting(dc);
            return;
        }
        var kit = mKit;
        if (kit == null) { kit = new Kit(); }
        if (kit.wanted != number) { kit.want(number, w.level); }
        mKit = kit;
        kit.load();
        screens.loading(dc, self, kit.done.toFloat() / kit.many());
        if (mRetryAt > 0) { screens.waiting(dc); }
        if (sound == null) { sound = new Sound(); }
        (sound as Sound).step(CUE_NONE);
        if (kit.done < kit.many()) { return; }
        var width = dc.getWidth();
        var height = dc.getHeight();
        lay(w.level, kit, width, height);
        screens.light(null);
        var lights = mLights;
        if (lights == null) { lights = new Lights(); }
        mLights = lights;
        if (w.level.cellar) { lights.kindle(); }
        mCast = new Cast(lights, mHall, kit);
        var made = new Walls(kit, w.level, lights, width, height);
        walls = made;
        for (var i = 0; i < mFloors.size(); i++) { mFloors[i].lantern = made.lantern; }
        if (mSunk != null) { (mSunk as Strips).lantern = made.lantern; }
        mRetryAt = 0;
        mLast = System.getTimer();
    }

    private function lay(level as Level, kit as Kit, width as Number, height as Number) as Void {
        mRoof = level.roof;
        mHasWater = level.mirrors.size() > 0;
        for (var i = 0; i < kit.planes.size(); i++) {
            var up = i % 2 == 1;
            var drop = up ? WALL - EYE : EYE;
            var edges = level.cellar ? (up ? ROOF_EDGES : CELLAR_EDGES) : up ? CEILING_EDGES : level.flat ? FLOOR_EDGES : YARD_EDGES;
            if (level.tall) { edges = i == 0 ? HALL_EDGES : up ? UNDER_EDGES : GALLERY_EDGES; }
            // Nobody sees both the gallery's floor and its underside, nor two ceilings.
            var plan = new Plan(kit.planes[i], level.boxes[i], edges, up && level.cellar, i == 3 || i == 2 && level.tall ? mPlans[1].picture : null);
            mPlans.add(plan);
            mFloors.add(new Strips(plan, edges, drop, up, i == 0 || i == 1 && !level.tall, level.tall ? HALL_HAZE : HAZE_A_SQUARE, level.tall, width, height));
        }
        if (level.flat) { return; }
        if (level.tall) {
            mFloors.add(new Strips(mPlans[0], LOW_EDGES, EYE, false, true, HALL_HAZE, true, width, height));
            mHall = new Hall(mPlans, mFloors, level);
            return;
        }
        if (level.cellar) {
            if (mHasWater) {
                var sunk = new Strips(mPlans[1], ROOF_EDGES, EYE + mRoof, false, true, HAZE_A_SQUARE, false, width, height);
                sunk.inWater = true;
                mSunk = sunk;
            }
            return;
        }
        // Close by, each of the ramp's strips is two of the floor's.
        var fine = mPlans[0].farStrips;
        var edges = YARD_EDGES.slice(0, fine);
        for (var i = fine; i < YARD_EDGES.size(); i += 2) { edges.add(YARD_EDGES[i]); }
        mRamp = new Strips(mPlans[0], edges, EYE, false, false, HAZE_A_SQUARE, false, width, height);
        mSky = new Sky(kit.sky as Graphics.BufferedBitmap, width, height);
    }

    private function play(w as World) as Void {
        var now = System.getTimer();
        var ms = now - mLast;
        mLast = now;
        var real = ms > MAX_REAL_MS ? MAX_REAL_MS : ms;
        if (ms > MAX_STEP_MS) { ms = MAX_STEP_MS; }
        if (!frozen && (at == AT_PLAY || at == AT_TITLE)) {
            if (at == AT_PLAY) { touch.step(w, now); }
            if (at == AT_TITLE || botPlays) { (mBot as Bot).advance(w, ms); }
            w.advance(ms, real);
            var heard = sound;
            if (heard != null && at == AT_PLAY) { heard.step(w.cue); }
            w.busy = w.cue != CUE_NONE;
            w.cue = CUE_NONE;
            if (w.shook && at == AT_PLAY && Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(90, 220)] as Array<Attention.VibeProfile>); }
            w.shook = false;
        }
    }

    private function end(w as World) as Void {
        if (w.over == OVER_NOT) { return; }
        if (at == AT_TITLE) {
            enter(number);
        } else if (at == AT_PLAY) {
            mEndedAt = System.getTimer();
            if (w.over == OVER_DEAD) {
                at = AT_DEAD;
            } else if (number + 1 < LEVELS) {
                at = AT_CLEAR;
            } else {
                at = AT_WON;
                pastMs += w.ms;
                if (first == 0 && (best == 0 || pastMs < best)) {
                    best = pastMs;
                    Application.Storage.setValue(BEST_KEY, best);
                }
            }
        }
    }

    // Where lines up the ramp show, so far east of the eye: the foot, the head, and where the kerb at the head begins of each. Null if all of it is behind.
    private function sides(made as Walls, easts as Array<Float>) as Array<Array<Graphics.Point2D>?> {
        var ramp = made.level.ramp;
        var s = made.sin;
        var c = made.cos;
        var foot = ramp[1] - made.y;
        var long = ramp[3] - ramp[1];
        var middle = made.middle;
        var focal = made.focal;
        var horizon = made.horizon;
        var eye = made.eye;
        var deeper = long * c;
        var aside = long * s;
        var kerb = 1.0 - KERB_WIDE / long;
        var out = [] as Array<Array<Graphics.Point2D>?>;
        for (var n = 0; n < easts.size(); n++) {
            var z = easts[n] * s + foot * c;
            var across = easts[n] * c - foot * s;
            if (z < KERB_NEAREST && z + deeper < KERB_NEAREST) {
                out.add(null);
                continue;
            }
            var cut = (KERB_NEAREST - z) / deeper;
            var points = [] as Array<Graphics.Point2D>;
            for (var i = n % 3 == 0 ? 0 : 1; i < 3; i++) {
                var part = i == 0 ? kerb : i == 1 ? 0.0 : 1.0;
                if (z + part * deeper < KERB_NEAREST) { part = cut; }
                var scale = focal / (z + part * deeper);
                points.add([middle + (across - part * aside) * scale, horizon + (eye - part * RAISED) * scale] as Graphics.Point2D);
            }
            out.add(points);
        }
        return out;
    }

    // The lines end with the foot and the head, so those are counted from the back.
    private function between(dc as Graphics.Dc, a as Array<Graphics.Point2D>?, b as Array<Graphics.Point2D>?, back as Number) as Void {
        if (a != null && b != null) {
            var i = a.size();
            var j = b.size();
            dc.fillPolygon([a[i - back], a[i - 1], b[j - 1], b[j - back]] as Array<Graphics.Point2D>);
        }
    }

    // Which of the ramp's strips one of the floor's is in, or the one after.
    private function half(strip as Number, after as Boolean) as Number {
        var fine = mPlans[0].farStrips;
        return strip <= fine ? strip : fine + (strip - fine + (after ? 1 : 0)) / 2;
    }

    private function picture(dc as Graphics.Dc, w as World) as Void {
        var made = walls as Walls;
        var cast = mCast as Cast;
        var lights = mLights as Lights;
        var ajar = 1;
        var doors = w.doors;
        for (var i = doors.size() - 1; i >= 0; i--) {
            if (doors[i].open > 0) { ajar |= 2 << i; }
        }
        var books = w.level.books[w.y.toNumber() * LEVEL_WIDE + w.x.toNumber() + (mHall != null && w.z + EYE > w.level.raised ? CELLS : 0)];
        if (books == null) { return; }
        stand(made, w);
        lights.gather(w, made.sin, made.cos);
        var book = books[made.sector];
        var flags = book[0];
        cast.gather(w, made, (flags & BOOK_UPPER) != 0);
        // A hall's walls are drawn from `onUpdate`, as from here they would need more stack than there is.
        if (mHall != null) {
            (mHall as Hall).book = book;
            return;
        }
        far(dc, made, book, ajar == 1 ? 0 : 1);
        var sloping = book[5] >> 12;
        var upper = (flags & BOOK_UPPER) != 0;
        var ramp = BOOK_HEAD + (flags >> 4 & 1023);
        var raised = BOOK_HEAD + (flags >> 14 & 1023);
        lights.pools(dc, made, 0.0, sloping > 0 ? LEAST_DROP : RAISED);
        var at = BOOK_HEAD;
        // On the ramp nothing is nearer than it, and elsewhere the raised floor is.
        if (upper && cast.onRamp) {
            made.draw(dc, book, at, raised, ajar, cast, LOWER - 1);
            upstairs(dc, made, book, !cast.indoors);
            upper = false;
            at = raised;
        }
        if (sloping > 0) {
            made.draw(dc, book, at, ramp, ajar, cast, cast.highestRampRank(w.level.ramp));
            slope(dc, made, sloping);
            lights.pools(dc, made, LEAST_DROP, RAISED);
            at = ramp;
        }
        if (upper) {
            made.draw(dc, book, at, raised, ajar, cast, LOWER - 1);
            upstairs(dc, made, book, !cast.indoors);
            at = raised;
        }
        if (flags >> 24 > 0) {
            var roof = BOOK_HEAD + (flags >> 24);
            made.draw(dc, book, at, roof, ajar, cast, OUTSIDE - 1);
            above(dc, made, book, ajar == 1 ? 0 : 1);
            at = roof;
        }
        made.draw(dc, book, at, book.size(), ajar, cast, -1);
    }

    private function upstairs(dc as Graphics.Dc, made as Walls, book as Array<Number>, outside as Boolean) as Void {
        var drop = made.eye - RAISED;
        if (drop > LEAST_DROP) {
            var floor = mFloors[2];
            var strips = book[5] & 4095;
            var first = strips & 63;
            var end = strips >> 6;
            var near = 0;
            var last = 0;
            if (outside) {
                var decks = made.level.decks;
                for (var i = 0; i < decks.size(); i++) {
                    var deck = decks[i];
                    var some = floor.under(made.sin, made.cos, deck[0] - made.x, deck[1] - made.y, deck[2] - made.x, deck[3] - made.y);
                    if (some == 0) { continue; }
                    if (last == 0 || (some & 63) < near) { near = some & 63; }
                    if (some >> 6 > last) { last = some >> 6; }
                }
            }
            if (last > 0 && end > 0 && near <= end && first <= last) {
                if (near < first) { first = near; }
                if (last > end) { end = last; }
                last = 0;
            }
            if (end > 0 || last > 0) {
                mPlans[2].turn(made, end == 0 || last > 0 && near < first ? near : first, end > last ? end : last, (book[0] & BOOK_LOW) != 0);
                if (end > 0) { floor.lay(dc, drop, first, end); }
                if (last > 0) { floor.lay(dc, drop, near, last); }
            }
        }
        (mLights as Lights).pools(dc, made, RAISED, 2 * RAISED);
    }

    private function stand(made as Walls, w as World) as Void {
        made.x = w.x;
        made.y = w.y;
        made.eye = w.z + EYE;
        made.sin = Math.sin(w.heading).toFloat();
        made.cos = Math.cos(w.heading).toFloat();
        made.heading = w.heading;
        var dark = w.dark();
        made.dark = dark;
        made.sector = ((w.heading / (TURN / SECTORS)).toNumber() % SECTORS + SECTORS) % SECTORS;
        made.start();
        var lantern = made.lantern;
        if (lantern != null) {
            lantern.burn(w);
            if (lantern.scale == mShone) { return; }
            mShone = lantern.scale;
            (mScreens as Screens).light(lantern.at(IN_HAND));
            return;
        }
        var bright = dark ? DARK_PART : 1.0;
        if (bright != mBright) {
            mBright = bright;
            for (var i = 0; i < mFloors.size(); i++) { mFloors[i].shade(bright); }
        }
    }

    // The sky, the ceiling and the low floor: what no wall is behind. `open` is 1 when some door is, and more is in sight.
    private function far(dc as Graphics.Dc, made as Walls, book as Array<Number>, open as Number) as Void {
        var flags = book[0];
        var floors = mFloors;
        var eye = made.eye;
        var half = dc.getHeight() / 2;
        var roof = (flags & BOOK_ROOF) != 0 ? 3 : 1;
        var over = (roof == 3 ? RAISED + WALL : mRoof) - eye;
        var strips = over > 0 ? book[3 + open] : 0;
        var ground = (flags & BOOK_LOW) != 0 ? 0 : 2;
        var foot = floors[ground].gap(eye - (ground == 2 ? RAISED : 0.0)) + 14;
        if (!made.level.flat) {
            var up = (flags & BOOK_SKY) != 0 ? 0 : SEAM_PIXELS_UP;
            dc.setColor(SEAM, SEAM);
            dc.fillRectangle(0, half - up, dc.getWidth(), up + (book[5] >> 12 > 0 ? half : SEAM_PIXELS_DOWN));
        }
        dc.setColor(GROUND_FOG, GROUND_FOG);
        if ((flags & BOOK_SKY) != 0) {
            (mSky as Sky).draw(dc, made.heading);
            dc.fillRectangle(0, half, dc.getWidth(), foot);
        } else {
            var head = strips > 0 ? floors[roof].gap(over) + 1 : 1;
            dc.fillRectangle(0, half - head, dc.getWidth(), head + foot);
        }
        if (flags >> 24 == 0) { above(dc, made, book, open); }
        strips = book[1 + open];
        var slope = book[5] >> 12;
        if (slope > 0 && made.level.cellar) { slope = 0; }
        var wet = mHasWater && reflect(dc, made, book[3 + open]);
        if (strips > 0 || slope > 0) {
            var first = slope > 0 && (strips == 0 || (slope & 63) < (strips & 63)) ? slope & 63 : strips & 63;
            var last = slope >> 6 > strips >> 6 ? slope >> 6 : strips >> 6;
            mPlans[0].turn(made, first, last, wet);
            if (strips > 0) { floors[0].lay(dc, eye, strips & 63, strips >> 6); }
            if (wet) { banks(dc, made); }
        }
    }

    // Before the low floor, which has holes where there is water and so hides the rest. Returns whether any shows.
    private function reflect(dc as Graphics.Dc, made as Walls, ceiling as Number) as Boolean {
        var mirrors = made.level.mirrors[made.y.toNumber() * LEVEL_WIDE + made.x.toNumber()];
        if (mirrors == null || mirrors[made.sector].size() == 0) { return false; }
        var mirrored = mirrors[made.sector];
        var cast = mCast as Cast;
        var eye = made.eye;
        (mSunk as Strips).lay(dc, eye + mRoof, ceiling & 63, ceiling >> 6);
        made.eye = eye + SWELL * Math.sin(System.getTimer() / SWELL_MS).toFloat();
        made.flip = -1.0;
        made.draw(dc, mirrored, 0, mirrored.size(), 1, cast, -1);
        made.flip = 1.0;
        made.eye = eye;
        cast.rewind();
        rings(dc, made);
        return true;
    }

    private function rings(dc as Graphics.Dc, made as Walls) as Void {
        var now = System.getTimer();
        var px = made.x;
        var py = made.y;
        var s = made.sin;
        var c = made.cos;
        var focal = made.focal;
        var horizon = made.horizon;
        var eye = made.eye;
        dc.setPenWidth(2);
        for (var i = 0; i < RINGS; i++) {
            var part = (now - mDropAt[i]) / RING_MS;
            if (part >= 1) {
                drop(i, now, made.level.pool);
                part = 0.0;
            }
            var dx = mDropX[i] - px;
            var dy = mDropY[i] - py;
            var ahead = dx * s + dy * c;
            if (ahead < BANK_NEAREST) { continue; }
            var scale = focal / ahead;
            var x = focal + (dx * c - dy * s) * scale;
            var y = horizon + eye * scale;
            var wide = (0.05 + RING_WIDE * part) * scale;
            ahead = eye / ahead;
            dc.setStroke(((1 - part) * RING_LIGHT).toNumber() << 24 | RING_COLOUR);
            dc.drawEllipse(x, y, wide, wide * ahead);
            if (part < INNER_UNTIL) {
                wide *= INNER_RING;
                dc.drawEllipse(x, y, wide, wide * ahead);
            }
        }
        dc.setPenWidth(1);
    }

    private function drop(i as Number, now as Number, pool as Array<Number>) as Void {
        mDrops++;
        // The second of the first two falls half a ring later, and they keep that apart.
        mDropAt[i] = mDrops <= RINGS ? now - i * RING_MS.toNumber() / RINGS : now;
        mDropX[i] = pool[0] + 0.4 + mDrops * 7 % 11 / 11.0 * (pool[2] - pool[0] - 0.8);
        mDropY[i] = pool[1] + 0.4 + mDrops * 5 % 13 / 13.0 * (pool[3] - pool[1] - 0.8);
    }

    // A dark wet line along the water's edge where it is close, as the plan's few pixels leave it in steps.
    private function banks(dc as Graphics.Dc, made as Walls) as Void {
        var lines = made.level.banks;
        var s = made.sin;
        var c = made.cos;
        var focal = made.focal;
        var horizon = made.horizon;
        var eye = made.eye;
        for (var i = 0; i < lines.size(); i++) {
            var line = lines[i];
            var dx = line[0] - made.x;
            var dy = line[1] - made.y;
            var z0 = dx * s + dy * c;
            var x0 = dx * c - dy * s;
            dx = line[2];
            dy = line[3];
            var z1 = z0 + dx * s + dy * c;
            if (z0 < BANK_NEAREST && z1 < BANK_NEAREST || z0 > BANK_FARTHEST && z1 > BANK_FARTHEST) { continue; }
            var x1 = x0 + dx * c - dy * s;
            if (z0 <= x0 && z1 <= x1 || z0 <= -x0 && z1 <= -x1) { continue; }
            if (z0 < BANK_NEAREST) {
                x0 += (x1 - x0) * (BANK_NEAREST - z0) / (z1 - z0);
                z0 = BANK_NEAREST;
            } else if (z1 < BANK_NEAREST) {
                x1 += (x0 - x1) * (BANK_NEAREST - z1) / (z0 - z1);
                z1 = BANK_NEAREST;
            }
            // In two pieces, each as wide as at its middle: the watch's time for a polygon goes by the box round it.
            var half = Math.sqrt(z0 * z1).toFloat();
            var part = z1 == z0 ? 0.5 : (half - z0) / (z1 - z0);
            var x = focal + (x0 + (x1 - x0) * part) * focal / half;
            var y = horizon + eye * focal / half;
            dc.setColor(WET, Graphics.COLOR_TRANSPARENT);
            wet(dc, z0, half);
            dc.drawLine(focal + x0 * focal / z0, horizon + eye * focal / z0, x, y);
            wet(dc, z1, half);
            dc.drawLine(x, y, focal + x1 * focal / z1, horizon + eye * focal / z1);
        }
        dc.setPenWidth(1);
    }

    private function wet(dc as Graphics.Dc, end as Float, half as Float) as Void {
        var wide = (WET_PIXELS_AT_ONE_SQUARE * 2 / (end + half)).toNumber();
        dc.setPenWidth(wide < 2 ? 2 : wide);
    }

    private function above(dc as Graphics.Dc, made as Walls, book as Array<Number>, open as Number) as Void {
        var flags = book[0];
        var roof = (flags & BOOK_ROOF) != 0 ? 3 : 1;
        var over = (roof == 3 ? RAISED + WALL : mRoof) - made.eye;
        var strips = book[3 + open];
        if (over <= 0 || strips == 0) { return; }
        var end = strips >> 6;
        if (made.level.cellar) {
            var shown = mFloors[roof].shown(over);
            if (end > shown) { end = shown; }
        }
        mPlans[roof].turn(made, strips & 63, end, (flags & BOOK_SKY) != 0);
        mFloors[roof].lay(dc, over, strips & 63, end);
    }

    private function slope(dc as Graphics.Dc, made as Walls, strips as Number) as Void {
        if (made.stairs != null) {
            (made.stairs as Stairs).draw(dc, made, mLights as Lights);
            return;
        }
        var level = made.level;
        var ramp = level.ramp;
        var rise = level.rise;
        var drop = made.eye - (made.y - ramp[1]) * rise;
        if (drop <= LEAST_DROP) { return; }
        var west = ramp[0] - made.x;
        var east = ramp[2] - made.x;
        var lines = sides(made, [west, west + KERB_WIDE, east - KERB_WIDE, east] as Array<Float>);
        var left = lines[0];
        var right = lines[3];
        dc.setColor(made.dark ? dimmed(UNDER_RAMP, DARK_PART) : UNDER_RAMP, Graphics.COLOR_TRANSPARENT);
        between(dc, left, right, 2);
        (mRamp as Strips).lean(dc, drop, rise * made.cos, -rise * made.sin, half(strips & 63, false), half(strips >> 6, true), made, ramp);
        dc.setColor(made.dark ? dimmed(KERB, DARK_PART) : KERB, Graphics.COLOR_TRANSPARENT);
        between(dc, left, lines[1], 2);
        between(dc, lines[2], right, 2);
        between(dc, left, right, 3);
    }
}

class KitbashInput extends WatchUi.BehaviorDelegate {
    private var mView as KitbashView;

    function initialize(view as KitbashView) {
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
        if (mView.at == AT_TITLE && (key == WatchUi.KEY_UP || key == WatchUi.KEY_DOWN)) {
            mView.choose(key == WatchUi.KEY_UP ? -1 : 1);
            return true;
        }
        if (mView.at != AT_PLAY || w == null) { return false; }
        if (key == WatchUi.KEY_UP) { w.walk = w.walk > 0 ? 0.0 : 1.0; }
        if (key == WatchUi.KEY_DOWN) { w.walk = w.walk < 0 ? 0.0 : -1.0; }
        return key == WatchUi.KEY_UP || key == WatchUi.KEY_DOWN;
    }

    function onBack() as Boolean {
        if (mView.at == AT_TITLE) { return false; }
        if (mView.at == AT_PLAY) {
            mView.pause();
        } else {
            mView.leave();
        }
        return true;
    }

    function onSelectable(event as WatchUi.SelectableEvent) as Boolean {
        var zone = event.getInstance();
        if (mView.at == AT_TITLE) {
            // It says so only of a finger that lifts where it landed.
            if (zone.getState() == :stateSelected) { tap(zone.identifier as String); }
            return true;
        }
        if (mView.world == null || mView.at != AT_PLAY) { return false; }
        if (zone.getState() == :stateHighlighted) {
            mView.touch.land(zone.identifier as String);
        } else {
            mView.touch.lift();
        }
        return true;
    }

    // On the title: the sides change the level, as the arrow keys of a web page touch them, and the middle starts it.
    private function tap(zone as String) as Void {
        if (zone.find("left") != null) {
            mView.choose(-1);
        } else if (zone.find("right") != null) {
            mView.choose(1);
        } else {
            mView.go();
        }
    }

    function onDrag(event as WatchUi.DragEvent) as Boolean {
        if (mView.at != AT_PLAY) { return false; }
        var at = event.getCoordinates();
        if (mView.touch.drag(event.getType(), at[0], at[1])) { mView.swipe(); }
        return true;
    }

    // Comes after the drag that has already changed the weapon, or alone if the finger was too quick to follow.
    function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
        var way = event.getDirection();
        if (mView.at == AT_TITLE && (way == WatchUi.SWIPE_LEFT || way == WatchUi.SWIPE_RIGHT)) {
            mView.choose(way == WatchUi.SWIPE_LEFT ? 1 : -1);
            return true;
        }
        if (mView.at != AT_PLAY || way != WatchUi.SWIPE_UP) { return false; }
        if (mView.touch.swipe()) { mView.swipe(); }
        return true;
    }
}
