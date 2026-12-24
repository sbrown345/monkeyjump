import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

const VAULT_KEY_X = .75;
const VAULT_KEY_Z = 6.9;
const VAULT_KEEPER_X = -1.62;
const VAULT_KEEPER_Z = 6.55;

class LanternApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
        System.println("#LANTERN start");
    }
    function getInitialView() {
        var view = new LanternView();
        return [view, new LanternInput(view)];
    }
}

enum LanternQuest {
    InHall,
    FindKey,
    CarryKey,
    GateOpen,
    Escaped
}

class LanternView extends WatchUi.View {
    var mOnDone = null;
    var mTrial = 0;
    var mBuffers;
    var mFront = 0;
    var mTimer;
    var mTransform;
    var mScale;
    var mFace = -1;
    var mStart = null;
    var mReport = null;
    var mPlayer = 0.0;
    var mPlayerZ = 5.0;
    var mHeading = 0.0;
    var mTargetHeading = 0.0;
    var mStride = 0;
    var mStepDirection = 1;
    var mDestination = null;
    var mWalkTimer;
    var mEffectsTimer;
    // Camera is [world x, world z, sine of yaw, cosine of yaw].
    var mCamera = [0.0, 0.0, 0.0, 1.0];
    var mPendingCamera;
    var mBaked = false;
    var mBackground;
    var mBakes;
    var mGlow;
    var mKeeper;
    var mClueUntil = 0;
    var mGlowTransform;
    var mGlowOptions;
    var mQuest = InHall;
    var mChangingRoom = false;
    var mSceneFaces = LANTERN_FACES;
    var mGateOpenedAt = 0;

    function initialize() {
        View.initialize();
        mTimer = new Timer.Timer();
        mWalkTimer = new Timer.Timer();
        mEffectsTimer = new Timer.Timer();
        mTransform = new Graphics.AffineTransform();
        mTransform.setToScale(2.0, 2.0);
        mScale = { :transform => mTransform };
        mBakes = [Rez.Drawables.ViewLeft, Rez.Drawables.ViewMiddle, Rez.Drawables.ViewRight];
        mGlowTransform = new Graphics.AffineTransform();
        mGlowOptions = { :transform => mGlowTransform };
    }

    function onLayout(dc) {
        if (mBuffers != null) { return; }
        mBuffers = [
            Graphics.createBufferedBitmap({:width => 233, :height => 233}).get(),
            Graphics.createBufferedBitmap({:width => 233, :height => 233}).get()
        ];
        mGlow = WatchUi.loadResource(Rez.Drawables.LanternGlow);
        mKeeper = WatchUi.loadResource(Rez.Drawables.LanternKeeper);
        if (mOnDone == null) {
            recenter(false);
        } else {
            mTimer.start(method(:nextTrial), 100, false);
        }
    }

    function onShow() {
        if (mOnDone == null) {
            mEffectsTimer.start(method(:refreshEffects), 150, true);
            if ((mChangingRoom || mBackground == null) && mFace < 0) { recenter(false); }
        }
    }

    function refreshEffects() {
        WatchUi.requestUpdate();
    }

    function onHide() {
        mEffectsTimer.stop();
        mTimer.stop();
        mWalkTimer.stop();
        mStride = 0;
        mDestination = null;
        mFace = -1;
        mStart = null;
        mReport = null;
    }

    function turn(delta) {
        if (mChangingRoom) { return; }
        mDestination = null;
        mTargetHeading = mTargetHeading + delta;
        mTargetHeading = clamp(mTargetHeading, -1.48, 1.48);
        if (mStride == 0) { mWalkTimer.start(method(:walk), 50, true); }
        mStride = 6;
    }

    function walkForward() as Void {
        mStepDirection = 1;
        turn(0);
    }

    function walkBack() as Void {
        mStepDirection = -1;
        turn(0);
    }

    function turnInPlace(delta) {
        mStepDirection = 0;
        turn(delta);
    }

