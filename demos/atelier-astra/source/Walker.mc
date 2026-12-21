import Toybox.Lang;
import Toybox.Math;

class Walker {
    var x as Float = 0.0f;
    var y as Float = -3.75f;
    var facing as Float = 1.5707963f;
    var cell as Number = 0;
    var moving as Boolean = false;
    var goalX as Float = 0.0f;
    var goalY as Float = -3.75f;
    private var route as Array<Float> = [];
    private var next as Number = 0;
    private var dx as Float = 0.0f;
    private var dy as Float = 0.0f;
    private var remaining as Float = 0.0f;

    function initialize() {
        locate();
    }

    private function locate() as Void {
        var col = (x * GRID + EXTENT + 0.5f).toNumber();
        var row = (y * GRID + EXTENT + 0.5f).toNumber();
        cell = cellAt(0, row * (EXTENT * 2 + 1) + col);
    }

    private function append(u as Float, v as Float) as Void {
        route.add(u);
        route.add(v);
    }

    private function bridge(u as Float, v as Float) as Number {
        if (u > 4.45f) { return 1; }
        if (u < -4.45f) { return -1; }
        if (v > 4.45f) { return 2; }
        if (v < -4.45f) { return -2; }
        return 0;
    }

    private function around(u as Float, v as Float, a as Float, b as Float) as Void {
        var start = Math.atan2(v, u).toFloat();
        var delta = Math.atan2(b, a).toFloat() - start;
        if (delta > Math.PI) { delta -= 6.2831853f; }
        if (delta < -Math.PI) { delta += 6.2831853f; }
        var r = Math.sqrt(u * u + v * v).toFloat();
        var end = Math.sqrt(a * a + b * b).toFloat();
        var enter = r > INNER_RADIUS ? Math.acos(INNER_RADIUS / r).toFloat() : 0.0f;
        var exit = end > INNER_RADIUS ? Math.acos(INNER_RADIUS / end).toFloat() : 0.0f;
        var arc = delta.abs() - enter - exit;
        if (arc <= 0) { return; }
        var sign = delta < 0 ? -1 : 1;
        var steps = (arc / 0.38f).toNumber() + 1;
        var radius = INNER_RADIUS / Math.cos(arc / (steps * 2)).toFloat();
        for (var i = 0; i <= steps; i++) {
            var angle = start + sign * (enter + arc * i / steps);
            append(radius * Math.cos(angle).toFloat(), radius * Math.sin(angle).toFloat());
        }
    }

    function walkTo(key as Number, px as Number, py as Number) as Void {
        var width = key % ARC == 0 ? TAP_WIDTH : PREVIEW_WIDTH;
        var index = (py * width / 466) * width + px * width / 466;
        var tile = (tapCells(key, index / 3) >> (index % 3 * 10)) & 1023;
        var locationBits = location(0, tile);
        goalX = ((locationBits & 255) - EXTENT).toFloat() / GRID;
        goalY = ((locationBits >> 8) - EXTENT).toFloat() / GRID;
        route = [];
        var from = bridge(x, y);
        var to = bridge(goalX, goalY);
        if (from != to || from == 0) {
            var u = x;
            var v = y;
            if (from != 0) {
                u = 4.25f * (from % 2);
                v = 4.25f * (from / 2);
                append(u, v);
            }
            if (to != 0) {
                var a = 4.25f * (to % 2);
                var b = 4.25f * (to / 2);
                around(u, v, a, b);
                append(a, b);
            } else {
                around(u, v, goalX, goalY);
            }
        }
        append(goalX, goalY);
        next = 0;
        segment();
    }

    private function segment() as Void {
        while (next < route.size()) {
            var u = route[next] - x;
            var v = route[next + 1] - y;
            remaining = Math.sqrt(u * u + v * v).toFloat();
            if (remaining > 0.0001f) {
                dx = u / remaining;
                dy = v / remaining;
                facing = Math.atan2(dx, -dy).toFloat();
                moving = true;
                return;
            }
            next += 2;
        }
        moving = false;
    }

    function advance(ms as Number) as Void {
        var travel = ms * 0.00245f;
        while (moving && travel >= remaining) {
            travel -= remaining;
            x = route[next];
            y = route[next + 1];
            next += 2;
            segment();
        }
        if (moving) {
            x += dx * travel;
            y += dy * travel;
            remaining -= travel;
        }
        locate();
    }
}
