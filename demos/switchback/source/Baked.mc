// Written by art/bake.py.
import Toybox.Lang;

const NODES = 592;
const NODE_STEP = 4.0063;
const ROAD_HALF = 5.0;
const RIBBON_HALF = 8.0;
const WORLD_HIGH = 512.0;
const MAP_PIXELS = 1.0;
const PAR_MS = 72952;
const SKY_WIDE = 848;
const SKY_TALL = 212;
const SKY = 5848937;
const FAR_LAND = 1641000;
const VALLEY_TALL = 96;
const SKY_BELOW = 14;
const BEAM_HALF = 176;
const BEAM_TOP = 20;
const SLANT_STEP = 0.2;
const FAMILY_WIDE = [96, 64, 64] as Array<Number>;
const FAMILY_TALL = [72, 24, 48] as Array<Number>;
// The table of slants: its step, and its cells to each side and away.
const QUAD_STEP = 0.05;
const QUAD_G = 20;
const QUAD_H = 30;
const WALL_KINDS = 7;
const RAIL_WALL = 2;
const STONES_WALL = 1;
const FIRST_GATE = 5;
const GATE_HALF = [8.0, 16.0] as Array<Float>;
// Metres.
const WALL_HIGH = [11.0, 1.0, 1.0, 5.3, 10.0, 7.0, 14.0] as Array<Float>;
// By size, then kind.
const WALL_WIDE = [96, 96, 96, 96, 96, 160, 192, 48, 48, 48, 48, 48, 64, 80] as Array<Number>;
const WALL_TALL = [80, 16, 16, 64, 80, 56, 80, 40, 8, 8, 32, 40, 28, 40] as Array<Number>;
const WALL_SLANTS = [7, 7, 7, 7, 7, 1, 1, 3, 3, 3, 3, 3, 1, 1] as Array<Number>;
const CAR_SHEET = 6;
// Metres from the camera where the cars' pictures change from close to middling, and from those to far.
const CAR_SWAPS = [7.8, 17.4] as Array<Float>;
// The tints that paint the grey car: the player's, then the rivals'.
const PAINTS = [15762010, 4884192, 15129296, 15513658] as Array<Number>;
const ARROW_VIEWS = 2;
const ARROW_LEFT_VIEWS = 3;

function lightSheets() as Array<ResourceId> {
    return [Rez.Drawables.treeline, Rez.Drawables.beam, Rez.Drawables.tail, Rez.Drawables.tail_brake, Rez.Drawables.brake, Rez.Drawables.sweep, Rez.Drawables.sheen] as Array<ResourceId>;
}

function carSheets() as Array<ResourceId> {
    return [Rez.Drawables.car_0_0, Rez.Drawables.car_0_1, Rez.Drawables.car_0_2, Rez.Drawables.car_0_3, Rez.Drawables.car_0_4, Rez.Drawables.car_0_5, Rez.Drawables.car_0_6, Rez.Drawables.car_0_7, Rez.Drawables.car_0_8, Rez.Drawables.car_1_0, Rez.Drawables.car_1_1, Rez.Drawables.car_1_2, Rez.Drawables.car_1_3, Rez.Drawables.car_1_4, Rez.Drawables.car_1_5, Rez.Drawables.car_1_6, Rez.Drawables.car_2_0, Rez.Drawables.car_2_1, Rez.Drawables.car_2_2, Rez.Drawables.car_2_3, Rez.Drawables.car_2_4, Rez.Drawables.car_2_5, Rez.Drawables.car_2_6] as Array<ResourceId>;
}

function sheets() as Array<ResourceId> {
    return [Rez.Drawables.near_0, Rez.Drawables.near_1, Rez.Drawables.near_2, Rez.Drawables.near_3, Rez.Drawables.near_4, Rez.Drawables.near_5, Rez.Drawables.near_6, Rez.Drawables.near_7, Rez.Drawables.far_0, Rez.Drawables.far_1, Rez.Drawables.far_2, Rez.Drawables.roof_0, Rez.Drawables.roof_1, Rez.Drawables.roof_2, Rez.Drawables.roof_3, Rez.Drawables.roof_4, Rez.Drawables.roof_5, Rez.Drawables.roof_6] as Array<ResourceId>;
}

function wallSheets() as Array<ResourceId> {
    return [Rez.Drawables.cliff_0, Rez.Drawables.stones_0, Rez.Drawables.rail_0, Rez.Drawables.tunnel_0, Rez.Drawables.firs_0, Rez.Drawables.gantry_0, Rez.Drawables.portal_0, Rez.Drawables.cliff_1, Rez.Drawables.stones_1, Rez.Drawables.rail_1, Rez.Drawables.tunnel_1, Rez.Drawables.firs_1, Rez.Drawables.gantry_1, Rez.Drawables.portal_1] as Array<ResourceId>;
}

function spriteSheets() as Array<ResourceId> {
    return [Rez.Drawables.pine_0, Rez.Drawables.pine_1, Rez.Drawables.larch_0, Rez.Drawables.larch_1, Rez.Drawables.arrow_0, Rez.Drawables.arrow_1, Rez.Drawables.arrow_left_0, Rez.Drawables.arrow_left_1, Rez.Drawables.rocks_0, Rez.Drawables.rocks_1, Rez.Drawables.lamp_0, Rez.Drawables.lamp_1, Rez.Drawables.chalet_0, Rez.Drawables.chalet_1, Rez.Drawables.stand_0, Rez.Drawables.stand_1] as Array<ResourceId>;
}
