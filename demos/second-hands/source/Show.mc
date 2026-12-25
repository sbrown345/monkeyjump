import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

const RING_Y = 345;
const LANE_X = 86;
const VANISH_Y = 92;
const FLASH_MS = 200;
const LANE_MS = 170;
const SPARK_MS = 420;
const KICK_MS = 160;

// The light show. The beams and lane lights are pictures added to what is already on the screen, which only
// drawBitmap does on this watch, and only at the picture's own size.
class Show {
    private var mBeams as Array<Graphics.BufferedBitmap>;
    private var mLanes as Array<Graphics.BufferedBitmap>;
    private var mSparkAt as Number = -9999;
    private var mSparkX as Number = 0;
    private var mSparkY as Number = 0;
    private var mSparkColor as Number = 0;
    private var mKickAt as Number = -9999;
    private var mU as Float;

    function initialize(u as Float) {
        mU = u;
        mBeams = [Pictures.copy(Rez.Drawables.BeamTeal), Pictures.copy(Rez.Drawables.BeamCoral)] as Array<Graphics.BufferedBitmap>;
        mLanes = [Pictures.copy(Rez.Drawables.LaneLeft), Pictures.copy(Rez.Drawables.LaneMiddle), Pictures.copy(Rez.Drawables.LaneRight)] as Array<Graphics.BufferedBitmap>;
    }

    function sparks(t as Number, x as Number, y as Number, color as Number) as Void {
        mSparkAt = t; mSparkX = x; mSparkY = y; mSparkColor = color;
    }

    function kick(t as Number) as Void { mKickAt = t; }

    // How far the stage jumps on a strum.
    function shove(t as Number) as Number {
        var age = t - mKickAt;
        return age < 0 || age >= KICK_MS ? 0 : (age / 40 % 2 == 0 ? 5 : -4) * (KICK_MS - age) / KICK_MS;
    }

    // The beams swing across the stage every eight beats.
    function beams(dc as Graphics.Dc, count as Number, beat as Float) as Void {
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        for (var i = 0; i < count; i++) {
            var swing = Math.sin(beat * 0.785 + i * 2.1), beam = mBeams[i];
            dc.drawBitmap(((233 + swing * 125) * mU).toNumber() - beam.getWidth() / 2, 0, beam);
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    function lanes(dc as Graphics.Dc, t as Number, flashAt as Array<Number>) as Void {
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        for (var lane = 0; lane < 3; lane++) {
            if (t - flashAt[lane] < LANE_MS) {
                var light = mLanes[lane];
                dc.drawBitmap(([116, 194, 257] as Array<Number>)[lane] * mU, 178 * mU, light);
            }
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    // At four times the lights run down both rails with the beat.
    function rails(dc as Graphics.Dc, cx as Number, phase as Float) as Void {
        var u = mU;
        for (var k = 0; k < 4; k++) {
            var a = 0.34 + (k + phase) * 0.3, b = a + 0.14;
            dc.setColor(k % 2 == 0 ? TEAL : BONE, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth((3 + 6 * a).toNumber());
            var y1 = (VANISH_Y + 253 * a) * u, y2 = (VANISH_Y + 253 * b) * u;
            dc.drawLine(cx - 131 * a * u, y1, cx - 131 * b * u, y2);
            dc.drawLine(cx + 131 * a * u, y1, cx + 131 * b * u, y2);
        }
    }

    function drawSparks(dc as Graphics.Dc, t as Number) as Void {
        var age = t - mSparkAt;
        if (age < 0 || age >= SPARK_MS) { return; }
        var s = age / 1000.0, u = mU, size = (7 - 5 * age / SPARK_MS) * u;
        dc.setColor(mSparkColor, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < 9; i++) {
            if (i == 5) { dc.setColor(BONE, Graphics.COLOR_TRANSPARENT); }
            var vx = (i * 73 % 9 - 4) * 62, vy = -190 - i * 47 % 5 * 48;
            dc.fillRectangle((mSparkX + vx * s) * u, (mSparkY + (vy + 640 * s) * s) * u, size, size);
        }
    }

    // Paper falling on the gig at midnight.
    function confetti(dc as Graphics.Dc, t as Number) as Void {
        var u = mU, colors = [TEAL, AMBER, CORAL] as Array<Number>;
        for (var c = 0; c < 3; c++) {
            dc.setColor(colors[c], Graphics.COLOR_TRANSPARENT);
            for (var i = c; i < 9; i += 3) {
                var y = (t / (14 + i % 4 * 4) + i * 61) % 178, x = 70 + i * 131 % 326 + 9 * Math.sin((t + i * 400) / 330.0);
                dc.fillRectangle(x * u, y * u, 6 * u, (2 + (t / 90 + i) % 3 * 2) * u);
            }
        }
    }
}

module Pictures {
    // Drawing a bitmap from a buffer costs a fraction of drawing it from the app's resources.
    function copy(id as ResourceId) as Graphics.BufferedBitmap {
        var picture = WatchUi.loadResource(id) as WatchUi.BitmapResource;
        var buffer = Graphics.createBufferedBitmap({:width => picture.getWidth(), :height => picture.getHeight(), :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        buffer.getDc().drawBitmap(0, 0, picture);
        return buffer;
    }
}
