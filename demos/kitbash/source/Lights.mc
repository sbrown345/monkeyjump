import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;

const LIGHT_REACH = 3.6;
const ROCKET_REACH = 5.5;
const BLAST_REACH = 7.0;
const MUZZLE_POWER = 4.0;
const SHOT_POWER = 1.3;
const BURST_POWER = 2.6;
const ROCKET_POWER = 7.0;
const BLAST_POWER = 11.0;
const SOFT = 0.6;
// Added to the squared distance, and what is then taken away so that no edge shows where a light's reach ends.
const BIG_SOFT = 1.5;
const LAST_LIGHT = 1 / (SOFT + LIGHT_REACH * LIGHT_REACH);
const MOST_LIGHTS = 4;
const AURA_PIXELS = 64;
// Farther out it is too faint to see, and takes the watch as long.
const AURA_SHOWN = 54;
const AURA_LIGHT = 190;
const FLAME_FLICKER_MS = 130;
// Beside a rocket or its explosion, more lights than this can't be told apart.
const MOST_WITH_ROCKET = 2;
// A big light this many squares ahead still gets the largest pool.
const BIG_POOL_TO = 4.5;
const GLOW_RINGS = 14;
// The watch pads each row of a buffer to 32 pixels.
const GLOW_WIDE = [320, 160, 64] as Array<Number>;
const GLOW_TALL = [104, 50, 20] as Array<Number>;

enum { MUZZLE_LIGHT, FIRE_LIGHT, COLD_LIGHT, ROCKET_LIGHT }
const LIGHT_RED = [255, 255, 40, 225] as Array<Number>;
const LIGHT_GREEN = [140, 70, 110, 60] as Array<Number>;
const LIGHT_BLUE = [35, 10, 255, 255] as Array<Number>;
const HALO_WIDE = [128, 96, 64] as Array<Number>;
const FLASH_WIDE = 128;
const FLASH_RINGS = 24;

// A wall is lit in three parts: its flat surfaces, by how squarely the light falls on them, and whatever leans to its left or right end.
const FLAT_SHARE = 0.8;
const FLAT_LEAST = 0.2;
const LEAN_SHARE = 1.7;
const RELIEF_REACH_SQUARED = 3.2;
const CLOSE_SQUARED = 0.6;
enum { UNLIT_WALL, TINTED_WALL, RELIEF_WALL }
const LEAST_LIGHT_SUM = 70;

class Lights {
    var many as Number = 0;
    var reachesAhead as Float = 0.0;
    // How far off a wall may be and still show its relief. A rocket is mostly past the usual limit.
    var reliefTo as Float = RELIEF_TO;
    // The first few, from rockets, which reach farther, fade more softly and light the ceiling too.
    private var mBigs as Number = 0;
    private var mMost as Number = MOST_LIGHTS;
    private var mX as Array<Float> = [] as Array<Float>;
    private var mY as Array<Float> = [] as Array<Float>;
    private var mPower as Array<Float> = [] as Array<Float>;
    private var mColour as Array<Number> = [] as Array<Number>;
    // The floor under each, and whether a ceiling is over it.
    private var mFoot as Array<Float> = new Array<Float>[MOST_LIGHTS];
    private var mRoofed as Array<Boolean> = new Array<Boolean>[MOST_LIGHTS];
    private var mHeadroom as Array<Float> = new Array<Float>[MOST_LIGHTS];
    private var mReach as Array<Float> = new Array<Float>[MOST_LIGHTS];
    private var mLast as Array<Float> = new Array<Float>[MOST_LIGHTS];
    private var mRed as Array<Float> = new Array<Float>[MOST_LIGHTS];
    private var mGreen as Array<Float> = new Array<Float>[MOST_LIGHTS];
    private var mBlue as Array<Float> = new Array<Float>[MOST_LIGHTS];
    // By the side a wall faces, then light: its place along such a wall and out from it.
    private var mAlongs as Array<Array<Float> > = [new Array<Float>[MOST_LIGHTS], new Array<Float>[MOST_LIGHTS], new Array<Float>[MOST_LIGHTS], new Array<Float>[MOST_LIGHTS]] as Array<Array<Float> >;
    private var mOuts as Array<Array<Float> > = [new Array<Float>[MOST_LIGHTS], new Array<Float>[MOST_LIGHTS], new Array<Float>[MOST_LIGHTS], new Array<Float>[MOST_LIGHTS]] as Array<Array<Float> >;
    // The last wall's lights: how far along it, how far out from it, squared, and which.
    private var mNear as Number = 0;
    private var mHalf as Float = 0.5;
    private var mAlong as Array<Float> = new Array<Float>[MOST_LIGHTS];
    private var mOut as Array<Float> = new Array<Float>[MOST_LIGHTS];
    private var mWhich as Array<Number> = new Array<Number>[MOST_LIGHTS];
    var pixels as Number = LIT_PIXELS;
    // Halves that a slice is wider by where a lantern's walls and water already take the time.
    private var mCoarse as Number = 2;
    var flat as Number = 0;
    // For the pictures of what leans left and right, or 0 when no light comes from there.
    var left as Number = 0;
    var right as Number = 0;
    // By colour, then size.
    private var mGlows as Array<Array<Graphics.BufferedBitmap> > = [] as Array<Array<Graphics.BufferedBitmap> >;
    private var mFlash as Graphics.BufferedBitmap;
    private var mAura as Graphics.BufferedBitmap?;
    private var mAuraMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mHalos as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;

