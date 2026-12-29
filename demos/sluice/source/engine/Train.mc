import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const TRAIN_LONG = 4.0;
const CAB_LONG = 2;
// From its middle line to its sides.
const TRAIN_HALF = 0.44;
const DECK = 0.3;
const TRAIN_SPEED = 4.2;
const TRAIN_GATHERS = 2.4;
const TRAIN_SLOWEST = 0.25;
// Room for the player between the train and the wall that its track ends at.
const TRAIN_SPARE = 0.35;
const TRAIN_HURTS = 25;
const TRAIN_HITS_FROM = 0.8;
const TRAIN_HIT_MS = 900;
const TRAIN_KILLS = 99;
const TRAIN_REACH = 0.25;
const PUSHED_ASIDE = 4.0;
// How far from the middle line a rider keeps in a tunnel, and how many seconds ahead of it that starts.
const TUNNEL_HALF = 0.19;
const TUNNEL_AHEAD = 0.35;
const TRAIN_HINT = "START: TRAIN";
const DECK_PLATES = 4.0;
const UNDER_PART = 0.55;
const WHEEL_PART = 0.35;
const WHEEL_HALF = 0.12;
const WHEELS_FROM = 0.4;
const DECK_NEAREST = 0.12;
const DECK_FOOT = 0.07;

// A closed wagon and an open one behind it, to the west, on a track from west to east.
(:extendedCode)
class Train {
    var row as Number;
    // Where its east end is.
    var nose as Float;
    // Squares a second, less than 0 on its way back.
    var speed as Float = 0.0;
    var fastest as Float = TRAIN_SPEED;
    var aboard as Boolean = false;
    private var mWay as Number = 0;
    private var mLeast as Float;
    private var mMost as Float;
    private var mMiddle as Float;
    private var mButtonX as Number;
    private var mButtonY as Number;
    private var mHitFor as Number = 0;

    // As in the level file: the row, the first and the last square of the track, and the square of the button.
    function initialize(track as Array<Number>) {
        row = track[0];
        mMiddle = row + 0.5;
        mLeast = track[1] + TRAIN_SPARE + TRAIN_LONG;
        mMost = track[2] + 1 - TRAIN_SPARE;
        mButtonX = track[3];
        mButtonY = track[4];
        nose = mLeast;
    }

    function moves() as Boolean {
        return mWay != 0;
    }

    function hasLeft() as Boolean {
        return nose > mLeast + 0.1;
    }

    // Whether START would send it off now, rather than shoot.
    function waits(world as World) as Boolean {
        return mWay == 0 && (aboard || world.x.toNumber() == mButtonX && world.y.toNumber() == mButtonY);
    }

    function go(world as World) as Void {
        mWay = hasLeft() ? -1 : 1;
        world.saysFor = 0;
        world.sound(CUE_POWER);
        world.unlock();
    }

    // Whether some of it is over a square.
    function covers(cell as Number) as Boolean {
        var column = cell % LEVEL_WIDE;
        return cell / LEVEL_WIDE == row && column < nose && column + 1 > nose - TRAIN_LONG;
    }

    // Whether a place is in the closed wagon.
    function holds(x as Float, y as Float) as Boolean {
        return x < nose && x > nose - CAB_LONG && (y - mMiddle).abs() < TRAIN_HALF;
    }

    // Whether the closed wagon is between two places.
    function hides(fromX as Float, fromY as Float, toX as Float, toY as Float) as Boolean {
        var first = 0.0;
        var last = 1.0;
        for (var i = 0; i < 2; i++) {
            var from = i == 0 ? fromX - nose + CAB_LONG / 2.0 : fromY - mMiddle;
            var by = i == 0 ? toX - fromX : toY - fromY;
            var half = i == 0 ? CAB_LONG / 2.0 : TRAIN_HALF;
            if (by.abs() < 0.0001) {
                if (from.abs() >= half) { return false; }
                continue;
            }
            var one = (-half - from) / by;
            var other = (half - from) / by;
            if (one > other) {
                var was = one;
                one = other;
                other = was;
            }
            if (one > first) { first = one; }
            if (other < last) { last = other; }
        }
        return first < last;
    }

    function advance(t as Float, world as World) as Void {
        mHitFor -= (t * 1000).toNumber();
        if (mWay != 0) { roll(t, world); }
        meet(t, world);
        if (waits(world)) { (world.script as Script).offer(world, TRAIN_HINT); }
    }

