import Toybox.Lang;

typedef Place as [Number, Float, Float, Float, Float];

const TABLE_RADIUS = 1.95;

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
