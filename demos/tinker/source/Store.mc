import Toybox.Lang;
import Toybox.WatchUi;

// Every app that came with Tinker, by category. The lists and the programs stay in the PRG until they are needed.
function categoryMenu() as WatchUi.Menu2 {
    var menu = new WatchUi.Menu2({ :title => "Get more apps" }), all = storeCategories();
    for (var i = 0; i < all.size(); i++) { menu.addItem(new WatchUi.MenuItem(all[i][0], null, i, null)); }
    return menu;
}

class StoreDelegate extends WatchUi.Menu2InputDelegate {
    private var mDesk as Desk;
    function initialize(desk as Desk) {
        Menu2InputDelegate.initialize();
        mDesk = desk;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var category = storeCategories()[item.getId() as Number], apps = WatchUi.loadResource(category[1]) as Array<Dictionary>;
        var menu = new WatchUi.Menu2({ :title => category[0] });
        for (var i = 0; i < apps.size(); i++) { menu.addItem(new WatchUi.MenuItem(apps[i]["name"] as String, apps[i]["about"] as String, i, null)); }
        WatchUi.pushView(menu, new StoreAppsDelegate(mDesk, apps), WatchUi.SLIDE_LEFT);
    }

    function onBack() as Void { WatchUi.popView(WatchUi.SLIDE_DOWN); }
}

class StoreAppsDelegate extends WatchUi.Menu2InputDelegate {
    private var mDesk as Desk;
    private var mApps as Array<Dictionary>;
    function initialize(desk as Desk, apps as Array<Dictionary>) {
        Menu2InputDelegate.initialize();
        mDesk = desk;
        mApps = apps;
    }

    // Back from the app then leads to the desktop, where it now is.
    function onSelect(item as WatchUi.MenuItem) as Void {
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        mDesk.take(mApps[item.getId() as Number]);
    }

    function onBack() as Void { WatchUi.popView(WatchUi.SLIDE_RIGHT); }
}