    private function roll(t as Float, world as World) as Void {
        var left = mWay > 0 ? mMost - nose : nose - mLeast;
        var most = Math.sqrt(2 * TRAIN_GATHERS * left).toFloat() + TRAIN_SLOWEST;
        var fast = speed.abs() + TRAIN_GATHERS * t;
        if (fast > fastest) { fast = fastest; }
        if (fast > most) { fast = most; }
        var by = fast * t;
        if (by >= left) { by = left; }
        speed = fast * mWay;
        nose += by * mWay;
        if (aboard) { world.x += by * mWay; }
        for (var i = 0; i < world.doors.size(); i++) {
            var d = world.doors[i];
            if (d.kind == CRACK && d.open < 1 && d.y == row && nose > d.x && nose - TRAIN_LONG < d.x + 1) { world.smash(d); }
        }
        for (var i = world.monsters.size() - 1; i >= 0; i--) {
            var m = world.monsters[i];
            if (m.dyingFor >= 0 || (m.y - mMiddle).abs() > TRAIN_HALF + TRAIN_REACH || m.x > nose + TRAIN_REACH || m.x < nose - TRAIN_LONG - TRAIN_REACH) { continue; }
            world.strike(m, TRAIN_KILLS);
            m.push(mWay.toFloat(), 0.0, 1.0);
        }
        if (by == left) {
            mWay = 0;
            speed = 0.0;
            world.unlock();
            (world.script as Script).notice(AN_ARRIVAL, hasLeft() ? 1 : 0, world);
        }
    }

    // Lifts the player on to the open wagon or lets them down, and keeps them out of the closed one.
    private function meet(t as Float, world as World) as Void {
        var side = world.y - mMiddle;
        var tail = nose - TRAIN_LONG;
        var back = nose - CAB_LONG;
        var on = side.abs() < TRAIN_HALF && world.x > tail && world.x < back;
        if (on && !aboard && speed < -TRAIN_HITS_FROM) { hit(world); }
        aboard = on;
        if (on) {
            world.z = DECK;
            if (world.x > back - RADIUS) { world.x = back - RADIUS; }
            if (world.x < tail) { world.x = tail; }
            tuck(t, world, side);
            return;
        }
        world.z = world.z > FALL_SPEED * t ? world.z - FALL_SPEED * t : 0.0;
        // From the nearest point of the closed wagon.
        var nearX = world.x < back ? back : world.x > nose ? nose : world.x;
        var nearY = side < -TRAIN_HALF ? -TRAIN_HALF : side > TRAIN_HALF ? TRAIN_HALF : side;
        var dx = world.x - nearX;
        var dy = side - nearY;
        var gap = Math.sqrt(dx * dx + dy * dy).toFloat();
        if (gap >= RADIUS) { return; }
        if (gap < 0.001) {
            // Too fast to be met at its edge.
            dx = 1.0;
            dy = 0.0;
            gap = 1.0;
            world.x = nose;
        }
        if (dx > 0 && dy == 0 && speed > TRAIN_HITS_FROM) {
            hit(world);
            var aside = side < 0 ? -1 : 1;
            if (!world.floorAt(world.x, mMiddle + aside)) { aside = -aside; }
            if (world.floorAt(world.x, mMiddle + aside)) { world.y += aside * PUSHED_ASIDE * t; }
        }
        world.x += dx / gap * RADIUS - dx;
        world.y += dy / gap * RADIUS - dy;
    }

    private function hit(world as World) as Void {
        if (mHitFor > 0) { return; }
        mHitFor = TRAIN_HIT_MS;
        world.shook = true;
        world.hurt(TRAIN_HURTS, nose, mMiddle);
    }

    // Draws a rider in to the middle where walls stand right beside the track.
    private function tuck(t as Float, world as World, side as Float) as Void {
        var ahead = world.x + speed * TUNNEL_AHEAD;
        var way = side < 0 ? -1 : 1;
        if (side.abs() <= TUNNEL_HALF || world.floorAt(world.x, mMiddle + way) && world.floorAt(ahead, mMiddle + way)) { return; }
        var off = side.abs() - PUSHED_ASIDE * t;
        world.y = mMiddle + way * (off < TUNNEL_HALF ? TUNNEL_HALF : off);
    }

    // For the held view, which is always from outside of the closed wagon: on the open one, or ahead of it where the track ends.
    function dodge(world as World) as Void {
        aboard = false;
        if (world.y.toNumber() != row) { return; }
        nose = world.x + CAB_LONG + 0.8;
        if (nose < mLeast) { nose = mLeast; }
        if (nose > mMost) { nose = mMost; }
        if (world.x > nose - CAB_LONG - RADIUS) { nose = world.x - RADIUS; }
        aboard = world.x < nose - CAB_LONG && world.x > nose - TRAIN_LONG;
        if (aboard) {
            world.z = DECK;
            world.y = mMiddle;
        }
    }

