// Written by art/bake.py.
import Toybox.Lang;

const FOCAL = 320.0;
const LIGHT_WIDE = 384;
const LIGHT_HIGH = 528;
const LIGHT_CUTS = 8;
const LIGHT_COLUMNS = 2;
const LIGHT_CUT_WIDE = 192;
const LIGHT_CUT_HIGH = 132;
const LIGHT_HOURS = 5;
const SKY_X = 322;
const SKY_Y = 466;
const SKY_ROWS = 48;
const FLOOR_FIRST = 143;
const FLOOR_PIECES = 8;
const FLOOR_SIDE = 100;
const FLOOR_HALF = 20.0;
const FLOOR_COARSE = 20.0;
const FLOOR_FINE = 48.0;
const TILE_METRES = 2.5;
const TILE_PIXELS = 120;
const TILES_ACROSS = 16;
const PLAN_WIDE = 448;
const NEAR_ROWS = 240;
const FAR_ROWS = 208;
// The edges of the floor's strips, in camera heights from the camera.
const NEAR_STRIPS = [0.9, 0.9863, 1.0808, 1.1844, 1.2979, 1.409, 1.5053, 1.5975, 1.6886, 1.78, 1.8726, 1.9671, 2.0638, 2.1631, 2.2654, 2.3709, 2.4799, 2.5927, 2.7094, 2.8423, 3.0] as Array<Float>;
const FAR_STRIPS = [3.0, 3.183, 3.4, 3.657, 3.9614, 4.3217, 4.7484, 5.2536, 5.8522, 6.5615, 7.4025, 8.4001, 9.5841, 10.9897, 12.6592, 14.6428, 17.0] as Array<Float>;
const PLAN_MIDDLE = 3.0;
const PLAN_FARTHEST = 17.0;
const HORIZON = 190.0;
// Pixels of the floor's buffer to a camera height, across and along.
const NEAR_SCALE = [100.7153, 114.2857] as Array<Float>;
const FAR_SCALE = [17.7733, 14.8571] as Array<Float>;
const GRASS = [0x6CA43E, 0x739435, 0x495A2D, 0x254023, 0x658636] as Array<Number>;
// What the light of each hour does to something out in the open.
const HERO_TINT = [0xFFFCF4, 0xFFD6B2, 0xC4A0BE, 0x707CB2, 0xFAD4C8] as Array<Number>;
const GROUND_STEP = 0.25;
const GROUND_UNIT = 0.06;
const GROUND_ACROSS = 160;
const PIP_CELL = 128;
const PIP_WIDE = 104;
const PIP_FOOT = 116;
const PIP_STEPS = 6;
const HERO_POSES = 10;
const FLOOR_LIGHT = [1, 1, 250, 250];
const FAR_FIRST = 347;
const FAR_PIECES = 8;
const FAR_FOCAL = 213.904;
const FAR_WIDE = 1344;
const FAR_HIGH = 160;
const FAR_ABOVE = 144;
const FAR_AWAY = 70.0;
const FAR_LIGHT = [1, 358, 224, 27];
const STARS = [
    [-2.6, 7.6, 0.75],
    [3.4, 8.6, 0.75],
    [8.6, 3.0, 0.75],
    [9.4, -2.0, 0.75],
    [17.4, -2.2, 0.75],
    [5.6, -5.0, 0.75],
    [1.6, -7.8, 0.75],
    [1.6, -13.4, 0.75],
    [1.6, -18.4, 0.75],
    [-4.6, -9.0, 0.75],
    [-9.6, -2.6, 0.75],
    [-10.6, 2.6, 0.75],
    [-9.0, 6.6, 0.75],
    [-5.2, 0.4, 0.75],
    [5.2, 0.6, 0.75],
    [0.0, 0.0, 4.6],
    [4.4, 13.0, 7.0],
    [13.9, 4.2, 6.6],
    [-5.6, -13.6, 7.0],
    [-12.0, 11.6, 6.6],
    [1.6, -17.0, 6.4],
    [14.6, -2.2, 6.4],
    [-9.5, 0.0, 5.5]
] as Array<Array<Float>>;
const ROUTE = [[1.6, -9.0], [0.4, -5.6], [-4.8, -2.4], [-8.6, -1.4], [-9.6, 2.4], [-6.0, 3.4], [-2.6, 6.6], [2.6, 7.4], [5.4, 3.2], [5.6, 0.0], [9.8, -2.2], [16.6, -2.2], [16.4, -1.0], [15.4, -2.6], [10.4, -2.4], [5.2, -3.4], [2.4, -7.0], [1.6, -12.0], [1.6, -18.4], [2.6, -18.6], [1.6, -14.0]] as Array<Array<Float>>;
const MUD = [17.4, -2.2, 1.95] as Array<Float>;
// Each pig's place, the way it looks and its size.
const PIGS = [[18.2, -1.2, 4.1015, 1.35], [18.4, -3.1, 5.1487, 1.15], [16.8, -3.4, 5.7596, 0.8]] as Array<Array<Float>>;
const PIG_PIXELS = 80.0;
const PIG_FOOT = 88;
const PIG_POSES = 3;
const START_X = 1.6;
const START_Y = -12.8;

