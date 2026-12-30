import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const TRACK_EDGE_M = 9.15;
const BOARDS_M = 10.6;
const STAND_M = 32.0;
const BEND_M = 38.0;
const MOW_M = 5;
// As in art/bake.py.
const TILES = 12;
const TILE_M = 2.6667;
const TILE_WIDE = 60;
const TILE_TALL = 195;
const TILE_PX_M = 22.5;
const CHEERS = 2;
const BLOCKS_X = 112;
const BLOCKS_Y = 42;
// The stand is straight past the lanes and bends round the track at both ends.
const BEND_TILES = 14;
const STRAIGHT_TILES = 42;
const STRAIGHT_FROM_M = -6.0;

// Everything that isn't running: sky, stand and crowd, grass, track and boards.
class Stadium {
    private var mSheets as Array<ResourceId> = [Rez.Drawables.stand0, Rez.Drawables.stand1] as Array<ResourceId>;
    private var mBoardIds as Array<ResourceId> = [
        Rez.Drawables.at10, Rez.Drawables.at20, Rez.Drawables.at30, Rez.Drawables.at40, Rez.Drawables.at50, Rez.Drawables.at60, Rez.Drawables.at70, Rez.Drawables.at80, Rez.Drawables.at90,
        Rez.Drawables.finish, Rez.Drawables.cloud0, Rez.Drawables.cloud1, Rez.Drawables.blocks
    ] as Array<ResourceId>;
    private var mTiles as Array<Picture> = [] as Array<Picture>;
    private var mBoards as Array<Picture> = [] as Array<Picture>;
    // Where the stand's tiles meet.
    private var mXs as Array<Float> = [] as Array<Float>;
    private var mYs as Array<Float> = [] as Array<Float>;
    private var mLook as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mCells as [Float, Float, Float, Float, Float, Float] = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0];
    private var mOptions as {:transform as Graphics.AffineTransform} = {:transform => mLook};

    function initialize() {
        for (var i = 0; i <= 2 * BEND_TILES + STRAIGHT_TILES; i++) {
            var past = i < BEND_TILES ? i - BEND_TILES : i > BEND_TILES + STRAIGHT_TILES ? i - BEND_TILES - STRAIGHT_TILES : 0;
            var x = STRAIGHT_FROM_M + (i - BEND_TILES - past) * TILE_M;
            var round = past * TILE_M / BEND_M;
            mXs.add((x + BEND_M * Math.sin(round)).toFloat());
            mYs.add((STAND_M - BEND_M * (1 - Math.cos(round))).toFloat());
        }
    }

    function count() as Number {
        return mSheets.size() * TILES + mBoardIds.size();
    }

    function done() as Number {
        return mTiles.size() + mBoards.size();
    }

    // Makes a few pictures a call. True once all are there.
    function load() as Boolean {
        if (done() >= count()) { return true; }
        if (mTiles.size() < mSheets.size() * TILES) {
            var sheet = decoded(mSheets[mTiles.size() / TILES]);
            for (var i = 0; i < TILES; i++) { mTiles.add(cut(sheet, i * TILE_WIDE, TILE_WIDE, TILE_TALL)); }
        } else {
            var board = decoded(mBoardIds[mBoards.size()]);
            mBoards.add(cut(board, 0, board.getWidth(), board.getHeight()));
        }
        return false;
    }

    // Decoded before it returns: a full pool throws here, where it can be caught. Later, in a draw, it would end the app.
    static function decoded(id as ResourceId) as WatchUi.BitmapResource {
        return (WatchUi.loadResource(id) as Graphics.BitmapReference).get() as WatchUi.BitmapResource;
    }

    static function cut(from as WatchUi.BitmapResource, x as Number, wide as Number, tall as Number) as Picture {
        var picture = Graphics.createBufferedBitmap({:width => wide, :height => tall, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Picture;
        picture.getDc().drawBitmap(-x, 0, from);
        return picture;
    }

    function backdrop(dc as Graphics.Dc, lens as Lens, ms as Number) as Void {
        dc.setColor(0x58b0f4, 0x58b0f4);
        dc.clear();
        for (var i = 0; i < 4; i++) {
            var x = lens.middle + (lens.turn - 1.55 - i * 0.16) * FOCAL;
            if (x > -130 && x < lens.wide) { dc.drawBitmap(x, 4 + i * 23 % 20, mBoards[10 + i % 2]); }
        }
        dc.setColor(0x6cbc3c, Graphics.COLOR_TRANSPARENT);
        lens.strip(dc, -5.0, STAND_M + 4);
        dc.setColor(0x7cc948, Graphics.COLOR_TRANSPARENT);
        var first = Math.floor((lens.x - 20) / MOW_M / 2).toNumber() * 2 * MOW_M;
        for (var x = first; x < lens.x + 30; x += 2 * MOW_M) {
            lens.band(dc, x.toFloat(), MOW_M.toFloat(), TRACK_EDGE_M, STAND_M);
        }
        stand(dc, lens, ms);
    }

    private function stand(dc as Graphics.Dc, lens as Lens, ms as Number) as Void {
        var xs = mXs;
        var ys = mYs;
        var cos = lens.cos;
        var sin = lens.sin;
        var atX = lens.x;
        var atY = lens.y;
        var middle = lens.middle;
        var wide = lens.wide;
        // Metres from the camera's height up to the middle of a tile.
        var up = TILE_TALL / TILE_PX_M / 2 - EYE_M;
        var horizon = lens.horizon;
        var cells = mCells;
        var look = mLook;
        var options = mOptions;
        var tiles = mTiles;
        // Where the left edge of the picture would meet the stand if it had no bend. The first tile is never left of that.
        var left = atX + (STAND_M - atY) * (cos * FOCAL - sin * middle) / (sin * FOCAL + cos * middle);
        var first = BEND_TILES + Math.floor((left - STRAIGHT_FROM_M) / TILE_M).toNumber();
        if (first < 0) { first = 0; }
        var cheer = (ms.abs() / 240) % CHEERS * TILES;
        var x0 = 0.0;
        var s0 = 0.0;
        for (var i = first; i < xs.size(); i++) {
            var far = xs[i] - atX;
            var across = ys[i] - atY;
            var depth = far * cos + across * sin;
            if (depth < NEAR_M) { continue; }
            var s1 = FOCAL / depth;
            var x1 = middle + (far * sin - across * cos) * s1;
            if (s0 > 0 && x1 > 0) {
                var tall = (s0 + s1) / 2 / TILE_PX_M;
                // A hair wider than it is, so that no sky shows between two.
                cells[0] = (x1 - x0 + 0.6) / TILE_WIDE;
                cells[2] = x0;
                cells[3] = up * (s0 - s1) / TILE_WIDE;
                cells[4] = tall;
                cells[5] = horizon - up * s0 - tall * TILE_TALL / 2;
                look.setMatrix(cells);
                dc.drawBitmap2(0, 0, tiles[cheer + (i - 1) % TILES], options);
            }
            if (x1 > wide) { return; }
            x0 = x1;
            s0 = s1;
        }
    }

    function track(dc as Graphics.Dc, lens as Lens) as Void {
        dc.setColor(0xc8503c, Graphics.COLOR_TRANSPARENT);
        lens.strip(dc, -0.61, TRACK_EDGE_M);
        dc.setColor(0xfff6ec, Graphics.COLOR_TRANSPARENT);
        lens.lines(dc, -0.64, LANE_M, RUNNERS + 1);
        for (var x = 0; x <= 100; x += 100) { lens.band(dc, x.toFloat(), 0.12, -0.61, TRACK_EDGE_M); }
        // Boards count the metres, and the last is the finish.
        var next = (lens.x / 10).toNumber() - 1;
        for (var i = next < 0 ? 0 : next; i < 10 && i < next + 4; i++) {
            var spot = lens.spot(i * 10 + 10.0, BOARDS_M);
            if (spot != null) {
                var board = mBoards[i];
                dc.drawBitmap(spot[0] - board.getWidth() / 2, spot[1] - board.getHeight(), board);
            }
        }
    }

    // The starting blocks of a lane, for a camera that is turned to the line.
    function blocks(dc as Graphics.Dc, lens as Lens, lane as Number) as Void {
        var spot = lens.spot(0.0, lane * LANE_M);
        if (spot == null || spot[0] < 0) { return; }
        var size = spot[2] * AWAY_M / FOCAL;
        var cells = mCells;
        cells[0] = size;
        cells[2] = spot[0] - BLOCKS_X * size;
        cells[3] = 0.0;
        cells[4] = size;
        cells[5] = spot[1] - BLOCKS_Y * size;
        mLook.setMatrix(cells);
        dc.drawBitmap2(0, 0, mBoards[12], mOptions);
    }
}
