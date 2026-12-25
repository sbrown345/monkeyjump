// Written by art/bake.py.
import Toybox.Lang;

const EYE = 0.62;
const BACK = 0.35;
const PHASES = 10;
// The parts of a floor's walls. The stairs come after them.
const PARTS = 6;
const DOOR_PART = 4;
const GATE_PART = 5;
const STAIRS_PART = 6;
const SHEET_WIDE = [64, 32] as Array<Number>;
const SHEET_TALL = [88, 32] as Array<Number>;
const SLIM = 32;
// By floor, the parts that Kit keeps halves of.
const HALVED = [[0, 1, 2, 3], [0, 1, 2], [0, 1, 2]] as Array<Array<Number> >;
const FINE_WIDE = 96;
const FINE_TALL = 128;
const PLATE_WIDE = 160;
const PLATE_TALL = 208;
const GROUND_WIDE = 224;
const GROUND_TALL = 118;
const COARSE_WIDE = 128;
const COARSE_TALL = 68;
const GROUND_POSES = 19;
const STEP = 0.14;
const MOST = 10;
const LEVELS = 3;
const LEVEL_WIDE = 13;
const LEVEL_HIGH = 13;
const SECTORS = 8;
const REACH = 6.0;
// For each floor, how high its walls are, and the colours of the lantern on them and of what its grates let in.
const FLOOR_HIGH = [1.3, 1.3, 1.7] as Array<Float>;
const LANTERNS = [[330.0, 232.0, 138.0], [322.0, 250.0, 172.0], [292.0, 256.0, 206.0]] as Array<Array<Float> >;
const GRATE_LIGHTS = [[70, 110, 180], [80, 115, 150], [120, 60, 170]] as Array<Array<Number> >;
// By floor, the kinds of creature that walk on it or stand there as a figure.
const LIVES_ON = [[0], [0], [0, 1]] as Array<Array<Number> >;
// The lantern's light from 0 to 1, by the square of the distance, 8 steps to one.
const FALLOFF_FINE = 8;
const FALLOFF_STEPS = 289;
const FALLOFF = [0.983, 0.951, 0.92, 0.892, 0.865, 0.84, 0.816, 0.794, 0.773, 0.752, 0.733, 0.715, 0.698, 0.681, 0.666, 0.651, 0.636, 0.623, 0.61, 0.597, 0.585, 0.573, 0.562, 0.551, 0.541, 0.531, 0.521, 0.512, 0.503, 0.495, 0.486, 0.478, 0.471, 0.463, 0.456, 0.449, 0.442, 0.435, 0.429, 0.422, 0.416, 0.41, 0.405, 0.399, 0.394, 0.388, 0.383, 0.378, 0.373, 0.368, 0.364, 0.359, 0.355, 0.351, 0.346, 0.342, 0.338, 0.334, 0.331, 0.327, 0.323, 0.32, 0.316, 0.313, 0.309, 0.306, 0.303, 0.3, 0.297, 0.294, 0.291, 0.288, 0.285, 0.282, 0.279, 0.277, 0.274, 0.271, 0.269, 0.266, 0.264, 0.262, 0.259, 0.257, 0.255, 0.252, 0.25, 0.248, 0.246, 0.244, 0.242, 0.24, 0.238, 0.236, 0.234, 0.232, 0.23, 0.229, 0.227, 0.225, 0.223, 0.222, 0.22, 0.218, 0.217, 0.215, 0.213, 0.212, 0.21, 0.209, 0.207, 0.206, 0.204, 0.203, 0.201, 0.2, 0.199, 0.197, 0.196, 0.195, 0.193, 0.192, 0.191, 0.19, 0.188, 0.187, 0.186, 0.185, 0.183, 0.18, 0.178, 0.175, 0.173, 0.17, 0.168, 0.166, 0.163, 0.161, 0.159, 0.156, 0.154, 0.152, 0.15, 0.148, 0.146, 0.144, 0.142, 0.14, 0.138, 0.136, 0.134, 0.132, 0.13, 0.128, 0.126, 0.125, 0.123, 0.121, 0.119, 0.118, 0.116, 0.114, 0.113, 0.111, 0.109, 0.108, 0.106, 0.105, 0.103, 0.102, 0.1, 0.099, 0.097, 0.096, 0.094, 0.093, 0.092, 0.09, 0.089, 0.088, 0.086, 0.085, 0.084, 0.082, 0.081, 0.08, 0.079, 0.077, 0.076, 0.075, 0.074, 0.073, 0.071, 0.07, 0.069, 0.068, 0.067, 0.066, 0.065, 0.064, 0.063, 0.062, 0.06, 0.059, 0.058, 0.057, 0.056, 0.055, 0.054, 0.053, 0.053, 0.052, 0.051, 0.05, 0.049, 0.048, 0.047, 0.046, 0.045, 0.044, 0.043, 0.043, 0.042, 0.041, 0.04, 0.039, 0.038, 0.038, 0.037, 0.036, 0.035, 0.034, 0.034, 0.033, 0.032, 0.031, 0.031, 0.03, 0.029, 0.028, 0.028, 0.027, 0.026, 0.026, 0.025, 0.024, 0.024, 0.023, 0.022, 0.022, 0.021, 0.02, 0.02, 0.019, 0.018, 0.018, 0.017, 0.016, 0.016, 0.015, 0.015, 0.014, 0.013, 0.013, 0.012, 0.012, 0.011, 0.011, 0.01, 0.009, 0.009, 0.008, 0.008, 0.007, 0.007, 0.006, 0.006, 0.005, 0.005, 0.004, 0.004, 0.003, 0.003, 0.002, 0.002, 0.001, 0.001, 0.0, 0.0] as Array<Float>;
// For each slant, how much of the near edge's light its picture shows at the far edge.
const FAR_EDGE = [0.706, 0.692, 0.675, 0.657, 0.638, 0.619, 0.606, 0.609, 0.637, 0.637, 1.0, 0.637, 0.637, 0.609, 0.606, 0.619, 0.638, 0.657, 0.675, 0.692, 0.706] as Array<Float>;
// The stairs have a picture for each tenth of a square on the way to them, and for each pose of a turn in front of them.
const STAIR_STEPS = 20;
const STAIR_NEAREST = 0.85;
// By floor, then picture: its x, y, width and height in its sheet, its place on the screen, and how much larger it is there.
const STAIR_BOXES = [
    [[0, 0, 129, 167, 95, 46, 2.14], [130, 0, 103, 133, 110, 66, 2.4], [234, 0, 93, 121, 122, 82, 2.4], [328, 0, 85, 110, 131, 95, 2.4], [414, 0, 78, 102, 139, 106, 2.4], [0, 168, 73, 94, 146, 115, 2.4], [74, 168, 68, 88, 152, 123, 2.4], [143, 168, 63, 82, 157, 130, 2.4], [207, 168, 60, 77, 162, 136, 2.4], [268, 168, 56, 73, 166, 142, 2.4], [325, 168, 79, 103, 170, 147, 1.6], [405, 168, 58, 75, 173, 151, 2.1], [0, 272, 55, 71, 176, 155, 2.1], [56, 272, 52, 68, 178, 159, 2.1], [109, 272, 50, 65, 181, 162, 2.1], [160, 272, 48, 62, 183, 165, 2.1], [209, 272, 46, 60, 185, 168, 2.1], [256, 272, 44, 57, 187, 170, 2.1], [301, 272, 42, 55, 189, 173, 2.1], [344, 272, 41, 53, 190, 175, 2.1], [0, 0, 71, 99, 58, 26, 4.0], [72, 0, 74, 113, 14, 0, 4.0], [147, 0, 71, 117, 0, 0, 4.0], [219, 0, 65, 117, 0, 0, 4.0], [285, 0, 59, 117, 0, 0, 4.0], [345, 0, 53, 117, -1, 0, 4.0], [399, 0, 46, 117, 0, 0, 4.0], [446, 0, 40, 117, -1, 0, 4.0], [0, 118, 32, 117, 0, 0, 4.0], [33, 118, 24, 117, 0, 0, 4.0], [0, 0, 71, 99, 127, 26, 4.0], [72, 0, 74, 113, 156, 0, 4.0], [147, 0, 71, 117, 183, 0, 4.0], [219, 0, 65, 117, 208, 0, 4.0], [285, 0, 59, 117, 232, 0, 4.0], [345, 0, 53, 117, 257, 0, 4.0], [399, 0, 46, 117, 282, 0, 4.0], [446, 0, 40, 117, 309, 0, 4.0], [0, 118, 32, 117, 338, 0, 4.0], [33, 118, 24, 117, 370, 0, 4.0]],
    [[0, 0, 129, 167, 95, 46, 2.14], [130, 0, 103, 133, 110, 66, 2.4], [234, 0, 93, 121, 122, 82, 2.4], [328, 0, 85, 110, 131, 95, 2.4], [414, 0, 78, 102, 139, 106, 2.4], [0, 168, 73, 94, 146, 115, 2.4], [74, 168, 68, 88, 152, 123, 2.4], [143, 168, 63, 82, 157, 130, 2.4], [207, 168, 60, 77, 162, 136, 2.4], [268, 168, 56, 73, 166, 142, 2.4], [325, 168, 79, 103, 170, 147, 1.6], [405, 168, 58, 75, 173, 151, 2.1], [0, 272, 55, 71, 176, 155, 2.1], [56, 272, 52, 68, 178, 159, 2.1], [109, 272, 50, 65, 181, 162, 2.1], [160, 272, 48, 62, 183, 165, 2.1], [209, 272, 46, 60, 185, 168, 2.1], [256, 272, 44, 57, 187, 170, 2.1], [301, 272, 42, 55, 189, 173, 2.1], [344, 272, 41, 53, 190, 175, 2.1], [0, 0, 71, 99, 58, 26, 4.0], [72, 0, 74, 113, 14, 0, 4.0], [147, 0, 71, 117, 0, 0, 4.0], [219, 0, 65, 117, 0, 0, 4.0], [285, 0, 59, 117, 0, 0, 4.0], [345, 0, 53, 117, -1, 0, 4.0], [399, 0, 46, 117, 0, 0, 4.0], [446, 0, 40, 117, -1, 0, 4.0], [0, 118, 32, 117, 0, 0, 4.0], [33, 118, 24, 117, 0, 0, 4.0], [0, 0, 71, 99, 127, 26, 4.0], [72, 0, 74, 113, 156, 0, 4.0], [147, 0, 71, 117, 183, 0, 4.0], [219, 0, 65, 117, 208, 0, 4.0], [285, 0, 59, 117, 232, 0, 4.0], [345, 0, 53, 117, 257, 0, 4.0], [399, 0, 46, 117, 282, 0, 4.0], [446, 0, 40, 117, 309, 0, 4.0], [0, 118, 32, 117, 338, 0, 4.0], [33, 118, 24, 117, 370, 0, 4.0]],
    [[0, 0, 129, 189, 95, 0, 2.14], [130, 0, 103, 161, 110, 0, 2.4], [234, 0, 93, 155, 122, 0, 2.4], [328, 0, 85, 144, 131, 14, 2.4], [414, 0, 78, 133, 139, 31, 2.4], [0, 190, 73, 123, 146, 46, 2.4], [74, 190, 68, 115, 152, 59, 2.4], [143, 190, 63, 107, 157, 70, 2.4], [207, 190, 60, 101, 162, 80, 2.4], [268, 190, 56, 95, 166, 89, 2.4], [325, 190, 79, 135, 170, 96, 1.6], [405, 190, 58, 98, 173, 103, 2.1], [0, 326, 55, 93, 176, 110, 2.1], [56, 326, 52, 89, 178, 115, 2.1], [109, 326, 50, 84, 181, 121, 2.1], [160, 326, 48, 81, 183, 125, 2.1], [209, 326, 46, 78, 185, 130, 2.1], [256, 326, 44, 75, 187, 134, 2.1], [301, 326, 42, 72, 189, 138, 2.1], [344, 326, 41, 69, 190, 141, 2.1], [0, 0, 71, 106, 58, 0, 4.0], [72, 0, 74, 113, 14, 0, 4.0], [147, 0, 71, 117, 0, 0, 4.0], [219, 0, 65, 117, 0, 0, 4.0], [285, 0, 59, 117, 0, 0, 4.0], [345, 0, 53, 117, -1, 0, 4.0], [399, 0, 46, 117, 0, 0, 4.0], [446, 0, 40, 117, -1, 0, 4.0], [0, 118, 32, 117, 0, 0, 4.0], [33, 118, 24, 117, 0, 0, 4.0], [0, 0, 71, 106, 127, 0, 4.0], [72, 0, 74, 113, 156, 0, 4.0], [147, 0, 71, 117, 183, 0, 4.0], [219, 0, 65, 117, 208, 0, 4.0], [285, 0, 59, 117, 232, 0, 4.0], [345, 0, 53, 117, 257, 0, 4.0], [399, 0, 46, 117, 282, 0, 4.0], [446, 0, 40, 117, 309, 0, 4.0], [0, 118, 32, 117, 338, 0, 4.0], [33, 118, 24, 117, 370, 0, 4.0]]
] as Array<Array<Array<Numeric> > >;
// For each kind of thing that stands on a floor: its first picture among the floor's, how many it has, and how many a whole turn takes.
const STANDS = [[[0, 1, 1], [1, 1, 1]], [[0, 4, 4], [4, 4, 8], [8, 2, 4]], [[0, 1, 1], [1, 4, 8], [5, 4, 4]]] as Array<Array<Array<Number> > >;
// By floor, then picture: its height and that of its foot above the floor, in squares, and where its middle is.
const STAND_PLACES = [[[1.503, -0.097, 0.5], [0.687, -0.163, 0.502]], [[1.04, -0.1, 0.478], [1.117, -0.117, 0.54], [1.06, -0.097, 0.468], [1.067, -0.123, 0.544], [1.313, -0.133, 0.454], [1.403, -0.133, 0.502], [1.44, -0.133, 0.494], [1.403, -0.133, 0.502], [1.393, -0.08, 0.5], [1.537, -0.08, 0.5]], [[1.96, -0.097, 0.5], [0.713, -0.08, 0.5], [0.82, -0.187, 0.537], [0.803, -0.17, 0.5], [0.82, -0.187, 0.463], [1.457, -0.06, 0.5], [1.477, -0.06, 0.5], [1.473, -0.06, 0.5], [1.477, -0.06, 0.5]]] as Array<Array<Array<Float> > >;
const SPRITE_WIDE = [55, 45, 69, 57, 135, 135] as Array<Number>;
const SPRITE_TALL = [75, 92, 79, 66, 165, 165] as Array<Number>;
// Each picture's height and that of its foot above the floor, in squares.
const SPRITE_HIGH = [0.471, 0.541, 0.53, 0.553, 1.098, 1.098] as Array<Float>;
const SPRITE_FOOT = [0.003, 0.001, -0.013, -0.048, -0.03, -0.03] as Array<Float>;
// Where the thing's middle is, as a part of the picture.
const SPRITE_MIDDLE = [0.5, 0.5, 0.503, 0.5, 0.223, 0.223] as Array<Float>;

