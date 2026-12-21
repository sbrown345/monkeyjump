import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;

const BAY_WIDTH = 800;
const BAY_HEIGHT = 640;
const HORIZON = 200;
const FOCAL_LENGTH = 490.0;
const CAMERA_HEIGHT = 3.3;
const CAMERA_DISTANCE = 9.0;
const TAP_STEPS = 24;
const WALK_RADIUS = 3.45;
const TRUNK_CLEARANCE = 0.45;
const WALK_SPEED = 2.5;
const JUMP_MS = 640;
const SWIPE_STOPS = 3;

class BellwakeApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new BellwakeView();
        return [view, new BellwakeInput(view)];
    }
}

function hillHeight(dx as Float, dz as Float) as Float {
    var r2 = dx * dx + dz * dz;
    if (r2 >= Hill.BASE * Hill.BASE) { return 0.0; }
    if (r2 <= Hill.TOP * Hill.TOP) { return Hill.HEIGHT; }
    return Hill.HEIGHT * (Hill.BASE - Math.sqrt(r2).toFloat()) / (Hill.BASE - Hill.TOP);
}

class GroundPoint {
    var x as Float;
    var z as Float;
    var u as Number = 0;
    var v as Number = 0;
    var scale as Float = 0.0;
    var depth as Float = 0.0;
    var right as Float = 0.0;

    function initialize(worldX as Float, worldZ as Float) {
        x = worldX;
        z = worldZ;
    }

    function project(c as Float, s as Float) as Void {
        depth = CAMERA_DISTANCE + x * s + z * c;
        right = x * c - z * s;
        scale = FOCAL_LENGTH / depth;
        var height = hillHeight(x - Hill.X, z - Hill.Z);
        u = (BAY_WIDTH / 2 + scale * right + 0.5).toNumber();
        v = (HORIZON + scale * (CAMERA_HEIGHT - height) + 0.5).toNumber();
    }
}

class BellwakeView extends WatchUi.View {
    private var mBays as Array<WatchUi.BitmapResource>;
    private var mTurnFrames as Array<WatchUi.BitmapResource?>;
    private var mFoxes as Array<WatchUi.BitmapResource>;
    private var mTree as WatchUi.BitmapResource;
    var mFox as GroundPoint = new GroundPoint(0.0, -2.65);
    private var mWest as GroundPoint = new GroundPoint(-1.85, 0.35);
    private var mEast as GroundPoint = new GroundPoint(2.35, 1.55);

    var mIndex as Number = 0;
    private var mStep as Number = 0;
    private var mRemaining as Number = 0;
    private var mAngle as Float = 0.0;
    private var mCos as Float = 1.0;
    private var mSin as Float = 0.0;
    private var mHillRight as Float = Hill.X;
    private var mHillDepth as Float = CAMERA_DISTANCE + Hill.Z;
    private var mCropX as Number = 0;
    private var mCropY as Number = 0;

    private var mDirX as Float = 0.0;
    private var mDirZ as Float = 1.0;
    private var mHeading as Float = 0.0;
    private var mWalkDistance as Float = 0.0;
    private var mWalkStart as Number = 0;
    private var mStartX as Float = 0.0;
    private var mStartZ as Float = 0.0;
    private var mJumpStart as Number?;

    function initialize() {
        View.initialize();
        mTurnFrames = new [TurnArt.ids.size()] as Array<WatchUi.BitmapResource?>;
        mBays = loadFrames([
            Rez.Drawables.Bay0, Rez.Drawables.Bay1, Rez.Drawables.Bay2, Rez.Drawables.Bay3,
            Rez.Drawables.Bay4, Rez.Drawables.Bay5, Rez.Drawables.Bay6, Rez.Drawables.Bay7,
            Rez.Drawables.Bay8, Rez.Drawables.Bay9, Rez.Drawables.Bay10, Rez.Drawables.Bay11,
            Rez.Drawables.Bay12, Rez.Drawables.Bay13, Rez.Drawables.Bay14, Rez.Drawables.Bay15,
            Rez.Drawables.Bay16, Rez.Drawables.Bay17, Rez.Drawables.Bay18, Rez.Drawables.Bay19,
            Rez.Drawables.Bay20, Rez.Drawables.Bay21, Rez.Drawables.Bay22, Rez.Drawables.Bay23
        ] as Array<ResourceId>);
        mFoxes = loadFrames([
            Rez.Drawables.Fox0, Rez.Drawables.Fox1, Rez.Drawables.Fox2, Rez.Drawables.Fox3,
            Rez.Drawables.Fox4, Rez.Drawables.Fox5, Rez.Drawables.Fox6, Rez.Drawables.Fox7,
            Rez.Drawables.Fox8, Rez.Drawables.Fox9, Rez.Drawables.Fox10, Rez.Drawables.Fox11,
            Rez.Drawables.Fox12, Rez.Drawables.Fox13, Rez.Drawables.Fox14, Rez.Drawables.Fox15
        ] as Array<ResourceId>);
        mTree = Application.loadResource(Rez.Drawables.Tree) as WatchUi.BitmapResource;
    }

