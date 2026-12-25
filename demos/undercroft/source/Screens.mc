import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const NAME = "UNDERCROFT";
const PALE = 0xD8CDB4;
const DULL = 0x8C8068;
const FLAME = 0xF0A040;
const BLOOD = 0xB02018;
const INK = 0x2A1C10;
const PAPER = 0xCDBB90;
const MOST_WORDS = 5;
const CARD = 0x08070A;
const DAY = 0xB8CCE0;
// Behind words that lie over the picture itself.
const OVER_VIEW = -1;
const SHOCK_MS = 1100;
const HAND_SCALE = 1.15;
const GAUGE_TALL = 60;
// Longer than this, words that high up would run off the glass.
const WORDS_FIT = 14;
const RIPPLE_MS = 700;
const CLIMB_GROWS = 0.07;
// The part of a catch at which each picture of it gives way to the next.
const NEAR_ENDS = [0.13, 0.27, 0.42] as Array<Float>;

// What lies over the view: the lantern in the player's hand, the oil and the words.
class Screens {
    private var mWidth as Number;
    private var mHeight as Number;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType };
    private var mWords as Dictionary<String, Graphics.BufferedBitmap> = {} as Dictionary<String, Graphics.BufferedBitmap>;

    // What has the player, only while it is on the screen.
    private var mNear as WatchUi.BitmapResource?;
    private var mNearIs as Number = -1;

    function initialize(width as Number, height as Number) {
        mWidth = width;
        mHeight = height;
        mLook = {:transform => mMatrix, :tintColor => 0xFFFFFF};
    }

    function title(dc as Graphics.Dc, kit as Kit, light as Light, best as Number) as Void {
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        var grow = 1.7 * mWidth / 466;
        mMatrix.setMatrix([grow, 0.0, mWidth * 0.5 - grow * SPRITE_WIDE[SPRITE_LANTERN_LIT] * 0.36, 0.0, grow, mHeight * 0.36]);
        mLook[:tintColor] = light.colourOf(light.red, light.green * 1.2, light.blue * 1.5);
        dc.drawBitmap2(0, 0, kit.sprites[SPRITE_LANTERN_LIT], mLook);
        text(dc, 0x000000, 0.13, Graphics.FONT_MEDIUM, NAME, PALE);
        text(dc, 0x000000, 0.25, Graphics.FONT_TINY, "PRESS START", FLAME);
        if (best > 0) { text(dc, 0x000000, 0.86, Graphics.FONT_XTINY, "BEST " + clock(best), DULL); }
    }

    function loading(dc as Graphics.Dc, part as Float) as Void {
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        text(dc, 0x000000, 0.13, Graphics.FONT_MEDIUM, NAME, PALE);
        bar(dc, 0.27, part);
    }

    function tooBig(dc as Graphics.Dc) as Void {
        text(dc, 0x000000, 0.42, Graphics.FONT_TINY, "NOT ENOUGH", PALE);
        text(dc, 0x000000, 0.51, Graphics.FONT_TINY, "GRAPHICS MEMORY", PALE);
    }

    private function bar(dc as Graphics.Dc, down as Float, part as Float) as Void {
        dc.setColor(FLAME, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(mWidth * 0.35, mHeight * down, mWidth * 0.3 * part, 5);
    }

    function forget() as Void {
        mNear = null;
        mWords = {} as Dictionary<String, Graphics.BufferedBitmap>;
    }

    function over(dc as Graphics.Dc, view as UndercroftView, w as World, kit as Kit, light as Light, sway as Float) as Void {
        var at = view.at;
        hand(dc, w, kit, light, sway);
        gauge(dc, w, kit);
        ripple(dc, w);
        if (at == AT_PAUSE) {
            var sound = view.sound;
            card(dc, "PAUSED", "START  GO ON", "DOWN  SOUND " + (sound == null || sound.on ? "ON" : "OFF"), "BACK  LEAVE", PALE);
        } else if (w.reading != null) {
            note(dc, w.reading as Array<String>);
        } else if (w.saysFor > 0) {
            text(dc, OVER_VIEW, 0.15, w.says.length() > WORDS_FIT ? Graphics.FONT_XTINY : Graphics.FONT_TINY, w.says, PALE);
            if (w.hint.length() > 0) { text(dc, OVER_VIEW, 0.235, Graphics.FONT_XTINY, w.hint, FLAME); }
        }
    }

    // It has the player: its face, and then the words.
    function caught(dc as Graphics.Dc, w as World, kit as Kit, since as Number) as Void {
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        var by = w.caughtBy;
        if (by != null && since < SHOCK_MS) {
            lunge(dc, by.kind, since.toFloat() / SHOCK_MS);
            return;
        }
        mNear = null;
        text(dc, 0x000000, 0.30, Graphics.FONT_MEDIUM, "IT FOUND YOU", BLOOD);
        text(dc, 0x000000, 0.46, Graphics.FONT_TINY, by != null && by.kind == LISTENER ? "It heard you." : "It saw your light.", PALE);
        text(dc, 0x000000, 0.60, Graphics.FONT_TINY, "START  TRY AGAIN", FLAME);
    }

    // It has hold of the player's lantern, and nothing worse this time.
    function grabbed(dc as Graphics.Dc, w as World, since as Number) as Void {
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        var by = w.caughtBy;
        if (by != null) { lunge(dc, by.kind, since.toFloat() / GRAB_MS); }
        if (since > GRAB_MS - 120) { mNear = null; }
    }

    // It comes on, and then the light goes.
    private function lunge(dc as Graphics.Dc, kind as Number, part as Float) as Void {
        var picture = mNear;
        var step = 0;
        while (step < NEAR_ENDS.size() && part >= NEAR_ENDS[step]) { step++; }
        step += kind * NEARS;
        if (picture == null || mNearIs != step) {
            mWords = {} as Dictionary<String, Graphics.BufferedBitmap>;
            // Only one at a time: this is where the game holds the most graphics memory.
            picture = null;
            mNear = null;
            picture = WatchUi.loadResource($.nears()[step]) as WatchUi.BitmapResource;
            mNear = picture;
            mNearIs = step;
        }
        var grow = (1 + 0.3 * part) * mWidth / picture.getWidth();
        var shake = 7 * Math.sin(part * 52).toFloat();
        var bright = part < 0.6 ? 255 : (255 * (1 - part) / 0.4).toNumber();
        mMatrix.setMatrix([grow, 0.0, mWidth / 2 - grow * picture.getWidth() / 2 + shake, 0.0, grow, mHeight / 2 - grow * picture.getHeight() * 0.48]);
        mLook[:tintColor] = bright << 16 | bright << 8 | bright;
        dc.drawBitmap2(0, 0, picture, mLook);
    }

    // Up the stairs of a floor. Between two pictures the last one grows, as it would for someone who walks on.
    function climbing(dc as Graphics.Dc, floor as Number, part as Float) as Void {
        var ids = $.climbs(floor);
        var at = part * ids.size();
        var picture = WatchUi.loadResource(ids[at.toNumber()]) as WatchUi.BitmapResource;
        var grow = (1 + CLIMB_GROWS * (at - at.toNumber())) * mWidth / picture.getWidth();
        mMatrix.setMatrix([grow, 0.0, (mWidth - grow * picture.getWidth()) / 2, 0.0, grow, (mHeight - grow * picture.getHeight()) / 2]);
        mLook[:tintColor] = 0xFFFFFF;
        dc.drawBitmap2(0, 0, picture, mLook);
    }

    function climbed(dc as Graphics.Dc, next as String, ready as Float) as Void {
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        text(dc, 0x000000, 0.36, Graphics.FONT_XTINY, "UP THE STAIRS", DULL);
        text(dc, 0x000000, 0.44, Graphics.FONT_SMALL, next, PALE);
        if (ready >= 1) {
            text(dc, 0x000000, 0.62, Graphics.FONT_TINY, "START  GO ON", FLAME);
        } else {
            bar(dc, 0.645, ready);
        }
    }

    function out(dc as Graphics.Dc, ms as Number, best as Number, notes as Number) as Void {
        dc.setColor(DAY, DAY);
        dc.clear();
        text(dc, DAY, 0.24, Graphics.FONT_MEDIUM, "DAYLIGHT", 0xFFFFFF);
        text(dc, DAY, 0.42, Graphics.FONT_TINY, "TIME " + clock(ms) + "   BEST " + clock(best), 0xFFFFFF);
        text(dc, DAY, 0.52, Graphics.FONT_TINY, notes + " OF 5 NOTES", 0xFFFFFF);
        text(dc, DAY, 0.68, Graphics.FONT_TINY, "START  TITLE", 0xFFE0A0);
    }

    // Bottom right, where the light comes from.
    private function hand(dc as Graphics.Dc, w as World, kit as Kit, light as Light, sway as Float) as Void {
        var picture = w.lit && w.flame() > 0 ? SPRITE_LANTERN_LIT : SPRITE_LANTERN_UNLIT;
        var grow = HAND_SCALE * mWidth / 466;
        var x = mWidth * 0.545 + light.aside * 60;
        var y = mHeight * 0.625 + 7 * sway + (w.lampFor < 250 ? 18 * (1 - w.lampFor / 250.0) : 0);
        mMatrix.setMatrix([grow, 0.0, x, 0.0, grow, y]);
        var power = light.red / light.lantern[0];
        var glow = w.lit ? light.colourOf(WARM_RED * power, WARM_GREEN * 1.25 * power, WARM_BLUE * 1.7 * power) : light.colourOf(light.red * 1.4, light.green * 1.4, light.blue * 1.4);
        mLook[:tintColor] = glow;
        dc.drawBitmap2(0, 0, kit.sprites[picture], mLook);
    }

    // Where on the rim a step was heard: ahead is at the top, and behind at the bottom.
    private function ripple(dc as Graphics.Dc, w as World) as Void {
        if (w.fallAgo > RIPPLE_MS) { return; }
        var dx = w.fallX - w.column - 0.5;
        var dy = w.fallY - w.row - 0.5;
        var ahead = dx * w.east(w.heading) + dy * w.north(w.heading);
        var aside = dx * w.north(w.heading) - dy * w.east(w.heading);
        var near = 1 - Math.sqrt(dx * dx + dy * dy).toFloat() / HEARD_FAR;
        if (near <= 0.05) { return; }
        var at = 90 - Math.toDegrees(Math.atan2(aside, ahead)).toNumber();
        var half = (7 + 24 * near).toNumber();
        // It grows thin instead of dark, or it would end as a black line on lit stone.
        var thick = Math.ceil((3 + 7 * near) * (1 - w.fallAgo.toFloat() / RIPPLE_MS)).toNumber();
        var much = 0.5 + 0.5 * near;
        dc.setColor((190 * much).toNumber() << 16 | (200 * much).toNumber() << 8 | (215 * much).toNumber(), Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(thick > 0 ? thick : 1);
        dc.drawArc(mWidth / 2, mHeight / 2, mWidth / 2 - 7, Graphics.ARC_COUNTER_CLOCKWISE, (at - half + 720) % 360, (at + half + 720) % 360);
        dc.setPenWidth(1);
    }

    // How much oil is left, and the key.
    private function gauge(dc as Graphics.Dc, w as World, kit as Kit) as Void {
        var x = mWidth * 0.19;
        var y = mHeight * 0.68;
        dc.setColor(0x241C14, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(x, y, 9, GAUGE_TALL);
        var left = (GAUGE_TALL * w.oil / FULL_OIL).toNumber();
        dc.setColor(w.oil < LOW_OIL ? 0xD04818 : w.lit ? FLAME : DULL, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(x, y + GAUGE_TALL - left, 9, left);
        if (w.hasKey) { dc.drawBitmap(x + 22, y + 10, kit.sprites[SPRITE_KEY]); }
    }

    private function note(dc as Graphics.Dc, lines as Array<String>) as Void {
        dc.setColor(PAPER, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(mWidth * 0.14, mHeight * 0.22, mWidth * 0.72, mHeight * 0.48);
        for (var i = 0; i < lines.size(); i++) { put(dc, PAPER, 0.25 + 0.085 * i, Graphics.FONT_TINY, lines[i], INK); }
        put(dc, PAPER, 0.62, Graphics.FONT_XTINY, "START", BLOOD);
    }

    private function card(dc as Graphics.Dc, title as String, first as String, second as String, third as String, colour as Number) as Void {
        dc.setColor(CARD, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, mHeight * 0.24, mWidth, mHeight * 0.52);
        text(dc, CARD, 0.27, Graphics.FONT_MEDIUM, title, colour);
        text(dc, CARD, 0.43, Graphics.FONT_TINY, first, PALE);
        text(dc, CARD, 0.53, Graphics.FONT_TINY, second, PALE);
        text(dc, CARD, 0.63, Graphics.FONT_TINY, third, DULL);
    }

    private function text(dc as Graphics.Dc, behind as Number, down as Float, font as Graphics.FontDefinition, words as String, colour as Number) as Void {
        put(dc, behind, down, font, words, colour);
    }

    // Words are kept as pictures: text takes the watch 2 ms a line. On one flat colour a picture takes half the memory.
    private function put(dc as Graphics.Dc, behind as Number, down as Float, font as Graphics.FontDefinition, words as String, colour as Number) as Void {
        var key = words + colour + behind;
        var picture = mWords[key];
        if (picture == null) {
            if (mWords.size() >= MOST_WORDS) { mWords = {} as Dictionary<String, Graphics.BufferedBitmap>; }
            picture = Graphics.createBufferedBitmap({:width => dc.getTextWidthInPixels(words, font) + 2, :height => dc.getFontHeight(font) + 2, :alphaBlending => behind == OVER_VIEW ? Graphics.ALPHA_BLENDING_FULL : Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
            var on = picture.getDc();
            if (behind == OVER_VIEW) {
                on.setColor(0x000000, Graphics.COLOR_TRANSPARENT);
                on.drawText(2, 2, font, words, Graphics.TEXT_JUSTIFY_LEFT);
            } else {
                on.setColor(behind, behind);
                on.clear();
            }
            on.setColor(colour, Graphics.COLOR_TRANSPARENT);
            on.drawText(0, 0, font, words, Graphics.TEXT_JUSTIFY_LEFT);
            mWords[key] = picture;
        }
        dc.drawBitmap(mWidth / 2 - picture.getWidth() / 2, mHeight * down, picture);
    }

    private function clock(ms as Number) as String {
        return (ms / 60000) + ":" + (ms / 1000 % 60).format("%02d");
    }
}
