import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const NAME = "SWITCHBACK";
const PALE = 0xF4F2EA;
const YELLOW = 0xFFAE52;
const COPPER = 0xE07A3A;
const RED = 0xFF3A28;
const GREEN = 0x7CE8A0;
const CLEAN = 0x4FA8C8;
const ARROW_STEP = 46;
const MOST_WORDS = 14;

// What lies over the view: the player's numbers, the warning for the next bend, and the screens between races.
class Hud {
    private var mWidth as Number;
    private var mHeight as Number;
    private var mWords as Dictionary<String, Graphics.BufferedBitmap> = {} as Dictionary<String, Graphics.BufferedBitmap>;
    private var mGlyphs as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    private var mDigit as Number = 0;
    private var mTime as Graphics.BufferedBitmap?;
    private var mPlace as Number = 0;
    private var mPlacePicture as Graphics.BufferedBitmap?;
    private var mLap as Number = -1;
    private var mLapPicture as Graphics.BufferedBitmap?;
    private var mSecond as Number = -1;
    // Chevrons, by which way they point (left, right) and then dim, amber and red.
    private var mArrows as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;

    function initialize(width as Number, height as Number) {
        mWidth = width;
        mHeight = height;
    }

    function loading(dc as Graphics.Dc, part as Float) as Void {
        dc.setColor(0x0E0B14, 0x0E0B14);
        dc.clear();
        text(dc, 0.38, Graphics.FONT_MEDIUM, NAME, YELLOW);
        dc.setColor(YELLOW, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(mWidth * 0.25, mHeight * 0.58, mWidth * 0.5 * part, 8);
    }

    function waiting(dc as Graphics.Dc) as Void {
        text(dc, 0.66, Graphics.FONT_XTINY, "WAITING FOR MEMORY", PALE);
    }

    // Makes the pictures that would hold up the race the first time they show.
    function prepare(dc as Graphics.Dc) as Void {
        if (mArrows.size() == 0) { cutArrows(); }
        if (mGlyphs.size() == 0) { cut(dc); }
    }

    function over(dc as Graphics.Dc, view as SwitchbackView, race as Race) as Void {
        var at = view.at;
        if (at == AT_TITLE) {
            text(dc, 0.10, Graphics.FONT_MEDIUM, NAME, YELLOW);
            text(dc, 0.84, Graphics.FONT_XTINY, "TAP TO RACE", PALE);
            if (view.best > 0) { text(dc, 0.23, Graphics.FONT_XTINY, "BEST LAP " + clock(view.best), YELLOW); }
            return;
        }
        if (at == AT_PAUSE) {
            var sound = view.sound;
            card(dc, "PAUSED", "TAP  GO ON", "DOWN  SOUND " + (sound == null || sound.on ? "ON" : "OFF"), "BACK  LEAVE", PALE);
            return;
        }
        if (at == AT_DONE) {
            var laps = race.laps;
            var quick = 0;
            for (var i = 0; i < laps.size(); i++) {
                if (quick == 0 || laps[i] < quick) { quick = laps[i]; }
            }
            card(dc, ["1ST", "2ND", "3RD", "4TH"][race.place - 1] + (race.place == 1 ? "  YOU WIN" : " PLACE"), "QUICKEST " + clock(quick), "BEST EVER " + clock(view.best), "START  AGAIN", race.place == 1 ? GREEN : YELLOW);
            return;
        }
        drive(dc, view, race);
    }

    private function drive(dc as Graphics.Dc, view as SwitchbackView, race as Race) as Void {
        var car = race.car;
        var middle = mWidth / 2;
        if (race.ms < 0) {
            text(dc, 0.22, Graphics.FONT_LARGE, ((-race.ms - 1) / 1000 + 1).toString(), YELLOW);
        } else if (!race.moving || race.ms < 900) {
            text(dc, 0.20, Graphics.FONT_LARGE, "GO", GREEN);
        } else {
            time(dc, race.lapMs() / 1000);
        }
        if (race.ms >= 0) {
            var place = race.place;
            var picture = mPlacePicture;
            if (picture == null || place != mPlace) {
                mPlace = place;
                picture = written(dc, Graphics.FONT_XTINY, "P" + place, place == 1 ? GREEN : PALE);
                mPlacePicture = picture;
            }
            dc.drawBitmap(mWidth * 0.18, mHeight * 0.145, picture);
            var lap = race.lap;
            picture = mLapPicture;
            if (picture == null || lap != mLap) {
                mLap = lap;
                picture = written(dc, Graphics.FONT_XTINY, "L" + (lap < 1 ? 1 : lap > LAPS ? LAPS : lap) + "/" + LAPS, PALE);
                mLapPicture = picture;
            }
            dc.drawBitmap(mWidth * 0.70, mHeight * 0.145, picture);
        }
        if (view.steered != BOTH_WAYS || !race.moving) { teach(dc, race, view.steered); }
        if (race.care != CALM && race.moving) {
            warn(dc, middle, race);
        }
        digits(dc, (car.speed * 3.6).toNumber(), middle, (mHeight * 0.835).toNumber());
    }

    // The revs, and on the other side of the dial how clean the driving has been.
    function dials(dc as Graphics.Dc, race as Race) as Void {
        var middle = mWidth / 2;
        dc.setPenWidth(9);
        var part = race.car.revs / REDLINE;
        dc.setColor(part > 0.9 ? RED : COPPER, Graphics.COLOR_TRANSPARENT);
        dc.drawArc(middle, middle, middle - 8, Graphics.ARC_COUNTER_CLOCKWISE, 232, 233 + (75 * part).toNumber());
        part = race.clean;
        if (part > 0.04) {
            dc.setColor(part > 0.98 ? GREEN : CLEAN, Graphics.COLOR_TRANSPARENT);
            dc.drawArc(middle, middle, middle - 8, Graphics.ARC_COUNTER_CLOCKWISE, 160, 161 + (60 * part).toNumber());
        }
        dc.setPenWidth(1);
    }

    // At the sides, where to hold. Each goes once it's been done.
    private function teach(dc as Graphics.Dc, race as Race, steered as Number) as Void {
        var waits = !race.moving;
        for (var way = 0; way < 2; way++) {
            if (!waits && (steered & (way == 0 ? WENT_LEFT : WENT_RIGHT)) != 0) { continue; }
            var across = way == 0 ? 0.21 : 0.79;
            text2(dc, across, 0.29, Graphics.FONT_SMALL, "HOLD", YELLOW);
            text2(dc, across, 0.375, Graphics.FONT_SMALL, way == 0 ? "LEFT" : "RIGHT", YELLOW);
            dc.drawBitmap(mWidth * across - 32, mHeight * 0.49, mArrows[way * 3 + (race.turn * (way * 2 - 1) > 0 ? 2 : 1)]);
        }
        if (waits) { text(dc, 0.73, Graphics.FONT_XTINY, "HOLD HERE TO BRAKE", PALE); }
    }

    // Three chevrons that light one after another as the braking point comes near, and turn red at it.
    private function warn(dc as Graphics.Dc, middle as Number, race as Race) as Void {
        var red = race.care == BRAKE_NOW;
        var lights = race.brakeIn > WARN_MORE ? 1 : race.brakeIn > WARN_MOST ? 2 : 3;
        var from = race.bendWay < 0 ? 0 : 3;
        for (var i = 0; i < 3; i++) {
            var place = race.bendWay < 0 ? 2 - i : i;
            dc.drawBitmap(middle - 3 * ARROW_STEP / 2 - 6 + place * ARROW_STEP, 62, mArrows[from + (red ? 2 : i < lights ? 1 : 0)]);
        }
    }

    private function cutArrows() as Void {
        var colours = [0x4A3A3A, YELLOW, RED] as Array<Number>;
        for (var way = 0; way < 2; way++) {
            for (var i = 0; i < 3; i++) {
                var picture = Graphics.createBufferedBitmap({:width => 64, :height => 68, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
                var on = picture.getDc();
                on.setColor(0x0E0B14, Graphics.COLOR_TRANSPARENT);
                on.fillPolygon(chevron(way == 0, 0));
                on.setColor(colours[i], Graphics.COLOR_TRANSPARENT);
                on.fillPolygon(chevron(way == 0, 3));
                mArrows.add(picture);
            }
        }
    }

    private function chevron(left as Boolean, inset as Number) as Array<Graphics.Point2D> {
        var n = inset;
        var points = [[n, n], [27 - n / 2, n], [62 - 1.5 * n, 34], [27 - n / 2, 67 - n], [n, 67 - n], [30 + n, 34]] as Array<Array<Numeric> >;
        var out = [] as Array<Graphics.Point2D>;
        for (var i = 0; i < points.size(); i++) { out.add([left ? 63 - points[i][0] : points[i][0], points[i][1]]); }
        return out;
    }

    // Whole seconds, so that the picture is written once a second.
    private function time(dc as Graphics.Dc, second as Number) as Void {
        var picture = mTime;
        if (picture == null || second != mSecond) {
            mSecond = second;
            var words = (second / 60) + ":" + (second % 60).format("%02d");
            if (picture == null) {
                picture = written(dc, Graphics.FONT_SMALL, words, PALE);
                mTime = picture;
            } else {
                var on = picture.getDc();
                on.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
                on.clear();
                write(on, Graphics.FONT_SMALL, words, PALE);
            }
        }
        dc.drawBitmap((mWidth - picture.getWidth()) / 2, mHeight * 0.04, picture);
    }

    // A number of up to three digits, centred, from pictures of those.
    private function digits(dc as Graphics.Dc, number as Number, x as Number, y as Number) as Void {
        var glyphs = mGlyphs;
        var step = mDigit;
        x += number > 99 ? step / 2 : number > 9 ? 0 : -step / 2;
        do {
            dc.drawBitmap(x, y, glyphs[number % 10]);
            x -= step;
            number /= 10;
        } while (number > 0);
    }

    private function cut(dc as Graphics.Dc) as Void {
        for (var i = 0; i < 10; i++) { mGlyphs.add(picture(dc, Graphics.FONT_LARGE, i.toString(), PALE, Graphics.getFontAscent(Graphics.FONT_LARGE))); }
        mDigit = mGlyphs[0].getWidth() - 2;
    }

    private function card(dc as Graphics.Dc, title as String, first as String, second as String, third as String, colour as Number) as Void {
        dc.setColor(0x0E0B14, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, mHeight * 0.24, mWidth, mHeight * 0.52);
        dc.setColor(colour, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, mHeight * 0.24, mWidth, 4);
        dc.fillRectangle(0, mHeight * 0.76, mWidth, 4);
        text(dc, 0.26, Graphics.FONT_MEDIUM, title, colour);
        text(dc, 0.42, Graphics.FONT_TINY, first, PALE);
        text(dc, 0.52, Graphics.FONT_TINY, second, PALE);
        text(dc, 0.63, Graphics.FONT_TINY, third, YELLOW);
    }

    private function text(dc as Graphics.Dc, down as Float, font as Graphics.FontDefinition, words as String, colour as Number) as Void {
        text2(dc, 0.5, down, font, words, colour);
    }

    // Words with a shadow, kept as a picture: text takes the watch 2 ms a line.
    private function text2(dc as Graphics.Dc, across as Float, down as Float, font as Graphics.FontDefinition, words as String, colour as Number) as Void {
        var key = words + colour;
        var picture = mWords[key];
        if (picture == null) {
            if (mWords.size() >= MOST_WORDS) { mWords = {} as Dictionary<String, Graphics.BufferedBitmap>; }
            picture = written(dc, font, words, colour);
            mWords[key] = picture;
        }
        dc.drawBitmap(mWidth * across - picture.getWidth() / 2, mHeight * down, picture);
    }

    private function written(dc as Graphics.Dc, font as Graphics.FontDefinition, words as String, colour as Number) as Graphics.BufferedBitmap {
        return picture(dc, font, words, colour, dc.getFontHeight(font));
    }

    private function picture(dc as Graphics.Dc, font as Graphics.FontDefinition, words as String, colour as Number, high as Number) as Graphics.BufferedBitmap {
        var picture = Graphics.createBufferedBitmap({:width => dc.getTextWidthInPixels(words, font) + 2, :height => high + 2, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        write(picture.getDc(), font, words, colour);
        return picture;
    }

    private function write(on as Graphics.Dc, font as Graphics.FontDefinition, words as String, colour as Number) as Void {
        on.setColor(0x0E0B14, Graphics.COLOR_TRANSPARENT);
        on.drawText(2, 2, font, words, Graphics.TEXT_JUSTIFY_LEFT);
        on.setColor(colour, Graphics.COLOR_TRANSPARENT);
        on.drawText(0, 0, font, words, Graphics.TEXT_JUSTIFY_LEFT);
    }

    // The words of one screen aren't needed on the next.
    function turnPage() as Void {
        mWords = {} as Dictionary<String, Graphics.BufferedBitmap>;
    }

    function forget() as Void {
        mTime = null;
        mPlacePicture = null;
        mLapPicture = null;
        mArrows = [] as Array<Graphics.BufferedBitmap>;
        mWords = {} as Dictionary<String, Graphics.BufferedBitmap>;
        mGlyphs = [] as Array<Graphics.BufferedBitmap>;
    }

    private function clock(ms as Number) as String {
        return (ms / 60000) + ":" + (ms / 1000 % 60).format("%02d") + "." + (ms / 100 % 10);
    }
}
