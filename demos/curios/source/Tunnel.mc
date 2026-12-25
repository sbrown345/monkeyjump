import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const RINGS = 7;
const STEPS_PER_CELL = 4;
const FIRST_STEP = 3;
const CELL_HALF = 0.6;
const PLAIN = 0;
const GATE = 1;
const NICHE = 2;

// A corridor made of ready-made rings, each a cell deep, photographed at quarter-cell distances.
class Rings {
    var focal as Float;
    var pictures as Array<Array<Graphics.BufferedBitmap>>;
    var glow as Array<Array<Number>>;
    var bend as Float = 0.0;
    private var mMiddle as Float;

    function initialize(wide as Number, kinds as Array<Array<ResourceId>>) {
        focal = wide / 2.0;
        mMiddle = focal;
        glow = Kit.tables(Rez.JsonData.TunnelTables);
        pictures = new Array<Array<Graphics.BufferedBitmap>>[kinds.size()];
        for (var k = 0; k < kinds.size(); k++) {
            var ring = new Array<Graphics.BufferedBitmap>[kinds[k].size()];
            for (var s = 0; s < ring.size(); s++) { ring[s] = Kit.numbered(kinds[k][s], glow[s]); }
            pictures[k] = ring;
        }
    }

    function shift(away as Float) as Float { return bend * away * away; }

    function draw(dc as Graphics.Dc, kind as Number, away as Float, palette as Number) as Void {
        var step = (away * STEPS_PER_CELL + FIRST_STEP + 0.5).toNumber();
        var ring = pictures[kind];
        if (step < 1 || step >= ring.size()) { return; }
        var from = (step - FIRST_STEP) / STEPS_PER_CELL.toFloat();
        // Close up the picture ends at the screen's edge, so it zooms round the middle of the cell instead of its front.
        var half = from < CELL_HALF ? focal * (from + CELL_HALF) / (away + CELL_HALF) * 1.12 : CELL_HALF / away * focal + 1;
        var picture = ring[step];
        picture.setPalette(glow[palette < 0 ? step : palette]);
        var side = (half * 2).toNumber();
        dc.drawScaledBitmap((mMiddle + shift(away) - half).toNumber(), (mMiddle - half).toNumber(), side, side, picture);
    }
}

const SONAR_FIRST = 32;
const SONAR_LAST = 56;
const SONAR_SPEED = 26.0;
const SONAR_AGAIN = 34.0;
const BANDS = 8;
const BURN_FIRST = 12;
const STALKER_DARK = 21;
const STALKER_LIT = 22;
const STALKER_TALL = 0.98;