    private function loadFrames(ids as Array<ResourceId>) as Array<WatchUi.BitmapResource> {
        var count = ids.size();
        var frames = new [count] as Array<WatchUi.BitmapResource>;
        for (var i = 0; i < count; i++) {
            frames[i] = Application.loadResource(ids[i]) as WatchUi.BitmapResource;
        }
        return frames;
    }

    function turn(stops as Number) as Void {
        if (stops * mRemaining < 0) {
            mRemaining = mRemaining % TurnArt.STEPS;
        }
        var travel = mRemaining + stops * TurnArt.STEPS;
        if (travel.abs() <= 2 * SWIPE_STOPS * TurnArt.STEPS) {
            mRemaining = travel;
            WatchUi.requestUpdate();
        }
    }

    private function advanceCamera() as Void {
        var stride = mRemaining.abs() > (SWIPE_STOPS + 1) * TurnArt.STEPS ? 2 : 1;
        var delta = mRemaining > 0 ? stride : -stride;
        var count = mTurnFrames.size();
        mStep = (mStep + count + delta) % count;
        mRemaining -= delta;
        mIndex = mStep / TurnArt.STEPS;
        mAngle = mStep.toFloat() / TurnArt.STEPS * 2.0 * Math.PI / mBays.size();
        mCos = Math.cos(mAngle).toFloat();
        mSin = Math.sin(mAngle).toFloat();
        mHillRight = Hill.X * mCos - Hill.Z * mSin;
        mHillDepth = CAMERA_DISTANCE + Hill.X * mSin + Hill.Z * mCos;
    }

    private function turnFrame() as WatchUi.BitmapResource {
        var frame = mTurnFrames[mStep];
        if (frame == null) {
            frame = Application.loadResource(TurnArt.ids[mStep]) as WatchUi.BitmapResource;
            mTurnFrames[mStep] = frame;
        }
        return frame;
    }

    function jump() as Void {
        if (mJumpStart == null) {
            mJumpStart = System.getTimer();
            WatchUi.requestUpdate();
        }
    }

    private function groundDepth(k as Float, below as Number) as Float {
        var depthPerDrop = FOCAL_LENGTH / (below > 0 ? below : 1);
        var flat = CAMERA_HEIGHT * depthPerDrop;
        var top = (CAMERA_HEIGHT - Hill.HEIGHT) * depthPerDrop;
        if (top > mHillDepth + Hill.BASE || flat < mHillDepth - Hill.BASE) { return flat; }

        var near = top;
        var far = flat;
        for (var i = TAP_STEPS; i > 0; i--) {
            var height = Hill.HEIGHT * i / TAP_STEPS;
            var depth = (CAMERA_HEIGHT - height) * depthPerDrop;
            if (height <= hillHeight(k * depth - mHillRight, depth - mHillDepth)) {
                far = depth;
                break;
            }
            near = depth;
        }
        if (far == top) { return top; }
        for (var j = 0; j < 6; j++) {
            var mid = (near + far) * 0.5;
            var ground = hillHeight(k * mid - mHillRight, mid - mHillDepth);
            if (CAMERA_HEIGHT - mid / depthPerDrop > ground) { near = mid; }
            else { far = mid; }
        }
        return far;
    }

