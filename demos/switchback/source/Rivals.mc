import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const RIVALS = 3;
const CAR_LONG = 4.3;
const CAR_WIDE = 1.9;
// Nodes, from 1 to 2, from a car's middle to the end of its shadow behind it.
const SHADOW_BACK = 1.2;
const SHADOWS_SEEN = 40.0;
// Nodes from the player beyond which a rival can't be seen or met.
const OUT_OF_SIGHT = 45.0;
// The share of its pace a rival gives up for each node it is ahead of the player, or finds for each it is behind, and the most nodes that count.
const EASE_A_NODE = 0.0035;
const EASE_MOST = 60;

// A car that follows the quick line at its own share of the quick pace.
class Rival {
    var total as Number = 0;
    var node as Number = 0;
    var past as Float = 0.0;
    var across as Float = 0.0;
    var speed as Float = 0.0;
    var skill as Float;
    // Metres it leaves the quick line by, to pass or to give room.
    var aside as Float = 0.0;
    // Seconds it has yet to be moved for.
    var owed as Float = 0.0;
    var shownSet as Number = FAR_VIEWS;

    function initialize(skill_ as Float) {
        skill = skill_;
    }

    function put(at as Number, across_ as Float) as Void {
        total = at;
        node = (at + NODES) % NODES;
        past = 0.0;
        across = across_;
        aside = 0.0;
        speed = 0.0;
    }

    function place() as Float {
        return total + past;
    }

    // Returns its new place.
    function drive(dt as Float, track as Track, near as Float) as Float {
        // Whoever is far ahead of the player eases off a little, and whoever is far behind tries harder.
        var on = past;
        var at = node;
        var v = speed;
        var gap = total + on - near;
        var change = track.pace[at] * (skill - (gap > EASE_MOST ? EASE_MOST : gap < -EASE_MOST ? -EASE_MOST : gap) * EASE_A_NODE) - v;
        var most = (change > 0 ? 7.8 - v * 0.11 : 10.0) * dt;
        v += change > most ? most : change < -most ? -most : change;
        speed = v;
        on += v * dt / NODE_STEP;
        if (on >= 1) {
            var whole = on.toNumber();
            on -= whole;
            total += whole;
            at = (at + whole) % NODES;
            node = at;
        }
        past = on;
        var line = track.line[at] + aside;
        if (line > 3.9) { line = 3.9; }
        if (line < -3.9) { line = -3.9; }
        most = 3.4 * dt;
        var side = across;
        change = line - side;
        if (change != 0) { across = side + (change > most ? most : change < -most ? -most : change); }
        return total + on;
    }

}

// The rivals as the scene draws them, each on the piece of road it stands on.
class Cars {
    var all as Array<Rival>;
    // The pieces of road with a car on them, a bit each, then the first car on each and the one behind it.
    var pieces as Number = 0;
    private var mFirst as Array<Number> = new [MOST_SECTIONS] as Array<Number>;
    private var mNext as Array<Number> = new [RIVALS] as Array<Number>;

    function initialize(all_ as Array<Rival>) {
        all = all_;
    }

    // `from` counts the player's nodes since the start line.
    function place(scene as Scene, track as Track, from as Number) as Void {
        var on = mFirst;
        var cars = all;
        var some = 0;
        for (var i = 0; i < RIVALS; i++) {
            var car = cars[i];
            var ahead = car.total - from;
            if (ahead < -4 || ahead > ROAD_SEEN / NODE_STEP + 8) { continue; }
            // The piece under the end of its shadow, or the road drawn after it would cover that.
            var piece = scene.pieceOf((car.node + NODES - (car.past < SHADOW_BACK - 1 ? 2 : 1)) % NODES);
            if (piece < 0) { continue; }
            // The farther car is drawn first.
            var other = (some & (1 << piece)) != 0 ? on[piece] : -1;
            some |= 1 << piece;
            if (other >= 0 && (cars[other].total - from) + cars[other].past > ahead + car.past) {
                mNext[i] = mNext[other];
                mNext[other] = i;
            } else {
                mNext[i] = other;
                on[piece] = i;
            }
        }
        pieces = some;
    }

    function drawOn(dc as Graphics.Dc, scene as Scene, track as Track, piece as Number) as Void {
        var i = mFirst[piece];
        var sin = scene.sin;
        var cos = scene.cos;
        while (i >= 0) {
            var car = all[i];
            var at = car.node;
            var next = at + 1 == NODES ? 0 : at + 1;
            var part = car.past;
            var side = car.across;
            var ones = track.xs;
            var from = ones[at];
            var dx = from + (ones[next] - from) * part + side * track.acrossX[at] - scene.x;
            ones = track.ys;
            from = ones[at];
            var dy = from + (ones[next] - from) * part + side * track.acrossY[at] - scene.y;
            var cz = dx * sin + dy * cos;
            var cx = dx * cos - dy * sin;
            if (cz > 2.5 && (cx < 0 ? -cx : cx) < cz * scene.metresSeenASidePerMetre + CAR_LONG) {
                ones = track.hs;
                from = ones[at];
                var rise = ones[next] - from;
                var ch = from + rise * part + side * track.banks[at] - scene.h;
                ones = track.line;
                scene.rival(dc, car, 1 + i, cx, cz, ch, track.headings[at] + track.bends[at] * part * NODE_STEP + (ones[next] - ones[at]) / NODE_STEP, rise / NODE_STEP);
            }
            i = mNext[i];
        }
    }
}
