import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

const CELL = 24;
const SHOWN = CELL - 2;
const CALLS = 30;
const PLACES = 8;
// Where in its cell a call draws, and how big. The first is whole, and so is the sixth of IN_BUFFER.
const ON_SCREEN = [[4, 10], [4.25, 10], [4.5, 10], [4.75, 10], [4.99, 10], [4, 10.5], [4, 10.75], [4.5, 10.75]] as Array<[Numeric, Numeric]>;
const IN_BUFFER = [[4, 10], [4.5, 10], [4.75, 10], [4, 10.5], [4, 10.75], [-3, 14], [-3.5, 14], [-3.75, 14]] as Array<[Numeric, Numeric]>;

class FractionsApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new FractionsView();
        return [view, new FractionsInput(view)];
    }
}

class FractionsInput extends WatchUi.BehaviorDelegate {
    private var mView as FractionsView;
    function initialize(view as FractionsView) {
        BehaviorDelegate.initialize();
        mView = view;
    }
    function onSelect() as Boolean { return mView.turn(1); }
    function onNextPage() as Boolean { return mView.turn(1); }
    function onPreviousPage() as Boolean { return mView.turn(-1); }
}

// Each strip of eight cells is one drawing call at whole and fractional places: first every call straight on the screen, then every call in a buffer.
class FractionsView extends WatchUi.View {
    private var mPage as Number = 0;
    private var mPages as Number = 1;
    private var mSquare as Graphics.BufferedBitmap;
    private var mCells as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;

    function initialize() {
        View.initialize();
        mSquare = buffer(10);
        var dc = mSquare.getDc();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_WHITE);
        dc.clear();
    }

    private function buffer(size as Number) as Graphics.BufferedBitmap {
        return Graphics.createBufferedBitmap({:width => size, :height => size}).get() as Graphics.BufferedBitmap;
    }

    function turn(by as Number) as Boolean {
        mPage += by;
        if (mPage < 0) { mPage = 0; }
        if (mPage == mPages) {
            System.println("ALL DONE");
            System.exit();
        }
        WatchUi.requestUpdate();
        return true;
    }

    // How many lines of cells fit a round screen, this many strips wide.
    private function lines(across as Number, radius as Number) as Number {
        var half = across * PLACES * CELL / 2;
        return half < radius ? (2 * Math.sqrt(radius * radius - half * half) / CELL).toNumber() : 0;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLUE);
        dc.clear();
        var middle = dc.getWidth() / 2;
        var radius = middle < dc.getHeight() / 2 ? middle : dc.getHeight() / 2;
        var across = 2 * lines(2, radius) > lines(1, radius) ? 2 : 1;
        var down = lines(across, radius);
        var strips = across * down;
        mPages = (2 * CALLS + strips - 1) / strips;
        for (var i = 0; i <= mPage; i++) { dc.fillRectangle(middle - mPages * 4 + i * 8, 14, 4, 4); }
        var left = middle - across * PLACES * CELL / 2;
        var top = dc.getHeight() / 2 - down * CELL / 2;
        mCells = [] as Array<Graphics.BufferedBitmap>;
        for (var n = 0; n < strips; n++) {
            var strip = mPage * strips + n;
            if (strip >= 2 * CALLS) { break; }
            for (var i = 0; i < PLACES; i++) {
                var x = left + (n % across * PLACES + i) * CELL;
                var y = top + n / across * CELL;
                if (strip < CALLS) {
                    cell(dc, x, y, strip, ON_SCREEN[i]);
                } else {
                    var held = buffer(SHOWN);
                    cell(held.getDc(), 0, 0, strip - CALLS, IN_BUFFER[i]);
                    dc.drawBitmap(x, y, held);
                    mCells.add(held);
                }
            }
        }
        System.println("PAGE " + (mPage + 1) + " of " + mPages);
    }

    private function cell(dc as Graphics.Dc, left as Number, top as Number, call as Number, place as [Numeric, Numeric]) as Void {
        dc.setClip(left, top, SHOWN, SHOWN);
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.fillRectangle(left, top, SHOWN, SHOWN);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.setAntiAlias(call >= 20);
        shape(dc, call, left, top, left + place[0], top + place[0], place[1]);
        dc.setAntiAlias(false);
        dc.setPenWidth(1);
        dc.clearClip();
    }

    private function shape(dc as Graphics.Dc, call as Number, left as Number, top as Number, x as Numeric, y as Numeric, size as Numeric) as Void {
        var right = left + 16;
        var bottom = top + 16;
        switch (call) {
            case 0: case 20: dc.fillRectangle(x, y, size, size); break;
            case 1: case 21: dc.drawRectangle(x, y, size, size); break;
            case 2: case 22: dc.fillRoundedRectangle(x, y, size, size, 3); break;
            case 3: case 23: dc.drawRoundedRectangle(x, y, size, size, 3); break;
            case 4: case 24: dc.drawLine(x, y, right, top + 9); break;
            case 5: case 25: dc.fillCircle(x, y, size); break;
            case 6: case 26: dc.drawCircle(x, y, size); break;
            case 7: case 27: dc.drawArc(x, y, size, Graphics.ARC_CLOCKWISE, 90, 0); break;
            case 8: case 28: dc.fillEllipse(x, y, size, 4); break;
            case 9: case 29: dc.fillPolygon([[x, y], [right, top + 9], [x, bottom]]); break;
            case 10:
                dc.setClip(x, y, size, size);
                dc.fillRectangle(left, top, SHOWN, SHOWN);
                break;
            case 11: dc.drawPoint(x, y); break;
            case 12: dc.drawBitmap(x, y, mSquare); break;
            case 13: if (dc has :drawBitmap2) { dc.drawBitmap2(x, y, mSquare, {}); } break;
            case 14: dc.drawScaledBitmap(x, y, size, size, mSquare); break;
            case 15: dc.drawOffsetBitmap(x, y, 0, 0, size - 4, 8, mSquare); break;
            case 16: dc.drawText(x, y, Graphics.FONT_XTINY, "L", Graphics.TEXT_JUSTIFY_LEFT); break;
            case 17:
                dc.setPenWidth(size - 7);
                dc.drawLine(left + 4, top + 10, right, top + 10);
                break;
            case 18: dc.drawEllipse(x, y, size, 4); break;
            case 19:
                if (dc has :drawBitmap2) {
                    var moved = new Graphics.AffineTransform();
                    moved.setMatrix([1.0, 0.0, x.toFloat(), 0.0, 1.0, y.toFloat()]);
                    dc.drawBitmap2(0, 0, mSquare, {:transform => moved, :filterMode => Graphics.FILTER_MODE_BILINEAR});
                }
                break;
        }
    }
}
