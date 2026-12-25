import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const CITY_KINDS = 7;
const CITY_STEPS = 16;
const PARK = 5;
const ROAD = 6;
const CITY_ZOOM = 1.8;
const CITY_REACH = 6;
const BLOCK_UNIT = 48.0;
const TILT_DOWN = 0.5736;
const QUARTER = 1.5707963;
const PLAN = 12;

// Every block is a picture from the same slanted camera. The street, the traffic and the windows move by palette alone.
class City extends Curio {
    private var mBlocks as Array<Array<Graphics.BufferedBitmap>>;
    private var mLight as Array<Array<Number>>;
    private var mPlan as Array<Number> = new Array<Number>[PLAN * PLAN];
    private var mTurn as Float = 0.6;
    private var mX as Float = 0.0;
    private var mY as Float = 0.0;
    private var mDark as Boolean = true;

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mLight = Kit.tables(Rez.JsonData.BlockTables);
        var ids = [Baked.block0(), Baked.block1(), Baked.block2(), Baked.block3(), Baked.block4(), Baked.block5(), Baked.block6()] as Array<Array<ResourceId>>;
        mBlocks = new Array<Array<Graphics.BufferedBitmap>>[CITY_KINDS];
        for (var k = 0; k < CITY_KINDS; k++) {
            var turns = new Array<Graphics.BufferedBitmap>[CITY_STEPS];
            for (var s = 0; s < CITY_STEPS; s++) { turns[s] = Kit.numbered(ids[k][s], mLight[0]); }
            mBlocks[k] = turns;
        }
        for (var i = 0; i < PLAN * PLAN; i++) { mPlan[i] = kind(i % PLAN, i / PLAN); }
    }

    function press() as Void { mDark = !mDark; }

    function update(dt as Float) as Void {
        mTurn += dt * 0.16;
        mX = (Math.sin(time * 0.11) * 9).toFloat();
        mY += dt * 0.35;
    }

    private function kind(x as Number, y as Number) as Number {
        if (x % 3 == 0 || y % 3 == 0) { return ROAD; }
        var n = (x * 37 + y * 91 + x * y * 13) & 0x7FFFFFFF;
        n = n % 13;
        return n < 1 ? PARK : n % 5;
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.setColor(mDark ? 0x05070F : 0x24262C, mDark ? 0x05070F : 0x24262C);
        dc.clear();
        var turns = Math.floor(mTurn / QUARTER * CITY_STEPS + 0.5).toNumber();
        var step = turns % CITY_STEPS;
        var angle = turns * QUARTER / CITY_STEPS;
        var table = mLight[(mDark ? 8 : 0) + (time * 7).toNumber() % 8];
        for (var k = 0; k < CITY_KINDS; k++) { mBlocks[k][step].setPalette(table); }
        var zoom = CITY_ZOOM;
        var unit = BLOCK_UNIT * zoom;
        var c = Math.cos(angle).toFloat() * unit;
        var s = Math.sin(angle).toFloat() * unit;
        var wide = (72 * zoom).toNumber() + 1;
        var left = w / 2 - 36 * zoom;
        var middle = w / 2;
        var foot = h * 0.56;
        var now = new Array<Graphics.BufferedBitmap>[CITY_KINDS];
        var highs = new Array<Number>[CITY_KINDS];
        var lifts = new Array<Number>[CITY_KINDS];
        for (var k = 0; k < CITY_KINDS; k++) {
            now[k] = mBlocks[k][step];
            highs[k] = (now[k].getHeight() * zoom).toNumber() + 1;
            // The picture is aimed at a point above the ground, so the block's own spot is lower down in it.
            lifts[k] = ((now[k].getHeight() - 56 + 0.62 * 0.8192 * BLOCK_UNIT) * zoom).toNumber();
        }
        var plan = mPlan;
        var cx = Math.floor(mX).toNumber();
        var cy = Math.floor(mY).toNumber();
        // Far blocks first: walk the grid along whichever axes run towards the camera at this angle.
        var ys = c > 0 ? 1 : -1;
        var xs = s > 0 ? 1 : -1;
        var acrossStep = -xs * c;
        var downStep = xs * s * TILT_DOWN;
        var edge = middle + wide / 2;
        var shallow = h + 24 * zoom;
        var lowest = h + 62 * zoom;
        for (var j = CITY_REACH; j >= -CITY_REACH; j--) {
            var gy = cy + j * ys;
            var oy = gy - mY;
            var ox = cx + CITY_REACH * xs - mX;
            var x = ox * c - oy * s;
            var y = foot - (ox * s + oy * c) * TILT_DOWN;
            var street = (gy % PLAN + PLAN) % PLAN * PLAN;
            var gx = ((cx + CITY_REACH * xs) % PLAN + PLAN) % PLAN;
            for (var i = -CITY_REACH; i <= CITY_REACH; i++) {
                var k = plan[street + gx];
                if (x > -edge && x < edge && y > 0 && y < lowest && (y < shallow || k < PARK)) {
                    dc.drawScaledBitmap((left + x).toNumber(), y.toNumber() - lifts[k], wide, highs[k], now[k]);
                }
                x += acrossStep;
                y += downStep;
                gx -= xs;
                if (gx < 0) { gx = PLAN - 1; } else if (gx == PLAN) { gx = 0; }
            }
        }
    }
}

