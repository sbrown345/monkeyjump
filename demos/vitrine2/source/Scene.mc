import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

// Far enough that one flat transform holds the table, so nothing slides on it.
const EYE_DISTANCE = 24.0;
// Pictures decoded for each frame of the loading ring.
const PREPARED_AT_ONCE = 6;
// Enough for every prop to keep up while a finger turns the table.
const SWAPS_AT_ONCE = 2;
// A prop this many steps behind changes at once, however many have before it.
const FAR_BEHIND = 0.4;
// A book of palettes is 41 KB. Reading it takes twice that, and up to 48 KB more.
const ROOM_FOR_A_BOOK = 132000;
const TABLE_SIDE = 256;
const SHADOW_SIDE = 64;
const SHADOW_REACH = 0.16;
const SHADOW_GROWTH = 1.05;
const TABLE_TINTS = [0xC8AC88, 0x7C8CB0, 0xA08488] as Array<Number>;
const PEEL_ALL = 0;
const PEEL_MESH = 1;
const PEEL_NUMBERS = 2;
// How high over the table a placed lamp hangs. The pictures were lit from 48 degrees up, which this is at 0.8 away.
const LAMP_HEIGHT = 0.9;
const LAMP_SIDE = 64;
const GLOW_REACH = 1.7;
const LAMP_TINTS = [0xFFC478, 0x88B4FF, 0xFF7838] as Array<Number>;

