import Toybox.Graphics;
import Toybox.Lang;

// Big lettering whose letters drop in one after another, bounce once and hold.
module Title {
    const STAGGER_MS = 45;
    const DROP_MS = 170;
    const BOUNCE_MS = 120;
    const LANDED_MS = 100000;

    // spots: [letter, x, y] each, as art/bake.py laid the words out.
    function draw(dc as Graphics.Dc, letters as Sprites, spots as Array<Array<Number>>, top as Number, ms as Number) as Void {
        var buffers = letters.buffers;
        for (var i = 0; i < spots.size(); i++) {
            var age = ms - i * STAGGER_MS;
            if (age <= 0) { break; }
            var spot = spots[i];
            var y = top + spot[2];
            if (age < DROP_MS) {
                y -= 260 - 260 * age * age / (DROP_MS * DROP_MS);
            } else if (age < DROP_MS + BOUNCE_MS) {
                var t = age - DROP_MS;
                y -= 14 * 4 * t * (BOUNCE_MS - t) / (BOUNCE_MS * BOUNCE_MS);
            }
            dc.drawBitmap(spot[1], y, buffers[spot[0]]);
        }
    }
}
