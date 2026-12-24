import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

module Lib {
    const NAMES = [Rez.Strings.Hello, Rez.Strings.Only] as Array<Lang.ResourceId>;
    function show() as Void {
        System.println("barrel: " + WatchUi.loadResource(Rez.Strings.Hello) + ", " + WatchUi.loadResource(Rez.Strings.Only) + ", " + WatchUi.loadResource(Rez.JsonData.List));
        System.println("before the app started: " + WatchUi.loadResource(NAMES[0]));
    }
}
