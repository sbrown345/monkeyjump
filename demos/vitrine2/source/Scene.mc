import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

// Far enough that one flat transform holds the table, so nothing slides on it.
const EYE_DISTANCE = 24.0;
// Pictures decoded for each frame of the loading ring.
const PREPARED_AT_ONCE = 6;
const START_ROW = 1;
// Enough for every prop to keep up while a finger turns the table.
const SWAPS_AT_ONCE = 2;
// A prop this many steps behind changes at once, however many have before it.
const FAR_BEHIND = 0.4;
const TABLE_SIDE = 256;
const SHADOW_SIDE = 64;
const SHADOW_REACH = 0.16;
const SHADOW_GROWTH = 1.05;
const TABLE_TINTS = [0xC8AC88, 0x7C8CB0, 0xA08488] as Array<Number>;
const PEEL_ALL = 0;
const PEEL_MESH = 1;
const PEEL_NUMBERS = 2;
const PEELS = 3;

// Every prop on the table, seen by one camera and lit by one lamp.
class Scene {
    var props as Array<Prop> = [] as Array<Prop>;
    var peeled as Number = PEEL_ALL;
    var mood as Number = 0;
    var swaps as Number = 0;
    private var mKinds as Array<Kind?>;
    private var mPlaces as Array<Place> = layout();
    private var mIndexColours as Array<Number>;
    private var mLoaded as Number = 0;
    private var mMoods as Array<Number> = [] as Array<Number>;
    private var mNextLit as Number = 0;
    private var mTable as Graphics.BufferedBitmap?;
    private var mShadow as Graphics.BufferedBitmap?;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mTableLook as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode, :tintColor as Graphics.ColorType };
    private var mShadowLook as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode };
    private var mMiddleX as Float;
    private var mMiddleY as Float;
    private var mUnit as Float;
    // The floor under the camera, set by look(): where its middle lands, and a step to the right and a step back.
    private var mFloorX as Float = 0.0;
    private var mFloorY as Float = 0.0;
    private var mRightX as Float = 1.0;
    private var mRightY as Float = 0.0;
    private var mBackX as Float = 0.0;
    private var mBackY as Float = 1.0;

    function initialize(width as Number, height as Number) {
        mMiddleX = width / 2.0;
        mMiddleY = height / 2.0;
        mUnit = height * 0.225;
        mKinds = new Array<Kind?>[SIDES.size()];
        mIndexColours = new Array<Number>[256];
        for (var i = 0; i < 256; i++) {
            mIndexColours[i] = ((i >> 5) << 21) | (((i >> 2) & 7) << 13) | ((i & 3) << 6);
        }
        mTableLook = {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR, :tintColor => TABLE_TINTS[0]};
        mShadowLook = {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    // One piece of loading a frame. The part done, from 0 to 1.
    function load() as Float {
        var places = mPlaces.size();
        var pieces = places + 1 + mKinds.size() * YAWS / PREPARED_AT_ONCE;
        if (mLoaded < places) {
            var place = mPlaces[mLoaded];
            var kind = mKinds[place[0]];
            if (kind == null) {
                kind = new Kind(place[0], mood);
                mKinds[place[0]] = kind;
            }
            props.add(new Prop(kind, place, mIndexColours));
        } else if (mLoaded == places) {
            mTable = copy(Rez.Drawables.Table, TABLE_SIDE, Graphics.ALPHA_BLENDING_PARTIAL);
            mShadow = copy(Rez.Drawables.Shadow, SHADOW_SIDE, Graphics.ALPHA_BLENDING_FULL);
        } else {
            prepare((mLoaded - places - 1) * PREPARED_AT_ONCE);
        }
        mLoaded++;
        return mLoaded / pieces.toFloat();
    }

    // Decodes the row of pictures the scene starts in, so that a turning camera never waits for one.
    private function prepare(from as Number) as Void {
        var kind = mKinds[from / YAWS];
        for (var k = 0; k < props.size(); k++) {
            if (props[k].kind != kind) { continue; }
            for (var i = 0; i < PREPARED_AT_ONCE; i++) { props[k].copy(START_ROW * YAWS + from % YAWS + i); }
            return;
        }
    }

    private function copy(id as ResourceId, side as Number, alpha as Graphics.AlphaBlending) as Graphics.BufferedBitmap {
        var out = Graphics.createBufferedBitmap({:width => side, :height => side, :alphaBlending => alpha}).get() as Graphics.BufferedBitmap;
        var dc = out.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.drawBitmap(0, 0, WatchUi.loadResource(id) as WatchUi.BitmapResource);
        return out;
    }

    // The props change one kind at a time, because each palette book takes a while to read.
    function nextMood() as Void {
        mood = (mood + 1) % MOODS.size();
        mTableLook[:tintColor] = TABLE_TINTS[mood];
        mMoods = [] as Array<Number>;
        for (var k = 0; k < mKinds.size(); k++) {
            if (mKinds[k] != null) { mMoods.add(k); }
        }
    }

    function peel() as Void {
        peeled = (peeled + 1) % PEELS;
    }

    function look(yaw as Float, pitch as Float, at as Array<Float>, zoom as Float) as Void {
        var cy = Math.cos(yaw).toFloat();
        var sy = Math.sin(yaw).toFloat();
        var cp = Math.cos(pitch).toFloat();
        var sp = Math.sin(pitch).toFloat();
        var unit = mUnit * zoom;
        var acrossX = cy * unit;
        var acrossY = sy * unit;
        var upX = -sy * sp * unit;
        var upY = cy * sp * unit;
        var upZ = cp * unit;
        var middleX = mMiddleX - at[0] * acrossX - at[1] * acrossY;
        var middleY = mMiddleY + at[0] * upX + at[1] * upY + at[2] * upZ;
        mFloorX = middleX;
        mFloorY = middleY;
        mRightX = acrossX;
        mRightY = -upX;
        mBackX = acrossY;
        mBackY = -upY;
        var turnBy = 1 / (unit * EYE_DISTANCE * cp);
        var tiltBy = 1 / (unit * EYE_DISTANCE);
        var list = props;
        var many = list.size();
        for (var k = 0; k < many; k++) {
            var prop = list[k];
            var x = prop.x;
            var y = prop.y;
            var z = prop.z;
            var atX = middleX + x * acrossX + y * acrossY;
            var atY = middleY - x * upX - y * upY - z * upZ;
            var depth = (x * sy - y * cy) * cp + z * sp;
            prop.depth = depth;
            // Off the middle of the screen the camera sees a little of a prop's other side.
            prop.place(atX, atY, unit, yaw - (atX - mMiddleX) * turnBy, pitch + (atY - mMiddleY) * tiltBy);
            var j = k - 1;
            while (j >= 0 && list[j].depth > depth) {
                list[j + 1] = list[j];
                j--;
            }
            list[j + 1] = prop;
        }
    }

    // The prop whose picture is furthest from the right one.
    private function latest() as Prop? {
        var late = null as Prop?;
        var most = 0.0;
        var list = props;
        for (var k = 0; k < list.size(); k++) {
            var stale = list[k].stale;
            if (stale > most) {
                most = stale;
                late = list[k];
            }
        }
        return late;
    }

    // Two pictures or one book of palettes a frame, so that no frame has to wait for many.
    function build(lamp as Float) as Void {
        var plain = peeled == PEEL_NUMBERS;
        var swapped = false;
        for (var n = 0; n < props.size(); n++) {
            var late = latest();
            if (late == null || (n >= SWAPS_AT_ONCE && late.stale < FAR_BEHIND)) { break; }
            late.swap();
            late.light(lamp, plain);
            swaps++;
            swapped = true;
        }
        if (swapped) { return; }
        if (mMoods.size() > 0) {
            var k = mMoods[0];
            mMoods = mMoods.slice(1, null);
            (mKinds[k] as Kind).loadMood(mood);
        }
        for (var tries = 0; tries < props.size(); tries++) {
            mNextLit = (mNextLit + 1) % props.size();
            if (props[mNextLit].light(lamp, plain)) { return; }
        }
    }

    function find(x as Number, y as Number) as Prop? {
        for (var k = props.size() - 1; k >= 0; k--) {
            if (props[k].hit(x, y)) { return props[k]; }
        }
        return null;
    }

    function draw(dc as Graphics.Dc, lamp as Float) as Void {
        dc.setColor(0xFF4060, Graphics.COLOR_BLACK);
        dc.clear();
        var rightX = mRightX;
        var rightY = mRightY;
        var backX = mBackX;
        var backY = mBackY;
        var floorX = mFloorX;
        var floorY = mFloorY;
        var matrix = mMatrix;
        var texel = 2 * TABLE_RADIUS / TABLE_SIDE;
        matrix.setMatrix([rightX * texel, -backX * texel, floorX - (rightX - backX) * TABLE_RADIUS, rightY * texel, -backY * texel, floorY - (rightY - backY) * TABLE_RADIUS]);
        dc.drawBitmap2(0, 0, mTable as Graphics.BufferedBitmap, mTableLook);

        var list = props;
        var many = list.size();
        var shadow = mShadow as Graphics.BufferedBitmap;
        var look = mShadowLook;
        var awayX = -Math.sin(lamp).toFloat() * SHADOW_REACH;
        var awayY = Math.cos(lamp).toFloat() * SHADOW_REACH;
        for (var k = 0; k < many; k++) {
            var prop = list[k];
            var size = prop.size;
            var reach = prop.kind.half * size * SHADOW_GROWTH;
            var x = prop.x + awayX * size;
            var y = prop.y + awayY * size;
            var part = 2 * reach / SHADOW_SIDE;
            matrix.setMatrix([rightX * part, -backX * part, floorX + rightX * (x - reach) + backX * (y + reach), rightY * part, -backY * part, floorY + rightY * (x - reach) + backY * (y + reach)]);
            dc.drawBitmap2(0, 0, shadow, look);
        }
        var lines = peeled == PEEL_MESH;
        for (var k = 0; k < many; k++) { list[k].draw(dc, lines); }
    }
}
