import Toybox.Lang;
import Toybox.Math;

typedef Place as [Number, Float, Float, Float, Float];

const TABLE_RADIUS = 1.95;
const GOLDEN_ANGLE = 2.3999632;
const EXTRA_SIZE = 0.42;

// What stands on the table: the prop, how far right and back of the middle, its size and how far it is turned.
// A prop can stand here more than once.
function layout() as Array<Place> {
    return [
        [CHEST, 0.0, 0.5, 1.0, 0.0],
        [VASE, -1.25, 0.5, 1.0, 0.0],
        [VASE, 1.3, 0.45, 0.8, 0.5],
        [CROWN, -0.85, -0.65, 1.0, 0.3],
        [GOBLET, 0.95, -0.6, 1.0, 0.0],
        [COINS, 0.05, -0.95, 1.0, 0.4]
    ] as Array<Place>;
}

// The layout with small props added in its gaps, from the middle of the table outwards, until this many stand on it.
function crowded(many as Number) as Array<Place> {
    var places = layout();
    var spots = many * 6;
    for (var n = 0; n < spots && places.size() < many; n++) {
        var far = Math.sqrt((n + 0.5) / spots).toFloat() * TABLE_RADIUS * 0.93;
        var x = far * Math.cos(n * GOLDEN_ANGLE).toFloat();
        var y = far * Math.sin(n * GOLDEN_ANGLE).toFloat();
        var kind = CROWN + places.size() % (SIDES.size() - CROWN);
        if (free(places, x, y, HALVES[kind] * EXTRA_SIZE)) { places.add([kind, x, y, EXTRA_SIZE, n.toFloat()] as Place); }
    }
    return places;
}

function free(places as Array<Place>, x as Float, y as Float, half as Float) as Boolean {
    for (var k = 0; k < places.size(); k++) {
        var place = places[k];
        var away = (half + HALVES[place[0]] * place[3]) * 0.75;
        var dx = place[1] - x;
        var dy = place[2] - y;
        if (dx * dx + dy * dy < away * away) { return false; }
    }
    return true;
}