function paints() as Array<ResourceId> {
    return [
    Rez.Drawables.P000, Rez.Drawables.P001, Rez.Drawables.P002, Rez.Drawables.P003, Rez.Drawables.P004, Rez.Drawables.P005, Rez.Drawables.P006, Rez.Drawables.P007,
    Rez.Drawables.P008, Rez.Drawables.P009, Rez.Drawables.P010, Rez.Drawables.P011, Rez.Drawables.P012, Rez.Drawables.P013, Rez.Drawables.P014, Rez.Drawables.P015,
    Rez.Drawables.P016, Rez.Drawables.P017, Rez.Drawables.P018, Rez.Drawables.P019, Rez.Drawables.P020, Rez.Drawables.P021, Rez.Drawables.P022, Rez.Drawables.P023,
    Rez.Drawables.P024, Rez.Drawables.P025, Rez.Drawables.P026, Rez.Drawables.P027, Rez.Drawables.P028, Rez.Drawables.P029, Rez.Drawables.P030, Rez.Drawables.P031,
    Rez.Drawables.P032, Rez.Drawables.P033, Rez.Drawables.P034, Rez.Drawables.P035, Rez.Drawables.P036, Rez.Drawables.P037, Rez.Drawables.P038, Rez.Drawables.P039,
    Rez.Drawables.P040, Rez.Drawables.P041, Rez.Drawables.P042, Rez.Drawables.P043, Rez.Drawables.P044, Rez.Drawables.P045, Rez.Drawables.P046, Rez.Drawables.P047,
    Rez.Drawables.P048, Rez.Drawables.P049, Rez.Drawables.P050, Rez.Drawables.P051, Rez.Drawables.P052, Rez.Drawables.P053, Rez.Drawables.P054, Rez.Drawables.P055,
    Rez.Drawables.P056, Rez.Drawables.P057, Rez.Drawables.P058, Rez.Drawables.P059, Rez.Drawables.P060, Rez.Drawables.P061, Rez.Drawables.P062, Rez.Drawables.P063,
    Rez.Drawables.P064, Rez.Drawables.P065, Rez.Drawables.P066, Rez.Drawables.P067, Rez.Drawables.P068, Rez.Drawables.P069, Rez.Drawables.P070, Rez.Drawables.P071,
    Rez.Drawables.P072, Rez.Drawables.P073, Rez.Drawables.P074, Rez.Drawables.P075, Rez.Drawables.P076, Rez.Drawables.P077, Rez.Drawables.P078, Rez.Drawables.P079,
    Rez.Drawables.P080, Rez.Drawables.P081, Rez.Drawables.P082, Rez.Drawables.P083, Rez.Drawables.P084, Rez.Drawables.P085, Rez.Drawables.P086, Rez.Drawables.P087,
    Rez.Drawables.P088, Rez.Drawables.P089, Rez.Drawables.P090, Rez.Drawables.P091, Rez.Drawables.P092, Rez.Drawables.P093, Rez.Drawables.P094, Rez.Drawables.P095,
    Rez.Drawables.P096, Rez.Drawables.P097, Rez.Drawables.P098, Rez.Drawables.P099, Rez.Drawables.P100, Rez.Drawables.P101, Rez.Drawables.P102, Rez.Drawables.P103,
    Rez.Drawables.P104, Rez.Drawables.P105, Rez.Drawables.P106, Rez.Drawables.P107, Rez.Drawables.P108, Rez.Drawables.P109, Rez.Drawables.P110, Rez.Drawables.P111,
    Rez.Drawables.P112, Rez.Drawables.P113, Rez.Drawables.P114, Rez.Drawables.P115, Rez.Drawables.P116, Rez.Drawables.P117, Rez.Drawables.P118, Rez.Drawables.P119,
    Rez.Drawables.P120, Rez.Drawables.P121, Rez.Drawables.P122, Rez.Drawables.P123, Rez.Drawables.P124, Rez.Drawables.P125, Rez.Drawables.P126, Rez.Drawables.P127,
    Rez.Drawables.P128, Rez.Drawables.P129, Rez.Drawables.P130, Rez.Drawables.P131, Rez.Drawables.P132, Rez.Drawables.P133, Rez.Drawables.P134, Rez.Drawables.P135,
    Rez.Drawables.P136, Rez.Drawables.P137, Rez.Drawables.P138, Rez.Drawables.P139, Rez.Drawables.P140, Rez.Drawables.P141, Rez.Drawables.P142, Rez.Drawables.P143,
    Rez.Drawables.P144, Rez.Drawables.P145, Rez.Drawables.P146, Rez.Drawables.P147, Rez.Drawables.P148, Rez.Drawables.P149, Rez.Drawables.P150, Rez.Drawables.P151,
    Rez.Drawables.P152, Rez.Drawables.P153, Rez.Drawables.P154, Rez.Drawables.P155, Rez.Drawables.P156, Rez.Drawables.P157, Rez.Drawables.P158, Rez.Drawables.P159,
    Rez.Drawables.P160, Rez.Drawables.P161, Rez.Drawables.P162, Rez.Drawables.P163, Rez.Drawables.P164, Rez.Drawables.P165, Rez.Drawables.P166, Rez.Drawables.P167,
    Rez.Drawables.P168, Rez.Drawables.P169, Rez.Drawables.P170, Rez.Drawables.P171, Rez.Drawables.P172, Rez.Drawables.P173, Rez.Drawables.P174, Rez.Drawables.P175,
    Rez.Drawables.P176, Rez.Drawables.P177, Rez.Drawables.P178, Rez.Drawables.P179, Rez.Drawables.P180, Rez.Drawables.P181, Rez.Drawables.P182, Rez.Drawables.P183,
    Rez.Drawables.P184, Rez.Drawables.P185, Rez.Drawables.P186, Rez.Drawables.P187, Rez.Drawables.P188, Rez.Drawables.P189, Rez.Drawables.P190, Rez.Drawables.P191,
    Rez.Drawables.P192, Rez.Drawables.P193, Rez.Drawables.P194, Rez.Drawables.P195, Rez.Drawables.P196, Rez.Drawables.P197, Rez.Drawables.P198, Rez.Drawables.P199,
    Rez.Drawables.P200, Rez.Drawables.P201, Rez.Drawables.P202, Rez.Drawables.P203, Rez.Drawables.P204, Rez.Drawables.P205, Rez.Drawables.P206, Rez.Drawables.P207,
    Rez.Drawables.P208, Rez.Drawables.P209, Rez.Drawables.P210, Rez.Drawables.P211, Rez.Drawables.P212, Rez.Drawables.P213, Rez.Drawables.P214, Rez.Drawables.P215,
    Rez.Drawables.P216, Rez.Drawables.P217, Rez.Drawables.P218, Rez.Drawables.P219, Rez.Drawables.P220, Rez.Drawables.P221, Rez.Drawables.P222, Rez.Drawables.P223,
    Rez.Drawables.P224, Rez.Drawables.P225, Rez.Drawables.P226, Rez.Drawables.P227, Rez.Drawables.P228, Rez.Drawables.P229, Rez.Drawables.P230, Rez.Drawables.P231,
    Rez.Drawables.P232, Rez.Drawables.P233, Rez.Drawables.P234, Rez.Drawables.P235, Rez.Drawables.P236, Rez.Drawables.P237, Rez.Drawables.P238, Rez.Drawables.P239,
    Rez.Drawables.P240, Rez.Drawables.P241, Rez.Drawables.P242, Rez.Drawables.P243, Rez.Drawables.P244, Rez.Drawables.P245, Rez.Drawables.P246, Rez.Drawables.P247,
    Rez.Drawables.P248, Rez.Drawables.P249, Rez.Drawables.P250, Rez.Drawables.P251, Rez.Drawables.P252, Rez.Drawables.P253, Rez.Drawables.P254, Rez.Drawables.P255,
    Rez.Drawables.P256, Rez.Drawables.P257, Rez.Drawables.P258, Rez.Drawables.P259, Rez.Drawables.P260, Rez.Drawables.P261, Rez.Drawables.P262, Rez.Drawables.P263,
    Rez.Drawables.P264, Rez.Drawables.P265, Rez.Drawables.P266, Rez.Drawables.P267, Rez.Drawables.P268, Rez.Drawables.P269, Rez.Drawables.P270, Rez.Drawables.P271,
    Rez.Drawables.P272, Rez.Drawables.P273, Rez.Drawables.P274, Rez.Drawables.P275, Rez.Drawables.P276, Rez.Drawables.P277, Rez.Drawables.P278, Rez.Drawables.P279,
    Rez.Drawables.P280, Rez.Drawables.P281, Rez.Drawables.P282, Rez.Drawables.P283, Rez.Drawables.P284, Rez.Drawables.P285, Rez.Drawables.P286, Rez.Drawables.P287,
    Rez.Drawables.P288, Rez.Drawables.P289, Rez.Drawables.P290, Rez.Drawables.P291, Rez.Drawables.P292, Rez.Drawables.P293, Rez.Drawables.P294, Rez.Drawables.P295,
    Rez.Drawables.P296, Rez.Drawables.P297, Rez.Drawables.P298, Rez.Drawables.P299, Rez.Drawables.P300, Rez.Drawables.P301, Rez.Drawables.P302, Rez.Drawables.P303,
    Rez.Drawables.P304, Rez.Drawables.P305, Rez.Drawables.P306, Rez.Drawables.P307, Rez.Drawables.P308, Rez.Drawables.P309, Rez.Drawables.P310, Rez.Drawables.P311,
    Rez.Drawables.P312, Rez.Drawables.P313, Rez.Drawables.P314, Rez.Drawables.P315, Rez.Drawables.P316, Rez.Drawables.P317, Rez.Drawables.P318, Rez.Drawables.P319,
    Rez.Drawables.P320, Rez.Drawables.P321, Rez.Drawables.P322, Rez.Drawables.P323, Rez.Drawables.P324, Rez.Drawables.P325, Rez.Drawables.P326, Rez.Drawables.P327,
    Rez.Drawables.P328, Rez.Drawables.P329, Rez.Drawables.P330, Rez.Drawables.P331, Rez.Drawables.P332, Rez.Drawables.P333, Rez.Drawables.P334, Rez.Drawables.P335,
    Rez.Drawables.P336, Rez.Drawables.P337, Rez.Drawables.P338, Rez.Drawables.P339, Rez.Drawables.P340, Rez.Drawables.P341, Rez.Drawables.P342, Rez.Drawables.P343,
    Rez.Drawables.P344, Rez.Drawables.P345, Rez.Drawables.P346, Rez.Drawables.P347, Rez.Drawables.P348, Rez.Drawables.P349, Rez.Drawables.P350, Rez.Drawables.P351,
    Rez.Drawables.P352, Rez.Drawables.P353, Rez.Drawables.P354
    ] as Array<ResourceId>;
}

