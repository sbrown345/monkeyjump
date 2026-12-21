// Written by art/bake.py.
import Toybox.Lang;

const VIEW_SIDE = 240;
const COLOUR_SIDE = 60;
const TILE_WIDE = 12;
const TILE_HIGH = 12;
const PER_CHUNK = 8;
const SHEET_COLUMNS = 4;
const SPRITE_COLUMNS = 8;
const YAWS = 36;
const HOURS = 64;
const NODE_NAMES = ["MEADOW", "VILLAGE", "RIVERSIDE", "NORTHBANK", "CAVE", "PLATEAU", "BEACON"];
const EDGE_FROM = 0;
const EDGE_TO = 1;
const EDGE_LEAVE = 2;
const EDGE_ARRIVE = 3;
const EDGE_FIRST = 4;
const EDGE_COUNT = 5;
const EDGE_FLIES = 6;
const EDGE_BACK = 7;
const EDGES = [
    [0, 1, 8, 3, 252, 63, 0, 1],
    [1, 0, 21, 26, 315, 63, 0, 0],
    [0, 2, 33, 0, 378, 48, 0, 3],
    [2, 0, 18, 15, 426, 48, 0, 2],
    [1, 2, 31, 26, 474, 71, 0, 5],
    [2, 1, 8, 13, 545, 71, 0, 4],
    [2, 3, 0, 0, 616, 40, 0, 7],
    [3, 2, 18, 18, 656, 40, 0, 6],
    [3, 4, 33, 31, 696, 48, 0, 9],
    [4, 3, 13, 15, 744, 48, 0, 8],
    [4, 5, 5, 9, 792, 50, 0, 11],
    [5, 4, 27, 23, 842, 50, 0, 10],
    [5, 6, 9, 11, 892, 47, 0, 13],
    [6, 5, 29, 27, 939, 47, 0, 12],
    [6, 0, 20, 31, 986, 177, 1, -1],
    [0, 6, 4, 29, 1163, 87, 1, -1],
    [1, 5, 35, 0, 1250, 62, 1, -1]
] as Array<Array<Number>>;
const STAR_EDGE = 0;
const STAR_AT = 1;
const STAR_BACK_EDGE = 2;
const STAR_HIGH = 3;
const STAR_LANE = 4;
const LANE_UNITS = 100.0;
const STARS = [
    [0, 18, 1, 0, 0],
    [0, 33, 1, 1, 0],
    [0, 48, 1, 0, 0],
    [2, 13, 3, 0, 0],
    [2, 25, 3, 1, 0],
    [2, 36, 3, 0, 0],
    [4, 20, 5, 0, 0],
    [4, 37, 5, 1, 0],
    [4, 54, 5, 0, 0],
    [6, 11, 7, 0, 0],
    [6, 21, 7, 1, 0],
    [6, 30, 7, 0, 0],
    [8, 13, 9, 0, 0],
    [8, 25, 9, 1, 0],
    [8, 36, 9, 0, 0],
    [10, 14, 11, 0, 0],
    [10, 26, 11, 1, 0],
    [10, 38, 11, 0, 0],
    [12, 13, 13, 0, 0],
    [12, 24, 13, 1, 0],
    [12, 36, 13, 0, 0],
    [14, 16, -1, 0, 99],
    [14, 27, -1, 0, -19],
    [14, 38, -1, 0, -87],
    [14, 49, -1, 0, 75],
    [14, 60, -1, 0, 38],
    [14, 71, -1, 0, -100],
    [14, 82, -1, 0, 26],
    [14, 93, -1, 0, 83],
    [14, 104, -1, 0, -80],
    [14, 115, -1, 0, -31],
    [14, 126, -1, 0, 100],
    [14, 137, -1, 0, -34],
    [14, 148, -1, 0, -78],
    [14, 159, -1, 0, 84],
    [14, 170, -1, 0, 24],
    [15, 16, -1, 0, 65],
    [15, 27, -1, 0, -93],
    [15, 38, -1, 0, -5],
    [15, 49, -1, 0, 96],
    [15, 60, -1, 0, -57],
    [15, 71, -1, 0, -59],
    [16, 16, -1, 0, -29],
    [16, 27, -1, 0, -81],
    [16, 38, -1, 0, 81],
    [16, 49, -1, 0, 29]
] as Array<Array<Number>>;
const PALETTE_CYCLES = [[160, 12], [172, 12], [187, 8], [195, 6]] as Array<Array<Number>>;

function pictureSheets() as Array<ResourceId> {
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
    Rez.Drawables.P160, Rez.Drawables.P161, Rez.Drawables.P162, Rez.Drawables.P163
    ] as Array<ResourceId>;
}

