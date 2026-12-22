import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;

const SIGN_FILL = 0xFFE27A;

class Signs {
    private var mStatus as Label;
    private var mPlace as Label;
    private var mWidth as Number;
    private var mHeight as Number;

    function initialize(width as Number, height as Number) {
        mWidth = width;
        mHeight = height;
        mStatus = new Label(width / 2);
        mPlace = new Label(width * 2 / 3);
    }

    function status(dc as Graphics.Dc, score as Number, all as Number, touring as Boolean) as Void {
        mStatus.draw(dc, mWidth / 2, mHeight - 44, touring ? "PRESS START" : score + " / " + all);
    }

    function ahead(dc as Graphics.Dc, node as Number, fly as Boolean) as Void {
        var x = mWidth / 2;
        var y = mHeight * 0.30 + 5 * Math.sin(System.getTimer() / 220.0);
        arrow(dc, [[x, y - 22], [x + 26, y + 6], [x + 10, y + 6], [x + 10, y + 24], [x - 10, y + 24], [x - 10, y + 6], [x - 26, y + 6]] as Array<Graphics.Point2D>);
        mPlace.draw(dc, mWidth / 2, (mHeight * 0.13).toNumber(), (fly ? "FLY TO " : "") + NODE_NAMES[node]);
    }

    function sides(dc as Graphics.Dc) as Void {
        var y = mHeight / 2;
        var sway = 4 * Math.sin(System.getTimer() / 220.0);
        var x = 18 - sway;
        arrow(dc, [[x, y], [x + 20, y - 20], [x + 20, y + 20]] as Array<Graphics.Point2D>);
        x = mWidth - 18 + sway;
        arrow(dc, [[x, y], [x - 20, y - 20], [x - 20, y + 20]] as Array<Graphics.Point2D>);
    }

    private function arrow(dc as Graphics.Dc, points as Array<Graphics.Point2D>) as Void {
        dc.setColor(SIGN_FILL, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon(points);
        dc.setColor(SIGN_EDGE, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(3);
        for (var i = 0; i < points.size(); i++) {
            var a = points[i];
            var b = points[(i + 1) % points.size()];
            dc.drawLine(a[0], a[1], b[0], b[1]);
        }
        dc.setPenWidth(1);
    }
}
