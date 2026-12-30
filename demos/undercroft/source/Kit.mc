import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const SLANTS = 2 * MOST + 1;
const SHEETS = 3;
const SHEET_SLANTS = SLANTS / SHEETS;
const SIZES = 2;
const HALF_SLANT = 5;
const HALF_WIDE = 64;
const WALL_KINDS = PARTS + 1;

// Decoded before it returns: a full pool throws here, where it can be caught. Later, in a draw, it would end the app.
function decoded(id as ResourceId) as WatchUi.BitmapResource {
    return (WatchUi.loadResource(id) as Graphics.BitmapReference).get() as WatchUi.BitmapResource;
}

// Every picture, in buffers, which the watch draws several times faster than resources. The walls, the ground, the
// stairs and what stands about are one floor's, and make room for the next floor's.
class Kit {
    // By size, then part, in one row, then by slant.
    var pictures as Array<Array<Graphics.BufferedBitmap> > = [] as Array<Array<Graphics.BufferedBitmap> >;
    var plates as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    // The parts often seen from right beside them, already slanted: the left and right half of a wall that goes away to the right, then of one that goes away to the left.
    var halves as Array<Array<Graphics.BufferedBitmap> > = [] as Array<Array<Graphics.BufferedBitmap> >;
    var floors as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    var ceilings as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    // The stairs from each place in front of them, in three sheets.
    var flights as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    var stands as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    var sprites as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;
    // By kind of creature: the strips its pictures are cut from, and the outlines of its poses, see-through at the edges.
    var creatures as Array<Array<Graphics.BufferedBitmap> > = [[], []] as Array<Array<Graphics.BufferedBitmap> >;
    var shades as Array<Array<Graphics.BufferedBitmap> > = [[], []] as Array<Array<Graphics.BufferedBitmap> >;
    // For each slant, how many times farther its right edge is than its left one.
    var slants as Array<Float> = [] as Array<Float>;
    var done as Number = 0;
    var floor as Number;
    private var mSheets as Array<ResourceId> = [] as Array<ResourceId>;
    private var mGrounds as Array<ResourceId> = [] as Array<ResourceId>;

    function initialize(floor_ as Number) {
        floor = floor_;
        for (var k = -MOST; k <= MOST; k++) { slants.add(Math.pow(Math.E, k * STEP).toFloat()); }
        clear();
    }

    private function clear() as Void {
        pictures = [] as Array<Array<Graphics.BufferedBitmap> >;
        halves = [] as Array<Array<Graphics.BufferedBitmap> >;
        for (var i = 0; i < SIZES * WALL_KINDS; i++) { pictures.add([] as Array<Graphics.BufferedBitmap>); }
        for (var i = 0; i < PARTS; i++) { halves.add([] as Array<Graphics.BufferedBitmap>); }
        plates = [] as Array<Graphics.BufferedBitmap>;
        floors = [] as Array<Graphics.BufferedBitmap>;
        ceilings = [] as Array<Graphics.BufferedBitmap>;
        flights = [] as Array<Graphics.BufferedBitmap>;
        stands = [] as Array<Graphics.BufferedBitmap>;
        for (var kind = 0; kind < creatures.size(); kind++) {
            if (LIVES_ON[floor].indexOf(kind) >= 0) { continue; }
            creatures[kind] = [] as Array<Graphics.BufferedBitmap>;
            shades[kind] = [] as Array<Graphics.BufferedBitmap>;
        }
        mSheets = $.sheets(floor);
        mGrounds = $.grounds(floor);
    }

    function aim(to as Number) as Void {
        if (to == floor) { return; }
        floor = to;
        if (done > 1) { done = 1; }
        clear();
    }

    function steps() as Number {
        return 2 + creatures.size() + mSheets.size() + PARTS + mGrounds.size();
    }

