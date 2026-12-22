import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;

const RUN_SPEED = 3.3;
const FLY_SPEED = 4.6;
const TURN_RATE = 9.0;
const BACK_SPEED = 1.6;
// Radians a second, and how long a turn takes to get to that.
const STEER_RATE = 2.2;
const STEER_MS = 110.0;
// Pixels from the stick's middle that do nothing, and that do the most.
const STICK_LEAST = 20.0;
const STICK_FULL = 130.0;
const STICK_FORWARD = 60.0;
// A press shorter than this keeps Pip walking.
const TAP_MS = 300;
const STEPS_BACK_MS = 700;
const TIPS = ["UP TO WALK", "SIDES TO TURN", "START TO LEAP"];
const TIP_MS = 2500;
const LEAVE_MS = 2500;
const EASE_MS = 120.0;
const STEP_UP = 0.5;
// Where Pip can't go straight on, the way slips along what is there, at these angles.
const SLIPS = [0.0, 0.6, -0.6, 1.2, -1.2, 1.6, -1.6];
const SLIP_LEAST = 0.35;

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
// How hard the camera swings round behind Pip.
const FOLLOW_RATE = 6.0;
const HORIZON_HIGH = 110.0;

const STAR_REACH = 0.9;
const FRAMES_PER_STAR_CHECK = 6;
const IDLE_MS = 25000;
const STOP_REACH = 1.0;
// Metres to the letter that starts a round.
const OFFER_LEAST = 3.0;
const MUD_SLOWS = 0.6;
const PIG_BOUNCE = 7.4;
const OINK_MS = 1100;
// How much of a bounce the camera goes along with, so that the pig stays in the picture.
const PIG_VIEW = 0.25;
const WORK_MS = 5;
// Seconds ahead that the list of what is seen has to last.
const LIST_LEAD = 0.17;

// What is left of a walk while another app has the screen.
class Pause {
    var x as Float;
    var y as Float;
    var z as Float;
    var facing as Float;
    var hour as Number;
    var stars as Number;
    var taken as Array<Boolean>;
    var touring as Boolean;
    var played as Number;
    var post as Post;

    function initialize(walk as Walk, found as Number, ms as Number) {
        var world = walk.world;
        x = world.pip.x;
        y = world.pip.y;
        z = world.pip.z;
        facing = world.pip.facing;
        hour = world.shop.hour;
        stars = found;
        taken = world.town.taken;
        touring = walk.touring;
        played = ms;
        post = walk.post;
    }
}

class Walk {
    var world as World;
    var eye as Eye = new Eye();
    var finale as Finale;
    var post as Post;
    private var mPip as Pip;
    private var mScore as Label;
    // From -1 to 1: how far the finger is to the right, and forward.
    private var mStickTurn as Float = 0.0;
    private var mStickPush as Float = 0.0;
    // Forward or back while a key is down, and for how long it has been.
    private var mKeyPush as Number = 0;
    private var mKeyMs as Number = 0;
    private var mStepsBack as Number = 0;
    private var mGoing as Boolean = false;
    private var mSteer as Float = 0.0;
    private var mTip as Number = 0;
    private var mLeaving as Number = 0;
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
    private var mPlayed as Number = 0;
    private var mSpin as Float = 0.0;
    private var mTurn as Number = 0;
    private var mPiece as Number = 0;
    private var mLooking as Number = 0;
    private var mOink as Number = 0;

    function initialize(place as World, before as Pause?) {
        world = place;
        mPip = place.pip;
        mScore = new Label(place.width * 3 / 5);
        post = before == null ? new Post() : before.post;
        place.town.hang(post.spot);
        if (before != null) {
            mPip.x = before.x;
            mPip.y = before.y;
            mPip.z = before.z;
            mPip.facing = before.facing;
            mStars = before.stars;
            place.town.taken = before.taken;
            touring = before.touring;
            mPlayed = before.played;
            mTip = TIPS.size() * TIP_MS;
            mHigh = before.z;
        }
        finale = new Finale(mStars == STARS.size());
        eye.turn(mPip.facing);
        look(1000);
        place.town.list(eye, 0.0);
        place.floor.follow(eye);
        place.floor.plan(eye);
    }

