import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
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

    class TouchDelegate extends WatchUi.BehaviorDelegate {
        var mUsed as Boolean = false;
        function initialize() { BehaviorDelegate.initialize(); }
        function touched(x as Number, y as Number) as Boolean { return false; }
        function onTap(event as WatchUi.ClickEvent) as Boolean {
            var at = event.getCoordinates();
            mUsed = true;
            return touched(at[0], at[1]);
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
            return !used && touched(at[0], at[1]);
        }
    }

    class ProgramDelegate extends TouchDelegate {
        private var mPlayer as Player;

        function initialize(player as Player) {
            TouchDelegate.initialize();
            mPlayer = player;
        }

        function onBack() as Boolean {
            mPlayer.back();
            return true;
        }
        function onMenu() as Boolean { return mPlayer.menu(); }

        function onKey(event as WatchUi.KeyEvent) as Boolean {
            var key = event.getKey(), name = key == WatchUi.KEY_ENTER ? "start" : key == WatchUi.KEY_UP ? "up" : key == WatchUi.KEY_DOWN ? "down" : null;
            return name != null && mPlayer.key(name);
        }

        function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
            var way = event.getDirection();
            mUsed = true;
            return mPlayer.swipe(way == WatchUi.SWIPE_UP ? "up" : way == WatchUi.SWIPE_DOWN ? "down" : way == WatchUi.SWIPE_LEFT ? "left" : "right");
        }

        function touched(x as Number, y as Number) as Boolean { return mPlayer.tap(x, y); }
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
            mPlayer.uncover(WatchUi.SLIDE_RIGHT);
            mPlayer.post(mThen, [item.getId(), item.getLabel()]);
        }
        function onBack() as Void { mPlayer.uncover(WatchUi.SLIDE_RIGHT); }
    }

    class TickDelegate extends WatchUi.Menu2InputDelegate {
        private var mPlayer as Player;
        private var mBoxes as Array<WatchUi.CheckboxMenuItem>;
        private var mThen as Func?;
        function initialize(player as Player, boxes as Array<WatchUi.CheckboxMenuItem>, then as Func?) {
            Menu2InputDelegate.initialize();
            mPlayer = player;
            mBoxes = boxes;
            mThen = then;
        }
        // A watch with a Done button on its list calls onDone, and the Back button calls onBack.
        function onDone() as Void { onBack(); }
        function onBack() as Void {
            mPlayer.uncover(WatchUi.SLIDE_RIGHT);
            var done = [];
            for (var i = 0; i < mBoxes.size(); i++) { done.add(mBoxes[i].isChecked()); }
            mPlayer.post(mThen, [done]);
        }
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
            mPlayer.uncovered();
            mPlayer.post(mThen, [text]);
            return true;
        }
        function onCancel() as Boolean {
            mPlayer.uncovered();
            return true;
        }
    }

    function showKeyboard(player as Player, start as String, then as Func?) as Boolean {
        if (!(WatchUi has :TextPicker)) { return false; }
        player.cover(new WatchUi.TextPicker(start), new TypedDelegate(player, then));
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
            mPlayer.uncovered();
            if (answer == WatchUi.CONFIRM_YES) { mPlayer.post(mThen, []); }
            return true;
        }
    }

    function showQuestion(player as Player, question as String, then as Func?) as Void {
        player.cover(new WatchUi.Confirmation(question), new AnswerDelegate(player, then));
    }

    class NumberView extends WatchUi.View {
        const FAST_MS = 350;
        private var mPlayer as Player;
        private var mTitle as [String, Graphics.FontType];
        private var mValue as Numeric;
        private var mLeast as Numeric;
        private var mMost as Numeric;
        private var mStep as Numeric;
        private var mThen as Func?;
        private var mLast as Number = 0;
        private var mQuick as Number = 0;

        function initialize(player as Player, title as String, value as Numeric, least as Numeric, most as Numeric, step as Numeric, then as Func?) {
            View.initialize();
            mPlayer = player;
            mTitle = shortened(title, System.getDeviceSettings().screenWidth * 0.56);
            mLeast = least;
            mMost = most;
            mStep = step;
            mThen = then;
            mValue = value < least ? least : value > most ? most : value;
        }

        // A run of quick presses goes ten steps at a time.
        function move(way as Number, steps as Number) as Void {
            var now = System.getTimer();
            mQuick = now - mLast < FAST_MS ? mQuick + 1 : 0;
            mLast = now;
            var v = mValue + mStep * way * (mQuick > 7 ? 10 : steps);
            mValue = v < mLeast ? mLeast : v > mMost ? mMost : v;
            WatchUi.requestUpdate();
        }
        function finish() as Void {
            mPlayer.uncover(WatchUi.SLIDE_RIGHT);
            mPlayer.post(mThen, [mValue]);
        }

        function onUpdate(dc as Graphics.Dc) as Void {
            var w = dc.getWidth(), h = dc.getHeight(), middle = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
            dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
            dc.clear();
            if (dc has :setAntiAlias) { dc.setAntiAlias(true); }
            dc.setColor(0xa9aeb8, Graphics.COLOR_TRANSPARENT);
            dc.drawText(w / 2, h * (mTitle[1] == Graphics.FONT_TINY ? 0.13 : 0.145), mTitle[1], mTitle[0], middle);
            dc.setColor(0x4d9fff, Graphics.COLOR_TRANSPARENT);
            var s = w * 0.05;
            dc.fillPolygon([[w / 2 - s, h * 0.28], [w / 2 + s, h * 0.28], [w / 2, h * 0.28 - s]]);
            dc.fillPolygon([[w / 2 - s, h * 0.67], [w / 2 + s, h * 0.67], [w / 2, h * 0.67 + s]]);
            dc.fillRoundedRectangle(w * 0.36, h * 0.8, w * 0.28, h * 0.12, h * 0.05);
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            dc.drawText(w / 2, h * 0.47, Graphics.FONT_NUMBER_MEDIUM, mValue instanceof Lang.Float ? mValue.format(mStep < 0.1 ? "%.2f" : "%.1f") : mValue.toString(), middle);
            dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
            dc.drawText(w / 2, h * 0.86, Graphics.FONT_TINY, "OK", middle);
        }
    }

    class NumberDelegate extends TouchDelegate {
        private var mView as NumberView;
        function initialize(view as NumberView) {
            TouchDelegate.initialize();
            mView = view;
        }
        function onKey(event as WatchUi.KeyEvent) as Boolean {
            var key = event.getKey();
            if (key == WatchUi.KEY_ENTER) { mView.finish(); }
            else if (key == WatchUi.KEY_UP) { mView.move(1, 1); }
            else if (key == WatchUi.KEY_DOWN) { mView.move(-1, 1); }
            else { return false; }
            return true;
        }
        function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
            var way = event.getDirection();
            mUsed = true;
            if (way != WatchUi.SWIPE_UP && way != WatchUi.SWIPE_DOWN) { return false; }
            mView.move(way == WatchUi.SWIPE_UP ? 1 : -1, 5);
            return true;
        }
        function touched(x as Number, y as Number) as Boolean {
            var tall = System.getDeviceSettings().screenHeight;
            if (y > tall * 0.77) { mView.finish(); } else { mView.move(y < tall * 0.47 ? 1 : -1, 1); }
            return true;
        }
    }

    function showNumber(player as Player, title as String, value as Numeric, least as Numeric, most as Numeric, step as Numeric, then as Func?) as Void {
        var view = new NumberView(player, title, value, least, most, step, then);
        player.cover(view, new NumberDelegate(view));
    }
}
