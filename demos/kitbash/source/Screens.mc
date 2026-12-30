import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const GUN_SCALE = 0.95;
const NAME = "KITBASH";
const ORANGE = 0xF07820;
const PALE = 0xE8E4D8;
const HEALTH_COLOUR = 0x60E060;
const AMMO_COLOUR = 0xFFB830;
const WEAK = 30;
const ROCKET_COLOUR = 0xF088FF;
const LAUNCHER_SCALE = 1.25;
(:roomy) const DROPS = 230;
(:tight) const DROPS = 138;
// How far from the lantern the gun is lit as.
const IN_HAND = 0.8;
const KICK_MS = 260.0;
(:roomy) const KICK = 46;
(:tight) const KICK = 28;
const RELOAD_FROM_MS = 420;
(:roomy) const RELOAD_DIP = 120;
(:tight) const RELOAD_DIP = 72;
(:roomy) const SWAY = 9;
(:tight) const SWAY = 5;
(:roomy) const BOB = 4;
(:tight) const BOB = 2;
(:roomy) const JOLT = 14;
(:tight) const JOLT = 8;
(:roomy) const HURT_WIDE = 26;
(:tight) const HURT_WIDE = 16;
const MOST_WORDS = 8;
const WARDEN_BAR = 0.36;
const BANNER_DOWN = 0.16;
const BANNER_SPARE = 4;

