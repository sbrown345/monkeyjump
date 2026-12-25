import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;

const LAYERS = 4;

enum { LAYER_STADIUM, LAYER_TRACK, LAYER_RUNNERS, LAYER_HUD }

// The race as the camera sees it: the runners in the stadium.
class Scene {
    // Milliseconds of each layer of the last frame, for DevTools.
    var layers as Array<Number> = new [LAYERS] as Array<Number>;
    private var mLens as Lens;
    private var mGlows as Array<Float> = [0.0, 0.0] as Array<Float>;
    private var mLook as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mCells as [Float, Float, Float, Float, Float, Float] = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0];
    private var mOptions as {:transform as Graphics.AffineTransform} = {:transform => mLook};
    private var mGaits as Array<Gait> = [] as Array<Gait>;

    function initialize(wide as Number, high as Number) {
        mLens = new Lens(wide, high);
        for (var i = 0; i < RUNNERS; i++) { mGaits.add(new Gait()); }
    }

    function draw(dc as Graphics.Dc, cast as Cast, stadium as Stadium, own as Stride, rivals as Rivals, ms as Number, passed as Number) as Void {
        var began = DIAGNOSTICS ? System.getTimer() : 0;
        var lens = mLens;
        var ahead = -100.0;
        for (var i = 1; i < RUNNERS; i++) {
            if (rivals.at[i] > ahead) { ahead = rivals.at[i]; }
        }
        lens.aim(own.at, ahead - own.at, ms, passed);
        dc.setAntiAlias(false);
        stadium.backdrop(dc, lens, System.getTimer());
        if (DIAGNOSTICS) { began = lap(LAYER_STADIUM, began); }
        stadium.track(dc, lens);
        light(dc, lens, own, ms, passed);
        if (DIAGNOSTICS) { began = lap(LAYER_TRACK, began); }
        for (var i = RUNNERS - 1; i >= 0; i--) {
            var x = i > 0 ? rivals.at[i] : own.at;
            var gait = mGaits[i];
            if (ms < 0 || x <= 0) {
                gait.wait(ms >= -1);
            } else {
                var leg = i > 0 ? rivals.leg[i] : own.leg;
                gait.advance(cast.many(i, leg < DRIVE_STEPS ? GAIT_DRIVE : GAIT_RUN), x, leg);
            }
            if (own.at < 6) { stadium.blocks(dc, lens, i); }
            runner(dc, lens, cast, i, gait);
        }
        if (DIAGNOSTICS) { lap(LAYER_RUNNERS, began); }
    }

    private function lap(layer as Number, began as Number) as Number {
        var now = System.getTimer();
        layers[layer] = now - began;
        return now;
    }

    // The lane's cue: a spot for each foot, widest when that foot is due, and a ring that spreads when it falls.
    private function light(dc as Graphics.Dc, lens as Lens, own as Stride, ms as Number, passed as Number) as Void {
        var fade = passed * 0.005;
        for (var i = 0; i < 2; i++) {
            mGlows[i] -= fade;
            if (mGlows[i] < 0) { mGlows[i] = 0.0; }
        }
        if (ms < 0 || own.finish >= 0) { return; }
        if (own.steps > 0 && ms - own.lastAt <= passed) { mGlows[own.lastSide] = 1.0; }
        var due = own.beat - Math.floor(own.beat).toFloat();
        due = own.steps == 0 ? 0.6 : due * due;
        for (var side = 0; side < 2; side++) {
            var next = own.steps == 0 || side != own.lastSide;
            var lit = mGlows[side];
            var y = side == LEFT ? 0.3 : -0.3;
            var spot = lens.spot(own.at + (next ? 0.9 : 0.5), y);
            if (spot == null) { continue; }
            var sx = spot[0];
            var sy = spot[1];
            var s = spot[2];
            if (next) {
                dc.setColor(0xffe14a, Graphics.COLOR_TRANSPARENT);
                dc.fillEllipse(sx, sy, (0.08 + 0.24 * due) * s, (0.025 + 0.075 * due) * s);
            }
            if (lit > 0) {
                dc.setColor(own.worth > 0.85 ? 0xffffff : own.worth > 0.6 ? 0xffd040 : 0x301008, Graphics.COLOR_TRANSPARENT);
                dc.setPenWidth(1 + (6 * lit).toNumber());
                var wide = 0.5 - 0.25 * lit;
                dc.drawEllipse(sx, sy, wide * s, wide / 3 * s);
            }
        }
    }

    private function runner(dc as Graphics.Dc, lens as Lens, cast as Cast, lane as Number, gait as Gait) as Void {
        var spot = lens.spot(gait.x, lane * LANE_M);
        if (spot == null) { return; }
        var sx = spot[0];
        var sy = spot[1];
        var s = spot[2];
        dc.setColor(0x9c3a2c, Graphics.COLOR_TRANSPARENT);
        dc.fillEllipse(sx, sy, 0.42 * s, 0.10 * s);
        var at = cast.at(lane, gait.kind, gait.part);
        var picture = cast.pictures[lane][at];
        var box = cast.boxes[lane][at];
        var size = (AWAY_M + lane * LANE_M * (gait.kind == GAIT_RUN ? cast.raceSin : cast.startSin)) * s / FOCAL;
        if (size > 0.985 && size < 1.015) {
            dc.drawBitmap(sx - box[2], sy - box[3], picture);
            return;
        }
        var cells = mCells;
        cells[0] = size;
        cells[2] = sx - size * box[2];
        cells[3] = 0.0;
        cells[4] = size;
        cells[5] = sy - size * box[3];
        mLook.setMatrix(cells);
        dc.drawBitmap2(0, 0, picture, mOptions);
    }
}
