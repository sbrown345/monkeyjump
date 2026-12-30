import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const GUN_SCALE = 0.95;
const ORANGE = 0xF07820;
const PALE = 0xE8E4D8;
const HEALTH_COLOUR = 0x60E060;
const AMMO_COLOUR = 0xFFB830;
const WEAK = 30;
const ROCKET_COLOUR = 0xF088FF;
const LAUNCHER_SCALE = 1.25;
const DROPS = 230;
// How far from the lantern the gun is lit as.
const IN_HAND = 0.8;
const KICK_MS = 260.0;
const KICK = 46;
const RELOAD_FROM_MS = 420;
const RELOAD_DIP = 120;
const MOST_WORDS = 8;
const WARDEN_BAR = 0.36;
const BANNER_DOWN = 0.16;
const BANNER_SPARE = 4;

// What lies over the view: the gun, the numbers and the words.
class Overlay {
    protected var mWidth as Number;
    protected var mHeight as Number;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform };
    private var mHealthShown as Number = -1;
    private var mHealthPicture as Graphics.BufferedBitmap?;
    private var mLoads as Number = -1;
    private var mLoadsOf as Number = GUN;
    // Where the numbers are, of the screen: health, then shots.
    protected var mHealthAcross as Float = 0.24;
    protected var mHealthDown as Float = 0.74;
    protected var mLoadsAcross as Float = 0.76;
    protected var mLoadsDown as Float = 0.74;
    protected var mInHand as Number = GUN;
    protected var mFigures as Graphics.FontType = Graphics.FONT_SMALL;
    protected var mBanners as Graphics.FontType = Graphics.FONT_TINY;
    // How many there were when the picture of one fewer was made.
    private var mReadyFor as Number = -1;
    private var mLoadsPicture as Graphics.BufferedBitmap?;
    private var mWords as Dictionary<String, Graphics.BufferedBitmap> = {} as Dictionary<String, Graphics.BufferedBitmap>;

    function initialize(width as Number, height as Number) {
        mWidth = width;
        mHeight = height;
        mLook = {:transform => mMatrix};
    }

    // Tints the gun, or doesn't, which takes the watch less.
    function light(tint as Number?) as Void {
        mLook = tint == null ? {:transform => mMatrix} : {:transform => mMatrix, :tintColor => tint} as { :transform as Graphics.AffineTransform };
    }

    function loading(dc as Graphics.Dc, view as Stage, part as Float) as Void {}

    function waiting(dc as Graphics.Dc) as Void {
        text(dc, 0.66, Graphics.FONT_XTINY, "WAITING FOR MEMORY", PALE);
    }

    function over(dc as Graphics.Dc, view as Stage, w as World, kit as Kit, lights as Lights) as Void {}

    protected function hud(dc as Graphics.Dc, w as World, kit as Kit) as Void {
        var health = w.health;
        // Text is slow, so a new number waits for the frame after a shot's sound.
        if (health != mHealthShown && (!w.busy || mHealthPicture == null)) {
            mHealthPicture = words(dc, mFigures, health.toString(), health <= WEAK ? 0xFF4030 : HEALTH_COLOUR);
            mHealthShown = health;
        }
        show(dc, mHealthAcross, mHealthDown, mHealthPicture as Graphics.BufferedBitmap);
        if (w.armed) { loads(dc, w); }
        if (w.hasKey) { dc.drawBitmap(mWidth * 0.82, mHeight * 0.65, kit.sprites[SPRITE_KEY]); }
        if (w.saysFor > 0) { banner(dc, w.says); }
        var warden = w.warden;
        if (warden != null && warden.awake && warden.health > 0) {
            var left = mWidth * (0.5 - WARDEN_BAR / 2);
            var top = mHeight * 0.1;
            var wide = mWidth * WARDEN_BAR;
            dc.setColor(0x400808, Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(left, top, wide, 9);
            dc.setColor(0xFF3020, Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(left, top, wide * warden.health / MONSTER_HEALTH[WARDEN], 9);
        }
        if (w.hurtFor > 0) {
            dc.setColor(0xD01010, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(26);
            struck(dc, w);
            dc.setPenWidth(1);
        }
    }

    protected function struck(dc as Graphics.Dc, w as World) as Void {
        dc.drawCircle(mWidth / 2, mHeight / 2, mWidth / 2 - 8);
    }

    protected function loads(dc as Graphics.Dc, w as World) as Void {
        var weapon = w.weapon;
        var left = weapon == LAUNCHER ? w.rockets : w.ammo;
        if ((left != mLoads || weapon != mLoadsOf) && (!w.busy || mLoadsPicture == null)) {
            mLoadsPicture = count(dc, left, weapon);
            mLoads = left;
            mLoadsOf = weapon;
        } else if (left != mReadyFor && left > 0 && !w.busy && w.lightFor <= 0) {
            // A shot's frame is long enough without a number to draw.
            count(dc, left - 1, weapon);
            mReadyFor = left;
        }
        show(dc, mLoadsAcross, mLoadsDown, mLoadsPicture as Graphics.BufferedBitmap);
    }

    protected function count(dc as Graphics.Dc, loads as Number, weapon as Number) as Graphics.BufferedBitmap {
        return words(dc, mFigures, loads.toString(), countColour(loads, weapon));
    }

    protected function countColour(loads as Number, weapon as Number) as Number {
        return loads == 0 ? 0xFF4030 : colourOf(weapon);
    }

    protected function colourOf(weapon as Number) as Number {
        return weapon == LAUNCHER ? ROCKET_COLOUR : AMMO_COLOUR;
    }

    // Lower on the round screen, the wider it is.
    protected function banner(dc as Graphics.Dc, say as String) as Void {
        var picture = words(dc, mBanners, say, PALE);
        var round = mHeight / 2.0;
        var half = picture.getWidth() / 2.0 + BANNER_SPARE;
        var least = half < round ? 1 - Math.sqrt(1 - half * half / (round * round)).toFloat() : 1.0;
        show(dc, 0.5, least / 2 > BANNER_DOWN ? least / 2 : BANNER_DOWN, picture);
    }

    protected function text(dc as Graphics.Dc, down as Float, font as Graphics.FontType, words as String, colour as Number) as Void {
        put(dc, 0.5, down, font, words, colour);
    }

    protected function put(dc as Graphics.Dc, across as Float, down as Float, font as Graphics.FontType, say as String, colour as Number) as Void {
        show(dc, across, down, words(dc, font, say, colour));
    }

    protected function show(dc as Graphics.Dc, across as Float, down as Float, picture as Graphics.BufferedBitmap) as Void {
        dc.drawBitmap(mWidth * across - picture.getWidth() / 2, mHeight * down, picture);
    }

    protected function made(say as String, colour as Number) as Boolean {
        return mWords.hasKey(say + colour);
    }

    // Words with a shadow, kept as a picture, as text is slow.
    protected function words(dc as Graphics.Dc, font as Graphics.FontType, say as String, colour as Number) as Graphics.BufferedBitmap {
        var key = say + colour;
        var picture = mWords[key];
        if (picture == null) {
            if (mWords.size() >= MOST_WORDS) { mWords = {} as Dictionary<String, Graphics.BufferedBitmap>; }
            picture = Graphics.createBufferedBitmap({:width => dc.getTextWidthInPixels(say, font) + 2, :height => dc.getFontHeight(font) + 2, :alphaBlending => Graphics.ALPHA_BLENDING_FULL}).get() as Graphics.BufferedBitmap;
            var on = picture.getDc();
            on.setColor(0x000000, Graphics.COLOR_TRANSPARENT);
            on.drawText(2, 2, font, say, Graphics.TEXT_JUSTIFY_LEFT);
            on.setColor(colour, Graphics.COLOR_TRANSPARENT);
            on.drawText(0, 0, font, say, Graphics.TEXT_JUSTIFY_LEFT);
            mWords[key] = picture;
        }
        return picture;
    }

    function forget() as Void {
        mHealthShown = -1;
        mLoads = -1;
        mHealthPicture = null;
        mLoadsPicture = null;
        mWords = {} as Dictionary<String, Graphics.BufferedBitmap>;
    }

    // One goes down in the first half of a swap, and the other comes up in the second.
    protected function weapon(dc as Graphics.Dc, w as World, kit as Kit, lights as Lights) as Void {
        var part = w.swapFor > 0 ? 2.0 * w.swapFor / SWAP_MS : 0.0;
        var drop = (part > 1 ? 2 - part : part) * DROPS;
        mInHand = part > 1 ? w.last : w.weapon;
        if (mInHand == LAUNCHER) {
            launcher(dc, w, kit, drop, lights);
        } else {
            drawGun(dc, w, kit, drop, lights);
        }
    }

    protected function launcher(dc as Graphics.Dc, w as World, kit as Kit, drop as Float, lights as Lights) as Void {
        var since = w.sinceLaunch;
        var kick = since < KICK_MS ? 1 - since / KICK_MS : 0.0;
        var reload = since > RELOAD_FROM_MS && since < ROCKET_RELOAD_MS && w.rockets > 0 ? (since - RELOAD_FROM_MS).toFloat() / (ROCKET_RELOAD_MS - RELOAD_FROM_MS) : 0.0;
        var loaded = w.rockets > 0 && (since >= ROCKET_RELOAD_MS || reload > 0.5);
        var picture = loaded ? SPRITE_LAUNCHER1 : SPRITE_LAUNCHER0;
        var scale = LAUNCHER_SCALE * (1 + 0.14 * kick);
        var sway = Math.sin(w.stride * 3.2).toFloat() * 9;
        var dip = (Math.sin(w.stride * 6.4).toFloat() + 1) * 4 + drop + KICK * kick + RELOAD_DIP * Math.sin(reload * Math.PI).toFloat();
        mMatrix.setMatrix([scale, 0.0, mWidth * 0.53 + sway, 0.0, scale, mHeight * 0.6 + dip]);
        dc.drawBitmap2(0, 0, kit.sprites[picture], mLook);
    }

    protected function drawGun(dc as Graphics.Dc, w as World, kit as Kit, drop as Float, lights as Lights) as Void {
        var sway = Math.sin(w.stride * 3.2).toFloat() * 9;
        var dip = (Math.sin(w.stride * 6.4).toFloat() + 1) * 4 + (w.flash > 0 ? 14 : 0) + drop;
        var x = mWidth / 2 + sway - GUN_SCALE * SPRITE_WIDE[SPRITE_GUN] / 2;
        var y = mHeight - GUN_SCALE * SPRITE_TALL[SPRITE_GUN] * 0.8 + dip;
        if (w.flash > 0) { lights.flash(dc, mWidth / 2 + sway, y + 6); }
        mMatrix.setMatrix([GUN_SCALE, 0.0, x, 0.0, GUN_SCALE, y]);
        dc.drawBitmap2(0, 0, kit.sprites[SPRITE_GUN], mLook);
    }
}