    function pause() as Pause {
        return new Pause(self, mStars, mPlayed);
    }

    function report() as String {
        return "at=" + mPip.x.format("%.1f") + "," + mPip.y.format("%.1f") + "," + mPip.z.format("%.1f") + " way=" + Math.toDegrees(eye.heading).format("%d")
            + " large=" + world.town.bytes / 1024 + "K hour=" + world.shop.hour + " stars=" + mStars + " letter=" + post.at;
    }

    function nextHour() as Number {
        if (post.pages.size() > 0) { return post.carrying() ? post.at : world.shop.hour; }
        return finale.wantsNight() ? FIREWORK_HOUR : (world.shop.hour + 1) % LIGHT_HOURS;
    }

    // True for a second press soon after the first.
    function askToLeave() as Boolean {
        if (mLeaving > 0) { return true; }
        letGoOfAll();
        mGoing = false;
        mLeaving = LEAVE_MS;
        return false;
    }

    private function touch() as Void {
        mLeaving = 0;
        if (touring) {
            touring = false;
            mGoing = false;
            mSpeed = 0.0;
            if (!post.carrying()) { offerRound(); }
        }
        mIdle = 0;
    }

    // The tour's stops are places Pip can walk to, and the next ones lie ahead.
    private function offerRound() as Void {
        var stop = mStop;
        for (var i = 0; i < ROUTE.size(); i++) {
            var dx = ROUTE[stop][0] - mPip.x;
            var dy = ROUTE[stop][1] - mPip.y;
            if (dx * dx + dy * dy > OFFER_LEAST * OFFER_LEAST) { break; }
            stop = (stop + 1) % ROUTE.size();
        }
        post.offer(ROUTE[stop][0], ROUTE[stop][1]);
        world.town.hang(post.spot);
    }

    function pressPush(way as Number) as Void {
        touch();
        mKeyPush = way;
        mKeyMs = 0;
    }

    function releasePush() as Void {
        if (mKeyPush == 0) { return; }
        var tap = mKeyMs < TAP_MS;
        mStepsBack = tap && mKeyPush < 0 ? STEPS_BACK_MS : 0;
        mGoing = tap && mKeyPush > 0 && !mGoing;
        mKeyPush = 0;
    }

    // A finger this far to the right of and above the stick's middle. To the side it turns, above it walks, and between
    // them it does both.
    function hold(x as Numeric, y as Numeric) as Void {
        touch();
        var aside = x.abs().toFloat();
        var turn = part((aside - STICK_LEAST) / (STICK_FULL - STICK_LEAST));
        mStickTurn = x < 0 ? -turn : turn;
        mStickPush = y > 0 ? part((y - aside / 2) / STICK_FORWARD) : -part((-y - aside / 2 - STICK_LEAST) / STICK_FORWARD);
    }

    private function part(of as Numeric) as Float {
        return of < 0 ? 0.0 : of > 1 ? 1.0 : of.toFloat();
    }

    function letGo() as Void {
        mStickTurn = 0.0;
        mStickPush = 0.0;
    }

    // Nothing says so when a key comes up while another app has the screen.
    function letGoOfAll() as Void {
        letGo();
        mKeyPush = 0;
    }

