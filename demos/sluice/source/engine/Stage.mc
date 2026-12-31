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
// Even asking whether there is something to make ready would weigh on every frame.
const ASK_AGAIN_MS = 300;
const MOST_PASTS = 2 * SECTORS;
const ENDED_MS = 900;
// How far the water rises and falls, in squares.
const SWELL = 0.012;
const SWELL_MS = 420.0;
const RINGS = 2;
const DROP_TRIES = 12;
const DROP_REACH = 7;
const RING_MS = 2600.0;
const RING_WIDE = 0.55;
const INNER_RING = 0.6;
const INNER_UNTIL = 0.5;
const RING_LIGHT = 105;
const RING_COLOUR = 0xB8C8D0;
const WET = 0x1A1511;
const WET_PIXELS_AT_ONE_SQUARE = 8;
const BANK_NEAREST = 0.25;
const BOX_NEAREST = 0.05;
const BANK_FARTHEST = 2.2;
// On the title, a level loads only once the presses have stopped for so long.
const SETTLES_MS = 500;
const SWIPED_KEY = "swiped";
// How much of the light is left once the lamps are out.
const DARK_PART = 0.2;
// With less of the lamps' light, a high roof is as good as black.
const ROOF_SHOWS_FROM = 0.25;
// What a rank has more for being below the floor that the eye is above, for being outside the rooms that the viewer is in, and for being across the line of the ramp's east side.
const LOWER = 512;
const OUTSIDE = 256;
const ACROSS = 64;
// In a hall, from above: in a room that opens off it.
const BEYOND = 128;
const HIGHEST_RANK = 1023;

const KERB = 0x2C2A34;
// About the ramp's own colour, for between its strips and its sides.
const UNDER_RAMP = 0x4A414C;
const KERB_WIDE = 0.1;
const KERB_NEAREST = 0.2;
// The ceiling round a shaft is too dark to see from this many squares inside it.
const SHAFT_DARK = 3.0;
// A side of it counts as faced from this cosine of the angle to it, or for one that only just comes into view the ceiling would be drawn too.
const SHAFT_FACES = -0.35;

enum { AT_TITLE, AT_PLAY, AT_PAUSE, AT_DEAD, AT_CLEAR, AT_WON }

// The view of a level: loads it, plays it and draws it. Each app says what comes before and after.
class Stage extends WatchUi.View {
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
    // The level this run started at. Only one from the first can set the best time.
    var first as Number = 0;
    // The level that the title offers, and that with its name.
    var chosen as Number = 0;
    var offer as String = "";
    var touch as Touch = new Touch();
    protected var mKnowsSwipe as Boolean;
    private var mUnsaved as Boolean = false;
    private var mBot as Bot?;
    private var mHall as Hall?;
    protected var mKit as Kit?;
    protected var mCast as Cast?;
    protected var mLights as Lights?;
    // For what shows through a hole in a wall, made when there first is one.
    protected var mThrough as Cast?;
    private var mWas as Array<Float> = [] as Array<Float>;
    private var mPasts as Dictionary<Number, Array<Number> > = {} as Dictionary<Number, Array<Number> >;
    private var mWallsBehindCard as Walls?;
    private var mAskAt as Number = 0;
    // One for each of the level's floors and ceilings, in Kit's order.
    private var mHasWater as Boolean = false;
    private var mDrops as Number = 0;
    private var mDropX as Array<Float> = [0.0, 0.0] as Array<Float>;
    private var mDropY as Array<Float> = [0.0, 0.0] as Array<Float>;
    private var mDropAt as Array<Number> = [-RING_MS.toNumber(), -RING_MS.toNumber()] as Array<Number>;
    private var mPlans as Array<Plan> = [] as Array<Plan>;
    protected var mFloors as Array<Strips> = [] as Array<Strips>;
    private var mRamp as Strips?;
    private var mSunk as Strips?;
    private var mShone as Float = 0.0;
    private var mTip as Float = 0.0;
    private var mPixelsDown as Float = 0.0;
    // How high the ceiling is, but for over a raised room.
    // Whether some rooms under the level's one roof have a low ceiling of their own.
    private var mSnug as Boolean = false;
    private var mRoof as Float = WALL;
    private var mBright as Float = 1.0;
    private var mSky as Sky?;
    protected var mOverlay as Overlay?;
    private var mCovered as Timer.Timer = new Timer.Timer();
    private var mLast as Number = 0;
    private var mRetryAt as Number = 0;
    private var mChosenAt as Number = 0;
    protected var mCarryHealth as Number = FULL_HEALTH;
    protected var mCarryAmmo as Number = FIRST_AMMO;
    protected var mCarryRockets as Number = FIRST_ROCKETS;

    function initialize() {
        View.initialize();
        mKnowsSwipe = Application.Storage.getValue(SWIPED_KEY) != null;
        choose(0);
    }

    // On the title, so many levels further on.
    function choose(by as Number) as Void {
        chosen = (chosen + by + listed()) % listed();
        offer = label(chosen);
        mChosenAt = System.getTimer();
        forgetWords();
    }

    // What the title calls a level.
    protected function label(n as Number) as String {
        return (n + 1) + " " + levelNames()[n];
    }