const YAWS = 8;
enum { ACT_STAND, ACT_WALK, ACT_CHASE, ACT_SEARCH, ACT_GLARE, ACT_STARE, ACT_LUNGE }
// Everything below has a row for each kind of creature. These two are by act: a cycle's phases, and its cycles in a square.
const PHASES_OF = [[1, 8, 6, 3, 1, 2, 5], [1, 6, 4, 3, 1, 2, 5]] as Array<Array<Number> >;
const CYCLES_OF = [[0, 2, 1, 0, 0, 0, 0], [0, 1, 1, 0, 0, 0, 0]] as Array<Array<Number> >;
// By act, then phase and yaw in one row: the picture, or -1 where the walk's will do.
const LOOKS = [[[0, 1, 2, 3, 4, 5, 6, 7], [8, 16, 20, 28, 32, 36, 40, 48, 9, 16, 21, 28, 32, 36, 41, 48, 10, 17, 22, 29, 33, 37, 42, 49, 11, 17, 23, 29, 33, 37, 43, 49, 12, 18, 24, 30, 34, 38, 44, 50, 13, 18, 25, 30, 34, 38, 45, 50, 14, 19, 26, 31, 35, 39, 46, 51, 15, 16, 27, 28, 32, 36, 47, 48], [52, 58, -1, -1, -1, -1, -1, 61, 53, 58, -1, -1, -1, -1, -1, 61, 54, 59, -1, -1, -1, -1, -1, 62, 55, 59, -1, -1, -1, -1, -1, 62, 56, 60, -1, -1, -1, -1, -1, 63, 57, 58, -1, -1, -1, -1, -1, 61], [64, 67, 68, 71, 72, 73, 74, 77, 65, 67, 69, 71, 72, 73, 75, 77, 66, 67, 70, 71, 72, 73, 76, 77], [78, 79, 80, 81, 82, 83, 84, 85], [86, 86, 86, 86, 86, 86, 86, 86, 87, 87, 87, 87, 87, 87, 87, 87], [88, 88, 88, 88, 88, 88, 88, 88, 89, 89, 89, 89, 89, 89, 89, 89, 90, 90, 90, 90, 90, 90, 90, 90, 91, 91, 91, 91, 91, 91, 91, 91, 92, 92, 92, 92, 92, 92, 92, 92]], [[0, 1, 2, 3, 4, 5, 6, 7], [8, 14, 17, 23, 26, 29, 32, 38, 9, 14, 18, 23, 26, 29, 33, 38, 10, 15, 19, 24, 27, 30, 34, 39, 11, 15, 20, 24, 27, 30, 35, 39, 12, 16, 21, 25, 28, 31, 36, 40, 13, 14, 22, 23, 26, 29, 37, 38], [41, 45, -1, -1, -1, -1, -1, 47, 42, 45, -1, -1, -1, -1, -1, 47, 43, 46, -1, -1, -1, -1, -1, 48, 44, 45, -1, -1, -1, -1, -1, 47], [49, 52, 53, 56, 57, 58, 59, 62, 50, 52, 54, 56, 57, 58, 60, 62, 51, 52, 55, 56, 57, 58, 61, 62], [63, 64, 65, 66, 67, 68, 69, 70], [71, 71, 71, 71, 71, 71, 71, 71, 72, 72, 72, 72, 72, 72, 72, 72], [73, 73, 73, 73, 73, 73, 73, 73, 74, 74, 74, 74, 74, 74, 74, 74, 75, 75, 75, 75, 75, 75, 75, 75, 76, 76, 76, 76, 76, 76, 76, 76, 77, 77, 77, 77, 77, 77, 77, 77]]] as Array<Array<Array<Number> > >;
// By picture: its strip, its left end there, its size, its middle, the floor below its top, and its pixels to a square.
const FRAMES = [[[0, 384, 31, 96, 14.8, 93.4, 78], [1, 311, 40, 94, 16.6, 91.6, 78], [5, 248, 25, 73, 9.4, 71.4, 62], [5, 389, 24, 72, 13.2, 71.0, 62], [6, 210, 24, 71, 11.8, 71.0, 62], [5, 274, 31, 73, 18.4, 72.4, 62], [4, 461, 26, 75, 16.5, 73.8, 62], [0, 416, 31, 96, 14.2, 94.0, 78], [1, 134, 32, 95, 16.0, 89.9, 78], [1, 352, 31, 94, 14.8, 90.5, 78], [1, 384, 36, 94, 16.0, 91.6, 78], [1, 167, 38, 95, 17.2, 93.4, 78], [0, 448, 36, 96, 16.6, 94.0, 78], [1, 421, 32, 94, 16.6, 91.6, 78], [2, 156, 34, 90, 18.4, 89.3, 78], [2, 358, 36, 88, 18.4, 88.1, 78], [2, 110, 45, 91, 17.2, 88.1, 78], [2, 64, 45, 92, 15.4, 89.9, 78], [1, 206, 40, 95, 15.4, 92.2, 78], [2, 238, 41, 89, 16.6, 87.5, 78], [6, 235, 37, 71, 14.1, 69.1, 62], [6, 273, 34, 71, 12.2, 69.1, 62], [5, 414, 30, 72, 10.8, 69.6, 62], [5, 306, 26, 73, 9.9, 71.0, 62], [5, 108, 24, 74, 9.4, 71.9, 62], [5, 445, 30, 72, 11.3, 70.0, 62], [7, 0, 29, 70, 9.4, 68.1, 62], [7, 30, 32, 70, 10.4, 68.1, 62], [5, 476, 26, 72, 11.8, 68.6, 62], [6, 308, 24, 71, 13.2, 69.1, 62], [6, 0, 26, 72, 13.6, 71.0, 62], [7, 168, 26, 69, 11.3, 67.2, 62], [7, 63, 25, 70, 12.7, 68.1, 62], [7, 89, 27, 70, 14.1, 69.1, 62], [6, 27, 26, 72, 13.6, 71.4, 62], [7, 227, 27, 68, 12.7, 67.2, 62], [7, 255, 33, 68, 19.8, 68.6, 62], [6, 333, 34, 71, 22.6, 70.5, 62], [5, 133, 31, 74, 19.3, 72.8, 62], [7, 289, 31, 68, 17.9, 68.1, 62], [6, 368, 37, 71, 23.5, 69.6, 62], [6, 54, 35, 72, 23.1, 70.5, 62], [5, 165, 32, 74, 21.2, 72.4, 62], [5, 0, 28, 75, 18.4, 73.8, 62], [4, 381, 27, 76, 16.9, 74.3, 62], [6, 90, 31, 72, 18.8, 71.9, 62], [7, 195, 31, 69, 20.2, 69.6, 62], [7, 321, 32, 68, 22.6, 68.1, 62], [1, 454, 34, 94, 19.5, 89.3, 78], [1, 247, 31, 95, 14.2, 92.2, 78], [1, 0, 33, 96, 15.4, 94.6, 78], [2, 280, 35, 89, 20.7, 88.7, 78], [3, 162, 34, 84, 16.6, 76.9, 78], [2, 395, 42, 88, 25.5, 83.4, 78], [3, 309, 42, 83, 25.5, 80.4, 78], [3, 352, 34, 83, 17.8, 76.9, 78], [2, 316, 41, 89, 16.6, 85.7, 78], [3, 197, 41, 84, 16.6, 82.8, 78], [4, 199, 79, 80, 16.6, 75.7, 78], [4, 120, 78, 81, 14.8, 79.2, 78], [3, 0, 82, 88, 17.2, 84.0, 78], [3, 387, 79, 82, 63.3, 76.3, 78], [4, 0, 82, 82, 65.7, 80.4, 78], [3, 83, 78, 87, 63.9, 85.1, 78], [0, 235, 46, 98, 14.8, 94.6, 78], [1, 34, 33, 96, 14.8, 93.4, 78], [2, 191, 46, 90, 31.4, 86.9, 78], [2, 0, 63, 94, 15.4, 91.6, 78], [5, 198, 49, 74, 10.4, 71.9, 62], [5, 333, 55, 73, 10.4, 71.0, 62], [6, 406, 57, 71, 11.8, 68.6, 62], [6, 122, 43, 72, 11.8, 70.0, 62], [6, 464, 24, 71, 12.2, 70.5, 62], [6, 166, 43, 72, 30.6, 71.4, 62], [4, 279, 56, 77, 44.2, 75.2, 62], [5, 29, 53, 75, 43.3, 73.3, 62], [7, 117, 50, 70, 39.1, 68.1, 62], [1, 68, 65, 96, 49.7, 93.4, 78], [0, 202, 32, 99, 14.8, 96.4, 78], [0, 282, 36, 98, 17.2, 95.8, 78], [4, 336, 24, 77, 9.9, 75.7, 62], [4, 409, 25, 76, 13.6, 75.2, 62], [5, 83, 24, 75, 11.8, 74.7, 62], [4, 435, 25, 76, 11.8, 75.2, 62], [4, 361, 19, 77, 8.9, 75.7, 62], [0, 319, 32, 98, 14.8, 95.8, 78], [1, 279, 31, 95, 16.6, 89.9, 78], [0, 352, 31, 98, 14.8, 93.4, 78], [4, 83, 36, 82, 15.2, 77.0, 80], [0, 146, 55, 109, 24.9, 104.3, 80], [0, 0, 75, 131, 40.7, 126.8, 80], [0, 76, 69, 110, 31.6, 104.9, 80], [3, 239, 69, 84, 32.2, 78.2, 80]], [[1, 141, 46, 95, 23.1, 91.6, 78], [0, 297, 43, 96, 25.5, 91.6, 78], [4, 362, 32, 78, 18.8, 72.8, 62], [4, 395, 34, 78, 19.3, 72.8, 62], [4, 430, 38, 78, 18.8, 72.8, 62], [4, 469, 34, 78, 15.1, 72.8, 62], [5, 0, 32, 78, 12.7, 72.8, 62], [0, 341, 43, 96, 17.2, 91.6, 78], [1, 188, 50, 95, 27.2, 92.2, 78], [2, 140, 49, 94, 23.7, 91.1, 78], [2, 190, 46, 94, 19.5, 91.1, 78], [1, 239, 49, 95, 23.1, 92.2, 78], [2, 237, 50, 94, 26.0, 91.1, 78], [2, 288, 46, 94, 25.5, 91.1, 78], [0, 159, 49, 97, 30.2, 92.2, 78], [1, 289, 43, 95, 24.3, 91.1, 78], [1, 333, 44, 95, 26.0, 91.6, 78], [4, 0, 34, 79, 21.2, 73.3, 62], [5, 373, 34, 77, 22.1, 72.4, 62], [6, 393, 34, 76, 21.2, 72.4, 62], [5, 408, 34, 77, 21.2, 73.3, 62], [5, 443, 34, 77, 21.2, 72.8, 62], [5, 33, 35, 78, 21.6, 72.8, 62], [4, 35, 36, 79, 19.3, 73.3, 62], [6, 0, 35, 77, 23.1, 72.4, 62], [5, 69, 40, 78, 22.6, 72.8, 62], [4, 72, 41, 79, 18.4, 73.3, 62], [5, 110, 38, 78, 21.2, 72.4, 62], [5, 149, 42, 78, 20.7, 72.4, 62], [5, 192, 39, 78, 15.5, 73.3, 62], [4, 114, 36, 79, 16.0, 72.8, 62], [5, 232, 35, 78, 15.1, 72.4, 62], [6, 36, 34, 77, 12.7, 73.3, 62], [6, 71, 33, 77, 12.7, 72.8, 62], [5, 268, 35, 78, 12.7, 72.8, 62], [4, 151, 35, 79, 13.2, 73.3, 62], [6, 105, 34, 77, 12.7, 72.4, 62], [6, 428, 33, 76, 12.7, 72.4, 62], [0, 385, 43, 96, 18.4, 92.2, 78], [0, 429, 44, 96, 15.4, 91.6, 78], [1, 378, 48, 95, 19.5, 91.1, 78], [2, 382, 45, 93, 24.3, 89.9, 78], [3, 388, 48, 90, 25.5, 87.5, 78], [2, 428, 45, 93, 21.3, 89.9, 78], [3, 217, 48, 92, 23.1, 88.7, 78], [3, 0, 73, 93, 33.1, 89.3, 78], [3, 266, 67, 92, 30.2, 89.3, 78], [3, 74, 72, 93, 40.8, 89.3, 78], [3, 147, 69, 93, 34.9, 89.3, 78], [1, 427, 46, 95, 26.0, 91.6, 78], [2, 335, 46, 94, 23.1, 91.1, 78], [2, 0, 44, 95, 19.5, 91.6, 78], [2, 45, 46, 95, 25.5, 91.1, 78], [5, 304, 33, 78, 18.8, 72.8, 62], [6, 140, 35, 77, 18.8, 71.9, 62], [6, 176, 33, 77, 18.8, 72.8, 62], [6, 210, 35, 77, 19.3, 71.9, 62], [6, 246, 38, 77, 18.8, 71.9, 62], [6, 285, 35, 77, 15.5, 71.9, 62], [6, 321, 34, 77, 15.1, 72.8, 62], [6, 356, 36, 77, 16.5, 71.9, 62], [5, 338, 34, 78, 14.6, 72.8, 62], [2, 92, 47, 95, 20.7, 91.1, 78], [1, 0, 46, 96, 23.1, 92.8, 78], [0, 209, 43, 97, 25.5, 92.8, 78], [4, 187, 32, 79, 18.8, 73.8, 62], [4, 220, 34, 79, 19.3, 73.8, 62], [4, 255, 38, 79, 18.8, 73.8, 62], [4, 294, 34, 79, 15.1, 73.8, 62], [4, 329, 32, 79, 12.7, 73.8, 62], [0, 253, 43, 97, 17.2, 92.8, 78], [1, 47, 46, 96, 23.1, 93.4, 78], [1, 94, 46, 96, 23.1, 93.4, 78], [3, 437, 47, 90, 23.7, 87.3, 80], [0, 108, 50, 101, 24.9, 98.2, 80], [0, 0, 52, 115, 26.1, 112.2, 80], [0, 53, 54, 103, 27.3, 100.1, 80], [3, 334, 53, 92, 26.7, 89.1, 80]]] as Array<Array<Array<Number or Float> > >;
const FRAME_EYES = [[null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null], [[21.1, 12.0, 25.1, 12.0], [28.8, 12.0, 31.6, 12.3], null, null, null, null, null, [11.0, 12.3, 13.8, 12.0], [25.2, 12.0, 29.2, 12.0], [23.8, 11.7, 27.8, 11.7], [19.7, 11.7, 23.7, 11.7], [21.1, 12.0, 25.1, 12.0], [21.9, 11.7, 25.9, 11.7], [21.3, 11.7, 25.3, 11.7], [33.6, 12.1, 36.3, 12.3], [29.1, 11.8, 31.8, 12.0], [27.9, 12.2, 30.7, 12.4], null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, [12.2, 12.3, 15.0, 12.1], [10.7, 12.4, 13.5, 12.2], [12.0, 12.0, 14.7, 11.8], [22.2, 12.6, 26.4, 12.6], [25.3, 12.3, 29.5, 12.3], [19.2, 12.6, 23.4, 12.6], [19.1, 12.6, 23.2, 12.6], [43.1, 12.3, 45.8, 12.5], [40.1, 12.3, 42.9, 12.5], [28.2, 12.5, 30.9, 12.3], [22.2, 12.5, 25.0, 12.3], [19.4, 12.1, 22.6, 11.9], [21.1, 12.1, 25.1, 12.1], [22.9, 11.9, 26.2, 12.1], [30.6, 12.2, 33.4, 12.4], [23.5, 9.6, 25.3, 9.8], null, null, null, null, null, null, null, [8.1, 9.8, 9.9, 9.6], [12.8, 12.4, 15.6, 12.2], [21.1, 11.8, 25.1, 11.8], [23.5, 11.8, 27.5, 11.8], [17.2, 9.4, 20.4, 9.4], [17.7, 9.4, 20.9, 9.4], [17.2, 9.4, 20.4, 9.4], [13.5, 9.4, 16.6, 9.4], [11.1, 9.4, 14.3, 9.4], [15.2, 11.8, 19.2, 11.8], [21.1, 11.9, 25.1, 11.9], [21.1, 12.1, 25.1, 12.1], [21.6, 12.8, 25.8, 12.8], [22.8, 12.2, 26.9, 12.2], [24.1, 19.7, 28.1, 19.7], [25.2, 15.5, 29.4, 15.5], [24.5, 13.2, 28.9, 13.2]]] as Array<Array<Array<Float>?> >;
// The outline for each act and phase, and how tall each is, in squares.
const SHADE_OF = [[[0], [1, 1, 1, 2, 2, 2, 1, 1], [3, 3, 3, 3, 3, 3], [0, 0, 0], [0], [0, 0], [4, 4, 4, 4, 5]], [[0], [1, 1, 1, 2, 2, 1], [3, 3, 3, 3], [0, 0, 0], [0], [0, 0], [4, 4, 4, 4, 5]]] as Array<Array<Array<Number> > >;
const SHADE_HIGH = [[1.31, 1.26, 1.31, 1.1, 1.69, 1.09], [1.28, 1.28, 1.27, 1.26, 1.52, 1.23]] as Array<Array<Float> >;
const NEARS = 4;

