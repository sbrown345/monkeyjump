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

const LANTERN_FACES = [
    [0x2d3539, -3.95, 3.7, 2.25, 3.95, 3.7, 2.25, 3.95, 3.7, 14.0, -3.95, 3.7, 14.0],
    [0x353a48, -3.95, 3.43, 12.3, 3.95, 3.43, 12.3, 3.95, 3.43, 12.59, -3.95, 3.43, 12.59],
    [0x665352, -3.95, 3.43, 12.3, 3.95, 3.43, 12.3, 3.95, 3.71, 12.3, -3.95, 3.71, 12.3],
    [0x454147, -3.95, 3.43, 9.9, 3.95, 3.43, 9.9, 3.95, 3.43, 10.19, -3.95, 3.43, 10.19],
    [0x765a53, -3.95, 3.43, 9.9, 3.95, 3.43, 9.9, 3.95, 3.71, 9.9, -3.95, 3.71, 9.9],
    [0x4c4549, -3.95, 3.43, 7.4, 3.95, 3.43, 7.4, 3.95, 3.43, 7.69, -3.95, 3.43, 7.69],
    [0x795c53, -3.95, 3.43, 7.4, 3.95, 3.43, 7.4, 3.95, 3.71, 7.4, -3.95, 3.71, 7.4],
    [0x343642, -3.95, 3.43, 5.0, 3.95, 3.43, 5.0, 3.95, 3.43, 5.29, -3.95, 3.43, 5.29],
    [0x66504e, -3.95, 3.43, 5.0, 3.95, 3.43, 5.0, 3.95, 3.71, 5.0, -3.95, 3.71, 5.0],
    [0x343642, -3.95, 3.43, 3.0, 3.95, 3.43, 3.0, 3.95, 3.43, 3.29, -3.95, 3.43, 3.29],
    [0x66504e, -3.95, 3.43, 3.0, 3.95, 3.43, 3.0, 3.95, 3.71, 3.0, -3.95, 3.71, 3.0],
    [0x32444b, -3.875, 0.0, 13.85, -2.3449999999999998, 0.0, 13.85, -2.3449999999999998, 0.0, 15.379999999999999, -3.875, 0.0, 15.379999999999999],
    [0x485e66, -2.325, 0.0, 13.85, -0.7950000000000002, 0.0, 13.85, -0.7950000000000002, 0.0, 15.379999999999999, -2.325, 0.0, 15.379999999999999],
    [0x415e6a, -0.775, 0.0, 13.85, 0.755, 0.0, 13.85, 0.755, 0.0, 15.379999999999999, -0.775, 0.0, 15.379999999999999],
    [0x364c58, 0.775, 0.0, 13.85, 2.305, 0.0, 13.85, 2.305, 0.0, 15.379999999999999, 0.775, 0.0, 15.379999999999999],
    [0x32444b, 2.325, 0.0, 13.85, 3.8550000000000004, 0.0, 13.85, 3.8550000000000004, 0.0, 15.379999999999999, 2.325, 0.0, 15.379999999999999],
    [0x46565b, -3.875, 0.0, 12.3, -2.3449999999999998, 0.0, 12.3, -2.3449999999999998, 0.0, 13.83, -3.875, 0.0, 13.83],
    [0x3f5761, -2.325, 0.0, 12.3, -0.7950000000000002, 0.0, 12.3, -0.7950000000000002, 0.0, 13.83, -2.325, 0.0, 13.83],
    [0x395665, -0.775, 0.0, 12.3, 0.755, 0.0, 12.3, 0.755, 0.0, 13.83, -0.775, 0.0, 13.83],
    [0x344d58, 0.775, 0.0, 12.3, 2.305, 0.0, 12.3, 2.305, 0.0, 13.83, 0.775, 0.0, 13.83],
    [0x46565b, 2.325, 0.0, 12.3, 3.8550000000000004, 0.0, 12.3, 3.8550000000000004, 0.0, 13.83, 2.325, 0.0, 13.83],
    [0x3e4e54, -3.875, 0.0, 10.75, -2.3449999999999998, 0.0, 10.75, -2.3449999999999998, 0.0, 12.28, -3.875, 0.0, 12.28],
    [0x394951, -2.325, 0.0, 10.75, -0.7950000000000002, 0.0, 10.75, -0.7950000000000002, 0.0, 12.28, -2.325, 0.0, 12.28],
    [0x364b53, -0.775, 0.0, 10.75, 0.755, 0.0, 10.75, 0.755, 0.0, 12.28, -0.775, 0.0, 12.28],
    [0x4b5b5f, 0.775, 0.0, 10.75, 2.305, 0.0, 10.75, 2.305, 0.0, 12.28, 0.775, 0.0, 12.28],
    [0x3e4e54, 2.325, 0.0, 10.75, 3.8550000000000004, 0.0, 10.75, 3.8550000000000004, 0.0, 12.28, 2.325, 0.0, 12.28],
    [0x434c50, -3.875, 0.0, 9.2, -2.3449999999999998, 0.0, 9.2, -2.3449999999999998, 0.0, 10.729999999999999, -3.875, 0.0, 10.729999999999999],
    [0x4b5352, -2.325, 0.0, 9.2, -0.7950000000000002, 0.0, 9.2, -0.7950000000000002, 0.0, 10.729999999999999, -2.325, 0.0, 10.729999999999999],
    [0x616662, -0.775, 0.0, 9.2, 0.755, 0.0, 9.2, 0.755, 0.0, 10.729999999999999, -0.775, 0.0, 10.729999999999999],
    [0x575d5c, 0.775, 0.0, 9.2, 2.305, 0.0, 9.2, 2.305, 0.0, 10.729999999999999, 0.775, 0.0, 10.729999999999999],
    [0x434c50, 2.325, 0.0, 9.2, 3.8550000000000004, 0.0, 9.2, 3.8550000000000004, 0.0, 10.729999999999999, 2.325, 0.0, 10.729999999999999],
    [0x495251, -3.875, 0.0, 7.65, -2.3449999999999998, 0.0, 7.65, -2.3449999999999998, 0.0, 9.18, -3.875, 0.0, 9.18],
    [0x707067, -2.325, 0.0, 7.65, -0.7950000000000002, 0.0, 7.65, -0.7950000000000002, 0.0, 9.18, -2.325, 0.0, 9.18],
    [0x686861, -0.775, 0.0, 7.65, 0.755, 0.0, 7.65, 0.755, 0.0, 9.18, -0.775, 0.0, 9.18],
    [0x5e5e59, 0.775, 0.0, 7.65, 2.305, 0.0, 7.65, 2.305, 0.0, 9.18, 0.775, 0.0, 9.18],
    [0x4a5251, 2.325, 0.0, 7.65, 3.8550000000000004, 0.0, 7.65, 3.8550000000000004, 0.0, 9.18, 2.325, 0.0, 9.18],
    [0x525c5d, -3.875, 0.0, 6.1, -2.3449999999999998, 0.0, 6.1, -2.3449999999999998, 0.0, 7.63, -3.875, 0.0, 7.63],
    [0x525a5a, -2.325, 0.0, 6.1, -0.7950000000000002, 0.0, 6.1, -0.7950000000000002, 0.0, 7.63, -2.325, 0.0, 7.63],
    [0x4a5152, -0.775, 0.0, 6.1, 0.755, 0.0, 6.1, 0.755, 0.0, 7.63, -0.775, 0.0, 7.63],
    [0x475050, 0.775, 0.0, 6.1, 2.305, 0.0, 6.1, 2.305, 0.0, 7.63, 0.775, 0.0, 7.63],
    [0x525d5d, 2.325, 0.0, 6.1, 3.8550000000000004, 0.0, 6.1, 3.8550000000000004, 0.0, 7.63, 2.325, 0.0, 7.63],
    [0x3d4d54, -3.875, 0.0, 4.55, -2.3449999999999998, 0.0, 4.55, -2.3449999999999998, 0.0, 6.08, -3.875, 0.0, 6.08],
    [0x36444c, -2.325, 0.0, 4.55, -0.7950000000000002, 0.0, 4.55, -0.7950000000000002, 0.0, 6.08, -2.325, 0.0, 6.08],
    [0x32434a, -0.775, 0.0, 4.55, 0.755, 0.0, 4.55, 0.755, 0.0, 6.08, -0.775, 0.0, 6.08],
    [0x48565a, 0.775, 0.0, 4.55, 2.305, 0.0, 4.55, 2.305, 0.0, 6.08, 0.775, 0.0, 6.08],
    [0x3d4d54, 2.325, 0.0, 4.55, 3.8550000000000004, 0.0, 4.55, 3.8550000000000004, 0.0, 6.08, 2.325, 0.0, 6.08],
    [0x34434c, -3.875, 0.0, 1.35, -2.3449999999999998, 0.0, 1.35, -2.3449999999999998, 0.0, 4.53, -3.875, 0.0, 4.53],
    [0x32434a, -2.325, 0.0, 1.35, -0.7950000000000002, 0.0, 1.35, -0.7950000000000002, 0.0, 4.53, -2.325, 0.0, 4.53],
    [0x46555a, -0.775, 0.0, 1.35, 0.755, 0.0, 1.35, 0.755, 0.0, 4.53, -0.775, 0.0, 4.53],
    [0x3d4d54, 0.775, 0.0, 1.35, 2.305, 0.0, 1.35, 2.305, 0.0, 4.53, 0.775, 0.0, 4.53],
    [0x34434c, 2.325, 0.0, 1.35, 3.8550000000000004, 0.0, 1.35, 3.8550000000000004, 0.0, 4.53, 2.325, 0.0, 4.53],
    [0x562d3a, -0.99, 0.0, 1.35, 0.99, 0.0, 1.35, 0.99, 0.0, 10.3, -0.99, 0.0, 10.3],
    [0xbf8761, -0.88, 0.0, 1.35, -0.8, 0.0, 1.35, -0.8, 0.0, 10.3, -0.88, 0.0, 10.3],
    [0xbf8761, 0.8, 0.0, 1.35, 0.88, 0.0, 1.35, 0.88, 0.0, 10.3, 0.8, 0.0, 10.3],
    [0xb47f60, 0.0, 0.0, 2.69, 0.47, 0.0, 3.1, 0.0, 0.0, 3.5100000000000002, -0.47, 0.0, 3.1],
    [0x77384a, 0.0, 0.0, 2.8200000000000003, 0.32, 0.0, 3.1, 0.0, 0.0, 3.38, -0.32, 0.0, 3.1],
    [0xb47f60, 0.0, 0.0, 4.24, 0.47, 0.0, 4.65, 0.0, 0.0, 5.0600000000000005, -0.47, 0.0, 4.65],
    [0x77384a, 0.0, 0.0, 4.37, 0.32, 0.0, 4.65, 0.0, 0.0, 4.930000000000001, -0.32, 0.0, 4.65],
    [0xbe8563, 0.0, 0.0, 5.79, 0.47, 0.0, 6.2, 0.0, 0.0, 6.61, -0.47, 0.0, 6.2],
    [0x813e4d, 0.0, 0.0, 5.92, 0.32, 0.0, 6.2, 0.0, 0.0, 6.48, -0.32, 0.0, 6.2],
    [0xd9966b, 0.0, 0.0, 7.34, 0.47, 0.0, 7.75, 0.0, 0.0, 8.16, -0.47, 0.0, 7.75],
    [0x9c4f55, 0.0, 0.0, 7.47, 0.32, 0.0, 7.75, 0.0, 0.0, 8.03, -0.32, 0.0, 7.75],
    [0xda976b, 0.0, 0.0, 8.89, 0.47, 0.0, 9.3, 0.0, 0.0, 9.71, -0.47, 0.0, 9.3],
    [0x9d5055, 0.0, 0.0, 9.020000000000001, 0.32, 0.0, 9.3, 0.0, 0.0, 9.58, -0.32, 0.0, 9.3],
    [0x2a5065, -4.0, 0.0, 13.8, 4.0, 0.0, 13.8, 4.0, 3.7, 13.8, -4.0, 3.7, 13.8],
    [0x4697a8, -1.05, 0.12, 13.77, 1.05, 0.12, 13.77, 1.05, 2.72, 13.77, -1.05, 2.72, 13.77],
    [0x205771, -0.83, 0.18, 13.74, 0.83, 0.18, 13.74, 0.83, 2.61, 13.74, -0.83, 2.61, 13.74],
    [0x7ab8be, -0.505, 0.24, 13.71, -0.395, 0.24, 13.71, -0.395, 2.56, 13.71, -0.505, 2.56, 13.71],
    [0x7bbcc3, -0.055, 0.24, 13.71, 0.055, 0.24, 13.71, 0.055, 2.56, 13.71, -0.055, 2.56, 13.71],
    [0x7ab8be, 0.395, 0.24, 13.71, 0.505, 0.24, 13.71, 0.505, 2.56, 13.71, 0.395, 2.56, 13.71],
    [0xa1d0c8, -0.8, 1.63, 13.7, 0.8, 1.63, 13.7, 0.8, 1.71, 13.7, -0.8, 1.71, 13.7],
    [0x4a5158, -3.95, 0.0, 14.0, -3.95, 0.0, 2.25, -3.95, 3.7, 2.25, -3.95, 3.7, 14.0],
    [0x293840, -3.95, 0.0, 14.0, -3.95, 0.0, 2.25, -3.95, 0.43, 2.25, -3.95, 0.43, 14.0],
    [0x937b6a, -3.95, 0.43, 14.0, -3.95, 0.43, 2.25, -3.95, 0.51, 2.25, -3.95, 0.51, 14.0],
    [0x987b69, -3.95, 2.81, 14.0, -3.95, 2.81, 2.25, -3.95, 2.91, 2.25, -3.95, 2.91, 14.0],
    [0x637078, -3.95, 0.51, 12.020000000000001, -3.95, 0.51, 11.8, -3.95, 2.81, 11.8, -3.95, 2.81, 12.020000000000001],
    [0x72797c, -3.95, 0.51, 9.620000000000001, -3.95, 0.51, 9.4, -3.95, 2.81, 9.4, -3.95, 2.81, 9.620000000000001],
    [0x6f787b, -3.95, 0.51, 7.319999999999999, -3.95, 0.51, 7.1, -3.95, 2.81, 7.1, -3.95, 2.81, 7.319999999999999],
    [0x637078, -3.95, 0.51, 5.12, -3.95, 0.51, 4.9, -3.95, 2.81, 4.9, -3.95, 2.81, 5.12],
    [0x886b5e, -3.95, 1.04, 11.43, -3.95, 1.04, 10.379999999999999, -3.95, 2.37, 10.379999999999999, -3.95, 2.37, 11.43],
    [0x284853, -3.95, 1.14, 11.33, -3.95, 1.14, 10.479999999999999, -3.95, 2.27, 10.479999999999999, -3.95, 2.27, 11.33],
    [0x5b928e, -3.95, 1.68, 10.62, -3.95, 1.91, 10.899999999999999, -3.95, 1.68, 11.18, -3.95, 1.45, 10.899999999999999],
    [0x977562, -3.95, 1.04, 8.98, -3.95, 1.04, 7.93, -3.95, 2.37, 7.93, -3.95, 2.37, 8.98],
    [0x375257, -3.95, 1.14, 8.88, -3.95, 1.14, 8.03, -3.95, 2.27, 8.03, -3.95, 2.27, 8.88],
    [0x6a9c92, -3.95, 1.68, 8.17, -3.95, 1.91, 8.45, -3.95, 1.68, 8.73, -3.95, 1.45, 8.45],
    [0x876b5e, -3.95, 1.04, 6.58, -3.95, 1.04, 5.529999999999999, -3.95, 2.37, 5.529999999999999, -3.95, 2.37, 6.58],
    [0x274853, -3.95, 1.14, 6.4799999999999995, -3.95, 1.14, 5.63, -3.95, 2.27, 5.63, -3.95, 2.27, 6.4799999999999995],
    [0x5a928e, -3.95, 1.68, 5.77, -3.95, 1.91, 6.05, -3.95, 1.68, 6.33, -3.95, 1.45, 6.05],
    [0x84695d, -3.95, 1.04, 4.380000000000001, -3.95, 1.04, 3.33, -3.95, 2.37, 3.33, -3.95, 2.37, 4.380000000000001],
    [0x244652, -3.95, 1.14, 4.28, -3.95, 1.14, 3.4300000000000006, -3.95, 2.27, 3.4300000000000006, -3.95, 2.27, 4.28],
    [0x57908d, -3.95, 1.68, 3.5700000000000003, -3.95, 1.91, 3.8500000000000005, -3.95, 1.68, 4.130000000000001, -3.95, 1.45, 3.8500000000000005],
    [0xb1765a, -1.36, 0.0, 8.8, -1.36, 0.0, 9.4, -1.36, 2.22, 9.4, -1.36, 2.22, 8.8],
    [0xef9a6d, -1.91, 0.0, 8.8, -1.36, 0.0, 8.8, -1.36, 2.25, 8.8, -1.91, 2.25, 8.8],
    [0xf7af7e, -2.02, 0.0, 8.79, -1.25, 0.0, 8.79, -1.25, 0.24, 8.79, -2.02, 0.24, 8.79],
    [0xffd391, -1.96, 2.08, 8.77, -1.31, 2.08, 8.77, -1.31, 2.22, 8.77, -1.96, 2.22, 8.77],
    [0xffae79, -1.79, 0.34, 8.76, -1.48, 0.34, 8.76, -1.48, 1.92, 8.76, -1.79, 1.92, 8.76],
    [0x586067, 3.95, 0.0, 14.0, 3.95, 0.0, 2.25, 3.95, 3.7, 2.25, 3.95, 3.7, 14.0],
    [0x293840, 3.95, 0.0, 14.0, 3.95, 0.0, 2.25, 3.95, 0.43, 2.25, 3.95, 0.43, 14.0],
    [0x937b6a, 3.95, 0.43, 14.0, 3.95, 0.43, 2.25, 3.95, 0.51, 2.25, 3.95, 0.51, 14.0],
    [0x987b69, 3.95, 2.81, 14.0, 3.95, 2.81, 2.25, 3.95, 2.91, 2.25, 3.95, 2.91, 14.0],
    [0x637078, 3.95, 0.51, 12.020000000000001, 3.95, 0.51, 11.8, 3.95, 2.81, 11.8, 3.95, 2.81, 12.020000000000001],
    [0x72797c, 3.95, 0.51, 9.620000000000001, 3.95, 0.51, 9.4, 3.95, 2.81, 9.4, 3.95, 2.81, 9.620000000000001],
    [0x6f787b, 3.95, 0.51, 7.319999999999999, 3.95, 0.51, 7.1, 3.95, 2.81, 7.1, 3.95, 2.81, 7.319999999999999],
    [0x637078, 3.95, 0.51, 5.12, 3.95, 0.51, 4.9, 3.95, 2.81, 4.9, 3.95, 2.81, 5.12],
    [0x886b5e, 3.95, 1.04, 11.43, 3.95, 1.04, 10.379999999999999, 3.95, 2.37, 10.379999999999999, 3.95, 2.37, 11.43],
    [0x284853, 3.95, 1.14, 11.33, 3.95, 1.14, 10.479999999999999, 3.95, 2.27, 10.479999999999999, 3.95, 2.27, 11.33],
    [0x5b928e, 3.95, 1.68, 10.62, 3.95, 1.91, 10.899999999999999, 3.95, 1.68, 11.18, 3.95, 1.45, 10.899999999999999],
    [0x977562, 3.95, 1.04, 8.98, 3.95, 1.04, 7.93, 3.95, 2.37, 7.93, 3.95, 2.37, 8.98],
    [0x375257, 3.95, 1.14, 8.88, 3.95, 1.14, 8.03, 3.95, 2.27, 8.03, 3.95, 2.27, 8.88],
    [0x6a9c92, 3.95, 1.68, 8.17, 3.95, 1.91, 8.45, 3.95, 1.68, 8.73, 3.95, 1.45, 8.45],
    [0x876b5e, 3.95, 1.04, 6.58, 3.95, 1.04, 5.529999999999999, 3.95, 2.37, 5.529999999999999, 3.95, 2.37, 6.58],
    [0x274853, 3.95, 1.14, 6.4799999999999995, 3.95, 1.14, 5.63, 3.95, 2.27, 5.63, 3.95, 2.27, 6.4799999999999995],
    [0x5a928e, 3.95, 1.68, 5.77, 3.95, 1.91, 6.05, 3.95, 1.68, 6.33, 3.95, 1.45, 6.05],
    [0x84695d, 3.95, 1.04, 4.380000000000001, 3.95, 1.04, 3.33, 3.95, 2.37, 3.33, 3.95, 2.37, 4.380000000000001],
    [0x244652, 3.95, 1.14, 4.28, 3.95, 1.14, 3.4300000000000006, 3.95, 2.27, 3.4300000000000006, 3.95, 2.27, 4.28],
    [0x57908d, 3.95, 1.68, 3.5700000000000003, 3.95, 1.91, 3.8500000000000005, 3.95, 1.68, 4.130000000000001, 3.95, 1.45, 3.8500000000000005],
    [0xb1765a, 1.36, 0.0, 8.8, 1.36, 0.0, 9.4, 1.36, 2.22, 9.4, 1.36, 2.22, 8.8],
    [0xef9a6d, 1.36, 0.0, 8.8, 1.91, 0.0, 8.8, 1.91, 2.25, 8.8, 1.36, 2.25, 8.8],
    [0xf7af7e, 1.25, 0.0, 8.79, 2.02, 0.0, 8.79, 2.02, 0.24, 8.79, 1.25, 0.24, 8.79],
    [0xffd391, 1.31, 2.08, 8.77, 1.96, 2.08, 8.77, 1.96, 2.22, 8.77, 1.31, 2.22, 8.77],
    [0xffae79, 1.48, 0.34, 8.76, 1.79, 0.34, 8.76, 1.79, 1.92, 8.76, 1.48, 1.92, 8.76],
    [0xb47155, 1.36, 2.17, 8.81, 1.3049104441157164, 2.5531562773043444, 8.81, 1.3049104441157164, 2.5531562773043444, 9.4, 1.36, 2.17, 9.4],
    [0xffc487, 1.3599020811750344, 2.18631960832282, 8.8, 1.899863201641592, 2.1927994528039396, 8.8, 1.8293287409368901, 2.6833774026797945, 8.8, 1.3094142566706162, 2.5374701408655373, 8.8],
    [0xa86a52, 1.3049104441157164, 2.5531562773043444, 8.81, 1.1441048046504065, 2.9052715117396124, 8.81, 1.1441048046504065, 2.9052715117396124, 9.4, 1.3049104441157164, 2.5531562773043444, 9.4],
    [0xee9e6f, 1.3002187267117387, 2.5687872399013103, 8.8, 1.8164820446708112, 2.727129232215066, 8.8, 1.6105929450784104, 3.1779634741713867, 8.8, 1.152845476477178, 2.8914896446700453, 8.8],
    [0x9f644f, 1.1441048046504065, 2.9052715117396124, 8.81, 0.8906105981655879, 3.197819421121791, 8.81, 0.8906105981655879, 3.197819421121791, 9.4, 1.1441048046504065, 2.9052715117396124, 9.4],
    [0xffb785, 1.1351993837087688, 2.9189475009820325, 8.8, 1.5859403154754856, 3.216323714607251, 8.8, 1.2613764873747397, 3.5908903395752123, 8.8, 0.9028800120156033, 3.1870583483275206, 8.8],
    [0x985f4c, 0.8906105981655879, 3.197819421121791, 8.81, 0.5649644176825656, 3.407099513682145, 8.81, 0.5649644176825656, 3.407099513682145, 9.4, 0.8906105981655879, 3.197819421121791, 9.4],
    [0xf6ae7c, 0.8782129379284042, 3.2084324896954834, 8.8, 1.2269151338705646, 3.6207512723686905, 8.8, 0.8099708083587865, 3.8887051200268807, 8.8, 0.5797685786147104, 3.400231033282399, 8.8],
    [0x935c4b, 0.5649644176825656, 3.407099513682145, 8.81, 0.19354818005166777, 3.5161571609580684, 8.81, 0.19354818005166777, 3.5161571609580684, 9.4, 0.5649644176825656, 3.407099513682145, 9.4],
    [0xd58e67, 0.5500789028505283, 3.413789853889619, 8.8, 0.7684925848647086, 3.9076475899928496, 8.8, 0.29294611153148087, 4.047280633186894, 8.8, 0.20968774299095475, 3.5137377163864083, 8.8],
    [0x925b4b, 0.19354818005166777, 3.5161571609580684, 8.81, -0.19354818005166763, 3.516157160958069, 8.81, -0.19354818005166763, 3.516157160958069, 9.4, 0.19354818005166777, 3.5161571609580684, 9.4],
    [0xf8ae80, 0.177380746508903, 3.518382761224699, 8.8, 0.24781133703449681, 4.053770034063918, 8.8, -0.2478113370344966, 4.053770034063918, 8.8, -0.17738074650890284, 3.518382761224699, 8.8],
    [0x935c4b, -0.19354818005166763, 3.516157160958069, 8.81, -0.5649644176825654, 3.4070995136821454, 8.81, -0.5649644176825654, 3.4070995136821454, 9.4, -0.19354818005166763, 3.516157160958069, 9.4],
    [0xf1ab7a, -0.20968774299095455, 3.5137377163864083, 8.8, -0.2929461115314806, 4.047280633186894, 8.8, -0.7684925848647084, 3.9076475899928496, 8.8, -0.5500789028505282, 3.413789853889619, 8.8],
    [0x985f4c, -0.5649644176825654, 3.4070995136821454, 8.81, -0.8906105981655879, 3.197819421121791, 8.81, -0.8906105981655879, 3.197819421121791, 9.4, -0.5649644176825654, 3.4070995136821454, 9.4],
    [0xda9169, -0.5797685786147101, 3.400231033282399, 8.8, -0.809970808358786, 3.8887051200268807, 8.8, -1.2269151338705646, 3.6207512723686905, 8.8, -0.8782129379284042, 3.208432489695484, 8.8],
    [0x9f644f, -0.8906105981655879, 3.197819421121791, 8.81, -1.1441048046504063, 2.905271511739613, 8.81, -1.1441048046504063, 2.905271511739613, 9.4, -0.8906105981655879, 3.197819421121791, 9.4],
    [0xffb785, -0.9028800120156032, 3.187058348327521, 8.8, -1.2613764873747395, 3.5908903395752123, 8.8, -1.5859403154754854, 3.2163237146072516, 8.8, -1.1351993837087686, 2.918947500982033, 8.8],
    [0xa86a52, -1.1441048046504063, 2.905271511739613, 8.81, -1.3049104441157164, 2.5531562773043444, 8.81, -1.3049104441157164, 2.5531562773043444, 9.4, -1.1441048046504063, 2.905271511739613, 9.4],
    [0xffbb82, -1.152845476477178, 2.8914896446700458, 8.8, -1.6105929450784102, 3.177963474171387, 8.8, -1.8164820446708112, 2.727129232215066, 8.8, -1.3002187267117387, 2.5687872399013103, 8.8],
    [0xb47155, -1.3049104441157164, 2.5531562773043444, 8.81, -1.36, 2.170000000000001, 8.81, -1.36, 2.170000000000001, 9.4, -1.3049104441157164, 2.5531562773043444, 9.4],
    [0xfda774, -1.3094142566706162, 2.5374701408655373, 8.8, -1.8293287409368901, 2.6833774026797945, 8.8, -1.899863201641592, 2.192799452803941, 8.8, -1.3599020811750344, 2.1863196083228207, 8.8],
    [0xb57869, -1.68, 1.61, 8.58, -1.5799999999999998, 1.61, 8.58, -1.5799999999999998, 2.26, 8.58, -1.68, 2.26, 8.58],
    [0xb57e67, -1.8699999999999999, 1.42, 8.56, -1.39, 1.42, 8.56, -1.39, 1.98, 8.56, -1.8699999999999999, 1.98, 8.56],
    [0xffbd5f, -1.8199999999999998, 1.48, 8.55, -1.44, 1.48, 8.55, -1.44, 1.91, 8.55, -1.8199999999999998, 1.91, 8.55],
    [0xffffbd, -1.74, 1.53, 8.53, -1.5199999999999998, 1.53, 8.53, -1.5199999999999998, 1.84, 8.53, -1.74, 1.84, 8.53],
    [0xe7925b, -1.6549999999999998, 1.47, 8.52, -1.605, 1.47, 8.52, -1.605, 1.92, 8.52, -1.6549999999999998, 1.92, 8.52],
    [0xb57869, 1.5799999999999998, 1.61, 8.58, 1.68, 1.61, 8.58, 1.68, 2.26, 8.58, 1.5799999999999998, 2.26, 8.58],
    [0xb57e67, 1.39, 1.42, 8.56, 1.8699999999999999, 1.42, 8.56, 1.8699999999999999, 1.98, 8.56, 1.39, 1.98, 8.56],
    [0xffbd5f, 1.44, 1.48, 8.55, 1.8199999999999998, 1.48, 8.55, 1.8199999999999998, 1.91, 8.55, 1.44, 1.91, 8.55],
    [0xffffbd, 1.5199999999999998, 1.53, 8.53, 1.74, 1.53, 8.53, 1.74, 1.84, 8.53, 1.5199999999999998, 1.84, 8.53],
    [0xe7925b, 1.605, 1.47, 8.52, 1.6549999999999998, 1.47, 8.52, 1.6549999999999998, 1.92, 8.52, 1.605, 1.92, 8.52]
];

