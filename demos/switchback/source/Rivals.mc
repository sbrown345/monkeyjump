import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const RIVALS = 3;
const CAR_LONG = 4.3;
const CAR_WIDE = 1.9;
// Nodes from a car's middle to just behind its tail.
const TAIL_BACK = 0.8;
const SHADOWS_SEEN = 40.0;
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
    var x as Float = 0.0;
    var y as Float = 0.0;
    var h as Float = 0.0;
    var heading as Float = 0.0;
    var climb as Float = 0.0;
    var shownSet as Number = FAR_VIEWS;
    // Race time at which it finished, or 0.
    var doneMs as Number = 0;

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
        doneMs = 0;
    }

    function place() as Float {
        return total + past;
    }

    function drive(dt as Float, track as Track, near as Float) as Void {
        // Whoever is far ahead of the player eases off a little, and whoever is far behind tries harder.
        var gap = total + past - near;
        var share = skill - (gap > EASE_MOST ? EASE_MOST : gap < -EASE_MOST ? -EASE_MOST : gap) * EASE_A_NODE;
        var aim = track.pace[node] * share;
        var change = aim - speed;
        var most = (change > 0 ? 7.8 - speed * 0.11 : 10.0) * dt;
        speed += change > most ? most : change < -most ? -most : change;
        past += speed * dt / NODE_STEP;
        while (past >= 1) {
            past -= 1;
            total++;
            node = (node + 1) % NODES;
        }
        var line = track.line[node] + aside;
        if (line > 3.9) { line = 3.9; }
        if (line < -3.9) { line = -3.9; }
        most = 3.4 * dt;
        change = line - across;
        across += change > most ? most : change < -most ? -most : change;
    }

    // Works out where on the ground it is, which only the cars in sight need.
    function settle(track as Track) as Void {
        var i = node;
        var j = (i + 1) % NODES;
        var part = past;
        var side = across;
        var ones = track.xs;
        var from = ones[i];
        x = from + (ones[j] - from) * part + side * track.acrossX[i];
        ones = track.ys;
        from = ones[i];
        y = from + (ones[j] - from) * part + side * track.acrossY[i];
        ones = track.hs;
        from = ones[i];
        climb = (ones[j] - from) / NODE_STEP;
        h = from + (ones[j] - from) * part + side * track.banks[i];
        ones = track.line;
        heading = track.headings[i] + track.bends[i] * part * NODE_STEP + (ones[j] - ones[i]) / NODE_STEP;
    }
}

// The rivals as the scene draws them, each on the piece of road it stands on.
class Cars {
    var all as Array<Rival>;
    // The first car on each piece of road, or -1, and the one behind it.
    var first as Array<Number> = new [MOST_SECTIONS] as Array<Number>;
    private var mNext as Array<Number> = new [RIVALS] as Array<Number>;
    private var mPieces as Array<Number> = [0, 0, 0] as Array<Number>;

    function initialize(all_ as Array<Rival>) {
        all = all_;
        for (var i = 0; i < MOST_SECTIONS; i++) { first[i] = -1; }
    }

    // `from` counts the player's nodes since the start line.
    function place(scene as Scene, track as Track, from as Number) as Void {
        var on = first;
        var cars = all;
        var pieces = mPieces;
        for (var i = 0; i < RIVALS; i++) { on[pieces[i]] = -1; }
        for (var i = 0; i < RIVALS; i++) {
            var car = cars[i];
            var ahead = car.total - from;
            if (ahead < -4 || ahead > ROAD_SEEN / NODE_STEP + 8) { continue; }
            // The piece under its tail, or the road drawn after it would cover that.
            var piece = scene.pieceOf((car.node + (car.past < TAIL_BACK ? NODES - 1 : 0)) % NODES);
            if (piece < 0) { continue; }
            pieces[i] = piece;
            car.settle(track);
            // The farther car is drawn first.
            var other = on[piece];
            if (other >= 0 && cars[other].place() > car.place()) {
                mNext[i] = mNext[other];
                mNext[other] = i;
            } else {
                mNext[i] = other;
                on[piece] = i;
            }
        }
    }

    function drawOn(dc as Graphics.Dc, scene as Scene, piece as Number) as Void {
        var i = first[piece];
        while (i >= 0) {
            var car = all[i];
            var dx = car.x - scene.x;
            var dy = car.y - scene.y;
            var sin = scene.sin;
            var cos = scene.cos;
            var cz = dx * sin + dy * cos;
            var cx = dx * cos - dy * sin;
            var ch = car.h - scene.h;
            if (cz > 2.5 && cx.abs() < cz * scene.metresSeenASidePerMetre + CAR_LONG) {
                if (cz > 4.5 && cz < SHADOWS_SEEN) { scene.shadow(dc, cx, cz, ch); }
                scene.rival(dc, car, PAINTS[1 + i], cx, cz, ch);
            }
            i = mNext[i];
        }
    }
}
