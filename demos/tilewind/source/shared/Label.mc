import Toybox.Graphics;
import Toybox.Lang;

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
