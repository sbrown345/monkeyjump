import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;

const RUN_SPEED = 3.3;
const FLY_SPEED = 4.6;
const TURN_RATE = 9.0;
const STICK_FULL = 90.0;
const STICK_LEAST = 22.0;
const PRESS_TURN = HALF_TURN / 6;
const EASE_MS = 120.0;
const STEP_UP = 0.5;
// Where Pip can't go straight on, the way slips along what is there, at these angles.
const SLIPS = [0.0, 0.6, -0.6, 1.2, -1.2];

const LEAP = 6.2;
const FLAP = 4.4;
const GRAVITY = -15.0;
const GLIDE_GRAVITY = -5.0;
const GLIDE_FALL = -1.5;
const CEILING = 6.6;

const PIP_AWAY = 3.7;
const EYE_ABOVE = 2.1;
const EYE_CLOSEST = 1.7;
// Metres the camera sinks for each it comes nearer, so that Pip stays in the picture.
const EYE_SINK = 0.45;
const EYE_CLEAR = 0.5;
const EYE_STEPS = [0.5, 0.65, 0.8, 1.0];
const HORIZON_HIGH = 110.0;

const STAR_REACH = 0.9;
const FRAMES_PER_STAR_CHECK = 6;
const IDLE_MS = 25000;
const STOP_REACH = 1.0;
const WORK_MS = 5;
// Seconds ahead that the list of what is seen has to last.
const LIST_LEAD = 0.13;

class Walk {
    var world as World;
    var eye as Eye = new Eye();
    private var mPip as Pip;
    private var mScore as Label;
    private var mStickX as Float = 0.0;
    private var mStickY as Float = 0.0;
    private var mHeld as Boolean = false;
    private var mGoing as Boolean = false;
    private var mAim as Float = 0.0;
    private var mSpeed as Float = 0.0;
    private var mRise as Float = 0.0;
    private var mUp as Boolean = false;
    private var mFlying as Boolean = false;
    private var mBack as Float = PIP_AWAY;
    private var mRoom as Float = PIP_AWAY;
    private var mHigh as Float = 0.0;
    var touring as Boolean = true;
    private var mStop as Number = 0;
    private var mIdle as Number = 0;
    private var mStars as Number = 0;
    private var mSpin as Float = 0.0;
    private var mTurn as Number = 0;
    private var mPiece as Number = 0;
    private var mLooking as Number = 0;

    function initialize(place as World) {
        world = place;
        mPip = place.pip;
        mScore = new Label(place.width / 2);
        eye.turn(0.0);
        look(1000);
        place.town.list(eye, 0.0);
        place.floor.follow(eye);
        place.floor.plan(eye);
    }

    function report() as String {
        return "at=" + mPip.x.format("%.1f") + "," + mPip.y.format("%.1f") + "," + mPip.z.format("%.1f") + " way=" + Math.toDegrees(eye.heading).format("%d")
            + " large=" + world.town.bytes / 1024 + "K hour=" + world.shop.hour + " stars=" + mStars;
    }

    private function touch() as Void {
        if (touring) {
            touring = false;
            mGoing = false;
            mAim = mPip.facing;
        }
        mIdle = 0;
    }

    function pressGo() as Void {
        touch();
        mGoing = !mGoing;
        mAim = mPip.facing;
    }

    function pressSide(way as Number) as Void {
        touch();
        mAim += way * PRESS_TURN;
    }

    // A finger this far to the right of and above the stick's middle.
    function hold(x as Numeric, y as Numeric) as Void {
        touch();
        mGoing = false;
        mHeld = true;
        mStickX = x.toFloat();
        mStickY = y.toFloat();
    }

    function letGo() as Void {
        if (mHeld) { mAim = mPip.facing; }
        mHeld = false;
    }

    function leap() as Void {
        touch();
        jump();
    }

    private function jump() as Void {
        if (mUp) {
            mFlying = true;
            mRise = FLAP;
        } else {
            mUp = true;
            mRise = LEAP;
        }
    }