    function walkTo(x as Number, y as Number) as Void {
        var below = y + mCropY - HORIZON;
        var k = (x + mCropX - BAY_WIDTH / 2) / FOCAL_LENGTH;
        var depth = groundDepth(k, below);
        var right = k * depth;
        var forward = depth - CAMERA_DISTANCE;
        var radius = Math.sqrt(right * right + forward * forward).toFloat();
        if (radius > WALK_RADIUS) {
            right *= WALK_RADIUS / radius;
            forward *= WALK_RADIUS / radius;
        }
        var dx = right * mCos + forward * mSin - mFox.x;
        var dz = forward * mCos - right * mSin - mFox.z;
        mWalkDistance = Math.sqrt(dx * dx + dz * dz).toFloat();
        if (mWalkDistance > 0.0) {
            mDirX = dx / mWalkDistance;
            mDirZ = dz / mWalkDistance;
            mHeading = Math.atan2(dx, dz).toFloat();
            stopAtTrunk(mWest);
            stopAtTrunk(mEast);
            mWalkStart = System.getTimer();
            mStartX = mFox.x;
            mStartZ = mFox.z;
        }
        WatchUi.requestUpdate();
    }

    private function stopAtTrunk(tree as GroundPoint) as Void {
        var dx = tree.x - mFox.x;
        var dz = tree.z - mFox.z;
        var along = dx * mDirX + dz * mDirZ;
        var across = dx * mDirZ - dz * mDirX;
        var halfChordSq = TRUNK_CLEARANCE * TRUNK_CLEARANCE - across * across;
        if (along > 0.0 && halfChordSq > 0.0) {
            var hit = along - Math.sqrt(halfChordSq).toFloat();
            if (hit < mWalkDistance) { mWalkDistance = hit > 0.0 ? hit : 0.0; }
        }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var now = System.getTimer();
        var stride = 0;
        if (mWalkDistance > 0.0) {
            var elapsed = now - mWalkStart;
            var traveled = elapsed * WALK_SPEED / 1000.0;
            if (traveled >= mWalkDistance) {
                traveled = mWalkDistance;
                mWalkDistance = 0.0;
            } else {
                stride = (elapsed / 150) % 2;
            }
            mFox.x = mStartX + mDirX * traveled;
            mFox.z = mStartZ + mDirZ * traveled;
        }
        var lift = 0.0;
        var start = mJumpStart;
        if (start != null) {
            var t = (now - start).toFloat() / JUMP_MS;
            if (t >= 1.0) { mJumpStart = null; }
            else { lift = 4.0 * t * (1.0 - t); }
        }

        if (mRemaining != 0) { advanceCamera(); }
        mFox.project(mCos, mSin);
        mWest.project(mCos, mSin);
        mEast.project(mCos, mSin);
        mCropX = crop(mFox.u - dc.getWidth() / 2, BAY_WIDTH - dc.getWidth());
        mCropY = crop(mFox.v - 342, BAY_HEIGHT - dc.getHeight());
        var bay = mRemaining == 0 ? mBays[mIndex] : turnFrame();
        dc.drawScaledBitmap(-mCropX, -mCropY, BAY_WIDTH, BAY_HEIGHT, bay);

        var far = mWest.scale < mEast.scale ? mWest : mEast;
        var near = far == mWest ? mEast : mWest;
        if (far.scale <= mFox.scale) { drawTree(dc, far); }
        if (near.scale <= mFox.scale) { drawTree(dc, near); }
        var x = mFox.u - mCropX;
        var y = mFox.v - mCropY;
        var size = (1.1 * mFox.scale).toNumber();
        var facing = ((mHeading - mAngle) * 4.0 / Math.PI + 16.5).toNumber() % 8;
        var edge = clipAtHill(dc, mFox);
        var clipped = edge >= 0;
        var stream = Hill.WATER_Z + Hill.BEND * mFox.x * mFox.x;
        if (mFox.x.abs() > Hill.BRIDGE && (mFox.z - stream).abs() < Hill.BANK) {
            if (!clipped) {
                var ripple = mFox.scale * (0.39 + stride * 0.08);
                dc.setColor(0xCAFFFF, Graphics.COLOR_TRANSPARENT);
                dc.drawEllipse(x, y, ripple, ripple * 0.28);
                dc.setClip(0, 0, dc.getWidth(), y);
                clipped = true;
            }
            y += (0.14 * mFox.scale).toNumber();
        } else {
            dc.setFill(0x660D1920);
            dc.fillEllipse(x, y, mFox.scale * 0.32, mFox.scale * 0.09);
        }
        var ears = y - size - (lift * mFox.scale).toNumber();
        dc.drawScaledBitmap(x - size / 2, ears, size, size, mFoxes[facing * 2 + stride]);
        if (clipped) { dc.clearClip(); }
        if (far.scale > mFox.scale) { drawTree(dc, far); }
        if (near.scale > mFox.scale) { drawTree(dc, near); }

        if (edge >= 0 && ears > edge - size / 4) {
            var tip = ears - 14 - stride * 3;
            dc.setColor(0x512541, Graphics.COLOR_TRANSPARENT);
            dc.fillPolygon([[x - 11, tip - 13], [x + 11, tip - 13], [x, tip + 2]]);
            dc.setColor(0xFFDF38, Graphics.COLOR_TRANSPARENT);
            dc.fillPolygon([[x - 7, tip - 11], [x + 7, tip - 11], [x, tip - 1]]);
        }
        if (mRemaining != 0 || mWalkDistance > 0.0 || mJumpStart != null) {
            WatchUi.requestUpdate();
        }
    }