    // Before there are more, as The Yard leaves little graphics memory for them.
    protected function forgetWords() as Void {
        if (mOverlay != null) { (mOverlay as Overlay).forget(); }
    }

    function onLayout(dc as Graphics.Dc) as Void {
        var width = dc.getWidth();
        var height = dc.getHeight();
        hear(width, height);
        mOverlay = overlay(width, height);
    }

    // Lays out where a finger can land in play.
    protected function hear(width as Number, height as Number) as Void {
        var side = (width * SIDE_PART).toNumber();
        var low = (height * LOW_PART).toNumber();
        // Never drawn. They are the only thing that hears a finger land and lift.
        setLayout([
            zone("left", 0, 0, side, low), zone("right", width - side, 0, side, low),
            zone("strafe left", 0, low, side, height - low), zone("strafe right", width - side, low, side, height - low),
            zone("walk", side, 0, width - 2 * side, low), zone("back", side, low, width - 2 * side, height - low)
        ] as Array<WatchUi.Drawable>);
    }

    // What each app draws over the view.
    protected function overlay(width as Number, height as Number) as Overlay {
        return new Overlay(width, height);
    }

    // START, on any screen.
    function go() as Void {}

    // Back to the title, from any other screen.
    function leave() as Void {}

    // Whether the loading card is up.
    function loads() as Boolean {
        return walls == null || mWallsBehindCard != null;
    }

    // Whether a button has cut something short, and so does nothing else.
    function skip() as Boolean {
        return false;
    }

    // Called every frame that is drawn, with the level's world.
    protected function end(w as World) as Void {}

    protected function zone(name as String, x as Number, y as Number, wide as Number, high as Number) as WatchUi.Selectable {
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
        save();
        walls = null;
        strike();
        mKit = null;
        mLights = null;
        mCast = null;
        mThrough = null;
        forgetWords();
    }

    protected function strike() as Void {
        mPlans = [] as Array<Plan>;
        mFloors = [] as Array<Strips>;
        mRamp = null;
        mSunk = null;
        mShone = 0.0;
        mTip = 0.0;
        mPixelsDown = 0.0;
        mSky = null;
        mHall = null;
        mWallsBehindCard = null;
        mPasts = {} as Dictionary<Number, Array<Number> >;
    }

    // Waits until no play is held up, as `Application.Storage.setValue` is slow.
    private function save() as Void {
        if (!mUnsaved) { return; }
        mUnsaved = false;
        Application.Storage.setValue(SWIPED_KEY, true);
    }

    function pause() as Void {
        at = AT_PAUSE;
        save();
        touch.forget();
        var w = world;
        if (w != null) {
            w.walk = 0.0;
            w.turn = 0.0;
            w.strafe = 0.0;
        }
    }

