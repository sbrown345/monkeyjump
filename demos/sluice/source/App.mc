import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

// The levels of the game itself. Only a debug build lists any after them.
const LEVELS = 1;
const DECK_TINT = 0x5C5E66;
const DECK_RIM = 0xC89A30;
const SWIPE_HINT = "SWIPE UP: ROCKETS";
const NO_ROCKETS = "NO ROCKETS";
const MORE_ROCKETS = "ROCKETS";
const BEST_KEY = "best" + LEVELS;
const LEAST_CARRIED_ROCKETS = 2;

(:debug)
function listed() as Number {
    return levelNames().size();
}

(:release)
function listed() as Number {
    return LEVELS;
}

function scriptFor(level as Level) as Script? {
    return new Rooms(level);
}

class SluiceApp extends Application.AppBase {
    private var mView as SluiceView?;

    function initialize() {
        AppBase.initialize();
    }

    function onStop(state as Dictionary?) as Void {
        var view = mView;
        if (view != null) { view.pack(); }
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new SluiceView();
        mView = view;
        return [view, new Controls(view)];
    }
}

const COOLANT_HURTS = 6;
const COOLANT_MS = 600;

class SluiceView extends Stage {
    var endedAt as Number = 0;
    private var mWadedMs as Number = 0;
    // The stretch of the walkway that the player was last on.
    private var mStretch as Number = 0;
    private var mFeel as Feel = new Feel();

    function initialize() {
        Stage.initialize();
        var saved = Application.Storage.getValue(BEST_KEY);
        if (saved instanceof Number) { best = saved; }
    }

    protected function overlay(width as Number, height as Number) as Overlay {
        return new Screens(width, height);
    }

    // The walkway's edges lie across the squares, so the coolant can't be a kind of square, as goo is. The bot's ways go by squares, so it would wade.
    protected function passes(w as World, ms as Number) as Number {
        var isBot = botPlays || at == AT_TITLE;
        mWadedMs = !isBot && isInCoolant(w.x, w.y) ? mWadedMs + ms : 0;
        if (mWadedMs > COOLANT_MS) {
            mWadedMs -= COOLANT_MS;
            w.hurt(COOLANT_HURTS, w.x, w.y);
        }
        mFeel.pass(w, ms);
        return ms;
    }

    protected function sway(made as Walls, w as World) as Void {
        if (!frozen) { mFeel.move(made, w); }
    }

    protected function underfoot(dc as Graphics.Dc, made as Walls) as Void {
        bubble(dc, made, (world as World).ms);
    }

    function isInCoolant(x as Float, y as Float) as Boolean {
        if (x < TANK[0] || y < TANK[1] || x >= TANK[2] || y >= TANK[3]) { return false; }
        var many = WALKWAY.size();
        for (var n = 0; n < many; n++) {
            var i = (mStretch + n) % many;
            var part = WALKWAY[i];
            var alongX = part[2] - part[0];
            var alongY = part[3] - part[1];
            var long = alongX * alongX + alongY * alongY;
            var t = long > 0 ? ((x - part[0]) * alongX + (y - part[1]) * alongY) / long : 0.0;
            t = t < 0 ? 0.0 : t > 1 ? 1.0 : t;
            var dx = x - part[0] - t * alongX;
            var dy = y - part[1] - t * alongY;
            if (dx * dx + dy * dy < part[4] * part[4]) {
                mStretch = i;
                return false;
            }
        }
        return true;
    }

    // For the buttons over the map in DevTools.
    (:debug)
    function jump(x as Float, y as Float, degrees as Float) as Void {
        if (at != AT_PLAY) { begin(0, false); }
        var w = world;
        if (w == null) { return; }
        w.x = x;
        w.y = y;
        w.z = 0.0;
        w.heading = Math.toRadians(degrees).toFloat();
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

    // START, on any screen.
    function go() as Void {
        if (at == AT_PLAY) {
            var w = world;
            if (w != null && walls != null) { w.fire(); }
            return;
        }
        if (System.getTimer() - endedAt < ENDED_MS) { return; }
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
        mFeel = new Feel();
        enter(n);
    }

    protected function end(w as World) as Void {
        if (w.over == OVER_NOT) { return; }
        if (at == AT_TITLE) {
            enter(number);
        } else if (at == AT_PLAY) {
            endedAt = System.getTimer();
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
}