function lights() as Array<ResourceId> {
    return [
    Rez.Drawables.Light0x0, Rez.Drawables.Light0x1, Rez.Drawables.Light0x2, Rez.Drawables.Light0x3, Rez.Drawables.Light0x4, Rez.Drawables.Light0x5, Rez.Drawables.Light0x6, Rez.Drawables.Light0x7, Rez.Drawables.Light1x0, Rez.Drawables.Light1x1, Rez.Drawables.Light1x2, Rez.Drawables.Light1x3, Rez.Drawables.Light1x4, Rez.Drawables.Light1x5, Rez.Drawables.Light1x6, Rez.Drawables.Light1x7, Rez.Drawables.Light2x0, Rez.Drawables.Light2x1, Rez.Drawables.Light2x2, Rez.Drawables.Light2x3, Rez.Drawables.Light2x4, Rez.Drawables.Light2x5, Rez.Drawables.Light2x6, Rez.Drawables.Light2x7, Rez.Drawables.Light3x0, Rez.Drawables.Light3x1, Rez.Drawables.Light3x2, Rez.Drawables.Light3x3, Rez.Drawables.Light3x4, Rez.Drawables.Light3x5, Rez.Drawables.Light3x6, Rez.Drawables.Light3x7, Rez.Drawables.Light4x0, Rez.Drawables.Light4x1, Rez.Drawables.Light4x2, Rez.Drawables.Light4x3, Rez.Drawables.Light4x4, Rez.Drawables.Light4x5, Rez.Drawables.Light4x6, Rez.Drawables.Light4x7
    ] as Array<ResourceId>;
}