    protected function enter(n as Number) as Void {
        forgetWords();
        if (world != null && number != n) {
            walls = null;
            mCast = null;
            mThrough = null;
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

    function swipe() as Void {
        var w = world;
        if (at != AT_PLAY || w == null || walls == null) { return; }
        w.change();
        if (!mKnowsSwipe && w.weapon != GUN) {
            mKnowsSwipe = true;
            w.knowsSwipe = true;
            mUnsaved = true;
        }
    }

    function swipeDown() as Void {}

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
        var over = w.script == null ? null : (w.script as Script).over(x, y);
        if (over != null) { w.z = over; }
        if (w.level.train != null) { (w.level.train as Train).dodge(w); }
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

    // Tips the held view, for measuring.
    function lean(tip as Float) as Void {
        var w = world as World;
        var script = w.script == null ? new Script(w.level) : w.script as Script;
        script.tip = tip;
        w.script = script;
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
            var unseen = mWallsBehindCard;
            if (unseen != null) {
                walls = unseen;
                mWallsBehindCard = null;
            }
            if (walls == null) {
                prepare(dc);
            } else {
                play(world as World);
                var onto = canvas(dc, world as World);
                if (onto != null) { picture(onto, world as World); }
                rest(dc, world as World);
                if (mHall != null) { (mHall as Hall).draw(dc, walls as Walls, mCast as Cast, mLights as Lights); }
                (mOverlay as Overlay).over(dc, self, world as World, mKit as Kit, mLights as Lights);
                if (unseen == null) {
                    end(world as World);
                    if (mLast >= mAskAt && walls != null && !spare(dc, world as World, System.getTimer() - mLast)) { mAskAt = System.getTimer() + ASK_AGAIN_MS; }
                } else {
                    if (develops(world as World)) { mWallsBehindCard = unseen; }
                    (mOverlay as Overlay).loading(dc, self, 1.0);
                    mLast = System.getTimer();
                }
            }
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            pack();
            mRetryAt = System.getTimer() + RETRY_MS;
        }
        WatchUi.requestUpdate();
    }

    // Behind the loading card, for one step of what an app gets ready with the level in place. Returns whether there is more to do.
    protected function develops(w as World) as Boolean {
        return false;
    }

    // Comes at the end of a frame that has taken so long, for one step of what later ones will need. Returns whether there may be more to do.
    protected function spare(dc as Graphics.Dc, w as World, spentMs as Number) as Boolean {
        return false;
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
        (mOverlay as Overlay).loading(dc, self, 0.0);
    }

    protected function voice() as Sound {
        return new Sound();
    }

    private function load(dc as Graphics.Dc) as Void {
        var screens = mOverlay as Overlay;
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
        save();
        kit.load();
        screens.loading(dc, self, kit.done.toFloat() / kit.many());
        if (mRetryAt > 0) { screens.waiting(dc); }
        if (sound == null) { sound = voice(); }
        (sound as Sound).step(CUE_NONE);
        if (kit.done < kit.many()) { return; }
        var width = dc.getWidth();
        var height = dc.getHeight();
        lay(w.level, kit, width, height);
        screens.light(null);
        var lights = mLights;
        if (lights == null) { lights = new Lights(); }
        mLights = lights;
        mCast = new Cast(lights, mHall, kit);
        mThrough = null;
        var made = new Walls(kit, w.level, lights, width, height);
        var brights = w.script == null ? [] as Array<Float> : (w.script as Script).brights();
        for (var i = 0; i < brights.size(); i++) { made.at(brights[i]); }
        mWallsBehindCard = made;
        for (var i = 0; i < mFloors.size(); i++) { mFloors[i].lantern = made.lantern; }
        if (mSunk != null) { (mSunk as Strips).lantern = made.lantern; }
        mRetryAt = 0;
        mLast = System.getTimer();
    }

    private function lay(level as Level, kit as Kit, width as Number, height as Number) as Void {
        mRoof = level.roof;
        mHasWater = level.mirrors.size() > 0;
        mSnug = level.lows.size() > 0;
        var many = kit.planes.size() / (level.then.size() > 0 ? 2 : 1);
        for (var i = 0; i < many; i++) {
            var snug = mSnug && i == many - 1;
            var up = i % 2 == 1 || snug;
            // From the open wagon the ceiling is nearer, and then more of its strips' ends show.
            var drop = up ? WALL - EYE - (level.track.size() > 0 ? DECK : 0.0) : EYE;
            var edges = level.lantern != 0 ? (up ? ROOF_EDGES : CELLAR_EDGES) : up ? CEILING_EDGES : level.flat && !level.slanted ? FLOOR_EDGES : YARD_EDGES;
            if (level.tipped) { edges = up ? TIP_CEILING_EDGES : TIP_FLOOR_EDGES; }
            if (up && !snug && level.cellar && level.lantern == 0) { edges = HIGH_EDGES; }
            if (level.tall) { edges = i == 0 ? HALL_EDGES : up ? UNDER_EDGES : GALLERY_EDGES; }
            // Nobody sees both the gallery's floor and its underside, and under one roof each is on the screen before the next is turned, unless water mirrors the ceiling later.
            var plan = new Plan(kit.planes[i], level.boxes[i], edges, up && level.cellar && !snug, (snug ? !mHasWater : i == 3) || !up && i == 2 && (level.tall || level.cellar && !mHasWater) ? mPlans[1].picture : null);
            mPlans.add(plan);
            mFloors.add(new Strips(plan, edges, drop, up, i == 0 || i == 1 && !level.tall, level.tall ? HALL_HAZE : up && !snug || level.roofless ? level.haze : HAZE_A_SQUARE, level.tall || level.tipped, width, height));
        }
        if (level.flat && !level.cellar) { return; }
        if (level.tall) {
            mFloors.add(new Strips(mPlans[0], LOW_EDGES, EYE, false, true, HALL_HAZE, true, width, height));
            mHall = new Hall(mPlans, mFloors, level);
            return;
        }
        if (level.cellar) {
            if (mHasWater) {
                var sunk = new Strips(mPlans[1], mPlans[1].edges, EYE + mRoof, false, true, level.haze, false, width, height);
                sunk.inWater = true;
                if (level.lantern == 0) { sunk.shade(MURK); }
                mSunk = sunk;
            }
            return;
        }
        // Close by, each of the ramp's strips is two of the floor's.
        var all = mPlans[0].edges;
        var fine = mPlans[0].farStrips;
        var edges = all.slice(0, fine);
        for (var i = fine; i < all.size(); i += 2) { edges.add(all[i]); }
        if (edges[edges.size() - 1] != all[all.size() - 1]) { edges.add(all[all.size() - 1]); }
        mRamp = new Strips(mPlans[0], edges, EYE, false, false, HAZE_A_SQUARE, false, width, height);
        mSky = new Sky(kit.sky as Graphics.BufferedBitmap, width, height);
    }

    // How much time passes in the world in so many real ms.
    protected function passes(w as World, ms as Number) as Number {
        return ms;
    }

    private function play(w as World) as Void {
        var now = System.getTimer();
        var ms = now - mLast;
        mLast = now;
        var real = ms > MAX_REAL_MS ? MAX_REAL_MS : ms;
        if (!frozen && at == AT_PLAY) { real = passes(w, real); }
        ms = real > MAX_STEP_MS ? MAX_STEP_MS : real;
        if (!frozen && (at == AT_PLAY || at == AT_TITLE)) {
            if (at == AT_PLAY) { touch.step(w, now); }
            if (at == AT_TITLE || botPlays) { (mBot as Bot).advance(w, ms); }
            if (real > 0) { w.advance(ms, real); }
            var heard = sound;
            if (heard != null && at == AT_PLAY) { heard.step(w.cue); }
            w.busy = w.cue != CUE_NONE;
            w.cue = CUE_NONE;
            if (w.shook && at == AT_PLAY && Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(90, 220)] as Array<Attention.VibeProfile>); }
            w.shook = false;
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
        var square = w.y.toNumber() * LEVEL_WIDE + w.x.toNumber() + (mHall != null && w.z + EYE > w.level.raised ? CELLS : 0);
        if (w.level.books[square] == null) { return; }
        stand(made, w);
        lights.gather(w, made.sin, made.cos);
        var book = w.level.book(square, made.sector) as Array<Number>;
        var flags = book[0];
        cast.gather(w, made, (flags & BOOK_UPPER) != 0);
        // A hall's walls are drawn from `onUpdate`, as from here they would need more stack than there is.
        if (mHall != null) {
            (mHall as Hall).book = book;
            return;
        }
        if (!shuts(w)) {
            far(dc, made, book, ajar == 1 ? 0 : 1);
            low(dc, made, book, ajar == 1 ? 0 : 1);
            underfoot(dc, made);
        }
        var sloping = book[5] >> 12;
        var upper = (flags & BOOK_UPPER) != 0;
        var ramp = BOOK_HEAD + (flags >> 4 & 1023);
        var raised = BOOK_HEAD + (flags >> 14 & 1023);
        lights.pools(dc, made, 0.0, sloping > 0 ? LEAST_DROP : RAISED);
        var at = BOOK_HEAD;
        if (mSnug) {
            at += flags >> 24;
            made.draw(dc, book, BOOK_HEAD, at, ajar, cast, HIGHEST_RANK);
            snug(dc, made, book[3 + (ajar == 1 ? 0 : 1)] >> 12);
        }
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
        if (flags >> 24 > 0 && !mSnug) {
            var roof = BOOK_HEAD + (flags >> 24);
            made.draw(dc, book, at, roof, ajar, cast, OUTSIDE - 1);
            above(dc, made, book, ajar == 1 ? 0 : 1);
            at = roof;
        }
        if (holds(book, at, ajar)) { return; }
        made.draw(dc, book, at, book.size(), ajar, cast, -1);
    }

