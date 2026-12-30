import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

const BEST_KEY = "best";
const COVERED_MS = 1500;
const RETRY_MS = 700;
const MARKS_MS = 1500;
const SET_LEAST_MS = 1300;
const SET_SPREAD_MS = 1500;
const FALSE_MS = 1800;
// People tap on past the end of a race or into a pause. The next tap counts once they have stopped for this long.
const REST_MS = 700;
const AFTER_MS = 1600;
const GIVE_UP_MS = 30000;

enum { AT_TITLE, AT_MARKS, AT_SET, AT_RUN, AT_FALSE, AT_DONE, AT_PAUSE }

class FloodlitApp extends Application.AppBase {
    private var mView as FloodlitView?;

    function initialize() {
        AppBase.initialize();
    }

    function onStop(state as Dictionary?) as Void {
        var view = mView;
        if (view != null) { view.pack(); }
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new FloodlitView();
        mView = view;
        return [view, new FloodlitInput(view)];
    }
}

class FloodlitView extends WatchUi.View {
    var at as Number = AT_TITLE;
    var middle as Number = 233;
    var ready as Boolean = false;
    var own as Stride = new Stride();
    var rivals as Rivals = new Rivals();
    var touches as Touches = new Touches();
    var warned as Boolean = false;
    var out as Boolean = false;
    var place as Number = 0;
    var best as Number = 0;
    var isBest as Boolean = false;
    // ms, side, worth, ratio of each step, for DevTools.
    var taps as Array<Numeric> = [] as Array<Numeric>;
    // System time of the gun, or of the start of the wait for it.
    private var mFrom as Number = 0;
    private var mGunIn as Number = 0;
    private var mPausedAt as Number = 0;
    private var mTappedAt as Number = -10000;
    private var mBefore as Number = 0;
    private var mCheered as Boolean = false;
    private var mDrawnAt as Number = 0;
    var sound as Sound?;
    private var mScene as Scene?;
    private var mCast as Cast?;
    private var mStadium as Stadium?;
    private var mHud as Hud?;
    private var mCovered as Timer.Timer = new Timer.Timer();
    private var mRetryAt as Number = 0;

    function initialize() {
        View.initialize();
        var saved = Application.Storage.getValue(BEST_KEY);
        if (saved instanceof Number) { best = saved; }
    }

    function onLayout(dc as Graphics.Dc) as Void {
        var width = dc.getWidth();
        var height = dc.getHeight();
        middle = width / 2;
        // Never drawn: only a Selectable hears a finger land. They overlap by a pixel, as a touch on the edge reaches neither.
        setLayout([zone("left", 0, width / 2 + 1, height), zone("right", width / 2, width - width / 2, height)] as Array<WatchUi.Drawable>);
        mHud = new Hud(width, height);
        mScene = new Scene(width, height);
    }

    private function zone(name as String, x as Number, wide as Number, high as Number) as WatchUi.Selectable {
        return new WatchUi.Selectable({:identifier => name, :locX => x, :locY => 0, :width => wide, :height => high});
    }

    function onShow() as Void {
        mCovered.stop();
        WatchUi.requestUpdate();
    }

    function onHide() as Void {
        pause();
        mCovered.start(method(:pack), COVERED_MS, false);
    }

    // Gives back the graphics memory, which an app under another one keeps otherwise.
    function pack() as Void {
        mCovered.stop();
        mCast = null;
        mStadium = null;
        ready = false;
    }

    // Milliseconds after the gun, or before it as a negative number while the runners wait.
    function now() as Number {
        var clock = at == AT_PAUSE ? mPausedAt : System.getTimer();
        return at == AT_MARKS || at == AT_SET ? clock - mFrom - mGunIn : clock - mFrom;
    }

    function running() as Boolean {
        return at == AT_MARKS || at == AT_SET || at == AT_RUN || at == AT_FALSE;
    }

    function pause() as Boolean {
        if (!running()) { return false; }
        if (at == AT_RUN) {
            mPausedAt = System.getTimer();
            at = AT_PAUSE;
        } else {
            at = AT_TITLE;
        }
        mTappedAt = System.getTimer();
        return true;
    }

    // DOWN turns the sound off and on, before a race or while it's paused.
    function quieten() as Boolean {
        if ((at != AT_TITLE && at != AT_PAUSE) || sound == null) { return false; }
        (sound as Sound).toggle();
        return true;
    }