    function walkToScreen(x as Lang.Number, y as Lang.Number) as Void {
        if (mChangingRoom || mBackground == null || y <= 182) { return; }
        var depth = 274.0 * 1.58 / (y - 182);
        var across = (x - 232) * depth / 274.0;
        var targetX = mCamera[0] + across * mCamera[3] + depth * mCamera[2];
        var targetZ = mCamera[1] + depth * mCamera[3] - across * mCamera[2];
        var limit = 11.5;
        if (mQuest == InHall) { limit = 8.95; }
        if (mQuest == FindKey || mQuest == CarryKey) { limit = 10.15; }
        targetX = clamp(targetX, -3.05, 3.05);
        targetZ = clamp(targetZ, 2.15, limit);
        if (mQuest == InHall && targetX.abs() > 1.09 && targetZ > 8.45) {
            targetZ = 8.45;
        }
        if (mStride == 0) { mWalkTimer.start(method(:walk), 50, true); }
        mDestination = [targetX, targetZ];
        var dx = targetX - mPlayer;
        var dz = targetZ - mPlayerZ;
        if (dx * dx + dz * dz > .03) {
            mTargetHeading = clamp(Math.atan2(dx, dz), -1.48, 1.48);
        }
        mStride = 1;
        WatchUi.requestUpdate();
    }

    function clamp(value, low, high) {
        if (value < low) { return low; }
        if (value > high) { return high; }
        return value;
    }

    function stepToDestination() {
        var dx = mDestination[0] - mPlayer;
        var dz = mDestination[1] - mPlayerZ;
        var length = Math.sqrt(dx * dx + dz * dz);
        if (length <= .17) {
            mPlayer = mDestination[0];
            mPlayerZ = mDestination[1];
            mDestination = null;
            mStride = 0;
            return;
        }
        mPlayer += dx * .17 / length;
        mPlayerZ += dz * .17 / length;
        mHeading += (mTargetHeading - mHeading) * .25;
        mStride = mStride == 1 ? 2 : 1;
    }

    function walk() {
        var oldZ = mPlayerZ;
        if (mDestination != null) {
            stepToDestination();
        } else {
            mHeading += (mTargetHeading - mHeading) / mStride;
            mPlayer = clamp(mPlayer + Math.sin(mHeading) * .17 * mStepDirection, -3.05, 3.05);
            mPlayerZ = clamp(mPlayerZ + Math.cos(mHeading) * .17 * mStepDirection, 2.15, 11.5);
            mStride--;
        }
        if (mQuest == InHall && oldZ <= 8.45 && mPlayerZ > 8.45 && mPlayer.abs() > 1.09) {
            mPlayerZ = 8.45;
            mDestination = null;
            mStride = 0;
        }
        if (mQuest == InHall && mPlayerZ >= 8.9 && mPlayer.abs() <= 1.09) {
            enterRoom(FindKey, LANTERN_VAULT_FACES);
            System.println("#QUEST vault");
            return;
        }
        if (mQuest == FindKey || mQuest == CarryKey || (mQuest == GateOpen && mPlayer.abs() > 1.05)) {
            if (mPlayerZ > 10.15) {
                mPlayerZ = 10.15;
                mDestination = null;
                mStride = 0;
            }
        } else if (mQuest == GateOpen && mPlayerZ > 11.1) {
            mQuest = Escaped;
            System.println("#QUEST escaped");
        }
        if (mQuest == Escaped && mPlayerZ > 11.5) { mPlayerZ = 11.5; }
        if (mStride == 0) { mWalkTimer.stop(); }
        WatchUi.requestUpdate();
    }

    function enterRoom(quest, faces) {
        mQuest = quest;
        mChangingRoom = true;
        mSceneFaces = faces;
        mBaked = false;
        mPlayer = 0.0;
        mPlayerZ = 5.0;
        mHeading = 0.0;
        mTargetHeading = 0.0;
        mStride = 0;
        mWalkTimer.stop();
        mDestination = null;
        recenter(false);
    }

    function centerView() as Void {
        if (mChangingRoom || mFace >= 0) { return; }
        mWalkTimer.stop();
        mDestination = null;
        mStride = 0;
        mHeading = mTargetHeading;
        recenter(true);
        WatchUi.requestUpdate();
    }