const LANTERN_VAULT_FACES = [
    [0x153240, -4.0, 3.8, 1.35, 4.0, 3.8, 1.35, 4.0, 3.8, 14.0, -4.0, 3.8, 14.0],
    [0x386273, -4.0, 3.55, 11.0, 4.0, 3.55, 11.0, 4.0, 3.8, 11.0, -4.0, 3.8, 11.0],
    [0x3c6d7d, -4.0, 3.55, 8.0, 4.0, 3.55, 8.0, 4.0, 3.8, 8.0, -4.0, 3.8, 8.0],
    [0x386071, -4.0, 3.55, 5.0, 4.0, 3.55, 5.0, 4.0, 3.8, 5.0, -4.0, 3.8, 5.0],
    [0x386071, -4.0, 3.55, 2.0, 4.0, 3.55, 2.0, 4.0, 3.8, 2.0, -4.0, 3.8, 2.0],
    [0x3d6069, -4.0, 0.0, 11.950000000000001, -2.4299999999999997, 0.0, 11.950000000000001, -2.4299999999999997, 0.0, 14.030000000000001, -4.0, 0.0, 14.030000000000001],
    [0x294b59, -2.4000000000000004, 0.0, 11.950000000000001, -0.8300000000000003, 0.0, 11.950000000000001, -0.8300000000000003, 0.0, 14.030000000000001, -2.4000000000000004, 0.0, 14.030000000000001],
    [0x396576, -0.8, 0.0, 11.950000000000001, 0.77, 0.0, 11.950000000000001, 0.77, 0.0, 14.030000000000001, -0.8, 0.0, 14.030000000000001],
    [0x3f6975, 0.8, 0.0, 11.950000000000001, 2.37, 0.0, 11.950000000000001, 2.37, 0.0, 14.030000000000001, 0.8, 0.0, 14.030000000000001],
    [0x27434e, 2.4000000000000004, 0.0, 11.950000000000001, 3.9700000000000006, 0.0, 11.950000000000001, 3.9700000000000006, 0.0, 14.030000000000001, 2.4000000000000004, 0.0, 14.030000000000001],
    [0x355661, -4.0, 0.0, 9.83, -2.4299999999999997, 0.0, 9.83, -2.4299999999999997, 0.0, 11.91, -4.0, 0.0, 11.91],
    [0x3f676f, -2.4000000000000004, 0.0, 9.83, -0.8300000000000003, 0.0, 9.83, -0.8300000000000003, 0.0, 11.91, -2.4000000000000004, 0.0, 11.91],
    [0x294b56, -0.8, 0.0, 9.83, 0.77, 0.0, 9.83, 0.77, 0.0, 11.91, -0.8, 0.0, 11.91],
    [0x365a65, 0.8, 0.0, 9.83, 2.37, 0.0, 9.83, 2.37, 0.0, 11.91, 0.8, 0.0, 11.91],
    [0x3e636b, 2.4000000000000004, 0.0, 9.83, 3.9700000000000006, 0.0, 9.83, 3.9700000000000006, 0.0, 11.91, 2.4000000000000004, 0.0, 11.91],
    [0x2b4f59, -4.0, 0.0, 7.710000000000001, -2.4299999999999997, 0.0, 7.710000000000001, -2.4299999999999997, 0.0, 9.790000000000001, -4.0, 0.0, 9.790000000000001],
    [0x3b6b75, -2.4000000000000004, 0.0, 7.710000000000001, -0.8300000000000003, 0.0, 7.710000000000001, -0.8300000000000003, 0.0, 9.790000000000001, -2.4000000000000004, 0.0, 9.790000000000001],
    [0x447980, -0.8, 0.0, 7.710000000000001, 0.77, 0.0, 7.710000000000001, 0.77, 0.0, 9.790000000000001, -0.8, 0.0, 9.790000000000001],
    [0x2e5a64, 0.8, 0.0, 7.710000000000001, 2.37, 0.0, 7.710000000000001, 2.37, 0.0, 9.790000000000001, 0.8, 0.0, 9.790000000000001],
    [0x38606a, 2.4000000000000004, 0.0, 7.710000000000001, 3.9700000000000006, 0.0, 7.710000000000001, 3.9700000000000006, 0.0, 9.790000000000001, 2.4000000000000004, 0.0, 9.790000000000001],
    [0x3e656d, -4.0, 0.0, 5.59, -2.4299999999999997, 0.0, 5.59, -2.4299999999999997, 0.0, 7.67, -4.0, 0.0, 7.67],
    [0x2a4c56, -2.4000000000000004, 0.0, 5.59, -0.8300000000000003, 0.0, 5.59, -0.8300000000000003, 0.0, 7.67, -2.4000000000000004, 0.0, 7.67],
    [0x375d68, -0.8, 0.0, 5.59, 0.77, 0.0, 5.59, 0.77, 0.0, 7.67, -0.8, 0.0, 7.67],
    [0x406a71, 0.8, 0.0, 5.59, 2.37, 0.0, 5.59, 2.37, 0.0, 7.67, 0.8, 0.0, 7.67],
    [0x284752, 2.4000000000000004, 0.0, 5.59, 3.9700000000000006, 0.0, 5.59, 3.9700000000000006, 0.0, 7.67, 2.4000000000000004, 0.0, 7.67],
    [0x34535e, -4.0, 0.0, 3.47, -2.4299999999999997, 0.0, 3.47, -2.4299999999999997, 0.0, 5.550000000000001, -4.0, 0.0, 5.550000000000001],
    [0x3d6068, -2.4000000000000004, 0.0, 3.47, -0.8300000000000003, 0.0, 3.47, -0.8300000000000003, 0.0, 5.550000000000001, -2.4000000000000004, 0.0, 5.550000000000001],
    [0x27424d, -0.8, 0.0, 3.47, 0.77, 0.0, 3.47, 0.77, 0.0, 5.550000000000001, -0.8, 0.0, 5.550000000000001],
    [0x34535e, 0.8, 0.0, 3.47, 2.37, 0.0, 3.47, 2.37, 0.0, 5.550000000000001, 0.8, 0.0, 5.550000000000001],
    [0x3d6068, 2.4000000000000004, 0.0, 3.47, 3.9700000000000006, 0.0, 3.47, 3.9700000000000006, 0.0, 5.550000000000001, 2.4000000000000004, 0.0, 5.550000000000001],
    [0x27424d, -4.0, 0.0, 1.35, -2.4299999999999997, 0.0, 1.35, -2.4299999999999997, 0.0, 3.43, -4.0, 0.0, 3.43],
    [0x34535e, -2.4000000000000004, 0.0, 1.35, -0.8300000000000003, 0.0, 1.35, -0.8300000000000003, 0.0, 3.43, -2.4000000000000004, 0.0, 3.43],
    [0x3d6068, -0.8, 0.0, 1.35, 0.77, 0.0, 1.35, 0.77, 0.0, 3.43, -0.8, 0.0, 3.43],
    [0x27424d, 0.8, 0.0, 1.35, 2.37, 0.0, 1.35, 2.37, 0.0, 3.43, 0.8, 0.0, 3.43],
    [0x34535e, 2.4000000000000004, 0.0, 1.35, 3.9700000000000006, 0.0, 1.35, 3.9700000000000006, 0.0, 3.43, 2.4000000000000004, 0.0, 3.43],
    [0x1f394a, -1.0, 0.0, 1.35, 1.0, 0.0, 1.35, 1.0, 0.0, 11.0, -1.0, 0.0, 11.0],
    [0x508282, 0.0, 0.0, 3.58, 0.52, 0.0, 4.0, 0.0, 0.0, 4.42, -0.52, 0.0, 4.0],
    [0x345969, 0.0, 0.0, 3.71, 0.36, 0.0, 4.0, 0.0, 0.0, 4.29, -0.36, 0.0, 4.0],
    [0x709290, -0.775, 0.0, 3.8, -0.6849999999999999, 0.0, 3.8, -0.6849999999999999, 0.0, 4.2, -0.775, 0.0, 4.2],
    [0x709290, 0.6849999999999999, 0.0, 3.8, 0.775, 0.0, 3.8, 0.775, 0.0, 4.2, 0.6849999999999999, 0.0, 4.2],
    [0x518585, 0.0, 0.0, 5.48, 0.52, 0.0, 5.9, 0.0, 0.0, 6.32, -0.52, 0.0, 5.9],
    [0x355c6c, 0.0, 0.0, 5.61, 0.36, 0.0, 5.9, 0.0, 0.0, 6.19, -0.36, 0.0, 5.9],
    [0x719593, -0.775, 0.0, 5.7, -0.6849999999999999, 0.0, 5.7, -0.6849999999999999, 0.0, 6.1000000000000005, -0.775, 0.0, 6.1000000000000005],
    [0x719593, 0.6849999999999999, 0.0, 5.7, 0.775, 0.0, 5.7, 0.775, 0.0, 6.1000000000000005, 0.6849999999999999, 0.0, 6.1000000000000005],
    [0x579897, 0.0, 0.0, 7.38, 0.52, 0.0, 7.8, 0.0, 0.0, 8.22, -0.52, 0.0, 7.8],
    [0x3b6f7e, 0.0, 0.0, 7.51, 0.36, 0.0, 7.8, 0.0, 0.0, 8.09, -0.36, 0.0, 7.8],
    [0x77a8a5, -0.775, 0.0, 7.6, -0.6849999999999999, 0.0, 7.6, -0.6849999999999999, 0.0, 8.0, -0.775, 0.0, 8.0],
    [0x77a8a5, 0.6849999999999999, 0.0, 7.6, 0.775, 0.0, 7.6, 0.775, 0.0, 8.0, 0.6849999999999999, 0.0, 8.0],
    [0x559494, 0.0, 0.0, 9.28, 0.52, 0.0, 9.7, 0.0, 0.0, 10.12, -0.52, 0.0, 9.7],
    [0x396b7b, 0.0, 0.0, 9.41, 0.36, 0.0, 9.7, 0.0, 0.0, 9.989999999999998, -0.36, 0.0, 9.7],
    [0x75a4a2, -0.775, 0.0, 9.5, -0.6849999999999999, 0.0, 9.5, -0.6849999999999999, 0.0, 9.899999999999999, -0.775, 0.0, 9.899999999999999],
    [0x75a4a2, 0.6849999999999999, 0.0, 9.5, 0.775, 0.0, 9.5, 0.775, 0.0, 9.899999999999999, 0.6849999999999999, 0.0, 9.899999999999999],
    [0x204152, -4.0, 0.0, 14.0, -4.0, 0.0, 1.35, -4.0, 3.8, 1.35, -4.0, 3.8, 14.0],
    [0x446b79, -4.0, 0.35, 14.0, -4.0, 0.35, 1.35, -4.0, 0.5, 1.35, -4.0, 0.5, 14.0],
    [0x315565, -4.0, 0.5, 5.42, -4.0, 0.5, 5.0, -4.0, 3.55, 5.0, -4.0, 3.55, 5.42],
    [0x57887f, -4.0, 1.1, 6.7, -4.0, 1.1, 5.5, -4.0, 3.0, 5.5, -4.0, 3.0, 6.7],
    [0x254c61, -4.0, 1.22, 6.57, -4.0, 1.22, 5.63, -4.0, 2.87, 5.63, -4.0, 2.87, 6.57],
    [0x345e6e, -4.0, 0.5, 8.42, -4.0, 0.5, 8.0, -4.0, 3.55, 8.0, -4.0, 3.55, 8.42],
    [0x599087, -4.0, 1.1, 9.7, -4.0, 1.1, 8.5, -4.0, 3.0, 8.5, -4.0, 3.0, 9.7],
    [0x275469, -4.0, 1.22, 9.57, -4.0, 1.22, 8.63, -4.0, 2.87, 8.63, -4.0, 2.87, 9.57],
    [0x315666, -4.0, 0.5, 11.42, -4.0, 0.5, 11.0, -4.0, 3.55, 11.0, -4.0, 3.55, 11.42],
    [0x57877e, -4.0, 1.1, 12.7, -4.0, 1.1, 11.5, -4.0, 3.0, 11.5, -4.0, 3.0, 12.7],
    [0x254b60, -4.0, 1.22, 12.57, -4.0, 1.22, 11.63, -4.0, 2.87, 11.63, -4.0, 2.87, 12.57],
    [0x6b9c94, -4.0, 1.54, 5.84, -4.0, 1.67, 6.1, -4.0, 1.54, 6.36, -4.0, 1.4100000000000001, 6.1],
    [0x6b9b94, -4.0, 1.94, 5.84, -4.0, 2.07, 6.1, -4.0, 1.94, 6.36, -4.0, 1.81, 6.1],
    [0x6b9b94, -4.0, 2.34, 5.84, -4.0, 2.4699999999999998, 6.1, -4.0, 2.34, 6.36, -4.0, 2.21, 6.1],
    [0x7b8470, -4.0, 0.52, 5.54, -4.0, 0.52, 4.9, -4.0, 0.63, 4.9, -4.0, 0.63, 5.54],
    [0x7b8470, -4.0, 3.2, 5.54, -4.0, 3.2, 4.9, -4.0, 3.32, 4.9, -4.0, 3.32, 5.54],
    [0x6ea49c, -4.0, 1.54, 8.84, -4.0, 1.67, 9.1, -4.0, 1.54, 9.36, -4.0, 1.4100000000000001, 9.1],
    [0x6ea39c, -4.0, 1.94, 8.84, -4.0, 2.07, 9.1, -4.0, 1.94, 9.36, -4.0, 1.81, 9.1],
    [0x6da29b, -4.0, 2.34, 8.84, -4.0, 2.4699999999999998, 9.1, -4.0, 2.34, 9.36, -4.0, 2.21, 9.1],
    [0x7d8c78, -4.0, 0.52, 8.54, -4.0, 0.52, 7.9, -4.0, 0.63, 7.9, -4.0, 0.63, 8.54],
    [0x7c8874, -4.0, 3.2, 8.54, -4.0, 3.2, 7.9, -4.0, 3.32, 7.9, -4.0, 3.32, 8.54],
    [0x6b9a93, -4.0, 1.54, 11.84, -4.0, 1.67, 12.1, -4.0, 1.54, 12.36, -4.0, 1.4100000000000001, 12.1],
    [0x6b9a93, -4.0, 1.94, 11.84, -4.0, 2.07, 12.1, -4.0, 1.94, 12.36, -4.0, 1.81, 12.1],
    [0x6b9a93, -4.0, 2.34, 11.84, -4.0, 2.4699999999999998, 12.1, -4.0, 2.34, 12.36, -4.0, 2.21, 12.1],
    [0x7b8470, -4.0, 0.52, 11.54, -4.0, 0.52, 10.9, -4.0, 0.63, 10.9, -4.0, 0.63, 11.54],
    [0x7b8470, -4.0, 3.2, 11.54, -4.0, 3.2, 10.9, -4.0, 3.32, 10.9, -4.0, 3.32, 11.54],
    [0x537a7f, -0.98, 0.0, 1.35, -0.8999999999999999, 0.0, 1.35, -0.8999999999999999, 0.0, 11.0, -0.98, 0.0, 11.0],
    [0x204152, 4.0, 0.0, 14.0, 4.0, 0.0, 1.35, 4.0, 3.8, 1.35, 4.0, 3.8, 14.0],
    [0x446b79, 4.0, 0.35, 14.0, 4.0, 0.35, 1.35, 4.0, 0.5, 1.35, 4.0, 0.5, 14.0],
    [0x315565, 4.0, 0.5, 5.42, 4.0, 0.5, 5.0, 4.0, 3.55, 5.0, 4.0, 3.55, 5.42],
    [0x57887f, 4.0, 1.1, 6.7, 4.0, 1.1, 5.5, 4.0, 3.0, 5.5, 4.0, 3.0, 6.7],
    [0x254c61, 4.0, 1.22, 6.57, 4.0, 1.22, 5.63, 4.0, 2.87, 5.63, 4.0, 2.87, 6.57],
    [0x345e6e, 4.0, 0.5, 8.42, 4.0, 0.5, 8.0, 4.0, 3.55, 8.0, 4.0, 3.55, 8.42],
    [0x599087, 4.0, 1.1, 9.7, 4.0, 1.1, 8.5, 4.0, 3.0, 8.5, 4.0, 3.0, 9.7],
    [0x275469, 4.0, 1.22, 9.57, 4.0, 1.22, 8.63, 4.0, 2.87, 8.63, 4.0, 2.87, 9.57],
    [0x315666, 4.0, 0.5, 11.42, 4.0, 0.5, 11.0, 4.0, 3.55, 11.0, 4.0, 3.55, 11.42],
    [0x57877e, 4.0, 1.1, 12.7, 4.0, 1.1, 11.5, 4.0, 3.0, 11.5, 4.0, 3.0, 12.7],
    [0x254b60, 4.0, 1.22, 12.57, 4.0, 1.22, 11.63, 4.0, 2.87, 11.63, 4.0, 2.87, 12.57],
    [0x6b9c94, 4.0, 1.54, 5.84, 4.0, 1.67, 6.1, 4.0, 1.54, 6.36, 4.0, 1.4100000000000001, 6.1],
    [0x6b9b94, 4.0, 1.94, 5.84, 4.0, 2.07, 6.1, 4.0, 1.94, 6.36, 4.0, 1.81, 6.1],
    [0x6b9b94, 4.0, 2.34, 5.84, 4.0, 2.4699999999999998, 6.1, 4.0, 2.34, 6.36, 4.0, 2.21, 6.1],
    [0x7b8470, 4.0, 0.52, 5.54, 4.0, 0.52, 4.9, 4.0, 0.63, 4.9, 4.0, 0.63, 5.54],
    [0x7b8470, 4.0, 3.2, 5.54, 4.0, 3.2, 4.9, 4.0, 3.32, 4.9, 4.0, 3.32, 5.54],
    [0x6ea49c, 4.0, 1.54, 8.84, 4.0, 1.67, 9.1, 4.0, 1.54, 9.36, 4.0, 1.4100000000000001, 9.1],
    [0x6ea39c, 4.0, 1.94, 8.84, 4.0, 2.07, 9.1, 4.0, 1.94, 9.36, 4.0, 1.81, 9.1],
    [0x6da29b, 4.0, 2.34, 8.84, 4.0, 2.4699999999999998, 9.1, 4.0, 2.34, 9.36, 4.0, 2.21, 9.1],
    [0x7d8c78, 4.0, 0.52, 8.54, 4.0, 0.52, 7.9, 4.0, 0.63, 7.9, 4.0, 0.63, 8.54],
    [0x7c8874, 4.0, 3.2, 8.54, 4.0, 3.2, 7.9, 4.0, 3.32, 7.9, 4.0, 3.32, 8.54],
    [0x6b9a93, 4.0, 1.54, 11.84, 4.0, 1.67, 12.1, 4.0, 1.54, 12.36, 4.0, 1.4100000000000001, 12.1],
    [0x6b9a93, 4.0, 1.94, 11.84, 4.0, 2.07, 12.1, 4.0, 1.94, 12.36, 4.0, 1.81, 12.1],
    [0x6b9a93, 4.0, 2.34, 11.84, 4.0, 2.4699999999999998, 12.1, 4.0, 2.34, 12.36, 4.0, 2.21, 12.1],
    [0x7b8470, 4.0, 0.52, 11.54, 4.0, 0.52, 10.9, 4.0, 0.63, 10.9, 4.0, 0.63, 11.54],
    [0x7b8470, 4.0, 3.2, 11.54, 4.0, 3.2, 10.9, 4.0, 3.32, 10.9, 4.0, 3.32, 11.54],
    [0x537a7f, 0.8999999999999999, 0.0, 1.35, 0.98, 0.0, 1.35, 0.98, 0.0, 11.0, 0.8999999999999999, 0.0, 11.0],
    [0x1e5065, -4.0, 0.0, 13.9, 4.0, 0.0, 13.9, 4.0, 3.8, 13.9, -4.0, 3.8, 13.9],
    [0x3b707d, -1.72, 0.0, 10.85, 1.72, 0.0, 10.85, 1.72, 3.25, 10.85, -1.72, 3.25, 10.85],
    [0x86bdb0, -1.43, 0.03, 10.83, 1.43, 0.03, 10.83, 1.43, 2.89, 10.83, -1.43, 2.89, 10.83],
    [0x1c5360, -1.21, 0.03, 10.81, 1.21, 0.03, 10.81, 1.21, 2.68, 10.81, -1.21, 2.68, 10.81],
    [0x267486, -1.16, 0.1, 10.8, 1.16, 0.1, 10.8, 1.16, 2.44, 10.8, -1.16, 2.44, 10.8],
    [0x45a6a0, -0.85, 0.17, 10.79, 0.85, 0.17, 10.79, 0.85, 2.28, 10.79, -0.85, 2.28, 10.79],
    [0xd4b57a, -0.38, 2.97, 10.81, 0.0, 3.23, 10.81, 0.38, 2.97, 10.81, 0.0, 2.71, 10.81],
    [0x429493, -0.24, 2.97, 10.8, 0.0, 3.13, 10.8, 0.24, 2.97, 10.8, 0.0, 2.81, 10.8],
    [0x61b3b0, -1.8499999999999999, 1.42, 8.56, -1.41, 1.42, 8.56, -1.41, 2.06, 8.56, -1.8499999999999999, 2.06, 8.56],
    [0xbeffff, -1.74, 1.53, 8.53, -1.5199999999999998, 1.53, 8.53, -1.5199999999999998, 1.84, 8.53, -1.74, 1.84, 8.53],
    [0x61b3b0, 1.41, 1.42, 8.56, 1.8499999999999999, 1.42, 8.56, 1.8499999999999999, 2.06, 8.56, 1.41, 2.06, 8.56],
    [0xbeffff, 1.5199999999999998, 1.53, 8.53, 1.74, 1.53, 8.53, 1.74, 1.84, 8.53, 1.5199999999999998, 1.84, 8.53]
];

