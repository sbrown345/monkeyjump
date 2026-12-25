import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const SPARKS = 9;
const BURST_FRAMES = 4;

// The floor is one buffer that is never redrawn, so a scorch mark costs one small draw and then nothing.
class Arena extends Curio {
    private var mFloor as Graphics.BufferedBitmap;
    private var mBursts as Array<Graphics.BufferedBitmap>;
    private var mScorch as Graphics.BufferedBitmap;
    private var mGlow as Graphics.BufferedBitmap;
    private var mLook as Looks = Kit.looks();
    private var mNext as Number = 0;
    private var mSince as Float = 0.0;
    private var mX as Array<Float> = new Array<Float>[SPARKS];
    private var mY as Array<Float> = new Array<Float>[SPARKS];
    private var mAge as Array<Float> = new Array<Float>[SPARKS];
    private var mSpin as Array<Float> = new Array<Float>[SPARKS];

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mFloor = Kit.solid(Rez.Drawables.Arena);
        mBursts = Kit.cutouts(Baked.burst(), Graphics.ALPHA_BLENDING_FULL);
        mScorch = Kit.cutout(Rez.Drawables.Scorch, Graphics.ALPHA_BLENDING_FULL);
        mGlow = Kit.cutout(Rez.Drawables.Glow, Graphics.ALPHA_BLENDING_FULL);
        for (var i = 0; i < SPARKS; i++) {
            mX[i] = 0.0;
            mY[i] = 0.0;
            mAge[i] = 9.0;
            mSpin[i] = 0.0;
        }
    }

    function press() as Void { mFloor = Kit.solid(Rez.Drawables.Arena); }

    function tap(x as Number, y as Number) as Void { strike(x.toFloat(), y.toFloat()); }

    private function strike(x as Float, y as Float) as Void {
        var i = mNext;
        mNext = (i + 1) % SPARKS;
        mX[i] = x;
        mY[i] = y;
        mAge[i] = 0.0;
        mSpin[i] = Kit.roll() * TURN;
        Kit.spin(mFloor.getDc(), mScorch, mLook, x, y, 0.5 + Kit.roll() * 0.6, mSpin[i], 0xFFFFFF);
    }

    function update(dt as Float) as Void {
        for (var i = 0; i < SPARKS; i++) { mAge[i] += dt; }
        mSince += dt;
        if (mSince > 0.22) {
            mSince = 0.0;
            var out = Math.sqrt(Kit.roll()) * w * 0.4;
            var way = Kit.roll() * TURN;
            strike((w / 2 + Math.cos(way) * out).toFloat(), (h / 2 + Math.sin(way) * out).toFloat());
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.drawBitmap(0, 0, mFloor);
        for (var i = 0; i < SPARKS; i++) {
            var age = mAge[i];
            if (age > 1.1) { continue; }
            if (age < 0.18) {
                var size = 90 + age * 700;
                Kit.put(dc, mGlow, mLook, mX[i] - size / 2, mY[i] - size / 2, size, size, 0xFFF0C8);
            } else {
                Kit.put(dc, mGlow, mLook, mX[i] - 34, mY[i] - 34, 68.0, 68.0, Kit.mix(0xFF5010, 0x400800, (age - 0.18)));
            }
            var frame = (age * 7).toNumber();
            if (frame < BURST_FRAMES) {
                Kit.spin(dc, mBursts[frame], mLook, mX[i], mY[i], 1.5 + age * 2.6, mSpin[i], Kit.mix(0xFFF0B0, 0xFF5010, age * 1.8));
            }
        }
    }
}

const FAR = 0;
const LANTERN = 1;
const FLOWERS = 2;
const LAYER_TOPS = [0.0, 0.26, 0.44] as Array<Float>;
const BLUR_LEVELS = 3;
const BOKEH = [[60, 150, 0xFFB060], [118, 96, 0xFF6050], [170, 188, 0xFFE0A0], [292, 120, 0xFFC070], [338, 178, 0x70C8FF], [392, 132, 0xFFB060], [246, 84, 0xFFE0A0], [414, 206, 0xFF6050], [92, 214, 0xFFC070], [204, 132, 0x70C8FF]] as Array<Array<Number>>;

// A lens pull: three layers, each saved sharp, soft and very soft at half and a quarter of the size.
class Focus extends Curio {
    private var mLayers as Array<Array<Graphics.BufferedBitmap>>;
    private var mLook as Looks = Kit.looks();
    private var mAt as Float = 2.0;
    private var mGoal as Float = 2.0;
    private var mHeld as Float = 0.0;

    function initialize(wide as Number, high as Number) {
        Curio.initialize(wide, high);
        mLayers = [
            Kit.cutouts(Baked.focusfar(), Graphics.ALPHA_BLENDING_PARTIAL),
            Kit.cutouts(Baked.focusmid(), Graphics.ALPHA_BLENDING_FULL),
            Kit.cutouts(Baked.focusnear(), Graphics.ALPHA_BLENDING_FULL)
        ];
    }

    function press() as Void {
        mGoal = mGoal < 0.5 ? 2.0 : mGoal - 1;
        mHeld = 0.0;
    }

    function update(dt as Float) as Void {
        mHeld += dt;
        if (mHeld > 2.6) { press(); }
        mAt += (mGoal - mAt) * dt * 4;
    }

    function draw(dc as Graphics.Dc) as Void {
        var sway = Math.sin(time * 0.7).toFloat();
        for (var layer = FAR; layer <= FLOWERS; layer++) {
            var off = (mAt - layer).abs();
            var level = (off * 1.3 + 0.3).toNumber();
            if (level >= BLUR_LEVELS) { level = BLUR_LEVELS - 1; }
            var picture = mLayers[layer][level];
            // A lens breathes: what drifts out of focus also grows a little.
            var zoom = 1.06 + off * 0.02;
            var wide = w * zoom;
            var x = (w - wide) / 2 + sway * (layer == FAR ? 3 : layer == LANTERN ? 9 : 22) * (layer == FAR ? 1 : 1);
            var y = (h - wide) / 2 + LAYER_TOPS[layer] * wide;
            Kit.put(dc, picture, mLook, x, y, wide, wide * picture.getHeight() / picture.getWidth(), 0xFFFFFF);
            if (layer == FAR && off > 0.25) { bokeh(dc, off, x); }
        }
    }

    private function bokeh(dc as Graphics.Dc, off as Float, shift as Float) as Void {
        var size = 4 + off * 13;
        var alpha = (150 - off * 45).toNumber() << 24;
        for (var i = 0; i < BOKEH.size(); i++) {
            var spot = BOKEH[i];
            dc.setFill(alpha | spot[2]);
            dc.fillCircle(spot[0] + shift + 14, spot[1] + 40, size + i % 3 * 2);
        }
    }
}
