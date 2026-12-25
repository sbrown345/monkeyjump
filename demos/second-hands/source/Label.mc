import Toybox.Graphics;
import Toybox.Lang;

// A line of text that is drawn once, then copied until it changes.
class Label {
    private var mText as String = "";
    private var mColor as Number = -1;
    private var mFont as Graphics.FontType;
    private var mPicture as Graphics.BufferedBitmap;
    private var mDc as Graphics.Dc;

    function initialize(width as Numeric, font as Graphics.FontType) {
        mFont = font;
        mPicture = Graphics.createBufferedBitmap({:width => width.toNumber(), :height => Graphics.getFontHeight(font), :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        mDc = mPicture.getDc();
    }

    function width(text as String) as Number { return mDc.getTextWidthInPixels(text, mFont); }

    function draw(dc as Graphics.Dc, x as Numeric, y as Numeric, text as String, color as Number) as Void {
        if (color != mColor || !mText.equals(text)) {
            mText = text;
            mColor = color;
            mDc.setColor(color, Graphics.COLOR_TRANSPARENT);
            mDc.clear();
            mDc.drawText(mPicture.getWidth() / 2, 0, mFont, text, Graphics.TEXT_JUSTIFY_CENTER);
        }
        dc.drawBitmap(x - mPicture.getWidth() / 2, y - mPicture.getHeight() / 2, mPicture);
    }
}