// Every prop on the table, seen by one camera and lit by one lamp.
class Scene {
    var props as Array<Prop> = [] as Array<Prop>;
    var peeled as Number = PEEL_ALL;
    var mood as Number = 0;
    var swaps as Number = 0;
    // Where a placed lamp hangs, right and back of the middle. Without one the lamp is far off, the same way from everything.
    var lampAt as Array<Float>?;
    private var mLampYaw as Float = LAMP_YAW;
    private var mGlow as Graphics.BufferedBitmap?;
    private var mGlowLook as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode, :tintColor as Graphics.ColorType };
    // Everything that has stood here, in the order it was added. `props` is the part of it on show, from back to front.
    private var mStanding as Array<Prop> = [] as Array<Prop>;
    private var mKinds as Array<Kind?>;
    private var mPlaces as Array<Place> = layout();
    private var mIndexColours as Array<Number>;
    private var mLoaded as Number = 0;
    private var mMoods as Array<Number> = [] as Array<Number>;
    private var mUnlit as Number = 0;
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
    private var mUpY as Float = 1.0;
    private var mDepthX as Float = 0.0;
    private var mDepthY as Float = 0.0;
    private var mDepthZ as Float = 0.0;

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
        mGlowLook = {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR, :tintColor => LAMP_TINTS[0]};
        mShadowLook = {:transform => mMatrix, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    // One piece of loading a frame. The part done, from 0 to 1.
    function load() as Float {
        var places = mPlaces.size();
        var pieces = places + 1 + mKinds.size() * YAWS / PREPARED_AT_ONCE;
        if (mLoaded < places) {
            add(mPlaces[mLoaded]);
            props = mStanding.slice(0, null);
        } else if (mLoaded == places) {
            mTable = copy(Rez.Drawables.Table, TABLE_SIDE, Graphics.ALPHA_BLENDING_PARTIAL);
            mShadow = copy(Rez.Drawables.Shadow, SHADOW_SIDE, Graphics.ALPHA_BLENDING_FULL);
            mGlow = copy(Rez.Drawables.Glow, LAMP_SIDE, Graphics.ALPHA_BLENDING_FULL);
        } else {
            prepare((mLoaded - places - 1) * PREPARED_AT_ONCE);
        }
        mLoaded++;
        return mLoaded / pieces.toFloat();
    }

    private function add(place as Place) as Void {
        var kind = mKinds[place[0]];
        if (kind == null) {
            kind = new Kind(place[0], mood);
            mKinds[place[0]] = kind;
        }
        var prop = new Prop(kind, place, mIndexColours);
        mStanding.add(prop);
        aim(prop);
    }

    // Puts this many props on the table, or as many as there is room for.
    function crowd(many as Number) as Void {
        mUnlit = 0;
        mPlaces = crowded(many);
        mStanding = mStanding.slice(0, layout().size());
        for (var k = mStanding.size(); k < mPlaces.size(); k++) { add(mPlaces[k]); }
        props = mStanding.slice(0, null);
        relight();
    }

    // Decodes the row of pictures the scene starts in, so that a turning camera never waits for one.
    private function prepare(from as Number) as Void {
        var kind = mKinds[from / YAWS];
        var row = ((START_PITCH - PITCHES[0]) / TILT_STEP + 0.5).toNumber();
        for (var k = 0; k < props.size(); k++) {
            if (props[k].kind != kind) { continue; }
            for (var i = 0; i < PREPARED_AT_ONCE; i++) { props[k].copy(row * YAWS + from % YAWS + i); }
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
        tintTable();
        mMoods = [] as Array<Number>;
        for (var k = 0; k < mKinds.size(); k++) {
            if (mKinds[k] != null) { mMoods.add(k); }
        }
    }

    // Hangs the lamp over this point of the table, or far off again.
    function hang(at as Array<Float>?) as Void {
        lampAt = at;
        tintTable();
        for (var k = 0; k < mStanding.size(); k++) { aim(mStanding[k]); }
        relight();
    }

    // Swings the far lamp round.
    function swing(yaw as Float) as Void {
        mLampYaw = yaw;
        hang(null);
    }

    private function tintTable() as Void {
        var tint = TABLE_TINTS[mood];
        mTableLook[:tintColor] = lampAt == null ? tint : (tint >> 1) & 0x7F7F7F;
        mGlowLook[:tintColor] = LAMP_TINTS[mood];
    }

    private function aim(prop as Prop) as Void {
        var at = lampAt;
        if (at == null) {
            prop.aim(mLampYaw, Graphics.COLOR_WHITE);
            return;
        }
        var x = at[0] - prop.x;
        var y = at[1] - prop.y;
        var part = 1.25 / (0.75 + (x * x + y * y) * 0.4);
        var grey = part > 1 ? 255 : (part * 255).toNumber();
        prop.aim(Math.atan2(x, -y).toFloat(), grey * 0x10101);
    }

    // The point of the table drawn at this point of the screen, or null when it's off the table.
    function under(x as Number, y as Number) as Array<Float>? {
        var dx = x - mFloorX;
        var dy = y - mFloorY;
        var whole = mRightX * mBackY - mRightY * mBackX;
        var right = (dx * mBackY - dy * mBackX) / whole;
        var back = (dy * mRightX - dx * mRightY) / whole;
        return right * right + back * back > TABLE_RADIUS * TABLE_RADIUS ? null : [right, back] as Array<Float>;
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
        mUpY = upZ;
        mDepthX = sy * cp;
        mDepthY = -cy * cp;
        mDepthZ = sp;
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

    // Two pictures or one book of palettes a frame, so that no frame has to wait for many.
    function build() as Void {
        var plain = peeled == PEEL_NUMBERS;
        var list = props;
        var many = list.size();
        var done = 0;
        for (var n = 0; n < many; n++) {
            var prop = list[n];
            var stale = prop.stale;
            if (stale > 0 && (done < SWAPS_AT_ONCE || stale >= FAR_BEHIND)) {
                prop.swap();
                prop.light(plain);
                done++;
            }
        }
        swaps += done;
        if (done > 0) { return; }
        if (mMoods.size() > 0) {
            var k = mMoods[0];
            mMoods = mMoods.slice(1, null);
            var kind = mKinds[k] as Kind;
            kind.closeBook();
            if (System.getSystemStats().freeMemory < ROOM_FOR_A_BOOK) { letGoOfSheets(); }
            kind.loadMood(mood);
            relight();
        }
        while (mUnlit > 0) {
            mUnlit--;
            if (mStanding[mUnlit].light(plain)) { return; }
        }
    }

    private function letGoOfSheets() as Void {
        for (var k = 0; k < mKinds.size(); k++) {
            var kind = mKinds[k];
            if (kind != null) { kind.letGoOfSheets(); }
        }
    }

    // Goes round every prop again, one repaint a frame.
    private function relight() as Void { mUnlit = mStanding.size(); }

    function show(layer as Number) as Void {
        peeled = layer;
        relight();
    }

    function find(x as Number, y as Number) as Prop? {
        for (var k = props.size() - 1; k >= 0; k--) {
            if (props[k].hit(x, y)) { return props[k]; }
        }
        return null;
    }

    function draw(dc as Graphics.Dc) as Void {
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

        var at = lampAt;
        if (at != null) { drawGlow(dc, at); }
        var list = props;
        var many = list.size();
        var shadow = mShadow as Graphics.BufferedBitmap;
        var look = mShadowLook;
        for (var k = 0; k < many; k++) {
            var prop = list[k];
            var x = prop.shadowX;
            var y = prop.shadowY;
            var part = prop.shadowPart;
            matrix.setMatrix([rightX * part, -backX * part, floorX + rightX * x + backX * y, rightY * part, -backY * part, floorY + rightY * x + backY * y]);
            dc.drawBitmap2(0, 0, shadow, look);
        }
        var lines = peeled == PEEL_MESH;
        var lampDepth = at == null ? 99.0 : at[0] * mDepthX + at[1] * mDepthY + LAMP_HEIGHT * mDepthZ;
        for (var k = 0; k < many; k++) {
            if (list[k].depth > lampDepth) {
                drawLamp(dc, at as Array<Float>);
                lampDepth = 99.0;
            }
            list[k].draw(dc, lines);
        }
        if (at != null && lampDepth < 99) { drawLamp(dc, at); }
    }

    private function drawGlow(dc as Graphics.Dc, at as Array<Float>) as Void {
        // Kept to the table, because there is nothing beside it to light.
        var reach = TABLE_RADIUS * 1.1 - Math.sqrt(at[0] * at[0] + at[1] * at[1]).toFloat();
        if (reach > GLOW_REACH) { reach = GLOW_REACH; }
        var part = 2 * reach / LAMP_SIDE;
        var x = at[0] - reach;
        var y = at[1] + reach;
        mMatrix.setMatrix([mRightX * part, -mBackX * part, mFloorX + mRightX * x + mBackX * y, mRightY * part, -mBackY * part, mFloorY + mRightY * x + mBackY * y]);
        dc.drawBitmap2(0, 0, mGlow as Graphics.BufferedBitmap, mGlowLook);
    }

    private function drawLamp(dc as Graphics.Dc, at as Array<Float>) as Void {
        var x = mFloorX + mRightX * at[0] + mBackX * at[1];
        var y = mFloorY + mRightY * at[0] + mBackY * at[1] - LAMP_HEIGHT * mUpY;
        var part = mUpY * 0.6 / LAMP_SIDE;
        mMatrix.setMatrix([part, 0.0, x - part * LAMP_SIDE / 2, 0.0, part, y - part * LAMP_SIDE / 2]);
        dc.drawBitmap2(0, 0, mGlow as Graphics.BufferedBitmap, mGlowLook);
        dc.setColor(0xFFF4E0, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(x, y, mUpY * 0.05);
    }
}
