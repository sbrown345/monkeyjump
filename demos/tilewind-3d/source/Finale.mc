import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const FIREWORK_HOUR = 3;
const RING_MS = 2200;
const FIREWORKS_MS = 14000;
const TITLE_MS = 2500;
const SHELL_EVERY_MS = 520;
const SHELL_RISE_MS = 450;
const SHELL_BURST_MS = 1250;
const SHELL_SPARKS = 18;
// How long a spark's trail is, of the time it glows.
const SHELL_TRAIL = 0.16;
const SHELL_WIDE = 78.0;
const SHELL_INNER = 0.58;
const SHELL_FALL = 44.0;
// Radians to either side of where the camera looks that a shell can go up, and pixels above the horizon.
const SHELL_ASIDE = 0.55;
const SHELL_LOWEST = 55;
const SHELL_HIGHEST = 150;
const SHELL_COLOURS = [0xFFD75A, 0xFF6E8C, 0x7AD8FF, 0x9CF08A, 0xE0A0FF, 0xFFA552] as Array<Number>;

class Shell {
    var way as Float;
    var high as Number;
    var colour as Number;
    var ms as Number = 0;
    var turnSin as Float;
    var turnCos as Float;

    function initialize(heading as Float) {
        way = (heading + (Math.rand() % 1000 / 500.0 - 1) * SHELL_ASIDE).toFloat();
        high = SHELL_LOWEST + Math.rand() % (SHELL_HIGHEST - SHELL_LOWEST);
        colour = SHELL_COLOURS[Math.rand() % SHELL_COLOURS.size()];
        var turn = Math.rand() % 100 / 100.0;
        turnSin = Math.sin(turn).toFloat();
        turnCos = Math.cos(turn).toFloat();
    }
}

// What the last star sets off: all of them fly round Pip, night falls, and fireworks go up over the town.
class Finale {
    // True once it has been set off, and for good: one star then stays with Pip.
    var won as Boolean;
    private var mRing as Boolean = false;
    private var mWaiting as Boolean = false;
    private var mMs as Number = 0;
    private var mNext as Number = 0;
    private var mShells as Array<Shell> = [] as Array<Shell>;
    private var mSparkX as Array<Float> = [] as Array<Float>;
    private var mSparkY as Array<Float> = [] as Array<Float>;
    private var mTime as String = "";

    function initialize(already as Boolean) {
        won = already;
        for (var i = 0; i < SHELL_SPARKS; i++) {
            mSparkX.add(Math.sin(i * FULL_TURN / SHELL_SPARKS).toFloat());
            mSparkY.add(Math.cos(i * FULL_TURN / SHELL_SPARKS).toFloat());
        }
    }

    function start(played as Number) as Void {
        won = true;
        mRing = true;
        mWaiting = true;
        mMs = 0;
        mTime = "IN " + played / 60000 + ":" + (played / 1000 % 60).format("%02d");
        if (Attention has :vibrate) {
            Attention.vibrate([
                new Attention.VibeProfile(50, 120), new Attention.VibeProfile(0, 90),
                new Attention.VibeProfile(70, 120), new Attention.VibeProfile(0, 90),
                new Attention.VibeProfile(100, 420)
            ] as Array<Attention.VibeProfile>);
        }
    }

    // Until the curtain has brought the night.
    function wantsNight() as Boolean {
        return mWaiting && mMs > RING_MS;
    }

    function title() as String? {
        return !mRing ? null : mMs / TITLE_MS % 2 == 0 ? "ALL " + STARS.size() + " STARS!" : mTime;
    }

    // How many stars fly round Pip.
    function ring() as Number {
        return mRing ? STARS.size() : 0;
    }

    // From 0 to 1 while the ring opens, and back again at the end.
    function open() as Float {
        var left = mWaiting ? RING_MS : FIREWORKS_MS - mMs;
        var part = (mWaiting && mMs < left ? mMs : left) / 900.0;
        return part > 1 ? 1.0 : part < 0 ? 0.0 : part;
    }

