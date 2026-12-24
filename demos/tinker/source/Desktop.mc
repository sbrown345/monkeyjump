import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

class DesktopView extends WatchUi.View {
    private const TILE = 0.19;
    private const FIRST_ROW = 0.375;
    private const ROW = 0.275;
    private const COLUMN = 0.285;
    private const ALL_APPS_Y = 0.885;
    private const MIDDLE = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
    private const MINUTE_MS = 60000;

    private var mDesk as Desk;
    private var mTimer as Timer.Timer = new Timer.Timer();

    function initialize(desk as Desk) {
        View.initialize();
        mDesk = desk;
    }

    function onShow() as Void { mTimer.start(method(:onMinute), MINUTE_MS - System.getClockTime().sec * 1000, false); }
    function onHide() as Void { mTimer.stop(); }
    function onMinute() as Void {
        WatchUi.requestUpdate();
        mTimer.start(method(:onMinute), MINUTE_MS, false);
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var w = dc.getWidth(), h = dc.getHeight(), apps = mDesk.shelf.apps, first = mDesk.chosen / mDesk.PER_PAGE * mDesk.PER_PAGE;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        if (dc has :setAntiAlias) { dc.setAntiAlias(true); }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.14, Graphics.FONT_MEDIUM, Tinker.clockText(), MIDDLE);
        for (var i = first; i < apps.size() && i < first + mDesk.PER_PAGE; i++) { drawApp(dc, w, h, i - first, apps[i], i == mDesk.chosen); }
        var pages = (apps.size() + mDesk.PER_PAGE - 1) / mDesk.PER_PAGE;
        for (var p = 0; p < pages && pages > 1; p++) {
            dc.setColor(p == first / mDesk.PER_PAGE ? Graphics.COLOR_WHITE : 0x4a4f58, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(w * 0.955, h / 2 + (p - (pages - 1) / 2.0) * h * 0.035, w * 0.008);
        }
        dc.setColor(0x23262d, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(w * 0.35, h * (ALL_APPS_Y - 0.045), w * 0.3, h * 0.09, h * 0.045);
        dc.setColor(0xb8bdc6, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * ALL_APPS_Y, Graphics.FONT_XTINY, "All apps", MIDDLE);
    }

    private function drawApp(dc as Graphics.Dc, w as Number, h as Number, place as Number, app as Dictionary, chosen as Boolean) as Void {
        var x = w / 2 + (place % 3 - 1) * w * COLUMN, y = h * (FIRST_ROW + place / 3 * ROW), tile = (w * TILE).toNumber(), half = tile / 2;
        var name = app["name"] as String;
        if (chosen) {
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(x - half - 5, y - half - 5, tile + 10, tile + 10, tile * 0.28 + 5);
            dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(x - half - 2, y - half - 2, tile + 4, tile + 4, tile * 0.28 + 2);
        }
        dc.setColor(app["color"] as Number, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x - half, y - half, tile, tile, tile * 0.28);
        drawIcon(dc, app["icon"] as Array<Number>, x, y, tile * 0.64);
        dc.setColor(chosen ? Graphics.COLOR_WHITE : 0x9aa0aa, Graphics.COLOR_TRANSPARENT);
        if (dc.getTextWidthInPixels(name, Graphics.FONT_XTINY) > w * COLUMN) {
            do { name = name.substring(0, name.length() - 1) as String; } while (name.length() > 3 && dc.getTextWidthInPixels(name + "…", Graphics.FONT_XTINY) > w * COLUMN);
            name += "…";
        }
        dc.drawText(x, y + half + h * 0.038, Graphics.FONT_XTINY, name, MIDDLE);
    }

    // The first number is the width, and each other one a row, with a bit for each pixel.
    private function drawIcon(dc as Graphics.Dc, icon as Array<Number>, x as Numeric, y as Numeric, size as Numeric) as Void {
        var wide = icon[0], rows = icon.size() - 1, px = (size / (wide > rows ? wide : rows)).toNumber();
        if (px < 1) { px = 1; }
        var left = (x - wide * px / 2.0).toNumber(), top = (y - rows * px / 2.0).toNumber();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        for (var row = 0; row < rows; row++) {
            var bits = icon[row + 1], from = -1;
            for (var i = 0; i <= wide; i++) {
                var on = i < wide && (bits >> (wide - 1 - i) & 1) == 1;
                if (on && from < 0) { from = i; }
                if (!on && from >= 0) {
                    dc.fillRectangle(left + from * px, top + row * px, (i - from) * px, px);
                    from = -1;
                }
            }
        }
    }

    // The app under a finger: -1 for All apps, and null for neither.
    function at(x as Number, y as Number) as Number? {
        var desk = mDesk;
        var screen = System.getDeviceSettings(), w = screen.screenWidth, h = screen.screenHeight;
        if (y > h * 0.81) { return -1; }
        var column = ((x - w * (0.5 - 1.5 * COLUMN)) / (w * COLUMN)).toNumber(), row = ((y - h * (FIRST_ROW - ROW / 2)) / (h * ROW)).toNumber();
        if (y < h * (FIRST_ROW - ROW / 2) || column < 0 || column > 2 || row > 1) { return null; }
        var i = desk.chosen / desk.PER_PAGE * desk.PER_PAGE + row * 3 + column;
        return i < desk.shelf.apps.size() ? i : null;
    }
}

class DesktopDelegate extends WatchUi.BehaviorDelegate {
    private var mDesk as Desk;
    private var mView as DesktopView;
    private var mUsed as Boolean = false;

