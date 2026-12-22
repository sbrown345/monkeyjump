// Written by art/bake.py.
import Toybox.Lang;

const YAWS = 36;
const PITCHES = [0.2443, 0.5236, 0.8029] as Array<Float>;
const TILT_STEP = 0.2793;
const STEPS = 32;
const MOODS = ["Lamplight", "Moonlight", "Fire and ice"] as Array<String>;
const CHEST = 0;
const CROWN = 1;
const GOBLET = 2;
const VASE = 3;
const COINS = 4;
const HEIGHTS = [0.69, 0.25, 0.36, 0.42, 0.1] as Array<Float>;
const HALVES = [1.12, 0.42, 0.42, 0.48, 0.44] as Array<Float>;
const SIDES = [222, 112, 112, 112, 112] as Array<Number>;
// The part of each prop's square picture that was kept: left, top, width and height.
const BOXES = [[4, 0, 216, 222], [6, 6, 100, 104], [22, 3, 68, 109], [21, 3, 70, 105], [1, 24, 111, 82]] as Array<Array<Number>>;
const CELLS = [3, 1, 1, 1, 1] as Array<Number>;

function moodBook(prop as Number, mood as Number) as ResourceId {
    return ([Rez.JsonData.chest_mood0, Rez.JsonData.chest_mood1, Rez.JsonData.chest_mood2, Rez.JsonData.crown_mood0, Rez.JsonData.crown_mood1, Rez.JsonData.crown_mood2, Rez.JsonData.goblet_mood0, Rez.JsonData.goblet_mood1, Rez.JsonData.goblet_mood2, Rez.JsonData.vase_mood0, Rez.JsonData.vase_mood1, Rez.JsonData.vase_mood2, Rez.JsonData.coins_mood0, Rez.JsonData.coins_mood1, Rez.JsonData.coins_mood2] as Array<ResourceId>)[prop * 3 + mood];
}

function pullBook(prop as Number) as ResourceId {
    return ([Rez.JsonData.chest_pull, Rez.JsonData.crown_pull, Rez.JsonData.goblet_pull, Rez.JsonData.vase_pull, Rez.JsonData.coins_pull] as Array<ResourceId>)[prop];
}