function heroes() as Array<ResourceId> {
    return [
    Rez.Drawables.Hero0x00, Rez.Drawables.Hero0x01, Rez.Drawables.Hero0x02, Rez.Drawables.Hero0x03, Rez.Drawables.Hero0x04, Rez.Drawables.Hero0x05, Rez.Drawables.Hero0x06, Rez.Drawables.Hero0x07, Rez.Drawables.Hero0x08, Rez.Drawables.Hero0x09, Rez.Drawables.Hero1x00, Rez.Drawables.Hero1x01, Rez.Drawables.Hero1x02, Rez.Drawables.Hero1x03, Rez.Drawables.Hero1x04, Rez.Drawables.Hero1x05, Rez.Drawables.Hero1x06, Rez.Drawables.Hero1x07, Rez.Drawables.Hero1x08, Rez.Drawables.Hero1x09, Rez.Drawables.Hero2x00, Rez.Drawables.Hero2x01, Rez.Drawables.Hero2x02, Rez.Drawables.Hero2x03, Rez.Drawables.Hero2x04, Rez.Drawables.Hero2x05, Rez.Drawables.Hero2x06, Rez.Drawables.Hero2x07, Rez.Drawables.Hero2x08, Rez.Drawables.Hero2x09, Rez.Drawables.Hero3x00, Rez.Drawables.Hero3x01, Rez.Drawables.Hero3x02, Rez.Drawables.Hero3x03, Rez.Drawables.Hero3x04, Rez.Drawables.Hero3x05, Rez.Drawables.Hero3x06, Rez.Drawables.Hero3x07, Rez.Drawables.Hero3x08, Rez.Drawables.Hero3x09, Rez.Drawables.Hero4x00, Rez.Drawables.Hero4x01, Rez.Drawables.Hero4x02, Rez.Drawables.Hero4x03, Rez.Drawables.Hero4x04, Rez.Drawables.Hero4x05, Rez.Drawables.Hero4x06, Rez.Drawables.Hero4x07, Rez.Drawables.Hero4x08, Rez.Drawables.Hero4x09
    ] as Array<ResourceId>;
}

function pigPictures() as Array<ResourceId> {
    return [Rez.Drawables.Pig0x0, Rez.Drawables.Pig0x1, Rez.Drawables.Pig0x2, Rez.Drawables.Pig1x0, Rez.Drawables.Pig1x1, Rez.Drawables.Pig1x2, Rez.Drawables.Pig2x0, Rez.Drawables.Pig2x1, Rez.Drawables.Pig2x2, Rez.Drawables.Pig3x0, Rez.Drawables.Pig3x1, Rez.Drawables.Pig3x2, Rez.Drawables.Pig4x0, Rez.Drawables.Pig4x1, Rez.Drawables.Pig4x2] as Array<ResourceId>;
}

function starPictures() as Array<ResourceId> {
    return [Rez.Drawables.Herostarx0, Rez.Drawables.Herostarx1, Rez.Drawables.Herostarx2, Rez.Drawables.Herostarx3, Rez.Drawables.Herostarx4, Rez.Drawables.Herostarx5] as Array<ResourceId>;
}
