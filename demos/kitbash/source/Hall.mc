import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const HALL_HIGH = 4.0;
const CHAIN = 0x241C1C;
const BEAM_PIXELS = 32;
const BEAM_BANDS = 8;
const BEAM_WIDE = 1.7;
const BEAM_NEAREST = 0.6;
const PLAIN_NEAREST = 0.4;

// Draws a level with a gallery. A line of sight goes through the gallery's height once at the most, so whatever is on the other side of it from the eye comes first, then the gallery's floor or its underside, then what is on the eye's own side.
class Hall {
    var book as Array<Number> = [] as Array<Number>;
    private var mPlans as Array<Plan>;
    private var mFloors as Array<Strips>;
    private var mStorey as Float;
    private var mUndersides as Array<Array<Number> >;
    private var mBeam as Array<Float>;
    private var mGlow as Graphics.BufferedBitmap;
    private var mRowsOverGallery as Number;
    private var mAimed as Array<Float>?;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number };

    function initialize(plans as Array<Plan>, floors as Array<Strips>, level as Level) {
        mPlans = plans;
        mFloors = floors;
        mStorey = level.raised;
        mUndersides = level.undersides;
        mBeam = level.beam;
        mLook = {:transform => mMatrix, :bitmapX => 0, :bitmapY => 0, :bitmapWidth => BEAM_PIXELS, :bitmapHeight => BEAM_PIXELS};
        mRowsOverGallery = Math.round(BEAM_PIXELS * (1 - mStorey / mBeam[2])).toNumber();
        mGlow = Graphics.createBufferedBitmap({:width => BEAM_PIXELS, :height => BEAM_PIXELS, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        var dc = mGlow.getDc();
        for (var x = 0; x < BEAM_PIXELS; x++) {
            var off = (2.0 * x + 1) / BEAM_PIXELS - 1;
            var part = (1 - off * off) * (x % 9 < 2 ? 0.7 : 1.0);
            for (var band = 0; band < BEAM_BANDS; band++) {
                var light = part * (band < 3 ? (band + 1) / 4.0 : 1.15 - 0.6 * band / BEAM_BANDS);
                dc.setColor((44 * light).toNumber() << 16 | (62 * light).toNumber() << 8 | (88 * light).toNumber(), Graphics.COLOR_TRANSPARENT);
                dc.fillRectangle(x, band * BEAM_PIXELS / BEAM_BANDS, 1, BEAM_PIXELS / BEAM_BANDS);
            }
        }
    }

    function draw(dc as Graphics.Dc, made as Walls, cast as Cast, lights as Lights) as Void {
        var flags = book[0];
        var above = (flags & BOOK_UPPER) != 0;
        var half = BOOK_HEAD + (flags >> 14 & 1023);
        var reach = lights.reachesAhead;
        var at = BOOK_HEAD;
        aim(made);
        ground(dc, made);
        lights.pools(dc, made, 0.0, LEAST_DROP);
        if (!above) {
            if (!lights.reachesUp) { lights.reachesAhead = -1.0; }
            made.draw(dc, book, at, half, 1, cast, LOWER - 1);
            lights.reachesAhead = reach;
            if ((flags & BOOK_ROOF) != 0) {
                plain(dc, made);
            } else {
                gallery(dc, made, 1, mStorey - made.eye, book[3]);
            }
            at = half;
        }
        if (book[5] >> 12 > 0) {
            made.draw(dc, book, at, BOOK_HEAD + (flags >> 4 & 1023), 1, cast, cast.highestRampRank(made.level.ramp));
            (made.stairs as Stairs).draw(dc, made, lights);
            lights.pools(dc, made, LEAST_DROP, mStorey);
            at = BOOK_HEAD + (flags >> 4 & 1023);
        }
        made.draw(dc, book, at, above ? half : book.size(), 1, cast, above ? LOWER - 1 : -1);
        if (above) {
            gallery(dc, made, 2, made.eye - mStorey, book[5] & 4095);
            lights.pools(dc, made, mStorey, 2 * mStorey);
            if (!lights.reachesUp) { lights.reachesAhead = -1.0; }
            made.draw(dc, book, half, book.size(), 1, cast, -1);
        }
    }

    private function gallery(dc as Graphics.Dc, made as Walls, which as Number, drop as Float, strips as Number) as Void {
        if (strips == 0 || drop < LEAST_DROP) { return; }
        mPlans[which].turn(made, strips & 63, strips >> 6, true);
        mFloors[which].lay(dc, drop, strips & 63, strips >> 6);
    }

    private function plain(dc as Graphics.Dc, made as Walls) as Void {
        var s = made.sin;
        var c = made.cos;
        var focal = made.focal;
        var middle = made.middle;
        var rise = (made.eye - mStorey) * focal;
        var horizon = made.horizon;
        for (var i = 0; i < mUndersides.size(); i++) {
            var outline = mUndersides[i];
            var end = outline.size();
            var points = [] as Array<Graphics.Point2D>;
            var dx = outline[end - 2] - made.x;
            var dy = outline[end - 1] - made.y;
            var x0 = dx * c - dy * s;
            var z0 = dx * s + dy * c;
            var right = true;
            var left = true;
            for (var n = 1; n < end; n += 2) {
                dx = outline[n] - made.x;
                dy = outline[n + 1] - made.y;
                var x = dx * c - dy * s;
                var z = dx * s + dy * c;
                if (right && x < z) { right = false; }
                if (left && -x < z) { left = false; }
                if ((z < PLAIN_NEAREST) != (z0 < PLAIN_NEAREST)) {
                    var scale = focal / PLAIN_NEAREST;
                    points.add([middle + (x0 + (x - x0) * (PLAIN_NEAREST - z0) / (z - z0)) * scale, horizon + rise / PLAIN_NEAREST] as Graphics.Point2D);
                }
                if (z >= PLAIN_NEAREST) { points.add([middle + x * focal / z, horizon + rise / z] as Graphics.Point2D); }
                x0 = x;
                z0 = z;
            }
            if (left || right || points.size() < 3) { continue; }
            dc.setColor(outline[0], Graphics.COLOR_TRANSPARENT);
            dc.fillPolygon(points);
        }
    }

    private function ground(dc as Graphics.Dc, made as Walls) as Void {
        var half = dc.getHeight() / 2;
        dc.setColor(SEAM, SEAM);
        dc.fillRectangle(0, half - SEAM_PIXELS_UP, dc.getWidth(), SEAM_PIXELS_UP + (book[5] >> 12 > 0 ? half : SEAM_PIXELS_DOWN));
        dc.setColor(GROUND_FOG, GROUND_FOG);
        // The roof: the baked lists miss it from close to a wall.
        dc.fillRectangle(0, 0, dc.getWidth(), half - ((HALL_HIGH - made.eye) * made.focal / HALL_EDGES[0]).toNumber());
        var strips = book[1];
        if (strips > 0) {
            mPlans[0].turn(made, strips & 63, strips >> 6, false);
            if (made.eye > mStorey) {
                mFloors[0].lay(dc, made.eye, strips & 63, strips >> 6);
            } else {
                strips = book[2];
                mFloors[3].lay(dc, made.eye, strips & 63, strips >> 6);
            }
        }
    }

    function chain(dc as Graphics.Dc, made as Walls, x as Float, z as Float, ahead as Float) as Void {
        var scale = made.focal / ahead;
        var top = made.horizon + (made.eye - HALL_HIGH) * scale;
        var end = made.horizon + (made.eye - z) * scale;
        if (top < 0) { top = 0.0; }
        if (end <= top) { return; }
        dc.setColor(CHAIN, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(x - 1, top, 2, end - top);
    }

    private function aim(made as Walls) as Void {
        var beam = mBeam;
        var s = made.sin;
        var c = made.cos;
        var dx = beam[0] - made.x;
        var dy = beam[1] - made.y;
        var z0 = dx * s + dy * c;
        var x0 = dx * c - dy * s;
        dx = beam[3] - made.x;
        dy = beam[4] - made.y;
        var z1 = dx * s + dy * c;
        var x1 = dx * c - dy * s;
        mAimed = null;
        if (z0 < BEAM_NEAREST || z1 < BEAM_NEAREST) { return; }
        var focal = made.focal;
        var middle = made.middle;
        var wide = BEAM_WIDE * focal * (1 / z0 + 1 / z1) / 2;
        var part = mRowsOverGallery.toFloat() / BEAM_PIXELS;
        var z = z0 + part * (z1 - z0);
        var x = middle + (x0 + part * (x1 - x0)) * focal / z;
        x0 = middle + x0 * focal / z0;
        x1 = middle + x1 * focal / z1;
        if (x0 < -wide && x1 < -wide || x0 > 2 * middle + wide && x1 > 2 * middle + wide) { return; }
        var eye = made.eye;
        var horizon = made.horizon;
        mAimed = [x0, horizon + (eye - beam[2]) * focal / z0, x, horizon + (eye - beam[2] * (1 - part)) * focal / z, x1, horizon + eye * focal / z1, wide] as Array<Float>;
    }

    // The light that falls from the window to the floor: what of it is over the gallery's height, or below.
    function shine(dc as Graphics.Dc, high as Boolean) as Void {
        var at = mAimed;
        if (at == null) { return; }
        var row = high ? 0 : mRowsOverGallery;
        var rows = high ? mRowsOverGallery : BEAM_PIXELS - mRowsOverGallery;
        var i = high ? 0 : 2;
        var lean = (at[i + 2] - at[i]) / rows;
        var down = (at[i + 3] - at[i + 1]) / rows;
        var wide = at[6];
        var look = mLook;
        look[:bitmapY] = row;
        look[:bitmapHeight] = rows;
        mMatrix.setMatrix([wide / BEAM_PIXELS, lean, at[i] - wide / 2 - row * lean, 0.0, down, at[i + 1] - row * down]);
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap2(0, 0, mGlow, look);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }
}
