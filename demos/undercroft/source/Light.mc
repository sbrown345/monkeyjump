import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

// The lantern's colour, and what is left to see by without it.
const WARM_RED = 330.0;
const WARM_GREEN = 232.0;
const WARM_BLUE = 138.0;
const STAIRS_LIT = [255, 250, 242] as Array<Number>;
const STAIRS_DARK = [104, 134, 190] as Array<Number>;
const DARK_RED = 74.0;
const DARK_GREEN = 104.0;
const DARK_BLUE = 150.0;
const DARK_SPREAD = 0.7;
// The eyes take this long to get used to the dark.
const ADAPT_MS = 2600.0;
const HANGS_ASIDE = 0.12;
const SWINGS = 0.16;
// The flame shivers and shrinks from a creature within this many squares.
const FEARS_FROM = 5.5;
const SHRINKS = 0.34;
const CANDLE_LIGHT = [255, 120, 40] as Array<Number>;

// The light that moves with the player. Walls and things ask it how bright they are.
class Light {
    // The colour at the lantern itself, over 255 where it would burn out.
    var red as Float = 0.0;
    var green as Float = 0.0;
    var blue as Float = 0.0;
    // How far the light carries, against a full lantern's.
    var spread as Float = 1.0;
    // Where the lantern swings to, to the right of the camera.
    var aside as Float = 0.0;
    var stairs as Number = 0xFFFFFF;
    // The lantern's colour on this floor's stone, and that of the light from its grates.
    var lantern as Array<Float> = LANTERNS[0];
    var grate as Array<Number> = GRATE_LIGHTS[0];
    private var mFalloff as Array<Float> = FALLOFF;
    // From the square of a distance to its place in FALLOFF.
    var scale as Float = FALLOFF_FINE.toFloat();

    function enter(floor as Number) as Void {
        lantern = LANTERNS[floor];
        grate = GRATE_LIGHTS[floor];
    }

    private function tintStairs(much as Float) as Void {
        if (much > 1) { much = 1.0; }
        var a = STAIRS_DARK;
        var b = STAIRS_LIT;
        stairs = (a[0] + (b[0] - a[0]) * much).toNumber() << 16 | (a[1] + (b[1] - a[1]) * much).toNumber() << 8 | (a[2] + (b[2] - a[2]) * much).toNumber();
    }

    // A full lantern, for the title.
    function flame(ms as Number) as Void {
        var power = 0.9 + 0.08 * Math.sin(ms / 110.0).toFloat() + 0.05 * Math.sin(ms / 43.0).toFloat();
        red = WARM_RED * power;
        green = WARM_GREEN * power;
        blue = WARM_BLUE * power;
    }

    function gather(world as World, phase as Number) as Void {
        var t = world.ms / 1000.0;
        aside = HANGS_ASIDE + SWINGS * Math.sin(TAU * phase / PHASES).toFloat() + 0.03 * Math.sin(t * 1.7).toFloat();
        var flame = world.flame();
        if (world.lit && flame > 0) {
            var near = world.closest;
            var fear = near == null || near.gap > FEARS_FROM ? 0.0 : 1 - near.gap / FEARS_FROM;
            var low = world.oil < LOW_OIL ? 1 - world.oil / LOW_OIL : 0.0;
            var flicker = (Math.sin(t * 9.1) + Math.sin(t * 14.7 + 1) + Math.sin(t * 23.3 + 2)).toFloat() / 3;
            var power = 0.95 + (0.05 + 0.13 * low) * flicker - 0.35 * low;
            if (fear > 0 && near != null) {
                power -= fear * (0.12 + 0.16 * (Math.sin(t * 31) * Math.sin(t * 19)).toFloat().abs());
                var side = (near.x - world.column - 0.5) * world.north(world.heading) - (near.y - world.row - 0.5) * world.east(world.heading);
                aside -= SHRINKS * fear * (side > 0.5 ? 1 : side < -0.5 ? -1 : 0);
            }
            power *= flame;
            // It splutters when it is nearly out.
            if (low > 0.6 && Math.sin(t * 5.3) * Math.sin(t * 3.1) > 0.55) { power *= 0.55; }
            if (world.lampFor < 400) { power *= 0.3 + 0.7 * world.lampFor / 400; }
            red = lantern[0] * power;
            green = lantern[1] * power * (1 - 0.12 * low);
            blue = lantern[2] * power * (1 - 0.3 * low);
            tintStairs(power * 1.05);
            spread = (1.0 + 0.03 * flicker - 0.62 * low) * (0.4 + 0.6 * flame);
        } else {
            var seen = world.lit ? 0.12 : world.lampFor > ADAPT_MS ? 1.0 : 0.15 + 0.85 * world.lampFor / ADAPT_MS;
            red = DARK_RED * seen;
            green = DARK_GREEN * seen;
            blue = DARK_BLUE * seen;
            spread = DARK_SPREAD;
            tintStairs(0.0);
        }
        scale = FALLOFF_FINE / (spread * spread);
    }

    // The light at a place `x` to the right of the camera and `z` ahead of it, from 0 to 1.
    function at(x as Float, z as Float) as Float {
        x -= aside;
        var i = ((x * x + z * z) * scale).toNumber();
        return i < FALLOFF_STEPS ? mFalloff[i] : 0.0;
    }

    // The tint of a thing at a place in the level, with what candles and the moon add.
    function on(level as Level, x as Float, z as Float, worldX as Float, worldY as Float, more as Float) as Number {
        var much = at(x, z) * more;
        var r = red * much;
        var g = green * much;
        var b = blue * much;
        var lamps = level.lamps;
        for (var i = 0; i < lamps.size(); i++) {
            var dx = lamps[i][1] + 0.5 - worldX;
            var dy = lamps[i][2] + 0.5 - worldY;
            var gap = dx * dx + dy * dy;
            if (gap > 9) { continue; }
            var colour = lamps[i][0] == 0 ? CANDLE_LIGHT : grate;
            much = 0.6 / (0.6 + gap);
            r += colour[0] * much;
            g += colour[1] * much;
            b += colour[2] * much;
        }
        return colourOf(r, g, b);
    }

    // Too bright is made dimmer as a whole, so that the light keeps its colour.
    function colourOf(r as Float, g as Float, b as Float) as Number {
        var most = r > g ? r : g;
        if (b > most) { most = b; }
        if (most > 255) {
            most = 255 / most;
            r *= most;
            g *= most;
            b *= most;
        }
        return r.toNumber() << 16 | g.toNumber() << 8 | b.toNumber();
    }
}

const TAU = 6.2831855;
