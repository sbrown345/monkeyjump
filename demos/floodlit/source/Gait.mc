import Toybox.Lang;
import Toybox.Math;

enum { GAIT_RUN, GAIT_DRIVE, GAIT_MARKS, GAIT_SET }

// Steps out of the blocks before a runner is upright.
const DRIVE_STEPS = 6;
// As in art/body.py: the part of a stride that a foot is down, and metres from the hips to it as it lands and leaves.
const DOWN_FOR = [0.21, 0.29] as Array<Float>;
const LANDS_M = [0.40, 0.14] as Array<Float>;
const LEAVES_M = [-0.42, -0.44] as Array<Float>;
const MOST_ADRIFT_M = 0.6;

// Which picture of a stride a runner is in, and where it stands so that a foot on the ground stays put.
// A step taken is seldom as long as the one modelled: the runner makes up the difference in the air.
class Gait {
    var kind as Number = GAIT_MARKS;
    var part as Float = 0.0;
    var x as Float = 0.0;
    private var mStep as Number = -1;
    private var mFoot as Float = 0.0;
    // Metres that the runner is shown ahead of its true place: now, at the last landing, and as that foot left the ground.
    private var mAdrift as Float = 0.0;
    private var mLanded as Float = 0.0;
    private var mLeft as Float = 0.0;
    private var mGain as Float = 0.0;

    function wait(isSet as Boolean) as Void {
        kind = isSet ? GAIT_SET : GAIT_MARKS;
        part = 0.0;
        x = 0.0;
        mStep = -1;
        mAdrift = 0.0;
        mGain = 0.0;
    }

    // At is metres along the track, leg the steps run, many the pictures in a stride.
    function advance(many as Number, at as Float, leg as Float) as Void {
        kind = leg < DRIVE_STEPS ? GAIT_DRIVE : GAIT_RUN;
        var step = leg.toNumber();
        // The time of the picture shown, not of the leg: the foot must stay put in the picture.
        var half = many / 2;
        var shown = Math.floor((leg - step) * half).toFloat() / half;
        part = (step % 2 + shown) / 2 + 0.001;
        var down = DOWN_FOR[kind] * 2;
        if (step != mStep) {
            mStep = step;
            mFoot = at + mAdrift + LANDS_M[kind];
            mLanded = mAdrift;
        }
        if (shown <= down) {
            x = mFoot - LANDS_M[kind] - (LEAVES_M[kind] - LANDS_M[kind]) * shown / down;
            mLeft = x - at;
            mGain = mLeft - mLanded;
        } else {
            // Back through the air, to land as far behind as the next step will gain.
            var to = mGain * -0.5;
            var left = (1 - shown) / (1 - down);
            x = at + to + (mLeft - to) * left;
        }
        if (x > at + MOST_ADRIFT_M) { x = at + MOST_ADRIFT_M; }
        if (x < at - MOST_ADRIFT_M) { x = at - MOST_ADRIFT_M; }
        mAdrift = x - at;
    }
}
