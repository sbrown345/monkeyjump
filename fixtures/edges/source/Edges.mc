import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

const CELL = 48;
const SHOWN = CELL - 2;
const MARKS = 20;

const SMOOTH = 1;
const SEE_THROUGH = 2;
const TEXTURED = 4;

enum { LINE, DISC, CIRCLE, FILLED_ELLIPSE, ELLIPSE, ARC, RECTANGLE, FILLED_ROUNDED, ROUNDED, POLYGON, TEXT }
const NAMES = ["drawLine", "fillCircle", "drawCircle", "fillEllipse", "drawEllipse", "drawArc", "drawRectangle", "fillRoundedRectangle", "drawRoundedRectangle", "fillPolygon", "drawText"];

class EdgesApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new EdgesView();
        return [view, new EdgesInput(view)];
    }
}

class EdgesInput extends WatchUi.BehaviorDelegate {
    private var mView as EdgesView;
    function initialize(view as EdgesView) {
        BehaviorDelegate.initialize();
        mView = view;
    }
    function onSelect() as Boolean { return mView.turn(1); }
    function onNextPage() as Boolean { return mView.turn(1); }
    function onPreviousPage() as Boolean { return mView.turn(-1); }
}

// Each cell is a small window onto one shape, so a big circle shows a piece of its edge.
class EdgesView extends WatchUi.View {
    private var mPage as Number = 0;
    private var mPages as Number = 1;
    // Each case: [call, pen, how, its whole-number arguments].
    private var mCases as Array<Array> = [] as Array<Array>;
    private var mStripes as Graphics.BufferedBitmap;