    // One of the up to two sides of the closed wagon that show, as `Walls.stand` tells it: 0 is a long one and 1 an end.
    function side(walls as Walls, which as Number) as Array<Float>? {
        var south = mMiddle - TRAIN_HALF;
        var north = mMiddle + TRAIN_HALF;
        if (which == 0) {
            if (walls.y < south) { return walls.stand(nose - CAB_LONG, south, 0, CAB_LONG, 0.0, 1.0); }
            return walls.y > north ? walls.stand(nose, north, 1, CAB_LONG, 0.0, 1.0) : null;
        }
        if (walls.x > nose) { return walls.stand(nose, row.toFloat(), 3, 1, 0.5 - TRAIN_HALF, 0.5 + TRAIN_HALF); }
        return walls.x < nose - CAB_LONG ? walls.stand(nose - CAB_LONG, row + 1.0, 2, 1, 0.5 - TRAIN_HALF, 0.5 + TRAIN_HALF) : null;
    }

    // The open wagon: the sides that show, then its deck.
    function bed(dc as Graphics.Dc, walls as Walls, lights as Lights) as Void {
        var west = nose - TRAIN_LONG;
        var east = nose - CAB_LONG;
        var south = mMiddle - TRAIN_HALF;
        var north = mMiddle + TRAIN_HALF;
        var tint = walls.bright < 1 ? dimmed(DECK_TINT, walls.bright) : DECK_TINT;
        // Half of a light's glow, as it falls on all of the deck at once.
        tint = ((lights.on(tint, (west + east) / 2, mMiddle) & 0xFEFEFE) + (tint & 0xFEFEFE)) >> 1;
        var rim = walls.bright < 1 ? dimmed(DECK_RIM, walls.bright) : DECK_RIM;
        if (!aboard && (walls.y < south || walls.y > north)) { wheels(dc, walls, west, walls.y < south ? south : north, dimmed(tint, WHEEL_PART)); }
        var s = walls.sin;
        var c = walls.cos;
        var dx = west - walls.x;
        var dy = south - walls.y;
        // From its south-west corner round to the south-east one.
        var x0 = dx * c - dy * s;
        var z0 = dx * s + dy * c;
        var alongX = CAB_LONG * c;
        var alongZ = CAB_LONG * s;
        var x1 = x0 - 2 * TRAIN_HALF * s;
        var z1 = z0 + 2 * TRAIN_HALF * c;
        var x2 = x1 + alongX;
        var z2 = z1 + alongZ;
        var x3 = x0 + alongX;
        var z3 = z0 + alongZ;
        if (z0 < DECK_NEAREST || z1 < DECK_NEAREST || z2 < DECK_NEAREST || z3 < DECK_NEAREST) {
            close(dc, walls, west, south, east, north, tint, rim);
            return;
        }
        var focal = walls.focal;
        var middle = walls.middle;
        var horizon = walls.horizon;
        var up = (walls.eye - DECK) * focal;
        var foot = (walls.eye - DECK_FOOT) * focal;
        var sw = [middle + x0 * focal / z0, horizon + up / z0] as Graphics.Point2D;
        var nw = [middle + x1 * focal / z1, horizon + up / z1] as Graphics.Point2D;
        var ne = [middle + x2 * focal / z2, horizon + up / z2] as Graphics.Point2D;
        var se = [middle + x3 * focal / z3, horizon + up / z3] as Graphics.Point2D;
        dc.setColor(dimmed(tint, UNDER_PART), tint);
        if (walls.y < south) {
            dc.fillPolygon([sw, se, [se[0], horizon + foot / z3] as Graphics.Point2D, [sw[0], horizon + foot / z0] as Graphics.Point2D]);
        } else if (walls.y > north) {
            dc.fillPolygon([nw, ne, [ne[0], horizon + foot / z2] as Graphics.Point2D, [nw[0], horizon + foot / z1] as Graphics.Point2D]);
        }
        if (walls.x < west) {
            dc.fillPolygon([sw, nw, [nw[0], horizon + foot / z1] as Graphics.Point2D, [sw[0], horizon + foot / z0] as Graphics.Point2D]);
        } else if (walls.x > east) {
            dc.fillPolygon([se, ne, [ne[0], horizon + foot / z2] as Graphics.Point2D, [se[0], horizon + foot / z3] as Graphics.Point2D]);
        }
        dc.setColor(tint, tint);
        dc.fillPolygon([sw, nw, ne, se]);
        dc.setColor(rim, tint);
        dc.setPenWidth(2);
        dc.drawLine(sw[0], sw[1], se[0], se[1]);
        dc.drawLine(nw[0], nw[1], ne[0], ne[1]);
        dc.drawLine(sw[0], sw[1], nw[0], nw[1]);
        dc.setPenWidth(1);
    }

