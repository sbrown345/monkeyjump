import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

module Tinker {
    class ProgramView extends WatchUi.View {
        private var mPlayer as Player;
        function initialize(player as Player) {
            View.initialize();
            mPlayer = player;
        }
        function onShow() as Void { mPlayer.show(true); }
        function onHide() as Void { mPlayer.show(false); }
        function onUpdate(dc as Graphics.Dc) as Void { mPlayer.draw(dc); }
    }

    class ProgramDelegate extends WatchUi.BehaviorDelegate {
        private var mPlayer as Player;
        private var mUsed as Boolean = false;

        function initialize(player as Player) {
            BehaviorDelegate.initialize();
            mPlayer = player;
        }

        function onBack() as Boolean {
            mPlayer.back();
            return true;
        }
        function onMenu() as Boolean { return mPlayer.send("onMenu", []); }

        function onKey(event as WatchUi.KeyEvent) as Boolean {
            var key = event.getKey(), name = key == WatchUi.KEY_ENTER ? "start" : key == WatchUi.KEY_UP ? "up" : key == WatchUi.KEY_DOWN ? "down" : null;
            return name != null && mPlayer.send("onButton", [name]);
        }

        function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
            var way = event.getDirection();
            mUsed = true;
            return mPlayer.send("onSwipe", [way == WatchUi.SWIPE_UP ? "up" : way == WatchUi.SWIPE_DOWN ? "down" : way == WatchUi.SWIPE_LEFT ? "left" : "right"]);
        }

        function onTap(event as WatchUi.ClickEvent) as Boolean {
            var at = event.getCoordinates();
            mUsed = true;
            return mPlayer.tap(at[0], at[1]);
        }
        function onDrag(event as WatchUi.DragEvent) as Boolean {
            mUsed = event.getType() != WatchUi.DRAG_TYPE_START;
            return false;
        }
        function onHold(event as WatchUi.ClickEvent) as Boolean {
            mUsed = false;
            return false;
        }
        // The watch only calls a touch of about 0.1 s a tap. A longer press comes as this alone.
        function onRelease(event as WatchUi.ClickEvent) as Boolean {
            var at = event.getCoordinates(), used = mUsed;
            mUsed = false;
            return !used && mPlayer.tap(at[0], at[1]);
        }
    }

    class PickDelegate extends WatchUi.Menu2InputDelegate {
        private var mPlayer as Player;
        private var mThen as Func?;
        function initialize(player as Player, then as Func?) {
            Menu2InputDelegate.initialize();
            mPlayer = player;
            mThen = then;
        }
        function onSelect(item as WatchUi.MenuItem) as Void {
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
            mPlayer.post(mThen, [item.getId(), item.getLabel()]);
        }
        function onBack() as Void { WatchUi.popView(WatchUi.SLIDE_RIGHT); }
    }

    function showMenu(player as Player, title as String, names as Array<String>, then as Func?) as Void {
        var menu = new WatchUi.Menu2({ :title => title });
        for (var i = 0; i < names.size(); i++) { menu.addItem(new WatchUi.MenuItem(names[i], null, i, null)); }
        WatchUi.pushView(menu, new PickDelegate(player, then), WatchUi.SLIDE_LEFT);
    }

    class TypedDelegate extends WatchUi.TextPickerDelegate {
        private var mPlayer as Player;
        private var mThen as Func?;
        function initialize(player as Player, then as Func?) {
            TextPickerDelegate.initialize();
            mPlayer = player;
            mThen = then;
        }
        function onTextEntered(text as String, changed as Boolean) as Boolean {
            mPlayer.post(mThen, [text]);
            return true;
        }
        function onCancel() as Boolean { return true; }
    }

    function showKeyboard(player as Player, start as String, then as Func?) as Boolean {
        if (!(WatchUi has :TextPicker)) { return false; }
        WatchUi.pushView(new WatchUi.TextPicker(start), new TypedDelegate(player, then), WatchUi.SLIDE_LEFT);
        return true;
    }

    class AnswerDelegate extends WatchUi.ConfirmationDelegate {
        private var mPlayer as Player;
        private var mThen as Func?;
        function initialize(player as Player, then as Func?) {
            ConfirmationDelegate.initialize();
            mPlayer = player;
            mThen = then;
        }
        function onResponse(answer as WatchUi.Confirm) as Boolean {
            if (answer == WatchUi.CONFIRM_YES) { mPlayer.post(mThen, []); }
            return true;
        }
    }

    function showQuestion(player as Player, question as String, then as Func?) as Void {
        WatchUi.pushView(new WatchUi.Confirmation(question), new AnswerDelegate(player, then), WatchUi.SLIDE_LEFT);
    }
}