    function initialize(desk as Desk, view as DesktopView) {
        BehaviorDelegate.initialize();
        mDesk = desk;
        mView = view;
    }

    function onMenu() as Boolean {
        showApps(mDesk);
        return true;
    }

    function onKey(event as WatchUi.KeyEvent) as Boolean {
        var key = event.getKey();
        if (key == WatchUi.KEY_UP) { mDesk.move(-1); }
        else if (key == WatchUi.KEY_DOWN) { mDesk.move(1); }
        else if (key == WatchUi.KEY_ENTER) { openAt(mDesk.chosen); }
        else { return false; }
        return true;
    }

    function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
        var way = event.getDirection();
        mUsed = true;
        if (way != WatchUi.SWIPE_UP && way != WatchUi.SWIPE_DOWN) { return false; }
        var pages = (mDesk.shelf.apps.size() + mDesk.PER_PAGE - 1) / mDesk.PER_PAGE;
        if (pages > 1) {
            var page = (mDesk.chosen / mDesk.PER_PAGE + (way == WatchUi.SWIPE_UP ? 1 : pages - 1)) % pages;
            mDesk.chosen = page * mDesk.PER_PAGE;
            WatchUi.requestUpdate();
        }
        return true;
    }

    private function openAt(i as Number) as Void {
        var apps = mDesk.shelf.apps;
        if (i < apps.size()) { mDesk.open(apps[i]["id"] as String); }
    }

    private function touched(at as Array<Number>) as Boolean {
        var i = mView.at(at[0], at[1]);
        if (i == null) { return false; }
        if (i < 0) { showApps(mDesk); } else { openAt(i); }
        return true;
    }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        mUsed = true;
        return touched(event.getCoordinates());
    }
    function onHold(event as WatchUi.ClickEvent) as Boolean {
        mUsed = false;
        return false;
    }
    function onRelease(event as WatchUi.ClickEvent) as Boolean {
        var used = mUsed;
        mUsed = false;
        return !used && touched(event.getCoordinates());
    }
}

function showApps(desk as Desk) as Void {
    var menu = new WatchUi.Menu2({ :title => "All apps" }), apps = desk.shelf.apps;
    menu.addItem(new WatchUi.MenuItem("Get more apps", null, :store, null));
    for (var i = 0; i < apps.size(); i++) { menu.addItem(new WatchUi.MenuItem(apps[i]["name"] as String, null, apps[i]["id"], null)); }
    menu.addItem(new WatchUi.MenuItem("Remove an app", "And what it saved", :remove, null));
    WatchUi.pushView(menu, new AppsDelegate(desk, false), WatchUi.SLIDE_UP);
}

class AppsDelegate extends WatchUi.Menu2InputDelegate {
    private var mDesk as Desk;
    private var mRemoving as Boolean;
    function initialize(desk as Desk, removing as Boolean) {
        Menu2InputDelegate.initialize();
        mDesk = desk;
        mRemoving = removing;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        if (id == :remove) {
            var menu = new WatchUi.Menu2({ :title => "Remove" }), apps = mDesk.shelf.apps;
            for (var i = 0; i < apps.size(); i++) { menu.addItem(new WatchUi.MenuItem(apps[i]["name"] as String, null, apps[i]["id"], null)); }
            WatchUi.pushView(menu, new AppsDelegate(mDesk, true), WatchUi.SLIDE_UP);
        } else if (id == :store) { WatchUi.pushView(categoryMenu(), new StoreDelegate(mDesk), WatchUi.SLIDE_UP); }
        else if (mRemoving) { WatchUi.pushView(new WatchUi.Confirmation("Remove " + item.getLabel() + "?"), new RemoveDelegate(mDesk, id as String), WatchUi.SLIDE_UP); }
        else { mDesk.open(id as String); }
    }

    function onBack() as Void { WatchUi.popView(WatchUi.SLIDE_DOWN); }
}

class RemoveDelegate extends WatchUi.ConfirmationDelegate {
    private var mDesk as Desk;
    private var mId as String;
    function initialize(desk as Desk, id as String) {
        ConfirmationDelegate.initialize();
        mDesk = desk;
        mId = id;
    }
    function onResponse(answer as WatchUi.Confirm) as Boolean {
        if (answer == WatchUi.CONFIRM_YES) { mDesk.remove(mId); }
        return true;
    }
}