const HOUSES = 12;
const STREET_HALF = 2.0;
const HOUSE_GAP = 1.25;
const LAMPS = 5;

// Each house is the nearest of sixteen views of it, and the wet road is the same pictures upside down.
class Drive extends Curio {
    private var mHouses as Array<Array<Graphics.BufferedBitmap>>;
    private var mStreak as Graphics.BufferedBitmap;
    private var mGlow as Graphics.BufferedBitmap;
    private var mRain as Graphics.BufferedBitmap;
    private var mSky as Graphics.BufferedBitmap;
    private var mRainLight as Array<Array<Number>>;
    private var mLook as Looks = Kit.looks();
    private var mAt as Float = 0.0;
    private var mLane as Float = 0.6;
    private var mWant as Float = 0.6;
    private var mWet as Boolean = true;

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mHouses = [
            Kit.cutouts(Baked.house0(), Graphics.ALPHA_BLENDING_PARTIAL), Kit.cutouts(Baked.house1(), Graphics.ALPHA_BLENDING_PARTIAL),
            Kit.cutouts(Baked.house2(), Graphics.ALPHA_BLENDING_PARTIAL), Kit.cutouts(Baked.house3(), Graphics.ALPHA_BLENDING_PARTIAL)
        ];
        mSky = Kit.solid(Rez.Drawables.Dusk);
        mStreak = Kit.cutout(Rez.Drawables.Streak, Graphics.ALPHA_BLENDING_FULL);
        mGlow = Kit.cutout(Rez.Drawables.Glow, Graphics.ALPHA_BLENDING_FULL);
        mRainLight = Kit.tables(Rez.JsonData.RainTables);
        mRain = Kit.numbered(Rez.Drawables.Rain, mRainLight[0]);
    }

    function press() as Void { mWet = !mWet; }

    function tap(x as Number, y as Number) as Void { mWant = x < w / 2 ? -0.6 : 0.6; }

    function update(dt as Float) as Void {
        mAt += dt * 3.2;
        mLane += (mWant - mLane) * dt * 2;
    }

    function draw(dc as Graphics.Dc) as Void {
        var horizon = h * 0.46;
        var middle = w / 2;
        var focal = w * 0.62;
        Kit.put(dc, mSky, mLook, 0.0, 0.0, w.toFloat(), horizon, 0x48488C);
        dc.setFill(0xFF141828);
        dc.fillRectangle(0, horizon.toNumber(), w, h);
        road(dc, horizon, focal);
        var first = (mAt / HOUSE_GAP).toNumber();
        var part = mAt - first * HOUSE_GAP;
        for (var i = HOUSES / 2; i >= 1; i--) {
            var away = i * HOUSE_GAP - part + 0.4;
            var unit = focal / away;
            var n = first + i;
            var tint = Kit.mix(0xFFFFFF, 0x202848, (away - 2.5) / 9);
            for (var side = -1; side <= 1; side += 2) {
                var off = side * STREET_HALF - mLane;
                var x = middle + off * unit;
                var size = unit * 2.3;
                if (x + size / 2 < 0 || x - size / 2 > w) { continue; }
                var turn = Kit.wrap(-Math.atan2(off, away).toFloat() / QUARTER * CITY_STEPS + 0.5, CITY_STEPS.toFloat()).toNumber();
                var house = mHouses[(n * 5 + side + 1) % 4][turn];
                var foot = horizon + unit * 0.55;
                var high = size * house.getHeight() / house.getWidth();
                var low = foot + size * 0.2;
                if (mWet && away < 6) { Kit.put(dc, house, mLook, x - size / 2, low - size * 0.22 + high * 0.65, size, -high * 0.65, Kit.mix(tint, 0x101830, 0.55)); }
                Kit.put(dc, house, mLook, x - size / 2, low - high, size, high, tint);
            }
        }
        lamps(dc, horizon, focal);
        car(dc, horizon, focal);
        if (mWet) {
            mRain.setPalette(mRainLight[(time * 30).toNumber() % mRainLight.size()]);
            dc.drawScaledBitmap(0, 0, w, h, mRain);
        }
    }

    private function road(dc as Graphics.Dc, horizon as Float, focal as Float) as Void {
        var middle = w / 2;
        var far = focal / 14;
        var near = focal / 0.65;
        dc.setAntiAlias(true);
        dc.setFill(0xFF1E2234);
        dc.fillPolygon([[middle + (-1.3 - mLane) * far, horizon + far * 0.55], [middle + (1.3 - mLane) * far, horizon + far * 0.55],
            [middle + (1.3 - mLane) * near, horizon + near * 0.55], [middle + (-1.3 - mLane) * near, horizon + near * 0.55]]);
        var part = Kit.wrap(mAt, 1.6);
        dc.setFill(0xFF9A9080);
        for (var i = 5; i >= 0; i--) {
            var away = i * 1.6 - part + 1.4;
            if (away < 0.7) { continue; }
            var a = focal / (away + 0.7);
            var b = focal / away;
            dc.fillPolygon([[middle - (mLane + 0.03) * a, horizon + a * 0.55], [middle - (mLane - 0.03) * a, horizon + a * 0.55],
                [middle - (mLane - 0.03) * b, horizon + b * 0.55], [middle - (mLane + 0.03) * b, horizon + b * 0.55]]);
        }
        dc.setAntiAlias(false);
    }

    private function lamps(dc as Graphics.Dc, horizon as Float, focal as Float) as Void {
        var middle = w / 2;
        var part = Kit.wrap(mAt, 2.4);
        for (var i = LAMPS; i >= 1; i--) {
            var away = i * 2.4 - part + 0.3;
            var unit = focal / away;
            var fade = Kit.mix(0xFFC070, 0x40281C, (away - 3) / 12);
            var foot = horizon + unit * 0.55;
            for (var side = -1; side <= 1; side += 2) {
                var x = middle + (side * 1.45 - mLane) * unit;
                if (x < -40 || x > w + 40) { continue; }
                var y = foot - unit * 1.15;
                dc.setFill(0xFF05060A);
                dc.fillRectangle((x - unit * 0.02).toNumber(), y.toNumber(), (unit * 0.04).toNumber() + 1, (foot - y).toNumber());
                var size = unit * 0.75;
                Kit.put(dc, mGlow, mLook, x - size / 2, y - size / 2, size, size, fade);
                if (mWet) { Kit.put(dc, mStreak, mLook, x - unit * 0.12, foot, unit * 0.24, unit * 1.0, fade); }
            }
        }
    }

    // Another car ahead, which is only its lights.
    private function car(dc as Graphics.Dc, horizon as Float, focal as Float) as Void {
        var away = 3.4 + Math.sin(time * 0.5).toFloat() * 1.1;
        var unit = focal / away;
        var foot = horizon + unit * 0.5;
        var x = w / 2 + (0.6 - mLane) * unit;
        dc.setFill(0xFF07080E);
        dc.fillRoundedRectangle((x - unit * 0.32).toNumber(), (foot - unit * 0.36).toNumber(), (unit * 0.64).toNumber(), (unit * 0.34).toNumber(), 8);
        for (var side = -1; side <= 1; side += 2) {
            var at = x + side * unit * 0.24;
            var size = unit * 0.36;
            Kit.put(dc, mGlow, mLook, at - size / 2, foot - unit * 0.2 - size / 2, size, size, 0xFF3020);
            if (mWet) { Kit.put(dc, mStreak, mLook, at - unit * 0.07, foot, unit * 0.14, unit * 0.8, 0xE02818); }
        }
    }
}
