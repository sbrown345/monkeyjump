// Written by art/bake.py.
import Toybox.Lang;

const EYE = 0.64;
const WALL = 1.5;
const TALLNESS = [1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 0.64, 1.5, 2.25, 1.0, 1.5, 1.0, 1.0, 0.75, 2.5, 2.5, 1.5, 1.0, 1.0, 1.45, 2.5, 1.5, 2.5, 2.5, 0.64, 1.5, 2.5, 1.5, 0.64, 4.0, 4.0] as Array<Float>;
(:roomy) const PACKED = false;
(:roomy) const PLANE_SHRINK = 1;
(:roomy) const SHEET_WIDE = [72, 48, 24] as Array<Number>;
(:roomy) const MIDDLE_WIDE = 48;
(:roomy) const SMALL_WIDE = 24;
(:roomy) const SHEET_TALL = [[120, 120, 120, 120, 120, 120, 120, 51, 120, 120, 80, 120, 80, 80, 60, 160, 160, 120, 80, 80, 116, 120, 120, 120, 120, 51, 120, 120, 120, 51, 120, 120], [80, 80, 80, 80, 80, 80, 80, 34, 80, 80, 53, 80, 53, 53, 40, 80, 80, 80, 53, 53, 77, 80, 80, 80, 80, 34, 80, 80, 80, 34, 80, 80], [40, 40, 40, 40, 40, 40, 40, 17, 40, 40, 27, 40, 27, 27, 20, 40, 40, 40, 27, 27, 39, 40, 40, 40, 40, 17, 40, 40, 40, 17, 40, 40]] as Array<Array<Number> >;
const LIT_WIDE = 64;
const LIT_TALL = [64, 64, 64, 64, 64, 64, 64, 27, 64, 64, 43, 64, 43, 43, 32, 64, 64, 64, 43, 43, 62, 64, 64, 64, 64, 27, 64, 64, 64, 27, 64, 64] as Array<Number>;
const LIT_EVERY = 2;
const LIT_GAIN = 2.0;
const RAIL_PART = 20;
const DOOR_PART = 8;
const CRACK_PART = 11;
const STEP = 0.14;
const MOST = 10;
const LEVEL_WIDE = 18;
const LEVEL_HIGH = 14;
const RAISED = 1.0;
const FLOOR_EDGES = [7.5, 5.3731, 4.4454, 3.8071, 3.3171, 2.9217, 2.593, 2.3143, 2.0746, 1.8663, 1.6837, 1.5226, 1.3797, 1.2524, 1.1385, 1.0363, 0.9444, 0.8614, 0.7864, 0.7182, 0.64] as Array<Float>;
const YARD_EDGES = [11.0, 7.7647, 5.481, 4.4702, 3.7966, 3.2866, 2.8786, 2.5418, 2.2578, 2.0147, 1.8045, 1.621, 1.4598, 1.3173, 1.1909, 1.0783, 0.9775, 0.8873, 0.8061, 0.7328, 0.6662, 0.6056, 0.5506, 0.5005, 0.47] as Array<Float>;
const CEILING_EDGES = [7.5, 4.7368, 3.7494, 3.085, 2.5884, 2.1985, 1.8832, 1.6232, 1.4058, 1.2221, 1.0656, 0.9315, 0.86] as Array<Float>;
const CELLAR_EDGES = [8.5, 4.7442, 3.4935, 2.7312, 2.1919, 1.7864, 1.4708, 1.2199, 1.0172, 0.8517, 0.7155, 0.6012, 0.5052, 0.47] as Array<Float>;
const ROOF_EDGES = [8.5, 4.6364, 3.3894, 2.6305, 2.0961, 1.6962, 1.3868, 1.1421, 0.9457, 0.86] as Array<Float>;
const HALL_EDGES = [13.0, 7.8, 5.4832, 4.0221, 3.0156, 2.2914, 1.7566, 1.3513, 1.0394, 0.7996, 0.6151, 0.47] as Array<Float>;
const LOW_EDGES = [13.0, 5.4832, 3.0156, 2.2174, 1.6304, 1.1988, 0.8815, 0.6482, 0.47] as Array<Float>;
const GALLERY_EDGES = [13.0, 7.8, 5.4832, 4.0221, 3.0156, 2.2914, 1.7566, 1.3513, 1.0394, 0.7996, 0.6151, 0.47] as Array<Float>;
const UNDER_EDGES = [13.0, 8.7313, 6.557, 5.103, 4.0487, 3.2517, 2.6336, 2.1461, 1.7567, 1.4399, 1.1803, 0.9674, 0.86] as Array<Float>;
const FALL = 0.62;
const STEPS = 6;
(:roomy) const TREAD_WIDE = 192;
// How bright the picture is on the whole.
const TREAD_LIGHT = 0.74;
(:roomy) const TREAD_TALL = 32;
(:roomy) const RISER_WIDE = 192;
(:roomy) const RISER_TALL = 20;
(:roomy) const SKY_WIDE = 1024;
(:roomy) const SKY_TALL = 114;
const FOGS = 8;
const SECTORS = 16;
(:roomy) const SPRITE_WIDE = [64, 64, 58, 58, 58, 88, 88, 36, 36, 24, 48, 110, 48, 128, 128, 64, 64, 64, 64, 96, 96, 96, 96, 96, 32, 72, 72, 72, 64] as Array<Number>;
(:roomy) const SPRITE_TALL = [55, 55, 69, 69, 69, 75, 75, 32, 31, 36, 72, 220, 56, 186, 186, 73, 73, 27, 27, 96, 96, 96, 96, 96, 33, 126, 126, 126, 72] as Array<Number>;