    // Draws an app's own sky, all over the view. Returns whether there is one.
    protected function outside(dc as Graphics.Dc, made as Walls) as Boolean {
        return false;
    }

    // What this frame's view of the room is drawn on, if it is drawn at all.
    protected function canvas(dc as Graphics.Dc, w as World) as Graphics.Dc? {
        return dc;
    }

    // Shows the level as it was at its other time, or as it is.
    protected function goTo(then as Boolean) as Void {
        var made = walls as Walls;
        var planes = (mKit as Kit).planes;
        var many = planes.size() / 2;
        made.level.alarm(then);
        made.wear(then);
        for (var i = 0; i < many; i++) { mPlans[i].show(planes[then ? i + many : i]); }
    }

    // Draws what an app has on the floor, before all that stands on it.
    protected function underfoot(dc as Graphics.Dc, made as Walls) as Void {}

    // Whether walls near by hide all of the floor and ceiling, which then aren't drawn.
    protected function shuts(w as World) as Boolean {
        return false;
    }

    // Whether an app draws the last walls of a book itself, in `rest`, which has more of the stack left.
    protected function holds(book as Array<Number>, from as Number, ajar as Number) as Boolean {
        return false;
    }

    protected function rest(dc as Graphics.Dc, w as World) as Void {}

    // Puts the camera behind a hole in a wall, in a level that is all at one height, and draws the floor and ceiling that show through it. Returns the walls to draw next, with `mThrough` among them, or null. `back` then has to follow. Any clip is the caller's, and nothing of the floor under `clipped` is drawn.
    protected function beyond(dc as Graphics.Dc, w as World, square as Number, x as Float, y as Float, heading as Float, past as Array<Float>, top as Number, foot as Number, clipped as Number, open as Number) as Array<Number>? {
        var made = walls as Walls;
        var lights = mLights as Lights;
        if (w.level.books[square] == null) { return null; }
        var cast = through();
        mWas = [made.x, made.y, made.sin, made.cos, lights.reachesAhead] as Array<Float>;
        made.x = x;
        made.y = y;
        made.sin = Math.sin(heading).toFloat();
        made.cos = Math.cos(heading).toFloat();
        made.past = past;
        lights.turn(made.sin, made.cos, 2.0 * LEVEL_WIDE);
        var over = mRoof - made.eye;
        var wipe = w.level.pits.size() > 0 || mHasWater;
        dc.setColor(GROUND_FOG, GROUND_FOG);
        dc.fillRectangle(0, 0, dc.getWidth(), dc.getHeight());
        var sector = (heading / (TURN / SECTORS)).toNumber() % SECTORS;
        var key = pastKey(square, past, sector);
        var book = mPasts[key];
        if (book == null) {
            book = made.before(w.level.book(square, sector) as Array<Number>, past);
            if (mPasts.size() >= MOST_PASTS) { mPasts = {} as Dictionary<Number, Array<Number> >; }
            mPasts[key] = book;
        }
        // The book's own strips are for a camera in that square.
        var gap = 1 - (x - past[0]) * past[2] - (y - past[1]) * past[3];
        for (var i = 0; i < 2; i++) {
            var strips = book[(i == 0 ? 3 : 1) + open];
            var floor = mFloors[1 - i];
            var drop = i == 0 ? over : made.eye;
            var first = floor.since(mPlans[1 - i].edges[strips & 63] + gap);
            var end = floor.until(drop, i == 0 ? made.horizon - top : foot - made.horizon);
            if (strips == 0 || first >= end) { continue; }
            mPlans[1 - i].turn(made, first, end, i == 1 && wipe);
            if (i == 1 && clipped < foot) {
                // A strip's picture begins up to a row above it.
                var shown = floor.until(drop, clipped - made.horizon) + 1;
                if (shown > 1 && shown < end) { end = shown; }
            }
            floor.lay(dc, drop, first, end);
        }
        lights.pools(dc, made, 0.0, RAISED);
        cast.beyond = square;
        cast.hole = past;
        cast.gather(w, made, false);
        return book;
    }

