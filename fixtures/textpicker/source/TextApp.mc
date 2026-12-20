import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class TextApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new TextView(), new TextDelegate()]; }
}

class TextView extends WatchUi.View {
    function initialize() { View.initialize(); }
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
    }
}

class TextDelegate extends WatchUi.BehaviorDelegate {
    function initialize() { BehaviorDelegate.initialize(); }
    function onSelect() as Boolean {
        WatchUi.pushView(new WatchUi.TextPicker("hi"), new Typed(), WatchUi.SLIDE_UP);
        return true;
    }
    function onNextPage() as Boolean {
        var loop = new WatchUi.ViewLoop(new Pages(), { :page => 0, :wrap => true });
        WatchUi.pushView(loop, new WatchUi.ViewLoopDelegate(loop), WatchUi.SLIDE_UP);
        return true;
    }
    function onPreviousPage() as Boolean {
        var title = new WatchUi.Text({ :text => "pick", :locX => WatchUi.LAYOUT_HALIGN_CENTER, :locY => WatchUi.LAYOUT_VALIGN_BOTTOM });
        WatchUi.pushView(new WatchUi.Picker({ :title => title, :pattern => [new Digits(), new Digits()] }), new Picked2(), WatchUi.SLIDE_UP);
        return true;
    }
    function onMenu() as Boolean {
        var m = new WatchUi.Menu2({ :title => "menu" });
        m.addItem(new WatchUi.MenuItem("first", null, "first", null));
        m.addItem(new WatchUi.MenuItem("second", null, "second", null));
        WatchUi.pushView(m, new Picked(), WatchUi.SLIDE_UP);
        return true;
    }
}

class Picked extends WatchUi.Menu2InputDelegate {
    function initialize() { Menu2InputDelegate.initialize(); }
    function onSelect(item as WatchUi.MenuItem) as Void {
        System.println("menu " + item.getId());
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }
}

class Typed extends WatchUi.TextPickerDelegate {
    function initialize() { TextPickerDelegate.initialize(); }
    function onTextEntered(text as String, changed as Boolean) as Boolean {
        System.println("entered " + text + " changed " + changed);
        return true;
    }
    function onCancel() as Boolean {
        System.println("cancelled");
        return true;
    }
}

class Pages extends WatchUi.ViewLoopFactory {
    function initialize() { ViewLoopFactory.initialize(); }
    function getSize() as Number { return 3; }
    function getView(page as Number) as [View] or [View, BehaviorDelegate] { return [new Page(page)]; }
}

class Page extends WatchUi.View {
    var mPage as Number;
    function initialize(page as Number) { View.initialize(); mPage = page; }
    function onShow() as Void { System.println("page " + mPage); }
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_LARGE, mPage.toString(), Graphics.TEXT_JUSTIFY_CENTER);
    }
}

class Digits extends WatchUi.PickerFactory {
    function initialize() { PickerFactory.initialize(); }
    function getSize() as Number { return 10; }
    function getValue(i as Number) as Object? { return i; }
    function getDrawable(i as Number, selected as Boolean) as Drawable? {
        return new WatchUi.Text({ :text => i.toString(), :color => Graphics.COLOR_WHITE, :font => Graphics.FONT_LARGE, :locX => WatchUi.LAYOUT_HALIGN_CENTER, :locY => WatchUi.LAYOUT_VALIGN_CENTER });
    }
}

class Picked2 extends WatchUi.PickerDelegate {
    function initialize() { PickerDelegate.initialize(); }
    function onAccept(values as Array) as Boolean {
        System.println("picked " + values[0] + values[1]);
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        return true;
    }
    function onCancel() as Boolean {
        System.println("picker cancelled");
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        return true;
    }
}
