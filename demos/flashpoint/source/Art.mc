import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// Sprites whose frames can be on screen several times at once keep one buffer per light, because a
// buffer has one palette and the GPU may still be reading it when the next draw would change it.
const LIT_NONE = 0;
const LIT_LEFT_DIM = 1;
const LIT_LEFT = 2;
const LIT_RIGHT_DIM = 3;
const LIT_RIGHT = 4;
const LIT_WHITE = 5;
const LIT_WAYS = 6;

const SMOKE_NIGHT = 0;
const SMOKE_BELOW = 1;
const SMOKE_LEFT = 2;
const SMOKE_RIGHT = 3;
const SMOKE_WAYS = 4;

const SHADOW_UNDER = 0;
const SHADOW_CAST_RIGHT = 1;
const SHADOW_CAST_LEFT = 2;
const SHADOW_JUMP = 3;
const SHADOW_BOSS = 4;

const HERO_FRAMES = 12;
const STATUS_W = 90;
const STATUS_H = 44;

class Sprites {
    var buffers as Array<Graphics.BufferedBitmap> = [];
    var x as Array<Number> = [];
    var y as Array<Number> = [];
    var width as Array<Number> = [];

    function add(sheet as WatchUi.BitmapResource, rows as Array<Array<Number>>, from as Number, to as Number, index as Array<Number>, palettes as Array<Array<Number>>) as Void {
        for (var i = from; i < to; i++) {
            var row = rows[i];
            x.add(row[4]);
            y.add(row[5]);
            width.add(row[2]);
            for (var p = 0; p < palettes.size(); p++) {
                var buffer = Graphics.createBufferedBitmap({:width => row[2], :height => row[3], :palette => index}).get() as Graphics.BufferedBitmap;
                buffer.getDc().drawBitmap(-row[0], -row[1], sheet);
                buffer.setPalette(palettes[p]);
                buffers.add(buffer);
            }
        }
    }
}

class Art {
    var level as Sprites = new Sprites();
    // Per half of the level, the palettes for light state 0 (night) and 1 + direction * LIGHT_LEVELS + level.
    var levelPalettes as Array<Array<Array<Number>>> = [[], []];
    var skyline as Sprites = new Sprites();
    var hero as Sprites = new Sprites();
    var heroPalettes as Array<Array<Number>> = [];
    var boss as Sprites = new Sprites();
    var bossPalettes as Array<Array<Number>> = [];
    var soldier as Sprites = new Sprites();
    var trooper as Sprites = new Sprites();
    var drone as Sprites = new Sprites();
    var props as Sprites = new Sprites();
    var smoke as Sprites = new Sprites();
    var boom as Sprites = new Sprites();
    var shadows as Sprites = new Sprites();
    // Indexed by the LIT_ constants: strong firelight throws the shadow the other way.
    var shadowByLight as Array<Number> = [SHADOW_UNDER, SHADOW_UNDER, SHADOW_CAST_RIGHT, SHADOW_UNDER, SHADOW_CAST_LEFT, SHADOW_UNDER];
    var gibs as Array<Graphics.BufferedBitmap> = [];
    var glows as Array<Graphics.BufferedBitmap> = [];
    var tracer as Graphics.BufferedBitmap?;
    var pellet as Graphics.BufferedBitmap?;
    var orb as Graphics.BufferedBitmap?;
    var muzzle as Graphics.BufferedBitmap?;
    var letters as Sprites = new Sprites();
    var status as Array<Graphics.BufferedBitmap> = [];
    var sky as WatchUi.BitmapResource?;

    private var mStep as Number = 0;
    private var mAt as Number = 0;
    private var mShade as Array<Array<Number>> = Baked.shade();
    private var mIndex as Array<Number> = new Array<Number>[256];
    private var mBook as Book?;
    private var mSheet as WatchUi.BitmapResource?;
    private var mRows as Array<Array<Number>> = [];