    // Under the side that shows.
    private function wheels(dc as Graphics.Dc, walls as Walls, west as Float, y as Float, tint as Number) as Void {
        var dy = y - walls.y;
        dc.setColor(tint, tint);
        for (var x = west + 0.3; x < west + CAB_LONG; x += 0.7) {
            var dx = x - walls.x;
            var ahead = dx * walls.sin + dy * walls.cos;
            if (ahead < WHEELS_FROM) { continue; }
            var scale = walls.focal / ahead;
            dc.fillCircle(walls.middle + (dx * walls.cos - dy * walls.sin) * scale, walls.horizon + (walls.eye - WHEEL_HALF) * scale, WHEEL_HALF * scale);
        }
    }

    // As `bed`, where some of it is beside the viewer or behind.
    private function close(dc as Graphics.Dc, walls as Walls, west as Float, south as Float, east as Float, north as Float, tint as Number, rim as Number) as Void {
        var under = dimmed(tint, UNDER_PART);
        if (walls.y < south) {
            plate(dc, walls, west, south, east, south, under);
        } else if (walls.y > north) {
            plate(dc, walls, west, north, east, north, under);
        }
        if (walls.x < west) {
            plate(dc, walls, west, south, west, north, under);
        } else if (walls.x > east) {
            plate(dc, walls, east, south, east, north, under);
        }
        var points = seen(walls, [west, south, DECK, west, north, DECK, east, north, DECK, east, south, DECK] as Array<Float>);
        if (points.size() < 3) { return; }
        dc.setColor(tint, tint);
        dc.fillPolygon(points);
        dc.setColor(under, tint);
        for (var i = 1; i < DECK_PLATES; i++) {
            var x = west + CAB_LONG * i / DECK_PLATES;
            line(dc, walls, x, south, x, north);
        }
        dc.setColor(rim, tint);
        dc.setPenWidth(3);
        line(dc, walls, west, south, east, south);
        line(dc, walls, west, north, east, north);
        line(dc, walls, west, south, west, north);
        dc.setPenWidth(1);
    }

    private function plate(dc as Graphics.Dc, walls as Walls, x as Float, y as Float, toX as Float, toY as Float, tint as Number) as Void {
        var points = seen(walls, [x, y, DECK_FOOT, x, y, DECK, toX, toY, DECK, toX, toY, DECK_FOOT] as Array<Float>);
        if (points.size() < 3) { return; }
        dc.setColor(tint, tint);
        dc.fillPolygon(points);
    }

    private function line(dc as Graphics.Dc, walls as Walls, x as Float, y as Float, toX as Float, toY as Float) as Void {
        var points = seen(walls, [x, y, DECK, toX, toY, DECK] as Array<Float>);
        if (points.size() > 1) { dc.drawLine(points[0][0], points[0][1], points[1][0], points[1][1]); }
    }

    // Where corners, each x, y and how high, are on the screen, cut off where they come too near.
    private function seen(walls as Walls, corners as Array<Float>) as Array<Graphics.Point2D> {
        var points = [] as Array<Graphics.Point2D>;
        var s = walls.sin;
        var c = walls.cos;
        var focal = walls.focal;
        var middle = walls.middle;
        var horizon = walls.horizon;
        var eye = walls.eye;
        var end = corners.size();
        var dx = corners[end - 3] - walls.x;
        var dy = corners[end - 2] - walls.y;
        var wasX = dx * c - dy * s;
        var wasZ = dx * s + dy * c;
        var wasUp = eye - corners[end - 1];
        for (var i = 0; i < end; i += 3) {
            dx = corners[i] - walls.x;
            dy = corners[i + 1] - walls.y;
            var x = dx * c - dy * s;
            var z = dx * s + dy * c;
            var up = eye - corners[i + 2];
            if ((z < DECK_NEAREST) != (wasZ < DECK_NEAREST) && (end > 6 || i > 0)) {
                var part = (DECK_NEAREST - wasZ) / (z - wasZ);
                var scale = focal / DECK_NEAREST;
                points.add([middle + (wasX + (x - wasX) * part) * scale, horizon + (wasUp + (up - wasUp) * part) * scale] as Graphics.Point2D);
            }
            if (z >= DECK_NEAREST) { points.add([middle + x * focal / z, horizon + up * focal / z] as Graphics.Point2D); }
            wasX = x;
            wasZ = z;
            wasUp = up;
        }
        return points;
    }
}