enum { SPRITE_OIL, SPRITE_KEY, SPRITE_NOTE, SPRITE_CANDLES, SPRITE_LANTERN_LIT, SPRITE_LANTERN_UNLIT }

function sprites() as Array<ResourceId> {
    return [
    Rez.Drawables.oil, Rez.Drawables.key, Rez.Drawables.note, Rez.Drawables.candles, Rez.Drawables.lantern_lit, Rez.Drawables.lantern_unlit
    ] as Array<ResourceId>;
}

function nears() as Array<ResourceId> {
    return [
    Rez.Drawables.near_listener_0, Rez.Drawables.near_listener_1, Rez.Drawables.near_listener_2, Rez.Drawables.near_listener_3, Rez.Drawables.near_watcher_0, Rez.Drawables.near_watcher_1,
    Rez.Drawables.near_watcher_2, Rez.Drawables.near_watcher_3
    ] as Array<ResourceId>;
}

function levels() as Array<ResourceId> {
    return [
    Rez.JsonData.Level0, Rez.JsonData.Level1, Rez.JsonData.Level2
    ] as Array<ResourceId>;
}

function sheets(floor as Number) as Array<ResourceId> {
    if (floor == 0) { return [
    Rez.Drawables.stone_00, Rez.Drawables.stone_01, Rez.Drawables.stone_02, Rez.Drawables.arch_00, Rez.Drawables.arch_01, Rez.Drawables.arch_02,
    Rez.Drawables.niche_00, Rez.Drawables.niche_01, Rez.Drawables.niche_02, Rez.Drawables.skulls_00, Rez.Drawables.skulls_01, Rez.Drawables.skulls_02,
    Rez.Drawables.door_00, Rez.Drawables.door_01, Rez.Drawables.door_02, Rez.Drawables.loculus_00, Rez.Drawables.loculus_01, Rez.Drawables.loculus_02,
    Rez.Drawables.stone_10, Rez.Drawables.stone_11, Rez.Drawables.stone_12, Rez.Drawables.arch_10, Rez.Drawables.arch_11, Rez.Drawables.arch_12,
    Rez.Drawables.niche_10, Rez.Drawables.niche_11, Rez.Drawables.niche_12, Rez.Drawables.skulls_10, Rez.Drawables.skulls_11, Rez.Drawables.skulls_12,
    Rez.Drawables.door_10, Rez.Drawables.door_11, Rez.Drawables.door_12, Rez.Drawables.loculus_10, Rez.Drawables.loculus_11, Rez.Drawables.loculus_12,
    Rez.Drawables.stairs_ossuary_00, Rez.Drawables.stairs_ossuary_01, Rez.Drawables.stairs_ossuary_02, Rez.Drawables.stairs_ossuary_10, Rez.Drawables.stairs_ossuary_11, Rez.Drawables.stairs_ossuary_12
    ] as Array<ResourceId>; }
    if (floor == 1) { return [
    Rez.Drawables.plaster_00, Rez.Drawables.plaster_01, Rez.Drawables.plaster_02, Rez.Drawables.tun_00, Rez.Drawables.tun_01, Rez.Drawables.tun_02,
    Rez.Drawables.rack_00, Rez.Drawables.rack_01, Rez.Drawables.rack_02, Rez.Drawables.shelves_00, Rez.Drawables.shelves_01, Rez.Drawables.shelves_02,
    Rez.Drawables.cellardoor_00, Rez.Drawables.cellardoor_01, Rez.Drawables.cellardoor_02, Rez.Drawables.lattice_00, Rez.Drawables.lattice_01, Rez.Drawables.lattice_02,
    Rez.Drawables.plaster_10, Rez.Drawables.plaster_11, Rez.Drawables.plaster_12, Rez.Drawables.tun_10, Rez.Drawables.tun_11, Rez.Drawables.tun_12,
    Rez.Drawables.rack_10, Rez.Drawables.rack_11, Rez.Drawables.rack_12, Rez.Drawables.shelves_10, Rez.Drawables.shelves_11, Rez.Drawables.shelves_12,
    Rez.Drawables.cellardoor_10, Rez.Drawables.cellardoor_11, Rez.Drawables.cellardoor_12, Rez.Drawables.lattice_10, Rez.Drawables.lattice_11, Rez.Drawables.lattice_12,
    Rez.Drawables.stairs_cellars_00, Rez.Drawables.stairs_cellars_01, Rez.Drawables.stairs_cellars_02, Rez.Drawables.stairs_cellars_10, Rez.Drawables.stairs_cellars_11, Rez.Drawables.stairs_cellars_12
    ] as Array<ResourceId>; }
    return [
    Rez.Drawables.ashlar_00, Rez.Drawables.ashlar_01, Rez.Drawables.ashlar_02, Rez.Drawables.window_00, Rez.Drawables.window_01, Rez.Drawables.window_02,
    Rez.Drawables.tracery_00, Rez.Drawables.tracery_01, Rez.Drawables.tracery_02, Rez.Drawables.walltomb_00, Rez.Drawables.walltomb_01, Rez.Drawables.walltomb_02,
    Rez.Drawables.oakdoor_00, Rez.Drawables.oakdoor_01, Rez.Drawables.oakdoor_02, Rez.Drawables.screen_00, Rez.Drawables.screen_01, Rez.Drawables.screen_02,
    Rez.Drawables.ashlar_10, Rez.Drawables.ashlar_11, Rez.Drawables.ashlar_12, Rez.Drawables.window_10, Rez.Drawables.window_11, Rez.Drawables.window_12,
    Rez.Drawables.tracery_10, Rez.Drawables.tracery_11, Rez.Drawables.tracery_12, Rez.Drawables.walltomb_10, Rez.Drawables.walltomb_11, Rez.Drawables.walltomb_12,
    Rez.Drawables.oakdoor_10, Rez.Drawables.oakdoor_11, Rez.Drawables.oakdoor_12, Rez.Drawables.screen_10, Rez.Drawables.screen_11, Rez.Drawables.screen_12,
    Rez.Drawables.stairs_chapel_00, Rez.Drawables.stairs_chapel_01, Rez.Drawables.stairs_chapel_02, Rez.Drawables.stairs_chapel_10, Rez.Drawables.stairs_chapel_11, Rez.Drawables.stairs_chapel_12
    ] as Array<ResourceId>;
}