const LANTERN_PROPS = [
    [-3.53, 5.8, [
        [[0.0, -0.25487, -0.96698], [0x563520, -3.69, 0, 5.52287, -3.37, 0, 5.52287, -3.335, 0.23, 5.46225, -3.725, 0.23, 5.46225]],
        [[0.83743, -0.25487, -0.48349], [0x583621, -3.37, 0, 5.52287, -3.21, 0, 5.8, -3.14, 0.23, 5.8, -3.335, 0.23, 5.46225]],
        [[0.83743, -0.25487, 0.48349], [0x784a2d, -3.21, 0, 5.8, -3.37, 0, 6.07713, -3.335, 0.23, 6.13775, -3.14, 0.23, 5.8]],
        [[-0.0, -0.25487, 0.96698], [0x74472b, -3.37, 0, 6.07713, -3.69, 0, 6.07713, -3.725, 0.23, 6.13775, -3.335, 0.23, 6.13775]],
        [[-0.83743, -0.25487, 0.48349], [0x583621, -3.69, 0, 6.07713, -3.85, 0, 5.8, -3.92, 0.23, 5.8, -3.725, 0.23, 6.13775]],
        [[-0.83743, -0.25487, -0.48349], [0x563520, -3.85, 0, 5.8, -3.69, 0, 5.52287, -3.725, 0.23, 5.46225, -3.92, 0.23, 5.8]],
        [[-0.0, -0.0, -1.0], [0x40403f, -3.725, 0.23, 5.46225, -3.335, 0.23, 5.46225, -3.335, 0.32, 5.46225, -3.725, 0.32, 5.46225]],
        [[0.86603, -0.0, -0.5], [0x424140, -3.335, 0.23, 5.46225, -3.14, 0.23, 5.8, -3.14, 0.32, 5.8, -3.335, 0.32, 5.46225]],
        [[0.86603, -0.0, 0.5], [0x5f5f5e, -3.14, 0.23, 5.8, -3.335, 0.23, 6.13775, -3.335, 0.32, 6.13775, -3.14, 0.32, 5.8]],
        [[-0.0, -0.0, 1.0], [0x5c5b5b, -3.335, 0.23, 6.13775, -3.725, 0.23, 6.13775, -3.725, 0.32, 6.13775, -3.335, 0.32, 6.13775]],
        [[-0.86603, -0.0, 0.5], [0x42403f, -3.725, 0.23, 6.13775, -3.92, 0.23, 5.8, -3.92, 0.32, 5.8, -3.725, 0.32, 6.13775]],
        [[-0.86603, -0.0, -0.5], [0x40403f, -3.92, 0.23, 5.8, -3.725, 0.23, 5.46225, -3.725, 0.32, 5.46225, -3.92, 0.32, 5.8]],
        [[-0.0, -0.0, -1.0], [0x633f2a, -3.725, 0.32, 5.46225, -3.335, 0.32, 5.46225, -3.335, 0.66, 5.46225, -3.725, 0.66, 5.46225]],
        [[0.86603, -0.0, -0.5], [0x65402b, -3.335, 0.32, 5.46225, -3.14, 0.32, 5.8, -3.14, 0.66, 5.8, -3.335, 0.66, 5.46225]],
        [[0.86603, -0.0, 0.5], [0x945e40, -3.14, 0.32, 5.8, -3.335, 0.32, 6.13775, -3.335, 0.66, 6.13775, -3.14, 0.66, 5.8]],
        [[-0.0, -0.0, 1.0], [0x8e5a3d, -3.335, 0.32, 6.13775, -3.725, 0.32, 6.13775, -3.725, 0.66, 6.13775, -3.335, 0.66, 6.13775]],
        [[-0.86603, -0.0, 0.5], [0x64402b, -3.725, 0.32, 6.13775, -3.92, 0.32, 5.8, -3.92, 0.66, 5.8, -3.725, 0.66, 6.13775]],
        [[-0.86603, -0.0, -0.5], [0x633f2a, -3.92, 0.32, 5.8, -3.725, 0.32, 5.46225, -3.725, 0.66, 5.46225, -3.92, 0.66, 5.8]],
        [[-0.0, 0.2116, -0.97736], [0x4e4b49, -3.725, 0.66, 5.46225, -3.335, 0.66, 5.46225, -3.345, 0.74, 5.47957, -3.715, 0.74, 5.47957]],
        [[0.84641, 0.2116, -0.48868], [0x514e4c, -3.335, 0.66, 5.46225, -3.14, 0.66, 5.8, -3.16, 0.74, 5.8, -3.345, 0.74, 5.47957]],
        [[0.84641, 0.2116, 0.48868], [0x767372, -3.14, 0.66, 5.8, -3.335, 0.66, 6.13775, -3.345, 0.74, 6.12043, -3.16, 0.74, 5.8]],
        [[0.0, 0.2116, 0.97736], [0x726f6d, -3.335, 0.66, 6.13775, -3.725, 0.66, 6.13775, -3.715, 0.74, 6.12043, -3.345, 0.74, 6.12043]],
        [[-0.84641, 0.2116, 0.48868], [0x4f4c4a, -3.725, 0.66, 6.13775, -3.92, 0.66, 5.8, -3.9, 0.74, 5.8, -3.715, 0.74, 6.12043]],
        [[-0.84641, 0.2116, -0.48868], [0x4d4b49, -3.92, 0.66, 5.8, -3.725, 0.66, 5.46225, -3.715, 0.74, 5.47957, -3.9, 0.74, 5.8]],
        [[-0.0, 0.32733, -0.94491], [0x67432d, -3.715, 0.74, 5.47957, -3.345, 0.74, 5.47957, -3.375, 0.89, 5.53153, -3.685, 0.89, 5.53153]],
        [[0.81832, 0.32733, -0.47246], [0x6d4730, -3.345, 0.74, 5.47957, -3.16, 0.74, 5.8, -3.22, 0.89, 5.8, -3.375, 0.89, 5.53153]],
        [[0.81832, 0.32733, 0.47246], [0x9d6746, -3.16, 0.74, 5.8, -3.345, 0.74, 6.12043, -3.375, 0.89, 6.06847, -3.22, 0.89, 5.8]],
        [[0.0, 0.32733, 0.94491], [0x986343, -3.345, 0.74, 6.12043, -3.715, 0.74, 6.12043, -3.685, 0.89, 6.06847, -3.375, 0.89, 6.06847]],
        [[-0.81832, 0.32733, 0.47246], [0x68432d, -3.715, 0.74, 6.12043, -3.9, 0.74, 5.8, -3.84, 0.89, 5.8, -3.685, 0.89, 6.06847]],
        [[-0.81832, 0.32733, -0.47246], [0x67432d, -3.9, 0.74, 5.8, -3.715, 0.74, 5.47957, -3.685, 0.89, 5.53153, -3.84, 0.89, 5.8]],
        [[-0.0, 1.0, -0.0], [0x835e3e, -3.685, 0.89, 5.53153, -3.375, 0.89, 5.53153, -3.22, 0.89, 5.8, -3.375, 0.89, 6.06847, -3.685, 0.89, 6.06847, -3.84, 0.89, 5.8]]
    ]],
    [-3.55, 6.65, [
        [[0.0, -0.25487, -0.96698], [0x5a3721, -3.71, 0, 6.37287, -3.39, 0, 6.37287, -3.355, 0.23, 6.31225, -3.745, 0.23, 6.31225]],
        [[0.83743, -0.25487, -0.48349], [0x5c3822, -3.39, 0, 6.37287, -3.23, 0, 6.65, -3.16, 0.23, 6.65, -3.355, 0.23, 6.31225]],
        [[0.83743, -0.25487, 0.48349], [0x7c4c2e, -3.23, 0, 6.65, -3.39, 0, 6.92713, -3.355, 0.23, 6.98775, -3.16, 0.23, 6.65]],
        [[0.0, -0.25487, 0.96698], [0x6f4429, -3.39, 0, 6.92713, -3.71, 0, 6.92713, -3.745, 0.23, 6.98775, -3.355, 0.23, 6.98775]],
        [[-0.83743, -0.25487, 0.48349], [0x5b3822, -3.71, 0, 6.92713, -3.87, 0, 6.65, -3.94, 0.23, 6.65, -3.745, 0.23, 6.98775]],
        [[-0.83743, -0.25487, -0.48349], [0x5a3721, -3.87, 0, 6.65, -3.71, 0, 6.37287, -3.745, 0.23, 6.31225, -3.94, 0.23, 6.65]],
        [[-0.0, -0.0, -1.0], [0x444240, -3.745, 0.23, 6.31225, -3.355, 0.23, 6.31225, -3.355, 0.32, 6.31225, -3.745, 0.32, 6.31225]],
        [[0.86603, -0.0, -0.5], [0x4b4846, -3.355, 0.23, 6.31225, -3.16, 0.23, 6.65, -3.16, 0.32, 6.65, -3.355, 0.32, 6.31225]],
        [[0.86603, -0.0, 0.5], [0x636260, -3.16, 0.23, 6.65, -3.355, 0.23, 6.98775, -3.355, 0.32, 6.98775, -3.16, 0.32, 6.65]],
        [[-0.0, -0.0, 1.0], [0x595755, -3.355, 0.23, 6.98775, -3.745, 0.23, 6.98775, -3.745, 0.32, 6.98775, -3.355, 0.32, 6.98775]],
        [[-0.86603, -0.0, 0.5], [0x454240, -3.745, 0.23, 6.98775, -3.94, 0.23, 6.65, -3.94, 0.32, 6.65, -3.745, 0.32, 6.98775]],
        [[-0.86603, -0.0, -0.5], [0x444240, -3.94, 0.23, 6.65, -3.745, 0.23, 6.31225, -3.745, 0.32, 6.31225, -3.94, 0.32, 6.65]],
        [[-0.0, -0.0, -1.0], [0x67412c, -3.745, 0.32, 6.31225, -3.355, 0.32, 6.31225, -3.355, 0.66, 6.31225, -3.745, 0.66, 6.31225]],
        [[0.86603, -0.0, -0.5], [0x714730, -3.355, 0.32, 6.31225, -3.16, 0.32, 6.65, -3.16, 0.66, 6.65, -3.355, 0.66, 6.31225]],
        [[0.86603, -0.0, 0.5], [0x9a6142, -3.16, 0.32, 6.65, -3.355, 0.32, 6.98775, -3.355, 0.66, 6.98775, -3.16, 0.66, 6.65]],
        [[-0.0, -0.0, 1.0], [0x88563a, -3.355, 0.32, 6.98775, -3.745, 0.32, 6.98775, -3.745, 0.66, 6.98775, -3.355, 0.66, 6.98775]],
        [[-0.86603, -0.0, 0.5], [0x68422c, -3.745, 0.32, 6.98775, -3.94, 0.32, 6.65, -3.94, 0.66, 6.65, -3.745, 0.66, 6.98775]],
        [[-0.86603, -0.0, -0.5], [0x66412c, -3.94, 0.32, 6.65, -3.745, 0.32, 6.31225, -3.745, 0.66, 6.31225, -3.94, 0.66, 6.65]],
        [[-0.0, 0.2116, -0.97736], [0x524d4b, -3.745, 0.66, 6.31225, -3.355, 0.66, 6.31225, -3.365, 0.74, 6.32957, -3.735, 0.74, 6.32957]],
        [[0.84641, 0.2116, -0.48868], [0x5d5855, -3.355, 0.66, 6.31225, -3.16, 0.66, 6.65, -3.18, 0.74, 6.65, -3.365, 0.74, 6.32957]],
        [[0.84641, 0.2116, 0.48868], [0x7d7875, -3.16, 0.66, 6.65, -3.355, 0.66, 6.98775, -3.365, 0.74, 6.97043, -3.18, 0.74, 6.65]],
        [[0.0, 0.2116, 0.97736], [0x6f6a68, -3.355, 0.66, 6.98775, -3.745, 0.66, 6.98775, -3.735, 0.74, 6.97043, -3.365, 0.74, 6.97043]],
        [[-0.84641, 0.2116, 0.48868], [0x524e4b, -3.745, 0.66, 6.98775, -3.94, 0.66, 6.65, -3.92, 0.74, 6.65, -3.735, 0.74, 6.97043]],
        [[-0.84641, 0.2116, -0.48868], [0x514d4a, -3.94, 0.66, 6.65, -3.745, 0.66, 6.31225, -3.735, 0.74, 6.32957, -3.92, 0.74, 6.65]],
        [[-0.0, 0.32733, -0.94491], [0x6b452e, -3.735, 0.74, 6.32957, -3.365, 0.74, 6.32957, -3.395, 0.89, 6.38153, -3.705, 0.89, 6.38153]],
        [[0.81832, 0.32733, -0.47246], [0x7b5036, -3.365, 0.74, 6.32957, -3.18, 0.74, 6.65, -3.24, 0.89, 6.65, -3.395, 0.89, 6.38153]],
        [[0.81832, 0.32733, 0.47246], [0xa56b49, -3.18, 0.74, 6.65, -3.365, 0.74, 6.97043, -3.395, 0.89, 6.91847, -3.24, 0.89, 6.65]],
        [[0.0, 0.32733, 0.94491], [0x946041, -3.365, 0.74, 6.97043, -3.735, 0.74, 6.97043, -3.705, 0.89, 6.91847, -3.395, 0.89, 6.91847]],
        [[-0.81832, 0.32733, 0.47246], [0x6c462f, -3.735, 0.74, 6.97043, -3.92, 0.74, 6.65, -3.86, 0.89, 6.65, -3.705, 0.89, 6.91847]],
        [[-0.81832, 0.32733, -0.47246], [0x6a452e, -3.92, 0.74, 6.65, -3.735, 0.74, 6.32957, -3.705, 0.89, 6.38153, -3.86, 0.89, 6.65]],
        [[-0.0, 1.0, -0.0], [0x8b6341, -3.705, 0.89, 6.38153, -3.395, 0.89, 6.38153, -3.24, 0.89, 6.65, -3.395, 0.89, 6.91847, -3.705, 0.89, 6.91847, -3.86, 0.89, 6.65]]
    ]],
    [3.495, 6.355, [
        [[-0.0, -0.0, -1.0], [0x5f3a26, 3.12, 0, 6.02, 3.87, 0, 6.02, 3.87, 0.48, 6.02, 3.12, 0.48, 6.02]],
        [[-1.0, -0.0, -0.0], [0x663b23, 3.12, 0, 6.69, 3.12, 0, 6.02, 3.12, 0.48, 6.02, 3.12, 0.61, 6.69]],
        [[1.0, -0.0, -0.0], [0x5a3b25, 3.87, 0, 6.02, 3.87, 0, 6.69, 3.87, 0.61, 6.69, 3.87, 0.48, 6.02]],
        [[-0.0, -0.0, 1.0], [0x784b2f, 3.87, 0, 6.69, 3.12, 0, 6.69, 3.12, 0.61, 6.69, 3.87, 0.61, 6.69]],
        [[-0.0, 0.98169, -0.19048], [0x815838, 3.12, 0.48, 6.02, 3.87, 0.48, 6.02, 3.87, 0.61, 6.69, 3.12, 0.61, 6.69]],
        [[-0.0, -0.0, -1.0], [0x7a613e, 3.4, 0.24, 6.008, 3.56, 0.24, 6.008, 3.56, 0.46, 6.008, 3.4, 0.46, 6.008]]
    ]]
];