enum { SPRITE_DRONE0, SPRITE_DRONE1, SPRITE_BRUTE0, SPRITE_BRUTE1, SPRITE_BRUTE2, SPRITE_WARDEN0, SPRITE_WARDEN1, SPRITE_HEALTH, SPRITE_AMMO, SPRITE_KEY, SPRITE_BARREL, SPRITE_GUN, SPRITE_ROCKETS, SPRITE_LAUNCHER0, SPRITE_LAUNCHER1, SPRITE_ROCKET0, SPRITE_ROCKET1, SPRITE_TURNED0, SPRITE_TURNED1, SPRITE_BOOM0, SPRITE_BOOM1, SPRITE_BOOM2, SPRITE_BOOM3, SPRITE_BOOM4, SPRITE_PUFF, SPRITE_BRAZIER0, SPRITE_BRAZIER1, SPRITE_BRAZIER2, SPRITE_LAMP }

// By size, then part, then slant. A slight part has no large ones.
function sheets() as Array<ResourceId?> {
    return [
    Rez.Drawables.panel_00, Rez.Drawables.panel_01, Rez.Drawables.panel_02,
    Rez.Drawables.ribs_00, Rez.Drawables.ribs_01, Rez.Drawables.ribs_02,
    Rez.Drawables.monitor_00, Rez.Drawables.monitor_01, Rez.Drawables.monitor_02,
    Rez.Drawables.vent_00, Rez.Drawables.vent_01, Rez.Drawables.vent_02,
    Rez.Drawables.brick_00, Rez.Drawables.brick_01, Rez.Drawables.brick_02,
    Rez.Drawables.tank_00, Rez.Drawables.tank_01, Rez.Drawables.tank_02,
    Rez.Drawables.rune_00, Rez.Drawables.rune_01, Rez.Drawables.rune_02,
    Rez.Drawables.crate_00, Rez.Drawables.crate_01, Rez.Drawables.crate_02,
    Rez.Drawables.door_00, Rez.Drawables.door_01, Rez.Drawables.door_02,
    Rez.Drawables.bulwark_00, Rez.Drawables.bulwark_01, Rez.Drawables.bulwark_02,
    Rez.Drawables.container_00, Rez.Drawables.container_01, Rez.Drawables.container_02,
    Rez.Drawables.crack_00, Rez.Drawables.crack_01, Rez.Drawables.crack_02,
    Rez.Drawables.ledge_00, Rez.Drawables.ledge_01, Rez.Drawables.ledge_02,
    null, null, null,
    null, null, null,
    Rez.Drawables.vault_00, Rez.Drawables.vault_01, Rez.Drawables.vault_02,
    Rez.Drawables.arch_00, Rez.Drawables.arch_01, Rez.Drawables.arch_02,
    Rez.Drawables.ashlar_00, Rez.Drawables.ashlar_01, Rez.Drawables.ashlar_02,
    Rez.Drawables.footing_00, Rez.Drawables.footing_01, Rez.Drawables.footing_02,
    Rez.Drawables.flight_00, Rez.Drawables.flight_01, Rez.Drawables.flight_02,
    null, null, null,
    null, null, null,
    null, null, null,
    Rez.Drawables.nave_00, Rez.Drawables.nave_01, Rez.Drawables.nave_02,
    Rez.Drawables.lancet_00, Rez.Drawables.lancet_01, Rez.Drawables.lancet_02,
    Rez.Drawables.balusters_00, Rez.Drawables.balusters_01, Rez.Drawables.balusters_02,
    null, null, null,
    null, null, null,
    null, null, null,
    null, null, null,
    null, null, null,
    null, null, null,
    Rez.Drawables.panel_10, Rez.Drawables.panel_11, Rez.Drawables.panel_12,
    Rez.Drawables.ribs_10, Rez.Drawables.ribs_11, Rez.Drawables.ribs_12,
    Rez.Drawables.monitor_10, Rez.Drawables.monitor_11, Rez.Drawables.monitor_12,
    Rez.Drawables.vent_10, Rez.Drawables.vent_11, Rez.Drawables.vent_12,
    Rez.Drawables.brick_10, Rez.Drawables.brick_11, Rez.Drawables.brick_12,
    Rez.Drawables.tank_10, Rez.Drawables.tank_11, Rez.Drawables.tank_12,
    Rez.Drawables.rune_10, Rez.Drawables.rune_11, Rez.Drawables.rune_12,
    Rez.Drawables.crate_10, Rez.Drawables.crate_11, Rez.Drawables.crate_12,
    Rez.Drawables.door_10, Rez.Drawables.door_11, Rez.Drawables.door_12,
    Rez.Drawables.bulwark_10, Rez.Drawables.bulwark_11, Rez.Drawables.bulwark_12,
    Rez.Drawables.container_10, Rez.Drawables.container_11, Rez.Drawables.container_12,
    Rez.Drawables.crack_10, Rez.Drawables.crack_11, Rez.Drawables.crack_12,
    Rez.Drawables.ledge_10, Rez.Drawables.ledge_11, Rez.Drawables.ledge_12,
    Rez.Drawables.girder_10, Rez.Drawables.girder_11, Rez.Drawables.girder_12,
    Rez.Drawables.lintel_10, Rez.Drawables.lintel_11, Rez.Drawables.lintel_12,
    Rez.Drawables.vault_10, Rez.Drawables.vault_11, Rez.Drawables.vault_12,
    Rez.Drawables.arch_10, Rez.Drawables.arch_11, Rez.Drawables.arch_12,
    Rez.Drawables.ashlar_10, Rez.Drawables.ashlar_11, Rez.Drawables.ashlar_12,
    Rez.Drawables.footing_10, Rez.Drawables.footing_11, Rez.Drawables.footing_12,
    Rez.Drawables.flight_10, Rez.Drawables.flight_11, Rez.Drawables.flight_12,
    null, null, null,
    Rez.Drawables.vaults_10, Rez.Drawables.vaults_11, Rez.Drawables.vaults_12,
    Rez.Drawables.ashlars_10, Rez.Drawables.ashlars_11, Rez.Drawables.ashlars_12,
    Rez.Drawables.nave_10, Rez.Drawables.nave_11, Rez.Drawables.nave_12,
    Rez.Drawables.lancet_10, Rez.Drawables.lancet_11, Rez.Drawables.lancet_12,
    Rez.Drawables.balusters_10, Rez.Drawables.balusters_11, Rez.Drawables.balusters_12,
    Rez.Drawables.flank_10, Rez.Drawables.flank_11, Rez.Drawables.flank_12,
    Rez.Drawables.naves_10, Rez.Drawables.naves_11, Rez.Drawables.naves_12,
    Rez.Drawables.runes_10, Rez.Drawables.runes_11, Rez.Drawables.runes_12,
    Rez.Drawables.railing_10, Rez.Drawables.railing_11, Rez.Drawables.railing_12,
    Rez.Drawables.cliff_10, Rez.Drawables.cliff_11, Rez.Drawables.cliff_12,
    Rez.Drawables.casement_10, Rez.Drawables.casement_11, Rez.Drawables.casement_12,
    Rez.Drawables.panel_20, Rez.Drawables.panel_21, Rez.Drawables.panel_22,
    Rez.Drawables.ribs_20, Rez.Drawables.ribs_21, Rez.Drawables.ribs_22,
    Rez.Drawables.monitor_20, Rez.Drawables.monitor_21, Rez.Drawables.monitor_22,
    Rez.Drawables.vent_20, Rez.Drawables.vent_21, Rez.Drawables.vent_22,
    Rez.Drawables.brick_20, Rez.Drawables.brick_21, Rez.Drawables.brick_22,
    Rez.Drawables.tank_20, Rez.Drawables.tank_21, Rez.Drawables.tank_22,
    Rez.Drawables.rune_20, Rez.Drawables.rune_21, Rez.Drawables.rune_22,
    Rez.Drawables.crate_20, Rez.Drawables.crate_21, Rez.Drawables.crate_22,
    Rez.Drawables.door_20, Rez.Drawables.door_21, Rez.Drawables.door_22,
    Rez.Drawables.bulwark_20, Rez.Drawables.bulwark_21, Rez.Drawables.bulwark_22,
    Rez.Drawables.container_20, Rez.Drawables.container_21, Rez.Drawables.container_22,
    Rez.Drawables.crack_20, Rez.Drawables.crack_21, Rez.Drawables.crack_22,
    Rez.Drawables.ledge_20, Rez.Drawables.ledge_21, Rez.Drawables.ledge_22,
    Rez.Drawables.girder_20, Rez.Drawables.girder_21, Rez.Drawables.girder_22,
    Rez.Drawables.lintel_20, Rez.Drawables.lintel_21, Rez.Drawables.lintel_22,
    Rez.Drawables.vault_20, Rez.Drawables.vault_21, Rez.Drawables.vault_22,
    Rez.Drawables.arch_20, Rez.Drawables.arch_21, Rez.Drawables.arch_22,
    Rez.Drawables.ashlar_20, Rez.Drawables.ashlar_21, Rez.Drawables.ashlar_22,
    Rez.Drawables.footing_20, Rez.Drawables.footing_21, Rez.Drawables.footing_22,
    Rez.Drawables.flight_20, Rez.Drawables.flight_21, Rez.Drawables.flight_22,
    null, null, null,
    Rez.Drawables.vaults_20, Rez.Drawables.vaults_21, Rez.Drawables.vaults_22,
    Rez.Drawables.ashlars_20, Rez.Drawables.ashlars_21, Rez.Drawables.ashlars_22,
    Rez.Drawables.nave_20, Rez.Drawables.nave_21, Rez.Drawables.nave_22,
    Rez.Drawables.lancet_20, Rez.Drawables.lancet_21, Rez.Drawables.lancet_22,
    Rez.Drawables.balusters_20, Rez.Drawables.balusters_21, Rez.Drawables.balusters_22,
    null, null, null,
    null, null, null,
    null, null, null,
    null, null, null,
    null, null, null,
    Rez.Drawables.casement_20, Rez.Drawables.casement_21, Rez.Drawables.casement_22
    ] as Array<ResourceId?>;
}

