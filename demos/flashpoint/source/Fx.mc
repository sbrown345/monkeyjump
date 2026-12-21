import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const MAX_BOOMS = 9;
const MAX_SMOKE = 12;
const MAX_SPARKS = 14;
const MAX_GIBS = 9;
const BOOM_FRAMES = 10;
const BOOM_FRAME_MS = 52;
const SMOKE_FRAMES = 6;
const SMOKE_FRAME_MS = 125;
const SPARK_MS = 420;
const GLOW_HALF = [120, 100, 80, 56, 36];
const TURNS = 16;

// Explosions, smoke, sparks and scrap. Nothing here is stepped: each piece keeps where, how fast and
// when it was launched, packed into three Numbers, and draw works out where it is now. A frame then
// reads each piece three times and writes nothing.
//   place: x << 12 | y, in level pixels. speed: (vx + 1024) << 11 | (vy + 1024), in pixels a second.
//   A big boom's place has bit 30 set.
class Fx {
    private var mArt as Art;
    private var mStage as Stage;
    private var mSeed as Number = 90210;
    private var mNow as Number = 0;

    private var mBooms as Number = 0;
    private var mBoomPlace as Array<Number> = new Array<Number>[MAX_BOOMS];
    private var mBoomBorn as Array<Number> = new Array<Number>[MAX_BOOMS];

    private var mSmokes as Number = 0;
    private var mSmokePlace as Array<Number> = new Array<Number>[MAX_SMOKE];
    private var mSmokeSpeed as Array<Number> = new Array<Number>[MAX_SMOKE];
    private var mSmokeBorn as Array<Number> = new Array<Number>[MAX_SMOKE];

    private var mSparks as Number = 0;
    private var mSparkPlace as Array<Number> = new Array<Number>[MAX_SPARKS];
    private var mSparkSpeed as Array<Number> = new Array<Number>[MAX_SPARKS];
    private var mSparkBorn as Array<Number> = new Array<Number>[MAX_SPARKS];

    private var mGibs as Number = 0;
    private var mGibPlace as Array<Number> = new Array<Number>[MAX_GIBS];
    private var mGibSpeed as Array<Number> = new Array<Number>[MAX_GIBS];
    private var mGibBorn as Array<Number> = new Array<Number>[MAX_GIBS];
    private var mTurns as Array<{:transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode}> = [];

    private const GLARE_BY_FRAME = [190, 256, 256, 235, 205, 160, 110, 60, 0, 0, 0];

    function initialize(art as Art, stage as Stage) {
        mArt = art;
        mStage = stage;
        var c = GIB_SIZE / 2.0;
        for (var i = 0; i < TURNS; i++) {
            var a = i * Math.PI * 2 / TURNS;
            var cos = Math.cos(a).toFloat();
            var sin = Math.sin(a).toFloat();
            var turn = new Graphics.AffineTransform();
            turn.setMatrix([cos, -sin, c - c * cos + c * sin, sin, cos, c - c * sin - c * cos]);
            mTurns.add({:transform => turn, :filterMode => Graphics.FILTER_MODE_POINT});
        }
    }

    function census() as String {
        return "booms=" + mBooms + " smoke=" + mSmokes + " sparks=" + mSparks + " gibs=" + mGibs;
    }

    function clear() as Void {
        mBooms = 0;
        mSmokes = 0;
        mSparks = 0;
        mGibs = 0;
    }

    function tick(ms as Number) as Void {
        mNow += ms;
    }

    function random() as Number {
        mSeed = (mSeed * 1103515245 + 12345) & 0x7FFFFFFF;
        return (mSeed >> 16) & 255;
    }

