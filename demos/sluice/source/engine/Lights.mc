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
// In a hall, which has twice the walls of a room, a shot lights no farther than its light is plain to see.
const HALL_SHOT_REACH = 2.6;
const MOST_LIGHTS = 4;
// Of the smallest halo.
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

enum { MUZZLE_LIGHT, FIRE_LIGHT, COLD_LIGHT, ROCKET_LIGHT, ARC_LIGHT, FLARE_LIGHT, ALARM_LIGHT }
const LIGHT_RED = [255, 255, 40, 225, 90, 50, 255] as Array<Number>;
const LIGHT_GREEN = [140, 70, 110, 60, 200, 255, 48] as Array<Number>;
const LIGHT_BLUE = [35, 10, 255, 255, 255, 110, 14] as Array<Number>;
const HALO_WIDE = [128, 96, 64] as Array<Number>;
const FLASH_WIDE = 128;
const FLASH_RINGS = 24;

// A wall is lit in three parts: its flat surfaces, by how squarely the light falls on them, and whatever leans to its left or right end.
const FLAT_SHARE = 0.8;
const FLAT_LEAST = 0.2;
const LEAN_SHARE = 1.7;
const RELIEF_REACH_SQUARED = 3.2;
const CLOSE_SQUARED = 0.6;
// A flare burns for long, so that it shows less relief.
const FLARE_RELIEF_SQUARED = 2.0;
const ALARM_RELIEF_SQUARED = 0.8;
// What `Lights` keeps of each: its place, how far it reaches and what is taken away there, its colour by its power, how near a wall shows its relief, squared, the floor under it, and how high a ceiling is over that, or 0.
enum { L_X, L_Y, L_REACH, L_LAST, L_RED, L_GREEN, L_BLUE, L_RELIEF, L_FOOT, L_HEADROOM }
// And of one that falls on the wall in hand: how far along that, how far out from it, squared, whether it is a rocket's, and the rest as above.
enum { N_ALONG, N_OUT, N_BIG, N_LAST, N_RED, N_GREEN, N_BLUE }
enum { UNLIT_WALL, TINTED_WALL, RELIEF_WALL }
const LEAST_LIGHT_SUM = 70;
// The way that the walls across a square face, as their sides are numbered.
const OUT_X = [-1, 1, 1, -1] as Array<Number>;
const OUT_Y = [-1, 1, -1, 1] as Array<Number>;

class Lights {
    var many as Number = 0;
    var reachesAhead as Float = 0.0;
    // The squares that any of them reaches: from west, south to east, north.
    var west as Float = 0.0;
    var south as Float = 0.0;
    var east as Float = 0.0;
    var north as Float = 0.0;
    // Whether any of them can light what is above the gallery of a hall. One under it can't.
    var reachesUp as Boolean = false;
    // How far off a wall may be and still show its relief. A rocket is mostly past the usual limit.
    var reliefTo as Float = RELIEF_TO;
    // The first few, from rockets, which reach farther, fade more softly and light the ceiling too.
    private var mBigs as Number = 0;
    private var mMost as Number = MOST_LIGHTS;
    // The watch reads a field no faster than it reads from an array, so all of a light is in one.
    private var mAll as Array<Array<Float> > = [] as Array<Array<Float> >;
    private var mColour as Array<Number> = [] as Array<Number>;
    private var mPower as Array<Float> = [] as Array<Float>;
    private var mSin as Float = 0.0;
    private var mCos as Float = 1.0;
    // Those that fall on the last wall that was asked about.
    private var mNear as Array<Array<Float> > = [] as Array<Array<Float> >;
    private var mHalf as Float = 0.5;
    var pixels as Number = LIT_PIXELS;
    // Halves that a slice is wider by where a lantern's walls and water already take the time.
    private var mCoarse as Number = 2;
    var flat as Number = 0;
    // For the pictures of what leans left and right, or 0 when no light comes from there.
    var left as Number = 0;
    var right as Number = 0;
    // Both white, by size, and tinted as they are drawn.
    private var mGlows as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    private var mFlash as Graphics.BufferedBitmap;
    private var mAuraMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    // Which of them is the flash of the player's own shot, or -1.
    private var mMuzzle as Number = -1;
    private var mHalos as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;

