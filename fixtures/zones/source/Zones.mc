import Toybox.Application;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

const ZONE_TOP = 100;

class ZonesApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var view = new ZonesView();
        return [view, new ZonesInput(view)];
    }
}

class ZonesView extends WatchUi.View {
    private var zones as Array<WatchUi.Drawable>;
    private var on as Boolean = false;

    function initialize() {
        View.initialize();
        var disabled = new WatchUi.Selectable({:identifier => "disabled", :locX => 300, :locY => ZONE_TOP, :width => 100, :height => 200});
        disabled.setState(:stateDisabled);
        zones = [
            new WatchUi.Selectable({:identifier => "left", :locX => 100, :locY => ZONE_TOP, :width => 100, :height => 200}),
            new WatchUi.Button({:identifier => "button", :behavior => :onNextPage, :locX => 200, :locY => ZONE_TOP, :width => 100, :height => 200}),
            disabled
        ];
        toggle();
    }

    function toggle() as Void {
        on = !on;
        setLayout(on ? zones : []);
        System.println(on ? "on" : "off");
    }
}

class ZonesInput extends WatchUi.BehaviorDelegate {
    private var view as ZonesView;
    function initialize(v as ZonesView) { BehaviorDelegate.initialize(); view = v; }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        System.println("tap");
        if (event.getCoordinates()[1] < ZONE_TOP) { view.toggle(); }
        return true;
    }
    function onSelect() as Boolean { System.println("select"); return false; }
    function onNextPage() as Boolean { System.println("nextPage"); return true; }
    function onDrag(event as WatchUi.DragEvent) as Boolean {
        if (event.getType() != WatchUi.DRAG_TYPE_CONTINUE) { System.println("drag" + event.getType()); }
        return true;
    }
    function onSelectable(event as WatchUi.SelectableEvent) as Boolean {
        var zone = event.getInstance();
        System.println(zone.identifier + " " + name(event.getPreviousState()) + ">" + name(zone.getState()));
        return true;
    }
    private function name(state as Symbol) as String {
        return state == :stateHighlighted ? "lit" : state == :stateSelected ? "chosen" : state == :stateDefault ? "plain" : "other";
    }
}