class Tunnel extends Curio {
    private var mRings as Rings;
    private var mStalker as Graphics.BufferedBitmap;
    private var mStalkerLight as Array<Array<Number>>;
    private var mShade as Graphics.BufferedBitmap;
    private var mLook as Looks = Kit.looks();
    private var mAt as Float = 0.0;
    private var mThing as Float = 9.0;
    private var mBurn as Float = -1.0;
    private var mLantern as Boolean = true;
    private var mWave as Float = 0.0;

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mRings = new Rings(wide, [Baked.tunnelplain(), Baked.tunnelgate(), Baked.tunnelniche()]);
        mStalkerLight = Kit.tables(Rez.JsonData.StalkerTables);
        mStalker = Kit.numbered(Rez.Drawables.Stalker, mStalkerLight[0]);
        mShade = Kit.cutout(Rez.Drawables.Shade, Graphics.ALPHA_BLENDING_FULL);
    }

    function press() as Void {
        mLantern = !mLantern;
        mWave = 0.0;
    }

    function update(dt as Float) as Void {
        mAt += dt * 0.9;
        mRings.bend = Math.sin(time * 0.35).toFloat() * 2.6;
        mWave += dt * SONAR_SPEED;
        if (mWave > SONAR_AGAIN) { mWave = 0.0; }
        if (mBurn >= 0) {
            mBurn += dt * 9;
            mThing -= dt * 0.2;
            if (mBurn > BANDS) {
                mBurn = -1.0;
                mThing = 9.0;
            }
        } else {
            mThing -= dt * 1.5;
            if (mThing < 1.35) { mBurn = 0.0; }
        }
    }

    private function kind(cell as Number) as Number {
        return cell % 4 == 0 ? GATE : cell % 4 == 2 ? NICHE : PLAIN;
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        var cell = Math.floor(mAt).toNumber();
        var part = mAt - cell;
        var waiting = true;
        for (var i = RINGS; i >= 0; i--) {
            var away = i - part;
            if (waiting && mThing > away) {
                waiting = false;
                stalker(dc);
            }
            var palette = -1;
            if (!mLantern) {
                palette = SONAR_FIRST + 1 + (mWave - away * BANDS).toNumber();
                if (palette < SONAR_FIRST) { palette = SONAR_FIRST; }
                if (palette > SONAR_LAST) { palette = SONAR_LAST; }
            }
            mRings.draw(dc, kind(cell + i), away, palette);
        }
        if (waiting) { stalker(dc); }
    }

    private function stalker(dc as Graphics.Dc) as Void {
        var away = mThing;
        if (away > RINGS || away < 0.3) { return; }
        var unit = mRings.focal / away;
        var high = unit * STALKER_TALL;
        var wide = high / 3;
        var x = w / 2 + mRings.shift(away);
        var foot = h / 2 + unit * CELL_HALF * 0.94;
        var table;
        if (mBurn >= 0) {
            table = BURN_FIRST + mBurn.toNumber();
        } else if (mLantern) {
            table = (away * 2).toNumber();
            if (table >= BURN_FIRST) { table = BURN_FIRST - 1; }
        } else {
            var past = mWave - away * BANDS;
            table = past > 0 && past < 7 ? STALKER_LIT : STALKER_DARK;
        }
        if (mLantern && mBurn < 4) {
            var long = unit * 0.5;
            Kit.put(dc, mShade, mLook, x - wide * 0.75, foot + long, wide * 1.5, -long, 0xFFFFFF);
        }
        mStalker.setPalette(mStalkerLight[table]);
        dc.drawScaledBitmap((x - wide / 2).toNumber(), (foot - high).toNumber(), wide.toNumber() + 1, high.toNumber() + 1, mStalker);
    }
}

const VISTA_NEAR = [0.75, 1.5, 3.0, 5.0] as Array<Float>;
const APERTURE = 0.5;
const HALLS = 3;
const START_AWAY = 6.5;

// The corridor ends in an arch, and the arch shows a picture of the hall behind it taken from about this far back.
class Doorways extends Curio {
    private var mRings as Rings;
    private var mViews as Array<Array<Graphics.BufferedBitmap>>;
    private var mLook as Looks = Kit.looks();
    private var mHall as Number = 0;
    private var mAway as Float = START_AWAY;
    private var mInside as Float = 0.0;

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mRings = new Rings(wide, [Baked.tunnelplain(), Baked.tunnelgate()]);
        mViews = [
            Kit.cutouts(Baked.vista0(), Graphics.ALPHA_BLENDING_PARTIAL),
            Kit.cutouts(Baked.vista1(), Graphics.ALPHA_BLENDING_PARTIAL),
            Kit.cutouts(Baked.vista2(), Graphics.ALPHA_BLENDING_PARTIAL)
        ];
    }

    function press() as Void {
        mHall = (mHall + 1) % HALLS;
        mAway = START_AWAY;
        mInside = 0.0;
    }

    function update(dt as Float) as Void {
        if (mAway > 0.52) {
            mAway -= dt * (mAway > 2 ? 1.1 : 0.7);
        } else {
            mInside += dt;
            if (mInside > 1.6) { press(); }
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        var views = mViews[mHall];
        var best = 0;
        while (best < views.size() - 1 && mAway > (VISTA_NEAR[best] + VISTA_NEAR[best + 1]) / 2) { best++; }
        var half = APERTURE / mAway * mRings.focal * (1 + mInside * 0.06);
        var sway = (Math.sin(time * 1.3) * 0.02 / mAway * mRings.focal).toFloat();
        var fade = mInside > 1.2 ? (1.6 - mInside) / 0.4 : 1.0;
        Kit.put(dc, views[best], mLook, w / 2 - half + sway, h / 2 - half * 1.05, half * 2, half * 2, Kit.grey(fade));
        if (mInside > 0) { return; }
        var last = Math.floor(mAway).toNumber() + 1;
        for (var i = last; i >= 0; i--) {
            var away = mAway - 1 + i - last + 0.95;
            if (away > -0.7) { mRings.draw(dc, i == last ? GATE : PLAIN, away, -1); }
        }
    }
}
