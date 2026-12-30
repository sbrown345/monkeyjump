import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const NAME = "SKYLARK";
const PALE = 0xFFF8EA;
const GOLD = 0xFFC04A;
const RED = 0xFF4030;
const GREEN = 0x7CF0A8;
const DARK = 0x101820;
const MOST_WORDS = 14;
const GLYPHS = "0123456789";
const POINTER = 52;
const UNITS_LEFT = 50;
const GAUGE_WIDE = 40;
const GAUGE_TALL = 210;
const GAUGE_UP = 100;

// What lies over the view: speed, height and throttle, the way to the next gate, and the words for what just happened.
class Hud {
    private var mWidth as Number;
    private var mHeight as Number;
    private var mWords as Dictionary<String, Graphics.BufferedBitmap> = {} as Dictionary<String, Graphics.BufferedBitmap>;
    private var mGlyphs as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    private var mPointer as Graphics.BufferedBitmap?;
    private var mGauges as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    private var mUnits as Graphics.BufferedBitmap?;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mCount as String = "";
    private var mCounted as Number = -1;
    private var mBlink as Number = 0;

    function initialize(width as Number, height as Number) {
        mWidth = width;
        mHeight = height;
    }

    function loading(dc as Graphics.Dc, part as Float) as Void {
        dc.setColor(0x1B2A44, 0x1B2A44);
        dc.clear();
        text(dc, 0.5, 0.36, Graphics.FONT_MEDIUM, NAME, GOLD);
        dc.setColor(GOLD, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(mWidth * 0.25, mHeight * 0.58, mWidth * 0.5 * part, 8);
    }

    function waiting(dc as Graphics.Dc) as Void {
        text(dc, 0.5, 0.66, Graphics.FONT_XTINY, "WAITING FOR MEMORY", PALE);
    }

    // Makes the pictures that would hold up the flight the first time they show.
    function prepare(dc as Graphics.Dc) as Void {
        if (mGlyphs.size() > 0) { return; }
        for (var i = 0; i < GLYPHS.length(); i++) { mGlyphs.add(written(dc, Graphics.FONT_SMALL, GLYPHS.substring(i, i + 1) as String, PALE)); }
        var made = Graphics.createBufferedBitmap({:width => POINTER, :height => POINTER, :alphaBlending => Graphics.ALPHA_BLENDING_FULL}).get() as Graphics.BufferedBitmap;
        var on = made.getDc();
        on.setAntiAlias(true);
        on.setColor(DARK, Graphics.COLOR_TRANSPARENT);
        on.fillPolygon([[POINTER / 2, 2], [POINTER - 6, POINTER - 6], [POINTER / 2, POINTER - 18], [6, POINTER - 6]] as Array<Graphics.Point2D>);
        on.setColor(GOLD, Graphics.COLOR_TRANSPARENT);
        on.fillPolygon([[POINTER / 2, 9], [POINTER - 13, POINTER - 13], [POINTER / 2, POINTER - 23], [13, POINTER - 13]] as Array<Graphics.Point2D>);
        mPointer = made;
        for (var k = 0; k <= POWER_STEPS; k++) {
            made = Graphics.createBufferedBitmap({:width => GAUGE_WIDE, :height => GAUGE_TALL, :alphaBlending => Graphics.ALPHA_BLENDING_FULL}).get() as Graphics.BufferedBitmap;
            on = made.getDc();
            on.setAntiAlias(true);
            on.setPenWidth(10);
            for (var i = 0; i < POWER_STEPS; i++) {
                on.setColor(i < k ? GOLD : 0x3A4658, Graphics.COLOR_TRANSPARENT);
                on.drawArc(mWidth / 2, GAUGE_UP, mWidth / 2 - 9, Graphics.ARC_CLOCKWISE, 205 - i * 10, 198 - i * 10);
            }
            mGauges.add(made);
        }
        mUnits = Graphics.createBufferedBitmap({:width => mWidth / 2, :height => dc.getFontHeight(Graphics.FONT_XTINY) + 4, :alphaBlending => Graphics.ALPHA_BLENDING_FULL}).get() as Graphics.BufferedBitmap;
        on = (mUnits as Graphics.BufferedBitmap).getDc();
        for (var k = 0; k < 2; k++) {
            var one = written(dc, Graphics.FONT_XTINY, k == 0 ? "KM/H" : "M", PALE);
            on.drawBitmap(UNITS_LEFT + mWidth * 0.34 * k - one.getWidth() / 2, 0, one);
        }
        text(dc, -2.0, 0.0, Graphics.FONT_SMALL, "STALL", RED);
    }

    function over(dc as Graphics.Dc, view as SkylarkView, f as Flight, course as Course, sc as Scene) as Void {
        var at = view.at;
        mBlink++;
        if (at == AT_PAUSE) {
            var sound = view.sound;
            card(dc, "PAUSED", "TAP  FLY ON", "UP  BACK TO RUNWAY", "DOWN  SOUND " + (sound == null || sound.on ? "ON" : "OFF"), PALE);
            return;
        }
        if (at == AT_READY) {
            text(dc, 0.5, 0.07, Graphics.FONT_MEDIUM, NAME, GOLD);
            text(dc, 0.5, 0.21, Graphics.FONT_XTINY, view.best > 0 ? "BEST " + view.best : "TEN GATES AND A LANDING", PALE);
            text(dc, 0.5, 0.80, Graphics.FONT_XTINY, "TAP TO TAKE OFF", PALE);
            return;
        }
        numbers(dc, f);
        if (f.state == IN_AIR) { pointer(dc, f, course, sc); }
        var words = view.words;
        if (f.state == IN_AIR && (f.warned || f.stalled)) {
            if (mBlink % 4 < 3) { text(dc, 0.5, 0.09, Graphics.FONT_SMALL, "STALL", RED); }
            if (f.stalled) { text(dc, 0.5, 0.21, Graphics.FONT_XTINY, "LET GO: NOSE DOWN", PALE); }
        } else if (words != null) {
            text(dc, 0.5, 0.09, Graphics.FONT_SMALL, words, view.wordsColour);
            var more = view.more;
            if (more != null) { text(dc, 0.5, 0.21, Graphics.FONT_XTINY, more, PALE); }
        } else if (f.state == ON_GROUND && f.power == 0) {
            text(dc, 0.5, 0.12, Graphics.FONT_XTINY, "START TAKES OFF", PALE);
        } else {
            if (course.next != mCounted) {
                mCounted = course.next;
                mCount = course.done() ? "LAND" : "GATE " + (course.next + 1) + "/" + course.gates.size();
            }
            text(dc, 0.5, 0.045, Graphics.FONT_XTINY, mCount, course.done() ? GREEN : PALE);
        }
    }

    private function numbers(dc as Graphics.Dc, f as Flight) as Void {
        var y = (mHeight * 0.745).toNumber();
        digits(dc, (f.speed * 3.6).toNumber(), (mWidth * 0.30).toNumber(), y);
        digits(dc, f.above < 0 ? 0 : (f.above - GEAR).toNumber(), (mWidth * 0.70).toNumber(), y);
        var low = y + mGlyphs[0].getHeight() - 6;
        dc.drawBitmap(mWidth * 0.33 - UNITS_LEFT, low, mUnits as Graphics.BufferedBitmap);
        dc.drawBitmap(0, mHeight / 2 - GAUGE_UP, mGauges[f.power]);
    }

    // Points round the edge to a gate that is out of sight, or down at one in sight.
    private function pointer(dc as Graphics.Dc, f as Flight, course as Course, sc as Scene) as Void {
        var gx = RUNWAY_X;
        var gy = RUNWAY_Y;
        var gh = 0.0;
        if (!course.done()) {
            var g = course.gates[course.next];
            gx = g[0];
            gy = g[1];
            gh = g[2] + g[4] + 4;
        }
        var dx = gx - f.x;
        var dy = gy - f.y;
        var z = dx * sc.sin + dy * sc.cos + CAMERA_BACK;
        var x = dx * sc.cos - dy * sc.sin;
        var half = mWidth / 2;
        var y = (f.h + CAMERA_UP - gh) * FOCAL;
        var r = half - 62;
        var sx;
        var sy;
        var turn;
        if (z > 30 && x.abs() < z * 0.62) {
            x = x * FOCAL / z;
            y = y / z + sc.level;
            sx = sc.rollCos * x - sc.rollSin * y;
            sy = sc.rollSin * x + sc.rollCos * y;
            if (sx * sx + sy * sy < r * r) {
                // In sight: a mark just over it, unless it is near enough to see well.
                if (z < 160) { return; }
                sy -= 20;
                turn = Math.PI.toFloat();
                put(dc, sx, sy, turn, 0.55);
                return;
            }
        } else {
            sx = x > 0 ? 1.0 : -1.0;
            sy = 0.12;
        }
        var far = Math.sqrt(sx * sx + sy * sy).toFloat();
        sx /= far;
        sy /= far;
        put(dc, sx * r, sy * r, Math.atan2(sx, -sy).toFloat(), 1.0);
    }

    private function put(dc as Graphics.Dc, x as Float, y as Float, turn as Float, size as Float) as Void {
        var s = Math.sin(turn).toFloat() * size;
        var c = Math.cos(turn).toFloat() * size;
        mMatrix.setMatrix([c, -s, mWidth / 2 + x - (c - s) * POINTER / 2, s, c, mHeight / 2 + y - (s + c) * POINTER / 2]);
        dc.drawBitmap2(0, 0, mPointer as Graphics.BufferedBitmap, {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR});
    }

    private function digits(dc as Graphics.Dc, n as Number, x as Number, y as Number) as Void {
        var glyphs = mGlyphs;
        var step = glyphs[0].getWidth() - 2;
        x += (n > 999 ? 4 : n > 99 ? 3 : n > 9 ? 2 : 1) * step / 2;
        do {
            x -= step;
            dc.drawBitmap(x, y, glyphs[n % 10]);
            n /= 10;
        } while (n > 0);
    }

    private function card(dc as Graphics.Dc, title as String, first as String, second as String, third as String, colour as Number) as Void {
        dc.setColor(DARK, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, mHeight * 0.24, mWidth, mHeight * 0.52);
        dc.setColor(colour, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, mHeight * 0.24, mWidth, 4);
        dc.fillRectangle(0, mHeight * 0.76, mWidth, 4);
        text(dc, 0.5, 0.26, Graphics.FONT_MEDIUM, title, colour);
        text(dc, 0.5, 0.42, Graphics.FONT_TINY, first, GOLD);
        text(dc, 0.5, 0.52, Graphics.FONT_TINY, second, PALE);
        text(dc, 0.5, 0.63, Graphics.FONT_TINY, third, PALE);
    }

    // Words with a shadow, kept as a picture, as drawing text is dear (Dc.drawText).
    private function text(dc as Graphics.Dc, across as Float, down as Float, font as Graphics.FontDefinition, words as String, colour as Number) as Void {
        var picture = mWords[words];
        if (picture == null) {
            if (mWords.size() >= MOST_WORDS) { mWords = {} as Dictionary<String, Graphics.BufferedBitmap>; }
            picture = written(dc, font, words, colour);
            mWords[words] = picture;
        }
        dc.drawBitmap(mWidth * across - picture.getWidth() / 2, mHeight * down, picture);
    }

    private function written(dc as Graphics.Dc, font as Graphics.FontDefinition, words as String, colour as Number) as Graphics.BufferedBitmap {
        var picture = Graphics.createBufferedBitmap({:width => dc.getTextWidthInPixels(words, font) + 4, :height => dc.getFontHeight(font) + 4, :alphaBlending => Graphics.ALPHA_BLENDING_FULL}).get() as Graphics.BufferedBitmap;
        var on = picture.getDc();
        on.setColor(DARK, Graphics.COLOR_TRANSPARENT);
        on.drawText(3, 3, font, words, Graphics.TEXT_JUSTIFY_LEFT);
        on.drawText(1, 1, font, words, Graphics.TEXT_JUSTIFY_LEFT);
        on.setColor(colour, Graphics.COLOR_TRANSPARENT);
        on.drawText(2, 2, font, words, Graphics.TEXT_JUSTIFY_LEFT);
        return picture;
    }

    function forget() as Void {
        mPointer = null;
        mUnits = null;
        mGauges = [] as Array<Graphics.BufferedBitmap>;
        mWords = {} as Dictionary<String, Graphics.BufferedBitmap>;
        mGlyphs = [] as Array<Graphics.BufferedBitmap>;
    }
}