    function advance(ms as Number) as Void {
        var pip = mPip;
        var push = 0.0;
        if (touring) {
            push = tour();
        } else if (mHeld) {
            var long = Math.sqrt(mStickX * mStickX + mStickY * mStickY);
            if (long > STICK_LEAST) {
                push = long > STICK_FULL ? 1.0 : (long / STICK_FULL).toFloat();
                mAim = eye.heading + Math.atan2(mStickX, mStickY).toFloat();
            }
        } else if (mGoing) {
            push = 1.0;
        }
        mIdle = push > 0 || mUp ? 0 : mIdle + ms;
        if (mIdle > IDLE_MS && !touring) { joinTour(); }
        var t = ms / 1000.0;
        var off = within(mAim - pip.facing);
        var most = TURN_RATE * t;
        pip.facing = within(pip.facing + (off > most ? most : off < -most ? -most : off)).toFloat();
        mSpeed += (push * (mUp ? FLY_SPEED : RUN_SPEED) - mSpeed) * (ms < EASE_MS ? ms / EASE_MS : 1.0);
        mSpeed = mSpeed.toFloat();
        go(mSpeed * t);
        fall(t);
        pip.advance(ms, mSpeed, mUp, mFlying);
        gather();
        look(ms);
        world.floor.follow(eye);
        // One frame in five lists what is seen, and two paint.
        mTurn = (mTurn + 1) % 5;
        if (mTurn == 0) {
            world.town.list(eye, mSpin * LIST_LEAD);
        } else if (mTurn % 2 == 0) {
            world.shop.work(WORK_MS);
        }
        world.floor.plan(eye);
    }

    private function within(angle as Numeric) as Float {
        while (angle > HALF_TURN) { angle -= FULL_TURN; }
        while (angle < -HALF_TURN) { angle += FULL_TURN; }
        return angle.toFloat();
    }

    private function go(far as Float) as Void {
        if (far < 0.002) { return; }
        var pip = mPip;
        for (var i = 0; i < SLIPS.size(); i++) {
            var way = pip.facing + SLIPS[i];
            var part = far * Math.cos(SLIPS[i]);
            var x = (pip.x + Math.sin(way) * part).toFloat();
            var y = (pip.y + Math.cos(way) * part).toFloat();
            if (world.ground(x, y) <= pip.z + STEP_UP) {
                pip.x = x;
                pip.y = y;
                return;
            }
        }
        mSpeed = 0.0;
    }

    private function fall(t as Float) as Void {
        var pip = mPip;
        var floor = world.ground(pip.x, pip.y);
        pip.floor = floor;
        if (!mUp && pip.z > floor + STEP_UP) { mUp = true; }
        if (!mUp) {
            pip.z += (floor - pip.z) * (t < 0.08 ? t / 0.08 : 1.0);
            return;
        }
        mRise += (mFlying && mRise < 1 ? GLIDE_GRAVITY : GRAVITY) * t;
        if (mFlying && mRise < GLIDE_FALL) { mRise = GLIDE_FALL; }
        pip.z += mRise * t;
        if (pip.z > CEILING) {
            pip.z = CEILING;
            if (mRise > 0) { mRise = 0.0; }
        }
        if (pip.z <= floor) {
            pip.z = floor;
            mUp = false;
            mFlying = false;
            mRise = 0.0;
        }
    }

    // The camera swings round behind Pip, and comes nearer where a wall is in its way.
    private function look(ms as Number) as Void {
        var pip = mPip;
        var off = within(pip.facing - eye.heading);
        var pull = Math.sin(off) * (off.abs() > 2.6 ? 0.4 : 1.0);
        var rate = mHeld ? 1.5 : 3.0;
        mSpin = mSpeed > 0.3 || !mHeld ? (pull * rate).toFloat() : 0.0;
        eye.turn(within(eye.heading + mSpin * ms / 1000));
        mHigh += (pip.z - mHigh) * (ms < 180 ? ms / 180.0 : 1.0);
        var z = mHigh + EYE_ABOVE;
        if (mTurn % 2 == 0) { mRoom = room(z - EYE_CLEAR); }
        var room = mRoom;
        mBack += (room - mBack) * (room < mBack ? (ms < 60 ? ms / 60.0 : 1.0) : (ms < 400 ? ms / 400.0 : 1.0));
        eye.x = (pip.x - eye.sin * mBack).toFloat();
        eye.y = (pip.y - eye.cos * mBack).toFloat();
        eye.z = (z - (PIP_AWAY - mBack) * EYE_SINK).toFloat();
        var horizon = HORIZON - (mHigh > 0 ? mHigh : 0) * 16;
        eye.horizon = Math.round(horizon < HORIZON_HIGH ? HORIZON_HIGH : horizon).toFloat();
    }