// For each part, what light from the left catches at every other slant, above the same for the right.
(:roomy)
function litSheets() as Array<ResourceId?> {
    return [Rez.Drawables.panel_lit, Rez.Drawables.ribs_lit, Rez.Drawables.monitor_lit, Rez.Drawables.vent_lit, Rez.Drawables.brick_lit, Rez.Drawables.tank_lit, Rez.Drawables.rune_lit, Rez.Drawables.crate_lit, Rez.Drawables.door_lit, Rez.Drawables.bulwark_lit, Rez.Drawables.container_lit, Rez.Drawables.crack_lit, Rez.Drawables.ledge_lit, null, null, Rez.Drawables.vault_lit, Rez.Drawables.arch_lit, Rez.Drawables.ashlar_lit, Rez.Drawables.footing_lit, Rez.Drawables.flight_lit, null, null, null, Rez.Drawables.nave_lit, Rez.Drawables.lancet_lit, Rez.Drawables.balusters_lit, null, null, null, null, null, null] as Array<ResourceId?>;
}

function sprites() as Array<ResourceId> {
    return [Rez.Drawables.drone0, Rez.Drawables.drone1, Rez.Drawables.brute0, Rez.Drawables.brute1, Rez.Drawables.brute2, Rez.Drawables.warden0, Rez.Drawables.warden1, Rez.Drawables.health, Rez.Drawables.ammo, Rez.Drawables.key, Rez.Drawables.barrel, Rez.Drawables.gun, Rez.Drawables.rockets, Rez.Drawables.launcher0, Rez.Drawables.launcher1, Rez.Drawables.rocket0, Rez.Drawables.rocket1, Rez.Drawables.turned0, Rez.Drawables.turned1, Rez.Drawables.boom0, Rez.Drawables.boom1, Rez.Drawables.boom2, Rez.Drawables.boom3, Rez.Drawables.boom4, Rez.Drawables.puff, Rez.Drawables.brazier0, Rez.Drawables.brazier1, Rez.Drawables.brazier2, Rez.Drawables.lamp] as Array<ResourceId>;
}

