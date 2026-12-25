// Written by art/sounds.ts. A sound can't cut short one that comes after it here.
import Toybox.Lang;

enum { CUE_NONE = -1, CUE_DRIP, CUE_PLINK, CUE_MOAN, CUE_SOFT, CUE_BOOT, CUE_HEEL, CUE_BUMP, CUE_BREATH, CUE_STRIKE, CUE_SNUFF, CUE_PAPER, CUE_OIL, CUE_KEY, CUE_LOCKED, CUE_TICK_FAR, CUE_DRAG_FAR, CUE_TICK_MID, CUE_DRAG_MID, CUE_CREAK, CUE_TICK_NEAR, CUE_DRAG_NEAR, CUE_NOTICE, CUE_LUNGE, CUE_CLIMB, CUE_CAUGHT, CUE_DAWN, CUE_SILENCE }

const CUE_MS = [750, 700, 1900, 140, 340, 340, 250, 1300, 550, 400, 400, 500, 800, 450, 600, 750, 650, 750, 950, 700, 800, 900, 850, 1400, 1600, 2200, 50] as Array<Number>;

function clips() as Array<ResourceId> {
    return [Rez.Audios.Drip, Rez.Audios.Plink, Rez.Audios.Moan, Rez.Audios.Soft, Rez.Audios.Boot, Rez.Audios.Heel, Rez.Audios.Bump, Rez.Audios.Breath, Rez.Audios.Strike, Rez.Audios.Snuff, Rez.Audios.Paper, Rez.Audios.Oil, Rez.Audios.Key, Rez.Audios.Locked, Rez.Audios.TickFar, Rez.Audios.DragFar, Rez.Audios.TickMid, Rez.Audios.DragMid, Rez.Audios.Creak, Rez.Audios.TickNear, Rez.Audios.DragNear, Rez.Audios.Notice, Rez.Audios.Lunge, Rez.Audios.Climb, Rez.Audios.Caught, Rez.Audios.Dawn, Rez.Audios.Silence] as Array<ResourceId>;
}