    // A step from either side, or the press that starts, goes on or runs again.
    function tap(side as Number) as Void {
        var clock = System.getTimer();
        var rested = clock - mTappedAt > REST_MS;
        mTappedAt = clock;
        if (at == AT_RUN) {
            var ms = clock - mFrom;
            if (own.step(ms, side)) {
                if (sound != null) { (sound as Sound).step(own); }
                if (!DIAGNOSTICS) { return; }
                taps.add(ms);
                taps.add(side);
                taps.add(own.worth);
                taps.add(own.ratio);
            }
        } else if (at == AT_SET) {
            at = AT_FALSE;
            out = warned;
            warned = true;
            mFrom = clock;
        } else if (!rested || !ready) {
            return;
        } else if (at == AT_PAUSE) {
            mFrom += clock - mPausedAt;
            at = AT_RUN;
        } else if (at == AT_TITLE || at == AT_DONE) {
            warned = false;
            line();
        }
    }

    // Puts the runners on their marks.
    private function line() as Void {
        own = new Stride();
        rivals = new Rivals();
        taps = [] as Array<Numeric>;
        place = 0;
        out = false;
        isBest = false;
        mBefore = 0;
        mCheered = false;
        mFrom = System.getTimer();
        mGunIn = MARKS_MS + SET_LEAST_MS + Math.rand() % SET_SPREAD_MS;
        if (DIAGNOSTICS) { touches.clear(); }
        if (mCast != null) { (mCast as Cast).forget(); }
        at = AT_MARKS;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        try {
            var cast = mCast;
            if (cast == null && System.getTimer() > mRetryAt) {
                cast = new Cast();
                mCast = cast;
                mStadium = new Stadium();
            }
            var stadium = mStadium;
            if (cast == null || stadium == null) {
                (mHud as Hud).loading(dc, 0.0);
                if (mRetryAt > 0) { (mHud as Hud).waiting(dc); }
            } else if (!stadium.load() || !cast.load()) {
                (mHud as Hud).loading(dc, (stadium.done() + cast.done()).toFloat() / (stadium.count() + cast.count()));
                if (mRetryAt > 0) { (mHud as Hud).waiting(dc); }
            } else {
                if (sound == null) { sound = new Sound(); }
                ready = true;
                mRetryAt = 0;
                play(dc, cast, stadium);
            }
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            pack();
            mRetryAt = System.getTimer() + RETRY_MS;
        }
        WatchUi.requestUpdate();
    }

    private function play(dc as Graphics.Dc, cast as Cast, stadium as Stadium) as Void {
        var ms = now();
        if (at == AT_MARKS && ms > MARKS_MS - mGunIn) { at = AT_SET; }
        if (at == AT_SET && ms >= 0) { gun(ms); }
        if (at == AT_FALSE && ms > FALSE_MS) {
            if (out) {
                at = AT_DONE;
            } else {
                line();
            }
            ms = now();
        }
        if (at == AT_RUN || (at == AT_DONE && !out)) {
            own.advance(ms);
            rivals.advance(ms, mBefore);
            mBefore = ms;
            if (at == AT_RUN && own.finish >= 0 && !mCheered) {
                mCheered = true;
                if (sound != null) { (sound as Sound).cheer(); }
            }
            if (at == AT_RUN && over(ms)) { finish(); }
        }
        if (sound != null && at != AT_RUN) { (sound as Sound).wait(at == AT_DONE); }
        var drawn = System.getTimer();
        var scene = mScene as Scene;
        scene.draw(dc, cast, stadium, own, rivals, at == AT_RUN || at == AT_PAUSE || at == AT_DONE ? ms : at == AT_SET ? -1 : -9999, drawn - mDrawnAt);
        mDrawnAt = drawn;
        if (DIAGNOSTICS) { drawn = System.getTimer(); }
        (mHud as Hud).draw(dc, self, cast, ms);
        if (DIAGNOSTICS) {
            scene.layers[LAYER_HUD] = System.getTimer() - drawn;
            if (at == AT_DONE) { touches.print(); }
        }
    }

    private function gun(late as Number) as Void {
        mFrom = System.getTimer() - late;
        at = AT_RUN;
        if (Attention has :vibrate) {
            Attention.vibrate([new Attention.VibeProfile(100, 90)] as Array<Attention.VibeProfile>);
        }
        if (sound != null) { (sound as Sound).gun(); }
    }

    private function over(ms as Number) as Boolean {
        return own.finish >= 0 ? ms > own.finish + AFTER_MS : ms > GIVE_UP_MS;
    }

    private function finish() as Void {
        at = AT_DONE;
        if (own.finish >= 0) {
            place = 1;
            for (var i = 1; i < RUNNERS; i++) {
                if (rivals.finish[i] < own.finish) { place++; }
            }
            if (best == 0 || own.finish < best) {
                best = own.finish;
                isBest = true;
                Application.Storage.setValue(BEST_KEY, best);
            }
        }
        if (DIAGNOSTICS) {
            touches.start("race ms=" + own.finish + " place=" + place + " reaction=" + own.reaction + " steps=" + own.steps);
        }
    }
}