    function initialize() {
        View.initialize();
        mStripes = Graphics.createBufferedBitmap({:width => 8, :height => 8}).get() as Graphics.BufferedBitmap;
        var dc = mStripes.getDc();
        dc.setColor(Graphics.COLOR_BLUE, Graphics.COLOR_BLUE);
        dc.clear();
        dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_RED);
        dc.fillRectangle(0, 0, 3, 8);
        circles();
        lines();
        outlines();
        polygons();
        words();
        moreCircles();
    }

    private function add(call as Number, pen as Number, how as Number, at as Array) as Void { mCases.add([call, pen, how, at]); }

    private function both(call as Number, pen as Number, at as Array) as Void {
        add(call, pen, 0, at);
        add(call, pen, SMOOTH, at);
    }

    private function circles() as Void {
        var small = [1, 2, 3, 5, 7, 12, 20];
        for (var i = 0; i < small.size(); i++) { both(DISC, 1, [23, 23, small[i]]); }
        var big = [30, 60, 110, 200];
        for (var i = 0; i < big.size(); i++) {
            var r = big[i];
            var slant = 23 - (r * 0.7071).toNumber();
            both(DISC, 1, [30 - r, 23, r]);
            both(DISC, 1, [slant, slant, r]);
            add(CIRCLE, 1, 0, [slant, slant, r]);
        }
        add(CIRCLE, 1, 0, [23, 23, 5]);
        add(CIRCLE, 1, 0, [23, 23, 20]);
        var pens = [2, 5, 8];
        for (var i = 0; i < pens.size(); i++) { both(CIRCLE, pens[i], [23, 23, 14]); }
        add(FILLED_ELLIPSE, 1, 0, [23, 23, 20, 8]);
        add(FILLED_ELLIPSE, 1, 0, [23, 23, 5, 19]);
        add(FILLED_ELLIPSE, 1, 0, [-70, 23, 100, 40]);
        add(ELLIPSE, 1, 0, [23, 23, 20, 8]);
        add(ELLIPSE, 4, 0, [23, 23, 16, 8]);
        add(ELLIPSE, 1, 0, [-70, 23, 100, 40]);
    }

    // How many straight sides a circle gets at each size.
    private function moreCircles() as Void {
        var small = [4, 6, 8, 9, 11, 13, 15, 17, 19, 22];
        for (var i = 0; i < small.size(); i++) {
            add(DISC, 1, 0, [23, 23, small[i]]);
            add(CIRCLE, 1, 0, [23, 23, small[i]]);
        }
        var big = [26, 35, 45, 80, 150, 230];
        for (var i = 0; i < big.size(); i++) { add(DISC, 1, 0, [23 - (big[i] * 0.7071).toNumber(), 23 - (big[i] * 0.7071).toNumber(), big[i]]); }
    }

    private function lines() as Void {
        both(LINE, 1, [6, 8, 40, 20]);
        both(LINE, 1, [40, 20, 6, 8]);
        both(LINE, 1, [8, 40, 30, 5]);
        both(LINE, 1, [6, 6, 40, 40]);
        both(LINE, 1, [6, 23, 40, 23]);
        both(LINE, 1, [23, 23, 23, 23]);
        both(LINE, 2, [8, 10, 38, 24]);
        both(LINE, 3, [38, 10, 10, 36]);
        both(LINE, 6, [12, 34, 34, 12]);
        both(LINE, 9, [12, 14, 34, 28]);
        both(LINE, 8, [12, 23, 34, 23]);
        both(LINE, 8, [23, 23, 23, 23]);
    }

    private function outlines() as Void {
        both(ARC, 1, [23, 23, 18, 200, 20]);
        both(ARC, 2, [23, 23, 18, 90, 0]);
        both(ARC, 5, [23, 23, 16, 200, 20]);
        both(ARC, 8, [23, 23, 16, 330, 250]);
        add(ARC, 8, 0, [-80, 23, 110, 30, 330]);
        add(ARC, 1, 0, [-80, 23, 110, 30, 330]);
        add(RECTANGLE, 2, 0, [10, 12, 24, 18]);
        add(RECTANGLE, 5, 0, [10, 12, 24, 18]);
        add(RECTANGLE, 8, 0, [10, 12, 24, 18]);
        add(RECTANGLE, 8, 0, [18, 14, 6, 16]);
        add(FILLED_ROUNDED, 1, 0, [8, 8, 30, 26, 1]);
        add(FILLED_ROUNDED, 1, 0, [8, 8, 30, 26, 6]);
        add(FILLED_ROUNDED, 1, 0, [8, 8, 30, 26, 20]);
        add(FILLED_ROUNDED, 1, 0, [-60, -60, 100, 100, 40]);
        add(ROUNDED, 1, 0, [8, 8, 30, 26, 6]);
        add(ROUNDED, 1, 0, [8, 8, 30, 26, 20]);
        add(ROUNDED, 1, 0, [-60, -60, 100, 100, 40]);
        add(ROUNDED, 4, 0, [8, 8, 30, 26, 6]);
        add(ROUNDED, 8, 0, [10, 10, 26, 22, 3]);
        add(ROUNDED, 8, SMOOTH, [10, 10, 26, 22, 10]);
    }

    private function polygons() as Void {
        both(POLYGON, 1, [8, 6, 40, 20, 14, 40]);
        both(POLYGON, 1, [14, 40, 40, 20, 8, 6]);
        add(POLYGON, 1, 0, [6, 6, 40, 6, 40, 40, 23, 18, 6, 40]);
        add(POLYGON, 5, 0, [8, 6, 40, 20, 14, 40]);
        var see = [SEE_THROUGH, SEE_THROUGH | SMOOTH, TEXTURED, TEXTURED | SMOOTH];
        for (var i = 0; i < see.size(); i++) {
            add(POLYGON, 1, see[i], [8, 8, 36, 8, 36, 34, 8, 34]);
            add(POLYGON, 1, see[i], [8, 6, 40, 20, 14, 40]);
            add(DISC, 1, see[i], [23, 23, 14]);
            add(LINE, 5, see[i], [10, 12, 34, 30]);
            add(CIRCLE, 5, see[i], [23, 23, 14]);
        }
        add(LINE, 1, SEE_THROUGH, [6, 8, 40, 20]);
        add(ROUNDED, 6, SEE_THROUGH, [10, 10, 26, 22, 8]);
        add(ARC, 6, SEE_THROUGH, [23, 23, 16, 200, 20]);
        add(RECTANGLE, 6, SEE_THROUGH, [10, 10, 26, 22]);
    }

    private function words() as Void {
        var fonts = [Graphics.FONT_XTINY, Graphics.FONT_TINY, Graphics.FONT_SMALL];
        for (var i = 0; i < fonts.size(); i++) {
            add(TEXT, 1, 0, [4, 4, fonts[i], Graphics.TEXT_JUSTIFY_LEFT]);
            add(TEXT, 1, 0, [23, 4, fonts[i], Graphics.TEXT_JUSTIFY_CENTER]);
            add(TEXT, 1, 0, [42, 4, fonts[i], Graphics.TEXT_JUSTIFY_RIGHT]);
        }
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

    // Where the cells go: as many as fit in each row of the screen, below the page marks.
    private function places(w as Number, h as Number) as Array<Array<Number> > {
        var found = [] as Array<Array<Number> >;
        var radius = w < h ? w / 2 : h / 2;
        for (var top = MARKS; top + CELL <= h; top += CELL) {
            var above = h / 2 - top;
            var below = top + CELL - h / 2;
            var away = above > below ? above : below;
            if (away >= radius) { continue; }
            var across = 2 * Math.sqrt(radius * radius - away * away).toNumber() / CELL;
            for (var i = 0; i < across; i++) { found.add([w / 2 - across * CELL / 2 + i * CELL, top]); }
        }
        return found;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_GREEN);
        dc.clear();
        var at = places(dc.getWidth(), dc.getHeight());
        mPages = (mCases.size() + at.size() - 1) / at.size();
        for (var i = 0; i <= mPage; i++) { dc.fillRectangle(dc.getWidth() / 2 - mPages * 4 + i * 8, 14, 4, 4); }
        for (var i = 0; i < at.size() && mPage * at.size() + i < mCases.size(); i++) {
            var one = mCases[mPage * at.size() + i];
            System.println("C " + (mPage + 1) + " " + at[i][0] + " " + at[i][1] + " " + NAMES[one[0]] + " " + one[1] + " " + one[2] + " " + (one[3] as Array).toString());
            cell(dc, at[i][0], at[i][1], one);
        }
        System.println("PAGE " + (mPage + 1) + " of " + mPages);
    }

    private function cell(dc as Graphics.Dc, left as Number, top as Number, one as Array) as Void {
        var how = one[2] as Number;
        dc.setClip(left, top, SHOWN, SHOWN);
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.fillRectangle(left, top, SHOWN, SHOWN);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        if (how & SEE_THROUGH) {
            dc.setFill(0x80FFFFFF);
            dc.setStroke(0x80FFFFFF);
        } else if (how & TEXTURED) {
            var stripes = new Graphics.BitmapTexture({:bitmap => mStripes});
            dc.setFill(stripes);
            dc.setStroke(stripes);
        }
        dc.setAntiAlias((how & SMOOTH) != 0);
        dc.setPenWidth(one[1] as Number);
        shape(dc, one[0] as Number, left, top, one[3] as Array<Number>);
        dc.setAntiAlias(false);
        dc.setPenWidth(1);
        dc.clearClip();
    }

    private function shape(dc as Graphics.Dc, call as Number, left as Number, top as Number, a as Array<Number>) as Void {
        var x = left + a[0];
        var y = top + a[1];
        switch (call) {
            case LINE: dc.drawLine(x, y, left + a[2], top + a[3]); break;
            case DISC: dc.fillCircle(x, y, a[2]); break;
            case CIRCLE: dc.drawCircle(x, y, a[2]); break;
            case FILLED_ELLIPSE: dc.fillEllipse(x, y, a[2], a[3]); break;
            case ELLIPSE: dc.drawEllipse(x, y, a[2], a[3]); break;
            case ARC: dc.drawArc(x, y, a[2], Graphics.ARC_CLOCKWISE, a[3], a[4]); break;
            case RECTANGLE: dc.drawRectangle(x, y, a[2], a[3]); break;
            case FILLED_ROUNDED: dc.fillRoundedRectangle(x, y, a[2], a[3], a[4]); break;
            case ROUNDED: dc.drawRoundedRectangle(x, y, a[2], a[3], a[4]); break;
            case POLYGON:
                var points = [] as Array<Graphics.Point2D>;
                for (var i = 0; i < a.size(); i += 2) { points.add([left + a[i], top + a[i + 1]]); }
                dc.fillPolygon(points);
                break;
            case TEXT: dc.drawText(x, y, a[2] as Graphics.FontDefinition, "Seam", a[3] as Graphics.TextJustification); break;
        }
    }
}
