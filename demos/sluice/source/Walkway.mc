// Written by art/bake.py.
import Toybox.Lang;

// The tank, from west, south to east, north.
const TANK = [13, 1, 25, 14] as Array<Number>;
// The walkway over it: from one place to another, and half its width.
const WALKWAY = [
    [13.0, 7.5, 15.4, 7.5, 0.9],
    [15.4, 7.5, 18.2, 11.4, 0.62],
    [18.2, 11.4, 22.6, 9.4, 0.62],
    [22.6, 9.4, 20.6, 5.0, 0.62],
    [20.6, 5.0, 20.4, 1.0, 0.75],
    [18.2, 11.4, 18.2, 11.4, 1.25],
    [22.6, 9.4, 22.6, 9.4, 1.1],
    [20.6, 5.0, 20.6, 5.0, 1.1]
] as Array<Array<Float> >;
// Where bubbles rise in the coolant.
const BUBBLES = [[14.53, 4.68], [18.77, 4.01], [17.83, 7.15], [21.57, 11.02], [13.62, 11.17], [23.23, 7.75], [23.09, 3.5], [19.68, 9.15]] as Array<Array<Float> >;
const SECRET = [11, 9] as Array<Number>;
const LIFT = [4, 12] as Array<Number>;
// What the lift goes up to, from west, south to east, north.
const LEDGE = [5, 12, 7, 13] as Array<Number>;
const PRESS = [21, 6] as Array<Number>;
// These reach the roof, each from west, south to east, north.
const VATS = [[4, 4, 6, 6], [4, 8, 6, 10]] as Array<Array<Number> >;
// The way between the rooms, from west, south to east, north, whose lamp is failing.
const PASSAGE = [10, 7, 13, 8] as Array<Number>;
