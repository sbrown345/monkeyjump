import Toybox.Lang;

// How hard the machines are to fight. The engine asks each app for its own.
const MONSTER_HEALTH = [2, 4, 18] as Array<Number>;
// Of the middle of its picture, above the floor.
const MONSTER_HEIGHT = [0.72, 0.43, 0.72] as Array<Float>;
// In squares a second.
const MONSTER_SPEED = [1.1, 1.75, 1.2] as Array<Float>;
const MONSTER_COOLS_MS = [2300, 900, 1700] as Array<Number>;
const SHOT_HURTS = 9;
const STRIKE_HURTS = 13;
// A flyer raises its hoses so long before it fires, and a heavy its arms before it swings.
const AIM_MS = 260;
const WARNS_MS = 0;
const PAIN_MS = 190;
// How long its arms stay up after that.
const SWUNG_MS = 320;
// What is heard when a ring starts in water that a lantern lights.
const DRIP = CUE_NONE;

// The app's own sounds, from CUE_MORE on.
function moreCues() as Array<ResourceId> {
    return [] as Array<ResourceId>;
}
// From about this many squares off the player's lantern leaves things dark, or 0 if it only fades.
const LANTERN_DIES = 0.0;
// The steepest slant that the pictures of a wall without large ones have. Fewer save memory, and what lies steeper is cut into more slices.
const MIDDLE_MOST = MOST;
