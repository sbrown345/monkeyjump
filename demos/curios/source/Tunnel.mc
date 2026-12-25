import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const RINGS = 6;
const GONE_BY = 20;
const DARK_FROM = 254;
const BEND_GAPS_FROM = 86;
const CELL_HALF = 0.6;
const PLAIN = 0;
const CANDLE = 1;
const ARCH = 2;
const STRIDES_PER_SECOND = 46;

// The pictures of one kind of ring. For every distance in strides, counted from where a ring has gone behind you, which to draw and how far it reaches from the middle.
class Album {
    var pictures as Array<Graphics.BufferedBitmap>;
    var which as Array<Number>;
    var reach as Array<Number>;

    function initialize(ids as Array<ResourceId>, taken as Array<Float>, palette as Array<Number>, focal as Float, middle as Float?) {
        pictures = new Array<Graphics.BufferedBitmap>[ids.size()];
        for (var i = 0; i < ids.size(); i++) { pictures[i] = Kit.numbered(ids[i], palette); }
        var many = GONE_BY + DARK_FROM;
        which = new Array<Number>[many];
        reach = new Array<Number>[many];
        var step = 0;
        for (var i = 0; i < many; i++) {
            var away = (i - GONE_BY) / Baked.STRIDES_PER_CELL.toFloat();
            while (taken[step] < away - 0.001) { step++; }
            var from = taken[step];
            var pin = middle != null ? away + middle : away > CELL_HALF ? away : CELL_HALF;
            var shown = from < CELL_HALF ? focal : focal * CELL_HALF / from + 1;
            which[i] = away < taken[0] - 0.001 ? -1 : step;
            reach[i] = which[i] < 0 ? 0 : Math.round(shown * (from - away + pin) / pin).toNumber();
        }
    }
}

// A corridor made of ready-made rings, each a cell deep. Plain ones near you have a picture for every stride, so they are never stretched.
class Rings {
    var focal as Float;
    var albums as Array<Album>;
    var glow as Array<Array<Number>>;
    var bend as Float = 0.0;
    private var mWide as Number;
    private var mMiddle as Number;
    private var mLantern as Array<Array<Number>>;
    private var mSquare as Array<Float>;

    function initialize(wide as Number, candles as Boolean) {
        focal = wide / 2.0;
        mWide = wide;
        mMiddle = Math.round(focal).toNumber();
        glow = Kit.tables(Rez.JsonData.TunnelTables);
        var many = GONE_BY + DARK_FROM;
        mLantern = new Array<Array<Number>>[many];
        mSquare = new Array<Float>[many];
        for (var i = 0; i < many; i++) {
            var away = (i - GONE_BY) / Baked.STRIDES_PER_CELL.toFloat();
            // By the ring's own distance, not its picture's, or the light flickers at every change of picture.
            var light = away <= 0 ? 0.0 : away < Baked.LIGHT_NEAR ? away * Baked.LIGHT_NEAR_STEPS
                : Baked.LIGHT_NEAR * Baked.LIGHT_NEAR_STEPS + (away - Baked.LIGHT_NEAR) * Baked.LIGHT_FAR_STEPS;
            mLantern[i] = glow[light.toNumber()];
            mSquare[i] = away * away;
        }
        var plain = new Album(Baked.tunnelplain(), Baked.PLAIN_AWAY, glow[0], focal, null);
        albums = [plain, candles ? new Album(Baked.tunnelcandle(), Baked.CANDLE_AWAY, glow[0], focal, Baked.CANDLE_MIDDLE) : plain, new Album(Baked.tunnelarch(), Baked.ARCH_AWAY, glow[0], focal, Baked.ARCH_MIDDLE)];
    }

    static function strides(dt as Float) as Number {
        var some = Math.round(dt * STRIDES_PER_SECOND).toNumber();
        return some < 1 ? 1 : some;
    }

    function shift(away as Float) as Float { return bend * away * away; }

    function draw(dc as Graphics.Dc, kind as Number, strides as Number, palette as Number) as Void {
        if (strides >= DARK_FROM || strides < -GONE_BY) { return; }
        var at = strides + GONE_BY;
        var album = albums[kind];
        var which = album.which[at];
        if (which < 0) { return; }
        var picture = album.pictures[which];
        picture.setPalette(palette < 0 ? mLantern[at] : glow[palette]);
        var reach = album.reach[at];
        var wide = reach * 2;
        var top = mMiddle - reach;
        var over = (bend * mSquare[at] + 100.5).toNumber() - 100;
        if (strides > BEND_GAPS_FROM && kind == PLAIN) {
            var before = (bend * mSquare[at - Baked.STRIDES_PER_CELL] + 100.5).toNumber() - 100;
            var gap = over - before;
            if (gap > 1) {
                dc.setClip(0, 0, mMiddle + over, mWide);
                dc.drawScaledBitmap(top + before, top, wide, wide, picture);
                dc.clearClip();
            } else if (gap < -1) {
                dc.setClip(mMiddle + over, 0, mWide - mMiddle - over, mWide);
                dc.drawScaledBitmap(top + before, top, wide, wide, picture);
                dc.clearClip();
            }
        }
        if (kind == CANDLE) {
            dc.drawScaledBitmap(top + over, mMiddle - reach / 2, wide, reach, picture);
        } else {
            dc.drawScaledBitmap(top + over, top, wide, wide, picture);
        }
    }
}

