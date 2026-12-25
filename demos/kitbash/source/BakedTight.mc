// Written by art/fenix7x/bake.ts.
import Toybox.Lang;

(:tight) const PACKED = true;
(:tight) const PLANE_SHRINK = 2;
(:tight) const SHEET_WIDE = [36, 27, 18] as Array<Number>;
(:tight) const MIDDLE_WIDE = 27;
(:tight) const SMALL_WIDE = 18;
(:tight) const SHEET_TALL = [[60, 60, 60, 60, 60, 60, 60, 26, 60, 60, 40, 60, 40, 40, 30, 80, 80, 60, 40, 40, 58, 60, 60, 60, 60, 26, 60, 60, 60, 26, 60, 60], [48, 48, 48, 48, 48, 48, 48, 20, 48, 48, 32, 48, 32, 32, 24, 48, 48, 48, 32, 32, 46, 48, 48, 48, 48, 20, 48, 48, 48, 20, 48, 48], [24, 24, 24, 24, 24, 24, 24, 10, 24, 24, 16, 24, 16, 16, 12, 24, 24, 24, 16, 16, 23, 24, 24, 24, 24, 10, 24, 24, 24, 10, 24, 24]] as Array<Array<Number> >;
(:tight) const TREAD_WIDE = 96;
(:tight) const TREAD_TALL = 16;
(:tight) const RISER_WIDE = 96;
(:tight) const RISER_TALL = 10;
(:tight) const SKY_WIDE = 512;
(:tight) const SKY_TALL = 57;
(:tight) const SPRITE_WIDE = [38, 38, 35, 35, 35, 53, 53, 22, 22, 14, 29, 66, 29, 77, 77, 38, 38, 38, 38, 58, 58, 58, 58, 58, 19, 43, 43, 43, 38] as Array<Number>;
(:tight) const SPRITE_TALL = [33, 33, 41, 41, 41, 45, 45, 19, 19, 22, 43, 132, 34, 112, 112, 44, 44, 16, 16, 58, 58, 58, 58, 58, 20, 76, 76, 76, 43] as Array<Number>;

(:tight)
function litSheets() as Array<ResourceId?> {
    return new Array<ResourceId?>[TALLNESS.size()];
}
