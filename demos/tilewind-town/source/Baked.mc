// Written by art/bake.py.
import Toybox.Lang;

const AROUND = 1008;
const FOCAL = 160.4282;
const ABOVE = 108;
const TALL = 264;
const EYE = 2.1;
const BLOCK = 4;
const TILE_SIDE = 12;
const AROUND_TILES = 84;
const WARP_WIDE = 36;
const WARP_1 = 124;
const WARP_2 = 168;
const NEAR_UNITS = 250.0;
const REACH_WAYS = 24;
const REACH_UNITS = 10.0;
const SPRITE_COLUMNS = 8;
const HOURS = 64;
const GLASS_ENTRY = 249;
const POST_WIDE = 40;
const POST_TALL = 160;
const PALETTE_CYCLES = [[160, 12], [172, 12], [187, 8], [195, 6]] as Array<Array<Number>>;
const SPACING = 1.2;
const WEST_COLUMN = -10;
const SOUTH_ROW = -21;
const LATTICE_WIDE = 29;
const LATTICE = [
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 0, 1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 2, 3, 4, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 5, 6, 7, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 8, 9, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 10, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 11, 12, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 13, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 14, 15, 16, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, 17, 18, 19, 20, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 21, 22, 23, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, 24, 25, 26, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 27, 28, 29, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, 30, 31, -1, -1, 32, 33, 34, 35, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, 36, 37, 38, 39, 40, 41, 42, 43, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, 44, 45, 46, 47, 48, 49, 50, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 51, 52, 53, 54, -1],
    [-1, 55, -1, -1, -1, -1, -1, 56, 57, 58, 59, 60, 61, 62, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 63, 64, 65, 66],
    [67, 68, -1, -1, -1, -1, -1, 69, 70, 71, 72, 73, 74, 75, 76, -1, -1, 77, -1, -1, -1, -1, -1, -1, -1, 78, 79, -1, -1],
    [-1, 80, 81, -1, -1, -1, -1, -1, 82, 83, 84, 85, 86, -1, 87, 88, 89, 90, 91, -1, -1, -1, -1, -1, -1, 92, 93, -1, -1],
    [94, 95, 96, -1, -1, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, -1, -1, 113, 114, 115, -1, -1, -1],
    [-1, 116, 117, 118, 119, 120, 121, 122, 123, -1, -1, -1, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, -1, -1],
    [-1, 139, 140, 141, 142, 143, 144, 145, -1, -1, -1, -1, 146, 147, 148, 149, 150, 151, 152, 153, 154, -1, -1, 155, 156, 157, 158, -1, -1],
    [-1, 159, 160, 161, 162, 163, 164, 165, -1, -1, -1, -1, -1, 166, 167, 168, 169, 170, -1, -1, -1, -1, -1, -1, 171, 172, 173, 174, -1],
    [-1, 175, 176, 177, 178, 179, 180, 181, -1, -1, -1, -1, 182, 183, 184, 185, 186, -1, -1, -1, -1, -1, -1, -1, -1, 187, 188, -1, -1],
    [-1, 189, 190, 191, 192, 193, 194, 195, 196, -1, -1, -1, 197, 198, 199, 200, 201, 202, -1, -1, -1, -1, -1, -1, -1, 203, -1, -1, -1],
    [204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, -1, -1, -1, -1, -1, -1, 222, -1, -1, -1, -1],
    [-1, 223, 224, -1, -1, -1, 225, -1, 226, 227, 228, 229, 230, -1, -1, -1, -1, 231, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [232, 233, -1, -1, -1, -1, -1, 234, 235, 236, 237, 238, 239, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, 240, -1, -1, -1, -1, -1, 241, 242, 243, 244, 245, 246, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, 247, -1, -1, -1, -1, 248, 249, 250, 251, 252, 253, 254, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, -1, -1, -1, 255, 256, -1, -1, -1, -1, 257, 258, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    [-1, -1, -1, -1, 259, 260, 261, 262, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1]
] as Array<Array<Number>>;
const LANTERNS = [[-3.9, 3.9],
    [3.9, 3.9],
    [3.9, -3.9],
    [-3.9, -3.9],
    [-12.6, 5.6],
    [-12.6, -5.2],
    [4.4, -9.4],
    [10.4, -4.9],
    [10.4, 0.2],
    [17.2, -5.6],
    [17.2, 1.4]] as Array<Array<Float>>;
const STARS = [[0.0, 5.0],
    [4.6, 1.6],
    [-4.8, -1.2],
    [0.4, -4.6],
    [-9.6, 7.2],
    [-3.6, 9.4],
    [4.4, 8.8],
    [9.4, 4.0],
    [9.0, -2.2],
    [3.6, -10.0],
    [-3.4, -8.6],
    [-9.8, -4.8],
    [-11.0, 3.4],
    [1.6, -14.4],
    [1.6, -18.6],
    [1.6, -22.6],
    [14.2, -2.2],
    [20.4, 0.6],
    [20.2, -5.6]] as Array<Array<Float>>;
const ROUTE = [[1.6, -9.0],
    [0.0, -5.2],
    [-5.4, -2.0],
    [-9.4, 0.0],
    [-6.4, 2.4],
    [-2.6, 3.0],
    [-1.4, 5.8],
    [2.2, 5.6],
    [2.6, 3.2],
    [5.6, 2.6],
    [6.0, -1.4],
    [10.4, -2.2],
    [17.4, -2.2],
    [19.6, 0.4],
    [17.8, -2.6],
    [18.8, -5.0],
    [17.4, -2.4],
    [10.4, -2.2],
    [6.0, -2.4],
    [5.6, -5.0],
    [2.4, -6.4],
    [1.6, -9.0],
    [1.6, -19.0]] as Array<Array<Float>>;
const START_X = 1.6;
const START_Y = -20.6;

function spotSheets() as Array<ResourceId> {
    return [
    Rez.Drawables.S000, Rez.Drawables.S001, Rez.Drawables.S002, Rez.Drawables.S003, Rez.Drawables.S004, Rez.Drawables.S005, Rez.Drawables.S006, Rez.Drawables.S007,
    Rez.Drawables.S008, Rez.Drawables.S009, Rez.Drawables.S010, Rez.Drawables.S011, Rez.Drawables.S012, Rez.Drawables.S013, Rez.Drawables.S014, Rez.Drawables.S015,
    Rez.Drawables.S016, Rez.Drawables.S017, Rez.Drawables.S018, Rez.Drawables.S019, Rez.Drawables.S020, Rez.Drawables.S021, Rez.Drawables.S022, Rez.Drawables.S023,
    Rez.Drawables.S024, Rez.Drawables.S025, Rez.Drawables.S026, Rez.Drawables.S027, Rez.Drawables.S028, Rez.Drawables.S029, Rez.Drawables.S030, Rez.Drawables.S031,
    Rez.Drawables.S032, Rez.Drawables.S033, Rez.Drawables.S034, Rez.Drawables.S035, Rez.Drawables.S036, Rez.Drawables.S037, Rez.Drawables.S038, Rez.Drawables.S039,
    Rez.Drawables.S040, Rez.Drawables.S041, Rez.Drawables.S042, Rez.Drawables.S043, Rez.Drawables.S044, Rez.Drawables.S045, Rez.Drawables.S046, Rez.Drawables.S047,
    Rez.Drawables.S048, Rez.Drawables.S049, Rez.Drawables.S050, Rez.Drawables.S051, Rez.Drawables.S052, Rez.Drawables.S053, Rez.Drawables.S054, Rez.Drawables.S055,
    Rez.Drawables.S056, Rez.Drawables.S057, Rez.Drawables.S058, Rez.Drawables.S059, Rez.Drawables.S060, Rez.Drawables.S061, Rez.Drawables.S062, Rez.Drawables.S063,
    Rez.Drawables.S064, Rez.Drawables.S065, Rez.Drawables.S066, Rez.Drawables.S067, Rez.Drawables.S068, Rez.Drawables.S069, Rez.Drawables.S070, Rez.Drawables.S071,
    Rez.Drawables.S072, Rez.Drawables.S073, Rez.Drawables.S074, Rez.Drawables.S075, Rez.Drawables.S076, Rez.Drawables.S077, Rez.Drawables.S078, Rez.Drawables.S079,
    Rez.Drawables.S080, Rez.Drawables.S081, Rez.Drawables.S082, Rez.Drawables.S083, Rez.Drawables.S084, Rez.Drawables.S085, Rez.Drawables.S086, Rez.Drawables.S087,
    Rez.Drawables.S088, Rez.Drawables.S089, Rez.Drawables.S090, Rez.Drawables.S091, Rez.Drawables.S092, Rez.Drawables.S093, Rez.Drawables.S094, Rez.Drawables.S095,
    Rez.Drawables.S096, Rez.Drawables.S097, Rez.Drawables.S098, Rez.Drawables.S099, Rez.Drawables.S100, Rez.Drawables.S101, Rez.Drawables.S102, Rez.Drawables.S103,
    Rez.Drawables.S104, Rez.Drawables.S105, Rez.Drawables.S106, Rez.Drawables.S107, Rez.Drawables.S108, Rez.Drawables.S109, Rez.Drawables.S110, Rez.Drawables.S111,
    Rez.Drawables.S112, Rez.Drawables.S113, Rez.Drawables.S114, Rez.Drawables.S115, Rez.Drawables.S116, Rez.Drawables.S117, Rez.Drawables.S118, Rez.Drawables.S119,
    Rez.Drawables.S120, Rez.Drawables.S121, Rez.Drawables.S122, Rez.Drawables.S123, Rez.Drawables.S124, Rez.Drawables.S125, Rez.Drawables.S126, Rez.Drawables.S127,
    Rez.Drawables.S128, Rez.Drawables.S129, Rez.Drawables.S130, Rez.Drawables.S131, Rez.Drawables.S132, Rez.Drawables.S133, Rez.Drawables.S134, Rez.Drawables.S135,
    Rez.Drawables.S136, Rez.Drawables.S137, Rez.Drawables.S138, Rez.Drawables.S139, Rez.Drawables.S140, Rez.Drawables.S141, Rez.Drawables.S142, Rez.Drawables.S143,
    Rez.Drawables.S144, Rez.Drawables.S145, Rez.Drawables.S146, Rez.Drawables.S147, Rez.Drawables.S148, Rez.Drawables.S149, Rez.Drawables.S150, Rez.Drawables.S151,
    Rez.Drawables.S152, Rez.Drawables.S153, Rez.Drawables.S154, Rez.Drawables.S155, Rez.Drawables.S156, Rez.Drawables.S157, Rez.Drawables.S158, Rez.Drawables.S159,
    Rez.Drawables.S160, Rez.Drawables.S161, Rez.Drawables.S162, Rez.Drawables.S163, Rez.Drawables.S164, Rez.Drawables.S165, Rez.Drawables.S166, Rez.Drawables.S167,
    Rez.Drawables.S168, Rez.Drawables.S169, Rez.Drawables.S170, Rez.Drawables.S171, Rez.Drawables.S172, Rez.Drawables.S173, Rez.Drawables.S174, Rez.Drawables.S175,
    Rez.Drawables.S176, Rez.Drawables.S177, Rez.Drawables.S178, Rez.Drawables.S179, Rez.Drawables.S180, Rez.Drawables.S181, Rez.Drawables.S182, Rez.Drawables.S183,
    Rez.Drawables.S184, Rez.Drawables.S185, Rez.Drawables.S186, Rez.Drawables.S187, Rez.Drawables.S188, Rez.Drawables.S189, Rez.Drawables.S190, Rez.Drawables.S191,
    Rez.Drawables.S192, Rez.Drawables.S193, Rez.Drawables.S194, Rez.Drawables.S195, Rez.Drawables.S196, Rez.Drawables.S197, Rez.Drawables.S198, Rez.Drawables.S199,
    Rez.Drawables.S200, Rez.Drawables.S201, Rez.Drawables.S202, Rez.Drawables.S203, Rez.Drawables.S204, Rez.Drawables.S205, Rez.Drawables.S206, Rez.Drawables.S207,
    Rez.Drawables.S208, Rez.Drawables.S209, Rez.Drawables.S210, Rez.Drawables.S211, Rez.Drawables.S212, Rez.Drawables.S213, Rez.Drawables.S214, Rez.Drawables.S215,
    Rez.Drawables.S216, Rez.Drawables.S217, Rez.Drawables.S218, Rez.Drawables.S219, Rez.Drawables.S220, Rez.Drawables.S221, Rez.Drawables.S222, Rez.Drawables.S223,
    Rez.Drawables.S224, Rez.Drawables.S225, Rez.Drawables.S226, Rez.Drawables.S227, Rez.Drawables.S228, Rez.Drawables.S229, Rez.Drawables.S230, Rez.Drawables.S231,
    Rez.Drawables.S232, Rez.Drawables.S233, Rez.Drawables.S234, Rez.Drawables.S235, Rez.Drawables.S236, Rez.Drawables.S237, Rez.Drawables.S238, Rez.Drawables.S239,
    Rez.Drawables.S240, Rez.Drawables.S241, Rez.Drawables.S242, Rez.Drawables.S243, Rez.Drawables.S244, Rez.Drawables.S245, Rez.Drawables.S246, Rez.Drawables.S247,
    Rez.Drawables.S248, Rez.Drawables.S249, Rez.Drawables.S250, Rez.Drawables.S251, Rez.Drawables.S252, Rez.Drawables.S253, Rez.Drawables.S254, Rez.Drawables.S255,
    Rez.Drawables.S256, Rez.Drawables.S257, Rez.Drawables.S258, Rez.Drawables.S259, Rez.Drawables.S260, Rez.Drawables.S261, Rez.Drawables.S262
    ] as Array<ResourceId>;
}

function spotBooks() as Array<ResourceId> {
    return [
    Rez.JsonData.B000, Rez.JsonData.B001, Rez.JsonData.B002, Rez.JsonData.B003, Rez.JsonData.B004, Rez.JsonData.B005, Rez.JsonData.B006, Rez.JsonData.B007,
    Rez.JsonData.B008, Rez.JsonData.B009, Rez.JsonData.B010, Rez.JsonData.B011, Rez.JsonData.B012, Rez.JsonData.B013, Rez.JsonData.B014, Rez.JsonData.B015,
    Rez.JsonData.B016, Rez.JsonData.B017, Rez.JsonData.B018, Rez.JsonData.B019, Rez.JsonData.B020, Rez.JsonData.B021, Rez.JsonData.B022, Rez.JsonData.B023,
    Rez.JsonData.B024, Rez.JsonData.B025, Rez.JsonData.B026, Rez.JsonData.B027, Rez.JsonData.B028, Rez.JsonData.B029, Rez.JsonData.B030, Rez.JsonData.B031,
    Rez.JsonData.B032, Rez.JsonData.B033, Rez.JsonData.B034, Rez.JsonData.B035, Rez.JsonData.B036, Rez.JsonData.B037, Rez.JsonData.B038, Rez.JsonData.B039,
    Rez.JsonData.B040, Rez.JsonData.B041, Rez.JsonData.B042, Rez.JsonData.B043, Rez.JsonData.B044, Rez.JsonData.B045, Rez.JsonData.B046, Rez.JsonData.B047,
    Rez.JsonData.B048, Rez.JsonData.B049, Rez.JsonData.B050, Rez.JsonData.B051, Rez.JsonData.B052, Rez.JsonData.B053, Rez.JsonData.B054, Rez.JsonData.B055,
    Rez.JsonData.B056, Rez.JsonData.B057, Rez.JsonData.B058, Rez.JsonData.B059, Rez.JsonData.B060, Rez.JsonData.B061, Rez.JsonData.B062, Rez.JsonData.B063,
    Rez.JsonData.B064, Rez.JsonData.B065, Rez.JsonData.B066, Rez.JsonData.B067, Rez.JsonData.B068, Rez.JsonData.B069, Rez.JsonData.B070, Rez.JsonData.B071,
    Rez.JsonData.B072, Rez.JsonData.B073, Rez.JsonData.B074, Rez.JsonData.B075, Rez.JsonData.B076, Rez.JsonData.B077, Rez.JsonData.B078, Rez.JsonData.B079,
    Rez.JsonData.B080, Rez.JsonData.B081, Rez.JsonData.B082, Rez.JsonData.B083, Rez.JsonData.B084, Rez.JsonData.B085, Rez.JsonData.B086, Rez.JsonData.B087,
    Rez.JsonData.B088, Rez.JsonData.B089, Rez.JsonData.B090, Rez.JsonData.B091, Rez.JsonData.B092, Rez.JsonData.B093, Rez.JsonData.B094, Rez.JsonData.B095,
    Rez.JsonData.B096, Rez.JsonData.B097, Rez.JsonData.B098, Rez.JsonData.B099, Rez.JsonData.B100, Rez.JsonData.B101, Rez.JsonData.B102, Rez.JsonData.B103,
    Rez.JsonData.B104, Rez.JsonData.B105, Rez.JsonData.B106, Rez.JsonData.B107, Rez.JsonData.B108, Rez.JsonData.B109, Rez.JsonData.B110, Rez.JsonData.B111,
    Rez.JsonData.B112, Rez.JsonData.B113, Rez.JsonData.B114, Rez.JsonData.B115, Rez.JsonData.B116, Rez.JsonData.B117, Rez.JsonData.B118, Rez.JsonData.B119,
    Rez.JsonData.B120, Rez.JsonData.B121, Rez.JsonData.B122, Rez.JsonData.B123, Rez.JsonData.B124, Rez.JsonData.B125, Rez.JsonData.B126, Rez.JsonData.B127,
    Rez.JsonData.B128, Rez.JsonData.B129, Rez.JsonData.B130, Rez.JsonData.B131, Rez.JsonData.B132, Rez.JsonData.B133, Rez.JsonData.B134, Rez.JsonData.B135,
    Rez.JsonData.B136, Rez.JsonData.B137, Rez.JsonData.B138, Rez.JsonData.B139, Rez.JsonData.B140, Rez.JsonData.B141, Rez.JsonData.B142, Rez.JsonData.B143,
    Rez.JsonData.B144, Rez.JsonData.B145, Rez.JsonData.B146, Rez.JsonData.B147, Rez.JsonData.B148, Rez.JsonData.B149, Rez.JsonData.B150, Rez.JsonData.B151,
    Rez.JsonData.B152, Rez.JsonData.B153, Rez.JsonData.B154, Rez.JsonData.B155, Rez.JsonData.B156, Rez.JsonData.B157, Rez.JsonData.B158, Rez.JsonData.B159,
    Rez.JsonData.B160, Rez.JsonData.B161, Rez.JsonData.B162, Rez.JsonData.B163, Rez.JsonData.B164, Rez.JsonData.B165, Rez.JsonData.B166, Rez.JsonData.B167,
    Rez.JsonData.B168, Rez.JsonData.B169, Rez.JsonData.B170, Rez.JsonData.B171, Rez.JsonData.B172, Rez.JsonData.B173, Rez.JsonData.B174, Rez.JsonData.B175,
    Rez.JsonData.B176, Rez.JsonData.B177, Rez.JsonData.B178, Rez.JsonData.B179, Rez.JsonData.B180, Rez.JsonData.B181, Rez.JsonData.B182, Rez.JsonData.B183,
    Rez.JsonData.B184, Rez.JsonData.B185, Rez.JsonData.B186, Rez.JsonData.B187, Rez.JsonData.B188, Rez.JsonData.B189, Rez.JsonData.B190, Rez.JsonData.B191,
    Rez.JsonData.B192, Rez.JsonData.B193, Rez.JsonData.B194, Rez.JsonData.B195, Rez.JsonData.B196, Rez.JsonData.B197, Rez.JsonData.B198, Rez.JsonData.B199,
    Rez.JsonData.B200, Rez.JsonData.B201, Rez.JsonData.B202, Rez.JsonData.B203, Rez.JsonData.B204, Rez.JsonData.B205, Rez.JsonData.B206, Rez.JsonData.B207,
    Rez.JsonData.B208, Rez.JsonData.B209, Rez.JsonData.B210, Rez.JsonData.B211, Rez.JsonData.B212, Rez.JsonData.B213, Rez.JsonData.B214, Rez.JsonData.B215,
    Rez.JsonData.B216, Rez.JsonData.B217, Rez.JsonData.B218, Rez.JsonData.B219, Rez.JsonData.B220, Rez.JsonData.B221, Rez.JsonData.B222, Rez.JsonData.B223,
    Rez.JsonData.B224, Rez.JsonData.B225, Rez.JsonData.B226, Rez.JsonData.B227, Rez.JsonData.B228, Rez.JsonData.B229, Rez.JsonData.B230, Rez.JsonData.B231,
    Rez.JsonData.B232, Rez.JsonData.B233, Rez.JsonData.B234, Rez.JsonData.B235, Rez.JsonData.B236, Rez.JsonData.B237, Rez.JsonData.B238, Rez.JsonData.B239,
    Rez.JsonData.B240, Rez.JsonData.B241, Rez.JsonData.B242, Rez.JsonData.B243, Rez.JsonData.B244, Rez.JsonData.B245, Rez.JsonData.B246, Rez.JsonData.B247,
    Rez.JsonData.B248, Rez.JsonData.B249, Rez.JsonData.B250, Rez.JsonData.B251, Rez.JsonData.B252, Rez.JsonData.B253, Rez.JsonData.B254, Rez.JsonData.B255,
    Rez.JsonData.B256, Rez.JsonData.B257, Rez.JsonData.B258, Rez.JsonData.B259, Rez.JsonData.B260, Rez.JsonData.B261, Rez.JsonData.B262
    ] as Array<ResourceId>;
}