    // How far behind Pip the camera can be at this height.
    private function room(z as Float) as Float {
        var s = eye.sin;
        var c = eye.cos;
        var x = mPip.x;
        var y = mPip.y;
        for (var i = 0; i < EYE_STEPS.size(); i++) {
            var back = EYE_STEPS[i] * PIP_AWAY;
            if (world.roomy(x - s * back, y - c * back) > z) { return i == 0 ? EYE_CLOSEST : EYE_STEPS[i - 1] * PIP_AWAY; }
        }
        return PIP_AWAY;
    }

    private function gather() as Void {
        var taken = world.town.taken;
        var pip = mPip;
        mLooking = (mLooking + 1) % FRAMES_PER_STAR_CHECK;
        for (var i = mLooking; i < taken.size(); i += FRAMES_PER_STAR_CHECK) {
            if (taken[i]) { continue; }
            var at = STARS[i];
            if ((at[0] - pip.x).abs() < STAR_REACH && (at[1] - pip.y).abs() < STAR_REACH && (at[2] - pip.z - 0.6).abs() < STAR_REACH) {
                taken[i] = true;
                mStars++;
                pip.sparkle();
                if (!touring && Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(40, 60)] as Array<Attention.VibeProfile>); }
            }
        }
    }

    private function joinTour() as Void {
        touring = true;
        var least = 9.0e9;
        for (var i = 0; i < ROUTE.size(); i++) {
            var dx = ROUTE[i][0] - mPip.x;
            var dy = ROUTE[i][1] - mPip.y;
            if (dx * dx + dy * dy < least) {
                least = dx * dx + dy * dy;
                mStop = i;
            }
        }
    }

    private function tour() as Float {
        var dx = ROUTE[mStop][0] - mPip.x;
        var dy = ROUTE[mStop][1] - mPip.y;
        if (dx * dx + dy * dy < STOP_REACH * STOP_REACH) { mStop = (mStop + 1) % ROUTE.size(); }
        mAim = Math.atan2(dx, dy).toFloat();
        return 0.75;
    }

    // Repaints the floor, the sky and what the camera sees of the town, while nobody can see it. False when it is done.
    function repaint(ms as Number) as Boolean {
        var until = System.getTimer() + ms;
        var town = world.town;
        var floor = world.floor;
        do {
            if (mPiece < floor.pieces()) {
                floor.lay(mPiece);
                mPiece++;
                if (mPiece == floor.pieces()) {
                    floor.forget();
                    floor.follow(eye);
                    town.list(eye, 0.0);
                }
                continue;
            }
            if (floor.sharpen() || world.sky.rehang()) { continue; }
            var face = town.dull();
            if (face == null) {
                mPiece = 0;
                town.list(eye, 0.0);
                floor.plan(eye);
                return false;
            }
            world.shop.sketch(face);
        } while (System.getTimer() < until);
        return true;
    }

    function draw(dc as Graphics.Dc) as Void {
        var sky = world.sky;
        sky.draw(dc, eye);
        world.floor.draw(dc, eye);
        sky.drift(dc, eye.heading, 0, PETALS_BEHIND);
        world.town.draw(dc, eye);
        mScore.draw(dc, world.width / 2, world.height - 40, touring ? "PRESS START" : mStars + " / " + STARS.size());
        sky.drift(dc, eye.heading, PETALS_BEHIND, PETALS_ALL);
    }
}