function plates(floor as Number) as Array<ResourceId> {
    if (floor == 0) { return [
    Rez.Drawables.stone_plate, Rez.Drawables.arch_plate, Rez.Drawables.niche_plate, Rez.Drawables.skulls_plate, Rez.Drawables.door_plate, Rez.Drawables.loculus_plate
    ] as Array<ResourceId>; }
    if (floor == 1) { return [
    Rez.Drawables.plaster_plate, Rez.Drawables.tun_plate, Rez.Drawables.rack_plate, Rez.Drawables.shelves_plate, Rez.Drawables.cellardoor_plate, Rez.Drawables.lattice_plate
    ] as Array<ResourceId>; }
    return [
    Rez.Drawables.ashlar_plate, Rez.Drawables.window_plate, Rez.Drawables.tracery_plate, Rez.Drawables.walltomb_plate, Rez.Drawables.oakdoor_plate, Rez.Drawables.screen_plate
    ] as Array<ResourceId>;
}

function grounds(floor as Number) as Array<ResourceId> {
    if (floor == 0) { return [
    Rez.Drawables.f0s0, Rez.Drawables.f0s1, Rez.Drawables.f0s2, Rez.Drawables.f0s3, Rez.Drawables.f0s4, Rez.Drawables.f0s5,
    Rez.Drawables.f0s6, Rez.Drawables.f0s7, Rez.Drawables.f0s8, Rez.Drawables.f0s9, Rez.Drawables.f0t1, Rez.Drawables.f0t2,
    Rez.Drawables.f0t3, Rez.Drawables.f0t4, Rez.Drawables.f0t5, Rez.Drawables.f0t6, Rez.Drawables.f0t7, Rez.Drawables.f0t8,
    Rez.Drawables.f0t9, Rez.Drawables.c0s0, Rez.Drawables.c0s1, Rez.Drawables.c0s2, Rez.Drawables.c0s3, Rez.Drawables.c0s4,
    Rez.Drawables.c0s5, Rez.Drawables.c0s6, Rez.Drawables.c0s7, Rez.Drawables.c0s8, Rez.Drawables.c0s9, Rez.Drawables.c0t1,
    Rez.Drawables.c0t2, Rez.Drawables.c0t3, Rez.Drawables.c0t4, Rez.Drawables.c0t5, Rez.Drawables.c0t6, Rez.Drawables.c0t7,
    Rez.Drawables.c0t8, Rez.Drawables.c0t9
    ] as Array<ResourceId>; }
    if (floor == 1) { return [
    Rez.Drawables.f1s0, Rez.Drawables.f1s1, Rez.Drawables.f1s2, Rez.Drawables.f1s3, Rez.Drawables.f1s4, Rez.Drawables.f1s5,
    Rez.Drawables.f1s6, Rez.Drawables.f1s7, Rez.Drawables.f1s8, Rez.Drawables.f1s9, Rez.Drawables.f1t1, Rez.Drawables.f1t2,
    Rez.Drawables.f1t3, Rez.Drawables.f1t4, Rez.Drawables.f1t5, Rez.Drawables.f1t6, Rez.Drawables.f1t7, Rez.Drawables.f1t8,
    Rez.Drawables.f1t9, Rez.Drawables.c1s0, Rez.Drawables.c1s1, Rez.Drawables.c1s2, Rez.Drawables.c1s3, Rez.Drawables.c1s4,
    Rez.Drawables.c1s5, Rez.Drawables.c1s6, Rez.Drawables.c1s7, Rez.Drawables.c1s8, Rez.Drawables.c1s9, Rez.Drawables.c1t1,
    Rez.Drawables.c1t2, Rez.Drawables.c1t3, Rez.Drawables.c1t4, Rez.Drawables.c1t5, Rez.Drawables.c1t6, Rez.Drawables.c1t7,
    Rez.Drawables.c1t8, Rez.Drawables.c1t9
    ] as Array<ResourceId>; }
    return [
    Rez.Drawables.f2s0, Rez.Drawables.f2s1, Rez.Drawables.f2s2, Rez.Drawables.f2s3, Rez.Drawables.f2s4, Rez.Drawables.f2s5,
    Rez.Drawables.f2s6, Rez.Drawables.f2s7, Rez.Drawables.f2s8, Rez.Drawables.f2s9, Rez.Drawables.f2t1, Rez.Drawables.f2t2,
    Rez.Drawables.f2t3, Rez.Drawables.f2t4, Rez.Drawables.f2t5, Rez.Drawables.f2t6, Rez.Drawables.f2t7, Rez.Drawables.f2t8,
    Rez.Drawables.f2t9, Rez.Drawables.c2s0, Rez.Drawables.c2s1, Rez.Drawables.c2s2, Rez.Drawables.c2s3, Rez.Drawables.c2s4,
    Rez.Drawables.c2s5, Rez.Drawables.c2s6, Rez.Drawables.c2s7, Rez.Drawables.c2s8, Rez.Drawables.c2s9, Rez.Drawables.c2t1,
    Rez.Drawables.c2t2, Rez.Drawables.c2t3, Rez.Drawables.c2t4, Rez.Drawables.c2t5, Rez.Drawables.c2t6, Rez.Drawables.c2t7,
    Rez.Drawables.c2t8, Rez.Drawables.c2t9
    ] as Array<ResourceId>;
}