    function selectAction() {
        if (mChangingRoom) { return; }
        if (mQuest == FindKey && nearKey()) {
            mQuest = CarryKey;
            System.println("#QUEST key");
            WatchUi.requestUpdate();
        } else if (mQuest == FindKey && nearKeeper()) {
            mClueUntil = System.getTimer() + 3200;
            System.println("#QUEST clue");
            WatchUi.requestUpdate();
        } else if (mQuest == CarryKey && nearGate()) {
            mQuest = GateOpen;
            mGateOpenedAt = System.getTimer();
            System.println("#QUEST gate");
            WatchUi.requestUpdate();
        } else if (mQuest == Escaped) {
            enterRoom(InHall, LANTERN_FACES);
            WatchUi.requestUpdate();
        } else {
            centerView();
        }
    }

    function nearGate() { return mPlayerZ >= 9.35 && mPlayer.abs() <= 1.3; }

    function nearKeeper() {
        return (mPlayer - VAULT_KEEPER_X).abs() < .8 && (mPlayerZ - VAULT_KEEPER_Z).abs() < .85;
    }

    function nearKey() { return (mPlayerZ - VAULT_KEY_Z).abs() < .9 && (mPlayer - VAULT_KEY_X).abs() < 1.25; }

    function cameraSpace(x, y, z, camera) {
        var dx = x - camera[0];
        var dz = z - camera[1];
        return [dx * camera[3] - dz * camera[2], 1.58 - y, dx * camera[2] + dz * camera[3]];
    }

    function project(point) {
        var factor = 137.0 / point[2];
        return [116 + factor * point[0], 91 + factor * point[1], factor];
    }

    function addVertex(points, point) {
        var pixel = project(point);
        points.add([pixel[0].toNumber(), pixel[1].toNumber()]);
    }

    function projectFace(face) {
        var camera = mPendingCamera;
        var cx = camera[0];
        var cz = camera[1];
        var sine = camera[2];
        var cosine = camera[3];
        var points = [];
        var count = face.size();
        for (var i = 1; i < count; i += 3) {
            var x = face[i] - cx;
            var z = face[i + 2] - cz;
            var depth = x * sine + z * cosine;
            if (depth < .55) { return clippedFace(face); }
            var scale = 137.0 / depth;
            points.add([(116 + scale * (x * cosine - z * sine)).toNumber(),
                        (91 + scale * (1.58 - face[i + 1])).toNumber()]);
        }
        return points;
    }

    function clippedFace(face) {
        var points = [];
        var last = face.size() - 3;
        var previous = cameraSpace(face[last], face[last + 1], face[last + 2], mPendingCamera);
        for (var i = 1; i < face.size(); i += 3) {
            var current = cameraSpace(face[i], face[i + 1], face[i + 2], mPendingCamera);
            var visible = current[2] >= .55;
            if (visible != (previous[2] >= .55)) {
                var f = (.55 - previous[2]) / (current[2] - previous[2]);
                addVertex(points, [
                    previous[0] + f * (current[0] - previous[0]),
                    previous[1] + f * (current[1] - previous[1]),
                    .55
                ]);
            }
            if (visible) { addVertex(points, current); }
            previous = current;
        }
        return points;
    }

    function recenter(measure) {
        mTimer.stop();
        mFace = -1;
        mReport = null;
        mStart = measure ? System.getTimer() : null;
        if (mOnDone != null && mBaked) {
            var index = mTargetHeading < -.11 ? 0 : (mTargetHeading > .11 ? 2 : 1);
            mBackground = WatchUi.loadResource(mBakes[index]);
            var yaw = (index - 1) * .22;
            mCamera = [-(index - 1) * .75, 0.0, Math.sin(yaw), Math.cos(yaw)];
            mReport = "baked";
            WatchUi.requestUpdate();
            return;
        }
        var sine = Math.sin(mTargetHeading);
        var cosine = Math.cos(mTargetHeading);
        var distance = 5.0;
        if (cosine > .01) { distance = clamp(distance, 0, (mPlayerZ - .55) / cosine); }
        if (sine > .01) { distance = clamp(distance, 0, (mPlayer + 3.75) / sine); }
        if (sine < -.01) { distance = clamp(distance, 0, (3.75 - mPlayer) / -sine); }
        mPendingCamera = [mPlayer - distance * sine, mPlayerZ - distance * cosine, sine, cosine];
        mFace = 0;
        mTimer.start(method(:renderSlice), 50, true);
    }