    function boom(x as Number, y as Number, big as Boolean) as Void {
        if (x < 0 || y < 0) { return; }
        if (mBooms < MAX_BOOMS) {
            mBoomPlace[mBooms] = x << 12 | y | (big ? 1 << 30 : 0);
            mBoomBorn[mBooms] = mNow;
            mBooms++;
        }
        spray(x, y, big ? 6 : 3);
        for (var k = big ? 2 : 1; k > 0; k--) { puff(x + (random() >> 2) - 32, y - (random() >> 3), (random() >> 2) - 32, -30 - (random() >> 2)); }
        if (big) { scrap(x, y, 2); }
    }

    function puff(x as Number, y as Number, vx as Number, vy as Number) as Void {
        if (mSmokes >= MAX_SMOKE || x < 0 || y < 0) { return; }
        mSmokePlace[mSmokes] = x << 12 | y;
        mSmokeSpeed[mSmokes] = (vx + 1024) << 11 | (vy + 1024);
        mSmokeBorn[mSmokes] = mNow;
        mSmokes++;
    }

    function spray(x as Number, y as Number, count as Number) as Void {
        if (x < 0 || y < 0) { return; }
        for (; count > 0 && mSparks < MAX_SPARKS; count--) {
            mSparkPlace[mSparks] = x << 12 | y;
            mSparkSpeed[mSparks] = ((random() - 128) * 3 + 1024) << 11 | (944 - random() * 3 / 2);
            mSparkBorn[mSparks] = mNow;
            mSparks++;
        }
    }

    function scrap(x as Number, y as Number, count as Number) as Void {
        if (x < 0 || y < 0) { return; }
        for (; count > 0 && mGibs < MAX_GIBS; count--) {
            mGibPlace[mGibs] = x << 12 | y;
            mGibSpeed[mGibs] = ((random() - 128) * 2 + 1024) << 11 | (804 - random() * 3 / 2);
            mGibBorn[mGibs] = mNow;
            mGibs++;
        }
    }

    // Only the newest explosions light the level: older ones are dimmer and usually overlap them.
    function light(stage as Stage) as Void {
        var first = mBooms - 3;
        for (var i = mBooms - 1; i >= 0 && i >= first; i--) {
            var step = (mNow - mBoomBorn[i]) / BOOM_FRAME_MS;
            if (step >= BOOM_FRAMES) { continue; }
            var power = GLARE_BY_FRAME[step];
            var place = mBoomPlace[i];
            if (place >> 30 == 0) { power = power * 5 >> 3; }
            if (power > 40) { stage.light(place >> 12 & 0xFFFF, place & 0xFFF, power); }
        }
    }

    function draw(dc as Graphics.Dc, cam as Number, shake as Number) as Void {
        if (mGibs > 0) { drawGibs(dc, cam, shake); }
        if (mSmokes > 0) { drawSmoke(dc, cam, shake); }
        if (mBooms > 0) { drawBooms(dc, cam, shake); }
        if (mSparks > 0) { drawSparks(dc, cam, shake); }
    }

    private function drawGibs(dc as Graphics.Dc, cam as Number, shake as Number) as Void {
        var now = mNow;
        var places = mGibPlace;
        var speeds = mGibSpeed;
        var born = mGibBorn;
        var pieces = mArt.gibs;
        var turns = mTurns;
        for (var i = mGibs - 1; i >= 0; i--) {
            var age = now - born[i];
            var place = places[i];
            var speed = speeds[i];
            var vx = (speed >> 11) - 1024;
            var y = (place & 0xFFF) + (((speed & 2047) - 1024 + age / 2) * age >> 10);
            if (y > SCREEN_W) {
                mGibs--;
                places[i] = places[mGibs];
                speeds[i] = speeds[mGibs];
                born[i] = born[mGibs];
                continue;
            }
            dc.drawBitmap2((place >> 12) + (vx * age >> 10) - cam - GIB_SIZE / 2, y + shake - GIB_SIZE / 2, pieces[i & 7],
                turns[(vx < 0 ? -age : age) / 45 & (TURNS - 1)]);
        }
    }

