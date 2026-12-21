import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;

const LOG_MS = 2000;
const MAX_STEP_MS = 50;

class FlashpointApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new FlashpointView();
        return [view, new FlashpointInput(view)];
    }
}

class FlashpointView extends WatchUi.View {
    var game as Game?;
    private var mArt as Art = new Art();
    private var mLast as Number = 0;
    private var mFrames as Number = 0;
    private var mWork as Number = 0;
    private var mFrom as Number = 0;

    function initialize() {
        View.initialize();
    }

    function onLayout(dc as Graphics.Dc) as Void {
        var half = dc.getWidth() / 2;
        setLayout([
            new WatchUi.Selectable({:identifier => "left", :locX => 0, :locY => 0, :width => half, :height => dc.getHeight()}),
            new WatchUi.Selectable({:identifier => "right", :locX => half, :locY => 0, :width => half, :height => dc.getHeight()})
        ]);
    }

    function onShow() as Void {
        mLast = 0;
        WatchUi.requestUpdate();
    }

    function onHide() as Void {
        var g = game;
        if (g != null) { g.sound.stop(); }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var now = System.getTimer();
        var g = game;
        if (g == null) {
            if (mArt.load(dc)) { game = new Game(mArt); }
            WatchUi.requestUpdate();
            return;
        }
        var step = mLast == 0 ? 22 : now - mLast;
        if (step > MAX_STEP_MS) { step = MAX_STEP_MS; }
        mLast = now;
        g.frame(dc, step);
        if (DIAGNOSTICS) { log(now, g); }
        WatchUi.requestUpdate();
    }

    private function log(now as Number, g as Game) as Void {
        if (mFrom == 0) { mFrom = now; }
        mFrames++;
        mWork += System.getTimer() - now;
        if (now - mFrom < LOG_MS) { return; }
        System.println("#F early=" + g.submitEarly + " fps=" + (mFrames * 1000 / (now - mFrom)) + " work=" + (mWork / mFrames) + " cam=" + g.camera + " " + g.census()
            + " free=" + System.getSystemStats().freeMemory);
        mFrames = 0;
        mWork = 0;
        mFrom = now;
        // Alternates so one run on the watch shows what Stage.submit is worth.
        g.submitEarly = !g.submitEarly;
    }
}

class FlashpointInput extends WatchUi.BehaviorDelegate {
    private var mView as FlashpointView;

    function initialize(view as FlashpointView) {
        BehaviorDelegate.initialize();
        mView = view;
    }

    function onSelectable(event as WatchUi.SelectableEvent) as Boolean {
        var g = mView.game;
        if (g == null) { return true; }
        var side = event.getInstance();
        var way = "left".equals(side.identifier) ? -1 : 1;
        if (side.getState() == :stateHighlighted) {
            g.steer(way);
        } else if (event.getPreviousState() == :stateHighlighted) {
            g.steer(0);
        }
        return true;
    }

    function onKey(event as WatchUi.KeyEvent) as Boolean {
        var g = mView.game;
        var key = event.getKey();
        if (g == null) { return false; }
        if (key == WatchUi.KEY_ENTER) {
            g.pressFire();
        } else if (key == WatchUi.KEY_ESC) {
            g.pressJump();
        } else if (key == WatchUi.KEY_DOWN) {
            g.pressGrenade();
        } else if (key == WatchUi.KEY_UP) {
            g.toggleAutopilot();
        } else {
            return false;
        }
        return true;
    }

    function onMenu() as Boolean {
        var menu = new WatchUi.Menu2({:title => "Flashpoint"});
        menu.addItem(new WatchUi.MenuItem("Resume", null, :resume, null));
        menu.addItem(new WatchUi.MenuItem("Restart", null, :restart, null));
        menu.addItem(new WatchUi.MenuItem("Quit", null, :quit, null));
        WatchUi.pushView(menu, new PauseInput(mView), WatchUi.SLIDE_IMMEDIATE);
        return true;
    }
}

class PauseInput extends WatchUi.Menu2InputDelegate {
    private var mView as FlashpointView;

    function initialize(view as FlashpointView) {
        Menu2InputDelegate.initialize();
        mView = view;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        var id = item.getId();
        var g = mView.game;
        if (id == :restart && g != null) { g.restart(); }
        if (id == :quit) { WatchUi.popView(WatchUi.SLIDE_IMMEDIATE); }
    }
}
