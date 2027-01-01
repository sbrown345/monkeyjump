import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;

module Tinker {
    // How wide the screen is at a height, with a margin.
    function wideAt(dc as Graphics.Dc, y as Numeric) as Numeric {
        var wide = dc.getWidth();
        if (System.getDeviceSettings().screenShape != System.SCREEN_SHAPE_ROUND) { return wide * 0.94; }
        var from = (y * 2.0 / dc.getHeight() - 1).abs();
        return from >= 1 ? 0 : wide * Math.sqrt(1 - from * from) * 0.94;
    }

    // [font, words]: in `font` or the largest smaller one that holds them in w by h, on more lines if h has room. Only
    // what doesn't fit in the smallest is cut short, and companion/check.ts finds that before an app is saved.
    function fit(dc as Graphics.Dc, words as String, w as Numeric, h as Numeric, font as Graphics.FontType) as [Graphics.FontType, String] {
        var sizes = [font, Graphics.FONT_TINY, Graphics.FONT_XTINY] as Array<Graphics.FontType>, least = Graphics.FONT_XTINY, paragraphs = words.find("\n") != null;
        for (var i = 0; i < 3; i++) {
            if (!paragraphs && dc.getTextWidthInPixels(words, sizes[i]) <= w) { return [sizes[i], words]; }
            if (h < Graphics.getFontHeight(sizes[i]) * 2) { continue; }
            var lines = Graphics.fitTextToArea(words, sizes[i], w.toNumber(), h.toNumber(), false);
            if (lines != null) { return [sizes[i], lines]; }
        }
        var line = Graphics.getFontHeight(least), cut = Graphics.fitTextToArea(words, least, w.toNumber(), h < line ? line : h.toNumber(), true);
        return [least, cut == null ? "" : cut];
    }

    function label(dc as Graphics.Dc, words as String, x as Numeric, y as Numeric, w as Numeric, h as Numeric, font as Graphics.FontType) as Void {
        var fitted = fit(dc, words, w, h, font);
        dc.drawText(x, y, fitted[0], fitted[1], Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    // In the middle near the top, where a second line has less room than one.
    function heading(dc as Graphics.Dc, words as String, y as Numeric, font as Graphics.FontType) as Void {
        var line = Graphics.getFontHeight(Graphics.FONT_XTINY), one = wideAt(dc, y - line * 0.4);
        if (dc.getTextWidthInPixels(words, Graphics.FONT_XTINY) <= one) { label(dc, words, dc.getWidth() / 2, y, one, line, font); }
        else { label(dc, words, dc.getWidth() / 2, y, wideAt(dc, y - line * 0.85), line * 2.1, Graphics.FONT_XTINY); }
    }
}