    private function drawSmoke(dc as Graphics.Dc, cam as Number, shake as Number) as Void {
        var now = mNow;
        var places = mSmokePlace;
        var speeds = mSmokeSpeed;
        var born = mSmokeBorn;
        var side = mStage.side;
        var smoke = mArt.smoke;
        var xs = smoke.x;
        var ys = smoke.y;
        var buffers = smoke.buffers;
        for (var i = mSmokes - 1; i >= 0; i--) {
            var age = now - born[i];
            var place = places[i];
            var speed = speeds[i];
            var frame = age / SMOKE_FRAME_MS;
            var x = (place >> 12) + (((speed >> 11) - 1024) * age >> 10) - cam;
            if (frame >= SMOKE_FRAMES || x < -40 || x > SCREEN_W + 40) {
                mSmokes--;
                places[i] = places[mSmokes];
                speeds[i] = speeds[mSmokes];
                born[i] = born[mSmokes];
                continue;
            }
            var from = side[(x + SIDE_SPAN) >> 5];
            var way = age < 200 ? SMOKE_BELOW : from == LIT_NONE ? SMOKE_NIGHT : from <= LIT_LEFT ? SMOKE_LEFT : SMOKE_RIGHT;
            dc.drawBitmap(x + xs[frame], (place & 0xFFF) + (((speed & 2047) - 1024) * age >> 10) + shake + ys[frame], buffers[frame * SMOKE_WAYS + way]);
        }
    }

    private function drawBooms(dc as Graphics.Dc, cam as Number, shake as Number) as Void {
        var now = mNow;
        var places = mBoomPlace;
        var born = mBoomBorn;
        var boom = mArt.boom;
        // Oldest first, so the brightest is on top. The list stays in order: the oldest leaves from the front.
        while (mBooms > 0 && now - born[0] >= BOOM_FRAMES * BOOM_FRAME_MS) {
            mBooms--;
            for (var i = 0; i < mBooms; i++) {
                places[i] = places[i + 1];
                born[i] = born[i + 1];
            }
        }
        for (var i = 0; i < mBooms; i++) {
            var place = places[i];
            var x = (place >> 12 & 0xFFFF) - cam;
            if (x < -90 || x > SCREEN_W + 90) { continue; }
            var frame = (now - born[i]) / BOOM_FRAME_MS + (place >> 30 == 0 ? BOOM_FRAMES : 0);
            dc.drawBitmap(x + boom.x[frame], (place & 0xFFF) + shake + boom.y[frame], boom.buffers[frame]);
        }
        var glows = mArt.glows;
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        for (var i = mBooms - 1; i >= 0 && i >= mBooms - 3; i--) {
            var place = places[i];
            var glow = (now - born[i]) / 95 + (place >> 30 == 0 ? 2 : 0);
            if (glow > 3) { continue; }
            var half = GLOW_HALF[glow];
            dc.drawBitmap((place >> 12 & 0xFFFF) - cam - half, (place & 0xFFF) + shake - half, glows[glow]);
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    private function drawSparks(dc as Graphics.Dc, cam as Number, shake as Number) as Void {
        var now = mNow;
        var places = mSparkPlace;
        var speeds = mSparkSpeed;
        var born = mSparkBorn;
        var colour = -1;
        for (var i = mSparks - 1; i >= 0; i--) {
            var age = now - born[i];
            if (age > SPARK_MS) {
                mSparks--;
                places[i] = places[mSparks];
                speeds[i] = speeds[mSparks];
                born[i] = born[mSparks];
                continue;
            }
            var place = places[i];
            var speed = speeds[i];
            var want = age < 150 ? 0xFFFFF4C0 : age < 290 ? 0xFFFFA020 : 0xFFC03010;
            if (want != colour) {
                colour = want;
                dc.setFill(want);
            }
            dc.fillRectangle((place >> 12) + (((speed >> 11) - 1024) * age >> 10) - cam, (place & 0xFFF) + (((speed & 2047) - 1024 + age / 2) * age >> 10) + shake, 4, 3);
        }
    }
}