const SONAR_STEPS = 24;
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
    private var mStride as Number = 0;
    private var mThing as Float = 9.0;
    private var mBurn as Float = -1.0;
    private var mLantern as Boolean = true;
    private var mWave as Float = 0.0;

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mRings = new Rings(wide, true);
        mStalkerLight = Kit.tables(Rez.JsonData.StalkerTables);
        mStalker = Kit.numbered(Rez.Drawables.Stalker, mStalkerLight[0]);
        mShade = Kit.cutout(Rez.Drawables.Shade, Graphics.ALPHA_BLENDING_FULL);
    }

    function press() as Void {
        mLantern = !mLantern;
        mWave = 0.0;
    }

    function update(dt as Float) as Void {
        mStride += Rings.strides(dt);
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

    function draw(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        var cell = mStride / Baked.STRIDES_PER_CELL;
        var part = mStride % Baked.STRIDES_PER_CELL;
        var thing = mThing * Baked.STRIDES_PER_CELL;
        var place = (cell + RINGS) % 4;
        var waiting = true;
        for (var strides = RINGS * Baked.STRIDES_PER_CELL - part; strides >= -GONE_BY; strides -= Baked.STRIDES_PER_CELL) {
            if (waiting && thing > strides) {
                waiting = false;
                stalker(dc);
            }
            var palette = -1;
            if (!mLantern) {
                var wave = 1 + (mWave - strides * BANDS / Baked.STRIDES_PER_CELL).toNumber();
                palette = Baked.LIGHTS + (wave < 0 ? 0 : wave > SONAR_STEPS ? SONAR_STEPS : wave);
            }
            mRings.draw(dc, PLAIN, strides, palette);
            if (place % 2 == 0) { mRings.draw(dc, place == 0 ? ARCH : CANDLE, strides, palette); }
            place = (place + 3) % 4;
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

const HALLS = 3;
const START_STRIDES = 312;
const LAST_STRIDE = 26;

// The corridor ends in an arch. The hall behind it is four pictures cut by depth, each growing as fast as things that deep should.
class Doorways extends Curio {
    private var mRings as Rings;
    private var mLayers as Array<Graphics.BufferedBitmap>;
    private var mLook as Looks = Kit.looks();
    private var mHall as Number = 0;
    private var mStrides as Number = START_STRIDES;
    private var mInside as Float = 0.0;

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mRings = new Rings(wide, false);
        mLayers = Kit.cutouts(Baked.hall0(), Graphics.ALPHA_BLENDING_PARTIAL);
    }

    function press() as Void {
        mHall = (mHall + 1) % HALLS;
        mLayers = [];
        mLayers = Kit.cutouts(mHall == 0 ? Baked.hall0() : mHall == 1 ? Baked.hall1() : Baked.hall2(), Graphics.ALPHA_BLENDING_PARTIAL);
        mStrides = START_STRIDES;
        mInside = 0.0;
    }

    function update(dt as Float) as Void {
        if (mStrides > LAST_STRIDE) {
            mStrides -= Rings.strides(dt);
        } else {
            mInside += dt;
            if (mInside > 1.6) { press(); }
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        var fade = Kit.grey(mInside > 1.2 ? (1.6 - mInside) / 0.4 : 1.0);
        var stand = mStrides / Baked.STRIDES_PER_CELL.toFloat();
        var at = stand - mInside * 0.3;
        var sway = Math.sin(time * 1.3).toFloat() * 0.02 * mRings.focal;
        if (mInside == 0) {
            var open = (CELL_HALF / stand * mRings.focal).toNumber() + 1;
            dc.setClip(w / 2 - open, h / 2 - open, open * 2, open * 2);
        }
        for (var i = mLayers.size() - 1; i >= 0; i--) {
            var away = at + Baked.HALL_MIDDLES[i];
            var half = mRings.focal * (Baked.HALL_FROM + Baked.HALL_MIDDLES[i]) / away + 1;
            var box = Baked.HALL_BOXES[i];
            Kit.put(dc, mLayers[i], mLook, w / 2 - half + sway / away + box[0] * half * 2, h / 2 - half + box[1] * half * 2, box[2] * half * 2, box[3] * half * 2, fade);
        }
        dc.clearClip();
        if (mInside > 0) { return; }
        mRings.draw(dc, PLAIN, mStrides, -1);
        mRings.draw(dc, ARCH, mStrides, -1);
        for (var strides = mStrides - Baked.STRIDES_PER_CELL; strides >= -GONE_BY; strides -= Baked.STRIDES_PER_CELL) {
            mRings.draw(dc, PLAIN, strides, -1);
        }
    }
}