    function advance(ms as Number, heading as Float, hour as Number) as Void {
        if (!mRing) { return; }
        mMs += ms;
        if (mWaiting) {
            if (hour != FIREWORK_HOUR) { return; }
            if (mMs < RING_MS) { return; }
            mWaiting = false;
            mMs = 0;
            mNext = 0;
        }
        for (var i = mShells.size() - 1; i >= 0; i--) {
            mShells[i].ms += ms;
            if (mShells[i].ms >= SHELL_RISE_MS + SHELL_BURST_MS) { mShells.remove(mShells[i]); }
        }
        if (mMs >= mNext && mMs < FIREWORKS_MS - SHELL_RISE_MS - SHELL_BURST_MS) {
            mShells.add(new Shell(heading));
            mNext = mMs + SHELL_EVERY_MS / 2 + Math.rand() % SHELL_EVERY_MS;
        }
        if (mMs >= FIREWORKS_MS) { mRing = false; }
    }

    // Behind the town, so that they come up from between the roofs.
    function draw(dc as Graphics.Dc, eye as Eye) as Void {
        var middle = dc.getWidth() / 2;
        for (var i = 0; i < mShells.size(); i++) {
            var shell = mShells[i];
            var off = shell.way - eye.heading;
            off -= Math.round(off / FULL_TURN) * FULL_TURN;
            var x = middle + off * FOCAL;
            if (x < -SHELL_WIDE || x > middle * 2 + SHELL_WIDE) { continue; }
            var top = eye.horizon - shell.high * eye.horizon / HORIZON;
            if (shell.ms < SHELL_RISE_MS) {
                var up = shell.ms.toFloat() / SHELL_RISE_MS;
                up = 1 - (1 - up) * (1 - up);
                var y = eye.horizon + (top - eye.horizon) * up;
                dc.setPenWidth(3);
                dc.setColor(0xFFF2C8, Graphics.COLOR_TRANSPARENT);
                dc.drawLine(x, y, x, y + 14 * (1.2 - up));
                continue;
            }
            burst(dc, shell, x, top);
        }
    }

    // Each spark is drawn as the way it came in the last moment, so that it bends as it falls.
    private function burst(dc as Graphics.Dc, shell as Shell, x as Numeric, y as Numeric) as Void {
        var u = (shell.ms - SHELL_RISE_MS).toFloat() / SHELL_BURST_MS;
        var before = u > SHELL_TRAIL ? u - SHELL_TRAIL : 0.0;
        var wide = SHELL_WIDE * (1 - (1 - u) * (1 - u) * (1 - u));
        var wideBefore = SHELL_WIDE * (1 - (1 - before) * (1 - before) * (1 - before));
        var down = y + SHELL_FALL * u * u;
        var downBefore = y + SHELL_FALL * before * before;
        if (u < 0.12) {
            dc.setColor(0xFFFFFF, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(x, y, 20 * (1 - u * 5));
        }
        var colour = u < 0.65 ? shell.colour : shell.colour >> 1 & 0x7F7F7F;
        dc.setPenWidth(u < 0.5 ? 4 : 2);
        var size = 3.5 * (1 - u) + 1;
        var turnSin = shell.turnSin;
        var turnCos = shell.turnCos;
        var sparkX = mSparkX;
        var sparkY = mSparkY;
        dc.setColor(colour, Graphics.COLOR_TRANSPARENT);
        for (var k = 0; k < SHELL_SPARKS; k += 2) {
            var dx = sparkX[k] * turnCos + sparkY[k] * turnSin;
            var dy = sparkY[k] * turnCos - sparkX[k] * turnSin;
            var endX = x + dx * wide;
            var endY = down + dy * wide;
            dc.drawLine(x + dx * wideBefore, downBefore + dy * wideBefore, endX, endY);
            dc.fillCircle(endX, endY, size);
        }
        // The others fly less far.
        wide *= SHELL_INNER;
        dc.setColor(0xFFF0C8, Graphics.COLOR_TRANSPARENT);
        for (var k = 1; k < SHELL_SPARKS; k += 2) {
            dc.fillCircle(x + (sparkX[k] * turnCos + sparkY[k] * turnSin) * wide, down + (sparkY[k] * turnCos - sparkX[k] * turnSin) * wide, size);
        }
    }
}