    function load(dc as Graphics.Dc) as Boolean {
        dc.setColor(0x090D20, 0x090D20);
        dc.clear();
        if (sky != null) { dc.drawBitmap(-60, SCREEN_W - HORIZON_Y, sky as WatchUi.BitmapResource); }
        if (mStep > 0) { Title.draw(dc, letters, Baked.titleGame(), 120, Title.LANDED_MS); }
        dc.setColor(0x402010, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(133, 372, 200, 6);
        dc.setColor(0xFFA030, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(133, 372, 200 * mStep / 13, 6);
        if (work()) {
            mStep++;
            mAt = 0;
        }
        return mStep > 13;
    }

    private function work() as Boolean {
        if (mStep == 0) {
            sky = Application.loadResource(Rez.Drawables.Sky) as WatchUi.BitmapResource;
            cutAlpha(letters, Rez.Drawables.Letters, Baked.letters());
            for (var i = 0; i < 256; i++) { mIndex[i] = ((i >> 5) << 21) | (((i >> 2) & 7) << 13) | ((i & 3) << 6); }
            return true;
        }
        if (mStep <= 2) { return loadLevel(mStep - 1); }
        if (mStep == 3) { return loadHero(); }
        if (mStep == 4) { return loadBoss(); }
        if (mStep == 5) { return loadLit(soldier, Rez.JsonData.SoldierBook, Rez.Drawables.Soldier, Baked.soldier()); }
        if (mStep == 6) { return loadLit(trooper, Rez.JsonData.TrooperBook, Rez.Drawables.Trooper, Baked.trooper()); }
        if (mStep == 7) { return loadLit(drone, Rez.JsonData.DroneBook, Rez.Drawables.Drone, Baked.drone()); }
        if (mStep == 8) { return loadLit(props, Rez.JsonData.PropsBook, Rez.Drawables.Props, Baked.props()); }
        if (mStep == 9) {
            open(Rez.JsonData.SmokeBook, Rez.Drawables.Smoke, Baked.smoke());
            var book = mBook as Book;
            smoke.add(mSheet as WatchUi.BitmapResource, mRows, 0, mRows.size(), mIndex,
                [book.palette(mShade[0], 0), book.palette(mShade[FROM_BELOW], 256), book.palette(mShade[FROM_LEFT], 200), book.palette(mShade[FROM_RIGHT], 200)]);
            return true;
        }
        if (mStep == 10) {
            open(Rez.JsonData.BoomBook, Rez.Drawables.Boom, Baked.boom());
            boom.add(mSheet as WatchUi.BitmapResource, mRows, 0, mRows.size(), mIndex, [(mBook as Book).palette(mShade[0], 0)]);
            return true;
        }
        if (mStep == 11) {
            open(Rez.JsonData.SkylineBook, Rez.Drawables.Skyline, Baked.skyline());
            skyline.add(mSheet as WatchUi.BitmapResource, mRows, 0, mRows.size(), mIndex, [(mBook as Book).palette(mShade[0], 0)]);
            return true;
        }
        if (mStep == 12) {
            var ids = [Rez.Drawables.Glow0, Rez.Drawables.Glow1, Rez.Drawables.Glow2, Rez.Drawables.Glow3, Rez.Drawables.Glow4];
            for (var i = 0; i < ids.size(); i++) { glows.add(opaque(ids[i])); }
            tracer = opaque(Rez.Drawables.Tracer);
            pellet = opaque(Rez.Drawables.TracerUp);
            orb = opaque(Rez.Drawables.Orb);
            muzzle = opaque(Rez.Drawables.Muzzle);
            return true;
        }
        loadSmall();
        mBook = null;
        mSheet = null;
        mRows = [];
        return true;
    }

    private function open(book as ResourceId, sheet as ResourceId, rows as Array<Array<Number>>) as Void {
        mBook = new Book(book);
        mSheet = Application.loadResource(sheet) as WatchUi.BitmapResource;
        mRows = rows;
    }

    private function loadLevel(half as Number) as Boolean {
        var palettes = levelPalettes[half];
        if (mAt == 0) {
            open(half == 0 ? Rez.JsonData.Level0Book : Rez.JsonData.Level1Book, half == 0 ? Rez.Drawables.Level0 : Rez.Drawables.Level1, Baked.levelChunks());
            palettes.add((mBook as Book).palette(mShade[0], 0));
        }
        var states = LIGHT_DIRS * LIGHT_LEVELS;
        if (mAt < states) {
            for (var n = 0; n < 5 && mAt < states; n++) {
                palettes.add((mBook as Book).palette(mShade[mAt / LIGHT_LEVELS], (mAt % LIGHT_LEVELS + 1) * LEVEL_STEP));
                mAt++;
            }
            return false;
        }
        level.add(mSheet as WatchUi.BitmapResource, mRows, half == 0 ? 0 : BOOK_SPLIT, half == 0 ? BOOK_SPLIT : mRows.size(), mIndex, [palettes[0]]);
        return true;
    }

    private function soloPalettes() as Array<Array<Number>> {
        var book = mBook as Book;
        var out = [book.palette(mShade[0], 0)] as Array<Array<Number>>;
        var ways = [FROM_LEFT, FROM_RIGHT, FROM_FRONT];
        for (var w = 0; w < 3; w++) {
            for (var l = 1; l <= 2; l++) { out.add(book.palette(mShade[ways[w]], l * 128)); }
        }
        out.add(book.white());
        return out;
    }

    private function loadHero() as Boolean {
        open(Rez.JsonData.HeroBook, Rez.Drawables.Hero, Baked.hero());
        heroPalettes = soloPalettes();
        hero.add(mSheet as WatchUi.BitmapResource, mRows, 0, mRows.size(), mIndex, [heroPalettes[0]]);
        return true;
    }

    private function loadBoss() as Boolean {
        open(Rez.JsonData.BossBook, Rez.Drawables.Boss, Baked.boss());
        bossPalettes = soloPalettes();
        boss.add(mSheet as WatchUi.BitmapResource, mRows, 0, mRows.size(), mIndex, [bossPalettes[0]]);
        return true;
    }

    private function loadLit(sprites as Sprites, book as ResourceId, sheet as ResourceId, rows as Array<Array<Number>>) as Boolean {
        open(book, sheet, rows);
        var b = mBook as Book;
        sprites.add(mSheet as WatchUi.BitmapResource, mRows, 0, mRows.size(), mIndex, [
            b.palette(mShade[0], 0),
            b.palette(mShade[FROM_LEFT], 110), b.palette(mShade[FROM_LEFT], 256),
            b.palette(mShade[FROM_RIGHT], 110), b.palette(mShade[FROM_RIGHT], 256),
            b.white()]);
        return true;
    }

    private function opaque(id as ResourceId) as Graphics.BufferedBitmap {
        var image = Application.loadResource(id) as WatchUi.BitmapResource;
        var buffer = Graphics.createBufferedBitmap({:width => image.getWidth(), :height => image.getHeight(), :colorDepth => 16}).get() as Graphics.BufferedBitmap;
        buffer.getDc().drawBitmap(0, 0, image);
        return buffer;
    }

    private function clearBuffer(w as Number, h as Number) as Graphics.BufferedBitmap {
        var buffer = Graphics.createBufferedBitmap({:width => w, :height => h, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        var dc = buffer.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        return buffer;
    }

    private function cutAlpha(sprites as Sprites, id as ResourceId, rows as Array<Array<Number>>) as Void {
        var sheet = Application.loadResource(id) as WatchUi.BitmapResource;
        for (var i = 0; i < rows.size(); i++) {
            var row = rows[i];
            var buffer = clearBuffer(row[2], row[3]);
            buffer.getDc().drawBitmap(-row[0], -row[1], sheet);
            sprites.buffers.add(buffer);
            sprites.x.add(row[4]);
            sprites.y.add(row[5]);
        }
    }

    private function loadSmall() as Void {
        var strip = Application.loadResource(Rez.Drawables.Gibs) as WatchUi.BitmapResource;
        for (var i = 0; i < 8; i++) {
            var gib = clearBuffer(GIB_SIZE, GIB_SIZE);
            gib.getDc().drawBitmap(-i * GIB_SIZE, 0, strip);
            gibs.add(gib);
        }
        cutAlpha(shadows, Rez.Drawables.Shadow, Baked.shadow());
        for (var i = 0; i < 2; i++) { status.add(clearBuffer(STATUS_W, STATUS_H)); }
    }
}