function flights(floor as Number) as Array<ResourceId> {
    if (floor == 0) { return [
    Rez.Drawables.flight_ossuary_0, Rez.Drawables.flight_ossuary_1, Rez.Drawables.flight_ossuary_2
    ] as Array<ResourceId>; }
    if (floor == 1) { return [
    Rez.Drawables.flight_cellars_0, Rez.Drawables.flight_cellars_1, Rez.Drawables.flight_cellars_2
    ] as Array<ResourceId>; }
    return [
    Rez.Drawables.flight_chapel_0, Rez.Drawables.flight_chapel_1, Rez.Drawables.flight_chapel_2
    ] as Array<ResourceId>;
}

function stands(floor as Number) as Array<ResourceId> {
    if (floor == 0) { return [
    Rez.Drawables.bonepillar_0, Rez.Drawables.heap_0
    ] as Array<ResourceId>; }
    if (floor == 1) { return [
    Rez.Drawables.casks_0, Rez.Drawables.casks_1, Rez.Drawables.casks_2, Rez.Drawables.casks_3, Rez.Drawables.well_0, Rez.Drawables.well_1,
    Rez.Drawables.well_2, Rez.Drawables.well_3, Rez.Drawables.hoist_0, Rez.Drawables.hoist_1
    ] as Array<ResourceId>; }
    return [
    Rez.Drawables.pier_0, Rez.Drawables.tomb_0, Rez.Drawables.tomb_1, Rez.Drawables.tomb_2, Rez.Drawables.tomb_3, Rez.Drawables.angel_0,
    Rez.Drawables.angel_1, Rez.Drawables.angel_2, Rez.Drawables.angel_3
    ] as Array<ResourceId>;
}