    function leap() as Void {
        if (touring) {
            touch();
            return;
        }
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
        var t = ms / 1000.0;
        var push = 0.0;
        if (touring) {
            push = tour();
            var off = within(mAim - pip.facing);
            var most = TURN_RATE * t;
            pip.facing = within(pip.facing + (off > most ? most : off < -most ? -most : off));
        } else {
            mKeyMs += ms;
            if (!finale.won) { mPlayed += ms; }
            mTip += ms;
            mLeaving -= mLeaving > ms ? ms : mLeaving;
            mStepsBack -= mStepsBack > ms ? ms : mStepsBack;
            push = mStickPush != 0 ? mStickPush : mKeyPush != 0 ? mKeyPush.toFloat() : mStepsBack > 0 ? -1.0 : mGoing ? 1.0 : 0.0;
            mSteer = (mSteer + (mStickTurn - mSteer) * (ms < STEER_MS ? ms / STEER_MS : 1.0)).toFloat();
            pip.facing = within(pip.facing + mSteer * STEER_RATE * t);
        }
        mIdle = push != 0 || mStickTurn != 0 || mUp ? 0 : mIdle + ms;
        if (mIdle > IDLE_MS && !touring) { joinTour(); }
        mSpeed += (push * (push < 0 ? BACK_SPEED : mUp ? FLY_SPEED : RUN_SPEED) - mSpeed) * (ms < EASE_MS ? ms / EASE_MS : 1.0);
        mSpeed = mSpeed.toFloat();
        mOink -= mOink > ms ? ms : mOink;
        go(mSpeed * t * (mUp || !muddy() ? 1.0 : MUD_SLOWS));
        fall(t);
        world.props.advance(ms, pip.x, pip.y, post.calling() && !touring);
        if (!touring && post.advance(ms, pip.x, pip.y, pip.z, !mUp)) {
            world.town.hang(post.spot);
            letGoOfAll();
            mGoing = false;
            pip.sparkle();
            buzz(60, 90);
        }
        pip.advance(ms, mSpeed.abs(), mUp, mFlying);
        gather();
        look(ms);
        finale.advance(ms, eye.heading, world.shop.hour);
        world.floor.follow(eye);
        // Of five frames two list what is seen, and two paint.
        mTurn = (mTurn + 1) % 5;
        if (mTurn == 0) {
            world.town.sort(eye, mSpin * LIST_LEAD);
        } else if (mTurn == 1) {
            world.town.pick(eye);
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
        if (far.abs() < 0.002) { return; }
        var pip = mPip;
        for (var i = 0; i < SLIPS.size(); i++) {
            var way = pip.facing + SLIPS[i];
            var part = Math.cos(SLIPS[i]);
            part = far * (part < SLIP_LEAST ? SLIP_LEAST : part);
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

    private function muddy() as Boolean {
        var dx = mPip.x - MUD[0];
        var dy = mPip.y - MUD[1];
        return dx * dx + dy * dy < MUD[2] * MUD[2];
    }

    private function buzz(strength as Number, ms as Number) as Void {
        if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(strength, ms)] as Array<Attention.VibeProfile>); }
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
            mFlying = false;
            if (floor > 0.3 && world.props.hop(pip.x, pip.y)) {
                mRise = PIG_BOUNCE;
                mOink = OINK_MS;
                pip.sparkle();
                buzz(70, 60);
                return;
            }
            mUp = false;
            mRise = 0.0;
        }
    }

    // The camera swings round behind Pip, and comes nearer where a wall is in its way.
    private function look(ms as Number) as Void {
        var pip = mPip;
        var off = within(pip.facing - eye.heading);
        var pull = Math.sin(off) * (off.abs() > 2.6 ? 0.4 : 1.0);
        mSpin = (pull * (touring ? 3.0 : FOLLOW_RATE)).toFloat();
        eye.turn(within(eye.heading + mSpin * ms / 1000));
        var high = mOink > 0 ? pip.z * PIG_VIEW : pip.z;
        mHigh += (high - mHigh) * (ms < 180 ? ms / 180.0 : 1.0);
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
                if (mStars == taken.size()) {
                    finale.start(mPlayed);
                } else if (!touring) {
                    buzz(40, 60);
                }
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
        finale.draw(dc, eye);
        world.floor.draw(dc, eye);
        sky.drift(dc, eye.heading, 0, PETALS_BEHIND);
        mPip.stars(finale);
        world.town.draw(dc, eye);
        post.drawWay(dc, eye, world.props.ringing());
        var title = finale.title();
        var letter = post.label();
        mScore.draw(dc, world.width / 2, world.height - 40, touring && title == null ? "PRESS START" : mLeaving > 0 ? "AGAIN TO LEAVE" : title != null ? title : mOink > 0 ? "OINK!" : mTip < TIPS.size() * TIP_MS ? TIPS[mTip / TIP_MS] : letter != null ? letter : mStars + " / " + STARS.size());
        sky.drift(dc, eye.heading, PETALS_BEHIND, PETALS_ALL);
    }
}