    // What a camera sees of all that never moves: `at` is x, y, how much higher than the player's its eye is, its heading and its tip. For a level without a gallery.
    protected function still(w as World, at as Array<Float>, width as Number, height as Number) as Graphics.BufferedBitmap {
        var seen = Graphics.createBufferedBitmap({:width => width, :height => height, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        var script = w.script as Script;
        var was = [w.x, w.y, w.z, w.heading, script.tip] as Array<Float>;
        var those = [w.monsters, w.barrels, w.items, w.shots, w.flying, w.blasts, w.puffs] as Array;
        w.monsters = [] as Array<Monster>;
        w.barrels = [] as Array<Barrel>;
        w.items = [] as Array<Item>;
        w.shots = [] as Array<Shot>;
        w.flying = [] as Array<Rocket>;
        w.blasts = [] as Array<Remains>;
        w.puffs = [] as Array<Remains>;
        put(w, script, at);
        (mCast as Cast).blends = false;
        picture(seen.getDc(), w);
        (mCast as Cast).blends = true;
        put(w, script, was);
        w.monsters = those[0] as Array<Monster>;
        w.barrels = those[1] as Array<Barrel>;
        w.items = those[2] as Array<Item>;
        w.shots = those[3] as Array<Shot>;
        w.flying = those[4] as Array<Rocket>;
        w.blasts = those[5] as Array<Remains>;
        w.puffs = those[6] as Array<Remains>;
        return seen;
    }

    private function put(w as World, script as Script, at as Array<Float>) as Void {
        w.x = at[0];
        w.y = at[1];
        w.z = at[2];
        w.heading = at[3];
        script.tip = at[4];
    }

    // Draws what can move on a picture that `still` has made and that is now `scale` of its size, whose middle is at `middle` and `half`. What hides any of it is put back from `empty`. Each two of `fronts` are one face that can: left edge << 16 | width << 8 | top, then how near its ends are as FRONT_NEAR / squares ahead, the left one << 16.
    protected function shoot(dc as Graphics.Dc, w as World, at as Array<Float>, scale as Float, middle as Float, half as Float, actor as Number, empty as Graphics.BufferedBitmap, fronts as Array<Number>) as Void {
        var made = walls as Walls;
        var was = [made.x, made.y, made.sin, made.cos, made.eye, made.focal, made.middle, made.horizon] as Array<Float>;
        made.x = at[0];
        made.y = at[1];
        made.sin = Math.sin(at[3]).toFloat();
        made.cos = Math.cos(at[3]).toFloat();
        made.eye = at[2] + EYE;
        made.focal = was[5] * scale;
        made.middle = middle;
        made.horizon = half - at[4] * made.focal;
        var cast = through();
        cast.beyond = -1;
        cast.movers = true;
        cast.actor = actor;
        cast.gather(w, made, false);
        var over = cast.sift(made, fronts, dc.getWidth());
        while (cast.next >= 0) {
            var pieces = over[cast.next] as Array<Number>;
            cast.drawPast(dc, made, cast.next - 1, 1.0);
            for (var i = 0; i < pieces.size(); i++) {
                var piece = pieces[i];
                var top = piece & 255;
                dc.drawBitmap2(0, 0, empty, {:bitmapX => piece >> 16, :bitmapY => top, :bitmapWidth => piece >> 8 & 255, :bitmapHeight => dc.getHeight() - top});
            }
        }
        cast.movers = false;
        made.x = was[0];
        made.y = was[1];
        made.sin = was[2];
        made.cos = was[3];
        made.eye = was[4];
        made.focal = was[5];
        made.middle = was[6];
        made.horizon = was[7];
    }

    private function pastKey(square as Number, past as Array<Float>, sector as Number) as Number {
        return (square * 5 + past[2].toNumber() + 2 * past[3].toNumber() + 2) * SECTORS + sector;
    }

    protected function through() as Cast {
        var cast = mThrough;
        if (cast == null) {
            cast = new Cast(mLights as Lights, null, mKit as Kit);
            cast.blends = false;
            mThrough = cast;
        }
        return cast;
    }

    protected function lookAhead(w as World, square as Number, past as Array<Float>) as Boolean {
        if (w.level.books[square] == null || mPasts.size() >= MOST_PASTS) { return false; }
        for (var sector = 0; sector < SECTORS; sector++) {
            var key = pastKey(square, past, sector);
            if (mPasts.hasKey(key)) { continue; }
            mPasts[key] = (walls as Walls).before(w.level.book(square, sector) as Array<Number>, past);
            return true;
        }
        return false;
    }

    protected function back() as Void {
        var made = walls as Walls;
        var was = mWas;
        made.past = null;
        made.x = was[0];
        made.y = was[1];
        made.sin = was[2];
        made.cos = was[3];
        (mLights as Lights).turn(was[2], was[3], was[4]);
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

    // Moves the camera a little from where the player is, but not out of that square.
    protected function sway(made as Walls, w as World) as Void {}

    private function stand(made as Walls, w as World) as Void {
        made.x = w.x;
        made.y = w.y;
        made.eye = w.z + EYE;
        made.heading = w.heading;
        sway(made, w);
        made.sin = Math.sin(made.heading).toFloat();
        made.cos = Math.cos(made.heading).toFloat();
        var bright = made.level.alarmed && made.level.then.size() > 0 ? 1.0 : w.brightness();
        made.bright = bright;
        made.sector = ((made.heading / (TURN / SECTORS)).toNumber() % SECTORS + SECTORS) % SECTORS;
        made.start();
        if (w.script != null && (w.script as Script).tip != mTip) { tilt(made, (w.script as Script).tip); }
        if (made.pixelsDown != mPixelsDown) { nod(made); }
        var lantern = made.lantern;
        if (lantern != null) {
            lantern.burn(w);
            if (lantern.scale == mShone) { return; }
            mShone = lantern.scale;
            (mOverlay as Overlay).light(lantern.at(IN_HAND));
            return;
        }
        if (bright != mBright) {
            mBright = bright;
            for (var i = 0; i < mFloors.size(); i++) { mFloors[i].shade(bright); }
            if (mSunk != null) { (mSunk as Strips).shade(bright * MURK); }
        }
    }

    // Unlike a tip or another eye height, this leaves the strips' matrices as they are.
    private function nod(made as Walls) as Void {
        made.horizon += made.pixelsDown - mPixelsDown;
        mPixelsDown = made.pixelsDown;
        for (var i = 0; i < mFloors.size(); i++) { mFloors[i].pixelsDown = mPixelsDown; }
        if (mRamp != null) { (mRamp as Strips).pixelsDown = mPixelsDown; }
        if (mSunk != null) { (mSunk as Strips).pixelsDown = mPixelsDown; }
    }

    private function tilt(made as Walls, tip as Float) as Void {
        mTip = tip;
        var level = made.half - tip * made.focal;
        made.horizon = level + mPixelsDown;
        made.high = 2 * (made.half + tip.abs() * made.focal);
        for (var i = 0; i < mFloors.size(); i++) { mFloors[i].tilt(level); }
        if (mRamp != null) { (mRamp as Strips).tilt(level); }
        if (mSunk != null) { (mSunk as Strips).tilt(level); }
    }

    // The black of a pit and its sides, before the low floor, which has holes there. Returns whether any shows.
    private function chasm(dc as Graphics.Dc, made as Walls) as Boolean {
        var pits = made.level.pits[made.y.toNumber() * LEVEL_WIDE + made.x.toNumber()];
        if (pits == null) { return false; }
        var from = pits[made.sector];
        var to = pits[made.sector + 1];
        if (from == to || pits[from] == 0) { return false; }
        dc.setColor(0x000000, 0x000000);
        dc.fillRectangle(0, made.horizon, dc.getWidth(), pits[from] * made.focal / 100 + 2);
        made.draw(dc, pits, from + 1, to, 1, mCast as Cast, HIGHEST_RANK);
        var lamp = (mCast as Cast).falling;
        if (lamp != null && lamp[2] < 0) { (mCast as Cast).fall(dc, made); }
        return true;
    }

    // The sky and the ceiling: what no wall is behind. `open` is 1 when some door is, and more is in sight.
    private function far(dc as Graphics.Dc, made as Walls, book as Array<Number>, open as Number) as Void {
        var flags = book[0];
        var floors = mFloors;
        var eye = made.eye;
        var half = made.horizon;
        var roof = (flags & BOOK_ROOF) != 0 ? 3 : 1;
        var over = (roof == 3 ? RAISED + WALL : mRoof) - eye;
        var strips = over > 0 ? book[3 + open] & 4095 : 0;
        var ground = (flags & BOOK_LOW) != 0 ? 0 : 2;
        var foot = floors[ground].gap(eye - (ground == 2 ? RAISED : 0.0)) + 2;
        dc.setColor(SEAM, SEAM);
        dc.clear();
        dc.setColor(GROUND_FOG, GROUND_FOG);
        if ((flags & BOOK_SKY) != 0 && outside(dc, made)) {
        } else if ((flags & BOOK_SKY) != 0) {
            (mSky as Sky).draw(dc, made.heading, half - made.half);
            dc.fillRectangle(0, half, dc.getWidth(), foot);
        } else {
            var head = strips > 0 ? floors[roof].gap(over) + 1 : 1;
            if (made.level.shaft.size() > 0) { head = half; }
            dc.fillRectangle(0, half - head, dc.getWidth(), head + foot);
        }
        if (flags >> 24 == 0 || mSnug) { above(dc, made, book, open); }
    }

    // The low floor, after the water and pits in its holes, the nearer last and each between its own sides.
    private function low(dc as Graphics.Dc, made as Walls, book as Array<Number>, open as Number) as Void {
        var level = made.level;
        var wet = false;
        if (!mHasWater || level.pits.size() == 0) {
            wet = mHasWater ? reflect(dc, made, book[3 + open] & 4095) : level.pits.size() > 0 && chasm(dc, made) || level.cellar && (book[0] & BOOK_SKY) != 0;
        } else {
            var pitLast = away(made, level.hole) < away(made, level.pool);
            for (var i = 0; i < 2; i++) {
                var pit = pitLast == (i == 1);
                if (clip(dc, made, pit ? level.hole : level.pool) && (pit ? chasm(dc, made) : reflect(dc, made, book[3 + open] & 4095))) { wet = true; }
            }
            dc.clearClip();
        }
        var strips = book[1 + open];
        var slope = level.cellar ? 0 : book[5] >> 12;
        if (strips > 0 || slope > 0) {
            var first = slope > 0 && (strips == 0 || (slope & 63) < (strips & 63)) ? slope & 63 : strips & 63;
            var last = slope >> 6 > strips >> 6 ? slope >> 6 : strips >> 6;
            mPlans[0].turn(made, first, last, wet);
            if (strips > 0) { mFloors[0].lay(dc, made.eye, strips & 63, strips >> 6); }
            if (wet || made.level.roofless) { banks(dc, made); }
        }
    }

    // How far off a box on the floor is, squared.
    private function away(made as Walls, box as Array<Number>) as Float {
        var dx = made.x < box[0] ? box[0] - made.x : made.x > box[2] ? made.x - box[2] : 0.0;
        var dy = made.y < box[1] ? box[1] - made.y : made.y > box[3] ? made.y - box[3] : 0.0;
        return dx * dx + dy * dy;
    }

    // Keeps what is drawn next between the sides of a box on the floor. Returns whether any of it is ahead.
    private function clip(dc as Graphics.Dc, made as Walls, box as Array<Number>) as Boolean {
        var least = 9.0;
        var most = -9.0;
        var x0 = 0.0;
        var z0 = 0.0;
        for (var i = 0; i < 5; i++) {
            var dx = box[i % 4 == 1 || i % 4 == 2 ? 2 : 0] - made.x;
            var dy = box[i % 4 < 2 ? 1 : 3] - made.y;
            var z1 = dx * made.sin + dy * made.cos;
            var x1 = dx * made.cos - dy * made.sin;
            // Where the edge from the last corner comes into view, or goes out of it.
            if (i > 0 && (z0 < BOX_NEAREST) != (z1 < BOX_NEAREST)) {
                var side = (x0 + (x1 - x0) * (BOX_NEAREST - z0) / (z1 - z0)) / BOX_NEAREST;
                if (side < least) { least = side; }
                if (side > most) { most = side; }
            }
            if (z1 >= BOX_NEAREST) {
                var side = x1 / z1;
                if (side < least) { least = side; }
                if (side > most) { most = side; }
            }
            x0 = x1;
            z0 = z1;
        }
        if (least < -1) { least = -1.0; }
        if (most > 1) { most = 1.0; }
        if (most <= least) { return false; }
        dc.setClip(made.middle + least * made.focal, 0, (most - least) * made.focal + 1, dc.getHeight());
        return true;
    }

    // Before the low floor, which has holes where there is water and so hides the rest. Returns whether any shows.
    private function reflect(dc as Graphics.Dc, made as Walls, ceiling as Number) as Boolean {
        var mirrors = made.level.mirrors[made.y.toNumber() * LEVEL_WIDE + made.x.toNumber()];
        if (mirrors == null || mirrors[made.sector] == mirrors[made.sector + 1]) { return false; }
        var cast = mCast as Cast;
        var eye = made.eye;
        (mSunk as Strips).lay(dc, eye + mRoof, ceiling & 63, ceiling >> 6);
        made.eye = made.level.polished ? eye : eye + SWELL * Math.sin(System.getTimer() / SWELL_MS).toFloat();
        made.flip = -1.0;
        made.draw(dc, mirrors, mirrors[made.sector], mirrors[made.sector + 1], 1, cast, -1);
        made.flip = 1.0;
        made.eye = eye;
        cast.rewind();
        if (!made.level.polished) { rings(dc, made); }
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
                drop(i, now, made);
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

    private function drop(i as Number, now as Number, made as Walls) as Void {
        var pool = made.level.pool;
        var x = 0.0;
        var y = 0.0;
        // The box can hold more than one pool, and what is between them.
        for (var k = 0; k < DROP_TRIES; k++) {
            mDrops++;
            x = pool[0] + 0.4 + mDrops * 7 % 11 / 11.0 * (pool[2] - pool[0] - 0.8);
            y = pool[1] + 0.4 + mDrops * 5 % 13 / 13.0 * (pool[3] - pool[1] - 0.8);
            if (made.level.cells[y.toNumber() * LEVEL_WIDE + x.toNumber()] == CELL_CRATE && (x - made.x).abs() + (y - made.y).abs() < DROP_REACH) { break; }
        }
        // The second of the first two falls half a ring later, and they keep that apart.
        mDropAt[i] = mDropAt[i] < 0 ? now - i * RING_MS.toNumber() / RINGS : now;
        mDropX[i] = x;
        mDropY[i] = y;
        if (made.lantern != null) { (world as World).sound(DRIP); }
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

    // Whether every side of the shaft that the viewer in it faces is too far off for the ceiling beyond to show.
    private function inside(made as Walls, shaft as Array<Number>) as Boolean {
        var x = made.x;
        var y = made.y;
        if (x < shaft[0] || y < shaft[1] || x >= shaft[2] || y >= shaft[3]) { return false; }
        return (made.sin < SHAFT_FACES || shaft[2] - x > SHAFT_DARK) && (made.sin > -SHAFT_FACES || x - shaft[0] > SHAFT_DARK)
            && (made.cos < SHAFT_FACES || shaft[3] - y > SHAFT_DARK) && (made.cos > -SHAFT_FACES || y - shaft[1] > SHAFT_DARK);
    }

    private function above(dc as Graphics.Dc, made as Walls, book as Array<Number>, open as Number) as Void {
        var flags = book[0];
        var roof = (flags & BOOK_ROOF) != 0 ? 3 : 1;
        var over = (roof == 3 ? RAISED + WALL : mRoof) - made.eye;
        var strips = book[3 + open] & 4095;
        if (over <= 0 || strips == 0 || mSnug && made.bright < ROOF_SHOWS_FROM) { return; }
        var end = strips >> 6;
        if (made.level.cellar) {
            var shown = mFloors[roof].shown(over);
            // From higher up than the lists were made for, nearer strips show too.
            if (end > shown || made.eye > EYE + STEP_UP) { end = shown; }
        }
        var shaft = made.level.shaft;
        if (shaft.size() > 0) {
            if (inside(made, shaft)) { return; }
            mPlans[roof].beside(shaft, made.x);
        }
        mPlans[roof].turn(made, strips & 63, end, (flags & BOOK_SKY) != 0 || shaft.size() > 0);
        mFloors[roof].lay(dc, over, strips & 63, end);
    }

    // The low ceilings, which hide the tops of what is beyond them.
    private function snug(dc as Graphics.Dc, made as Walls, strips as Number) as Void {
        var over = WALL - made.eye;
        if (strips == 0 || over <= 0) { return; }
        var at = mPlans.size() - 1;
        mPlans[at].turn(made, strips & 63, strips >> 6, true);
        mFloors[at].lay(dc, over, strips & 63, strips >> 6);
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
        dc.setColor(made.bright < 1 ? dimmed(UNDER_RAMP, made.bright) : UNDER_RAMP, Graphics.COLOR_TRANSPARENT);
        between(dc, left, right, 2);
        (mRamp as Strips).lean(dc, drop, rise * made.cos, -rise * made.sin, half(strips & 63, false), half(strips >> 6, true), made, ramp);
        dc.setColor(made.bright < 1 ? dimmed(KERB, made.bright) : KERB, Graphics.COLOR_TRANSPARENT);
        between(dc, left, lines[1], 2);
        between(dc, lines[2], right, 2);
        between(dc, left, right, 3);
    }
}

class Controls extends WatchUi.BehaviorDelegate {
    protected var mView as Stage;

    function initialize(view as Stage) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onKeyPressed(event as WatchUi.KeyEvent) as Boolean {
        var key = event.getKey();
        if (mView.at == AT_PLAY && mView.skip()) { return true; }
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
        if (mView.at == AT_PLAY && mView.skip()) { return true; }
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
        if (mView.touch.drag(event.getType(), at[0], at[1])) {
            if (mView.touch.fell) { mView.swipeDown(); } else { mView.swipe(); }
        }
        return true;
    }

    // Comes after the drag that has already changed the weapon, or alone if the finger was too quick to follow.
    function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
        var way = event.getDirection();
        if (mView.at == AT_TITLE && (way == WatchUi.SWIPE_LEFT || way == WatchUi.SWIPE_RIGHT)) {
            mView.choose(way == WatchUi.SWIPE_LEFT ? 1 : -1);
            return true;
        }
        if (mView.at != AT_PLAY || way != WatchUi.SWIPE_UP && (way != WatchUi.SWIPE_DOWN || !mView.touch.minds)) { return false; }
        if (mView.touch.swipe()) {
            if (way == WatchUi.SWIPE_DOWN) { mView.swipeDown(); } else { mView.swipe(); }
        }
        return true;
    }
}
