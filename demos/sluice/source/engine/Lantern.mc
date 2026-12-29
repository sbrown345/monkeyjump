import Toybox.Lang;
import Toybox.Math;
import Toybox.System;

const LANTERN_STEPS = 32;
const LANTERN_REACH = 14;
// How much of the light is left one square away.
const LANTERN_BRIGHT = 0.68;
// The least there is anywhere, a little blue.
const GLOOM = [16, 20, 30] as Array<Number>;
// How much of its light water gives back.
const MURK = 0.62;
const FLICKER_EVERY = 170;
const FLICKERS = [1.0, 0.95, 1.04, 0.98, 0.91, 1.02, 1.05, 0.96] as Array<Float>;
const FLASH_MORE = 1.1;
// It dies down in this many steps, as every one is work.
const FLASH_STEPS = 3;

// A light that the player carries. How bright it leaves things goes by a power of how far off they are, so a brighter light is the same table read nearer to its start.
class Lantern {
    var tints as Array<Number> = [] as Array<Number>;
    // The same, for what shows in water.
    var murk as Array<Number> = [] as Array<Number>;
    // Where in `tints` one square away is, for now.
    var scale as Float = LANTERN_STEPS.toFloat();
    var last as Number = LANTERN_STEPS * LANTERN_REACH - 1;

    // `dies` is about how many squares off it leaves things dark, or 0 if it only fades.
    function initialize(colour as Number, dies as Float) {
        for (var i = 0; i <= last; i++) {
            var light = LANTERN_BRIGHT * Math.pow((i + 0.5) / LANTERN_STEPS, -FALL).toFloat();
            if (light > 1) { light = 1.0; }
            if (dies > 0) {
                var far = (i + 0.5) / LANTERN_STEPS / dies;
                light *= Math.pow(Math.E, -far * far).toFloat();
            }
            var dim = 1 - light;
            tints.add(((colour >> 16) * light + GLOOM[0] * dim).toNumber() << 16 | ((colour >> 8 & 255) * light + GLOOM[1] * dim).toNumber() << 8 | ((colour & 255) * light + GLOOM[2] * dim).toNumber());
            murk.add(dimmed(tints[i], MURK));
        }
    }

    // A shot lights the room by making it burn up for a moment.
    function burn(world as World) as Void {
        var light = FLICKERS[System.getTimer() / FLICKER_EVERY % FLICKERS.size()];
        if (world.lightFor > 0) { light += FLASH_MORE * ((world.lightFor * FLASH_STEPS + LIGHT_MS - 1) / LIGHT_MS) / FLASH_STEPS; }
        scale = LANTERN_STEPS * Math.pow(light, -1 / FALL).toFloat();
    }

    function at(away as Float) as Number {
        var i = (away * scale).toNumber();
        return tints[i < 0 ? 0 : i > last ? last : i];
    }

    function inWater(away as Float) as Number {
        var i = (away * scale).toNumber();
        return murk[i < 0 ? 0 : i > last ? last : i];
    }
}