    function initialize() {
        for (var i = 0; i < GLOW_WIDE.size(); i++) { mGlows.add(glow(GLOW_WIDE[i], GLOW_TALL[i])); }
        for (var i = 0; i < HALO_WIDE.size(); i++) { mHalos.add(glow(HALO_WIDE[i], HALO_WIDE[i])); }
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

    private function glow(wide as Number, tall as Number) as Graphics.BufferedBitmap {
        var picture = Graphics.createBufferedBitmap({:width => wide, :height => tall, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        var dc = picture.getDc();
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        for (var ring = 1; ring <= GLOW_RINGS; ring++) {
            var part = ring.toFloat() / GLOW_RINGS;
            dc.setColor((255 * part * part * 0.85).toNumber() * 0x010101, Graphics.COLOR_TRANSPARENT);
            dc.fillEllipse(wide / 2, tall / 2, wide / 2 * (1.04 - part), tall / 2 * (1.04 - part));
        }
        return picture;
    }

    // The colour of one of the kinds of light, or so much of it.
    function hue(colour as Number, part as Float) as Number {
        return (LIGHT_RED[colour] * part).toNumber() << 16 | (LIGHT_GREEN[colour] * part).toNumber() << 8 | (LIGHT_BLUE[colour] * part).toNumber();
    }

    function gather(world as World, sin as Float, cos as Float) as Void {
        if (many > 0) {
            many = 0;
            mAll = [] as Array<Array<Float> >;
            mPower = [] as Array<Float>;
            mColour = [] as Array<Number>;
        }
        mSin = sin;
        mCos = cos;
        mBigs = 0;
        mMost = MOST_LIGHTS;
        var level = world.level;
        mCoarse = level.lantern != 0 ? 3 : 2;
        reachesAhead = 0.0;
        reachesUp = false;
        west = 99.0;
        south = 99.0;
        east = 0.0;
        north = 0.0;
        // The player's rockets come first, so that they are never the lights left out.
        var flying = world.flying;
        for (var i = 0; i < flying.size(); i++) { add(flying[i].x, flying[i].y, flying[i].z - CHEST, ROCKET_POWER, ROCKET_LIGHT, ROCKET_REACH, world); }
        var blasts = world.blasts;
        for (var i = 0; i < blasts.size(); i++) {
            var left = 1 - blasts[i].age.toFloat() / BLAST_MS;
            add(blasts[i].x, blasts[i].y, blasts[i].height - CHEST, BLAST_POWER * left, left > 0.6 ? MUZZLE_LIGHT : FIRE_LIGHT, BLAST_REACH, world);
        }
        reliefTo = (many > 0 ? FAR_RELIEF_TO : RELIEF_TO) * 2 / mCoarse;
        mBigs = many;
        if (many > 0) { mMost = MOST_WITH_ROCKET; }
        mMuzzle = -1;
        if (world.lightFor > 0 && level.lantern == 0) {
            mMuzzle = many;
            add(world.x + 0.2 * sin, world.y + 0.2 * cos, world.z, MUZZLE_POWER * world.lightFor / LIGHT_MS, world.flashes, LIGHT_REACH, world);
        }
        if (world.script != null) { (world.script as Script).shine(self, world); }
        var monsters = world.monsters;
        for (var i = 0, end = monsters.size(); i < end; i++) {
            var m = monsters[i];
            // One thrown by a rocket is lit by the rocket's own explosion.
            if (m.dyingFor >= 0 && m.dyingMs == DYING_MS) { add(m.x, m.y, m.z, BURST_POWER * (1 - m.dyingFor.toFloat() / m.dyingMs), FIRE_LIGHT, LIGHT_REACH, world); }
        }
        var shots = world.shots;
        var reach = level.tall ? HALL_SHOT_REACH : LIGHT_REACH;
        for (var i = 0, end = shots.size(); i < end && many < mMost; i++) {
            var shot = shots[i];
            if (shot.lights) { add(shot.x, shot.y, shot.z - CHEST, SHOT_POWER, shot.cold ? COLD_LIGHT : FIRE_LIGHT, reach, world); }
        }
    }

    function add(x as Float, y as Float, z as Float, power as Float, colour as Number, reach as Float, world as World) as Void {
        if (many >= mMost) { return; }
        var dx = x - world.x;
        var dy = y - world.y;
        if (reach <= LIGHT_REACH && dx.abs() + dy.abs() > 2 * LIGHT_REACH) { return; }
        var level = world.level;
        var foot = level.height(x, y, z);
        // A pit has nothing for its pool to fall on.
        if (level.tipped && level.cells[y.toNumber() * LEVEL_WIDE + x.toNumber()] == CELL_PIT) { foot = -1.0; }
        var headroom = level.cellar && !level.isLow(x, y) ? level.roof - foot : WALL;
        if (!level.flat && !level.cellar) {
            var lay = level.lay[y.toNumber() * LEVEL_WIDE + x.toNumber()];
            if (level.tall || (lay & LAY_SKY) != 0) { headroom = 0.0; }
            if (level.tall && (foot > 0 || (lay & (LAY_SKY | LAY_RAISED)) == LAY_SKY)) { reachesUp = true; }
        }
        mAll.add([x, y, reach, reach == LIGHT_REACH || reach == 0 ? LAST_LIGHT : 1 / ((reach > LIGHT_REACH ? BIG_SOFT : SOFT) + reach * reach), LIGHT_RED[colour] * power, LIGHT_GREEN[colour] * power, LIGHT_BLUE[colour] * power, colour == FLARE_LIGHT ? FLARE_RELIEF_SQUARED : colour == ALARM_LIGHT ? ALARM_RELIEF_SQUARED : RELIEF_REACH_SQUARED * power, foot, headroom] as Array<Float>);
        mPower.add(power);
        mColour.add(colour);
        many++;
        // The walls have it in their own tints.
        if (reach == 0) { return; }
        var ahead = dx * mSin + dy * mCos + reach;
        if (ahead > reachesAhead) { reachesAhead = ahead; }
        if (x - reach < west) { west = x - reach; }
        if (x + reach > east) { east = x + reach; }
        if (y - reach < south) { south = y - reach; }
        if (y + reach > north) { north = y + reach; }
    }

    // For what is seen from somewhere else. How far they reach ahead there isn't known.
    function turn(sin as Float, cos as Float, ahead as Float) as Void {
        mSin = sin;
        mCos = cos;
        reachesAhead = ahead;
    }

    // Whether any might reach into some squares.
    function touches(fromX as Number, fromY as Number, toX as Number, toY as Number) as Boolean {
        return many > 0 && toX > west && fromX < east && toY > south && fromY < north;
    }

    function on(tint as Number, x as Float, y as Float) as Number {
        var red = tint >> 16;
        var green = tint >> 8 & 255;
        var blue = tint & 255;
        var all = mAll;
        var bigs = mBigs;
        for (var i = 0, end = many; i < end; i++) {
            var light = all[i];
            var dx = light[L_X] - x;
            var dy = light[L_Y] - y;
            var much = 1 / ((i < bigs ? BIG_SOFT : SOFT) + (dx * dx + dy * dy)) - light[L_LAST];
            if (much <= 0) { continue; }
            red += light[L_RED] * much;
            green += light[L_GREEN] * much;
            blue += light[L_BLUE] * much;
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

    // The colour of a whole wall in this light, or -1 if it is `near` and a light so close that `face` has to light it piece by piece.
    function tinted(tint as Number, x as Number, y as Number, side as Number, long as Number or Float, near as Boolean) as Number {
        var all = mAll;
        var red = tint >> 16;
        var green = tint >> 8 & 255;
        var blue = tint & 255;
        var falls = false;
        for (var i = 0, end = many; i < end; i++) {
            var light = all[i];
            var out;
            var along;
            if (side < 2) {
                out = y - light[L_Y];
                along = light[L_X] - x;
            } else if (side < 4) {
                out = x - light[L_X];
                along = y - light[L_Y];
            } else {
                out = ((light[L_X] - x) * OUT_X[side - 4] + (light[L_Y] - y) * OUT_Y[side - 4]) * ROOT_HALF;
                along = ((light[L_X] - x) * -OUT_Y[side - 4] + (light[L_Y] - y) * OUT_X[side - 4]) * ROOT_HALF;
            }
            if (side == 1 || side == 3) {
                out = -out;
                along = -along;
            }
            if (out <= 0) { continue; }
            var reach = light[L_REACH];
            if (out >= reach || along <= -reach || along >= long + reach) { continue; }
            out *= out;
            if (near) {
                var beside = along < 0 ? along : along > long ? along - long : 0.0;
                if (beside * beside + out < light[L_RELIEF]) { return -1; }
            }
            along -= long / 2.0;
            var gap = along * along + out;
            var big = reach > LIGHT_REACH;
            var much = 1 / ((big ? BIG_SOFT : SOFT) + gap) - light[L_LAST];
            if (much <= 0) { continue; }
            much *= big ? (1 + out / gap) / 2 : FLAT_LEAST + FLAT_SHARE * out / gap;
            red += light[L_RED] * much;
            green += light[L_GREEN] * much;
            blue += light[L_BLUE] * much;
            falls = true;
        }
        return falls ? packed(red, green, blue) : tint;
    }

    // Finds the lights that fall on a wall `long` squares long whose left end is at x, y, and says how it is lit.
    function face(x as Float or Number, y as Float or Number, side as Number, long as Number or Float) as Number {
        var all = mAll;
        var near = null as Array<Array<Float> >?;
        var how = UNLIT_WALL;
        var close = false;
        for (var i = 0, end = many; i < end; i++) {
            var light = all[i];
            var o = side == 0 ? y - light[L_Y] : side == 1 ? light[L_Y] - y : side == 2 ? x - light[L_X] : light[L_X] - x;
            if (side > 3) { o = ((light[L_X] - x) * OUT_X[side - 4] + (light[L_Y] - y) * OUT_Y[side - 4]) * ROOT_HALF; }
            if (o <= 0) { continue; }
            var reach = light[L_REACH];
            if (o >= reach) { continue; }
            var a = side == 0 ? light[L_X] - x : side == 1 ? x - light[L_X] : side == 2 ? y - light[L_Y] : light[L_Y] - y;
            if (side > 3) { a = ((light[L_X] - x) * -OUT_Y[side - 4] + (light[L_Y] - y) * OUT_X[side - 4]) * ROOT_HALF; }
            if (a <= -reach || a >= long + reach) { continue; }
            var one = [a, o * o, reach > LIGHT_REACH ? 1.0 : 0.0, light[L_LAST], light[L_RED], light[L_GREEN], light[L_BLUE]] as Array<Float>;
            if (near == null) {
                near = [one] as Array<Array<Float> >;
            } else {
                near.add(one);
            }
            a = a < 0 ? a : a > long ? a - long : 0.0;
            a = a * a + o * o;
            if (a < CLOSE_SQUARED) { close = true; }
            if (a < light[L_RELIEF]) {
                how = RELIEF_WALL;
            } else if (how == UNLIT_WALL) {
                how = TINTED_WALL;
            }
        }
        if (near != null) {
            mNear = near;
            mHalf = long / 2.0;
            pixels = (close ? CLOSE_LIT_PIXELS : mBigs == 0 ? LIT_PIXELS : FINE_LIT_PIXELS) * mCoarse / 2;
        }
        return how;
    }

    function whole(tint as Number) as Number {
        var red = tint >> 16;
        var green = tint >> 8 & 255;
        var blue = tint & 255;
        var near = mNear;
        var half = mHalf;
        for (var i = 0, end = near.size(); i < end; i++) {
            var light = near[i];
            var aside = light[N_ALONG] - half;
            var out = light[N_OUT];
            var gap = aside * aside + out;
            var big = light[N_BIG] > 0;
            var much = 1 / ((big ? BIG_SOFT : SOFT) + gap) - light[N_LAST];
            if (much <= 0) { continue; }
            much *= big ? (1 + out / gap) / 2 : FLAT_LEAST + FLAT_SHARE * out / gap;
            red += light[N_RED] * much;
            green += light[N_GREEN] * much;
            blue += light[N_BLUE] * much;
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
        var near = mNear;
        for (var i = 0, end = near.size(); i < end; i++) {
            var light = near[i];
            var aside = light[N_ALONG] - part;
            var out = light[N_OUT];
            var gap = aside * aside + out;
            var big = light[N_BIG] > 0;
            var much = 1 / ((big ? BIG_SOFT : SOFT) + gap) - light[N_LAST];
            if (much <= 0) { continue; }
            much *= boost;
            var r = light[N_RED] * much;
            var g = light[N_GREEN] * much;
            var b = light[N_BLUE] * much;
            var share = big ? (1 + out / gap) / 2 : FLAT_LEAST + FLAT_SHARE * out / gap;
            red += r * share;
            green += g * share;
            blue += b * share;
            // Close to the sine of the angle, without a square root.
            share = aside * aside / gap;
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
        dc.drawBitmap2(x - HALO_WIDE[size] / 2, y - HALO_WIDE[size] / 2, mHalos[size], {:tintColor => hue(ROCKET_LIGHT, 1.0)});
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    function flash(dc as Graphics.Dc, x as Float, y as Float) as Void {
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(x - FLASH_WIDE / 2, y - FLASH_WIDE / 2, mFlash);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    // The glow of a fire on whatever is behind it, `wide` squares across. Fires don't light the walls as shots do, which would cost several ms in every frame.
    function aura(dc as Graphics.Dc, walls as Walls, x as Float, y as Float, ahead as Float, wide as Float) as Void {
        gleam(dc, x, y, walls.focal * wide / ahead, hue(MUZZLE_LIGHT, AURA_LIGHT * FLICKERS[System.getTimer() / FLAME_FLICKER_MS % FLICKERS.size()] / 255));
    }

    // A round glow of any colour, so many pixels wide.
    function gleam(dc as Graphics.Dc, x as Float, y as Float, pixels as Float, colour as Number) as Void {
        var grow = pixels / AURA_PIXELS;
        mAuraMatrix.setMatrix([grow, 0.0, x - grow * AURA_PIXELS / 2, 0.0, grow, y - grow * AURA_PIXELS / 2]);
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap2(0, 0, mHalos[HALO_WIDE.size() - 1], {:bitmapX => (AURA_PIXELS - AURA_SHOWN) / 2, :bitmapY => (AURA_PIXELS - AURA_SHOWN) / 2, :bitmapWidth => AURA_SHOWN, :bitmapHeight => AURA_SHOWN, :transform => mAuraMatrix, :tintColor => colour});
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    // Pools of light on the raised floor or on the low one, before the walls are drawn. The muzzle's also falls on the ceiling.
    function pools(dc as Graphics.Dc, walls as Walls, from as Float, to as Float) as Void {
        if (many == 0) { return; }
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        var eye = walls.eye;
        var middle = walls.middle;
        var horizon = walls.horizon;
        for (var i = 0, end = many; i < end; i++) {
            var light = mAll[i];
            var foot = light[L_FOOT];
            var drop = eye - foot;
            if (foot < from || foot >= to || drop <= 0) { continue; }
            var glows = mGlows;
            var look = {:tintColor => hue(mColour[i], 1.0)};
            var big = i < mBigs;
            var headroom = light[L_HEADROOM];
            if (i == mMuzzle) {
                var size = mPower[i] > MUZZLE_POWER / 2 ? 0 : 1;
                dc.drawBitmap2(middle - GLOW_WIDE[size] / 2, horizon + walls.half * 0.42 - GLOW_TALL[size] / 2, glows[size], look);
                if (headroom > 0) { dc.drawBitmap2(middle - GLOW_WIDE[size] / 2, horizon - walls.half * 0.5 - GLOW_TALL[size] / 2, glows[size], look); }
                continue;
            }
            var dx = light[L_X] - walls.x;
            var dy = light[L_Y] - walls.y;
            var ahead = dx * mSin + dy * mCos;
            if (ahead < NEAREST_THING) { continue; }
            var size = ahead < (big ? BIG_POOL_TO : 1.6) ? 0 : big || ahead < 3.5 ? 1 : 2;
            var scale = walls.focal / ahead;
            var left = middle + (dx * mCos - dy * mSin) * scale - GLOW_WIDE[size] / 2;
            var up = GLOW_TALL[size] / 2;
            dc.drawBitmap2(left, horizon + drop * scale - up, glows[size], look);
            if (big && drop < headroom) { dc.drawBitmap2(left, horizon - (headroom - drop) * scale - up, glows[size], look); }
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }
}