function sheets(prop as Number) as Array<ResourceId> {
    var all = [
        [Rez.Drawables.chest_0_00, Rez.Drawables.chest_0_01, Rez.Drawables.chest_0_02, Rez.Drawables.chest_0_03, Rez.Drawables.chest_0_04, Rez.Drawables.chest_0_05,
        Rez.Drawables.chest_0_06, Rez.Drawables.chest_0_07, Rez.Drawables.chest_0_08, Rez.Drawables.chest_0_09, Rez.Drawables.chest_0_10, Rez.Drawables.chest_0_11,
        Rez.Drawables.chest_0_12, Rez.Drawables.chest_0_13, Rez.Drawables.chest_0_14, Rez.Drawables.chest_0_15, Rez.Drawables.chest_0_16, Rez.Drawables.chest_0_17,
        Rez.Drawables.chest_0_18, Rez.Drawables.chest_0_19, Rez.Drawables.chest_0_20, Rez.Drawables.chest_0_21, Rez.Drawables.chest_0_22, Rez.Drawables.chest_0_23,
        Rez.Drawables.chest_0_24, Rez.Drawables.chest_0_25, Rez.Drawables.chest_0_26, Rez.Drawables.chest_0_27, Rez.Drawables.chest_0_28, Rez.Drawables.chest_0_29,
        Rez.Drawables.chest_0_30, Rez.Drawables.chest_0_31, Rez.Drawables.chest_0_32, Rez.Drawables.chest_0_33, Rez.Drawables.chest_0_34, Rez.Drawables.chest_0_35,
        Rez.Drawables.chest_1_00, Rez.Drawables.chest_1_01, Rez.Drawables.chest_1_02, Rez.Drawables.chest_1_03, Rez.Drawables.chest_1_04, Rez.Drawables.chest_1_05,
        Rez.Drawables.chest_1_06, Rez.Drawables.chest_1_07, Rez.Drawables.chest_1_08, Rez.Drawables.chest_1_09, Rez.Drawables.chest_1_10, Rez.Drawables.chest_1_11,
        Rez.Drawables.chest_1_12, Rez.Drawables.chest_1_13, Rez.Drawables.chest_1_14, Rez.Drawables.chest_1_15, Rez.Drawables.chest_1_16, Rez.Drawables.chest_1_17,
        Rez.Drawables.chest_1_18, Rez.Drawables.chest_1_19, Rez.Drawables.chest_1_20, Rez.Drawables.chest_1_21, Rez.Drawables.chest_1_22, Rez.Drawables.chest_1_23,
        Rez.Drawables.chest_1_24, Rez.Drawables.chest_1_25, Rez.Drawables.chest_1_26, Rez.Drawables.chest_1_27, Rez.Drawables.chest_1_28, Rez.Drawables.chest_1_29,
        Rez.Drawables.chest_1_30, Rez.Drawables.chest_1_31, Rez.Drawables.chest_1_32, Rez.Drawables.chest_1_33, Rez.Drawables.chest_1_34, Rez.Drawables.chest_1_35,
        Rez.Drawables.chest_2_00, Rez.Drawables.chest_2_01, Rez.Drawables.chest_2_02, Rez.Drawables.chest_2_03, Rez.Drawables.chest_2_04, Rez.Drawables.chest_2_05,
        Rez.Drawables.chest_2_06, Rez.Drawables.chest_2_07, Rez.Drawables.chest_2_08, Rez.Drawables.chest_2_09, Rez.Drawables.chest_2_10, Rez.Drawables.chest_2_11,
        Rez.Drawables.chest_2_12, Rez.Drawables.chest_2_13, Rez.Drawables.chest_2_14, Rez.Drawables.chest_2_15, Rez.Drawables.chest_2_16, Rez.Drawables.chest_2_17,
        Rez.Drawables.chest_2_18, Rez.Drawables.chest_2_19, Rez.Drawables.chest_2_20, Rez.Drawables.chest_2_21, Rez.Drawables.chest_2_22, Rez.Drawables.chest_2_23,
        Rez.Drawables.chest_2_24, Rez.Drawables.chest_2_25, Rez.Drawables.chest_2_26, Rez.Drawables.chest_2_27, Rez.Drawables.chest_2_28, Rez.Drawables.chest_2_29,
        Rez.Drawables.chest_2_30, Rez.Drawables.chest_2_31, Rez.Drawables.chest_2_32, Rez.Drawables.chest_2_33, Rez.Drawables.chest_2_34, Rez.Drawables.chest_2_35],
        [Rez.Drawables.crown_0_00, Rez.Drawables.crown_0_01, Rez.Drawables.crown_0_02, Rez.Drawables.crown_0_03, Rez.Drawables.crown_0_04, Rez.Drawables.crown_0_05,
        Rez.Drawables.crown_0_06, Rez.Drawables.crown_0_07, Rez.Drawables.crown_0_08, Rez.Drawables.crown_0_09, Rez.Drawables.crown_0_10, Rez.Drawables.crown_0_11,
        Rez.Drawables.crown_0_12, Rez.Drawables.crown_0_13, Rez.Drawables.crown_0_14, Rez.Drawables.crown_0_15, Rez.Drawables.crown_0_16, Rez.Drawables.crown_0_17,
        Rez.Drawables.crown_0_18, Rez.Drawables.crown_0_19, Rez.Drawables.crown_0_20, Rez.Drawables.crown_0_21, Rez.Drawables.crown_0_22, Rez.Drawables.crown_0_23,
        Rez.Drawables.crown_0_24, Rez.Drawables.crown_0_25, Rez.Drawables.crown_0_26, Rez.Drawables.crown_0_27, Rez.Drawables.crown_0_28, Rez.Drawables.crown_0_29,
        Rez.Drawables.crown_0_30, Rez.Drawables.crown_0_31, Rez.Drawables.crown_0_32, Rez.Drawables.crown_0_33, Rez.Drawables.crown_0_34, Rez.Drawables.crown_0_35,
        Rez.Drawables.crown_1_00, Rez.Drawables.crown_1_01, Rez.Drawables.crown_1_02, Rez.Drawables.crown_1_03, Rez.Drawables.crown_1_04, Rez.Drawables.crown_1_05,
        Rez.Drawables.crown_1_06, Rez.Drawables.crown_1_07, Rez.Drawables.crown_1_08, Rez.Drawables.crown_1_09, Rez.Drawables.crown_1_10, Rez.Drawables.crown_1_11,
        Rez.Drawables.crown_1_12, Rez.Drawables.crown_1_13, Rez.Drawables.crown_1_14, Rez.Drawables.crown_1_15, Rez.Drawables.crown_1_16, Rez.Drawables.crown_1_17,
        Rez.Drawables.crown_1_18, Rez.Drawables.crown_1_19, Rez.Drawables.crown_1_20, Rez.Drawables.crown_1_21, Rez.Drawables.crown_1_22, Rez.Drawables.crown_1_23,
        Rez.Drawables.crown_1_24, Rez.Drawables.crown_1_25, Rez.Drawables.crown_1_26, Rez.Drawables.crown_1_27, Rez.Drawables.crown_1_28, Rez.Drawables.crown_1_29,
        Rez.Drawables.crown_1_30, Rez.Drawables.crown_1_31, Rez.Drawables.crown_1_32, Rez.Drawables.crown_1_33, Rez.Drawables.crown_1_34, Rez.Drawables.crown_1_35,
        Rez.Drawables.crown_2_00, Rez.Drawables.crown_2_01, Rez.Drawables.crown_2_02, Rez.Drawables.crown_2_03, Rez.Drawables.crown_2_04, Rez.Drawables.crown_2_05,
        Rez.Drawables.crown_2_06, Rez.Drawables.crown_2_07, Rez.Drawables.crown_2_08, Rez.Drawables.crown_2_09, Rez.Drawables.crown_2_10, Rez.Drawables.crown_2_11,
        Rez.Drawables.crown_2_12, Rez.Drawables.crown_2_13, Rez.Drawables.crown_2_14, Rez.Drawables.crown_2_15, Rez.Drawables.crown_2_16, Rez.Drawables.crown_2_17,
        Rez.Drawables.crown_2_18, Rez.Drawables.crown_2_19, Rez.Drawables.crown_2_20, Rez.Drawables.crown_2_21, Rez.Drawables.crown_2_22, Rez.Drawables.crown_2_23,
        Rez.Drawables.crown_2_24, Rez.Drawables.crown_2_25, Rez.Drawables.crown_2_26, Rez.Drawables.crown_2_27, Rez.Drawables.crown_2_28, Rez.Drawables.crown_2_29,
        Rez.Drawables.crown_2_30, Rez.Drawables.crown_2_31, Rez.Drawables.crown_2_32, Rez.Drawables.crown_2_33, Rez.Drawables.crown_2_34, Rez.Drawables.crown_2_35],
        [Rez.Drawables.goblet_0_00, Rez.Drawables.goblet_0_01, Rez.Drawables.goblet_0_02, Rez.Drawables.goblet_0_03, Rez.Drawables.goblet_0_04, Rez.Drawables.goblet_0_05,
        Rez.Drawables.goblet_0_06, Rez.Drawables.goblet_0_07, Rez.Drawables.goblet_0_08, Rez.Drawables.goblet_0_09, Rez.Drawables.goblet_0_10, Rez.Drawables.goblet_0_11,
        Rez.Drawables.goblet_0_12, Rez.Drawables.goblet_0_13, Rez.Drawables.goblet_0_14, Rez.Drawables.goblet_0_15, Rez.Drawables.goblet_0_16, Rez.Drawables.goblet_0_17,
        Rez.Drawables.goblet_0_18, Rez.Drawables.goblet_0_19, Rez.Drawables.goblet_0_20, Rez.Drawables.goblet_0_21, Rez.Drawables.goblet_0_22, Rez.Drawables.goblet_0_23,
        Rez.Drawables.goblet_0_24, Rez.Drawables.goblet_0_25, Rez.Drawables.goblet_0_26, Rez.Drawables.goblet_0_27, Rez.Drawables.goblet_0_28, Rez.Drawables.goblet_0_29,
        Rez.Drawables.goblet_0_30, Rez.Drawables.goblet_0_31, Rez.Drawables.goblet_0_32, Rez.Drawables.goblet_0_33, Rez.Drawables.goblet_0_34, Rez.Drawables.goblet_0_35,
        Rez.Drawables.goblet_1_00, Rez.Drawables.goblet_1_01, Rez.Drawables.goblet_1_02, Rez.Drawables.goblet_1_03, Rez.Drawables.goblet_1_04, Rez.Drawables.goblet_1_05,
        Rez.Drawables.goblet_1_06, Rez.Drawables.goblet_1_07, Rez.Drawables.goblet_1_08, Rez.Drawables.goblet_1_09, Rez.Drawables.goblet_1_10, Rez.Drawables.goblet_1_11,
        Rez.Drawables.goblet_1_12, Rez.Drawables.goblet_1_13, Rez.Drawables.goblet_1_14, Rez.Drawables.goblet_1_15, Rez.Drawables.goblet_1_16, Rez.Drawables.goblet_1_17,
        Rez.Drawables.goblet_1_18, Rez.Drawables.goblet_1_19, Rez.Drawables.goblet_1_20, Rez.Drawables.goblet_1_21, Rez.Drawables.goblet_1_22, Rez.Drawables.goblet_1_23,
        Rez.Drawables.goblet_1_24, Rez.Drawables.goblet_1_25, Rez.Drawables.goblet_1_26, Rez.Drawables.goblet_1_27, Rez.Drawables.goblet_1_28, Rez.Drawables.goblet_1_29,
        Rez.Drawables.goblet_1_30, Rez.Drawables.goblet_1_31, Rez.Drawables.goblet_1_32, Rez.Drawables.goblet_1_33, Rez.Drawables.goblet_1_34, Rez.Drawables.goblet_1_35,
        Rez.Drawables.goblet_2_00, Rez.Drawables.goblet_2_01, Rez.Drawables.goblet_2_02, Rez.Drawables.goblet_2_03, Rez.Drawables.goblet_2_04, Rez.Drawables.goblet_2_05,
        Rez.Drawables.goblet_2_06, Rez.Drawables.goblet_2_07, Rez.Drawables.goblet_2_08, Rez.Drawables.goblet_2_09, Rez.Drawables.goblet_2_10, Rez.Drawables.goblet_2_11,
        Rez.Drawables.goblet_2_12, Rez.Drawables.goblet_2_13, Rez.Drawables.goblet_2_14, Rez.Drawables.goblet_2_15, Rez.Drawables.goblet_2_16, Rez.Drawables.goblet_2_17,
        Rez.Drawables.goblet_2_18, Rez.Drawables.goblet_2_19, Rez.Drawables.goblet_2_20, Rez.Drawables.goblet_2_21, Rez.Drawables.goblet_2_22, Rez.Drawables.goblet_2_23,
        Rez.Drawables.goblet_2_24, Rez.Drawables.goblet_2_25, Rez.Drawables.goblet_2_26, Rez.Drawables.goblet_2_27, Rez.Drawables.goblet_2_28, Rez.Drawables.goblet_2_29,
        Rez.Drawables.goblet_2_30, Rez.Drawables.goblet_2_31, Rez.Drawables.goblet_2_32, Rez.Drawables.goblet_2_33, Rez.Drawables.goblet_2_34, Rez.Drawables.goblet_2_35],
        [Rez.Drawables.vase_0_00, Rez.Drawables.vase_0_01, Rez.Drawables.vase_0_02, Rez.Drawables.vase_0_03, Rez.Drawables.vase_0_04, Rez.Drawables.vase_0_05,
        Rez.Drawables.vase_0_06, Rez.Drawables.vase_0_07, Rez.Drawables.vase_0_08, Rez.Drawables.vase_0_09, Rez.Drawables.vase_0_10, Rez.Drawables.vase_0_11,
        Rez.Drawables.vase_0_12, Rez.Drawables.vase_0_13, Rez.Drawables.vase_0_14, Rez.Drawables.vase_0_15, Rez.Drawables.vase_0_16, Rez.Drawables.vase_0_17,
        Rez.Drawables.vase_0_18, Rez.Drawables.vase_0_19, Rez.Drawables.vase_0_20, Rez.Drawables.vase_0_21, Rez.Drawables.vase_0_22, Rez.Drawables.vase_0_23,
        Rez.Drawables.vase_0_24, Rez.Drawables.vase_0_25, Rez.Drawables.vase_0_26, Rez.Drawables.vase_0_27, Rez.Drawables.vase_0_28, Rez.Drawables.vase_0_29,
        Rez.Drawables.vase_0_30, Rez.Drawables.vase_0_31, Rez.Drawables.vase_0_32, Rez.Drawables.vase_0_33, Rez.Drawables.vase_0_34, Rez.Drawables.vase_0_35,
        Rez.Drawables.vase_1_00, Rez.Drawables.vase_1_01, Rez.Drawables.vase_1_02, Rez.Drawables.vase_1_03, Rez.Drawables.vase_1_04, Rez.Drawables.vase_1_05,
        Rez.Drawables.vase_1_06, Rez.Drawables.vase_1_07, Rez.Drawables.vase_1_08, Rez.Drawables.vase_1_09, Rez.Drawables.vase_1_10, Rez.Drawables.vase_1_11,
        Rez.Drawables.vase_1_12, Rez.Drawables.vase_1_13, Rez.Drawables.vase_1_14, Rez.Drawables.vase_1_15, Rez.Drawables.vase_1_16, Rez.Drawables.vase_1_17,
        Rez.Drawables.vase_1_18, Rez.Drawables.vase_1_19, Rez.Drawables.vase_1_20, Rez.Drawables.vase_1_21, Rez.Drawables.vase_1_22, Rez.Drawables.vase_1_23,
        Rez.Drawables.vase_1_24, Rez.Drawables.vase_1_25, Rez.Drawables.vase_1_26, Rez.Drawables.vase_1_27, Rez.Drawables.vase_1_28, Rez.Drawables.vase_1_29,
        Rez.Drawables.vase_1_30, Rez.Drawables.vase_1_31, Rez.Drawables.vase_1_32, Rez.Drawables.vase_1_33, Rez.Drawables.vase_1_34, Rez.Drawables.vase_1_35,
        Rez.Drawables.vase_2_00, Rez.Drawables.vase_2_01, Rez.Drawables.vase_2_02, Rez.Drawables.vase_2_03, Rez.Drawables.vase_2_04, Rez.Drawables.vase_2_05,
        Rez.Drawables.vase_2_06, Rez.Drawables.vase_2_07, Rez.Drawables.vase_2_08, Rez.Drawables.vase_2_09, Rez.Drawables.vase_2_10, Rez.Drawables.vase_2_11,
        Rez.Drawables.vase_2_12, Rez.Drawables.vase_2_13, Rez.Drawables.vase_2_14, Rez.Drawables.vase_2_15, Rez.Drawables.vase_2_16, Rez.Drawables.vase_2_17,
        Rez.Drawables.vase_2_18, Rez.Drawables.vase_2_19, Rez.Drawables.vase_2_20, Rez.Drawables.vase_2_21, Rez.Drawables.vase_2_22, Rez.Drawables.vase_2_23,
        Rez.Drawables.vase_2_24, Rez.Drawables.vase_2_25, Rez.Drawables.vase_2_26, Rez.Drawables.vase_2_27, Rez.Drawables.vase_2_28, Rez.Drawables.vase_2_29,
        Rez.Drawables.vase_2_30, Rez.Drawables.vase_2_31, Rez.Drawables.vase_2_32, Rez.Drawables.vase_2_33, Rez.Drawables.vase_2_34, Rez.Drawables.vase_2_35],
        [Rez.Drawables.coins_0_00, Rez.Drawables.coins_0_01, Rez.Drawables.coins_0_02, Rez.Drawables.coins_0_03, Rez.Drawables.coins_0_04, Rez.Drawables.coins_0_05,
        Rez.Drawables.coins_0_06, Rez.Drawables.coins_0_07, Rez.Drawables.coins_0_08, Rez.Drawables.coins_0_09, Rez.Drawables.coins_0_10, Rez.Drawables.coins_0_11,
        Rez.Drawables.coins_0_12, Rez.Drawables.coins_0_13, Rez.Drawables.coins_0_14, Rez.Drawables.coins_0_15, Rez.Drawables.coins_0_16, Rez.Drawables.coins_0_17,
        Rez.Drawables.coins_0_18, Rez.Drawables.coins_0_19, Rez.Drawables.coins_0_20, Rez.Drawables.coins_0_21, Rez.Drawables.coins_0_22, Rez.Drawables.coins_0_23,
        Rez.Drawables.coins_0_24, Rez.Drawables.coins_0_25, Rez.Drawables.coins_0_26, Rez.Drawables.coins_0_27, Rez.Drawables.coins_0_28, Rez.Drawables.coins_0_29,
        Rez.Drawables.coins_0_30, Rez.Drawables.coins_0_31, Rez.Drawables.coins_0_32, Rez.Drawables.coins_0_33, Rez.Drawables.coins_0_34, Rez.Drawables.coins_0_35,
        Rez.Drawables.coins_1_00, Rez.Drawables.coins_1_01, Rez.Drawables.coins_1_02, Rez.Drawables.coins_1_03, Rez.Drawables.coins_1_04, Rez.Drawables.coins_1_05,
        Rez.Drawables.coins_1_06, Rez.Drawables.coins_1_07, Rez.Drawables.coins_1_08, Rez.Drawables.coins_1_09, Rez.Drawables.coins_1_10, Rez.Drawables.coins_1_11,
        Rez.Drawables.coins_1_12, Rez.Drawables.coins_1_13, Rez.Drawables.coins_1_14, Rez.Drawables.coins_1_15, Rez.Drawables.coins_1_16, Rez.Drawables.coins_1_17,
        Rez.Drawables.coins_1_18, Rez.Drawables.coins_1_19, Rez.Drawables.coins_1_20, Rez.Drawables.coins_1_21, Rez.Drawables.coins_1_22, Rez.Drawables.coins_1_23,
        Rez.Drawables.coins_1_24, Rez.Drawables.coins_1_25, Rez.Drawables.coins_1_26, Rez.Drawables.coins_1_27, Rez.Drawables.coins_1_28, Rez.Drawables.coins_1_29,
        Rez.Drawables.coins_1_30, Rez.Drawables.coins_1_31, Rez.Drawables.coins_1_32, Rez.Drawables.coins_1_33, Rez.Drawables.coins_1_34, Rez.Drawables.coins_1_35,
        Rez.Drawables.coins_2_00, Rez.Drawables.coins_2_01, Rez.Drawables.coins_2_02, Rez.Drawables.coins_2_03, Rez.Drawables.coins_2_04, Rez.Drawables.coins_2_05,
        Rez.Drawables.coins_2_06, Rez.Drawables.coins_2_07, Rez.Drawables.coins_2_08, Rez.Drawables.coins_2_09, Rez.Drawables.coins_2_10, Rez.Drawables.coins_2_11,
        Rez.Drawables.coins_2_12, Rez.Drawables.coins_2_13, Rez.Drawables.coins_2_14, Rez.Drawables.coins_2_15, Rez.Drawables.coins_2_16, Rez.Drawables.coins_2_17,
        Rez.Drawables.coins_2_18, Rez.Drawables.coins_2_19, Rez.Drawables.coins_2_20, Rez.Drawables.coins_2_21, Rez.Drawables.coins_2_22, Rez.Drawables.coins_2_23,
        Rez.Drawables.coins_2_24, Rez.Drawables.coins_2_25, Rez.Drawables.coins_2_26, Rez.Drawables.coins_2_27, Rez.Drawables.coins_2_28, Rez.Drawables.coins_2_29,
        Rez.Drawables.coins_2_30, Rez.Drawables.coins_2_31, Rez.Drawables.coins_2_32, Rez.Drawables.coins_2_33, Rez.Drawables.coins_2_34, Rez.Drawables.coins_2_35]
    ] as Array<Array<ResourceId>>;
    return all[prop];
}
