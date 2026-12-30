import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

typedef Picture as Graphics.BufferedBitmap;
typedef Look as { :transform as Graphics.AffineTransform, :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number, :filterMode as Graphics.FilterMode };

const WINDOW = 512;
const TILE = 128;
const TILES_WIDE = 4;
const BLURRED = 1000;

// Decoded before it returns: a full pool throws here, where it can be caught. Later, in a draw, it would end the app.
function decoded(id as ResourceId) as WatchUi.BitmapResource {
    return (WatchUi.loadResource(id) as Graphics.BitmapReference).get() as WatchUi.BitmapResource;
}

function blank(wide as Number, tall as Number) as Picture {
    return Graphics.createBufferedBitmap({:width => wide, :height => tall, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Picture;
}

// The photograph of the land around the plane at one fineness: a window that wraps round, filled with tiles as the plane moves.
class Photo {
    // Pixels a metre.
    var fine as Float;
    var picture as Picture;
    var loads as Number = 0;
    // Tile in each place of the window: its number, or that plus BLURRED while only the coarse picture is there.
    var held as Array<Number> = new [TILES_WIDE * TILES_WIDE] as Array<Number>;
    private var mIds as Array<ResourceId>;
    private var mAcross as Number;
    private var mSquares as Array<Picture>;
    private var mTurn as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as Look;
    private var mX as Number = -99;
    private var mY as Number = -99;
    private var mMissing as Number = 1;

    function initialize(ids as Array<ResourceId>, squares as Array<Picture>) {
        mIds = ids;
        mAcross = ids.size() == 256 ? 16 : 8;
        mSquares = squares;
        fine = mAcross * TILE / WORLD;
        picture = blank(WINDOW, WINDOW);
        mLook = {:transform => mTurn, :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 8, :bitmapHeight => 8, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        for (var i = 0; i < held.size(); i++) { held[i] = -1; }
    }

    // Keeps the window around a place, in metres. Loads one tile at most, and only if `may`. Returns whether it did.
    function follow(x as Float, y as Float, may as Boolean) as Boolean {
        var side = WORLD / mAcross;
        var tx = Math.floor(x / side - 1.5).toNumber();
        var ty = Math.floor((WORLD - y) / side - 1.5).toNumber();
        if (mMissing == 0 && tx == mX && ty == mY) { return false; }
        mX = tx;
        mY = ty;
        var best = -1;
        var nearest = 99.0;
        var missing = 0;
        var across = mAcross;
        var had = held;
        for (var j = ty; j < ty + TILES_WIDE; j++) {
            if (j < 0 || j >= across) { continue; }
            for (var i = tx; i < tx + TILES_WIDE; i++) {
                if (i < 0 || i >= across) { continue; }
                var place = (j % TILES_WIDE) * TILES_WIDE + i % TILES_WIDE;
                var id = j * across + i;
                var got = had[place];
                if (got == id) { continue; }
                missing++;
                if (got != id + BLURRED) {
                    blur(i, j);
                    had[place] = id + BLURRED;
                }
                var away = (i + 0.5 - x / side).abs() + (j + 0.5 - (WORLD - y) / side).abs();
                if (away < nearest) {
                    nearest = away;
                    best = id;
                }
            }
        }
        mMissing = missing;
        if (best < 0 || !may) { return false; }
        var i = best % across % TILES_WIDE;
        var j = best / across % TILES_WIDE;
        picture.getDc().drawBitmap(i * TILE, j * TILE, decoded(mIds[best]));
        had[j * TILES_WIDE + i] = best;
        loads++;
        mMissing--;
        return true;
    }

    // Fills a tile from the pictures of the far land, whose rows count from the south and which have a rim of a pixel.
    private function blur(i as Number, j as Number) as Void {
        var dc = picture.getDc();
        var look = mLook;
        var many = FAR_ACROSS / mAcross;
        var x = i % TILES_WIDE * TILE;
        var y = j % TILES_WIDE * TILE;
        look[:bitmapWidth] = FAR_PX - 2;
        look[:bitmapHeight] = FAR_PX - 2;
        look[:bitmapX] = 1;
        look[:bitmapY] = 1;
        var blow = TILE.toFloat() / many / (FAR_PX - 2);
        for (var v = 0; v < many; v++) {
            for (var u = 0; u < many; u++) {
                mTurn.setMatrix([blow, 0.0, x + u * TILE / many - blow, 0.0, blow, y + v * TILE / many - blow]);
                dc.drawBitmap2(0, 0, mSquares[(FAR_ACROSS - 1 - j * many - v) * FAR_ACROSS + i * many + u], look);
            }
        }
    }

    // Draws a turned part of the photograph on a plan. The matrix is for the whole photograph's pixels, and the box is the part to draw.
    function lay(dc as Graphics.Dc, a as Float, b as Float, c as Float, d as Float, e as Float, f as Float, left as Float, right as Float, top as Float, foot as Float) as Void {
        var most = mAcross * TILE;
        var x0 = left < 0 ? 0 : left.toNumber();
        var x1 = right > most ? most : right.toNumber() + 1;
        var y0 = top < 0 ? 0 : top.toNumber();
        var y1 = foot > most ? most : foot.toNumber() + 1;
        var look = mLook;
        for (var j = y0; j < y1;) {
            var jo = j / WINDOW * WINDOW;
            var jn = jo + WINDOW < y1 ? jo + WINDOW : y1;
            for (var i = x0; i < x1;) {
                var io = i / WINDOW * WINDOW;
                var next = io + WINDOW < x1 ? io + WINDOW : x1;
                mTurn.setMatrix([a, b, c + a * io + b * jo, d, e, f + d * io + e * jo]);
                look[:bitmapX] = i - io;
                look[:bitmapY] = j - jo;
                look[:bitmapWidth] = next - i;
                look[:bitmapHeight] = jn - j;
                dc.drawBitmap2(0, 0, picture, look);
                i = next;
            }
            j = jn;
        }
    }
}