    function initialize() {
        for (var c = 0; c < LIGHT_RED.size(); c++) {
            var sizes = [] as Array<Graphics.BufferedBitmap>;
            for (var i = 0; i < GLOW_WIDE.size(); i++) { sizes.add(glow(c, GLOW_WIDE[i], GLOW_TALL[i])); }
            mGlows.add(sizes);
        }
        for (var i = 0; i < HALO_WIDE.size(); i++) { mHalos.add(glow(ROCKET_LIGHT, HALO_WIDE[i], HALO_WIDE[i])); }
        mFlash = Graphics.createBufferedBitmap({:width => FLASH_WIDE, :height => FLASH_WIDE, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        var dc = mFlash.getDc();
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        for (var ring = 1; ring <= FLASH_RINGS; ring++) {
            var part = ring.toFloat() / FLASH_RINGS;
            var red = part < 0.6 ? part / 0.6 : 1.0;
            dc.setColor((255 * red * red).toNumber() << 16 | (240 * part * part).toNumber() << 8 | (200 * part * part * part * part).toNumber(), Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(FLASH_WIDE / 2, FLASH_WIDE / 2, FLASH_WIDE / 2 * (1 + 1.0 / FLASH_RINGS - part));
        }
    }

    private function glow(colour as Number, wide as Number, tall as Number) as Graphics.BufferedBitmap {
        var picture = Graphics.createBufferedBitmap({:width => wide, :height => tall, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        var dc = picture.getDc();
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        for (var ring = 1; ring <= GLOW_RINGS; ring++) {
            var part = ring.toFloat() / GLOW_RINGS;
            var bright = part * part * 0.85;
            dc.setColor(((LIGHT_RED[colour] * bright).toNumber() << 16) | ((LIGHT_GREEN[colour] * bright).toNumber() << 8) | (LIGHT_BLUE[colour] * bright).toNumber(), Graphics.COLOR_TRANSPARENT);
            dc.fillEllipse(wide / 2, tall / 2, wide / 2 * (1.04 - part), tall / 2 * (1.04 - part));
        }
        return picture;
    }

    function kindle() as Void {
        if (mAura == null) { mAura = glow(MUZZLE_LIGHT, AURA_PIXELS, AURA_PIXELS); }
    }

    function gather(world as World) as Void {
        if (many > 0) {
            many = 0;
            mX = [] as Array<Float>;
            mY = [] as Array<Float>;
            mPower = [] as Array<Float>;
            mColour = [] as Array<Number>;
        }
        mBigs = 0;
        mMost = MOST_LIGHTS;
        mCoarse = world.level.cellar ? 3 : 2;
        reachesAhead = 0.0;
        // The player's rockets come first, so that they are never the lights left out.
        var flying = world.flying;
        for (var i = 0; i < flying.size(); i++) { add(flying[i].x, flying[i].y, ROCKET_POWER, ROCKET_LIGHT, ROCKET_REACH, world); }
        var blasts = world.blasts;
        for (var i = 0; i < blasts.size(); i++) {
            var left = 1 - blasts[i].age.toFloat() / BLAST_MS;
            add(blasts[i].x, blasts[i].y, BLAST_POWER * left, left > 0.6 ? MUZZLE_LIGHT : FIRE_LIGHT, BLAST_REACH, world);
        }
        reliefTo = (many > 0 ? FAR_RELIEF_TO : RELIEF_TO) * 2 / mCoarse;
        mBigs = many;
        mMost = many > 0 ? MOST_WITH_ROCKET : MOST_LIGHTS;
        if (world.lightFor > 0 && !world.level.cellar) {
            add(world.x + 0.2 * Math.sin(world.heading).toFloat(), world.y + 0.2 * Math.cos(world.heading).toFloat(), MUZZLE_POWER * world.lightFor / LIGHT_MS, MUZZLE_LIGHT, LIGHT_REACH, world);
        }
        var monsters = world.monsters;
        for (var i = 0, end = monsters.size(); i < end; i++) {
            var m = monsters[i];
            // One thrown by a rocket is lit by the rocket's own explosion.
            if (m.dyingFor >= 0 && m.dyingMs == DYING_MS) { add(m.x, m.y, BURST_POWER * (1 - m.dyingFor.toFloat() / m.dyingMs), FIRE_LIGHT, LIGHT_REACH, world); }
        }
        var shots = world.shots;
        for (var i = 0; i < shots.size(); i++) { add(shots[i].x, shots[i].y, SHOT_POWER, shots[i].cold ? COLD_LIGHT : FIRE_LIGHT, LIGHT_REACH, world); }
    }

    private function add(x as Float, y as Float, power as Float, colour as Number, reach as Float, world as World) as Void {
        if (many >= mMost || (reach == LIGHT_REACH && (x - world.x).abs() + (y - world.y).abs() > 2 * LIGHT_REACH)) { return; }
        mReach[many] = reach;
        mLast[many] = 1 / (BIG_SOFT + reach * reach);
        mX.add(x);
        mY.add(y);
        mPower.add(power);
        mColour.add(colour);
        var level = world.level;
        var foot = level.height(x, y);
        mHeadroom[many] = level.cellar ? level.roof - foot : WALL;
        mFoot[many] = foot;
        mRoofed[many] = level.flat || level.cellar || (level.lay[y.toNumber() * LEVEL_WIDE + x.toNumber()] & LAY_SKY) == 0;
        var ahead = (x - world.x) * Math.sin(world.heading).toFloat() + (y - world.y) * Math.cos(world.heading).toFloat() + reach;
        if (ahead > reachesAhead) { reachesAhead = ahead; }
        mRed[many] = LIGHT_RED[colour] * power;
        mGreen[many] = LIGHT_GREEN[colour] * power;
        mBlue[many] = LIGHT_BLUE[colour] * power;
        mAlongs[0][many] = x;
        mAlongs[1][many] = -x;
        mAlongs[2][many] = -y;
        mAlongs[3][many] = y;
        mOuts[0][many] = -y;
        mOuts[1][many] = y;
        mOuts[2][many] = -x;
        mOuts[3][many] = x;
        many++;
    }

    function on(tint as Number, x as Float, y as Float) as Number {
        var red = tint >> 16;
        var green = tint >> 8 & 255;
        var blue = tint & 255;
        for (var i = 0; i < many; i++) {
            var dx = mX[i] - x;
            var dy = mY[i] - y;
            var gap = dx * dx + dy * dy;
            var much = i < mBigs ? 1 / (BIG_SOFT + gap) - mLast[i] : 1 / (SOFT + gap) - LAST_LIGHT;
            if (much <= 0) { continue; }
            red += mRed[i] * much;
            green += mGreen[i] * much;
            blue += mBlue[i] * much;
        }
        return packed(red, green, blue);
    }

    // Too bright is made dimmer as a whole, so that the light keeps its colour.
    private function packed(red as Numeric, green as Numeric, blue as Numeric) as Number {
        var most = red > green ? red : green;
        if (blue > most) { most = blue; }
        if (most > 255) {
            var fit = 255.0 / most;
            red *= fit;
            green *= fit;
            blue *= fit;
        }
        return red.toNumber() << 16 | green.toNumber() << 8 | blue.toNumber();
    }

    // Finds the lights that fall on a wall `long` squares long whose left end is at x, y, and says how it is lit.
    function face(x as Float or Number, y as Float or Number, side as Number, long as Number) as Number {
        var alongs = mAlongs[side];
        var outs = mOuts[side];
        var along = side == 0 ? x : side == 1 ? -x : side == 2 ? -y : y;
        var out = side == 0 ? -y : side == 1 ? y : side == 2 ? -x : x;
        var near = 0;
        var how = UNLIT_WALL;
        var bigs = mBigs;
        var close = false;
        for (var i = 0, end = many; i < end; i++) {
            var o = outs[i] - out;
            if (o <= 0) { continue; }
            var reach = i < bigs ? mReach[i] : LIGHT_REACH;
            if (o >= reach) { continue; }
            var a = alongs[i] - along;
            if (a <= -reach || a >= long + reach) { continue; }
            mAlong[near] = a;
            mOut[near] = o * o;
            mWhich[near] = i;
            near++;
            a = a < 0 ? a : a > long ? a - long : 0.0;
            a = a * a + o * o;
            if (a < CLOSE_SQUARED) { close = true; }
            if (a < RELIEF_REACH_SQUARED * mPower[i]) {
                how = RELIEF_WALL;
            } else if (how == UNLIT_WALL) {
                how = TINTED_WALL;
            }
        }
        if (near > 0) {
            mNear = near;
            mHalf = long / 2.0;
            pixels = (close ? CLOSE_LIT_PIXELS : bigs == 0 ? LIT_PIXELS : FINE_LIT_PIXELS) * mCoarse / 2;
        }
        return how;
    }

    function whole(tint as Number) as Number {
        var red = tint >> 16;
        var green = tint >> 8 & 255;
        var blue = tint & 255;
        var bigs = mBigs;
        for (var i = 0; i < mNear; i++) {
            var aside = mAlong[i] - mHalf;
            var out = mOut[i];
            var gap = aside * aside + out;
            var which = mWhich[i];
            var big = which < bigs;
            var much = big ? 1 / (BIG_SOFT + gap) - mLast[which] : 1 / (SOFT + gap) - LAST_LIGHT;
            if (much <= 0) { continue; }
            much *= big ? (1 + out / gap) / 2 : FLAT_LEAST + FLAT_SHARE * out / gap;
            red += mRed[which] * much;
            green += mGreen[which] * much;
            blue += mBlue[which] * much;
        }
        return packed(red, green, blue);
    }

    // Lights the wall that `face` was asked about, so many squares along it. Sets `flat`, `left` and `right`.
    // Where the wall's picture is itself dark from the lantern's light, `boost` makes up for that.
    function at(part as Float, tint as Number, boost as Float) as Void {
        var red = (tint >> 16).toFloat();
        var green = (tint >> 8 & 255).toFloat();
        var blue = (tint & 255).toFloat();
        var leftRed = 0.0;
        var leftGreen = 0.0;
        var leftBlue = 0.0;
        var rightRed = 0.0;
        var rightGreen = 0.0;
        var rightBlue = 0.0;
        var bigs = mBigs;
        for (var i = 0; i < mNear; i++) {
            var aside = mAlong[i] - part;
            var out = mOut[i];
            var across = aside * aside;
            var gap = across + out;
            var which = mWhich[i];
            var big = which < bigs;
            var much = big ? 1 / (BIG_SOFT + gap) - mLast[which] : 1 / (SOFT + gap) - LAST_LIGHT;
            if (much <= 0) { continue; }
            much *= boost;
            var r = mRed[which] * much;
            var g = mGreen[which] * much;
            var b = mBlue[which] * much;
            var share = big ? (1 + out / gap) / 2 : FLAT_LEAST + FLAT_SHARE * out / gap;
            red += r * share;
            green += g * share;
            blue += b * share;
            // Close to the sine of the angle, without a square root.
            share = across / gap;
            share *= LEAN_SHARE * (2 - share);
            if (aside > 0) {
                rightRed += r * share;
                rightGreen += g * share;
                rightBlue += b * share;
            } else {
                leftRed += r * share;
                leftGreen += g * share;
                leftBlue += b * share;
            }
        }
        flat = packed(red, green, blue);
        left = leftRed + leftGreen + leftBlue < LEAST_LIGHT_SUM ? 0 : packed((red + leftRed) / LIT_GAIN, (green + leftGreen) / LIT_GAIN, (blue + leftBlue) / LIT_GAIN);
        right = rightRed + rightGreen + rightBlue < LEAST_LIGHT_SUM ? 0 : packed((red + rightRed) / LIT_GAIN, (green + rightGreen) / LIT_GAIN, (blue + rightBlue) / LIT_GAIN);
    }

    function halo(dc as Graphics.Dc, x as Float, y as Float, ahead as Float) as Void {
        var size = ahead < 2 ? 0 : ahead < 4.5 ? 1 : 2;
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(x - HALO_WIDE[size] / 2, y - HALO_WIDE[size] / 2, mHalos[size]);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    function flash(dc as Graphics.Dc, x as Float, y as Float) as Void {
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(x - FLASH_WIDE / 2, y - FLASH_WIDE / 2, mFlash);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    // The glow of a fire on whatever is behind it, `wide` squares across. Fires don't light the walls as shots do, which would cost several ms in every frame.
    function aura(dc as Graphics.Dc, walls as Walls, x as Float, y as Float, ahead as Float, wide as Float) as Void {
        var grow = walls.focal * wide / ahead / AURA_PIXELS;
        mAuraMatrix.setMatrix([grow, 0.0, x - grow * AURA_PIXELS / 2, 0.0, grow, y - grow * AURA_PIXELS / 2]);
        var light = (AURA_LIGHT * FLICKERS[System.getTimer() / FLAME_FLICKER_MS % FLICKERS.size()]).toNumber();
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap2(0, 0, mAura as Graphics.BufferedBitmap, {:bitmapX => (AURA_PIXELS - AURA_SHOWN) / 2, :bitmapY => (AURA_PIXELS - AURA_SHOWN) / 2, :bitmapWidth => AURA_SHOWN, :bitmapHeight => AURA_SHOWN, :transform => mAuraMatrix, :tintColor => light * 0x010101});
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    // Pools of light on the raised floor or on the low one, before the walls are drawn. The muzzle's also falls on the ceiling.
    function pools(dc as Graphics.Dc, walls as Walls, from as Float, to as Float) as Void {
        if (many == 0) { return; }
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        for (var i = 0; i < many; i++) {
            var glows = mGlows[mColour[i]];
            var big = i < mBigs;
            var drop = walls.eye - mFoot[i];
            if (mFoot[i] < from || mFoot[i] >= to || drop <= 0) { continue; }
            if (mColour[i] == MUZZLE_LIGHT && !big) {
                var size = mPower[i] > MUZZLE_POWER / 2 ? 0 : 1;
                dc.drawBitmap(walls.middle - GLOW_WIDE[size] / 2, walls.horizon * 1.42 - GLOW_TALL[size] / 2, glows[size]);
                if (mRoofed[i]) { dc.drawBitmap(walls.middle - GLOW_WIDE[size] / 2, walls.horizon * 0.5 - GLOW_TALL[size] / 2, glows[size]); }
                continue;
            }
            var dx = mX[i] - walls.x;
            var dy = mY[i] - walls.y;
            var ahead = dx * walls.sin + dy * walls.cos;
            if (ahead < NEAREST_THING) { continue; }
            var size = ahead < (big ? BIG_POOL_TO : 1.6) ? 0 : big || ahead < 3.5 ? 1 : 2;
            var scale = walls.focal / ahead;
            var left = walls.middle + (dx * walls.cos - dy * walls.sin) * scale - GLOW_WIDE[size] / 2;
            dc.drawBitmap(left, walls.horizon + drop * scale - GLOW_TALL[size] / 2, glows[size]);
            if (big && mRoofed[i] && drop < mHeadroom[i]) { dc.drawBitmap(left, walls.horizon - (mHeadroom[i] - drop) * scale - GLOW_TALL[size] / 2, glows[size]); }
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }
}
