import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;

const SIGN_FILL = 0xFFE27A;
const SIGN_EDGE = 0x2A2036;

class Label {
    private var mText as String = "";
    private var mPicture as Graphics.BufferedBitmap;
    private var mDc as Graphics.Dc;
    private var mWidth as Number;

    function initialize(width as Number) {
        mWidth = width;
        mPicture = Graphics.createBufferedBitmap({:width => width, :height => Graphics.getFontHeight(Graphics.FONT_XTINY) + 2, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        mDc = mPicture.getDc();
    }

    function draw(dc as Graphics.Dc, x as Number, y as Number, text as String) as Void {
        if (!mText.equals(text)) {
            mText = text;
            mDc.setColor(SIGN_EDGE, Graphics.COLOR_TRANSPARENT);
            mDc.clear();
            mDc.drawText(mWidth / 2 + 2, 2, Graphics.FONT_XTINY, text, Graphics.TEXT_JUSTIFY_CENTER);
            mDc.setColor(0xFFFFFF, Graphics.COLOR_TRANSPARENT);
            mDc.drawText(mWidth / 2, 0, Graphics.FONT_XTINY, text, Graphics.TEXT_JUSTIFY_CENTER);
        }
        dc.drawBitmap(x - mWidth / 2, y - mPicture.getHeight() / 2, mPicture);
    }
}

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
