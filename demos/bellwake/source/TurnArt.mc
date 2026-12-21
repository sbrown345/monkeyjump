import Toybox.Lang;

module TurnArt {
    const STEPS = 6;
    const STRIDE = 2;
    var ids as Array<ResourceId> = [
        Rez.Drawables.Turn0, Rez.Drawables.Turn2, Rez.Drawables.Turn4, Rez.Drawables.Turn6,
        Rez.Drawables.Turn8, Rez.Drawables.Turn10, Rez.Drawables.Turn12, Rez.Drawables.Turn14,
        Rez.Drawables.Turn16, Rez.Drawables.Turn18, Rez.Drawables.Turn20, Rez.Drawables.Turn22,
        Rez.Drawables.Turn24, Rez.Drawables.Turn26, Rez.Drawables.Turn28, Rez.Drawables.Turn30,
        Rez.Drawables.Turn32, Rez.Drawables.Turn34, Rez.Drawables.Turn36, Rez.Drawables.Turn38,
        Rez.Drawables.Turn40, Rez.Drawables.Turn42, Rez.Drawables.Turn44, Rez.Drawables.Turn46,
        Rez.Drawables.Turn48, Rez.Drawables.Turn50, Rez.Drawables.Turn52, Rez.Drawables.Turn54,
        Rez.Drawables.Turn56, Rez.Drawables.Turn58, Rez.Drawables.Turn60, Rez.Drawables.Turn62,
        Rez.Drawables.Turn64, Rez.Drawables.Turn66, Rez.Drawables.Turn68, Rez.Drawables.Turn70,
        Rez.Drawables.Turn72, Rez.Drawables.Turn74, Rez.Drawables.Turn76, Rez.Drawables.Turn78,
        Rez.Drawables.Turn80, Rez.Drawables.Turn82, Rez.Drawables.Turn84, Rez.Drawables.Turn86,
        Rez.Drawables.Turn88, Rez.Drawables.Turn90, Rez.Drawables.Turn92, Rez.Drawables.Turn94,
        Rez.Drawables.Turn96, Rez.Drawables.Turn98, Rez.Drawables.Turn100, Rez.Drawables.Turn102,
        Rez.Drawables.Turn104, Rez.Drawables.Turn106, Rez.Drawables.Turn108, Rez.Drawables.Turn110,
        Rez.Drawables.Turn112, Rez.Drawables.Turn114, Rez.Drawables.Turn116, Rez.Drawables.Turn118,
        Rez.Drawables.Turn120, Rez.Drawables.Turn122, Rez.Drawables.Turn124, Rez.Drawables.Turn126,
        Rez.Drawables.Turn128, Rez.Drawables.Turn130, Rez.Drawables.Turn132, Rez.Drawables.Turn134,
        Rez.Drawables.Turn136, Rez.Drawables.Turn138, Rez.Drawables.Turn140, Rez.Drawables.Turn142
    ] as Array<ResourceId>;
    var hills as Array<ResourceId> = [
        Rez.Drawables.Slope0, Rez.Drawables.Slope1, Rez.Drawables.Slope2, Rez.Drawables.Slope3,
        Rez.Drawables.Slope4, Rez.Drawables.Slope5, Rez.Drawables.Slope6, Rez.Drawables.Slope7,
        Rez.Drawables.Slope8, Rez.Drawables.Slope9, Rez.Drawables.Slope10, Rez.Drawables.Slope11,
        Rez.Drawables.Slope12, Rez.Drawables.Slope13, Rez.Drawables.Slope14, Rez.Drawables.Slope15,
        Rez.Drawables.Slope16, Rez.Drawables.Slope17, Rez.Drawables.Slope18, Rez.Drawables.Slope19,
        Rez.Drawables.Slope20, Rez.Drawables.Slope21, Rez.Drawables.Slope22, Rez.Drawables.Slope23,
        Rez.Drawables.Slope24, Rez.Drawables.Slope25, Rez.Drawables.Slope26, Rez.Drawables.Slope27,
        Rez.Drawables.Slope28, Rez.Drawables.Slope29, Rez.Drawables.Slope30, Rez.Drawables.Slope31,
        Rez.Drawables.Slope32, Rez.Drawables.Slope33, Rez.Drawables.Slope34, Rez.Drawables.Slope35,
        Rez.Drawables.Slope36, Rez.Drawables.Slope37, Rez.Drawables.Slope38, Rez.Drawables.Slope39,
        Rez.Drawables.Slope40, Rez.Drawables.Slope41, Rez.Drawables.Slope42, Rez.Drawables.Slope43,
        Rez.Drawables.Slope44, Rez.Drawables.Slope45, Rez.Drawables.Slope46, Rez.Drawables.Slope47,
        Rez.Drawables.Slope48, Rez.Drawables.Slope49, Rez.Drawables.Slope50, Rez.Drawables.Slope51,
        Rez.Drawables.Slope52, Rez.Drawables.Slope53, Rez.Drawables.Slope54, Rez.Drawables.Slope55,
        Rez.Drawables.Slope56, Rez.Drawables.Slope57, Rez.Drawables.Slope58, Rez.Drawables.Slope59,
        Rez.Drawables.Slope60, Rez.Drawables.Slope61, Rez.Drawables.Slope62, Rez.Drawables.Slope63,
        Rez.Drawables.Slope64, Rez.Drawables.Slope65, Rez.Drawables.Slope66, Rez.Drawables.Slope67,
        Rez.Drawables.Slope68, Rez.Drawables.Slope69, Rez.Drawables.Slope70, Rez.Drawables.Slope71
    ] as Array<ResourceId>;
}
