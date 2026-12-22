import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const PIG_VIEWS = 8;
const JINGLE_MS = 640;
const SWING_MS = 110;
const HOP_MS = 320;
// Metres from the mud within which the bells ring for anyone, and the pauses between two rings.
const BELLS_REACH = 7.0;
const BELLS_LEAST_MS = 650;
const BELLS_MS_PER_METRE = 140;
const PIG_FARTHEST = 18 * PLACE_UNIT;
const LETTER_HIGH = 0.55;

// What moves in the town besides Pip and the stars: the pigs, and the letter that floats where Pip has to go.
class Props {
    private var mShop as Shop;
    private var mPictures as Array<Picture?> = new [5 * PIG_POSES] as Array<Picture?>;
    private var mLetter as Picture = copied(Rez.Drawables.Letter);
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode };
    private var mClock as Number = 0;
    // Since the bells rang, and since somebody jumped on a pig.
    private var mRung as Number = JINGLE_MS;
    private var mHopped as Number = HOP_MS;
    private var mUnder as Number = 0;

    function initialize(shop as Shop) {
        mShop = shop;
        mLook = {:transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }

    private function copied(id as ResourceId) as Picture {
        var from = WatchUi.loadResource(id) as WatchUi.BitmapResource;
        var out = newPicture(from.getWidth(), from.getHeight());
        out.getDc().drawBitmap(0, 0, from);
        return out;
    }

    // `calling` is when somebody has to find them: then they ring wherever Pip is, more often as Pip comes nearer.
    function advance(ms as Number, x as Float, y as Float, calling as Boolean) as Void {
        mClock += ms;
        mRung += ms;
        mHopped += ms;
        var dx = MUD[0] - x;
        var dy = MUD[1] - y;
        var far = Math.sqrt(dx * dx + dy * dy);
        if ((calling || far < BELLS_REACH) && mRung > BELLS_LEAST_MS + far * BELLS_MS_PER_METRE) { ring(); }
    }

    function ringing() as Boolean {
        return mRung < JINGLE_MS;
    }

    private function ring() as Void {
        mRung = 0;
        if (Attention has :ToneProfile) {
            Attention.playTone({:toneProfile => [new Attention.ToneProfile(2637, 50), new Attention.ToneProfile(3520, 60), new Attention.ToneProfile(3136, 90)] as Array<Attention.ToneProfile>});
        }
    }

    // True when Pip lands on a pig, which doesn't mind.
    function hop(x as Float, y as Float) as Boolean {
        for (var i = 0; i < PIGS.size(); i++) {
            var dx = PIGS[i][0] - x;
            var dy = PIGS[i][1] - y;
            var reach = 0.45 * PIGS[i][3] + 0.25;
            if (dx * dx + dy * dy < reach * reach) {
                mUnder = i;
                mHopped = 0;
                ring();
                return true;
            }
        }
        return false;
    }

    function drawPig(dc as Graphics.Dc, eye as Eye, which as Number) as Void {
        var pig = PIGS[which];
        var dx = pig[0] - eye.x;
        var dy = pig[1] - eye.y;
        var ahead = dx * eye.sin + dy * eye.cos;
        if (ahead < 0.9) { return; }
        // From the side the camera is on, not from where it looks: a pig near the edge of the screen would turn along.
        var turn = Math.round((pig[2] - Math.atan2(dx, dy)) / FULL_TURN * PIG_VIEWS).toNumber() % PIG_VIEWS;
        if (turn < 0) { turn += PIG_VIEWS; }
        var mirrored = turn > PIG_VIEWS / 2;
        if (mirrored) { turn = PIG_VIEWS - turn; }
        var pose = mRung < JINGLE_MS ? 1 + (mRung / SWING_MS + which) % 2 : (mClock / 900 + which * 2) % 5 == 0 ? 2 : 0;
        var index = turn * PIG_POSES + pose;
        var picture = mPictures[index];
        if (picture == null) {
            picture = copied($.pigPictures()[index]);
            mPictures[index] = picture;
        }
        var metre = FOCAL / ahead;
        var scale = pig[3] * metre / PIG_PIXELS;
        var squash = 1.0;
        if (which == mUnder && mHopped < HOP_MS) { squash = 1 - 0.4 * Math.sin(HALF_TURN * mHopped / HOP_MS); }
        var across = dc.getWidth() / 2 + (dx * eye.cos - dy * eye.sin) * metre;
        var wide = scale * (2 - squash);
        var tall = scale * squash;
        var half = picture.getWidth() / 2 * wide;
        mMatrix.setMatrix([mirrored ? -wide : wide, 0.0, mirrored ? across + half : across - half, 0.0, tall, eye.horizon + eye.z * metre - PIG_FOOT * tall] as Six);
        mLook[:tintColor] = mShop.tint;
        dc.drawBitmap2(0, 0, picture, mLook);
    }

    function drawLetter(dc as Graphics.Dc, eye as Eye, at as Array<Float>) as Void {
        var dx = at[0] - eye.x;
        var dy = at[1] - eye.y;
        var ahead = dx * eye.sin + dy * eye.cos;
        if (ahead < 0.8) { return; }
        var metre = FOCAL / ahead;
        var tall = metre / PIG_PIXELS;
        // It turns like a card on a string.
        var wide = tall * Math.cos(mClock / 420.0);
        var high = at[2] + LETTER_HIGH + Math.sin(mClock / 300.0) * 0.1;
        var across = dc.getWidth() / 2 + (dx * eye.cos - dy * eye.sin) * metre;
        mMatrix.setMatrix([wide, 0.0, across - mLetter.getWidth() / 2 * wide, 0.0, tall, eye.horizon + (eye.z - high) * metre - mLetter.getHeight() * tall] as Six);
        mLook[:tintColor] = 0xFFFFFF;
        dc.drawBitmap2(0, 0, mLetter, mLook);
    }
}
