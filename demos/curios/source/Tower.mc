import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const TOWER_ZOOM = 1.3;
const TOWER_STEPS = 16;
const TOWER_SYMMETRY = 8;
const STOREY_PLAN = [0, 3, 2, 1, 0, 2, 3, 1] as Array<Number>;
const STAIRS_ROUND = 24;
const STAIR_RISE = 7.25;
const STAIR_OUT = 123.0;
const CLIMB_SPEED = 4.5;
const LOWEST_STAIR = 96;
const HOURS = 8;
const SKY_TINTS = [0xB8D8FF, 0xFFE0C0, 0xD07880, 0x40406C, 0x202848, 0x383C68, 0xB88098, 0xE0D8E8] as Array<Number>;

// Storeys look the same after an eighth of a turn, so sixteen pictures of each cover every heading.
class Tower extends Curio {
    private var mStoreys as Array<Array<Graphics.BufferedBitmap>>;
    private var mStairs as Array<Graphics.BufferedBitmap>;
    private var mFox as Array<Graphics.BufferedBitmap>;
    private var mSky as Graphics.BufferedBitmap;
    private var mLight as Array<Array<Number>>;
    private var mLook as Looks = Kit.looks();
    private var mClimb as Float = 0.0;
    private var mWay as Number = 1;

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mLight = Kit.tables(Rez.JsonData.TowerTables);
        var ids = [Baked.tower0(), Baked.tower1(), Baked.tower2(), Baked.tower3()] as Array<Array<ResourceId>>;
        mStoreys = new Array<Array<Graphics.BufferedBitmap>>[ids.size()];
        for (var k = 0; k < ids.size(); k++) {
            var turns = new Array<Graphics.BufferedBitmap>[TOWER_STEPS];
            for (var s = 0; s < TOWER_STEPS; s++) { turns[s] = Kit.numbered(ids[k][s], mLight[0]); }
            mStoreys[k] = turns;
        }
        mStairs = Kit.cutouts(Baked.step(), Graphics.ALPHA_BLENDING_PARTIAL);
        mFox = Kit.cutouts(Baked.runner(), Graphics.ALPHA_BLENDING_PARTIAL);
        mSky = Kit.solid(Rez.Drawables.Dusk);
        mClimb = 240.0;
    }

    function press() as Void { mWay = -mWay; }

    function update(dt as Float) as Void {
        mClimb += dt * CLIMB_SPEED * mWay;
        if (mClimb < LOWEST_STAIR) { mWay = 1; }
    }

    function draw(dc as Graphics.Dc) as Void {
        var hours = Kit.wrap(time * 0.45, HOURS.toFloat());
        var hour = hours.toNumber();
        var tint = Kit.mix(SKY_TINTS[hour], SKY_TINTS[(hour + 1) % HOURS], hours - hour);
        Kit.put(dc, mSky, mLook, 0.0, 0.0, w.toFloat(), h * 1.1, tint);

        var middle = w / 2;
        var turn = mClimb / STAIRS_ROUND;
        var part = Kit.wrap(-turn * TOWER_SYMMETRY, 1.0);
        var step = (part * TOWER_STEPS).toNumber() % TOWER_STEPS;
        var zoom = TOWER_ZOOM;
        var tall = mStoreys[0][0].getHeight() * zoom;
        var wide = (mStoreys[0][0].getWidth() * zoom).toNumber();
        var eye = mClimb * STAIR_RISE * zoom;
        var foot = h * 0.62;
        for (var k = 0; k < mStoreys.size(); k++) { mStoreys[k][step].setPalette(mLight[hour]); }
        var first = ((eye - (h - foot)) / tall).toNumber() - 1;
        for (var n = first; ; n++) {
            var bottom = foot + eye - n * tall;
            if (bottom < 0) { break; }
            var top = bottom - tall;
            if (top < h) {
                dc.drawScaledBitmap(middle - wide / 2, top.toNumber(), wide, tall.toNumber() + 2, mStoreys[STOREY_PLAN[n % STOREY_PLAN.size()]][step]);
            }
        }

        var dim = Kit.mix(0xFFFFFF, 0x5060A0, hour >= 3 && hour <= 5 ? 0.8 : 0.0);
        var from = ((eye - (h - foot)) / (STAIR_RISE * zoom)).toNumber();
        var last = ((eye + foot) / (STAIR_RISE * zoom)).toNumber() + 1;
        // The nearest flight is the only one that can cover another, and it is drawn in order of height.
        for (var n = from; n <= last; n++) {
            var around = n - mClimb;
            around -= Math.floor(around / STAIRS_ROUND + 0.5) * STAIRS_ROUND;
            if (around > 6 || around < -6) { continue; }
            var picture = mStairs[(around + 6.5).toNumber()];
            var x = middle + Math.sin(around * TURN / STAIRS_ROUND) * STAIR_OUT * zoom;
            var y = foot + eye - n * STAIR_RISE * zoom;
            Kit.put(dc, picture, mLook, (x - 24 * zoom).toFloat(), y.toFloat(), 48 * zoom, 32 * zoom, dim);
        }
        var hop = (Math.sin(Kit.wrap(mClimb, 1.0) * TURN / 2) * 7).toFloat();
        var size = 64 * 1.1;
        var x = middle - size / 2;
        Kit.put(dc, mFox[(time * 10).toNumber() % 4], mLook, mWay > 0 ? x : x + size, foot - size * 0.78 + 8 - hop, mWay > 0 ? size : -size, size, dim);
    }
}