    // Copies one more picture. A step that runs out of memory can be tried again.
    function load() as Void {
        var i = done - 2 - creatures.size();
        if (done == 0) {
            var ids = $.sprites();
            while (sprites.size() < ids.size()) { sprites.add(whole(ids[sprites.size()], Graphics.ALPHA_BLENDING_PARTIAL)); }
        } else if (i < -creatures.size()) {
            // The biggest ones come first, as each is there twice while it is copied. One a frame, or the climb would stop.
            var ids = $.flights(floor);
            if (flights.size() < ids.size()) {
                flights.add(whole(ids[flights.size()], Graphics.ALPHA_BLENDING_PARTIAL));
                return;
            }
            ids = $.stands(floor);
            while (stands.size() < ids.size()) { stands.add(whole(ids[stands.size()], Graphics.ALPHA_BLENDING_PARTIAL)); }
        } else if (i < 0) {
            var kind = i + creatures.size();
            if (LIVES_ON[floor].indexOf(kind) >= 0) {
                var strips = creatures[kind];
                var ids = $.strips()[kind];
                if (strips.size() < ids.size()) {
                    strips.add(whole(ids[strips.size()], Graphics.ALPHA_BLENDING_PARTIAL));
                    return;
                }
                ids = $.shadows()[kind];
                while (shades[kind].size() < ids.size()) { shades[kind].add(whole(ids[shades[kind].size()], Graphics.ALPHA_BLENDING_FULL)); }
            }
        } else if (i < SHEETS) {
            cut(pictures[0], mSheets[i], FINE_WIDE, FINE_TALL);
        } else if (i < mSheets.size()) {
            var strip = i / SHEETS;
            var stairs = strip >= SIZES * PARTS;
            var size = stairs ? strip - SIZES * PARTS : strip / PARTS;
            cut(pictures[size * WALL_KINDS + (stairs ? STAIRS_PART : strip % PARTS)], mSheets[i], stairs && size == 0 && i % SHEETS != 1 ? SLIM : SHEET_WIDE[size], SHEET_TALL[size]);
        } else if (i < mSheets.size() + PARTS) {
            var part = i - mSheets.size();
            var plate = whole($.plates(floor)[part], Graphics.ALPHA_BLENDING_PARTIAL);
            if (HALVED[floor].indexOf(part) >= 0) { halves[part] = [slanted(plate, 0, HALF_SLANT), slanted(plate, 1, HALF_SLANT), slanted(plate, 0, -HALF_SLANT), slanted(plate, 1, -HALF_SLANT)] as Array<Graphics.BufferedBitmap>; }
            plates.add(plate);
        } else {
            var n = i - mSheets.size() - PARTS;
            (n < GROUND_POSES ? floors : ceilings).add(whole(mGrounds[n], Graphics.ALPHA_BLENDING_PARTIAL));
        }
        done++;
    }

    // Half of a plate as Walls expects a slanted picture: its columns shrink towards the far end, about the level of the eye.
    private function slanted(plate as Graphics.BufferedBitmap, half as Number, k as Number) as Graphics.BufferedBitmap {
        var picture = Graphics.createBufferedBitmap({:width => HALF_WIDE, :height => PLATE_TALL, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        var dc = picture.getDc();
        var slant = slants[k + MOST];
        var bend = 1 - 1 / slant;
        var eyeRow = PLATE_TALL * (FLOOR_HIGH[floor] - EYE) / FLOOR_HIGH[floor];
        var matrix = new Graphics.AffineTransform();
        var from = half * PLATE_WIDE / 2.0;
        for (var i = 0; i < HALF_WIDE; i++) {
            var away = 1 / (1 - (i + 1.0) / HALF_WIDE * bend);
            var to = (half + (away - 1) / (slant - 1)) * PLATE_WIDE / 2;
            var across = 1 / (to - from);
            var down = (slant < 1 ? slant : 1.0) / away;
            matrix.setMatrix([across, 0.0, i - across * from, 0.0, down, eyeRow * (1 - down)]);
            dc.setClip(i, 0, 1, PLATE_TALL);
            dc.drawBitmap2(0, 0, plate, {:transform => matrix, :filterMode => Graphics.FILTER_MODE_BILINEAR});
            from = to;
        }
        return picture;
    }

    private function cut(into as Array<Graphics.BufferedBitmap>, id as ResourceId, wide as Number, tall as Number) as Void {
        var sheet = decoded(id);
        var made = [] as Array<Graphics.BufferedBitmap>;
        for (var k = 0; k < SHEET_SLANTS; k++) {
            var picture = Graphics.createBufferedBitmap({:width => wide, :height => tall, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
            picture.getDc().drawBitmap(-k * wide, 0, sheet);
            made.add(picture);
        }
        into.addAll(made);
    }

    private function whole(id as ResourceId, blending as Graphics.AlphaBlending) as Graphics.BufferedBitmap {
        var picture = decoded(id);
        var out = Graphics.createBufferedBitmap({:width => picture.getWidth(), :height => picture.getHeight(), :alphaBlending => blending}).get() as Graphics.BufferedBitmap;
        out.getDc().drawBitmap(0, 0, picture);
        return out;
    }
}