    private function crop(offset as Number, maxOffset as Number) as Number {
        if (offset < 0) { return 0; }
        return offset > maxOffset ? maxOffset : offset;
    }

    private function clipAtHill(dc as Graphics.Dc, point as GroundPoint) as Number {
        var k = point.right / point.depth;
        var rayLengthSq = 1.0 + k * k;
        var nearest = (mHillDepth + k * mHillRight) / rayLengthSq;
        if (point.depth <= nearest) { return -1; }
        var across = mHillRight - k * mHillDepth;
        var distanceSq = across * across / rayLengthSq;
        if (distanceSq >= Hill.BASE * Hill.BASE) { return -1; }

        var crest = nearest;
        var height = Hill.HEIGHT;
        var chordSq = Hill.TOP * Hill.TOP - distanceSq;
        if (chordSq > 0.0) {
            crest += Math.sqrt(chordSq / rayLengthSq).toFloat();
            if (point.depth <= crest) { return -1; }
        } else {
            height = hillHeight(k * nearest - mHillRight, nearest - mHillDepth);
        }
        var edge = (HORIZON + FOCAL_LENGTH * (CAMERA_HEIGHT - height) / crest + 0.5).toNumber();
        if (edge >= point.v) { return -1; }
        dc.setClip(0, 0, dc.getWidth(), edge - mCropY);
        return edge - mCropY;
    }

    private function drawTree(dc as Graphics.Dc, tree as GroundPoint) as Void {
        var w = (tree.scale * 2.5).toNumber();
        var h = (tree.scale * 3.3).toNumber();
        var x = tree.u - mCropX - w / 2;
        if (x < dc.getWidth() && x + w > 0) {
            var clipped = clipAtHill(dc, tree) >= 0;
            dc.drawScaledBitmap(x, tree.v - mCropY - h, w, h, mTree);
            if (clipped) { dc.clearClip(); }
        }
    }
}

class BellwakeInput extends WatchUi.InputDelegate {
    private var mView as BellwakeView;

    function initialize(view as BellwakeView) {
        InputDelegate.initialize();
        mView = view;
    }

    function onKey(event as WatchUi.KeyEvent) as Boolean {
        var key = event.getKey();
        if (key == WatchUi.KEY_UP) { mView.turn(1); }
        else if (key == WatchUi.KEY_DOWN) { mView.turn(-1); }
        else if (key == WatchUi.KEY_ENTER) { mView.jump(); }
        else if (key == WatchUi.KEY_ESC) { WatchUi.popView(WatchUi.SLIDE_IMMEDIATE); }
        else { return false; }
        return true;
    }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        var point = event.getCoordinates();
        mView.walkTo(point[0], point[1]);
        return true;
    }

    function onRelease(event as WatchUi.ClickEvent) as Boolean {
        return onTap(event);
    }

    function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
        var direction = event.getDirection();
        if (direction == WatchUi.SWIPE_LEFT) { mView.turn(SWIPE_STOPS); }
        else if (direction == WatchUi.SWIPE_RIGHT) { mView.turn(-SWIPE_STOPS); }
        else { return false; }
        return true;
    }
}
