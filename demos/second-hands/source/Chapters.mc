import Toybox.Lang;

// Who is on stage, as [character, x, height] from back to front, and how long a note takes to arrive.
module Chapters {
    const COUNT = 5;
    const TITLES = ["Four Dollar Strings", "Rattlebones", "Undertow", "Sixty Beats a Minute", "Last Second"] as Array<String>;
    const TRAVEL = [1700, 1450, 1450, 1300, 1400] as Array<Number>;
    const STAGE = [
        [],
        [[KNUCKLES, 233]],
        [[KNUCKLES, 175], [MARLA, 300]],
        [[KNUCKLES, 125], [REVEREND, 345], [QUARTZ, 235]],
        [[REVEREND, 110], [KNUCKLES, 190], [MARLA, 360], [DOT, 275]]
    ] as Array<Array<Array<Number> > >;

    function backdrop(chapter as Number) as ResourceId {
        return [Rez.Drawables.Stage1, Rez.Drawables.Stage2, Rez.Drawables.Stage3, Rez.Drawables.Stage4, Rez.Drawables.Stage5][chapter] as ResourceId;
    }

    function chart(chapter as Number, hard as Boolean) as ResourceId {
        return (hard
            ? [Rez.JsonData.ChartShopHard, Rez.JsonData.ChartRattleHard, Rez.JsonData.ChartUnderHard, Rez.JsonData.ChartQuartzHard, Rez.JsonData.ChartLastHard]
            : [Rez.JsonData.ChartShop, Rez.JsonData.ChartRattle, Rez.JsonData.ChartUnder, Rez.JsonData.ChartQuartz, Rez.JsonData.ChartLast])[chapter] as ResourceId;
    }

    function clips(chapter as Number, hard as Boolean) as Array<ResourceId> {
        if (chapter == 0) { return hard ? Clips.clipsShopHard() : Clips.clipsShop(); }
        if (chapter == 1) { return hard ? Clips.clipsRattleHard() : Clips.clipsRattle(); }
        if (chapter == 2) { return hard ? Clips.clipsUnderHard() : Clips.clipsUnder(); }
        if (chapter == 3) { return hard ? Clips.clipsQuartzHard() : Clips.clipsQuartz(); }
        return hard ? Clips.clipsLastHard() : Clips.clipsLast();
    }

    function poses(who as Number) as [ResourceId, ResourceId] {
        return [
            [Rez.Drawables.DrummerA, Rez.Drawables.DrummerB], [Rez.Drawables.BassistA, Rez.Drawables.BassistB],
            [Rez.Drawables.OrganistA, Rez.Drawables.OrganistB], [Rez.Drawables.SingerA, Rez.Drawables.SingerB],
            [Rez.Drawables.QuartzA, Rez.Drawables.QuartzB]
        ][who] as [ResourceId, ResourceId];
    }

    function face(who as Number) as ResourceId {
        return [Rez.Drawables.FaceDrummer, Rez.Drawables.FaceBassist, Rez.Drawables.FaceOrganist, Rez.Drawables.FaceSinger, Rez.Drawables.FaceQuartz][who] as ResourceId;
    }
}