function pictureBooks() as Array<ResourceId> {
    return [
    Rez.JsonData.T000, Rez.JsonData.T001, Rez.JsonData.T002, Rez.JsonData.T003, Rez.JsonData.T004, Rez.JsonData.T005, Rez.JsonData.T006, Rez.JsonData.T007,
    Rez.JsonData.T008, Rez.JsonData.T009, Rez.JsonData.T010, Rez.JsonData.T011, Rez.JsonData.T012, Rez.JsonData.T013, Rez.JsonData.T014, Rez.JsonData.T015,
    Rez.JsonData.T016, Rez.JsonData.T017, Rez.JsonData.T018, Rez.JsonData.T019, Rez.JsonData.T020, Rez.JsonData.T021, Rez.JsonData.T022, Rez.JsonData.T023,
    Rez.JsonData.T024, Rez.JsonData.T025, Rez.JsonData.T026, Rez.JsonData.T027, Rez.JsonData.T028, Rez.JsonData.T029, Rez.JsonData.T030, Rez.JsonData.T031,
    Rez.JsonData.T032, Rez.JsonData.T033, Rez.JsonData.T034, Rez.JsonData.T035, Rez.JsonData.T036, Rez.JsonData.T037, Rez.JsonData.T038, Rez.JsonData.T039,
    Rez.JsonData.T040, Rez.JsonData.T041, Rez.JsonData.T042, Rez.JsonData.T043, Rez.JsonData.T044, Rez.JsonData.T045, Rez.JsonData.T046, Rez.JsonData.T047,
    Rez.JsonData.T048, Rez.JsonData.T049, Rez.JsonData.T050, Rez.JsonData.T051, Rez.JsonData.T052, Rez.JsonData.T053, Rez.JsonData.T054, Rez.JsonData.T055,
    Rez.JsonData.T056, Rez.JsonData.T057, Rez.JsonData.T058, Rez.JsonData.T059, Rez.JsonData.T060, Rez.JsonData.T061, Rez.JsonData.T062, Rez.JsonData.T063,
    Rez.JsonData.T064, Rez.JsonData.T065, Rez.JsonData.T066, Rez.JsonData.T067, Rez.JsonData.T068, Rez.JsonData.T069, Rez.JsonData.T070, Rez.JsonData.T071,
    Rez.JsonData.T072, Rez.JsonData.T073, Rez.JsonData.T074, Rez.JsonData.T075, Rez.JsonData.T076, Rez.JsonData.T077, Rez.JsonData.T078, Rez.JsonData.T079,
    Rez.JsonData.T080, Rez.JsonData.T081, Rez.JsonData.T082, Rez.JsonData.T083, Rez.JsonData.T084, Rez.JsonData.T085, Rez.JsonData.T086, Rez.JsonData.T087,
    Rez.JsonData.T088, Rez.JsonData.T089, Rez.JsonData.T090, Rez.JsonData.T091, Rez.JsonData.T092, Rez.JsonData.T093, Rez.JsonData.T094, Rez.JsonData.T095,
    Rez.JsonData.T096, Rez.JsonData.T097, Rez.JsonData.T098, Rez.JsonData.T099, Rez.JsonData.T100, Rez.JsonData.T101, Rez.JsonData.T102, Rez.JsonData.T103,
    Rez.JsonData.T104, Rez.JsonData.T105, Rez.JsonData.T106, Rez.JsonData.T107, Rez.JsonData.T108, Rez.JsonData.T109, Rez.JsonData.T110, Rez.JsonData.T111,
    Rez.JsonData.T112, Rez.JsonData.T113, Rez.JsonData.T114, Rez.JsonData.T115, Rez.JsonData.T116, Rez.JsonData.T117, Rez.JsonData.T118, Rez.JsonData.T119,
    Rez.JsonData.T120, Rez.JsonData.T121, Rez.JsonData.T122, Rez.JsonData.T123, Rez.JsonData.T124, Rez.JsonData.T125, Rez.JsonData.T126, Rez.JsonData.T127,
    Rez.JsonData.T128, Rez.JsonData.T129, Rez.JsonData.T130, Rez.JsonData.T131, Rez.JsonData.T132, Rez.JsonData.T133, Rez.JsonData.T134, Rez.JsonData.T135,
    Rez.JsonData.T136, Rez.JsonData.T137, Rez.JsonData.T138, Rez.JsonData.T139, Rez.JsonData.T140, Rez.JsonData.T141, Rez.JsonData.T142, Rez.JsonData.T143,
    Rez.JsonData.T144, Rez.JsonData.T145, Rez.JsonData.T146, Rez.JsonData.T147, Rez.JsonData.T148, Rez.JsonData.T149, Rez.JsonData.T150, Rez.JsonData.T151,
    Rez.JsonData.T152, Rez.JsonData.T153, Rez.JsonData.T154, Rez.JsonData.T155, Rez.JsonData.T156, Rez.JsonData.T157, Rez.JsonData.T158, Rez.JsonData.T159,
    Rez.JsonData.T160, Rez.JsonData.T161, Rez.JsonData.T162, Rez.JsonData.T163
    ] as Array<ResourceId>;
}