// What lies over the view: the gun, the numbers and the words.
class Screens {
    private var mWidth as Number;
    private var mHeight as Number;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform };
    private var mHealthShown as Number = -1;
    private var mHealthPicture as Graphics.BufferedBitmap?;
    private var mLoads as Number = -1;
    private var mLaunches as Boolean = false;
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

    function loading(dc as Graphics.Dc, view as KitbashView, part as Float) as Void {
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        if (view.at == AT_TITLE) {
            title(dc, view);
        } else {
            text(dc, 0.36, Graphics.FONT_MEDIUM, NAME, ORANGE);
            text(dc, 0.49, Graphics.FONT_TINY, levelNames()[view.number], PALE);
        }
        dc.setColor(ORANGE, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(mWidth * 0.25, mHeight * 0.62, mWidth * 0.5 * part, 8);
    }

    function waiting(dc as Graphics.Dc) as Void {
        text(dc, 0.66, Graphics.FONT_XTINY, "WAITING FOR MEMORY", PALE);
    }

    function over(dc as Graphics.Dc, view as KitbashView, w as World, kit as Kit, lights as Lights) as Void {
        var at = view.at;
        if (at != AT_DEAD) { weapon(dc, w, kit, lights); }
        if (at == AT_PLAY) {
            hud(dc, w, kit);
        } else if (at == AT_TITLE) {
            title(dc, view);
        } else if (at == AT_PAUSE) {
            var sound = view.sound;
            card(dc, "PAUSED", "START  GO ON", "DOWN  SOUND " + (sound == null || sound.on ? "ON" : "OFF"), "BACK  TITLE", PALE);
        } else if (at == AT_DEAD) {
            card(dc, "YOU DIED", w.level.name, w.kills + " OF " + w.many + " KILLED", "START  TRY AGAIN", 0xFF4030);
        } else if (at == AT_CLEAR) {
            card(dc, "WAY OUT", clock(w.ms), w.kills + " OF " + w.many + " KILLED", "START  NEXT LEVEL", 0x50E8FF);
        } else {
            card(dc, "YOU ESCAPED", "TIME " + clock(view.pastMs), view.first == 0 ? "BEST " + clock(view.best) : "FROM LEVEL " + (view.first + 1), "START  TITLE", 0x50E8FF);
        }
    }

    private function title(dc as Graphics.Dc, view as KitbashView) as Void {
        text(dc, 0.1, Graphics.FONT_LARGE, NAME, ORANGE);
        dc.setColor(0x08080C, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, mHeight * 0.245, mWidth, mHeight * 0.195);
        text(dc, 0.25, Graphics.FONT_SMALL, view.offer, PALE);
        text(dc, 0.355, Graphics.FONT_XTINY, "UP / DOWN  CHOOSE", AMMO_COLOUR);
        text(dc, 0.72, Graphics.FONT_SMALL, "START TO PLAY", PALE);
        if (view.best > 0) { text(dc, 0.82, Graphics.FONT_XTINY, "BEST " + clock(view.best), AMMO_COLOUR); }
    }

    private function hud(dc as Graphics.Dc, w as World, kit as Kit) as Void {
        var health = w.health;
        // Text is slow, so a new number waits for the frame after a shot's sound.
        if (health != mHealthShown && (!w.busy || mHealthPicture == null)) {
            mHealthPicture = words(dc, Graphics.FONT_SMALL, health.toString(), health <= WEAK ? 0xFF4030 : HEALTH_COLOUR);
            mHealthShown = health;
        }
        show(dc, 0.24, 0.74, mHealthPicture as Graphics.BufferedBitmap);
        var launches = w.weapon == LAUNCHER;
        var loads = launches ? w.rockets : w.ammo;
        if ((loads != mLoads || launches != mLaunches) && (!w.busy || mLoadsPicture == null)) {
            mLoadsPicture = count(dc, loads, launches);
            mLoads = loads;
            mLaunches = launches;
        } else if (loads != mReadyFor && loads > 0 && !w.busy && w.lightFor <= 0) {
            // A shot's frame is long enough without a number to draw.
            count(dc, loads - 1, launches);
            mReadyFor = loads;
        }
        show(dc, 0.76, 0.74, mLoadsPicture as Graphics.BufferedBitmap);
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
            dc.setPenWidth(HURT_WIDE);
            dc.drawCircle(mWidth / 2, mHeight / 2, mWidth / 2 - HURT_WIDE / 3);
            dc.setPenWidth(1);
        }
    }

    private function count(dc as Graphics.Dc, loads as Number, launches as Boolean) as Graphics.BufferedBitmap {
        return words(dc, Graphics.FONT_SMALL, loads.toString(), loads == 0 ? 0xFF4030 : launches ? ROCKET_COLOUR : AMMO_COLOUR);
    }

    // Lower on the round screen, the wider it is.
    private function banner(dc as Graphics.Dc, say as String) as Void {
        var picture = words(dc, Graphics.FONT_TINY, say, PALE);
        var round = mHeight / 2.0;
        var half = picture.getWidth() / 2.0 + BANNER_SPARE;
        var least = half < round ? 1 - Math.sqrt(1 - half * half / (round * round)).toFloat() : 1.0;
        show(dc, 0.5, least / 2 > BANNER_DOWN ? least / 2 : BANNER_DOWN, picture);
    }

    private function card(dc as Graphics.Dc, title as String, first as String, second as String, third as String, colour as Number) as Void {
        dc.setColor(0x08080C, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, mHeight * 0.24, mWidth, mHeight * 0.52);
        dc.setColor(colour, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, mHeight * 0.24, mWidth, 4);
        dc.fillRectangle(0, mHeight * 0.76, mWidth, 4);
        text(dc, 0.26, Graphics.FONT_MEDIUM, title, colour);
        text(dc, 0.42, Graphics.FONT_TINY, first, PALE);
        text(dc, 0.52, Graphics.FONT_TINY, second, PALE);
        text(dc, 0.63, Graphics.FONT_TINY, third, AMMO_COLOUR);
    }

    private function text(dc as Graphics.Dc, down as Float, font as Graphics.FontDefinition, words as String, colour as Number) as Void {
        put(dc, 0.5, down, font, words, colour);
    }

    private function put(dc as Graphics.Dc, across as Float, down as Float, font as Graphics.FontDefinition, say as String, colour as Number) as Void {
        show(dc, across, down, words(dc, font, say, colour));
    }

    private function show(dc as Graphics.Dc, across as Float, down as Float, picture as Graphics.BufferedBitmap) as Void {
        dc.drawBitmap(mWidth * across - picture.getWidth() / 2, mHeight * down, picture);
    }

    // Words with a shadow, kept as a picture: text takes the watch 2 ms a line.
    private function words(dc as Graphics.Dc, font as Graphics.FontDefinition, say as String, colour as Number) as Graphics.BufferedBitmap {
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

    private function clock(ms as Number) as String {
        return (ms / 60000) + ":" + (ms / 1000 % 60).format("%02d");
    }

    // One goes down in the first half of a swap, and the other comes up in the second.
    private function weapon(dc as Graphics.Dc, w as World, kit as Kit, lights as Lights) as Void {
        var part = w.swapFor > 0 ? 2.0 * w.swapFor / SWAP_MS : 0.0;
        var drop = (part > 1 ? 2 - part : part) * DROPS;
        if ((w.weapon == LAUNCHER) == (part <= 1)) {
            launcher(dc, w, kit, drop);
        } else {
            gun(dc, w, kit, drop, lights);
        }
    }

    private function launcher(dc as Graphics.Dc, w as World, kit as Kit, drop as Float) as Void {
        var since = w.sinceLaunch;
        var kick = since < KICK_MS ? 1 - since / KICK_MS : 0.0;
        var reload = since > RELOAD_FROM_MS && since < ROCKET_RELOAD_MS && w.rockets > 0 ? (since - RELOAD_FROM_MS).toFloat() / (ROCKET_RELOAD_MS - RELOAD_FROM_MS) : 0.0;
        var loaded = w.rockets > 0 && (since >= ROCKET_RELOAD_MS || reload > 0.5);
        var picture = loaded ? SPRITE_LAUNCHER1 : SPRITE_LAUNCHER0;
        var scale = LAUNCHER_SCALE * (1 + 0.14 * kick);
        var sway = Math.sin(w.stride * 3.2).toFloat() * SWAY;
        var dip = (Math.sin(w.stride * 6.4).toFloat() + 1) * BOB + drop + KICK * kick + RELOAD_DIP * Math.sin(reload * Math.PI).toFloat();
        mMatrix.setMatrix([scale, 0.0, mWidth * 0.53 + sway, 0.0, scale, mHeight * 0.6 + dip]);
        dc.drawBitmap2(0, 0, kit.sprites[picture], mLook);
    }

    private function gun(dc as Graphics.Dc, w as World, kit as Kit, drop as Float, lights as Lights) as Void {
        var sway = Math.sin(w.stride * 3.2).toFloat() * SWAY;
        var dip = (Math.sin(w.stride * 6.4).toFloat() + 1) * BOB + (w.flash > 0 ? JOLT : 0) + drop;
        var x = mWidth / 2 + sway - GUN_SCALE * SPRITE_WIDE[SPRITE_GUN] / 2;
        var y = mHeight - GUN_SCALE * SPRITE_TALL[SPRITE_GUN] * 0.8 + dip;
        if (w.flash > 0) { lights.flash(dc, mWidth / 2 + sway, y + 6); }
        mMatrix.setMatrix([GUN_SCALE, 0.0, x, 0.0, GUN_SCALE, y]);
        dc.drawBitmap2(0, 0, kit.sprites[SPRITE_GUN], mLook);
    }
}