function climbs(floor as Number) as Array<ResourceId> {
    if (floor == 0) { return [
    Rez.Drawables.climb_ossuary_00, Rez.Drawables.climb_ossuary_01, Rez.Drawables.climb_ossuary_02, Rez.Drawables.climb_ossuary_03, Rez.Drawables.climb_ossuary_04, Rez.Drawables.climb_ossuary_05,
    Rez.Drawables.climb_ossuary_06, Rez.Drawables.climb_ossuary_07, Rez.Drawables.climb_ossuary_08, Rez.Drawables.climb_ossuary_09, Rez.Drawables.climb_ossuary_10, Rez.Drawables.climb_ossuary_11,
    Rez.Drawables.climb_ossuary_12, Rez.Drawables.climb_ossuary_13, Rez.Drawables.climb_ossuary_14, Rez.Drawables.climb_ossuary_15
    ] as Array<ResourceId>; }
    if (floor == 1) { return [
    Rez.Drawables.climb_cellars_00, Rez.Drawables.climb_cellars_01, Rez.Drawables.climb_cellars_02, Rez.Drawables.climb_cellars_03, Rez.Drawables.climb_cellars_04, Rez.Drawables.climb_cellars_05,
    Rez.Drawables.climb_cellars_06, Rez.Drawables.climb_cellars_07, Rez.Drawables.climb_cellars_08, Rez.Drawables.climb_cellars_09, Rez.Drawables.climb_cellars_10, Rez.Drawables.climb_cellars_11,
    Rez.Drawables.climb_cellars_12, Rez.Drawables.climb_cellars_13, Rez.Drawables.climb_cellars_14, Rez.Drawables.climb_cellars_15
    ] as Array<ResourceId>; }
    return [
    Rez.Drawables.climb_chapel_00, Rez.Drawables.climb_chapel_01, Rez.Drawables.climb_chapel_02, Rez.Drawables.climb_chapel_03, Rez.Drawables.climb_chapel_04, Rez.Drawables.climb_chapel_05,
    Rez.Drawables.climb_chapel_06, Rez.Drawables.climb_chapel_07, Rez.Drawables.climb_chapel_08, Rez.Drawables.climb_chapel_09, Rez.Drawables.climb_chapel_10, Rez.Drawables.climb_chapel_11,
    Rez.Drawables.climb_chapel_12, Rez.Drawables.climb_chapel_13, Rez.Drawables.climb_chapel_14, Rez.Drawables.climb_chapel_15
    ] as Array<ResourceId>;
}