// Each level's floor and ceiling, then its raised floor and the ceiling over that.
function grounds() as Array<Array<ResourceId> > {
    return [[Rez.Drawables.floor0, Rez.Drawables.ceiling0], [Rez.Drawables.floor1, Rez.Drawables.ceiling1, Rez.Drawables.raised1, Rez.Drawables.roof1], [Rez.Drawables.floor2, Rez.Drawables.ceiling2], [Rez.Drawables.floor3, Rez.Drawables.ceiling3, Rez.Drawables.raised3], [Rez.Drawables.floor4, Rez.Drawables.ceiling4], [Rez.Drawables.floor5, Rez.Drawables.ceiling5, Rez.Drawables.raised5]] as Array<Array<ResourceId> >;
}

function levelNames() as Array<String> {
    return ["INTAKE", "THE YARD", "GOO WORKS", "THE CELLAR", "THE CORE", "THE HALL"] as Array<String>;
}

function levels() as Array<ResourceId> {
    return [Rez.JsonData.Level0, Rez.JsonData.Level1, Rez.JsonData.Level2, Rez.JsonData.Level3, Rez.JsonData.Level4, Rez.JsonData.Level5] as Array<ResourceId>;
}

// Each level's books in pieces, as loading one takes twice its size.
function shelves() as Array<Array<ResourceId> > {
    return [[Rez.JsonData.Books00, Rez.JsonData.Books01, Rez.JsonData.Books02], [Rez.JsonData.Books10, Rez.JsonData.Books11, Rez.JsonData.Books12], [Rez.JsonData.Books20, Rez.JsonData.Books21, Rez.JsonData.Books22], [Rez.JsonData.Books30, Rez.JsonData.Books31, Rez.JsonData.Books32], [Rez.JsonData.Books40, Rez.JsonData.Books41, Rez.JsonData.Books42], [Rez.JsonData.Books50, Rez.JsonData.Books51, Rez.JsonData.Books52]] as Array<Array<ResourceId> >;
}