    function nextTrial() {
        mBaked = (mTrial % 2) == 1 && mTrial < 10;
        if (mTrial >= 10) {
            mQuest = FindKey;
            mSceneFaces = LANTERN_VAULT_FACES;
        }
        var side = ((mTrial / 2) % 2 == 0) ? 1 : -1;
        mPlayer = side * .35;
        mPlayerZ = 5.8;
        mHeading = side * .26;
        mTargetHeading = mHeading;
        recenter(true);
    }

    function renderSlice() {
        var dc = mBuffers[1 - mFront].getDc();
        if (mFace == 0) {
            dc.setColor(0x172733, 0x172733);
            dc.clear();
            dc.setColor(0x314049, Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(0, 152, 233, 81);
        }
        var end = mFace + (mSceneFaces.size() + 5) / 6;
        if (end > mSceneFaces.size()) { end = mSceneFaces.size(); }
        for (; mFace < end; mFace++) {
            var face = mSceneFaces[mFace];
            var points = projectFace(face);
            if (points.size() >= 3) {
                dc.setColor(face[0], Graphics.COLOR_TRANSPARENT);
                dc.fillPolygon(points);
            }
        }
        if (mFace == mSceneFaces.size()) {
            if (mQuest == InHall) {
                drawHallProps(dc);
                drawHallGlows(dc, mPendingCamera);
            }
            if (mPendingCamera[1] > 1.35) {
                var entryFaces = [
                    [0x172733, -3.95, 3.7, 1.35, 3.95, 3.7, 1.35, 3.95, 3.7, 2.25, -3.95, 3.7, 2.25],
                    [0x384653, -3.95, 0.0, 1.35, -3.95, 0.0, 2.25, -3.95, 3.7, 2.25, -3.95, 3.7, 1.35],
                    [0x465562, 3.95, 0.0, 1.35, 3.95, 0.0, 2.25, 3.95, 3.7, 2.25, 3.95, 3.7, 1.35],
                    [0x263c48, -3.95, 0.0, 1.35, 3.95, 0.0, 1.35, 3.95, 3.7, 1.35, -3.95, 3.7, 1.35]
                ];
                for (var entry = 0; entry < entryFaces.size(); entry++) {
                    var entryFace = entryFaces[entry];
                    var outline = clippedFace(entryFace);
                    if (outline.size() >= 3) {
                        dc.setColor(entryFace[0], Graphics.COLOR_TRANSPARENT);
                        dc.fillPolygon(outline);
                    }
                }
            }
            mTimer.stop();
            mFace = -1;
            mFront = 1 - mFront;
            mBackground = mBuffers[mFront];
            mCamera = mPendingCamera;
            mChangingRoom = false;
            mReport = mQuest == InHall ? "live" : "vault";
            WatchUi.requestUpdate();
        }
    }

    function drawHallProps(dc) {
        var camera = mPendingCamera;
        var ordered = [];
        for (var i = 0; i < LANTERN_PROPS.size(); i++) {
            var prop = LANTERN_PROPS[i];
            var depth = (prop[0] - camera[0]) * camera[2] + (prop[1] - camera[1]) * camera[3];
            var index = ordered.size();
            ordered.add([depth, prop]);
            while (index > 0 && ordered[index - 1][0] < depth) {
                ordered[index] = ordered[index - 1];
                index--;
            }
            ordered[index] = [depth, prop];
        }
        dc.setColor(0x22313b, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < ordered.size(); i++) {
            var prop = ordered[i][1];
            var contact = cameraSpace(prop[0], 0.0, prop[1], camera);
            if (contact[2] > .75) {
                var foot = project(contact);
                dc.fillEllipse(foot[0].toNumber(), foot[1].toNumber(),
                    clamp((foot[2] * .47).toNumber(), 2, 36),
                    clamp((foot[2] * .13).toNumber(), 1, 12));
            }
        }
        for (var i = 0; i < ordered.size(); i++) {
            var faces = ordered[i][1][2];
            for (var j = 0; j < faces.size(); j++) {
                var normal = faces[j][0];
                var face = faces[j][1];
                var facing = normal[0] * (camera[0] - face[1]) + normal[1] * (1.58 - face[2])
                    + normal[2] * (camera[1] - face[3]);
                if (facing <= 0) { continue; }
                var polygon = projectFace(face);
                if (polygon.size() >= 3) {
                    dc.setColor(face[0], Graphics.COLOR_TRANSPARENT);
                    dc.fillPolygon(polygon);
                }
            }
        }
    }

    function drawHallGlows(dc, camera) {
        for (var side = -1; side <= 1; side += 2) {
            var point = cameraSpace(side * 1.63, 1.69, 8.5, camera);
            if (point[2] < .55) { continue; }
            var lamp = project(point);
            var radius = clamp(lamp[2] * 2.35, 12, 64);
            mGlowTransform.setToScale(radius / 24.0, radius / 24.0);
            dc.drawBitmap2((lamp[0] - radius).toNumber(), (lamp[1] - radius).toNumber(),
                mGlow, mGlowOptions);
        }
    }

    function drawLanternEffects(dc) {
        var tick = System.getTimer() % 1800;
        var phase = tick / 1800.0;
        for (var side = -1; side <= 1; side += 2) {
            var lampPoint = cameraSpace(side * 1.63, 1.69, 8.50, mCamera);
            if (lampPoint[2] < .55) { continue; }
            var lamp = project(lampPoint);
            var x = (2 * lamp[0]).toNumber();
            var y = (2 * lamp[1]).toNumber();
            var pulse = (Math.sin(phase * 12.566 + side) + 1) / 2;
            dc.setColor(0xffb366, Graphics.COLOR_TRANSPARENT);
            dc.fillEllipse(x - 1, y + 1, 2, 3 + (pulse * 2).toNumber());
            dc.setColor(0xffeeb8, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(x, y + 1, 1);
            for (var mote = 0; mote < 2; mote++) {
                var life = ((tick + mote * 774 + (side + 1) * 306) % 1800) / 1800.0;
                var drift = (Math.sin(life * 6.28 + mote) * (5 + life * 11)).toNumber();
                dc.setColor(life < .52 ? 0xcb976e : 0x866959, Graphics.COLOR_TRANSPARENT);
                dc.fillCircle(x + drift, y - (life * 35).toNumber(), 1);
            }
        }
    }

    function drawKeeper(dc) {
        var position = cameraSpace(VAULT_KEEPER_X, 0.0, VAULT_KEEPER_Z, mCamera);
        if (position[2] < .55) { return; }
        var foot = project(position);
        var scale = clamp(foot[2] * 2.65 / 44, .42, 1.8);
        var x = (foot[0] * 2).toNumber();
        var y = (foot[1] * 2).toNumber();
        var sway = (1.6 * Math.sin(System.getTimer() / 360.0)).toNumber();
        dc.setColor(0x1a303d, Graphics.COLOR_TRANSPARENT);
        dc.fillEllipse(x, y, (12 * scale).toNumber(), 3);
        mGlowTransform.setToScale(scale, scale);
        dc.drawBitmap2((x - 16 * scale + sway).toNumber(), (y - 44 * scale).toNumber(),
            mKeeper, mGlowOptions);
    }

    function drawVaultObjects(dc) {
        var rest = cameraSpace(VAULT_KEY_X, .42, VAULT_KEY_Z, mCamera);
        if (rest[2] > .55) {
            var top = project(rest);
            var base = project(cameraSpace(VAULT_KEY_X, 0, VAULT_KEY_Z, mCamera));
            var x = (top[0] * 2).toNumber();
            var y = (top[1] * 2).toNumber();
            var radius = clamp((top[2] * .47).toNumber(), 4, 23);
            var baseY = (base[1] * 2).toNumber();
            dc.setColor(0x29444c, Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(x - radius, y, radius * 2, baseY - y);
            dc.fillEllipse(x, baseY, radius + 2, 3);
            dc.setColor(0x577b7d, Graphics.COLOR_TRANSPARENT);
            dc.fillEllipse(x, y, radius, 4);
            if (mQuest == FindKey) {
                var unit = clamp((top[2] * .19).toNumber(), 2, 9);
                dc.setColor(0xffce6f, Graphics.COLOR_TRANSPARENT);
                dc.fillCircle(x - unit, y - unit, unit);
                dc.fillRectangle(x - unit, y - unit, unit * 3, 2);
                dc.fillRectangle(x + unit, y - unit, 2, unit);
                dc.setColor(0x604746, Graphics.COLOR_TRANSPARENT);
                dc.fillCircle(x - unit, y - unit, 1);
            }
        }
        var lift = 0.0;
        if (mQuest == GateOpen || mQuest == Escaped) {
            lift = (System.getTimer() - mGateOpenedAt) / 210.0;
            var spill = [
                cameraSpace(-1.10, .015, 10.7, mCamera),
                cameraSpace(1.10, .015, 10.7, mCamera),
                cameraSpace(1.47, .015, 8.15, mCamera),
                cameraSpace(-1.47, .015, 8.15, mCamera)
            ];
            var polygon = [];
            for (var p = 0; p < spill.size(); p++) {
                if (spill[p][2] > .55) {
                    var light = project(spill[p]);
                    polygon.add([(light[0] * 2).toNumber(), (light[1] * 2).toNumber()]);
                }
            }
            if (polygon.size() == 4) {
                dc.setColor(0x487f7d, Graphics.COLOR_TRANSPARENT);
                dc.fillPolygon(polygon);
            }
            if (lift >= 2.65) { return; }
        }
        dc.setColor(0x21313d, Graphics.COLOR_TRANSPARENT);
        for (var x = -1.04; x < 1.1; x += .26) {
            var foot = cameraSpace(x, lift, 10.76, mCamera);
            if (foot[2] >= .55) {
                var bottom = project(foot);
                var top = project(cameraSpace(x, 2.68, 10.76, mCamera));
                dc.fillRectangle((2 * top[0]).toNumber(), (2 * top[1]).toNumber(),
                    4, (2 * (bottom[1] - top[1])).toNumber());
            }
        }
    }

    function drawDestination(dc as Graphics.Dc) as Void {
        var target = mDestination;
        if (target == null) { return; }
        var point = cameraSpace(target[0], .02, target[1], mCamera);
        if (point[2] < .55) { return; }
        var pixel = project(point);
        var x = (pixel[0] * 2).toNumber();
        var y = (pixel[1] * 2).toNumber();
        var radius = clamp((pixel[2] * .32).toNumber(), 4, 21);
        dc.setColor(0xe1bd7c, Graphics.COLOR_TRANSPARENT);
        dc.drawEllipse(x, y, radius, clamp(radius / 3, 2, 7));
    }

    function drawPrompt(dc) {
        var label = mBaked ? "BAKED" : "LIVE";
        if (mOnDone == null) {
            if (mQuest == InHall) { label = "Enter the arch"; }
            if (mQuest == FindKey) {
                label = "Find the key";
                if (nearKeeper()) { label = "START  Talk"; }
                if (System.getTimer() < mClueUntil) { label = "Look by the right pillar"; }
                if (nearKey()) { label = "START  Take key"; }
            }
            if (mQuest == CarryKey) { label = nearGate() ? "START  Open gate" : "Key found"; }
            if (mQuest == GateOpen) { label = "Walk through the gate"; }
            if (mQuest == Escaped) { label = "START  Play again"; }
            if (mFace >= 0) { label = "Recentering..."; }
        }
        dc.setColor(0xffe3b5, Graphics.COLOR_TRANSPARENT);
        if (mQuest == Escaped) {
            dc.drawText(233, 350, Graphics.FONT_XTINY, "Vault unlocked", Graphics.TEXT_JUSTIFY_CENTER);
        }
        dc.drawText(233, 386, Graphics.FONT_XTINY, label, Graphics.TEXT_JUSTIFY_CENTER);
    }

    function drawCastShadow(dc, x, y) {
        var lampX = mPlayer < 0 ? -1.63 : 1.63;
        var dx = mPlayer - lampX;
        var dz = mPlayerZ - 8.5;
        var reach = .78 / Math.sqrt(dx * dx + dz * dz + .25);
        var tip = cameraSpace(clamp(mPlayer + dx * reach, -3.8, 3.8), 0.0,
            clamp(mPlayerZ + dz * reach, 1.4, 13.7), mCamera);
        if (tip[2] < .55) { return; }
        var projected = project(tip);
        var tx = (projected[0] * 2).toNumber();
        var ty = (projected[1] * 2).toNumber();
        dc.setColor(0x252931, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon([[x - 8, y], [tx - 5, ty], [tx + 5, ty], [x + 8, y]]);
    }

    function drawCharacter(dc) {
        var footPoint = cameraSpace(mPlayer, 0.0, mPlayerZ, mCamera);
        if (footPoint[2] < .55) { return; }
        var foot = project(footPoint);
        var x = (foot[0] * 2).toNumber();
        var y = (foot[1] * 2).toNumber();
        var scale = foot[2] / 27.4;
        var lean = (14 * Math.sin(mHeading - Math.asin(mCamera[2])) * scale).toNumber();
        var moving = mDestination != null || mStepDirection != 0;
        var gait = mStride == 0 || !moving ? 0 : (mStride % 2 == 0 ? 3 : -3);
        drawCastShadow(dc, x, y);
        dc.setColor(0x31343c, Graphics.COLOR_TRANSPARENT);
        dc.fillEllipse(x, y + 1, (19 * scale).toNumber(), 5);
        dc.setColor(0x392b44, Graphics.COLOR_TRANSPARENT);
        dc.fillEllipse(x - 7, y - 5 + gait, 5, 6);
        dc.fillEllipse(x + 7, y - 5 - gait, 5, 6);
        dc.setColor(0x652c42, Graphics.COLOR_TRANSPARENT);
        dc.fillEllipse(x, y - 20, 14, 16);
        dc.setColor(0xc15355, Graphics.COLOR_TRANSPARENT);
        dc.fillEllipse(x - 2, y - 22, 10, 12);
        dc.setColor(0xb77c56, Graphics.COLOR_TRANSPARENT);
        dc.fillEllipse(x - 14, y - 20 - gait, 4, 5);
        dc.fillEllipse(x + 14, y - 20 + gait, 4, 5);
        dc.setColor(0xffc485, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(x + lean, y - 39, 12);
        dc.setColor(0xc14c48, Graphics.COLOR_TRANSPARENT);
        dc.fillEllipse(x + lean, y - 48, 13, 6);
        dc.setColor(0xf6b879, Graphics.COLOR_TRANSPARENT);
        dc.fillEllipse(x + lean - 4, y - 55, 2, 7);
        dc.setColor(0xebad5d, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(x - lean / 2, y - 20, 5);
        dc.setColor(0x874738, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(x - lean / 2, y - 20, 2);
    }

    function onUpdate(dc) {
        if (mChangingRoom || mBackground == null) {
            dc.setColor(0xc1e7cf, 0x122837);
            dc.clear();
            dc.drawText(233, 208, Graphics.FONT_SMALL, mQuest != InHall ? "The Tide Vault" : "Lantern Hall", Graphics.TEXT_JUSTIFY_CENTER);
            return;
        }
        dc.drawBitmap2(0, 0, mBackground, mScale);
        drawLanternEffects(dc);
        drawDestination(dc);
        if (mQuest != InHall) {
            drawVaultObjects(dc);
            drawKeeper(dc);
        }
        drawCharacter(dc);
        drawPrompt(dc);
        if (mReport != null && mStart != null) {
            var elapsed = System.getTimer() - mStart;
            if (mOnDone == null) {
                System.println("#CAM " + mReport + " ms=" + elapsed);
            } else {
                System.println("#B sample=" + mTrial + " mode=" + mReport + " ms=" + elapsed);
                mTrial++;
                if (mTrial == 12) {
                    System.println("#B done");
                    mOnDone.invoke();
                } else {
                    mTimer.start(method(:nextTrial), 100, false);
                }
            }
            mReport = null;
            mStart = null;
        }
    }
}

class LanternInput extends WatchUi.InputDelegate {
    var mView;
    function initialize(view) { InputDelegate.initialize(); mView = view; }

    function onTap(evt) {
        var point = evt.getCoordinates();
        mView.walkToScreen(point[0], point[1]);
        return true;
    }

    function onSwipe(evt) {
        var direction = evt.getDirection();
        if (direction == WatchUi.SWIPE_UP) {
            mView.centerView();
            return true;
        }
        if (direction == WatchUi.SWIPE_LEFT) {
            mView.turnInPlace(-.21);
            return true;
        }
        if (direction == WatchUi.SWIPE_RIGHT) {
            mView.turnInPlace(.21);
            return true;
        }
        return false;
    }

    function onKey(evt) {
        var key = evt.getKey();
        if (key == WatchUi.KEY_UP) { mView.walkForward(); return true; }
        if (key == WatchUi.KEY_DOWN) { mView.walkBack(); return true; }
        if (key == WatchUi.KEY_ENTER) { mView.selectAction(); return true; }
        return false;
    }
}