function strips() as Array<Array<ResourceId> > {
    return [
    [Rez.Drawables.listener_0, Rez.Drawables.listener_1, Rez.Drawables.listener_2, Rez.Drawables.listener_3, Rez.Drawables.listener_4, Rez.Drawables.listener_5,
    Rez.Drawables.listener_6, Rez.Drawables.listener_7],
    [Rez.Drawables.watcher_0, Rez.Drawables.watcher_1, Rez.Drawables.watcher_2, Rez.Drawables.watcher_3, Rez.Drawables.watcher_4, Rez.Drawables.watcher_5,
    Rez.Drawables.watcher_6]
    ] as Array<Array<ResourceId> >;
}

function shadows() as Array<Array<ResourceId> > {
    return [
    [Rez.Drawables.shadow_listener_stand_0, Rez.Drawables.shadow_listener_walk_0, Rez.Drawables.shadow_listener_walk_4, Rez.Drawables.shadow_listener_chase_0, Rez.Drawables.shadow_listener_lunge_2, Rez.Drawables.shadow_listener_lunge_4],
    [Rez.Drawables.shadow_watcher_stand_0, Rez.Drawables.shadow_watcher_walk_0, Rez.Drawables.shadow_watcher_walk_4, Rez.Drawables.shadow_watcher_chase_0, Rez.Drawables.shadow_watcher_lunge_2, Rez.Drawables.shadow_watcher_lunge_4]
    ] as Array<Array<ResourceId> >;
}
