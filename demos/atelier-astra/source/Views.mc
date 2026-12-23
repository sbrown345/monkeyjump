import Toybox.Lang;
import Toybox.WatchUi;

const STOPS = 64;

const ARC = 16;

const EXTENT = 24;

const GRID = 4;

const INNER_RADIUS = 3.0f;

const TAP_WIDTH = 72;

const PREVIEW_WIDTH = 24;

const ROWS = 39;

const CAST_SIZE = 28;

function costume(i as Number) as ResourceId {
    if (i < 14) {
        if (i < 7) {
            if (i < 3) {
                if (i < 1) {
                    return Rez.Drawables.Ember;
                }
                if (i < 2) {
                    return Rez.Drawables.Aurora;
                }
                return Rez.Drawables.Rose;
            }
            if (i < 5) {
                if (i < 4) {
                    return Rez.Drawables.Shade;
                }
                return Rez.Drawables.Scout0;
            }
            if (i < 6) {
                return Rez.Drawables.Scout1;
            }
            return Rez.Drawables.Scout2;
        }
        if (i < 10) {
            if (i < 8) {
                return Rez.Drawables.Scout3;
            }
            if (i < 9) {
                return Rez.Drawables.Scout4;
            }
            return Rez.Drawables.Scout5;
        }
        if (i < 12) {
            if (i < 11) {
                return Rez.Drawables.Scout6;
            }
            return Rez.Drawables.Scout7;
        }
        if (i < 13) {
            return Rez.Drawables.Scout8;
        }
        return Rez.Drawables.Scout9;
    }
    if (i < 21) {
        if (i < 17) {
            if (i < 15) {
                return Rez.Drawables.Scout10;
            }
            if (i < 16) {
                return Rez.Drawables.Scout11;
            }
            return Rez.Drawables.Scout12;
        }
        if (i < 19) {
            if (i < 18) {
                return Rez.Drawables.Scout13;
            }
            return Rez.Drawables.Scout14;
        }
        if (i < 20) {
            return Rez.Drawables.Scout15;
        }
        return Rez.Drawables.Scout16;
    }
    if (i < 24) {
        if (i < 22) {
            return Rez.Drawables.Scout17;
        }
        if (i < 23) {
            return Rez.Drawables.Scout18;
        }
        return Rez.Drawables.Scout19;
    }
    if (i < 26) {
        if (i < 25) {
            return Rez.Drawables.Scout20;
        }
        return Rez.Drawables.Scout21;
    }
    if (i < 27) {
        return Rez.Drawables.Scout22;
    }
    return Rez.Drawables.Scout23;
}

(:extendedCode)
function pictures(key as Number) as Array<ResourceId> {
    if (key < 96) {
        if (key < 48) {
            if (key < 24) {
                if (key < 12) {
                    if (key < 6) {
                        if (key < 3) {
                            if (key < 1) {
                                return [Rez.Drawables.View0, Rez.Drawables.Detail0Row0, Rez.Drawables.Detail0Row39, Rez.Drawables.Detail0Row78, Rez.Drawables.Detail0Row117, Rez.Drawables.Detail0Row156, Rez.Drawables.Detail0Row195, Rez.Drawables.Detail0Row234, Rez.Drawables.Detail0Row273, Rez.Drawables.Detail0Row312, Rez.Drawables.Detail0Row351, Rez.Drawables.Detail0Row390, Rez.Drawables.Detail0Row429, Rez.Drawables.Light0Row0, Rez.Drawables.Light0Row39, Rez.Drawables.Light0Row78, Rez.Drawables.Light0Row117, Rez.Drawables.Light0Row156, Rez.Drawables.Light0Row195, Rez.Drawables.Light0Row234, Rez.Drawables.Light0Row273, Rez.Drawables.Light0Row312, Rez.Drawables.Light0Row351, Rez.Drawables.Light0Row390, Rez.Drawables.Light0Row429, Rez.Drawables.Ray0Row0, Rez.Drawables.Ray0Row1, Rez.Drawables.Ray0Row2, Rez.Drawables.Ray0Row3, Rez.Drawables.Ray0Row4, Rez.Drawables.Ray0Row5, Rez.Drawables.Seal0Row0, Rez.Drawables.Seal0Row1, Rez.Drawables.Seal0Row2, Rez.Drawables.Seal0Row3, Rez.Drawables.Seal0Row4, Rez.Drawables.Seal0Row5, Rez.Drawables.Seal0Row6, Rez.Drawables.Seal0Row7];
                            }
                            if (key < 2) {
                                return [Rez.Drawables.View1];
                            }
                            return [Rez.Drawables.View2];
                        }
                        if (key < 4) {
                            return [Rez.Drawables.View3];
                        }
                        if (key < 5) {
                            return [Rez.Drawables.View4];
                        }
                        return [Rez.Drawables.View5];
                    }
                    if (key < 9) {
                        if (key < 7) {
                            return [Rez.Drawables.View6];
                        }
                        if (key < 8) {
                            return [Rez.Drawables.View7];
                        }
                        return [Rez.Drawables.View8];
                    }
                    if (key < 10) {
                        return [Rez.Drawables.View9];
                    }
                    if (key < 11) {
                        return [Rez.Drawables.View10];
                    }
                    return [Rez.Drawables.View11];
                }
                if (key < 18) {
                    if (key < 15) {
                        if (key < 13) {
                            return [Rez.Drawables.View12];
                        }
                        if (key < 14) {
                            return [Rez.Drawables.View13];
                        }
                        return [Rez.Drawables.View14];
                    }
                    if (key < 16) {
                        return [Rez.Drawables.View15];
                    }
                    if (key < 17) {
                        return [Rez.Drawables.View16, Rez.Drawables.Detail16Row0, Rez.Drawables.Detail16Row39, Rez.Drawables.Detail16Row78, Rez.Drawables.Detail16Row117, Rez.Drawables.Detail16Row156, Rez.Drawables.Detail16Row195, Rez.Drawables.Detail16Row234, Rez.Drawables.Detail16Row273, Rez.Drawables.Detail16Row312, Rez.Drawables.Detail16Row351, Rez.Drawables.Detail16Row390, Rez.Drawables.Detail16Row429, Rez.Drawables.Light16Row0, Rez.Drawables.Light16Row39, Rez.Drawables.Light16Row78, Rez.Drawables.Light16Row117, Rez.Drawables.Light16Row156, Rez.Drawables.Light16Row195, Rez.Drawables.Light16Row234, Rez.Drawables.Light16Row273, Rez.Drawables.Light16Row312, Rez.Drawables.Light16Row351, Rez.Drawables.Light16Row390, Rez.Drawables.Light16Row429, Rez.Drawables.Ray16Row0, Rez.Drawables.Ray16Row1, Rez.Drawables.Ray16Row2, Rez.Drawables.Ray16Row3, Rez.Drawables.Ray16Row4, Rez.Drawables.Ray16Row5, Rez.Drawables.Seal16Row0, Rez.Drawables.Seal16Row1, Rez.Drawables.Seal16Row2, Rez.Drawables.Seal16Row3, Rez.Drawables.Seal16Row4, Rez.Drawables.Seal16Row5, Rez.Drawables.Seal16Row6, Rez.Drawables.Seal16Row7];
                    }
                    return [Rez.Drawables.View17];
                }
                if (key < 21) {
                    if (key < 19) {
                        return [Rez.Drawables.View18];
                    }
                    if (key < 20) {
                        return [Rez.Drawables.View19];
                    }
                    return [Rez.Drawables.View20];
                }
                if (key < 22) {
                    return [Rez.Drawables.View21];
                }
                if (key < 23) {
                    return [Rez.Drawables.View22];
                }
                return [Rez.Drawables.View23];
            }
            if (key < 36) {
                if (key < 30) {
                    if (key < 27) {
                        if (key < 25) {
                            return [Rez.Drawables.View24];
                        }
                        if (key < 26) {
                            return [Rez.Drawables.View25];
                        }
                        return [Rez.Drawables.View26];
                    }
                    if (key < 28) {
                        return [Rez.Drawables.View27];
                    }
                    if (key < 29) {
                        return [Rez.Drawables.View28];
                    }
                    return [Rez.Drawables.View29];
                }
                if (key < 33) {
                    if (key < 31) {
                        return [Rez.Drawables.View30];
                    }
                    if (key < 32) {
                        return [Rez.Drawables.View31];
                    }
                    return [Rez.Drawables.View32, Rez.Drawables.Detail32Row0, Rez.Drawables.Detail32Row39, Rez.Drawables.Detail32Row78, Rez.Drawables.Detail32Row117, Rez.Drawables.Detail32Row156, Rez.Drawables.Detail32Row195, Rez.Drawables.Detail32Row234, Rez.Drawables.Detail32Row273, Rez.Drawables.Detail32Row312, Rez.Drawables.Detail32Row351, Rez.Drawables.Detail32Row390, Rez.Drawables.Detail32Row429, Rez.Drawables.Light32Row0, Rez.Drawables.Light32Row39, Rez.Drawables.Light32Row78, Rez.Drawables.Light32Row117, Rez.Drawables.Light32Row156, Rez.Drawables.Light32Row195, Rez.Drawables.Light32Row234, Rez.Drawables.Light32Row273, Rez.Drawables.Light32Row312, Rez.Drawables.Light32Row351, Rez.Drawables.Light32Row390, Rez.Drawables.Light32Row429, Rez.Drawables.Ray32Row0, Rez.Drawables.Ray32Row1, Rez.Drawables.Ray32Row2, Rez.Drawables.Ray32Row3, Rez.Drawables.Ray32Row4, Rez.Drawables.Ray32Row5, Rez.Drawables.Seal32Row0, Rez.Drawables.Seal32Row1, Rez.Drawables.Seal32Row2, Rez.Drawables.Seal32Row3, Rez.Drawables.Seal32Row4, Rez.Drawables.Seal32Row5, Rez.Drawables.Seal32Row6, Rez.Drawables.Seal32Row7];
                }
                if (key < 34) {
                    return [Rez.Drawables.View33];
                }
                if (key < 35) {
                    return [Rez.Drawables.View34];
                }
                return [Rez.Drawables.View35];
            }
            if (key < 42) {
                if (key < 39) {
                    if (key < 37) {
                        return [Rez.Drawables.View36];
                    }
                    if (key < 38) {
                        return [Rez.Drawables.View37];
                    }
                    return [Rez.Drawables.View38];
                }
                if (key < 40) {
                    return [Rez.Drawables.View39];
                }
                if (key < 41) {
                    return [Rez.Drawables.View40];
                }
                return [Rez.Drawables.View41];
            }
            if (key < 45) {
                if (key < 43) {
                    return [Rez.Drawables.View42];
                }
                if (key < 44) {
                    return [Rez.Drawables.View43];
                }
                return [Rez.Drawables.View44];
            }
            if (key < 46) {
                return [Rez.Drawables.View45];
            }
            if (key < 47) {
                return [Rez.Drawables.View46];
            }
            return [Rez.Drawables.View47];
        }
        if (key < 72) {
            if (key < 60) {
                if (key < 54) {
                    if (key < 51) {
                        if (key < 49) {
                            return [Rez.Drawables.View48, Rez.Drawables.Detail48Row0, Rez.Drawables.Detail48Row39, Rez.Drawables.Detail48Row78, Rez.Drawables.Detail48Row117, Rez.Drawables.Detail48Row156, Rez.Drawables.Detail48Row195, Rez.Drawables.Detail48Row234, Rez.Drawables.Detail48Row273, Rez.Drawables.Detail48Row312, Rez.Drawables.Detail48Row351, Rez.Drawables.Detail48Row390, Rez.Drawables.Detail48Row429, Rez.Drawables.Light48Row0, Rez.Drawables.Light48Row39, Rez.Drawables.Light48Row78, Rez.Drawables.Light48Row117, Rez.Drawables.Light48Row156, Rez.Drawables.Light48Row195, Rez.Drawables.Light48Row234, Rez.Drawables.Light48Row273, Rez.Drawables.Light48Row312, Rez.Drawables.Light48Row351, Rez.Drawables.Light48Row390, Rez.Drawables.Light48Row429, Rez.Drawables.Ray48Row0, Rez.Drawables.Ray48Row1, Rez.Drawables.Ray48Row2, Rez.Drawables.Ray48Row3, Rez.Drawables.Ray48Row4, Rez.Drawables.Ray48Row5, Rez.Drawables.Seal48Row0, Rez.Drawables.Seal48Row1, Rez.Drawables.Seal48Row2, Rez.Drawables.Seal48Row3, Rez.Drawables.Seal48Row4, Rez.Drawables.Seal48Row5, Rez.Drawables.Seal48Row6, Rez.Drawables.Seal48Row7];
                        }
                        if (key < 50) {
                            return [Rez.Drawables.View49];
                        }
                        return [Rez.Drawables.View50];
                    }
                    if (key < 52) {
                        return [Rez.Drawables.View51];
                    }
                    if (key < 53) {
                        return [Rez.Drawables.View52];
                    }
                    return [Rez.Drawables.View53];
                }
                if (key < 57) {
                    if (key < 55) {
                        return [Rez.Drawables.View54];
                    }
                    if (key < 56) {
                        return [Rez.Drawables.View55];
                    }
                    return [Rez.Drawables.View56];
                }
                if (key < 58) {
                    return [Rez.Drawables.View57];
                }
                if (key < 59) {
                    return [Rez.Drawables.View58];
                }
                return [Rez.Drawables.View59];
            }
            if (key < 66) {
                if (key < 63) {
                    if (key < 61) {
                        return [Rez.Drawables.View60];
                    }
                    if (key < 62) {
                        return [Rez.Drawables.View61];
                    }
                    return [Rez.Drawables.View62];
                }
                if (key < 64) {
                    return [Rez.Drawables.View63];
                }
                if (key < 65) {
                    return [Rez.Drawables.View64, Rez.Drawables.Detail64Row0, Rez.Drawables.Detail64Row39, Rez.Drawables.Detail64Row78, Rez.Drawables.Detail64Row117, Rez.Drawables.Detail64Row156, Rez.Drawables.Detail64Row195, Rez.Drawables.Detail64Row234, Rez.Drawables.Detail64Row273, Rez.Drawables.Detail64Row312, Rez.Drawables.Detail64Row351, Rez.Drawables.Detail64Row390, Rez.Drawables.Detail64Row429, Rez.Drawables.Light64Row0, Rez.Drawables.Light64Row39, Rez.Drawables.Light64Row78, Rez.Drawables.Light64Row117, Rez.Drawables.Light64Row156, Rez.Drawables.Light64Row195, Rez.Drawables.Light64Row234, Rez.Drawables.Light64Row273, Rez.Drawables.Light64Row312, Rez.Drawables.Light64Row351, Rez.Drawables.Light64Row390, Rez.Drawables.Light64Row429, Rez.Drawables.Ray64Row0, Rez.Drawables.Ray64Row1, Rez.Drawables.Ray64Row2, Rez.Drawables.Ray64Row3, Rez.Drawables.Ray64Row4, Rez.Drawables.Ray64Row5, Rez.Drawables.Seal64Row0, Rez.Drawables.Seal64Row1, Rez.Drawables.Seal64Row2, Rez.Drawables.Seal64Row3, Rez.Drawables.Seal64Row4, Rez.Drawables.Seal64Row5, Rez.Drawables.Seal64Row6, Rez.Drawables.Seal64Row7];
                }
                return [Rez.Drawables.View65];
            }
            if (key < 69) {
                if (key < 67) {
                    return [Rez.Drawables.View66];
                }
                if (key < 68) {
                    return [Rez.Drawables.View67];
                }
                return [Rez.Drawables.View68];
            }
            if (key < 70) {
                return [Rez.Drawables.View69];
            }
            if (key < 71) {
                return [Rez.Drawables.View70];
            }
            return [Rez.Drawables.View71];
        }
        if (key < 84) {
            if (key < 78) {
                if (key < 75) {
                    if (key < 73) {
                        return [Rez.Drawables.View72];
                    }
                    if (key < 74) {
                        return [Rez.Drawables.View73];
                    }
                    return [Rez.Drawables.View74];
                }
                if (key < 76) {
                    return [Rez.Drawables.View75];
                }
                if (key < 77) {
                    return [Rez.Drawables.View76];
                }
                return [Rez.Drawables.View77];
            }
            if (key < 81) {
                if (key < 79) {
                    return [Rez.Drawables.View78];
                }
                if (key < 80) {
                    return [Rez.Drawables.View79];
                }
                return [Rez.Drawables.View80, Rez.Drawables.Detail80Row0, Rez.Drawables.Detail80Row39, Rez.Drawables.Detail80Row78, Rez.Drawables.Detail80Row117, Rez.Drawables.Detail80Row156, Rez.Drawables.Detail80Row195, Rez.Drawables.Detail80Row234, Rez.Drawables.Detail80Row273, Rez.Drawables.Detail80Row312, Rez.Drawables.Detail80Row351, Rez.Drawables.Detail80Row390, Rez.Drawables.Detail80Row429, Rez.Drawables.Light80Row0, Rez.Drawables.Light80Row39, Rez.Drawables.Light80Row78, Rez.Drawables.Light80Row117, Rez.Drawables.Light80Row156, Rez.Drawables.Light80Row195, Rez.Drawables.Light80Row234, Rez.Drawables.Light80Row273, Rez.Drawables.Light80Row312, Rez.Drawables.Light80Row351, Rez.Drawables.Light80Row390, Rez.Drawables.Light80Row429, Rez.Drawables.Ray80Row0, Rez.Drawables.Ray80Row1, Rez.Drawables.Ray80Row2, Rez.Drawables.Ray80Row3, Rez.Drawables.Ray80Row4, Rez.Drawables.Ray80Row5, Rez.Drawables.Seal80Row0, Rez.Drawables.Seal80Row1, Rez.Drawables.Seal80Row2, Rez.Drawables.Seal80Row3, Rez.Drawables.Seal80Row4, Rez.Drawables.Seal80Row5, Rez.Drawables.Seal80Row6, Rez.Drawables.Seal80Row7];
            }
            if (key < 82) {
                return [Rez.Drawables.View81];
            }
            if (key < 83) {
                return [Rez.Drawables.View82];
            }
            return [Rez.Drawables.View83];
        }
        if (key < 90) {
            if (key < 87) {
                if (key < 85) {
                    return [Rez.Drawables.View84];
                }
                if (key < 86) {
                    return [Rez.Drawables.View85];
                }
                return [Rez.Drawables.View86];
            }
            if (key < 88) {
                return [Rez.Drawables.View87];
            }
            if (key < 89) {
                return [Rez.Drawables.View88];
            }
            return [Rez.Drawables.View89];
        }
        if (key < 93) {
            if (key < 91) {
                return [Rez.Drawables.View90];
            }
            if (key < 92) {
                return [Rez.Drawables.View91];
            }
            return [Rez.Drawables.View92];
        }
        if (key < 94) {
            return [Rez.Drawables.View93];
        }
        if (key < 95) {
            return [Rez.Drawables.View94];
        }
        return [Rez.Drawables.View95];
    }
    if (key < 144) {
        if (key < 120) {
            if (key < 108) {
                if (key < 102) {
                    if (key < 99) {
                        if (key < 97) {
                            return [Rez.Drawables.View96, Rez.Drawables.Detail96Row0, Rez.Drawables.Detail96Row39, Rez.Drawables.Detail96Row78, Rez.Drawables.Detail96Row117, Rez.Drawables.Detail96Row156, Rez.Drawables.Detail96Row195, Rez.Drawables.Detail96Row234, Rez.Drawables.Detail96Row273, Rez.Drawables.Detail96Row312, Rez.Drawables.Detail96Row351, Rez.Drawables.Detail96Row390, Rez.Drawables.Detail96Row429, Rez.Drawables.Light96Row0, Rez.Drawables.Light96Row39, Rez.Drawables.Light96Row78, Rez.Drawables.Light96Row117, Rez.Drawables.Light96Row156, Rez.Drawables.Light96Row195, Rez.Drawables.Light96Row234, Rez.Drawables.Light96Row273, Rez.Drawables.Light96Row312, Rez.Drawables.Light96Row351, Rez.Drawables.Light96Row390, Rez.Drawables.Light96Row429, Rez.Drawables.Ray96Row0, Rez.Drawables.Ray96Row1, Rez.Drawables.Ray96Row2, Rez.Drawables.Ray96Row3, Rez.Drawables.Ray96Row4, Rez.Drawables.Ray96Row5, Rez.Drawables.Seal96Row0, Rez.Drawables.Seal96Row1, Rez.Drawables.Seal96Row2, Rez.Drawables.Seal96Row3, Rez.Drawables.Seal96Row4, Rez.Drawables.Seal96Row5, Rez.Drawables.Seal96Row6, Rez.Drawables.Seal96Row7];
                        }
                        if (key < 98) {
                            return [Rez.Drawables.View97];
                        }
                        return [Rez.Drawables.View98];
                    }
                    if (key < 100) {
                        return [Rez.Drawables.View99];
                    }
                    if (key < 101) {
                        return [Rez.Drawables.View100];
                    }
                    return [Rez.Drawables.View101];
                }
                if (key < 105) {
                    if (key < 103) {
                        return [Rez.Drawables.View102];
                    }
                    if (key < 104) {
                        return [Rez.Drawables.View103];
                    }
                    return [Rez.Drawables.View104];
                }
                if (key < 106) {
                    return [Rez.Drawables.View105];
                }
                if (key < 107) {
                    return [Rez.Drawables.View106];
                }
                return [Rez.Drawables.View107];
            }
            if (key < 114) {
                if (key < 111) {
                    if (key < 109) {
                        return [Rez.Drawables.View108];
                    }
                    if (key < 110) {
                        return [Rez.Drawables.View109];
                    }
                    return [Rez.Drawables.View110];
                }
                if (key < 112) {
                    return [Rez.Drawables.View111];
                }
                if (key < 113) {
                    return [Rez.Drawables.View112, Rez.Drawables.Detail112Row0, Rez.Drawables.Detail112Row39, Rez.Drawables.Detail112Row78, Rez.Drawables.Detail112Row117, Rez.Drawables.Detail112Row156, Rez.Drawables.Detail112Row195, Rez.Drawables.Detail112Row234, Rez.Drawables.Detail112Row273, Rez.Drawables.Detail112Row312, Rez.Drawables.Detail112Row351, Rez.Drawables.Detail112Row390, Rez.Drawables.Detail112Row429, Rez.Drawables.Light112Row0, Rez.Drawables.Light112Row39, Rez.Drawables.Light112Row78, Rez.Drawables.Light112Row117, Rez.Drawables.Light112Row156, Rez.Drawables.Light112Row195, Rez.Drawables.Light112Row234, Rez.Drawables.Light112Row273, Rez.Drawables.Light112Row312, Rez.Drawables.Light112Row351, Rez.Drawables.Light112Row390, Rez.Drawables.Light112Row429, Rez.Drawables.Ray112Row0, Rez.Drawables.Ray112Row1, Rez.Drawables.Ray112Row2, Rez.Drawables.Ray112Row3, Rez.Drawables.Ray112Row4, Rez.Drawables.Ray112Row5, Rez.Drawables.Seal112Row0, Rez.Drawables.Seal112Row1, Rez.Drawables.Seal112Row2, Rez.Drawables.Seal112Row3, Rez.Drawables.Seal112Row4, Rez.Drawables.Seal112Row5, Rez.Drawables.Seal112Row6, Rez.Drawables.Seal112Row7];
                }
                return [Rez.Drawables.View113];
            }
            if (key < 117) {
                if (key < 115) {
                    return [Rez.Drawables.View114];
                }
                if (key < 116) {
                    return [Rez.Drawables.View115];
                }
                return [Rez.Drawables.View116];
            }
            if (key < 118) {
                return [Rez.Drawables.View117];
            }
            if (key < 119) {
                return [Rez.Drawables.View118];
            }
            return [Rez.Drawables.View119];
        }
        if (key < 132) {
            if (key < 126) {
                if (key < 123) {
                    if (key < 121) {
                        return [Rez.Drawables.View120];
                    }
                    if (key < 122) {
                        return [Rez.Drawables.View121];
                    }
                    return [Rez.Drawables.View122];
                }
                if (key < 124) {
                    return [Rez.Drawables.View123];
                }
                if (key < 125) {
                    return [Rez.Drawables.View124];
                }
                return [Rez.Drawables.View125];
            }
            if (key < 129) {
                if (key < 127) {
                    return [Rez.Drawables.View126];
                }
                if (key < 128) {
                    return [Rez.Drawables.View127];
                }
                return [Rez.Drawables.View128, Rez.Drawables.Detail128Row0, Rez.Drawables.Detail128Row39, Rez.Drawables.Detail128Row78, Rez.Drawables.Detail128Row117, Rez.Drawables.Detail128Row156, Rez.Drawables.Detail128Row195, Rez.Drawables.Detail128Row234, Rez.Drawables.Detail128Row273, Rez.Drawables.Detail128Row312, Rez.Drawables.Detail128Row351, Rez.Drawables.Detail128Row390, Rez.Drawables.Detail128Row429, Rez.Drawables.Light128Row0, Rez.Drawables.Light128Row39, Rez.Drawables.Light128Row78, Rez.Drawables.Light128Row117, Rez.Drawables.Light128Row156, Rez.Drawables.Light128Row195, Rez.Drawables.Light128Row234, Rez.Drawables.Light128Row273, Rez.Drawables.Light128Row312, Rez.Drawables.Light128Row351, Rez.Drawables.Light128Row390, Rez.Drawables.Light128Row429, Rez.Drawables.Ray128Row0, Rez.Drawables.Ray128Row1, Rez.Drawables.Ray128Row2, Rez.Drawables.Ray128Row3, Rez.Drawables.Ray128Row4, Rez.Drawables.Ray128Row5, Rez.Drawables.Seal128Row0, Rez.Drawables.Seal128Row1, Rez.Drawables.Seal128Row2, Rez.Drawables.Seal128Row3, Rez.Drawables.Seal128Row4, Rez.Drawables.Seal128Row5, Rez.Drawables.Seal128Row6, Rez.Drawables.Seal128Row7];
            }
            if (key < 130) {
                return [Rez.Drawables.View129];
            }
            if (key < 131) {
                return [Rez.Drawables.View130];
            }
            return [Rez.Drawables.View131];
        }
        if (key < 138) {
            if (key < 135) {
                if (key < 133) {
                    return [Rez.Drawables.View132];
                }
                if (key < 134) {
                    return [Rez.Drawables.View133];
                }
                return [Rez.Drawables.View134];
            }
            if (key < 136) {
                return [Rez.Drawables.View135];
            }
            if (key < 137) {
                return [Rez.Drawables.View136];
            }
            return [Rez.Drawables.View137];
        }
        if (key < 141) {
            if (key < 139) {
                return [Rez.Drawables.View138];
            }
            if (key < 140) {
                return [Rez.Drawables.View139];
            }
            return [Rez.Drawables.View140];
        }
        if (key < 142) {
            return [Rez.Drawables.View141];
        }
        if (key < 143) {
            return [Rez.Drawables.View142];
        }
        return [Rez.Drawables.View143];
    }
    if (key < 168) {
        if (key < 156) {
            if (key < 150) {
                if (key < 147) {
                    if (key < 145) {
                        return [Rez.Drawables.View144, Rez.Drawables.Detail144Row0, Rez.Drawables.Detail144Row39, Rez.Drawables.Detail144Row78, Rez.Drawables.Detail144Row117, Rez.Drawables.Detail144Row156, Rez.Drawables.Detail144Row195, Rez.Drawables.Detail144Row234, Rez.Drawables.Detail144Row273, Rez.Drawables.Detail144Row312, Rez.Drawables.Detail144Row351, Rez.Drawables.Detail144Row390, Rez.Drawables.Detail144Row429, Rez.Drawables.Light144Row0, Rez.Drawables.Light144Row39, Rez.Drawables.Light144Row78, Rez.Drawables.Light144Row117, Rez.Drawables.Light144Row156, Rez.Drawables.Light144Row195, Rez.Drawables.Light144Row234, Rez.Drawables.Light144Row273, Rez.Drawables.Light144Row312, Rez.Drawables.Light144Row351, Rez.Drawables.Light144Row390, Rez.Drawables.Light144Row429, Rez.Drawables.Ray144Row0, Rez.Drawables.Ray144Row1, Rez.Drawables.Ray144Row2, Rez.Drawables.Ray144Row3, Rez.Drawables.Ray144Row4, Rez.Drawables.Ray144Row5, Rez.Drawables.Seal144Row0, Rez.Drawables.Seal144Row1, Rez.Drawables.Seal144Row2, Rez.Drawables.Seal144Row3, Rez.Drawables.Seal144Row4, Rez.Drawables.Seal144Row5, Rez.Drawables.Seal144Row6, Rez.Drawables.Seal144Row7];
                    }
                    if (key < 146) {
                        return [Rez.Drawables.View145];
                    }
                    return [Rez.Drawables.View146];
                }
                if (key < 148) {
                    return [Rez.Drawables.View147];
                }
                if (key < 149) {
                    return [Rez.Drawables.View148];
                }
                return [Rez.Drawables.View149];
            }
            if (key < 153) {
                if (key < 151) {
                    return [Rez.Drawables.View150];
                }
                if (key < 152) {
                    return [Rez.Drawables.View151];
                }
                return [Rez.Drawables.View152];
            }
            if (key < 154) {
                return [Rez.Drawables.View153];
            }
            if (key < 155) {
                return [Rez.Drawables.View154];
            }
            return [Rez.Drawables.View155];
        }
        if (key < 162) {
            if (key < 159) {
                if (key < 157) {
                    return [Rez.Drawables.View156];
                }
                if (key < 158) {
                    return [Rez.Drawables.View157];
                }
                return [Rez.Drawables.View158];
            }
            if (key < 160) {
                return [Rez.Drawables.View159];
            }
            if (key < 161) {
                return [Rez.Drawables.View160, Rez.Drawables.Detail160Row0, Rez.Drawables.Detail160Row39, Rez.Drawables.Detail160Row78, Rez.Drawables.Detail160Row117, Rez.Drawables.Detail160Row156, Rez.Drawables.Detail160Row195, Rez.Drawables.Detail160Row234, Rez.Drawables.Detail160Row273, Rez.Drawables.Detail160Row312, Rez.Drawables.Detail160Row351, Rez.Drawables.Detail160Row390, Rez.Drawables.Detail160Row429, Rez.Drawables.Light160Row0, Rez.Drawables.Light160Row39, Rez.Drawables.Light160Row78, Rez.Drawables.Light160Row117, Rez.Drawables.Light160Row156, Rez.Drawables.Light160Row195, Rez.Drawables.Light160Row234, Rez.Drawables.Light160Row273, Rez.Drawables.Light160Row312, Rez.Drawables.Light160Row351, Rez.Drawables.Light160Row390, Rez.Drawables.Light160Row429, Rez.Drawables.Ray160Row0, Rez.Drawables.Ray160Row1, Rez.Drawables.Ray160Row2, Rez.Drawables.Ray160Row3, Rez.Drawables.Ray160Row4, Rez.Drawables.Ray160Row5, Rez.Drawables.Seal160Row0, Rez.Drawables.Seal160Row1, Rez.Drawables.Seal160Row2, Rez.Drawables.Seal160Row3, Rez.Drawables.Seal160Row4, Rez.Drawables.Seal160Row5, Rez.Drawables.Seal160Row6, Rez.Drawables.Seal160Row7];
            }
            return [Rez.Drawables.View161];
        }
        if (key < 165) {
            if (key < 163) {
                return [Rez.Drawables.View162];
            }
            if (key < 164) {
                return [Rez.Drawables.View163];
            }
            return [Rez.Drawables.View164];
        }
        if (key < 166) {
            return [Rez.Drawables.View165];
        }
        if (key < 167) {
            return [Rez.Drawables.View166];
        }
        return [Rez.Drawables.View167];
    }
    if (key < 180) {
        if (key < 174) {
            if (key < 171) {
                if (key < 169) {
                    return [Rez.Drawables.View168];
                }
                if (key < 170) {
                    return [Rez.Drawables.View169];
                }
                return [Rez.Drawables.View170];
            }
            if (key < 172) {
                return [Rez.Drawables.View171];
            }
            if (key < 173) {
                return [Rez.Drawables.View172];
            }
            return [Rez.Drawables.View173];
        }
        if (key < 177) {
            if (key < 175) {
                return [Rez.Drawables.View174];
            }
            if (key < 176) {
                return [Rez.Drawables.View175];
            }
            return [Rez.Drawables.View176, Rez.Drawables.Detail176Row0, Rez.Drawables.Detail176Row39, Rez.Drawables.Detail176Row78, Rez.Drawables.Detail176Row117, Rez.Drawables.Detail176Row156, Rez.Drawables.Detail176Row195, Rez.Drawables.Detail176Row234, Rez.Drawables.Detail176Row273, Rez.Drawables.Detail176Row312, Rez.Drawables.Detail176Row351, Rez.Drawables.Detail176Row390, Rez.Drawables.Detail176Row429, Rez.Drawables.Light176Row0, Rez.Drawables.Light176Row39, Rez.Drawables.Light176Row78, Rez.Drawables.Light176Row117, Rez.Drawables.Light176Row156, Rez.Drawables.Light176Row195, Rez.Drawables.Light176Row234, Rez.Drawables.Light176Row273, Rez.Drawables.Light176Row312, Rez.Drawables.Light176Row351, Rez.Drawables.Light176Row390, Rez.Drawables.Light176Row429, Rez.Drawables.Ray176Row0, Rez.Drawables.Ray176Row1, Rez.Drawables.Ray176Row2, Rez.Drawables.Ray176Row3, Rez.Drawables.Ray176Row4, Rez.Drawables.Ray176Row5, Rez.Drawables.Seal176Row0, Rez.Drawables.Seal176Row1, Rez.Drawables.Seal176Row2, Rez.Drawables.Seal176Row3, Rez.Drawables.Seal176Row4, Rez.Drawables.Seal176Row5, Rez.Drawables.Seal176Row6, Rez.Drawables.Seal176Row7];
        }
        if (key < 178) {
            return [Rez.Drawables.View177];
        }
        if (key < 179) {
            return [Rez.Drawables.View178];
        }
        return [Rez.Drawables.View179];
    }
    if (key < 186) {
        if (key < 183) {
            if (key < 181) {
                return [Rez.Drawables.View180];
            }
            if (key < 182) {
                return [Rez.Drawables.View181];
            }
            return [Rez.Drawables.View182];
        }
        if (key < 184) {
            return [Rez.Drawables.View183];
        }
        if (key < 185) {
            return [Rez.Drawables.View184];
        }
        return [Rez.Drawables.View185];
    }
    if (key < 189) {
        if (key < 187) {
            return [Rez.Drawables.View186];
        }
        if (key < 188) {
            return [Rez.Drawables.View187];
        }
        return [Rez.Drawables.View188];
    }
    if (key < 190) {
        return [Rez.Drawables.View189];
    }
    if (key < 191) {
        return [Rez.Drawables.View190];
    }
    return [Rez.Drawables.View191];
}

(:extendedCode)
function rayPalette(stop as Number, frame as Number) as Array<Number> {
    if (stop < 6) {
        if (stop < 3) {
            if (stop < 1) {
                return ray0(frame);
            }
            if (stop < 2) {
                return ray1(frame);
            }
            return ray2(frame);
        }
        if (stop < 4) {
            return ray3(frame);
        }
        if (stop < 5) {
            return ray4(frame);
        }
        return ray5(frame);
    }
    if (stop < 9) {
        if (stop < 7) {
            return ray6(frame);
        }
        if (stop < 8) {
            return ray7(frame);
        }
        return ray8(frame);
    }
    if (stop < 10) {
        return ray9(frame);
    }
    if (stop < 11) {
        return ray10(frame);
    }
    return ray11(frame);
}

(:extendedCode)
function ray0(frame as Number) as Array<Number> {
    if (frame < 23) {
        if (frame < 11) {
            if (frame < 5) {
                if (frame < 2) {
                    if (frame < 1) {
                        return [-1, 1, 2, 3, 8929356, 2628653, 6840406, 7, 256, 2627873, 2640218, 259, 260, 3154245, 4737422, 2629943, 6299200, 2630193, 8926810, 7873075, 3679836, 517, 518, 531007, 3158888, 3679025, 4727618, 3672859, 772, 2102045, 1798, 775, 2700360, 2169897, 4796490, 3219507, 6378644, 65541, 5855366, 2694191, 1123672, 3744049, 65794, 3214619, 2696540, 2167069, 2169134, 65799, 8985168, 1121857, 4269634, 66051, 5857892, 3225221, 66054, 2715263, 6374192, 3219241, 3746626, 8468331, 4799316, 4798253, 3220286, 66311, 131072, 5913649, 2774114, 8546419, 8541252, 5913701, 2239566, 1181719, 6965608, 2234665, 2236738, 1709355, 4341068, 1708317, 131334, 1184039, 131584, 3811905, 2779770, 8531531, 3804700, 5395093, 131590, 8014399, 6427424, 6953777, 4340586, 131843, 131844, 2234149, 6431566, 9583455, 8069208, 4399161, 3874866, 7547963, 5975132, 198677, 5455982, 5443623, 196864, 3884417, 197898, 5451115, 196868, 4929845, 4403574, 9137511, 7541320, 4932217, 4404826, 5970475, 1780324, 1248789, 2306678, 8606319, 197376, 4420481, 2837338, 7550787, 197380, 3355453, 1773342, 5458767];
                    }
                    return [-1, 1, 2, 3, 8928332, 2628645, 6840406, 7, 256, 2627873, 2639194, 259, 1284, 3154245, 4737422, 2629943, 6299200, 2630193, 8926802, 7874099, 3679836, 517, 518, 531007, 3158888, 3680049, 4727610, 3672859, 772, 2103069, 774, 775, 2700360, 2169897, 4795466, 3744827, 6378644, 65541, 5855366, 2694191, 1123672, 3744049, 65794, 3215643, 2696540, 1642781, 2169134, 65799, 8460880, 1121857, 4270658, 66051, 5856868, 3225213, 66054, 2715263, 6374192, 3220265, 3746626, 7944043, 4275028, 4798253, 3745598, 66311, 131072, 5913649, 2774114, 8545395, 8541244, 5913701, 2240590, 1707031, 6441320, 2234665, 2237770, 2233643, 3816780, 1708317, 131334, 1184039, 131584, 3811905, 2779770, 9055819, 3804700, 4869781, 131590, 8014399, 6427424, 6953777, 4340586, 131843, 131844, 2760501, 6432590, 9583447, 8593496, 4399161, 4398130, 7547963, 6499412, 723997, 5457006, 5443623, 196864, 4408705, 197898, 5451115, 196868, 4929845, 3879286, 9137519, 7541320, 4932217, 4404826, 5446187, 1780324, 1248789, 1782390, 8606319, 197376, 4420489, 2837338, 7026499, 197380, 3878717, 1774366, 5458767];
                }
                if (frame < 3) {
                    return [-1, 1, 2, 3, 8928332, 2627621, 6840406, 7, 256, 2627873, 2638162, 259, 1292, 3154245, 4737422, 2629943, 6299200, 2630193, 8926802, 7874099, 3679836, 517, 518, 531007, 3158888, 3680049, 4726586, 3672859, 772, 2103069, 774, 775, 2700360, 2694185, 4795466, 4269115, 6378644, 65541, 5854342, 3218479, 1123672, 3744049, 65794, 3215643, 2696540, 1642781, 2170158, 65799, 8460880, 1121857, 4271682, 66051, 5856868, 3225213, 66054, 2715263, 6374192, 3220265, 3746626, 7944043, 4274004, 4798253, 3745598, 66311, 131072, 5913649, 2774114, 8545387, 8541244, 5913701, 2242638, 1707039, 6441320, 2235689, 2238794, 2233635, 3291468, 2232605, 131334, 1185063, 131584, 3811905, 2780794, 9054795, 3280412, 4869781, 131590, 8014399, 6427424, 6953777, 4340586, 131843, 131844, 2761533, 6432590, 9583447, 8594520, 4399161, 4398130, 7547963, 6499412, 1774629, 5981302, 5443623, 196864, 4409737, 197898, 5451115, 196868, 4405549, 3880310, 9137519, 7541320, 4932217, 4404826, 4920875, 1780324, 1248789, 1782390, 8606319, 197376, 4420489, 2837338, 7026499, 197380, 3877685, 2298654, 5458767];
                }
                if (frame < 4) {
                    return [-1, 1, 2, 3, 8928332, 2627621, 6840406, 7, 1288, 2627873, 2638154, 259, 2316, 2630981, 4213134, 2629943, 6299200, 2631217, 8926802, 8398387, 3679836, 517, 518, 529983, 3683176, 3680057, 4726586, 3672859, 772, 2103077, 774, 775, 2700360, 2694185, 4271178, 4270139, 6378644, 65541, 5854342, 3218479, 1123672, 3744049, 65794, 3215643, 2696540, 1641757, 2170158, 65799, 8460880, 1121857, 4271682, 66051, 5856868, 3225213, 66054, 2715263, 6374192, 3220273, 3746626, 7944043, 3748692, 4798253, 4270910, 66311, 131072, 5913649, 2774114, 8021099, 8541244, 5913701, 2243662, 2232351, 6440296, 2759977, 2239826, 2757923, 2766156, 2232605, 131334, 1709351, 131584, 3811905, 3305082, 9054787, 3280412, 4869781, 131590, 8014399, 6427424, 6953777, 4340578, 131843, 131844, 3287877, 6432590, 9582423, 8594528, 4399161, 4398130, 7547963, 6499412, 2299949, 5982326, 5443623, 196864, 4409737, 197898, 4926827, 196868, 4405549, 3880310, 9137519, 7541320, 4932217, 4404826, 4920867, 1780324, 1248789, 1782390, 8606319, 197376, 4420489, 2837338, 6502211, 197380, 4400949, 2298654, 5458767];
                }
                return [-1, 1, 1034, 3, 8928332, 2626597, 6840406, 1039, 525576, 2103593, 3160394, 259, 526612, 2630989, 4213142, 2629943, 5774904, 2631217, 8926802, 8398387, 3679836, 517, 518, 529983, 3683176, 3681081, 4727610, 3672859, 772, 2104101, 774, 775, 2700360, 2694185, 4270154, 4269115, 6378644, 65541, 5854342, 3218487, 599384, 3744049, 65794, 3739931, 2696540, 1641757, 2170158, 65799, 8460880, 1121857, 4271682, 66051, 5856868, 2700925, 66054, 2716287, 6374192, 3220273, 3746626, 7944043, 3748692, 4798253, 4270910, 66311, 131072, 5913649, 2774114, 8021099, 8540220, 5913701, 2243654, 2232351, 6440296, 2759977, 2241866, 3282211, 2242900, 2756893, 131334, 1709351, 131584, 3811905, 3305082, 9054787, 3280412, 4869781, 131590, 8014399, 6427424, 6952753, 4340586, 131843, 132876, 3288901, 6956878, 9582423, 8594528, 4923449, 4398130, 7547963, 6500444, 2824237, 5982326, 5967911, 196864, 4409737, 197898, 5451115, 196868, 3880237, 3879286, 9137519, 7541320, 4932217, 4404826, 4396579, 1781348, 1248789, 1782390, 8606319, 197376, 4420489, 2837338, 6501187, 197380, 4925237, 2822942, 5458767];
            }
            if (frame < 8) {
                if (frame < 6) {
                    return [-1, 1, 2066, 3, 9452620, 2626597, 6316118, 525327, 526608, 2103593, 3682626, 259, 527636, 2632013, 4213142, 3154231, 5774904, 2631217, 8926802, 8398387, 3679836, 517, 518, 529983, 3683176, 3156793, 5252922, 3672859, 772, 2104101, 774, 775, 2700360, 2694185, 3745866, 4269115, 6378644, 65541, 5855366, 3742775, 599384, 3744049, 65794, 3739931, 2696540, 1117461, 2170158, 65799, 8460880, 1121857, 4270658, 66051, 5856868, 2700925, 66054, 2716295, 6374192, 3221297, 3746626, 7944043, 3748692, 4798253, 4270910, 66311, 131072, 5914673, 2774114, 8021099, 8540220, 5914725, 2767942, 2232351, 6964584, 2759977, 2242890, 3807523, 2242900, 3282205, 131334, 2233639, 131584, 3811905, 3306106, 9054787, 3280412, 5394069, 131590, 8014399, 6427424, 6952753, 4340586, 131843, 657164, 3813189, 6956878, 9582423, 8594528, 4923449, 4398130, 7548987, 6500444, 3348525, 5981302, 5967911, 196864, 4409737, 197906, 5452139, 196868, 3354925, 3879286, 9137511, 7541320, 4932217, 3879514, 3872291, 2305636, 1248789, 1782390, 9130607, 197376, 4420481, 2837338, 6499139, 197380, 4924213, 2822942, 5458767];
                }
                if (frame < 7) {
                    return [-1, 1, 2066, 3, 9452620, 2625565, 6315094, 526359, 1051928, 2103593, 4204866, 259, 1051932, 2633037, 4738454, 3154231, 5774904, 2631217, 8926802, 8399411, 3679836, 517, 518, 529983, 4207464, 3156793, 5252922, 3672859, 772, 2104101, 774, 775, 2700360, 2694185, 3745866, 4269107, 6378644, 65541, 5855358, 3742775, 599384, 3744049, 65794, 4265251, 2696532, 1117461, 2169126, 65799, 8460880, 1121857, 4270658, 66051, 5856868, 2700925, 66054, 2716295, 6374192, 3221297, 3746626, 7944043, 3747660, 4798253, 4270910, 66311, 131072, 6438961, 2774114, 8020075, 8540220, 6439013, 3292230, 2756639, 6964576, 2759977, 2768202, 4332843, 2243924, 3282205, 131334, 2757927, 131584, 3811905, 3306106, 9054795, 3280412, 5394069, 131590, 8014407, 6427424, 6952753, 4339562, 131843, 657164, 3814205, 6956878, 9583447, 8594528, 4923449, 4398130, 7548987, 6501476, 3348525, 5981302, 5967911, 196864, 4409737, 198930, 5452139, 196868, 3353893, 3879278, 9136487, 7541320, 4932217, 3879514, 3348003, 2305636, 1248789, 1782390, 9130607, 197376, 4420481, 2837338, 6498115, 197380, 5447477, 2823966, 5458767];
                }
                return [-1, 1, 527386, 3, 9453644, 2625565, 6315094, 1050647, 1577240, 2103593, 4729154, 259, 1052956, 2633037, 4738454, 3154231, 5774904, 2630193, 8925778, 8399411, 3679836, 517, 518, 529983, 4208496, 3157817, 5779266, 3672859, 772, 2105133, 774, 775, 2700360, 2694185, 3221570, 4268083, 6378644, 65541, 6379646, 3743799, 599384, 3220793, 65794, 4265243, 2696532, 592149, 2169126, 65799, 8460880, 1121857, 4270658, 66051, 5856868, 2700925, 66054, 2716295, 6374192, 3221305, 3746626, 7944051, 3747660, 4798253, 4795198, 66311, 131072, 6438961, 2774114, 8545387, 8540220, 6439021, 3815486, 2757671, 6965608, 2759977, 2768202, 3808555, 2768212, 3806501, 131334, 2757927, 131584, 4336193, 3306114, 9053763, 3280412, 4868757, 131590, 8539719, 6427424, 6428465, 4340586, 131843, 1181452, 4337469, 6956878, 9583447, 8594528, 4924473, 4399154, 7548987, 6501468, 3872813, 5981302, 5967911, 196864, 4409737, 198930, 5452139, 196868, 2827557, 3879278, 9137511, 7541320, 4932217, 3879514, 2823715, 2305636, 1248797, 1782390, 9130607, 198408, 4420481, 2837338, 5973827, 197380, 4922157, 2823974, 5458767];
            }
            if (frame < 9) {
                return [-1, 1, 528410, 3, 9453644, 2101277, 6315094, 1575959, 2101536, 2103593, 4728130, 259, 1577244, 2108741, 4738454, 3154231, 5774904, 2630193, 8925778, 8398395, 3678812, 517, 518, 529983, 4208496, 3157825, 5781314, 3673883, 772, 2105133, 774, 775, 2700360, 2694185, 3221570, 4268083, 6378644, 65541, 6379646, 3743799, 599384, 3220793, 65794, 4264219, 2696532, 592149, 2168102, 65799, 8460880, 1121857, 4270658, 66051, 5856868, 2700925, 66054, 2716287, 6374192, 3221305, 4271938, 7945075, 3747660, 4798253, 4796222, 66311, 131072, 6438961, 2774114, 8545387, 8539196, 6440045, 4862014, 2758695, 6965608, 2759977, 2769226, 3807531, 3291468, 3806501, 132366, 3282215, 131584, 4336193, 3306114, 9053763, 3280412, 4868749, 131590, 8539719, 6427424, 6428457, 4340586, 131843, 1181452, 4336445, 6956878, 9582423, 8594528, 4924473, 4399154, 7548987, 6501468, 4398125, 5981302, 5967911, 196864, 3885449, 198930, 5452139, 196868, 2301213, 3878254, 9138543, 7541320, 4932217, 3879514, 2299435, 1781348, 724509, 1782390, 9130607, 723728, 4420481, 2837338, 5448515, 197380, 4922157, 2824998, 5458767];
            }
            if (frame < 10) {
                return [-1, 1, 1052706, 3, 9453644, 2100253, 6315086, 1575959, 2626848, 2103593, 5252410, 259, 2101532, 2109765, 4739486, 3153207, 5773880, 2629169, 8925778, 8398395, 3678812, 517, 518, 529983, 4732784, 3157825, 6306626, 3673883, 772, 2105133, 774, 775, 2699328, 2694185, 3221570, 3742771, 6378644, 65541, 6379646, 3744831, 599384, 3220793, 65794, 4264219, 2172244, 592141, 2168102, 65799, 8461904, 1121857, 4270658, 66051, 5856868, 2700925, 66054, 2716287, 6374192, 3221305, 4271938, 7945075, 3747660, 4273965, 5321542, 66311, 131072, 6963249, 2774114, 8546411, 8014908, 6440045, 5385270, 2758695, 6965608, 2759977, 2769226, 3807531, 3815756, 3807525, 132366, 3282215, 131584, 4336193, 3306114, 8529475, 3280412, 4343437, 131590, 8540743, 6427424, 6428457, 4340586, 131843, 1706772, 4335421, 6956878, 9582423, 8594528, 5449785, 4400186, 8073275, 6500444, 4922405, 6505590, 5967919, 196864, 3885449, 724250, 5452139, 196868, 1250581, 3878254, 9663855, 7541320, 4407937, 3879514, 1776171, 1781348, 724509, 1782390, 9130607, 724752, 4420481, 2837338, 4924227, 197380, 4396837, 2825006, 5458767];
            }
            return [-1, 1, 1576994, 3, 9453644, 1575957, 6315086, 2100255, 3152168, 2103585, 5253434, 259, 2625820, 2110789, 4739486, 3153207, 5773880, 2630193, 8924754, 8398395, 3679836, 1549, 518, 529983, 4733808, 3157825, 5782338, 3673883, 772, 2105133, 774, 775, 2699328, 2694185, 2696258, 4267059, 6378644, 65541, 6379646, 4269119, 599384, 3220793, 65794, 4265243, 2172244, 66829, 2167070, 65799, 8461904, 1121857, 4271682, 67083, 5856868, 2700925, 66054, 2715263, 6374192, 3221305, 4271938, 7945075, 3746628, 4273965, 4795206, 66311, 131072, 6963249, 2774114, 8546411, 8014908, 6964333, 5383222, 2759727, 6965608, 2234665, 3814722, 3808555, 4863308, 3807533, 657686, 3282215, 131584, 4337217, 2781826, 8529475, 3280412, 4867725, 131590, 8540743, 6427424, 6428457, 4340594, 131843, 1706772, 4858685, 6956878, 9582423, 9119840, 5449785, 4400186, 7548987, 6500444, 4398125, 5981310, 5967919, 196864, 3885449, 724250, 5452139, 196868, 1248525, 3878254, 9138543, 7541320, 4932225, 3879514, 1250859, 2305644, 724509, 2306686, 9130607, 1249040, 4420489, 2837338, 4924219, 197380, 4396837, 2826030, 5458767];
        }
        if (frame < 17) {
            if (frame < 14) {
                if (frame < 12) {
                    return [-1, 1, 2102306, 3, 8930380, 1051669, 6315086, 2625567, 3153192, 2103585, 5253426, 259, 2625820, 2636101, 4215198, 3153207, 5773880, 3154481, 8924754, 8398395, 3679844, 526869, 518, 529983, 4733816, 3156801, 5257026, 3673883, 772, 2105133, 774, 775, 2175048, 2694185, 2695226, 4267059, 5853332, 65541, 6379646, 4270143, 599384, 3220793, 65794, 4265243, 2171220, 66821, 2167070, 65799, 7938640, 1121857, 4271682, 67083, 5332580, 2701949, 66054, 2715263, 6374184, 3221305, 4270906, 8469363, 3746628, 4798253, 3745606, 66311, 131072, 6963249, 2774114, 8546411, 8539196, 6964333, 5382190, 2235439, 6965608, 2234665, 4335930, 4332851, 5387596, 3284269, 1183006, 3806503, 131584, 4337217, 2781826, 8529475, 3280412, 4866693, 131590, 8541767, 6427424, 6428457, 4341618, 131843, 1707796, 4857661, 6956878, 9582423, 9119840, 5449785, 3876922, 7547963, 5976156, 4398133, 5457022, 5967919, 197888, 3885449, 724250, 5452139, 196868, 723213, 3878254, 9138543, 7541320, 4933249, 3879514, 1249827, 2305644, 724509, 2307710, 9129583, 1773328, 4944777, 2837338, 4925243, 197380, 4396837, 2827054, 5458767];
                }
                if (frame < 13) {
                    return [-1, 1, 2102306, 3, 8930388, 527381, 6315086, 2626591, 3678504, 2103585, 5253418, 259, 3150116, 2637125, 4215198, 3154231, 5773880, 3154481, 8924754, 8398395, 4204132, 527901, 518, 529983, 4733816, 3156801, 5257018, 3673883, 772, 2629421, 774, 775, 2175048, 2694185, 2170938, 4267059, 5853332, 65541, 6379646, 4270151, 599384, 3220793, 65794, 4789539, 2171228, 65797, 2166038, 65799, 7939672, 1122889, 4797002, 68115, 5332580, 2701949, 66054, 2715263, 6373160, 3221305, 4270906, 8468339, 3746628, 4798253, 3220294, 66311, 131072, 6963249, 2775138, 8546411, 8539196, 6963309, 4855854, 2235439, 6965608, 2234665, 4857138, 4857139, 5910860, 3285301, 1708326, 3806511, 131584, 4337217, 2781826, 8529475, 3280412, 4866693, 131590, 9066063, 6427424, 6428457, 4341618, 131843, 1708820, 5381949, 6957902, 9582423, 9119840, 5449785, 3877954, 7547963, 5976156, 4398133, 5457022, 5967919, 197896, 4410761, 725282, 5452139, 196868, 196869, 3878254, 9137519, 7541320, 5457537, 3879514, 725539, 2305644, 724509, 2307710, 9128559, 2297616, 4945801, 2837338, 4925243, 197380, 4397861, 2827062, 4934479];
                }
                return [-1, 1, 2626594, 3, 8930388, 526349, 6839374, 2626599, 3678512, 2102553, 5253418, 259, 3151140, 3159357, 4215198, 3154231, 5773880, 3154481, 8924754, 8398395, 4204132, 1052189, 518, 529983, 4733816, 3156801, 4731714, 3673883, 772, 2629421, 774, 775, 2174016, 2694185, 2169906, 4267051, 5853332, 65541, 6904958, 3745863, 599384, 3220793, 65794, 4789539, 2695516, 65797, 1641750, 65799, 7940696, 1122889, 4272714, 593427, 5332580, 2701949, 66054, 2715263, 6373160, 3221305, 4270914, 8468339, 3746620, 4798253, 3220286, 66311, 131072, 6963249, 2775138, 8546411, 8539196, 6964333, 4854822, 2236471, 6965608, 2234665, 4856106, 4858171, 5909828, 3286325, 2233638, 3807535, 131584, 4337217, 2781834, 8529467, 2756124, 4866685, 131590, 9067087, 6427424, 6428457, 4340594, 131843, 1184532, 5908285, 6957902, 9583455, 9120872, 5449785, 3877954, 7547963, 5976156, 4399165, 5457022, 5967919, 723208, 4410761, 725282, 5452139, 196868, 196869, 3878254, 9137519, 7541320, 5457537, 4403802, 724507, 2306668, 724501, 2831998, 9129583, 2822936, 4420489, 2837338, 4927299, 197380, 3349285, 2827062, 5458767];
            }
            if (frame < 15) {
                return [-1, 1, 3150882, 3, 8931412, 1037, 6838350, 2103335, 3678512, 2101529, 5253418, 259, 3152172, 3680573, 4214174, 3678519, 5773880, 3154481, 9449042, 8923707, 4204132, 1576477, 1542, 529983, 4733816, 3156801, 4206410, 3673883, 772, 2629421, 774, 775, 2174016, 2694185, 1643562, 3742763, 5853332, 65541, 6904958, 3744831, 599384, 3220793, 65794, 4789539, 2695516, 65797, 1117462, 65799, 7417432, 1647177, 4272714, 1118747, 5331556, 3226237, 66054, 2714239, 6373160, 3220281, 4270914, 8468339, 3746620, 4798253, 3220286, 67343, 131072, 6963257, 2774114, 8546411, 8540220, 6964333, 4854822, 2760759, 6965616, 2234665, 4855082, 5383483, 5908796, 3286325, 2757926, 3808559, 131584, 4337217, 2782858, 8529467, 2755100, 4866685, 131590, 9068111, 6427424, 5904169, 4340594, 131843, 1184540, 6435645, 6956886, 9583455, 9120872, 5448761, 3877954, 7547963, 5976156, 3876933, 5458046, 6492207, 1248528, 4410761, 725282, 5452147, 196868, 196869, 3878254, 9138543, 7541320, 5457537, 4403802, 199187, 2306668, 1248789, 2831998, 9130607, 2822936, 4420489, 2837338, 4929347, 197380, 2301741, 2827062, 5458767];
            }
            if (frame < 16) {
                return [-1, 1, 3675170, 3, 8931412, 5, 6838350, 2104359, 3679544, 2100505, 5252394, 259, 3153196, 4201781, 4214174, 3679543, 5773880, 3154481, 9449042, 8923707, 4204132, 2100765, 1550, 529983, 4733824, 3681089, 3681106, 3673883, 772, 2629421, 774, 775, 2172992, 2694185, 1642530, 3742763, 5853332, 65541, 7429246, 3220543, 599384, 3221817, 66818, 5314851, 2696540, 65797, 592150, 65799, 7417440, 1647177, 3748426, 1118755, 5855836, 3226237, 66054, 2714239, 6373160, 3220273, 3746626, 8468331, 3746620, 4798253, 3220286, 67343, 131072, 6963257, 2774114, 8545387, 8540220, 6965357, 4854822, 2760759, 6966640, 2235689, 4855074, 5907779, 5383476, 2763069, 3282214, 3808567, 131584, 4337217, 2782858, 8529467, 2755100, 4342397, 131590, 9068111, 6427424, 5904169, 4340594, 131843, 1185564, 6963005, 6956886, 9583455, 9120872, 5448761, 4402242, 7547963, 6500444, 3877957, 5458046, 6493231, 1772816, 4411785, 726314, 5452147, 197900, 196869, 3352942, 9662831, 7541320, 5457537, 4402770, 197123, 2306676, 1247765, 2831998, 9655919, 3348256, 4419465, 2837338, 4931395, 197380, 1777461, 2827062, 5458767];
            }
            return [-1, 1, 3675170, 3, 8931412, 5, 6838350, 2104367, 3679544, 1576209, 4203818, 259, 3154220, 4201773, 4738462, 3155255, 5773880, 3679793, 9448010, 8923707, 4204132, 2626077, 525838, 529983, 4733824, 3681089, 3154746, 4198171, 772, 2629421, 774, 775, 2172992, 2694185, 1642522, 3218475, 5329044, 65541, 7429246, 3745855, 598360, 3220793, 591114, 5314851, 2696540, 65797, 592142, 65799, 7419488, 1647177, 3748426, 1644067, 5331556, 3226237, 66054, 2714239, 6373160, 3220273, 3746626, 8467307, 3745588, 4798253, 3220278, 592663, 131072, 6964281, 2774114, 8544363, 8540220, 6965357, 3806254, 2759735, 6965616, 2234657, 4329762, 5386571, 5907756, 2763069, 3283246, 3809591, 131584, 4337217, 2782858, 8528443, 2755100, 4342397, 131590, 9069143, 6427424, 5904169, 4340594, 131843, 1184540, 5910325, 6956886, 9583455, 9121896, 5448761, 4402242, 7547963, 6500444, 3877957, 5457022, 6493231, 1773848, 4410761, 1250602, 5452147, 722188, 196869, 3352942, 9661807, 7541320, 5457537, 4403802, 197123, 2306676, 1247765, 2831998, 9130607, 2824992, 4420489, 2837338, 4929347, 197380, 1251109, 2827062, 5458767];
        }
        if (frame < 20) {
            if (frame < 18) {
                return [-1, 1, 3676194, 3, 9455708, 5, 6838350, 2104367, 4203832, 1050897, 3155250, 259, 2629940, 4200749, 4738462, 3154239, 5773880, 3679793, 9448010, 8923707, 4204132, 2626085, 525838, 529975, 4733824, 3681089, 2628394, 4198171, 772, 2629421, 774, 775, 2172992, 2169897, 1117210, 2694187, 5329044, 65541, 7429246, 3745855, 598360, 3220785, 591114, 5314851, 2696540, 65797, 66830, 65799, 7421544, 1648201, 3749450, 2168355, 5331556, 2701949, 66054, 2714239, 6374184, 3744561, 3745602, 8467307, 3745588, 4273965, 3220278, 593695, 131072, 7488569, 2775146, 9067627, 8540220, 6965357, 2234422, 2759735, 6965616, 2233633, 4329762, 5388627, 5906732, 3286333, 3808558, 3810615, 131584, 4337217, 2783882, 8528443, 2755100, 4341365, 131590, 9069143, 6427424, 5904169, 4341618, 131843, 1184540, 4858677, 6957910, 9582431, 9121896, 5448761, 4402242, 7547963, 6500436, 3352637, 5457014, 7017519, 2298136, 4935049, 1250610, 5452147, 1247508, 196869, 3352942, 9661799, 7541320, 5456513, 4403802, 197123, 2306676, 1247765, 3356286, 9130607, 2826024, 4944777, 2837330, 4403003, 197380, 724757, 2827062, 5458767];
            }
            if (frame < 19) {
                return [-1, 1, 3676202, 3, 9454684, 5, 6838350, 2104375, 4203840, 526609, 2106682, 1283, 2630964, 4724005, 4738462, 2629951, 5773880, 3679793, 9446986, 9447995, 3679844, 3151397, 525838, 529975, 4734848, 3681089, 2102042, 4198171, 772, 2629421, 774, 775, 2172992, 2169897, 1116178, 2694187, 4803740, 65541, 7429246, 4271167, 598360, 3220785, 1116426, 5314851, 2697564, 65797, 65798, 65799, 7422576, 1648201, 4273746, 3216931, 5331556, 2701949, 66054, 2713215, 6374184, 3745585, 3745594, 8467307, 3744564, 4273965, 3221302, 1119007, 131072, 7488569, 2775146, 9066595, 8540220, 6966381, 1185854, 2758703, 6964592, 2233625, 3805466, 5391707, 5905700, 3286341, 4334902, 3810623, 131584, 3811905, 2783882, 8004155, 2755100, 4340341, 131590, 9070167, 6427424, 5904169, 3817330, 131843, 1183516, 4331309, 6957902, 9058143, 9121896, 5448761, 4402242, 7547971, 6500436, 2827325, 5455990, 7017519, 2822424, 4935049, 1251634, 5452147, 1248532, 196869, 3352942, 9660775, 7541320, 5456513, 4404826, 197123, 2307700, 1247765, 3356286, 9130607, 2302760, 4945801, 2836306, 4400955, 197380, 198413, 3350326, 5458767];
            }
            return [-1, 1, 3677226, 3, 9454684, 5, 6838350, 2628663, 4204864, 525577, 1580330, 2323, 2630964, 4199717, 4738462, 2629951, 5773880, 3679801, 9446978, 9449019, 3679844, 2628141, 525838, 529975, 4735872, 4205377, 1576730, 4198179, 1804, 2629421, 774, 775, 1647680, 2169897, 1116178, 2168867, 4803732, 65541, 7430270, 4270143, 598360, 3219761, 1117458, 5313827, 2697564, 65797, 65798, 65799, 7423600, 1648201, 4274770, 3217955, 5331556, 2701949, 66054, 2713207, 6374192, 3744561, 3221306, 8467307, 3743532, 4798253, 2695982, 1643295, 132104, 7488569, 2775146, 9066595, 8540212, 6965357, 659502, 2759727, 6964592, 2232601, 2756898, 5392731, 4858156, 3286341, 3809590, 3811647, 131584, 3811905, 2783882, 8004155, 2755100, 4340341, 131590, 9070167, 6427424, 5904169, 3817330, 131843, 1183516, 4333365, 6957910, 9058143, 9121904, 5449785, 4402250, 7547971, 6500436, 3353661, 5455990, 7017519, 2299168, 4934017, 1775922, 5452147, 1772820, 196869, 3352934, 9660775, 7541320, 5457529, 4929114, 197123, 2307700, 1247765, 3356286, 9130615, 2301736, 4945801, 2836306, 3875635, 197380, 198405, 3351350, 5458767];
        }
        if (frame < 21) {
            return [-1, 1, 3678258, 3, 9454684, 5, 6839374, 2628663, 4729152, 1281, 1052954, 528667, 2629940, 4199717, 4739486, 2629943, 5774904, 3679801, 9445954, 9449027, 4204132, 2630189, 525838, 529975, 4736904, 4206401, 1052442, 4198179, 527116, 2629421, 774, 775, 1647672, 2694185, 590858, 1643547, 4803732, 65541, 7431294, 3744823, 598360, 3219753, 1642778, 5313827, 2697564, 65797, 65798, 65799, 7424624, 1649225, 4274770, 3742251, 5331556, 2701949, 66054, 2713207, 6374192, 3744561, 3221306, 8991595, 3743532, 4798253, 2693934, 2167583, 657424, 8012857, 2776170, 8541283, 8014900, 6965349, 133150, 2759727, 6440304, 1708313, 1709354, 5918043, 3809588, 3286341, 3809598, 3811647, 131584, 3811905, 2783890, 8003131, 2755100, 3816045, 131590, 9070167, 6427424, 5904169, 3817338, 131843, 1183516, 4335429, 6958934, 9058143, 9121904, 5974081, 4401226, 7547971, 6500428, 3878973, 4931702, 7017527, 2300192, 4934017, 1776954, 5452147, 2298140, 196869, 2828646, 9660775, 7541320, 5981817, 4929114, 197123, 2307700, 723477, 3356286, 9130615, 2301736, 4946825, 2836306, 2825003, 197380, 197381, 3351350, 5457743];
        }
        if (frame < 22) {
            return [-1, 1, 3679282, 3, 9454684, 5, 6839374, 2629687, 4729152, 257, 1282, 1053995, 2629940, 3675421, 5263774, 2629943, 5774904, 3679801, 9445954, 9449027, 4204132, 2631221, 526862, 529975, 4736904, 4206401, 528146, 4198179, 527124, 2105141, 774, 1807, 1123384, 2694177, 66570, 1118235, 4803732, 65541, 7956606, 3743799, 598360, 3218729, 1643810, 5313835, 2697564, 65797, 65798, 65799, 7425648, 2173513, 4275802, 4267563, 5331556, 2700917, 66054, 2713207, 6374192, 3744561, 3221306, 8991595, 3218220, 4798253, 2692902, 2692903, 658448, 8012857, 2776170, 8540251, 8014900, 6965349, 131078, 2759727, 6440304, 1707281, 1185066, 5919075, 2762044, 3286341, 3284286, 3812679, 131584, 3812929, 2783890, 7478835, 2755100, 3815013, 131590, 9070175, 6427424, 5378857, 3816314, 132867, 1183516, 4336461, 6959958, 9058143, 9121904, 5974081, 3876938, 7548995, 6500428, 4404285, 4931702, 7017527, 2301224, 4932993, 1776954, 5453171, 2822428, 196869, 2828646, 9660775, 7541320, 5981817, 4929114, 197123, 2307700, 724501, 3880582, 9653879, 2300712, 4946825, 2312018, 2299683, 197380, 197381, 3351350, 5457743];
        }
        return [-1, 1, 3679290, 3, 9455708, 5, 6315086, 2628655, 4729152, 257, 258, 1579307, 2629940, 3151141, 5262750, 2629943, 5773880, 3155513, 9445954, 9450051, 4205164, 2631221, 526862, 529975, 4737928, 4206401, 527122, 4198179, 1052436, 2105133, 774, 526095, 1123384, 2693153, 66562, 1117203, 4804756, 65541, 7956606, 3743799, 598360, 3217705, 2170154, 5313835, 2697564, 65797, 65798, 65799, 7425656, 2174537, 4275802, 3743275, 5331556, 2700925, 66054, 2712183, 6374192, 3745585, 3221306, 8990563, 3218212, 4798253, 2168614, 2692903, 1183768, 8013881, 2776170, 8015963, 8014900, 6965349, 131078, 2759727, 6440304, 1181969, 659746, 5920099, 2235692, 3810621, 3810622, 3812679, 132616, 3812929, 2783890, 7478835, 2230812, 3813989, 131590, 9070175, 6427424, 5378857, 3816314, 657163, 1183516, 4337477, 6958942, 9058143, 9121904, 5974081, 4401226, 7548995, 7024716, 3877949, 4930670, 7017527, 2301224, 4932993, 2301242, 5453171, 2823452, 196869, 2828646, 9660775, 7541320, 5981825, 4928090, 197123, 2307700, 723477, 3880582, 9653879, 2826032, 4946825, 2312018, 1774371, 198412, 197381, 3351350, 5457743];
    }
    if (frame < 34) {
        if (frame < 28) {
            if (frame < 25) {
                if (frame < 24) {
                    return [-1, 1, 3156026, 3, 9455708, 5, 6315086, 2628655, 4729152, 257, 258, 2627883, 2629940, 2102573, 5262750, 2630967, 5773880, 3154489, 8921666, 9450051, 4205164, 2630197, 526862, 529975, 4737928, 4206401, 1802, 4198179, 1576724, 2105133, 774, 1051415, 1123384, 2692121, 65538, 591891, 4805788, 65541, 7956598, 4268087, 598360, 3217697, 2696498, 5838123, 2697564, 65797, 65798, 65799, 6902392, 2174537, 4276834, 3743283, 5331556, 2700925, 66054, 2712183, 6374192, 3745585, 3221298, 8990563, 2692900, 4798253, 2167582, 3217191, 1708064, 8013881, 2776170, 8015963, 8014900, 6965357, 131078, 3284015, 6964592, 657673, 133394, 6444395, 1184028, 3811645, 3811654, 3812679, 656904, 3812929, 2783890, 7478835, 2230812, 3813981, 131590, 9070175, 6427424, 5378857, 3816314, 658195, 1183516, 3814205, 6958942, 9583455, 9121904, 5974081, 4402250, 7548995, 7023692, 2826301, 4930662, 7541815, 2300200, 4931961, 2826562, 5453171, 2824484, 196869, 2303326, 9660775, 7541320, 6506113, 4403802, 197123, 2307700, 723477, 3881606, 9654895, 2826032, 4946825, 2312018, 1249051, 199444, 197381, 3351350, 5457743];
                }
                return [-1, 1, 3157050, 3, 9455708, 5, 6316110, 2628655, 4729144, 257, 258, 3677483, 3154228, 1055021, 5262750, 2630967, 5773880, 2630201, 8920642, 9450059, 4205164, 2630197, 526870, 529975, 4737936, 4205377, 770, 4198179, 2101020, 2106157, 774, 1051415, 1123384, 2691097, 65538, 66571, 4806812, 65541, 7955574, 4268087, 598360, 3216673, 3222850, 6362419, 2697564, 65797, 65798, 66831, 6902400, 2174537, 3752546, 3744307, 5331556, 2701949, 66054, 2712183, 6374192, 3745585, 3745586, 8989539, 2692900, 4798253, 1643294, 3217191, 2233384, 8538177, 2776170, 8014939, 8014900, 7489645, 131078, 3285047, 6965624, 132361, 131330, 6445419, 133388, 4335933, 4336966, 3288391, 657936, 3812929, 2783890, 7478835, 2230812, 3288669, 131590, 8545887, 6427424, 5378857, 3816314, 1183507, 1183516, 3815229, 6958942, 9583455, 9121904, 6499393, 4926538, 7548995, 7023684, 2299957, 4930662, 7541815, 1775912, 4930937, 3351874, 5977459, 2825508, 196869, 2303326, 9660775, 7541320, 6506113, 4403802, 197123, 2307700, 723469, 3881606, 9654895, 3351344, 4945801, 2312018, 199443, 724764, 197381, 3350318, 5457743];
            }
            if (frame < 26) {
                return [-1, 1, 3157058, 3, 9455708, 5, 6316110, 2628655, 4203840, 257, 258, 4201771, 3154228, 528677, 5262750, 2629935, 5773880, 2631225, 8920634, 9450059, 4205164, 2630197, 526870, 528951, 4737936, 4205369, 770, 4722467, 2103076, 2105133, 774, 1576735, 1123384, 2166809, 65538, 66571, 4805788, 65541, 7955574, 3743799, 598360, 2692385, 3221818, 6363443, 2697572, 65797, 65798, 66831, 6900344, 2174545, 4276834, 3744307, 5331556, 2700917, 66054, 2712183, 6374192, 3745593, 3744562, 8989539, 2168612, 4798253, 1117974, 3742511, 3284016, 8538177, 2776170, 8014939, 8014900, 7490669, 131078, 2760759, 6965624, 132353, 131330, 6969707, 132364, 4335933, 4336966, 3812679, 1182224, 3812929, 2783890, 6954547, 2230812, 3287637, 131590, 9071207, 6427424, 5378857, 3816314, 1707803, 1183516, 3287861, 6958942, 9583455, 9122928, 6498369, 4926538, 7547963, 7022660, 3350581, 4929630, 7541815, 2300200, 4931961, 3351882, 5977451, 2825516, 196869, 2303326, 9660775, 7541320, 6506113, 4403802, 197123, 2307700, 723469, 3881606, 9653871, 3351344, 4421513, 2310994, 198411, 1250084, 197381, 3350326, 5457743];
            }
            if (frame < 27) {
                return [-1, 1, 3157058, 3, 9456732, 5, 6316110, 2627631, 4203840, 257, 258, 4725035, 3153204, 527637, 5262750, 2628911, 5773880, 2631225, 8920634, 9450059, 4205164, 2629173, 526870, 528951, 4213648, 3681081, 770, 4722467, 2629420, 2628389, 774, 2102047, 1123384, 1641489, 65538, 65539, 4804764, 65541, 7955582, 3742767, 598360, 2691353, 3744050, 6363443, 2697572, 65797, 65798, 66831, 6898288, 2174545, 4276842, 3745331, 5331556, 2700917, 67086, 2712183, 6374192, 3221305, 3744562, 8989539, 1643300, 4798253, 592662, 3743535, 4334648, 8538177, 2776178, 7490643, 8015924, 7490669, 131078, 2760759, 6440312, 131329, 131330, 6969707, 131332, 4335933, 4336958, 3812679, 1183248, 3811897, 2783890, 6953523, 2230812, 2762317, 131590, 9071207, 6427424, 5378857, 3817338, 1708827, 1183516, 3283757, 6959966, 9583455, 9122928, 6498369, 4926538, 7547963, 7021636, 3876917, 4928598, 7541815, 2300200, 4931961, 3352906, 5977451, 2301228, 196869, 2303326, 9660775, 7541320, 6506105, 4403802, 197123, 2307700, 723469, 3881614, 9129591, 3351344, 4421513, 2310994, 198403, 1775404, 197381, 3350326, 4933447];
            }
            return [-1, 1, 3157058, 3, 9456740, 5, 6316110, 2627631, 4203840, 257, 258, 5249315, 3153204, 1293, 5263774, 3152175, 5773880, 2632249, 8921658, 9450059, 4205172, 2629173, 526870, 528951, 4213648, 3681081, 770, 4722467, 2630452, 2627365, 774, 2102047, 1123392, 1117201, 65538, 65539, 4804756, 65541, 7955582, 3742767, 598360, 2167065, 3743026, 5840179, 2697572, 65797, 65798, 592151, 6896232, 2174545, 4276842, 3745339, 5331556, 3225205, 592406, 2711159, 6374192, 3221305, 3744554, 8989531, 1119004, 4799277, 67342, 3744567, 4862016, 8538169, 2777202, 7489619, 8015932, 7490669, 131078, 2236471, 6440312, 131329, 131330, 6969707, 131332, 4335925, 3812670, 3811655, 1707536, 3811897, 2783890, 6953523, 2230804, 2236997, 131590, 9072231, 6427424, 5378849, 3818362, 2233115, 659228, 2756389, 6959966, 9584479, 9122928, 6498361, 4926530, 7022651, 7545924, 4927549, 4927574, 7541815, 2299176, 4931961, 3878226, 5977451, 2302260, 196869, 2303326, 9660775, 7541320, 6507129, 4403802, 197123, 2307708, 723469, 3882638, 9129591, 3876656, 4420489, 2310994, 197379, 2300724, 197381, 3351350, 4933447];
        }
        if (frame < 31) {
            if (frame < 29) {
                return [-1, 1, 3156034, 3, 8932452, 5, 6316102, 2628655, 4204864, 257, 258, 5250347, 3154228, 1285, 5263774, 2626855, 5773880, 2631217, 8920634, 9450059, 4205164, 3153461, 526870, 528951, 4213648, 3681081, 770, 4722467, 2631484, 2627357, 774, 2103071, 1123392, 591889, 65538, 65539, 4803732, 65541, 7955582, 3217455, 598360, 1642777, 4267314, 5841211, 2697572, 65797, 65798, 1118495, 6897264, 2174545, 4277866, 3221051, 5331556, 2700917, 1116694, 2711151, 6374192, 3221305, 3743530, 8989531, 1117980, 4799277, 67342, 3220279, 5387328, 8538177, 2777202, 6965331, 8015924, 7490669, 131078, 2236471, 6440312, 131329, 131330, 6969707, 131332, 4334901, 3812670, 3811655, 1707544, 3811897, 2783890, 6429235, 2230804, 2236997, 132614, 9071207, 6951712, 5378849, 3818362, 2759467, 1184540, 2232093, 6959966, 9583447, 9122928, 6498361, 4926530, 7547963, 7020612, 4401205, 4926542, 7541815, 2300200, 4931961, 3878226, 5977451, 2301236, 196869, 2303326, 9660775, 7541320, 6507129, 4403794, 197123, 2307708, 722445, 4406926, 9129591, 3351344, 4421513, 2310994, 197379, 3349300, 197381, 3351350, 4933447];
            }
            if (frame < 30) {
                return [-1, 1, 3156034, 3, 8932452, 5, 6840390, 2628663, 4204856, 257, 258, 5250355, 3678516, 261, 5262750, 2626847, 5773880, 3154481, 8396346, 9450059, 4205164, 3154477, 526870, 528951, 4213648, 3681089, 770, 5246755, 2631484, 2102045, 774, 2103079, 1647680, 590857, 65538, 65539, 4803732, 65541, 7955574, 2692135, 598360, 1117457, 4792626, 5842235, 2697572, 65797, 65798, 1644839, 6899320, 2174545, 4277866, 3221051, 4807268, 2700917, 1642006, 2711151, 6374192, 3221305, 3742498, 8988507, 593692, 4798253, 66310, 3221303, 5912640, 8538177, 2777202, 6965331, 8015924, 7490661, 131078, 2235439, 6439288, 131329, 131330, 6968691, 131332, 3810613, 3811654, 3811655, 1708568, 3811897, 2783890, 6429235, 2230804, 1711685, 656910, 9071207, 6951712, 5378849, 3818362, 2760499, 1184540, 1707805, 6959966, 9059159, 9122928, 7022649, 4927554, 7547963, 7020612, 3874869, 4924486, 8066103, 2825512, 4931953, 3878226, 5977451, 2301228, 196869, 2303326, 9659751, 7541320, 6507129, 4403794, 197123, 2833020, 722445, 4406926, 9129591, 2826024, 4421513, 2310994, 197379, 4397868, 197381, 2827062, 4932423];
            }
            return [-1, 1, 3680322, 3, 8932452, 5, 6840390, 2105399, 4204856, 257, 258, 5251387, 3679540, 261, 5262750, 2625823, 5773880, 3154473, 8395322, 9974347, 4205164, 3154477, 526870, 528951, 4213648, 3681089, 770, 5247779, 2631484, 2101021, 774, 2104103, 1647680, 65537, 65538, 65539, 4802708, 65541, 7955574, 2167847, 599384, 592145, 5316922, 5318971, 3222884, 65797, 65798, 2171191, 6900352, 2174545, 4277866, 3222075, 4806244, 2700917, 2166294, 2711151, 6374192, 2698041, 3217186, 8988507, 593692, 4798253, 66310, 3221311, 5913664, 9062473, 2777202, 6441043, 8015924, 7489637, 131078, 2235439, 6439288, 131329, 131330, 6443387, 131332, 3810613, 3811654, 3810631, 2233888, 3810865, 2783882, 6429227, 2230804, 1711677, 657942, 9070183, 6951712, 4854561, 3818362, 3285827, 1184540, 1183509, 6960990, 9058135, 9123952, 7022649, 4927562, 7547963, 7019580, 3872813, 4923462, 8067135, 2825512, 4406641, 3878226, 5977451, 2825516, 196869, 2303326, 9659751, 7541320, 6507129, 4928082, 197123, 2833020, 198149, 4407950, 9129591, 2826024, 4421513, 2312018, 197379, 5446436, 197381, 2827062, 4932423];
        }
        if (frame < 32) {
            return [-1, 1, 3680322, 3, 8932452, 5, 6315078, 2105399, 3679544, 257, 258, 4729155, 3678516, 261, 5262750, 2101535, 5773880, 3153449, 7871026, 9450059, 4205164, 3154477, 526870, 528951, 4737936, 3681089, 770, 5247779, 2631492, 1576725, 774, 2104103, 1647680, 65537, 65538, 65539, 4802708, 65541, 7955574, 1642527, 599384, 67849, 5316922, 5319995, 2697572, 65797, 65798, 3218735, 6899328, 2174545, 4277866, 3222075, 4807268, 2700917, 2167326, 2711151, 6374192, 2698041, 3217186, 8988507, 68372, 4798253, 66310, 3221311, 5911616, 9063497, 2778226, 6440019, 8015924, 7489637, 131078, 2758695, 6439288, 131329, 131330, 6968699, 131332, 3810621, 3811646, 3810631, 2234920, 3810865, 2783882, 5904939, 2230804, 1710645, 1182230, 9070183, 6951712, 4854561, 3294074, 3811131, 1184532, 658189, 6960990, 9058135, 9122928, 7022649, 4927554, 7547963, 7019580, 2823213, 4923462, 8067135, 2825512, 4406641, 3879258, 5452139, 2825516, 196869, 2303318, 9135463, 7541320, 7031417, 4403794, 197123, 2833020, 198149, 4407950, 9129591, 2826032, 4421513, 2312018, 197379, 5446444, 197381, 2827062, 4932431];
        }
        if (frame < 33) {
            return [-1, 1, 3679298, 1035, 9456732, 5, 6315078, 2104367, 3679536, 257, 258, 4207939, 3154228, 261, 5262750, 1577247, 5773880, 3152417, 7871026, 9450059, 4205172, 3153453, 526870, 528951, 4737936, 3681089, 770, 5247779, 2632524, 1051413, 774, 2104111, 1647680, 65537, 65538, 65539, 4801676, 65541, 7955574, 1117215, 599384, 66825, 5316922, 4796739, 2697572, 65797, 65798, 3743015, 6899328, 2698833, 4277874, 3222075, 4807268, 2700917, 2168350, 2711151, 6374192, 3222329, 2692898, 8988507, 67340, 4798253, 66310, 3221311, 5385280, 9063497, 2778226, 5915739, 8014900, 7489637, 131078, 2758695, 6438264, 131329, 131330, 6968691, 131332, 3810621, 3810622, 3811655, 2235952, 3809841, 2783882, 5904939, 2230804, 1186357, 1707542, 9594471, 6951712, 4854561, 3293050, 4336443, 1183508, 132877, 6960998, 9057103, 9122928, 7021625, 4927554, 7547963, 7019580, 2298917, 4923454, 8067135, 2301224, 4406641, 4404578, 5452139, 2825516, 196869, 2303318, 9134431, 7542344, 7032433, 4403794, 197123, 2833020, 197125, 3883662, 9129591, 2826032, 4421513, 2312018, 197379, 5447468, 197381, 2827062, 4932431];
        }
        return [-1, 1, 3679290, 1035, 9456732, 5, 6314054, 2104367, 3678504, 257, 258, 3686731, 3154228, 261, 5262750, 1577247, 5773880, 3151393, 7346738, 9450059, 4205172, 3153453, 526870, 528951, 4738960, 3681089, 770, 5247779, 3156820, 527125, 774, 2104111, 1647680, 65537, 65538, 65539, 4801676, 65541, 7431286, 592927, 599384, 65793, 5316922, 4796739, 2697572, 65797, 65798, 4790559, 6898296, 2699857, 4277874, 3746363, 4807268, 2699885, 2169382, 2710127, 6374192, 3221297, 2692898, 8988507, 67340, 4798253, 66310, 3220287, 5383224, 9063497, 2779258, 5915739, 8014900, 7489637, 131078, 2757663, 5913976, 131329, 131330, 7494003, 131332, 3286333, 3809598, 3811655, 2236984, 3808809, 2783882, 5904939, 2230804, 1185325, 1707542, 9594471, 6951712, 4853537, 3293050, 4861755, 1707796, 131845, 6960998, 9581391, 9122928, 7021625, 4926530, 7548987, 7019580, 1773605, 4924478, 8067135, 2300200, 4406641, 4930922, 5452139, 2825516, 196869, 2303318, 9134431, 8066632, 7032433, 4403794, 197123, 2833020, 197125, 3883662, 9129591, 2826032, 3897225, 2312018, 197379, 5447476, 197381, 2828086, 4932431];
    }
    if (frame < 40) {
        if (frame < 37) {
            if (frame < 35) {
                return [-1, 1, 3679290, 526355, 9456732, 5, 6314054, 2104367, 3153192, 257, 258, 3161419, 3153204, 261, 5263774, 1051927, 5774904, 3151393, 7346738, 9450059, 4205172, 3153453, 526870, 529975, 4737936, 3681089, 770, 5247779, 4206420, 526093, 774, 2104111, 1648704, 65537, 65538, 65539, 4801676, 65541, 7954550, 67607, 599384, 65793, 4792634, 4797763, 2697572, 65797, 65798, 4790567, 6898296, 2699857, 3753586, 3745339, 4807268, 2699885, 2169382, 2710127, 6374192, 3221297, 2168610, 8463195, 66308, 4798253, 66310, 3221311, 5383224, 9063497, 2779258, 5391451, 7490612, 7489637, 131078, 2756639, 5913976, 131329, 131330, 7494003, 131332, 3286333, 3809590, 4335943, 2762304, 3808809, 2782858, 5904939, 2230804, 1185325, 2231838, 9595495, 6951712, 4854561, 3293050, 4860731, 1183508, 131845, 6960998, 9581391, 9122928, 7022649, 4926530, 7548987, 7019580, 1248285, 4399166, 8067135, 2300200, 4406641, 4930922, 5452139, 2825516, 196869, 2303318, 9134431, 8066632, 7032433, 3879506, 197123, 2831996, 197125, 3883662, 9129583, 2827056, 3897225, 2312018, 197379, 5449532, 197381, 2827062, 4932431];
            }
            if (frame < 36) {
                return [-1, 1, 3679298, 1051667, 9456732, 5, 5789766, 2627623, 2627880, 257, 258, 2637131, 2628916, 261, 5263774, 526615, 5774904, 2626073, 7346738, 9451083, 4205172, 3153461, 526870, 529975, 4737936, 3156801, 770, 5246755, 5256012, 1805, 774, 2104111, 1648704, 65537, 65538, 65539, 4800652, 66565, 7954550, 66575, 599384, 65793, 4792634, 4798795, 3221860, 65797, 65798, 4790567, 6897272, 2699857, 3754610, 3745339, 4807268, 2699885, 2169382, 2710127, 6374192, 3221297, 1644322, 8463195, 66308, 4799277, 66310, 3221311, 5382208, 9063497, 2779250, 5391443, 7490612, 8013925, 131078, 2232351, 5913976, 131329, 131330, 7492971, 131332, 3286333, 3809590, 4335943, 2763328, 3807785, 2782858, 5903915, 2230804, 660013, 2232862, 9595495, 6951712, 4854561, 3293050, 4859699, 1182476, 131845, 6960998, 9581391, 9122928, 7022657, 4926538, 7548987, 7018556, 722965, 3873846, 8591423, 2300200, 3882353, 4930930, 5452139, 2825516, 196869, 2303318, 9134431, 8066632, 7032433, 3879506, 197123, 2831996, 197125, 3883662, 9129583, 2827056, 3897225, 2312018, 197379, 4926268, 197381, 2826030, 4408143];
            }
            return [-1, 1, 4204610, 1052699, 9455708, 5, 5788742, 2627623, 2103584, 257, 258, 2637131, 2628916, 261, 5263774, 2319, 5774904, 2626073, 7346738, 9451083, 4205172, 2629173, 526870, 529975, 4736912, 3156801, 770, 5246755, 6305612, 773, 774, 2104111, 1648704, 65537, 65538, 65539, 4800652, 590861, 7954550, 65543, 599384, 65793, 4268338, 4798795, 3221860, 65797, 65798, 4790575, 6897272, 3224145, 3754610, 3745339, 4807268, 2176621, 2170414, 2710119, 6374192, 3220273, 1644322, 8463187, 66308, 4799277, 66310, 3746623, 5382208, 8539209, 2778226, 4866131, 7490612, 8014949, 131078, 2231319, 5913976, 131329, 131330, 7492971, 131332, 3286333, 4333870, 4335943, 2765384, 3807785, 2782858, 5379627, 2230804, 660013, 2232862, 9595495, 6951712, 4854561, 3293050, 4858675, 1182476, 131845, 6960998, 9580367, 9122928, 7022657, 4926538, 7548987, 7018548, 197645, 3873838, 8592447, 1775912, 3882353, 4930930, 5452139, 2825516, 196869, 2303318, 9134431, 8066632, 7033457, 3879506, 197123, 2831988, 197125, 3883662, 9129583, 2302768, 3896201, 2312018, 197379, 4927292, 197381, 2826030, 4408143];
        }
        if (frame < 38) {
            return [-1, 1, 4204602, 1576987, 9455708, 5, 5788742, 2626599, 1577248, 257, 258, 2636115, 2629940, 261, 5263774, 1295, 5774904, 2101785, 7346738, 9451083, 4205172, 2629173, 526870, 529975, 4736912, 3157817, 770, 5246755, 6305604, 773, 774, 2104111, 1648704, 65537, 65538, 65539, 4800652, 590861, 7955566, 65543, 599384, 65793, 4268338, 4274507, 3221868, 65797, 65798, 5314863, 6896248, 3224145, 3754610, 3745339, 4807268, 2699885, 2170414, 2710119, 6374192, 3220273, 1119002, 8463187, 66308, 4799277, 66310, 3746623, 5382208, 9064521, 2779258, 4866131, 7490612, 8014949, 131078, 1707031, 5913976, 131329, 131330, 6968683, 131332, 3286333, 4333870, 4335943, 3289672, 3283489, 2782858, 5379627, 2230804, 660005, 2233894, 9595495, 6951712, 4854561, 3293050, 4859699, 658188, 131845, 6960998, 9580367, 9122928, 7547969, 4402242, 7547963, 7018548, 197637, 3873846, 8592447, 2301224, 3882353, 4930930, 5452139, 2825516, 196869, 2303318, 9134431, 8066632, 7032433, 3879506, 197123, 2831996, 197125, 3883662, 9129583, 2302768, 3897225, 2312018, 197379, 4405060, 197381, 2824998, 4408143];
        }
        if (frame < 39) {
            return [-1, 1, 4203578, 2101275, 9456732, 5, 5788742, 2625567, 1051928, 257, 258, 2635091, 2629940, 261, 4739486, 263, 5774904, 1577497, 7346738, 9452115, 4205172, 2629173, 526870, 529975, 4736912, 3157817, 770, 5247787, 5781316, 773, 774, 2104111, 1648704, 65537, 65538, 65539, 4799628, 591885, 7955566, 65543, 599392, 65793, 3744050, 4273475, 3221868, 65797, 65798, 5315895, 6896248, 3224145, 3755634, 3745339, 4807268, 2699885, 2694702, 2710119, 6374192, 3219241, 593690, 8463195, 66308, 4799277, 66310, 3746623, 5907520, 9064529, 2779258, 4866131, 7490612, 7490661, 131078, 1182743, 5913976, 131329, 131330, 6968683, 131332, 3286333, 4333870, 4335943, 3288648, 3282465, 2782858, 5379627, 2230804, 660005, 2233894, 9071199, 6951712, 4854561, 3293050, 5385011, 657164, 131845, 6960998, 9580367, 9121904, 7547969, 4401218, 7547963, 7019572, 196613, 4399158, 8592455, 2301224, 3357033, 5456242, 5452139, 2825516, 196869, 2303318, 8610143, 8066632, 7032433, 3879506, 197123, 2831996, 197125, 3883670, 9129583, 2827048, 3897225, 2312018, 197379, 3881796, 197381, 2824998, 4932431];
        }
        return [-1, 1, 4203578, 2625563, 9456732, 5, 5788742, 2624543, 526608, 257, 258, 2635091, 2629940, 261, 4738462, 263, 5774904, 1577497, 7346738, 9452115, 4205172, 2629173, 526870, 529975, 5261200, 3157817, 770, 5772075, 5782340, 773, 774, 2104111, 1649728, 65537, 65538, 65539, 4275332, 591885, 7956590, 65543, 599392, 65793, 3744058, 4272451, 3221868, 65797, 65798, 5315895, 6896248, 3224145, 3755634, 3745331, 4807268, 2699885, 2694702, 2710119, 6374192, 3218217, 593682, 7938907, 66308, 4799277, 66310, 3746631, 5907520, 9064529, 2779258, 4866131, 7490612, 7489637, 131078, 657431, 5913976, 131329, 131330, 6967659, 131332, 2762045, 4333870, 4335943, 3812928, 3282465, 3307146, 5379627, 2230804, 658981, 2234918, 9070175, 6951712, 4853537, 3294074, 5385019, 132876, 131845, 6960998, 9579335, 8597616, 7547969, 4401218, 7547963, 7019572, 196613, 4400190, 8592455, 2301216, 3357033, 5456250, 5452139, 2825516, 196869, 2302294, 8609119, 8066632, 7032433, 3879498, 197123, 2831996, 197125, 3884694, 9129575, 2827048, 3897225, 2312018, 197379, 3358532, 197381, 2823974, 4932431];
    }
    if (frame < 43) {
        if (frame < 41) {
            return [-1, 1, 4203578, 2626587, 9456732, 5, 5788742, 2100255, 526600, 257, 258, 2634067, 2629940, 261, 4739486, 263, 5774912, 1052185, 7346738, 9452115, 4206188, 2629173, 526870, 529975, 5261200, 3157817, 770, 5772075, 5780284, 773, 774, 2104111, 1649728, 65537, 65538, 65539, 4275332, 591893, 7431278, 65543, 599392, 65793, 3744058, 4272451, 3221868, 65797, 65798, 4792631, 7420536, 3224145, 3755634, 3744307, 4807268, 2699885, 2694702, 2710119, 6374192, 3218217, 592658, 7938907, 66308, 4799277, 66310, 3746631, 6433856, 9064529, 2779258, 4866131, 7490612, 7489637, 131078, 657431, 5913976, 131329, 131330, 6968691, 131332, 2762045, 3808558, 4335943, 3812928, 2758177, 3307146, 5379627, 2230804, 134693, 2234918, 9071207, 6951712, 4853537, 3294074, 5909307, 132876, 131845, 6960998, 9579335, 9121904, 7547969, 4401218, 7547963, 7019572, 196613, 3874878, 8593479, 2301216, 3357033, 4932986, 5452139, 2825516, 196869, 2302294, 8609119, 8066640, 7032433, 3879498, 197123, 3356284, 197125, 3884694, 9130607, 2826016, 3897225, 2312026, 197379, 2833228, 197381, 2823966, 4932431];
        }
        if (frame < 42) {
            return [-1, 1, 4203578, 2626595, 9455716, 5, 6313030, 1575959, 1288, 257, 258, 2633043, 2629940, 261, 4739486, 263, 5774912, 527889, 7346738, 9452115, 4206188, 2630197, 526870, 529975, 5261200, 3157817, 770, 5772075, 5778236, 773, 774, 2104111, 1649728, 65537, 65538, 65539, 4275332, 1117205, 7431278, 65543, 599392, 65793, 4269370, 3747147, 3221868, 65797, 65798, 4269367, 7421552, 3224145, 4278898, 3744307, 4807268, 2699885, 2694702, 2710119, 6374192, 3218209, 68362, 7938899, 66308, 4799277, 66310, 3746623, 6434888, 9065553, 2779258, 4340819, 8014900, 7489637, 131078, 656399, 5913976, 131329, 131330, 6969715, 131332, 2762045, 3283246, 4336967, 4337216, 2233889, 2782858, 5379627, 2230804, 134685, 2234918, 9596519, 6951712, 4853537, 3294074, 5909307, 131844, 131845, 6960998, 9579335, 9121904, 7547969, 4401218, 7546939, 7018548, 196613, 3874870, 8593479, 2300192, 3357033, 4932986, 5452139, 2301228, 196869, 2302294, 8609119, 8066640, 7557745, 3879498, 197123, 3356284, 197125, 3883662, 9130607, 2824992, 3897225, 2312026, 197379, 2833228, 197381, 2822942, 4932431];
        }
        return [-1, 1, 4203578, 3150883, 8931428, 5, 6313030, 1575959, 256, 257, 258, 2632011, 2629940, 261, 4739486, 263, 5774912, 526865, 6822450, 9452115, 4206188, 2105909, 526870, 529975, 5261200, 3156793, 770, 5772075, 5777212, 773, 774, 2104111, 1649736, 65537, 65538, 65539, 4274308, 1117205, 7430262, 65543, 599392, 65793, 4269370, 3747147, 3221868, 65797, 65798, 3747135, 7945840, 3224145, 4278898, 3744307, 4282980, 2699885, 2694702, 2185831, 6374192, 3218209, 67338, 7937875, 66308, 4799277, 66310, 3746623, 6436936, 9065553, 2779258, 3816523, 8015924, 8013925, 131078, 132111, 5913976, 131329, 131330, 7495035, 131332, 2762045, 2233638, 4336967, 4337224, 2233889, 2781834, 4855339, 2230804, 134685, 2234926, 9596519, 6951712, 4329249, 3294074, 6433603, 131844, 131845, 6960998, 9579335, 9122928, 7547969, 4401218, 7546939, 6494260, 196613, 3350582, 8593479, 2300184, 2832745, 4932994, 5452139, 2301228, 196869, 2302294, 8609119, 8066640, 7557745, 3879498, 197123, 3356284, 197125, 3883662, 9130607, 2823960, 3897233, 2312026, 197379, 2307916, 197381, 2822942, 4408143];
    }
    if (frame < 44) {
        return [-1, 1, 4203578, 3151907, 8931428, 5, 6313030, 1051671, 256, 257, 258, 3156299, 2629940, 261, 4739486, 263, 5774912, 2577, 6822450, 9452115, 4206188, 2630197, 526870, 529975, 4735888, 3681081, 770, 5772075, 5251892, 773, 774, 2104111, 1649736, 65537, 65538, 65539, 4274308, 1117205, 7430254, 65543, 599392, 65793, 4269370, 4271435, 3222892, 65797, 65798, 3748159, 7945848, 3224145, 4278898, 3744307, 4807268, 2699885, 3218990, 2184807, 6898480, 3217185, 67338, 7937875, 66308, 4799277, 66310, 3746623, 6961224, 9066577, 2779258, 3815499, 8015924, 7489637, 131078, 132103, 5388664, 131329, 131330, 7495035, 131332, 2762037, 2232614, 4335943, 4861512, 2233889, 2781834, 5379627, 2230804, 133661, 2234926, 9597543, 6951712, 4853537, 3294074, 5909307, 131844, 131845, 6960998, 9579335, 9121904, 7547969, 4401218, 7546939, 6494260, 196613, 3350582, 8593479, 2299160, 2832745, 4934018, 5452139, 2301228, 196869, 2302294, 8609119, 8067664, 7557745, 3878474, 197123, 3356284, 197125, 3884686, 9130607, 2823960, 3897225, 2312026, 197379, 2307916, 197381, 2298654, 4408143];
    }
    if (frame < 45) {
        return [-1, 1, 4203578, 3151907, 9455708, 5, 6313030, 1050647, 256, 257, 258, 3156307, 2629940, 261, 4215198, 263, 5774912, 1545, 6822450, 9451083, 4206188, 2630197, 526862, 529975, 4735880, 3681081, 770, 5772075, 4725556, 773, 774, 2104111, 1649736, 65537, 65538, 65539, 4274308, 1117205, 7431278, 65543, 599384, 65793, 3745082, 4272467, 3222884, 65797, 65798, 3224895, 7945848, 3224145, 4279922, 3744307, 4807268, 2699885, 3218990, 2184807, 6898480, 2692897, 66306, 7937875, 66308, 4799277, 66310, 3746623, 6961224, 9066577, 2779258, 3815499, 8015924, 7489637, 131078, 131079, 5388664, 131329, 131330, 7496059, 131332, 3286325, 1708318, 4335943, 4861504, 1709601, 2781834, 5379627, 2230804, 133653, 2234926, 9597543, 6951712, 4853537, 3294074, 5908283, 131844, 131845, 6960998, 9579335, 9121904, 7547969, 4401218, 7546939, 6494260, 196613, 3350582, 8594503, 2822424, 2832745, 4935050, 5452139, 2301228, 196869, 2301262, 8609119, 8067664, 7558761, 3878474, 197123, 3356284, 197125, 4408974, 9130607, 2822936, 3897225, 2312026, 197379, 2306892, 197381, 2298654, 4408143];
    }
    return [-1, 1, 4203578, 3151907, 9455708, 5, 5788742, 526359, 256, 257, 258, 3156307, 2629932, 261, 4215198, 263, 5774912, 1545, 6822450, 8926795, 4206188, 2630189, 526862, 529975, 4735880, 3680049, 770, 5772075, 3675956, 773, 774, 2104111, 1649736, 65537, 65538, 65539, 4275332, 1118237, 7431278, 65543, 599384, 65793, 3745082, 4272467, 3222884, 65797, 65798, 3225927, 7946880, 3225169, 4279922, 3220027, 4807268, 2699885, 3218990, 2184807, 6898480, 2692897, 66306, 7937875, 66308, 4799277, 66310, 3746623, 7485512, 9067609, 2253946, 3815499, 8015924, 7489637, 131078, 131079, 5388664, 131329, 131330, 7497083, 131332, 3286325, 1182998, 4335943, 4861504, 1709601, 2781826, 5379627, 2230804, 133653, 2234926, 9598575, 6951712, 4853537, 3294066, 5908283, 131844, 131845, 6960998, 9579335, 9121896, 7547969, 4402242, 7546939, 6494252, 196613, 2826294, 8594503, 2822424, 3357033, 4936074, 5452139, 2301228, 196869, 1776974, 8609127, 8067664, 7559785, 3878474, 197123, 3357308, 197125, 4408982, 9130607, 2298648, 3897225, 2312026, 197379, 2306900, 197381, 1774366, 4408143];
}

(:extendedCode)
function ray1(frame as Number) as Array<Number> {
    if (frame < 23) {
        if (frame < 11) {
            if (frame < 5) {
                if (frame < 2) {
                    if (frame < 1) {
                        return [-1, 1, 2627618, 3, 7891076, 5, 4209742, 7358559, 6303024, 257, 2117986, 4204875, 260, 1051933, 262, 3676463, 6832736, 7879225, 4205130, 2634307, 516, 4728381, 7349814, 3681887, 4209488, 9452385, 1053474, 771, 5253948, 773, 5259110, 3155767, 8987704, 65537, 65538, 1642523, 4270148, 4797525, 65542, 65543, 65792, 1127753, 593178, 1123635, 3217692, 4273501, 4269390, 8472895, 3224144, 66049, 593434, 2176611, 5853836, 66053, 3749462, 3221055, 4801408, 3741465, 4798282, 3221307, 5329796, 3221301, 6373206, 66311, 3297368, 5386305, 1708058, 131075, 4336716, 4331565, 658454, 6439047, 3812680, 131329, 3826050, 2240827, 3810620, 131333, 131334, 4862287, 131584, 2760233, 3292754, 4336187, 131588, 5903925, 131590, 4337239, 131840, 7489393, 131842, 3302243, 131844, 3807013, 4335454, 131847, 4403272, 2827337, 6508634, 1771539, 4932668, 7036037, 4938894, 4400191, 196864, 196865, 3877178, 2299171, 7031148, 196869, 1249566, 3347751, 4927072, 8070729, 7029314, 3355219, 9120340, 3353149, 3353158, 197127, 197376, 197377, 197378, 6509459, 9660268, 3352381, 197382, 197383];
                    }
                    return [-1, 1, 2627626, 3, 8416380, 5, 4735054, 6834271, 6303024, 257, 2117986, 4204875, 260, 1051925, 262, 3676455, 6832728, 7879225, 4205130, 3157571, 516, 4729405, 7349814, 3157599, 4209488, 9452385, 1053474, 771, 5252924, 773, 4734822, 3155767, 8987704, 65537, 65538, 1642523, 4270148, 4273245, 65542, 66575, 65792, 1127753, 1118490, 1123635, 3741980, 4273501, 4270406, 8472895, 3224144, 66049, 1118746, 2176611, 5853836, 66053, 3749470, 3745343, 4801408, 3741465, 4797258, 3222331, 5329796, 3221301, 6374230, 66311, 3296344, 4862017, 1708058, 131075, 4336716, 4332589, 658454, 6438023, 3812680, 131329, 3826050, 2240827, 3810620, 131333, 131334, 4862287, 131584, 2760233, 3292754, 4336187, 131588, 5903925, 131590, 4337239, 131840, 7489393, 131842, 3302243, 131844, 3807013, 3811166, 131847, 4404296, 3353681, 6508634, 1771539, 4932668, 7036037, 5462150, 4400191, 196864, 196865, 3352898, 2299171, 7031148, 196869, 1249566, 3872039, 4927072, 8070729, 7552578, 3356243, 9120340, 2828861, 3353158, 197127, 197376, 197377, 197378, 5985171, 9660268, 3352381, 197382, 197383];
                }
                if (frame < 3) {
                    return [-1, 1, 2627626, 3, 8416380, 5, 5260374, 6834271, 6303024, 257, 2117986, 4204867, 260, 1051925, 262, 3676455, 6307416, 7355961, 4205130, 3680827, 516, 4729405, 7349814, 3157599, 4209488, 9452393, 1053474, 771, 5252916, 773, 4734822, 3155767, 8987704, 65537, 65538, 1642523, 4270148, 4273245, 65542, 67607, 65792, 1127753, 1643810, 1123635, 3741988, 4274525, 4270406, 8473919, 3224136, 66049, 1643034, 2176611, 5853836, 66053, 3749470, 3745343, 4801408, 3741465, 4797258, 3222331, 5329796, 3220277, 6374230, 66311, 3820632, 4860993, 1183770, 131075, 4336716, 4332589, 1182750, 5912703, 3813704, 131329, 3826050, 2240827, 3810620, 131333, 131334, 5386583, 131584, 2761257, 3292754, 4860475, 131588, 5903925, 131590, 4337239, 131840, 7489401, 131842, 3302243, 131844, 3807013, 3811166, 131847, 4928592, 4405337, 6508642, 1771539, 4932668, 6511749, 5462150, 4400191, 196864, 196865, 3352898, 2299171, 7031148, 196869, 1249566, 3873063, 4927072, 8069705, 7551554, 3357267, 9119316, 2828861, 3353158, 197127, 197376, 197377, 197378, 5985171, 9660268, 3351357, 197382, 197383];
                }
                if (frame < 4) {
                    return [-1, 1, 2627626, 3, 8416372, 5, 5261398, 6834271, 5778736, 257, 2117986, 4204867, 260, 1051925, 262, 3675431, 6307416, 7355961, 4204106, 4204091, 516, 5253693, 7349814, 3158623, 4209496, 9452393, 1053474, 771, 5252916, 773, 4734822, 3155767, 8987704, 65537, 65538, 1642523, 3745860, 4273245, 65542, 592927, 65792, 1127753, 2693410, 1123635, 4266276, 4274533, 4270406, 8998207, 3224136, 66049, 1643042, 2176611, 5853836, 66053, 3749470, 3745343, 4801408, 3740441, 4797258, 3222339, 5329796, 3220277, 6374230, 66311, 3820632, 4336705, 1183770, 131075, 4336716, 4856877, 1182750, 5387391, 3813704, 131329, 3826050, 2239803, 3810620, 131333, 131334, 5911895, 131584, 2761257, 3292754, 4861499, 131588, 5903925, 131590, 4861527, 131840, 7489401, 131842, 3302243, 131844, 3807013, 3811158, 131847, 4928592, 4931681, 6508642, 1772563, 4932668, 6511749, 5462150, 4400183, 196864, 196865, 3353922, 2299171, 7031156, 196869, 1249566, 3873071, 4927072, 8069705, 7550530, 3358283, 9119316, 2828861, 3353158, 197127, 197376, 722689, 197378, 5984147, 9661292, 3351357, 197382, 197383];
                }
                return [-1, 1, 2627626, 3, 8417396, 5, 4736086, 6834271, 6303024, 257, 2117986, 4203843, 1292, 1576221, 262, 3151143, 5781080, 7355961, 4204106, 4727355, 516, 5253693, 7349814, 3159647, 4208472, 9452393, 1578786, 771, 5252916, 773, 4734822, 3155767, 8987704, 65537, 65538, 1642523, 3745852, 4273245, 65542, 1119279, 65792, 1127753, 2693418, 1122611, 3743012, 4798813, 4270406, 8998207, 3224144, 66049, 2167330, 2176611, 5329548, 66053, 3750494, 3745343, 4800384, 3740441, 4796234, 3222339, 5329796, 3219245, 6374230, 66311, 4342872, 4336705, 1182746, 131075, 4336716, 4857909, 1708062, 5912711, 3813704, 131329, 4350338, 2239803, 3810620, 131333, 131334, 6437207, 131584, 2761257, 3820122, 4862531, 131588, 6428213, 131590, 4862551, 131840, 7489401, 131842, 3302243, 131844, 3808037, 3812190, 131847, 4927568, 5458009, 6508642, 1772563, 5456956, 6511749, 5461126, 4399159, 196864, 196865, 3352898, 2299171, 7032180, 196869, 1249566, 3874095, 4927072, 8069705, 8074818, 3359315, 9119316, 2828861, 3353158, 197127, 197376, 722697, 197378, 5984147, 9661292, 3352381, 197382, 197383];
            }
            if (frame < 8) {
                if (frame < 6) {
                    return [-1, 1, 2627626, 3, 8942708, 5, 4735070, 6834271, 6304048, 257, 2117986, 4728123, 526612, 1577245, 262, 3151143, 5779024, 6830641, 4204098, 5251643, 516, 5253701, 7349814, 3160679, 4208472, 9453417, 1578786, 771, 5252916, 773, 4734814, 3155767, 8987712, 65537, 65538, 1642523, 3745852, 3747933, 65542, 1645623, 65792, 1127753, 3217706, 1122611, 3218732, 4798813, 4270406, 8999231, 3749456, 66049, 3215898, 2176611, 5328524, 66053, 3750494, 3745343, 4800384, 3740441, 4796234, 3222339, 5328772, 3219245, 6374230, 66311, 4865104, 4335681, 658450, 131075, 4861004, 4858933, 1708062, 5912711, 3813704, 131329, 4351370, 2238787, 3811644, 131333, 131334, 6439255, 131584, 2761257, 4870754, 5386819, 131588, 6428213, 132622, 4862551, 131840, 7489401, 131842, 3302243, 131844, 4332325, 3813214, 131847, 4927568, 5459033, 6508642, 1772563, 5456956, 6511757, 5461118, 4399159, 196864, 196865, 3352898, 2299171, 7032180, 196869, 1248542, 3874095, 4927072, 8069713, 8074818, 3361363, 9119316, 3353149, 3877446, 197127, 197376, 722697, 197378, 5459859, 9661292, 3352381, 197382, 197383];
                }
                if (frame < 7) {
                    return [-1, 1, 2627626, 3, 8943732, 5, 4209758, 6833239, 6304048, 257, 2117986, 4727099, 527644, 1577245, 262, 2625823, 5776968, 6830641, 4204098, 6299195, 516, 4729413, 7349814, 3161703, 4732760, 9453417, 1578786, 771, 5251892, 781, 4734814, 3156799, 9512000, 65537, 65538, 1642523, 3745852, 3747933, 65542, 2170943, 65792, 1127753, 3218738, 1122611, 2695468, 4798813, 4270406, 8999231, 3750488, 66049, 3740186, 2700899, 4804228, 66053, 4274774, 4270655, 4800384, 3740441, 4270922, 3222339, 5328772, 3218221, 6374222, 66311, 5387336, 4335681, 658450, 131075, 4861004, 4859965, 2232350, 5913743, 3813704, 131329, 4351370, 2238787, 3811644, 131333, 131334, 6964575, 131584, 2761257, 5921378, 5387843, 131588, 6428213, 132622, 4863575, 131840, 6965113, 131842, 3826531, 131844, 4332333, 3289958, 131847, 4927560, 5460049, 6508642, 1772563, 5456948, 6511757, 5460094, 4399159, 196864, 196865, 3352898, 2300195, 7032180, 196869, 1248542, 3875119, 4927072, 8594001, 8598082, 2838099, 9119324, 3353141, 3877438, 197127, 197376, 1248009, 197378, 5459851, 9661292, 3352381, 197382, 197383];
                }
                return [-1, 1, 2627626, 3, 8419444, 5, 4208726, 6834263, 6304048, 257, 2119010, 4202803, 1577244, 1577245, 262, 2101535, 5776968, 6306353, 4204098, 6299195, 516, 4730437, 7349814, 3161695, 4208464, 9453417, 1578786, 771, 5251892, 526093, 4734814, 3156791, 9512000, 65537, 65538, 1642523, 3745852, 3749981, 65542, 2694199, 65792, 1127753, 3218738, 1122611, 2696500, 4797789, 4794694, 9000255, 4274776, 66049, 3741218, 2701923, 4804228, 66053, 3750486, 4270655, 4800384, 3740441, 4270922, 3222339, 4804484, 3218213, 5848910, 66311, 5910600, 4335689, 657426, 131075, 4861004, 4860989, 2232350, 5913743, 3814728, 131329, 4351370, 2238787, 3810620, 131333, 131334, 6964575, 131584, 2761257, 5921378, 5388867, 131588, 6428213, 658974, 4338263, 131840, 6964089, 131842, 3826531, 131844, 4332325, 3290982, 132879, 4925512, 4934745, 6508642, 1772563, 5456948, 6511757, 5459062, 4399159, 196864, 196865, 3352898, 2300195, 7032180, 196869, 1248542, 3875127, 4927072, 8594001, 8598074, 3361363, 9119316, 3352117, 3877438, 198151, 197376, 1248009, 197378, 5459859, 9662316, 3352381, 197382, 197383];
            }
            if (frame < 9) {
                return [-1, 1, 2627626, 3, 8419444, 5, 4207702, 6834271, 6304048, 1281, 2119010, 4201779, 2102564, 1577245, 262, 2101543, 5776968, 5781041, 4204098, 6298163, 516, 4731469, 7875126, 3161695, 4207440, 9453417, 2103074, 771, 5251892, 526093, 4734814, 3156791, 9511992, 65537, 65538, 1642523, 3745860, 3751005, 65542, 3217455, 65792, 1127753, 3219770, 1122611, 2173236, 4273501, 4794694, 9000255, 4274776, 66049, 3741218, 2701923, 5328516, 66053, 3749462, 4270655, 4800384, 3740441, 4270922, 3222339, 4803460, 3217189, 5323598, 66311, 6433856, 4335689, 132106, 131075, 4861004, 4336701, 2756638, 6438039, 3814728, 131329, 4351370, 2762051, 3810620, 131333, 131334, 6963551, 131584, 2761265, 6445666, 5388875, 131588, 6428213, 1185326, 4338263, 131840, 6964089, 131842, 3826531, 131844, 4333349, 3290982, 132879, 4400192, 3886169, 6508642, 1772563, 5456948, 6511757, 4933742, 4398127, 196864, 196865, 3352898, 2299171, 7031156, 196869, 1248542, 3876151, 4402784, 8595025, 8598074, 3884627, 8595028, 3352117, 3877438, 199183, 197376, 1249041, 197378, 5984147, 9662316, 2828093, 197382, 197383];
            }
            if (frame < 10) {
                return [-1, 1, 2627626, 3, 8419444, 5, 4206670, 6834271, 6304056, 1289, 2119010, 3677483, 3151140, 1577245, 262, 1577255, 5252680, 5256761, 3679810, 6298163, 516, 4732493, 7875134, 3161687, 4207440, 9453417, 2103074, 771, 5251892, 1051405, 4734814, 3156791, 9511992, 65537, 65538, 1642523, 4271172, 3753061, 65542, 4264999, 65792, 1127753, 3744066, 1121587, 2173244, 4273501, 4794694, 9000255, 4799056, 66049, 3741218, 2701923, 5328508, 66053, 3749462, 3746367, 4800376, 3740441, 4270922, 3222339, 4803468, 3217189, 5322566, 66311, 6432832, 4336721, 132106, 131075, 4335692, 4337733, 2756638, 6439063, 3815752, 131329, 4352394, 2762051, 3286332, 131333, 131334, 7487839, 131584, 2762289, 6445658, 5913163, 131588, 6428213, 1187390, 4337239, 131840, 6964089, 131842, 3826531, 131844, 4333349, 3292006, 133903, 4399168, 3360865, 6507618, 1771539, 5456948, 6511757, 4932710, 4398127, 196864, 196865, 3877186, 2299171, 7555436, 196869, 1248534, 3351863, 4402784, 8595025, 8597042, 4407891, 8595028, 3352117, 3877438, 723479, 197376, 1249041, 197378, 5984155, 9663340, 2828093, 197382, 197383];
            }
            return [-1, 1, 2627626, 3, 7893108, 5, 4730958, 6834271, 6304056, 1289, 2119010, 3677483, 3152164, 1577245, 262, 1577247, 6303304, 4207161, 4204098, 6299187, 516, 4732493, 7875134, 3162711, 4207440, 9453417, 2103074, 771, 5251892, 1576725, 4734814, 3681087, 9511992, 65537, 65538, 1118235, 3745860, 3754085, 65542, 4790311, 65792, 1127753, 3746122, 1121587, 2173244, 4272477, 5322054, 9524543, 4273744, 66049, 3743274, 2701923, 4803196, 66053, 3749462, 3745343, 4801400, 3740441, 4270922, 3222339, 4803460, 3217189, 5321542, 66311, 6956088, 4336721, 132098, 132107, 4335692, 4337733, 3281958, 6438039, 3814728, 131329, 4352394, 2762051, 3286332, 131333, 131334, 6438239, 131584, 2762289, 6441562, 5387851, 131588, 6428213, 2235958, 3812951, 131840, 6964089, 131842, 3826523, 131844, 4333349, 3819366, 658199, 4400192, 3358809, 6507610, 1772563, 5456948, 6511757, 4930654, 4398127, 196864, 196865, 3877186, 2300195, 7555436, 196869, 1248534, 3352895, 4402784, 8595025, 7548466, 4930123, 8596052, 3351093, 3877438, 1773079, 197376, 1249041, 197378, 6509467, 9662316, 2828093, 197382, 723735];
        }
        if (frame < 17) {
            if (frame < 14) {
                if (frame < 12) {
                    return [-1, 1, 2627626, 3, 7365740, 5, 5254230, 6835295, 6304056, 1289, 2119010, 3677483, 3676460, 1577245, 262, 1052959, 6829640, 3681849, 4204098, 6824491, 516, 4731469, 7876158, 3688031, 4732752, 9453417, 2104106, 771, 5251892, 1576733, 4733790, 3681087, 9511992, 65537, 65538, 1118235, 3745860, 4278373, 65542, 5314599, 65792, 1127753, 4271434, 1121587, 2173252, 4272477, 5848398, 9524543, 4272720, 67081, 3220010, 2701923, 4802172, 66053, 3749462, 3745343, 4801400, 3740441, 4271946, 3222339, 4803460, 3217189, 4797262, 66311, 6955064, 4336721, 131074, 658451, 4335692, 4337741, 3281958, 6438039, 3814728, 131329, 4352394, 2762051, 3286332, 131333, 131334, 5911903, 131584, 2762289, 6961754, 5386827, 131588, 6428213, 3283502, 3813975, 131840, 6963065, 131842, 3826523, 131844, 4333357, 3822438, 659223, 4925504, 3880017, 6507610, 1772563, 5456948, 6511757, 4928590, 4398127, 196864, 196865, 3878210, 2300195, 7554412, 196869, 1248534, 3352895, 4402784, 8595025, 7023162, 5976651, 8596052, 3350061, 4401726, 2298391, 197376, 1250073, 197378, 6509467, 9662316, 2829117, 197382, 1250087];
                }
                if (frame < 13) {
                    return [-1, 1, 2627626, 3, 6839404, 5, 5778518, 7359583, 6304056, 2321, 2117986, 3677483, 4200748, 1577245, 262, 527647, 7880264, 3156545, 4729418, 6824491, 516, 4731469, 7876166, 3689055, 4732752, 9453425, 2628394, 771, 5251892, 2102045, 4209502, 4205375, 9511992, 65537, 66570, 1118235, 3744828, 4279397, 65542, 5838895, 65792, 1126729, 4797778, 597299, 2173252, 4272477, 6374734, 9524551, 4271688, 67081, 3221042, 2701923, 4802164, 66053, 3750478, 3745343, 4802424, 3740441, 4271946, 3222339, 4803460, 2692893, 4796238, 66311, 6955056, 4336721, 131074, 659483, 4335700, 4337741, 3806246, 6438039, 3814720, 131329, 4352394, 2762051, 3286332, 131333, 131334, 5386599, 131584, 2762289, 6957658, 4862531, 131588, 6428213, 4331046, 3813975, 131840, 6438777, 131842, 3825499, 131844, 4333357, 3825510, 1183519, 4926520, 3876937, 6507610, 1772563, 5456948, 6511757, 4927558, 4397103, 196864, 196865, 3878210, 2300195, 7030124, 196869, 1248534, 3352895, 4927072, 8595025, 6497850, 6498883, 8596052, 3350061, 4401726, 3347991, 197376, 1774361, 197378, 6510491, 9662316, 2829117, 197382, 1252151];
                }
                return [-1, 1, 2627626, 1027, 7364716, 5, 5778518, 6835295, 6304056, 2321, 2119010, 3152171, 3677492, 1577245, 262, 527639, 7881288, 2630201, 5254730, 6302251, 516, 4206157, 7876166, 4211287, 4732752, 9453417, 2628394, 771, 5250868, 2103077, 4209502, 4205375, 9513016, 65537, 591882, 1118235, 3744828, 4801637, 65542, 5839919, 65792, 1127753, 4274514, 597299, 2173252, 4272477, 6374734, 9524551, 4270664, 592401, 3222074, 2701923, 4276852, 66053, 3749454, 3745343, 4802432, 3740441, 4271946, 3222339, 4803460, 2692893, 4796238, 66311, 6954032, 4337745, 131074, 1184803, 4335692, 4337741, 3807270, 6439063, 3813696, 131329, 4352394, 3287363, 3286332, 131333, 131334, 5385567, 131584, 2762289, 6433362, 4861507, 131588, 6429237, 4856358, 3813975, 131840, 6963065, 131842, 3826523, 131844, 4333357, 3822430, 1708831, 4926528, 4925513, 6508634, 1772563, 5456956, 7036045, 4926526, 4397103, 196864, 196865, 3878218, 2300195, 7030124, 196869, 1247510, 3352895, 4927072, 8595025, 5449290, 6497851, 8597084, 3349037, 4401726, 3346975, 197376, 1774361, 197378, 6510491, 9662316, 2828085, 197382, 2300719];
            }
            if (frame < 15) {
                return [-1, 1, 2627618, 1035, 7365748, 5, 6302806, 6834271, 6304056, 2321, 2119010, 2626851, 3678516, 1577245, 262, 526615, 8406608, 2104881, 5256778, 5780019, 1548, 4206157, 8400454, 4733519, 4732760, 9453417, 2627370, 771, 5250868, 2104101, 4209502, 4205375, 9513016, 65537, 591890, 1118235, 3744828, 5324901, 65542, 5839919, 65792, 1127753, 4274514, 597299, 2697540, 4795741, 6374734, 9524551, 3746376, 1643033, 2698810, 2701923, 4276844, 66053, 3749454, 3745343, 4802432, 3740441, 4271946, 3221315, 4803468, 2167581, 4795206, 66311, 6954032, 4337745, 131074, 1709099, 4335692, 4861005, 3807278, 6439063, 3813696, 131329, 4352394, 3813699, 3287356, 131333, 131334, 4860247, 131584, 2761265, 6433354, 4860483, 131588, 6429237, 4856358, 3813975, 131840, 6963065, 131842, 3826523, 131844, 4333365, 3820374, 1708831, 4927552, 6498385, 7032930, 1772563, 5457980, 7036045, 4925494, 4397103, 196864, 196865, 4402506, 2300195, 7030124, 196869, 723222, 3352895, 4928096, 8595025, 4401746, 7021115, 8598108, 3873317, 4401726, 3871263, 197376, 1774361, 197378, 7034771, 9662316, 2828085, 197382, 3349287];
            }
            if (frame < 16) {
                return [-1, 1, 2626594, 526355, 7366772, 5, 6303830, 6834271, 6828344, 527641, 2119018, 2101539, 3678524, 1577245, 262, 2319, 8408656, 1579561, 5782090, 5256763, 1548, 3680845, 8400454, 5254735, 4732760, 9453417, 2627362, 771, 5250868, 2105133, 4209502, 4205375, 9513016, 65537, 1117210, 1642523, 3220540, 5847141, 65542, 5839919, 65792, 1127753, 3751250, 597299, 2697540, 4795741, 6900038, 9523527, 3745344, 2168345, 2698818, 2701923, 4275812, 66053, 4273742, 3745343, 4802432, 3740441, 4271954, 3221315, 4804492, 1643293, 4795206, 66311, 6953000, 4337745, 131074, 2234419, 4334668, 4861005, 3807278, 6440087, 3813696, 131329, 4352394, 4339011, 2763068, 131333, 131334, 4860247, 131584, 2761265, 5908042, 4335171, 131588, 6429245, 5380646, 3814999, 131840, 6964089, 131842, 3826523, 131844, 4856629, 3818326, 2234151, 4928576, 7546969, 7033954, 1772563, 5457980, 7037069, 4924470, 4397103, 196864, 196865, 4402506, 2300195, 7030132, 196869, 723214, 3352895, 4928096, 8593993, 3353178, 7020083, 8598108, 3872293, 4401726, 3871271, 197376, 1775385, 197378, 7035795, 9661292, 2827061, 197382, 4396831];
            }
            return [-1, 1, 2627626, 1051667, 7366780, 5, 6304862, 6833247, 6828344, 527641, 2120042, 1577251, 3156284, 1577245, 262, 1295, 7883344, 1054249, 5783114, 4207163, 527900, 4206157, 8401478, 5779015, 5257048, 9453417, 3151650, 771, 4726572, 2105133, 4209502, 4206399, 9513016, 65537, 1118234, 1642523, 3220540, 5846109, 65542, 5316663, 65792, 1127753, 3751250, 597299, 2697540, 4795733, 6373710, 9523527, 4269632, 2692633, 2698818, 2701923, 4275812, 66053, 3749454, 3745343, 4802432, 3740441, 4272978, 3221315, 4804492, 1643293, 4795214, 66311, 5905456, 4337737, 131074, 3284019, 4334668, 4859981, 3808302, 6440087, 3813696, 132361, 4352394, 4339011, 2763068, 131333, 131334, 4860247, 131584, 2761265, 6433354, 4335171, 131588, 6429245, 5381678, 3814999, 131840, 6964089, 131842, 3826523, 131844, 4856629, 4866902, 2758439, 4402240, 7549017, 7033954, 1772563, 5457980, 7037069, 4924470, 4397103, 196864, 196865, 4402506, 2300195, 7554420, 196869, 723214, 3352903, 5452392, 8595025, 3352146, 6495795, 8598108, 3348005, 4401726, 3349039, 197376, 1774361, 197378, 7035795, 9662316, 3351341, 197382, 4921127];
        }
        if (frame < 20) {
            if (frame < 18) {
                return [-1, 1, 2103338, 2100243, 7366780, 5, 6306910, 6832223, 6828344, 528665, 2120042, 1577251, 3157316, 1577245, 262, 1287, 7357008, 1053217, 6308426, 3680827, 1053220, 4206157, 8925766, 5777991, 5258064, 9454441, 3152674, 771, 4726572, 2105133, 4210526, 4206399, 9514040, 65537, 1643554, 1642523, 3221564, 5846101, 65542, 5317687, 65792, 1127753, 3225938, 597299, 3221828, 4795733, 5848398, 8999239, 4269632, 3216921, 3223106, 2701923, 4274780, 66053, 3749454, 3221055, 4278144, 3740441, 4797266, 3221315, 4804492, 1119005, 4270926, 66311, 4857912, 4337737, 131074, 4333611, 4335692, 5384261, 3809326, 6441111, 4336960, 658713, 4353418, 4337987, 2763068, 131333, 131334, 4861271, 131584, 2761265, 6433354, 4335171, 131588, 6429245, 5381678, 3290719, 131840, 6964089, 132874, 4350811, 131844, 5380917, 5914454, 3282727, 3875896, 8074329, 7034978, 1772563, 5457980, 7038093, 4924478, 4397103, 196864, 196865, 4402506, 2300195, 7554412, 196869, 722190, 3352903, 5451368, 8595025, 3351106, 5970483, 8599132, 3348005, 4401726, 2826799, 197376, 1774361, 197378, 7035787, 9662324, 3350317, 197382, 4921127];
            }
            if (frame < 19) {
                return [-1, 1, 2103338, 2625563, 7366780, 5, 6308966, 6307935, 6828344, 528665, 2120042, 1052963, 3159364, 1577245, 262, 263, 6831696, 527897, 6833738, 2631227, 1055284, 4731469, 8926790, 6301247, 5258064, 9978729, 3676962, 771, 4725548, 1580853, 4210518, 4207423, 9514048, 65537, 2167842, 1642523, 3221564, 5846101, 65542, 5318711, 65792, 1127753, 3225938, 597291, 3221828, 4795733, 5322062, 8999239, 4269624, 3741209, 3223106, 2701923, 4274780, 66053, 3749454, 3222087, 4277120, 3217177, 4798290, 3221307, 5329804, 593693, 4270926, 66311, 3810376, 4338761, 131074, 5383211, 4335692, 5383237, 3810358, 6441111, 4336960, 660777, 4353418, 4337987, 2762036, 131333, 131334, 4862295, 131584, 2760241, 6957642, 4335171, 131588, 6429245, 5382710, 3291743, 131840, 7489401, 658186, 4349787, 131844, 5381949, 6963030, 3808039, 3349560, 8076377, 7559266, 1772563, 5982268, 7039117, 5447742, 4397103, 196864, 196865, 4402498, 2300195, 7554412, 196869, 722190, 3877191, 5451368, 8595025, 2825778, 5446195, 8599132, 2822685, 4402750, 2828855, 197376, 2298649, 197378, 6511499, 9662324, 3349293, 197382, 4922159];
            }
            return [-1, 1, 2103338, 2626587, 7366780, 5, 6308958, 6306911, 6828344, 1053985, 2120042, 1053995, 3159372, 1577245, 1294, 263, 5782104, 527897, 6309450, 1580595, 2103852, 4206149, 8926790, 6301255, 5258064, 9978729, 3676962, 771, 4725548, 2104117, 4734806, 4206399, 9514048, 67601, 2692130, 1118235, 3221564, 5846101, 65542, 5319743, 65792, 1652041, 3224914, 597291, 3747140, 4795733, 5321038, 8998215, 4270648, 3742241, 3223106, 2701923, 4274780, 66053, 3749454, 3222087, 4277120, 3217177, 4274010, 3745595, 5329804, 593685, 4795214, 66311, 3808312, 4338761, 131074, 5382187, 4859980, 5385285, 3811382, 6442135, 4335928, 1709345, 4353418, 4336963, 2762036, 131333, 131334, 4862295, 132616, 2761265, 6434386, 4335179, 131588, 6429245, 5383734, 3814999, 132864, 7489401, 1182482, 4350811, 131844, 5381949, 7487318, 3808047, 3350584, 8077401, 7559266, 1772563, 5982268, 7039117, 5447742, 4397103, 196864, 196865, 4402498, 2300195, 7554412, 196869, 722190, 3877191, 5452392, 8595025, 2301482, 4921907, 8599132, 2822685, 4401726, 2828855, 197376, 2298649, 197378, 6510475, 9662324, 3349285, 197382, 4923183];
        }
        if (frame < 21) {
            return [-1, 1, 2103338, 2627619, 7365756, 5, 6308958, 6306911, 6304056, 1053985, 2644330, 1055019, 3159372, 1577245, 525582, 263, 4732504, 527897, 6309450, 1054251, 2628140, 4205125, 8926790, 6301255, 5258064, 9978737, 3676962, 771, 4725548, 2628397, 4733782, 4206399, 9514040, 593953, 2693154, 1117211, 3221564, 5846101, 65542, 5320775, 65792, 1652049, 3223890, 1121579, 3747140, 4795733, 4795726, 8998215, 4270656, 3742249, 3222082, 3226211, 4274780, 66053, 3749454, 3222087, 4277120, 3217177, 4275034, 3746619, 4805516, 68373, 4795214, 66311, 3282992, 3814473, 131074, 5381163, 4861004, 5910597, 3812414, 6443167, 4335928, 2756889, 4353426, 4335939, 3285300, 131333, 131334, 4862295, 132616, 2761265, 5912154, 4336203, 132612, 6429245, 4860470, 3814999, 133896, 6965113, 1707794, 4350811, 131844, 5381949, 7488334, 4332335, 3875896, 7554137, 7559266, 1772563, 5982268, 7038093, 5972030, 3872815, 196864, 196865, 4402498, 2300203, 8078700, 196869, 197902, 3877191, 5453416, 8595025, 1776170, 3873339, 8600164, 2298397, 3876414, 2829887, 197376, 2298649, 197378, 6509451, 9661300, 3348261, 197382, 4924207];
        }
        if (frame < 22) {
            return [-1, 1, 1579050, 2628643, 6840444, 5, 5784662, 6306911, 6304056, 1579305, 2644330, 1055019, 3159372, 1577245, 525582, 263, 4207200, 527889, 6308426, 527899, 3151404, 3679805, 8401478, 6301255, 5783384, 9979761, 4201258, 771, 4725548, 2627373, 4733782, 4206407, 9514040, 1120305, 2693154, 1117211, 2697276, 6370381, 65542, 5321807, 65792, 1653073, 3748170, 1121579, 4271428, 5320021, 4794694, 8473927, 4271680, 3218985, 3222082, 3226203, 4274780, 66053, 3750478, 3222087, 4276096, 3217177, 4275034, 4270915, 4805516, 67341, 4795214, 66311, 2757672, 3814481, 131074, 5379123, 5385292, 6436941, 3813446, 6444191, 4860216, 3805457, 4353426, 3809603, 3285292, 132357, 131334, 4863311, 657936, 2761265, 5913186, 4860491, 132620, 6429245, 4337206, 4338255, 658192, 6965113, 1708826, 4350811, 131844, 4858685, 7488334, 4332335, 3875896, 7555161, 7558242, 1772563, 5982268, 7038101, 6496318, 3872807, 196864, 196865, 4401474, 2300203, 8078700, 196869, 197894, 3876167, 5453416, 8595025, 1250850, 3350075, 8601188, 1774109, 3876414, 2305599, 197376, 2298649, 197378, 6508427, 10185588, 3348261, 197382, 4925239];
        }
        return [-1, 1, 1579050, 2105387, 6840444, 5, 5784670, 6306911, 6304056, 1579305, 2643306, 1053987, 3159372, 1577245, 526606, 263, 4206168, 2577, 6308426, 527899, 3676716, 3680829, 8926790, 5776967, 5783384, 9978737, 4202282, 771, 4725548, 3152685, 4734806, 4206407, 9514040, 1644585, 3217442, 1117203, 2697276, 5323869, 65542, 5320783, 65792, 1653073, 3748162, 1122611, 4271428, 5320021, 4794702, 8473927, 4795968, 3220017, 3223106, 3226203, 4274780, 66053, 4273742, 3222087, 4276096, 3217177, 4276058, 4270907, 5329804, 67341, 4795214, 66311, 2757672, 3813449, 131074, 5381171, 5386316, 5911629, 3289158, 6443167, 4860216, 3806489, 4353426, 3810627, 3284268, 657685, 657678, 4862287, 1183248, 3285553, 5389930, 4861523, 656908, 6429245, 4338246, 3814991, 659216, 7489409, 2233114, 4349787, 132876, 4858685, 7488334, 4333367, 3351608, 7030881, 7559266, 1772563, 5982268, 7038101, 5972030, 3347495, 196864, 196873, 4401474, 2300203, 8601956, 196869, 196870, 3877191, 5453424, 8595025, 1249826, 2824755, 8600156, 1774109, 3876414, 2304583, 197376, 2299673, 197378, 6508419, 9661292, 3348261, 197382, 4927287];
    }
    if (frame < 34) {
        if (frame < 28) {
            if (frame < 25) {
                if (frame < 24) {
                    return [-1, 1, 1579050, 2106419, 6841468, 5, 5784670, 6306911, 6829368, 1579305, 2643298, 528675, 3159372, 1577245, 526614, 263, 4205136, 1545, 5783114, 527891, 4726324, 3680829, 8926790, 5251655, 5783384, 9978737, 4726570, 771, 4725548, 3152685, 4210526, 4730695, 9514040, 2692137, 3216426, 1117203, 3220532, 4800613, 65542, 4796495, 65792, 1653073, 3748162, 1122611, 4271428, 5321045, 4270414, 8998215, 4796992, 3221041, 3747402, 3226203, 4800084, 66053, 4273742, 3222079, 4276096, 3741465, 4800346, 4270907, 5329804, 66309, 4796246, 66311, 2233376, 3289161, 131074, 5383227, 5386316, 4862021, 3289158, 6442135, 4860216, 4330785, 4353426, 3810627, 3807524, 659757, 659742, 4335943, 2232848, 3285561, 4866674, 4862547, 656908, 6428221, 4864590, 3814991, 1183504, 7490433, 2233114, 4349787, 133900, 4859709, 7487310, 3810103, 3351608, 7030881, 7559266, 1772563, 5982268, 7039125, 5972022, 3346471, 196864, 197897, 4925762, 2300203, 8600932, 196869, 196870, 3877191, 5454448, 8595025, 725538, 2824747, 9124444, 1249821, 3876414, 2827847, 197376, 2299673, 197378, 7031675, 9660268, 3348253, 197382, 4928319];
                }
                return [-1, 1, 1579050, 1583163, 6841468, 5, 5260390, 6306911, 6829368, 2104617, 2643298, 3355, 3158356, 1577245, 526614, 263, 4204104, 1545, 5782090, 2579, 5251636, 4205117, 8926790, 4726343, 6307672, 9978737, 4727594, 771, 4725548, 3677997, 4211550, 4731719, 10038328, 3740705, 3740714, 1116179, 3220532, 3753077, 65542, 4795479, 65792, 1653073, 3748154, 1122611, 4795716, 5845325, 4270422, 8998215, 5321288, 2697785, 3748426, 3226203, 4800084, 66053, 4798030, 3222079, 4276096, 3741465, 4800338, 4270907, 5329796, 66309, 4797270, 66311, 2232352, 3288137, 131074, 5385283, 5386316, 4336709, 3290190, 6966423, 4860224, 4330793, 4353426, 3287363, 3806500, 1186109, 1186086, 4334919, 3282456, 3284537, 4342394, 4863571, 657932, 6952509, 4866646, 3290703, 1183512, 8014721, 2233114, 4349787, 658196, 4859709, 6963022, 3811135, 2827320, 6507617, 7559266, 1772563, 5982268, 7039133, 5973046, 2821159, 196864, 198929, 4925762, 2300203, 9125212, 196869, 196870, 4401479, 5454448, 9119313, 725538, 2299427, 9124436, 1249821, 3352126, 2826823, 197376, 2299673, 197378, 7031675, 9660260, 2823965, 197382, 4406087];
            }
            if (frame < 26) {
                return [-1, 1, 1579050, 1581115, 6841468, 5, 4735070, 6307935, 6829368, 2103593, 2643306, 3355, 3158348, 1577245, 1051926, 263, 3679808, 513, 5257802, 2571, 5251644, 3679805, 8926790, 4202047, 6307672, 9978737, 4727594, 771, 4726572, 3677997, 4210526, 4731719, 10038328, 4266025, 3740714, 1116179, 3220532, 3752037, 65542, 5320791, 65792, 1653073, 3747130, 1122611, 4795716, 5846357, 4794710, 8998215, 4796992, 2698809, 4272714, 3226203, 4800084, 66053, 4798022, 2697791, 4275072, 3741465, 4799314, 3746619, 5328772, 66309, 4797270, 66311, 2233376, 3289161, 131074, 5386307, 5386316, 4335685, 3289166, 6965399, 4859192, 3808561, 4353426, 3286339, 3806500, 1710389, 1710382, 4334919, 3282456, 3809857, 4340330, 4338259, 657932, 6952509, 4340310, 3816015, 1708824, 8014721, 2234146, 4873051, 659220, 4859709, 6961998, 3812159, 2827320, 5455961, 7559266, 1772563, 5982268, 7038101, 5972022, 2823207, 196864, 724249, 4926786, 2300203, 9125220, 196869, 196870, 4401479, 5454448, 9119313, 725530, 2299427, 9124436, 724501, 3352126, 2826823, 197376, 2299681, 197378, 7030643, 9660260, 2823965, 199446, 4406095];
            }
            if (frame < 27) {
                return [-1, 1, 1579050, 2104379, 6841468, 5, 4208726, 6832223, 6829368, 2102569, 2643306, 527643, 3158348, 2102557, 1051934, 263, 3679808, 513, 5256778, 1547, 5252668, 3679805, 8927822, 4202039, 6307672, 9979761, 4726570, 771, 4726572, 3677997, 4209494, 4731719, 10038328, 4790313, 3740714, 591891, 3220532, 3226717, 65542, 5321815, 65792, 1653073, 4271418, 1122611, 4794692, 5847381, 4795734, 8998215, 4796992, 2698817, 4272706, 3226203, 4799060, 66053, 4796998, 2698823, 4275072, 3741465, 4274002, 3746619, 5328772, 66309, 4797270, 66311, 1709088, 3289161, 131074, 4862019, 5387340, 3810373, 3289166, 6965399, 4859184, 3286321, 4876682, 2762043, 3282212, 2758965, 1709358, 4334919, 3282464, 4335169, 4339290, 4337227, 657940, 6952509, 4338262, 3817039, 2233112, 8014721, 2235170, 4873051, 659228, 4859709, 6437718, 3813183, 2828344, 3881041, 8082530, 1772563, 5982268, 7038101, 5972022, 3348519, 196864, 1774881, 4926786, 2825515, 9125220, 196869, 196870, 4402503, 5453424, 9119313, 724506, 1775139, 9124436, 723477, 3352126, 2825799, 197376, 2300705, 197378, 7030643, 9660268, 2299677, 725806, 3881807];
            }
            return [-1, 1, 1580074, 2103355, 6842492, 5, 3159126, 6833247, 6829368, 2102561, 2644330, 527635, 3682636, 2102557, 1051934, 263, 3155520, 513, 5255754, 515, 5252676, 3679805, 9453134, 3677743, 6307672, 9979761, 4726570, 771, 4727596, 3678005, 4209494, 5256007, 10038336, 5315625, 3740714, 591891, 3219508, 3225685, 65542, 5846095, 66824, 1653073, 4271418, 1122611, 5318980, 5848405, 4795734, 8998215, 4795968, 2699841, 4272706, 3225179, 4799060, 66053, 4795974, 2699847, 4275072, 3741465, 4272978, 3745595, 5328772, 66309, 4796246, 66311, 1710112, 3290185, 131074, 4863043, 5387348, 3810365, 3289166, 6441111, 4858160, 2765113, 4876682, 2762043, 3282212, 3807533, 2233646, 4334919, 3807784, 4860489, 4337218, 4337227, 657940, 6952509, 4336206, 3817047, 2757400, 8015745, 2236202, 4873051, 659228, 4858685, 5913430, 3815231, 2828344, 2830409, 8082530, 1772563, 5982268, 7037077, 5972022, 3349551, 196864, 2300193, 5452098, 2825515, 9125220, 196869, 196870, 4402495, 5453424, 9643601, 724498, 1775139, 9124436, 198157, 3352134, 2825799, 197376, 2300713, 197378, 7030643, 9660268, 1774365, 1252158, 3357527];
        }
        if (frame < 31) {
            if (frame < 29) {
                return [-1, 1, 1579042, 2103355, 6842492, 2069, 3682382, 6833247, 6829368, 2101537, 2644330, 526611, 3682628, 2102565, 1577246, 263, 3680832, 513, 5255754, 515, 4729412, 3679805, 9453134, 3677743, 6307672, 9979761, 4726578, 771, 4726572, 3679029, 4210526, 5256007, 10038336, 5315633, 3741738, 591883, 3218476, 3747917, 66566, 5321815, 592144, 1653073, 4270394, 1122611, 4794692, 5848405, 4795734, 8997191, 4796992, 2699841, 4796994, 3225179, 4800084, 66053, 5320262, 2698815, 4275072, 3741465, 4274002, 3745595, 5328780, 66309, 4797270, 66311, 1709088, 3813441, 131074, 4863051, 5387348, 3810365, 3288142, 6966423, 4857136, 2765113, 4877714, 2761011, 2756892, 4332845, 3282222, 3810631, 3285552, 5385801, 3812930, 4338251, 1183252, 6952509, 4336206, 3818071, 3281688, 8015745, 2759466, 4873051, 1708828, 4336453, 5386054, 3814215, 2827320, 2830409, 8082530, 1772563, 5982268, 6513813, 5447734, 2824239, 196864, 2824481, 4927810, 2825515, 9125228, 196869, 196870, 4402495, 5453424, 9119313, 723474, 1250843, 9125460, 198157, 3353158, 3352135, 197376, 2301737, 199442, 6506355, 9660268, 1774365, 1776438, 3880791];
            }
            if (frame < 30) {
                return [-1, 1, 1578018, 2627635, 6842500, 528421, 3681342, 6307935, 6829368, 2101537, 2645362, 2315, 4206916, 2102565, 2102558, 263, 3680840, 513, 5255754, 515, 4730436, 3679805, 9453134, 3676711, 6308696, 9980785, 4726578, 771, 4726572, 3154749, 4210526, 4730687, 10038336, 5316665, 3742762, 591883, 3741740, 4271173, 66566, 5321815, 594200, 1653073, 4270394, 1122611, 4270404, 5847381, 4796758, 8997191, 4796992, 2698825, 4795970, 3749467, 4275796, 66053, 5320262, 2698815, 4274048, 3741465, 4274010, 3745603, 5329804, 66309, 5322590, 66311, 1184792, 4336697, 131074, 4339795, 5386324, 3810365, 3288142, 6968479, 4856104, 2766145, 4353426, 2761003, 2756892, 4857141, 3806502, 3810639, 2763312, 5912137, 3288642, 4339283, 1183260, 6953533, 4860502, 3818071, 3281688, 7490433, 2759466, 4873051, 2234140, 4338509, 4859710, 3814215, 2827312, 2831433, 8082530, 1772563, 5982268, 6513813, 5446710, 2824239, 196864, 3348769, 4927810, 2825523, 9126252, 196869, 196870, 4402503, 5453424, 9119313, 199178, 1249819, 9126492, 197125, 3353158, 3354183, 197376, 2826025, 725794, 6506347, 9661292, 1249053, 2825006, 4404047];
            }
            return [-1, 1, 1576986, 3151923, 6843524, 529461, 3680310, 6307935, 6829368, 2625825, 2645362, 1291, 4206916, 2102565, 2627870, 263, 3680840, 513, 5254730, 515, 4208204, 3155517, 9454166, 3152423, 6832984, 9980785, 4726578, 771, 4726572, 3154749, 4211550, 4730687, 10038336, 5316665, 4268074, 591883, 3740708, 4269109, 66566, 5321815, 1120552, 1653073, 4270394, 1122611, 3746116, 5847381, 4796758, 8997191, 4796992, 2698825, 5319234, 3749459, 4276828, 66053, 5320262, 2697791, 4274048, 3741465, 4275034, 3745603, 5329804, 66309, 5323614, 66311, 1183768, 4859953, 131074, 4339803, 5386316, 3811389, 3811406, 6969503, 4856104, 2767169, 4354450, 2759979, 2231580, 5381429, 4856102, 3810639, 2241080, 6438473, 3288642, 4864603, 1184284, 6953533, 4860502, 3818071, 3805984, 7490433, 2759466, 4873051, 2758436, 4340565, 4857646, 4338503, 2826288, 2832457, 8083554, 1772563, 5982268, 6513821, 4921398, 2298927, 196864, 4397345, 4927810, 2825523, 9126252, 196869, 196870, 4401479, 5453424, 9119313, 198154, 724507, 9127516, 197125, 3353158, 3880527, 197376, 2827049, 727858, 5982059, 9661300, 724765, 3349294, 4403023];
        }
        if (frame < 32) {
            return [-1, 1, 1576986, 3152955, 6843524, 529453, 4205622, 6307935, 6830392, 3151137, 2646386, 1291, 4730180, 2103589, 2626846, 263, 3680840, 513, 5254738, 515, 4733516, 3156541, 9454166, 3152423, 6832984, 9980785, 5250866, 771, 4202284, 3155773, 4211550, 5257031, 10038336, 4794433, 3744818, 590859, 3740708, 4792373, 66574, 4796495, 2170152, 1653073, 4269370, 1122611, 3746116, 5847381, 4796758, 8472903, 4795968, 3224137, 4795970, 3749459, 4275796, 66053, 5844550, 3221047, 3750784, 3741465, 4275034, 3746627, 5330828, 66309, 5323614, 67343, 658456, 4336697, 131074, 3814483, 5386316, 3811389, 3811406, 6970527, 4856104, 2767169, 4355474, 2761003, 2232604, 5382453, 5380390, 3810639, 2241088, 6437449, 3287610, 4340307, 1184284, 6953533, 5386830, 4341327, 3807008, 7491457, 3283754, 4873051, 3282724, 4341589, 4332334, 3814215, 3350568, 3354689, 8083554, 1772563, 5982276, 6513821, 4921398, 2299951, 197896, 4399401, 4927810, 3350843, 9126252, 199965, 196870, 4401479, 5453424, 8595025, 198154, 724499, 8604260, 197125, 2828870, 3880527, 197376, 2827049, 1775402, 6506347, 9661300, 723733, 3873574, 4401999];
        }
        if (frame < 33) {
            return [-1, 1, 1052698, 3678267, 7367812, 1053741, 4205630, 6307943, 6830392, 3676449, 2646386, 1283, 4729156, 2627885, 2102558, 263, 3681864, 513, 5255762, 515, 4734540, 3156541, 8928854, 2628135, 6834008, 9980793, 5250866, 771, 4202284, 3155781, 4734806, 5782343, 10038336, 4796481, 3745850, 590859, 3216420, 4792373, 66574, 4795463, 3219744, 1653081, 3745074, 1122611, 3220796, 5846357, 4797782, 8472903, 4795968, 3225161, 4795970, 3750483, 4799060, 66053, 5843518, 3744311, 3750784, 3741465, 4275034, 3746627, 5331852, 66309, 4799326, 67343, 658448, 3814465, 131074, 3812435, 5386316, 3810365, 3811406, 6447263, 4856104, 2766145, 4355474, 2236715, 2232604, 5382461, 5905710, 3810639, 2242112, 6437441, 3287610, 4339283, 1184284, 6953533, 5912142, 4864591, 4332328, 7492489, 3283754, 4873051, 3807012, 4342613, 4332326, 3813191, 3349544, 3877945, 8084578, 1772563, 5982276, 6513821, 4921398, 2299951, 198928, 4400425, 4927818, 3351867, 9127276, 726317, 196870, 4401479, 5453432, 8595025, 197122, 723475, 8606316, 197125, 2829894, 3881551, 197376, 2828073, 2822946, 6506347, 9662324, 723733, 3873574, 4925263];
        }
        return [-1, 1, 1052698, 3678267, 7367804, 1052709, 4729918, 6307943, 6830392, 4200745, 2646394, 259, 5253436, 2628909, 2101534, 263, 3681864, 513, 5255762, 515, 5259852, 3156549, 8928854, 2102823, 6835032, 9981817, 5251890, 771, 4202284, 3156805, 5258070, 5784399, 10038336, 4273225, 3746874, 66571, 3215396, 4791349, 590862, 4270151, 3745056, 1654105, 3744050, 1122619, 2695484, 5846357, 4797782, 8472903, 4794952, 3750481, 4795970, 3750483, 5323348, 66053, 5842494, 3743279, 3751800, 3741465, 4276058, 3746627, 5331860, 66309, 4798310, 68375, 133136, 3292233, 131074, 3811403, 5386316, 3286077, 3811406, 6448287, 4857128, 2765129, 4356498, 2237747, 1708316, 5382461, 6430006, 3286343, 2242112, 5913153, 3811898, 3814995, 1185308, 6953533, 6438478, 5386823, 4333352, 8016777, 3283754, 4872019, 3807012, 4867933, 3807014, 3813191, 3872800, 3876921, 8084578, 1772563, 5982276, 6514845, 4921398, 2299951, 725280, 4401449, 4927818, 3878211, 9127276, 1252669, 196870, 4926791, 5454456, 8595025, 197122, 199187, 8083060, 197125, 2829894, 3881551, 197376, 2828073, 3870482, 6506339, 9662324, 199437, 4397862, 4924239];
    }
    if (frame < 40) {
        if (frame < 37) {
            if (frame < 35) {
                return [-1, 1, 1051674, 3679291, 7892100, 2101285, 4206654, 6307943, 6830392, 4201769, 2647418, 259, 5253444, 3153197, 2102558, 263, 3681864, 513, 5255762, 515, 4734548, 3156549, 9454166, 2102823, 7359320, 9981817, 5251898, 771, 4202284, 3681093, 4734806, 6309711, 10037312, 4273225, 3747906, 66571, 3215388, 4791341, 590862, 4269119, 4268320, 1654105, 3744050, 1122619, 2695484, 5846357, 4797782, 8472903, 4794952, 3749449, 4795970, 3750491, 5323348, 67085, 5842494, 3743279, 3751808, 3741465, 4275034, 3746627, 5331852, 66309, 4798310, 593695, 133136, 3815497, 131074, 3810379, 5387340, 3286077, 3811406, 6448287, 4331816, 3290441, 4356506, 2236715, 1708316, 4860221, 6431030, 3286351, 2242120, 5913153, 3811898, 3814995, 1709596, 6953533, 5913166, 4863559, 4333352, 8017801, 3284786, 4873051, 4331300, 4866901, 3807014, 3287879, 3873832, 4400177, 8085610, 1772563, 5982276, 7039133, 4922422, 1775663, 726312, 3876145, 4926794, 4403523, 9651564, 1775917, 196870, 4926791, 5454456, 8595025, 197122, 198155, 8084084, 197125, 2829894, 4404815, 197376, 2827049, 3870482, 7031659, 9662324, 198413, 4922158, 5450575];
            }
            if (frame < 36) {
                return [-1, 1, 1051674, 3679291, 7893124, 3149853, 3682374, 6307943, 6830392, 4201769, 2647418, 259, 4730180, 3153197, 2102566, 263, 3681864, 513, 5255770, 515, 4734548, 3156549, 9454166, 1578535, 7359320, 9980793, 5251898, 771, 4202284, 3681093, 4735830, 6835023, 10037312, 4797513, 3223618, 66571, 2691100, 4791341, 590862, 3744831, 4268320, 1654105, 3744050, 1122619, 2695476, 5846357, 4797782, 8472903, 4271688, 3748425, 4270658, 3751515, 5322324, 67085, 5842494, 3742255, 3751808, 3741473, 4275026, 3746627, 5855116, 66309, 4799334, 593695, 133128, 3814465, 131074, 3810379, 5387348, 3286077, 3812430, 6447263, 4331816, 3290441, 4356506, 2761003, 1184028, 4861253, 6432062, 3810639, 2241096, 5912129, 3811890, 3814995, 1709596, 6953533, 5387854, 4864591, 4333352, 8017801, 3285810, 4873051, 4331300, 5390165, 3281702, 3287879, 3873832, 4399153, 8085610, 1772563, 5982276, 7039133, 4923446, 1775663, 1252656, 3876145, 4926794, 4928827, 9650540, 2299173, 196870, 4926791, 5454456, 8595025, 197122, 198155, 8084084, 197125, 2829894, 5453383, 198400, 2827049, 3870490, 7031659, 9661300, 198413, 5446446, 5977935];
            }
            return [-1, 1, 1051666, 3156035, 8417420, 4198429, 3159118, 6307943, 7354680, 4201769, 2123130, 259, 4730180, 3153197, 2102566, 263, 3682888, 513, 5255770, 515, 4209236, 3156549, 9454166, 1578535, 7884632, 9980793, 5776186, 771, 4202284, 4205381, 4212574, 7360335, 10037312, 4796489, 3224642, 66563, 2691100, 4791341, 590862, 3743807, 4268320, 1653073, 3745074, 1122619, 2695476, 5845333, 4797790, 8472903, 4271688, 3747401, 3746370, 3751515, 5322324, 68109, 5841470, 3742247, 3752832, 3741473, 4275026, 3746627, 5855116, 66309, 4799334, 1119015, 132104, 4337729, 131074, 3810379, 5911636, 2761789, 4336718, 6447263, 4330792, 3815761, 4356506, 2759979, 1184028, 4339021, 6433086, 3811663, 2765384, 5912137, 4336178, 3814995, 1708572, 6953533, 4861510, 4340303, 3809064, 8542089, 3811130, 4873051, 4331308, 5389133, 3281702, 3287887, 3873832, 4399153, 8610930, 1772563, 5982276, 7564445, 5447734, 1775663, 1777984, 3876145, 4926794, 5979451, 9650532, 2822429, 196870, 4926791, 5454456, 8070737, 197122, 198155, 8084084, 197125, 3354174, 6500935, 198408, 2826017, 3871514, 7556971, 9661308, 197381, 5970742, 7029583];
        }
        if (frame < 38) {
            return [-1, 1, 1051666, 3156035, 8417420, 3674141, 3682374, 6308967, 7354688, 4726057, 2647418, 259, 4730180, 3678509, 2103590, 263, 3681856, 513, 5256794, 515, 4208204, 3156549, 9454166, 1578535, 7883608, 9980793, 5252922, 771, 4202284, 3680069, 4736862, 7885655, 10037312, 4797513, 3223618, 66563, 2691100, 4790317, 590862, 3743799, 4792608, 1654097, 4269362, 1123643, 2695476, 5845333, 4797790, 8472903, 4271688, 4795969, 3745338, 3751515, 5323348, 68117, 5841470, 3741223, 3752832, 3741473, 4275026, 3222339, 5855108, 66309, 4799334, 1119015, 132104, 4337729, 131074, 4334667, 5912660, 2761789, 4336718, 6447263, 4331816, 3814737, 4880794, 3283235, 1184028, 3814733, 5909822, 3811663, 2240072, 5386825, 3812922, 3814995, 1709604, 6953533, 4336198, 4863567, 3811120, 8542089, 3286842, 4873051, 4331308, 5389133, 3281702, 3287887, 3348520, 4399153, 8610930, 1772563, 5982276, 7564445, 5447734, 1775663, 2301240, 3352881, 4926794, 5980475, 9650532, 3346717, 196870, 4926791, 5978744, 8070737, 197122, 197123, 8084084, 197125, 3354174, 6500935, 724752, 2301729, 4395810, 7556971, 10185596, 197381, 5448502, 6504271];
        }
        if (frame < 39) {
            return [-1, 1, 1051666, 3157059, 7894156, 3674141, 4205638, 6833255, 7354688, 4726057, 2647418, 259, 4205892, 3678517, 2103598, 263, 3681856, 513, 5256794, 515, 3682892, 2632261, 9454166, 1054247, 7883608, 9980793, 5253946, 771, 4202284, 3680069, 4736862, 8410967, 10037312, 4797513, 3747906, 66563, 2166812, 4790317, 591886, 3219511, 4791592, 1654097, 4270394, 1123643, 2695476, 5321045, 4797790, 8472903, 4271688, 5320257, 3745338, 3751515, 5323348, 69149, 5841470, 3741223, 3752832, 3741473, 4276058, 3222339, 5855108, 66309, 4799334, 1643303, 132104, 4862017, 131074, 4335691, 6436948, 2761789, 4862030, 6970527, 4331816, 3814737, 4880794, 3283235, 658716, 3814733, 5385542, 3811663, 2240072, 4861513, 3813954, 4339283, 1709604, 6953541, 4335166, 5386823, 3814200, 8542089, 3287866, 4873051, 4331308, 5390157, 3282726, 3286863, 3348512, 4398129, 8611954, 1772563, 5982276, 7564445, 5447734, 1251375, 2824496, 3353913, 4926794, 6504763, 9650532, 3871005, 196870, 4926791, 5978744, 8070737, 197122, 197123, 8084092, 197125, 3354174, 5976647, 1251104, 2301729, 4396834, 7031659, 10185596, 197381, 5449534, 6504271];
        }
        return [-1, 1, 1051666, 3158083, 7894156, 3674141, 4728894, 6834279, 7354688, 4726057, 2647418, 259, 4205892, 3678517, 2104622, 263, 3681856, 513, 5257826, 515, 3156556, 2632261, 9455190, 1054247, 7883616, 9979769, 5254978, 771, 4203308, 3154749, 4736870, 8411991, 10036288, 5322825, 3746882, 66563, 2166812, 4266029, 591886, 3219511, 4791592, 1654097, 4271418, 1123643, 2695476, 5321045, 4273502, 8472903, 4271688, 5844545, 3221050, 3751515, 5848668, 593445, 5841470, 3741223, 3752832, 3741473, 4276058, 3222339, 5855108, 66309, 4799334, 1643303, 132104, 4862017, 131074, 4336715, 6437972, 2761789, 4862030, 6970527, 4331816, 3813705, 4880794, 3282211, 658716, 3815765, 4861254, 3811663, 2240072, 4336201, 3291722, 4339283, 1709604, 6953541, 3809854, 5385799, 3291968, 8542089, 3287874, 4873043, 3807020, 5390157, 3282726, 3286863, 3347488, 4398129, 8611954, 1772563, 5982276, 7564437, 4923446, 1251375, 2824488, 2830649, 4927818, 7030083, 9650532, 4395293, 196870, 4402503, 5978744, 8070729, 197122, 197123, 8084092, 197125, 3354174, 5976647, 1777448, 1778465, 4921130, 7031659, 10185596, 197381, 5451582, 5978959];
    }
    if (frame < 43) {
        if (frame < 41) {
            return [-1, 1, 1051666, 3682371, 7894156, 3674149, 4727870, 6834279, 7354688, 4725033, 2647418, 259, 4204868, 4202805, 2104622, 263, 3681856, 513, 5257818, 515, 3156556, 2632261, 9455190, 1054247, 7883616, 9980793, 5253954, 771, 4203308, 3154749, 4736862, 8411991, 10036288, 4798537, 3746882, 66563, 2166812, 4266029, 591894, 3744823, 5315880, 1654097, 4271418, 1123643, 2695476, 5321045, 4273502, 8472895, 4271688, 6369857, 3221050, 4275803, 5847636, 594477, 5841470, 3741223, 3752832, 3741473, 4276058, 3222339, 5855108, 66309, 4799334, 2167591, 132096, 4862017, 131074, 4862027, 6437980, 2761789, 4862030, 6969503, 3807528, 4336969, 4880794, 3282203, 658708, 4339021, 4861254, 3811663, 2765384, 3811913, 3290690, 4339283, 1709604, 6953541, 3809854, 5386823, 3291968, 8542089, 3287874, 4873043, 3808044, 4866901, 3282726, 3286863, 3347488, 4399153, 8611954, 1772563, 5982276, 7564437, 4922422, 1251375, 3873064, 2306361, 4927818, 6505795, 9649508, 4395293, 196870, 4402503, 5454456, 8070729, 197122, 197123, 8084092, 197125, 3354174, 5452359, 2303792, 1777441, 4397866, 7031659, 10185596, 197381, 4928326, 5453647];
        }
        if (frame < 42) {
            return [-1, 1, 1051666, 4205635, 7369868, 4199461, 4726838, 6834287, 7354688, 4725041, 2647418, 259, 3680572, 4203829, 2105646, 263, 3682880, 513, 5257818, 515, 3156556, 3156549, 9455190, 1053223, 7883616, 9980793, 5778242, 771, 4203308, 2630461, 4736862, 8410967, 10036288, 4797521, 3746882, 65539, 2166812, 4265005, 591894, 4269111, 5315888, 1654097, 4795706, 1123643, 2695476, 5321045, 4273502, 8472895, 4271688, 6369857, 3221050, 4276827, 5847636, 595509, 5841470, 3216935, 3752832, 3741473, 4276058, 3222339, 5855108, 66309, 4799326, 2167583, 131072, 4860985, 131074, 4863051, 6437980, 2762813, 4862030, 6969503, 3807528, 4861257, 4880794, 3282203, 657684, 4863309, 4861254, 3811663, 3290696, 3810881, 3290690, 4340307, 1709604, 6954565, 3285558, 5911119, 3290944, 8542089, 3287874, 4873051, 3809068, 4867933, 3282726, 3812175, 3347488, 4923441, 8611954, 1772563, 5982276, 7565469, 4922414, 1251375, 4398376, 2306361, 4927826, 6505795, 9649508, 4395293, 196870, 4402503, 5454456, 8070729, 197122, 197123, 8607348, 197125, 3353150, 4928079, 2830128, 1776417, 4398890, 7031659, 10185596, 197381, 4929350, 4928335];
        }
        return [-1, 1, 1050642, 4205635, 7369868, 4724781, 4725814, 6835311, 7354688, 4725041, 2647410, 259, 3679548, 4203829, 2105654, 263, 3158592, 513, 5257818, 515, 3156556, 3156541, 9455198, 528935, 7884640, 9981817, 5778242, 771, 4203308, 2630461, 4735838, 8410967, 10036288, 4273233, 3745858, 65539, 2166812, 4265005, 591894, 4270143, 5316912, 1654097, 4796738, 1123643, 3219764, 5321045, 4274526, 8472895, 4271688, 6895169, 3221050, 4276835, 5847636, 596541, 5841470, 3216935, 4277120, 3742497, 4276050, 3222339, 5854092, 66309, 4799326, 2691871, 131072, 4860985, 131074, 4863051, 6437980, 2762813, 5386318, 7492767, 3807528, 5384513, 4880786, 3281179, 133396, 5387597, 4861254, 3811663, 3291728, 3286593, 3813946, 4340307, 1709604, 6954565, 3284534, 5911119, 3289920, 8017801, 3287874, 4872027, 3810100, 4868957, 3283750, 3812175, 3346464, 4923441, 8612986, 1772563, 5982276, 7565469, 4397102, 1250351, 4923688, 1782081, 4928850, 6505795, 9649508, 4395301, 196870, 4402503, 5454456, 7547465, 197122, 197123, 8606324, 197125, 3353150, 4403791, 3355440, 1776409, 3875626, 7030643, 10185596, 197381, 4405062, 4403023];
    }
    if (frame < 44) {
        return [-1, 1, 1050642, 4729923, 7894156, 4724781, 4726838, 6834287, 7354688, 4725041, 3171698, 259, 3679548, 4203829, 2105654, 263, 3682880, 513, 5257818, 515, 3155532, 3156541, 9455190, 528935, 7884640, 9981817, 5779266, 771, 4203308, 2106173, 5261150, 8410967, 10036288, 4272209, 3745866, 65539, 1642524, 4265005, 591894, 4794431, 5316912, 1654097, 4796738, 1123643, 3219764, 5321045, 4798814, 8472895, 3746376, 6370881, 3221050, 4276835, 5847636, 1120829, 5841470, 3216935, 4277120, 3742497, 4276058, 3222339, 5855116, 66309, 4275038, 2691871, 131072, 4860985, 131074, 4863043, 6437980, 2762813, 4862030, 7493791, 3807520, 5909825, 4880786, 3281179, 133396, 4863309, 4862286, 3811663, 3814984, 3286601, 3812922, 4340307, 1709604, 6954565, 3285558, 5911119, 3814208, 8017801, 3288898, 4872027, 3811124, 4867933, 2758438, 3812175, 3346464, 4922417, 9136250, 1772563, 5982276, 7564445, 4922414, 1250351, 5446944, 1781057, 5453138, 7030083, 9649508, 4396325, 196870, 4402503, 5454456, 8071753, 197122, 197123, 8606324, 197125, 3353142, 4402767, 3880752, 1776409, 3877682, 7030635, 10186620, 197381, 4405062, 4401991];
    }
    if (frame < 45) {
        return [-1, 1, 526354, 5254203, 7893132, 4724781, 4726838, 6834287, 7354688, 4725041, 3171706, 259, 3679548, 4728117, 2105654, 263, 3682880, 513, 5257818, 515, 3155524, 3156541, 9455190, 528935, 7883616, 9980793, 5779266, 771, 4203308, 2106173, 5261150, 8934231, 10037312, 3746897, 3745866, 65539, 1642524, 4265005, 1117206, 4795455, 5316912, 1654105, 4796738, 1123643, 3219764, 5321045, 4798814, 8472895, 3746376, 5846601, 3221050, 4276835, 5846612, 1120829, 5841470, 3216935, 4276096, 3742497, 4276058, 3222339, 5855116, 66309, 4274014, 2691871, 131072, 5385273, 131074, 4862019, 6962268, 2762813, 4862030, 7493791, 3807520, 5910849, 4880786, 3281179, 133396, 4864333, 4864342, 3811663, 3814984, 3811913, 3812922, 4340307, 1709604, 6954565, 3809846, 5911111, 3813184, 8017801, 3289922, 4872027, 3811124, 4867933, 2758438, 3812175, 3346464, 4921393, 9136250, 1772563, 5982276, 7564445, 4922422, 1250351, 5446944, 1781057, 5453138, 7029067, 9649508, 4920621, 196870, 4402503, 5454456, 8071753, 197122, 197123, 8606316, 197125, 3352118, 3878471, 3880752, 1775385, 3355450, 7029611, 10186620, 197381, 4405062, 3876671];
    }
    return [-1, 1, 526354, 5253179, 7893132, 4725813, 4727862, 6833263, 7354688, 4726065, 3171706, 259, 3679548, 4728125, 2628918, 263, 3682880, 513, 5257826, 515, 3155524, 3155517, 9454166, 528935, 7883616, 9980793, 5779266, 771, 4202284, 2106165, 5262174, 8933207, 10037312, 3745865, 3746890, 65539, 1642524, 4265005, 1117206, 4795455, 4792624, 1654105, 4796738, 1123643, 3219756, 5322069, 4798814, 8472895, 3746376, 5846601, 3221050, 4276835, 5846612, 1121853, 5841470, 3216935, 4276096, 3742497, 4277082, 3223371, 6380428, 66309, 4274014, 3216159, 131072, 5384249, 131074, 4862011, 6962268, 2762813, 4862030, 7494815, 3807520, 6435137, 5405074, 3282203, 133396, 4340045, 4865366, 3811663, 4339272, 4337233, 4336186, 4340307, 1710628, 6954565, 3809846, 5911111, 3813184, 8017809, 3290946, 4872027, 3811124, 4867941, 2758438, 3812175, 3346464, 4396073, 9136250, 1772563, 5983300, 7564445, 4923446, 1250351, 5446944, 2304321, 5453138, 7029067, 9649508, 4920621, 196870, 4401479, 5454456, 8071753, 197122, 197123, 9131628, 197125, 3876406, 3877447, 4405040, 1775385, 2834234, 7028587, 10186620, 197381, 3880774, 3875639];
}

(:extendedCode)
function ray2(frame as Number) as Array<Number> {
    if (frame < 23) {
        if (frame < 11) {
            if (frame < 5) {
                if (frame < 2) {
                    if (frame < 1) {
                        return [-1, 1, 2, 6306907, 4, 3160141, 3152950, 6307951, 5781864, 257, 4726066, 259, 260, 7357797, 5776702, 525583, 6307416, 2625049, 4202034, 515, 4207172, 4204077, 4211294, 6306383, 4733792, 769, 770, 771, 7882596, 773, 5262190, 5783391, 1120296, 5848161, 5840954, 65539, 6365236, 4797541, 65542, 7426167, 593176, 65793, 65794, 4802907, 5851484, 65797, 3214622, 3228007, 1120808, 7424617, 5325402, 4799051, 4274764, 4275813, 5846606, 7424623, 1650520, 66305, 5326682, 3223355, 66308, 9005941, 4266798, 593695, 5912672, 5385281, 1183770, 1709099, 5392524, 8539237, 4332590, 131079, 4866400, 131329, 5909826, 5391715, 131332, 5909813, 131334, 131335, 131584, 131585, 132618, 5381683, 1184292, 3807797, 5909062, 4864623, 6438744, 131841, 2234146, 2763595, 2769740, 131845, 4865886, 131847, 2299944, 4926529, 196610, 196611, 196612, 2829389, 5977174, 5978199, 1772824, 196865, 196866, 4930907, 196868, 2299173, 4402510, 5455199, 4932176, 5455441, 5455458, 4398635, 7029348, 197125, 5448246, 3882599, 5976920, 8077153, 5457770, 4405083, 4405092, 5977941, 5452630, 197383];
                    }
                    return [-1, 1, 2, 5781595, 4, 3161165, 3152950, 6307951, 6306152, 257, 5250354, 259, 260, 7357797, 5776702, 525583, 6307416, 2625049, 4202034, 515, 3683908, 3679789, 4211302, 6306391, 4733792, 769, 770, 771, 7882596, 773, 5262190, 5783391, 1120296, 5848161, 5840954, 65539, 6366268, 5322853, 65542, 6900855, 1118488, 65793, 65794, 4801883, 6375772, 65797, 3215654, 3226983, 1120808, 7424617, 5325402, 4799059, 4275796, 4275821, 6369870, 7424623, 1649496, 66305, 5326682, 3222331, 66308, 9005941, 4792110, 594719, 5912672, 5909569, 1709090, 1710123, 5392524, 8539237, 4331566, 131079, 4866400, 131329, 5909826, 4867427, 131332, 5909813, 131334, 132359, 131584, 131585, 133650, 5382715, 1709604, 3284525, 5910086, 4864631, 6437720, 131841, 2759466, 2763595, 2768716, 131845, 4865886, 131847, 2824232, 4927553, 196610, 196611, 196612, 2828365, 5978198, 5977175, 1773848, 196865, 197890, 4930907, 196868, 1774885, 4401486, 5455199, 4932176, 4932177, 5455458, 4922923, 7030372, 197125, 5972534, 4931175, 5977944, 7551841, 5456746, 4929379, 4929380, 5977941, 5453654, 197383];
                }
                if (frame < 3) {
                    return [-1, 1, 2, 5780571, 4, 3685453, 3152950, 6307951, 6831464, 257, 5250354, 259, 260, 7357797, 5776702, 525583, 6307416, 2625049, 4202034, 515, 3160652, 3679789, 4211302, 6306399, 4733792, 769, 770, 771, 7882596, 773, 5262190, 5782367, 1120296, 5322849, 5840962, 65539, 5843012, 5847141, 65542, 6899831, 1119520, 65793, 65794, 4800859, 6900060, 65797, 3216678, 3750239, 1645096, 7423593, 4801114, 4799059, 4801116, 4800117, 6369862, 7424615, 1649496, 66305, 5325658, 3222331, 66308, 9005941, 4792118, 1120039, 5913696, 6432825, 2234418, 2234411, 5392524, 9062501, 4855854, 131079, 4866400, 131329, 5908802, 4867427, 131332, 5908789, 131334, 132367, 131584, 131585, 658962, 5382715, 2759212, 3284525, 5386822, 4865663, 6437720, 131841, 3283754, 2763595, 2766668, 131845, 4340574, 131847, 2824232, 4928585, 196610, 196611, 196612, 2827341, 5979222, 5977175, 1773848, 196865, 197898, 4930915, 196868, 1774885, 4925766, 5455199, 4932176, 4408921, 4931170, 4922923, 7030372, 197125, 5972534, 5455455, 6503256, 7027553, 5456746, 4929379, 4929380, 5977941, 5454678, 197383];
                }
                if (frame < 4) {
                    return [-1, 1, 2, 5255259, 4, 3685453, 3152950, 6308975, 7356768, 257, 5250354, 259, 260, 7357797, 5776702, 525583, 5783128, 2625049, 4202034, 515, 2637388, 3678765, 4211302, 5782111, 4733792, 769, 770, 771, 7881572, 773, 5262190, 5782367, 1120296, 5322849, 6366274, 65539, 5844044, 5848165, 65542, 6374519, 1643816, 65793, 65794, 4799827, 7424348, 65797, 3217710, 3748191, 1645096, 7423593, 4802138, 4799059, 4803172, 4800117, 6369862, 7423591, 1125208, 66305, 4801370, 3221307, 66308, 9005941, 4792118, 1120039, 5913696, 6957113, 2760762, 2758699, 5392524, 9062501, 5380142, 131079, 4867424, 131329, 5908794, 4867427, 131332, 5384493, 131334, 133399, 131584, 131585, 658970, 5907003, 3808812, 3284525, 5387846, 4865671, 6437720, 131841, 3809066, 2763595, 2764620, 131845, 4340574, 131847, 3348512, 4929609, 196610, 196611, 196612, 3350613, 5979222, 5977175, 1773848, 196865, 197898, 4930915, 196868, 1774877, 4924734, 4930911, 4932176, 3885657, 4932194, 4922923, 7030372, 197125, 5972534, 5979743, 6503264, 6502241, 5456746, 4929379, 4928356, 5978965, 5454686, 197383];
                }
                return [-1, 1, 2, 5257315, 1036, 3684429, 3152950, 6833263, 7881056, 257, 5250354, 259, 260, 7357797, 5776702, 525583, 5782104, 2625049, 4202034, 1547, 2635340, 3678765, 4211302, 5783135, 4733792, 769, 770, 771, 7357284, 773, 5261166, 5782367, 1120296, 5322849, 6366274, 65539, 4797516, 6373477, 65542, 6373487, 2169128, 65793, 65794, 4799827, 6898012, 65797, 3219758, 4272479, 1646120, 7423585, 4801122, 4800083, 4802148, 5324405, 6368838, 7948903, 1124176, 66305, 4801370, 3221299, 66308, 9005941, 4793142, 1645351, 5914720, 6959169, 3808306, 2759723, 5392524, 8536157, 4857910, 131079, 4867424, 131329, 5907770, 4867427, 131332, 5384493, 131334, 1184031, 131584, 131585, 1184282, 5383739, 4332076, 3284525, 5912150, 4864639, 5913432, 132873, 4334394, 2764619, 2763596, 131845, 4340574, 132871, 3872808, 4930641, 196610, 196611, 196612, 3874885, 5455958, 5978199, 1773848, 196865, 198930, 4930915, 196868, 1773853, 4924734, 4930911, 4932176, 3883609, 4932194, 4922923, 7555684, 197125, 5972534, 5453399, 6504280, 6503265, 5456746, 5453667, 4928356, 5978965, 5978966, 197383];
            }
            if (frame < 8) {
                if (frame < 6) {
                    return [-1, 1, 2, 5258339, 526356, 4207685, 3152950, 6833263, 8406368, 257, 5775674, 259, 260, 7357797, 5775678, 525583, 5782104, 2625049, 4202026, 526867, 2633292, 3679789, 4736614, 5784167, 4732776, 769, 770, 771, 6831972, 773, 5261166, 5782367, 1644592, 5322849, 6366274, 65539, 3750996, 6899821, 65542, 6372463, 2693416, 65793, 65794, 4799835, 6372700, 65797, 2696502, 4796767, 2170416, 7423585, 4800098, 4801107, 4801132, 5848685, 6368838, 7948911, 1124176, 66305, 4801370, 3220275, 66308, 9005941, 4794174, 2169647, 6440032, 6436929, 4856874, 3284011, 4868236, 8009821, 4335670, 131079, 4867424, 131329, 5907770, 4867427, 131332, 5384493, 131334, 1710383, 131584, 131585, 1709602, 5384763, 4856364, 3284525, 5912158, 4339319, 5913432, 657161, 5385026, 2765643, 2761548, 131845, 4339558, 132879, 3872808, 4931665, 196610, 197643, 196612, 4400189, 5455966, 5978199, 1773848, 196865, 724250, 4930915, 196868, 1249565, 4924734, 4930911, 5456464, 3882585, 4932194, 5447219, 7556708, 197125, 5972534, 4927055, 5979992, 7027553, 5456746, 5453667, 4928356, 6503253, 5979990, 197383];
                }
                if (frame < 7) {
                    return [-1, 1, 2, 4735083, 527388, 4730949, 3152950, 6833263, 8406368, 257, 5775674, 259, 260, 7357797, 5775678, 525583, 5782096, 2625049, 3677738, 527899, 2631244, 3155501, 4736614, 5785191, 4732776, 769, 770, 771, 6307684, 773, 5261166, 5782367, 1645616, 4798553, 6366274, 65539, 3228756, 7425133, 65542, 6371431, 3217704, 65793, 65794, 4798811, 5847388, 65797, 2698550, 5321055, 2170416, 7947873, 4800098, 4801115, 4800108, 6372973, 6367806, 7948911, 1124168, 66305, 4800346, 3219243, 66308, 9005941, 4794174, 3218223, 6441056, 6437961, 5904426, 3284011, 4869260, 6959197, 3812414, 131079, 4343144, 131329, 5906746, 5391715, 131332, 5384493, 131334, 2761015, 131584, 131585, 2233890, 4861499, 5379628, 3284525, 5912166, 4338295, 5913432, 658193, 5911370, 2766667, 2760524, 131845, 4339558, 132879, 4397096, 4932697, 196610, 197643, 196612, 4924469, 5456990, 5979223, 1773848, 196865, 725274, 4930915, 196868, 1248533, 5449022, 5455199, 5456464, 3880537, 4407906, 5447219, 8080996, 197125, 5972534, 4400719, 5455704, 7028577, 4932458, 5453667, 5452644, 6503245, 6504278, 197383];
                }
                return [-1, 1, 2, 5261411, 1052700, 4729925, 2628662, 6833263, 7881056, 257, 5776698, 259, 260, 6833509, 5775678, 525583, 5782096, 2625049, 3677738, 1578531, 3155524, 2630181, 4735590, 5260903, 4733800, 769, 770, 771, 6307684, 773, 5261166, 5782367, 1645616, 4798561, 6366274, 65539, 3227732, 7425141, 65542, 6896743, 3217704, 65793, 65794, 4800859, 5846372, 65797, 2697534, 5320023, 2170416, 7948897, 4800098, 4801115, 5324404, 7422573, 6367806, 7948911, 1123144, 66305, 4800346, 3219243, 66308, 9005941, 4797254, 3743535, 5915744, 5390417, 5906482, 3808299, 4869260, 7484509, 3288134, 131079, 4867424, 131329, 5382458, 5391715, 131332, 4859181, 131334, 3284271, 131584, 131585, 2759210, 5387843, 4333108, 3284525, 5389926, 3813999, 5913432, 1182481, 6435658, 2766667, 3810116, 131845, 4339558, 133911, 4922408, 4932705, 196610, 197643, 196612, 4925493, 5456990, 6503511, 1773848, 196865, 1250594, 4930915, 196868, 1248533, 4925758, 4930911, 5456464, 4404817, 4407906, 5447219, 7556708, 197125, 5972534, 4926031, 5454672, 7029601, 5456746, 5978979, 5453668, 6503245, 6503254, 199439];
            }
            if (frame < 9) {
                return [-1, 1, 2, 5786723, 1578020, 5253181, 2629686, 6834287, 7881048, 257, 5776698, 259, 260, 6832485, 5775678, 526607, 5782104, 2625049, 3677738, 2628139, 3678788, 2104869, 4210270, 4212335, 5258088, 769, 770, 771, 6307684, 1805, 5261166, 5783391, 1645616, 4798561, 6366274, 65539, 3225692, 7425149, 65542, 7947367, 3741992, 65793, 65794, 4801891, 5846372, 65797, 2172222, 4794703, 2694696, 7948897, 4801122, 4275803, 5848692, 7948901, 6366782, 7949935, 1122112, 66305, 4799330, 3743531, 66308, 9005941, 4799310, 3743535, 5915744, 4867153, 5907514, 4332587, 5393548, 7485525, 2763846, 131079, 4867424, 131329, 5381426, 5391715, 131332, 4859181, 131334, 4331823, 131584, 131585, 3808818, 5388875, 3811900, 3284525, 4868710, 3813999, 5913432, 1707793, 6960970, 2767691, 4334396, 131845, 4863846, 133911, 4922416, 4932705, 196610, 197643, 196612, 4925485, 5456990, 6503519, 1773848, 196865, 1250602, 4930915, 196868, 723221, 4925758, 4930911, 5455440, 4404817, 4407906, 5447219, 7556708, 197125, 5972534, 4926031, 5454664, 6505313, 5456746, 5980003, 5978980, 6503253, 5978974, 724759];
            }
            if (frame < 10) {
                return [-1, 1, 2, 6312035, 2103340, 5252157, 2629686, 6834287, 7355736, 257, 5777730, 259, 260, 6832485, 5775678, 526607, 5782104, 2625049, 3677746, 4203059, 4203076, 2103845, 3683934, 3688047, 5258088, 769, 770, 771, 6307692, 1805, 5261166, 6307679, 1645616, 4798561, 6366274, 65539, 3224668, 6900869, 65542, 8997991, 4266280, 65793, 65794, 5327203, 5845348, 65797, 2171198, 4794703, 2694696, 7949921, 5325410, 4275811, 5848692, 8474213, 5842494, 7949927, 1122104, 66305, 4799330, 3742507, 66308, 9005941, 4801366, 4267823, 5390432, 4343897, 5908546, 4332587, 5393548, 7485525, 2763846, 131079, 4867424, 131329, 5381426, 5390691, 131332, 4333869, 131334, 5380391, 131584, 131585, 4859442, 5390931, 3289668, 2760237, 4346470, 3289711, 5913440, 1707801, 6960970, 3292995, 5383988, 132869, 4863846, 659231, 5446712, 4932713, 196610, 197643, 196612, 4925485, 4931678, 6503519, 1773848, 196865, 1775914, 4931939, 196868, 723213, 4925758, 4930911, 5455440, 4928081, 4407898, 5447219, 7557732, 197125, 5972534, 5450327, 4929352, 6506337, 5457770, 6505315, 5978980, 6503253, 5977950, 725799];
            }
            return [-1, 1, 2, 5786723, 2627628, 5251125, 2629686, 6834287, 7355736, 257, 5254466, 259, 260, 6307173, 5775678, 526607, 5782104, 2625049, 3677746, 4726323, 4204092, 1578533, 4209238, 4737639, 5258088, 2825, 770, 771, 6308716, 527125, 5261166, 6307679, 2169904, 4799585, 5843010, 65539, 3747932, 6374517, 65542, 8473711, 4790568, 65793, 65794, 4278627, 5849444, 65797, 2695486, 4794703, 3218984, 7949921, 4801122, 4274787, 6898292, 8472165, 5842494, 7949927, 596792, 67329, 4799330, 3742499, 66308, 9005941, 5325662, 4792111, 5390432, 3817561, 4862018, 4856883, 5393548, 8010845, 3287110, 131079, 4867424, 132361, 4857138, 4866403, 131332, 3809589, 131334, 4858159, 131584, 131585, 5384762, 5391955, 2764356, 2760237, 4344422, 3288687, 5388120, 2233113, 6961994, 3816259, 4859692, 1183509, 5388134, 660263, 5448768, 4931689, 196610, 198675, 196612, 4924461, 4931678, 6504543, 1773848, 196865, 2300202, 4931939, 197900, 723213, 4401478, 4930911, 5978696, 5452361, 4932186, 5972531, 7556708, 197125, 5972534, 4927063, 5452608, 5982049, 5457770, 7029603, 5980004, 6503253, 5978974, 1775399];
        }
        if (frame < 17) {
            if (frame < 14) {
                if (frame < 12) {
                    return [-1, 1, 2, 5260387, 3676204, 5251125, 2628662, 6834287, 7355736, 257, 5255498, 259, 260, 6307165, 5775678, 526607, 5782104, 2625049, 3677746, 5250611, 4728372, 1053213, 4733526, 5261927, 5783400, 528145, 770, 771, 6309740, 528149, 5262190, 6308703, 2169904, 4799585, 5843010, 65539, 4271188, 5848173, 65542, 8473719, 4791592, 65793, 65794, 3753315, 5852524, 65797, 3219766, 4794711, 3743272, 7949929, 4800106, 4274787, 7423596, 8470117, 5841470, 7948903, 596784, 67337, 4799330, 3217187, 66308, 9005941, 5326694, 4792119, 5389408, 3291225, 3815498, 4856883, 5393548, 8010845, 3286086, 131079, 4867416, 657673, 4856114, 4866403, 131332, 3285301, 131334, 4335927, 131584, 131585, 6434370, 4867675, 2763332, 2759213, 4342374, 3288687, 5387088, 2233113, 6438738, 3814203, 4859692, 2235173, 5389150, 661287, 4927560, 5454961, 196610, 198675, 196612, 4924469, 4931686, 7028831, 1773848, 196865, 2824490, 4930915, 198932, 197901, 3877198, 4930911, 5977672, 5451337, 4932186, 5972539, 7555692, 197125, 5972534, 4928095, 5975872, 5456737, 4933482, 7030627, 6504284, 6503253, 5980006, 2825007];
                }
                if (frame < 13) {
                    return [-1, 1, 2, 4735067, 4200492, 5250093, 2104374, 7358575, 7355728, 257, 5256522, 259, 260, 6306141, 5775678, 526607, 5783136, 2625049, 3677746, 5774899, 4729388, 527901, 5258830, 6310495, 5783400, 529185, 770, 771, 6310764, 1053469, 5262190, 6308711, 2169904, 4799585, 5843010, 65539, 4794452, 5321829, 65542, 7950455, 5315888, 65793, 65794, 3228003, 6379884, 65797, 3219766, 4794711, 4267560, 7950953, 4800106, 4273763, 8473196, 8469085, 5841470, 7948903, 596784, 591625, 4798306, 3216155, 67340, 9005941, 5852006, 5315383, 4865120, 2764897, 2770002, 5382195, 4869260, 8010845, 3809350, 131079, 4867416, 658705, 4856106, 4865387, 131332, 2761021, 131334, 3814727, 131584, 131585, 6959682, 4867675, 2238020, 2234925, 4341342, 3288695, 4861768, 2234145, 5915482, 4337467, 4335404, 2761517, 5913438, 1186607, 4929616, 5453937, 196610, 723995, 196612, 4924469, 4931686, 7029855, 1773848, 196865, 3348778, 4930923, 724252, 197901, 3352910, 4930911, 6501960, 5450313, 4933210, 5972539, 7554668, 197125, 5972534, 4404831, 6500160, 4932449, 4933482, 7554915, 6505308, 6504277, 5981038, 3875639];
                }
                return [-1, 1, 2, 4735067, 4725812, 4724781, 2104374, 7359599, 7355736, 257, 5258570, 259, 260, 5781853, 5775678, 526607, 5783136, 2625049, 3677746, 5253691, 4729396, 2581, 5255750, 5259871, 6307688, 1577761, 770, 771, 5785444, 1577757, 5261166, 6307687, 2169904, 4799585, 5844034, 66563, 4794444, 5848173, 65542, 7424119, 5316912, 65793, 65794, 4277595, 5854572, 65797, 3218734, 4271447, 4267560, 7949929, 4800106, 4799075, 8473196, 7944797, 5841462, 7948903, 595752, 591625, 4798306, 2691867, 67340, 9004917, 5850982, 5318463, 4866144, 3813465, 3291218, 5382203, 4869260, 7485533, 4334654, 133135, 4867416, 1183001, 4331818, 4865387, 131332, 2235701, 131334, 3813703, 131584, 131585, 6436426, 4866651, 2762308, 2235957, 4865638, 3814015, 4860744, 2234145, 4866914, 4859707, 4335404, 3809069, 5914462, 1186607, 5455960, 5980273, 196610, 725019, 196612, 3875901, 4931686, 7029863, 1773848, 196865, 3873066, 4930923, 1249572, 196869, 3353934, 4930903, 6500936, 5974593, 4931154, 5972539, 7554668, 197125, 5972534, 3881575, 5449528, 5454681, 4932450, 7029595, 7029596, 6503253, 5981030, 4924223];
            }
            if (frame < 15) {
                return [-1, 1, 2, 4734043, 4726844, 4200485, 2104374, 7359599, 7881048, 257, 5259602, 259, 260, 5782877, 5775678, 526607, 5782112, 2626073, 3677746, 4209219, 4728372, 1549, 5777982, 4208215, 6832992, 2103073, 770, 771, 5784420, 2103077, 5261166, 5783399, 2694192, 4799585, 5844034, 66571, 5318724, 6899821, 65542, 6373495, 5316920, 65793, 65794, 4801883, 5329260, 65797, 3217710, 3747167, 4267560, 7424617, 4800106, 4799075, 8472172, 7944797, 5841462, 7949927, 594720, 592649, 4798306, 2167579, 592660, 9004925, 5849966, 5320519, 4866136, 4337753, 3289170, 5383227, 4869260, 6961245, 4334646, 658463, 4867416, 1708321, 4331818, 4865387, 131332, 1185069, 131334, 3289423, 132608, 131585, 6437450, 4866651, 3285564, 2235957, 5389926, 4338311, 4860744, 1710881, 4343650, 4857651, 4335412, 4333357, 6439774, 1710895, 5982296, 7029873, 196610, 1250339, 196612, 3350597, 4932718, 7029863, 1773848, 196865, 4398378, 4930923, 2299180, 196869, 2830670, 4930903, 6499912, 5973569, 5454418, 5971515, 7554668, 197125, 5972534, 3359335, 4924216, 5977937, 4932450, 7028571, 7030620, 6503253, 5981030, 5973823];
            }
            if (frame < 16) {
                return [-1, 1, 2, 4734043, 5252156, 3150885, 2104374, 7359607, 7882080, 257, 5260626, 259, 260, 5782877, 5775678, 526607, 5257824, 2626073, 3678770, 3689035, 4728372, 1549, 5774902, 3156567, 7357280, 3151649, 770, 771, 5259100, 2628389, 5261166, 5782367, 2694192, 4799585, 5845058, 66571, 5318716, 7951477, 65542, 5322871, 5317944, 65793, 65794, 5850451, 4803948, 65797, 2692398, 3747167, 4267560, 7424617, 5323362, 5323363, 8472164, 7944797, 5317174, 7425639, 593688, 1116945, 5322594, 1119011, 593684, 9004925, 5848942, 4798287, 4867160, 5386321, 3286098, 5384251, 4869260, 6435933, 4859950, 1183783, 4867416, 2233633, 4332842, 4865387, 131332, 659749, 131334, 2764111, 132616, 131585, 5914194, 4866651, 3809852, 2235957, 5914214, 4862607, 4860744, 1711913, 3819370, 5379891, 4335412, 4856621, 6965086, 2236215, 6508640, 8079473, 196610, 1775659, 196612, 2826309, 4932718, 7554151, 1773848, 197889, 4922666, 4929899, 2824500, 196869, 2831686, 4929879, 7023168, 5973569, 5453386, 5971515, 7030380, 197125, 5972542, 2837095, 4398896, 6500169, 4932450, 6503259, 7031644, 6502229, 5457766, 7023423];
            }
            return [-1, 1, 2, 4735075, 5253188, 2626597, 2104374, 7359607, 7356768, 526601, 4736346, 259, 260, 5782885, 5775678, 526607, 5257816, 2626073, 3678770, 3685971, 4204092, 517, 5250614, 3681879, 7358304, 4202289, 770, 771, 5258068, 3152685, 5261166, 5783399, 2694192, 4799577, 5846090, 591883, 5318724, 7426173, 65542, 5324919, 4795712, 65793, 65794, 5847371, 4803948, 65797, 2693422, 3224927, 4791848, 7423593, 5324394, 5848675, 7945828, 8470109, 5316150, 7949927, 593688, 1116945, 5323618, 1117979, 1119004, 9004925, 5847918, 5324631, 4866136, 4861009, 3811402, 5385283, 4869260, 6437981, 4859950, 2233383, 4867416, 2758953, 3808554, 4864363, 131332, 658717, 131334, 3287375, 132616, 131585, 5389914, 4865635, 4335156, 1711661, 5914214, 5387911, 4861768, 1710889, 4343650, 4855595, 3811132, 4335413, 6964062, 2760503, 6507616, 8603761, 196610, 1775659, 196612, 2828357, 4932718, 7029863, 1773848, 198921, 4922666, 5454179, 3873076, 196869, 3878206, 5454167, 7023168, 5449281, 5452362, 6496827, 6504036, 197125, 5972542, 3883615, 3350320, 5449529, 4933474, 5976915, 7030628, 6502221, 5456742, 6501191];
        }
        if (frame < 20) {
            if (frame < 18) {
                return [-1, 1, 2, 4736099, 5255244, 1578029, 2104374, 7359607, 6830432, 1051929, 4736346, 259, 260, 6307173, 5251390, 526607, 4733528, 2626073, 3678770, 3159635, 3679812, 517, 4726326, 4207191, 7359328, 5252929, 1802, 771, 5257044, 4201261, 5261166, 5783399, 3218480, 4799577, 5847114, 1117203, 5318724, 7425149, 66574, 5851263, 4798792, 65793, 65794, 6367555, 5328228, 65797, 2694454, 3226967, 4791848, 7423593, 5324394, 6375011, 7420508, 8471141, 5316150, 7948903, 593680, 1117969, 5848930, 592659, 1644324, 8479605, 5847918, 5326687, 4865112, 4861009, 4860994, 5386307, 4869260, 6963301, 4858926, 2758703, 5390672, 3283241, 3808554, 4864363, 131332, 133397, 131334, 3810631, 133648, 131585, 4866658, 4340323, 4860468, 1710637, 5914214, 5912191, 4861776, 2234145, 4343650, 4854563, 2762564, 3289917, 6439782, 3284783, 6505576, 8603753, 196610, 2299955, 197636, 2830405, 4931694, 7029863, 1772824, 724241, 5446962, 5454179, 4921652, 196869, 4924726, 5453135, 7023168, 4925001, 5975618, 6496835, 5978716, 197125, 6496830, 4930135, 2300712, 4924209, 4933474, 5451595, 7554916, 6501197, 4932454, 6503247];
            }
            if (frame < 19) {
                return [-1, 1, 2, 4737123, 5256268, 1053741, 2104374, 7360631, 6305120, 1053985, 4736354, 259, 260, 6308197, 5251382, 526607, 4732504, 2626073, 3678770, 2632275, 3155532, 517, 4202038, 4208215, 7360352, 6303569, 2834, 771, 5779276, 4725549, 5261166, 5783399, 3218480, 4799569, 5323850, 1117203, 5318724, 6900861, 66574, 5853311, 4800840, 65793, 65794, 6363443, 5328228, 65797, 2694454, 3229015, 4791848, 7422561, 5848682, 6900323, 6894172, 8996461, 5316150, 7948911, 68368, 1117969, 6373218, 67331, 2169644, 8479605, 6371174, 5853031, 4339800, 4859977, 5385274, 5387339, 4869260, 6965349, 4858926, 3807279, 5390672, 3808553, 3284266, 4864363, 131332, 132365, 131334, 4333895, 658960, 131585, 4342370, 4339299, 4861484, 1710629, 5388894, 6436479, 5387088, 2234145, 4867938, 4854563, 2238276, 2767685, 6438758, 3809071, 6504552, 9128041, 196610, 2299955, 197644, 2308165, 4931686, 6505575, 1248528, 1249561, 5447986, 5454179, 5445940, 196869, 5445934, 5453135, 7022136, 4400713, 6497850, 6497859, 5452380, 197125, 6496830, 5976655, 1776424, 4397865, 4933474, 4401987, 7553892, 6501197, 4407142, 5981015];
            }
            return [-1, 1, 2, 4736099, 5782612, 528421, 1580086, 7360631, 6307168, 2627881, 4735330, 259, 260, 6308197, 5251382, 525583, 4733528, 2626073, 3678770, 3681875, 3157580, 517, 3152438, 4211295, 7359328, 6304585, 1054498, 771, 5253956, 4727613, 5261166, 5783399, 3218480, 4799569, 5324882, 1642523, 4794444, 6374517, 67606, 5329007, 4800848, 66817, 65794, 5314867, 5328236, 65797, 2170166, 4274511, 5316144, 6898273, 5848682, 6899299, 7420508, 8471149, 4791854, 7948911, 68360, 1117977, 6374242, 66307, 2693932, 8479605, 7421806, 5327719, 4863056, 4859985, 5385274, 5388363, 4869260, 6440037, 4334646, 4857911, 5389648, 4332841, 2759978, 5388651, 131332, 131333, 131342, 4859199, 658968, 131585, 4342370, 4864611, 4860460, 1709605, 5389926, 6434415, 5388120, 2234145, 4866914, 3805987, 2762556, 2765637, 5912414, 3809071, 6503528, 8077409, 196610, 2300979, 722964, 3353653, 4931694, 6505575, 1248528, 1774881, 5449018, 5454179, 5449020, 196869, 4397358, 5452103, 6497848, 4401737, 5973562, 6498883, 5452372, 197125, 5972542, 5974591, 1250072, 3349289, 4933474, 5452619, 7553892, 6500173, 4932454, 4932447];
        }
        if (frame < 21) {
            return [-1, 1, 2, 4209755, 5784676, 2069, 1580086, 7360631, 6309216, 3678505, 4735330, 259, 260, 6308197, 5251382, 525583, 4733536, 2626073, 3154482, 4206155, 2635340, 517, 2103854, 4213351, 7359328, 6305609, 1581874, 771, 5252924, 5253965, 5261166, 5783399, 3742760, 4799569, 5324882, 1642523, 3745876, 5849205, 592918, 5327975, 4799824, 66825, 65794, 4266291, 5852524, 65797, 2171190, 4795719, 5316144, 6897249, 5848682, 6899299, 8471140, 7420525, 4791854, 7948903, 67336, 1119001, 6899554, 66307, 3742508, 8479605, 7949166, 5326703, 5387336, 4859985, 4859954, 4864083, 4869260, 5914725, 3809342, 5907527, 5913928, 4857137, 2235698, 5388651, 131332, 131333, 132374, 4860215, 1184288, 131585, 4342370, 5389923, 4859444, 1708573, 5390950, 5909087, 5913432, 2758433, 4865882, 3281699, 3287868, 2762565, 4862806, 4333359, 7026792, 7026777, 196610, 2302003, 723996, 3873837, 4931694, 6504551, 723216, 2299169, 5450042, 5978467, 5452100, 196869, 3348782, 5975367, 6497848, 3878465, 5972530, 6499907, 4927060, 197125, 5972542, 5972535, 723728, 2300713, 4934498, 6503251, 7029604, 7024461, 4932454, 4408167];
        }
        if (frame < 22) {
            return [-1, 1, 2, 4208731, 6309996, 1037, 1580078, 7885943, 6310240, 4728113, 4734306, 259, 260, 6308197, 4726070, 525583, 4734560, 2626073, 3154482, 5254731, 2637388, 517, 1054246, 3692143, 7358304, 6305609, 2634562, 771, 4727604, 5256021, 4736878, 5259119, 3742760, 4799569, 5325906, 2166819, 3221596, 5322861, 592926, 5326943, 4799832, 67857, 65794, 3217715, 5852524, 65797, 2171190, 5841215, 5841464, 6372961, 5848690, 6898283, 8997484, 6895213, 4791854, 7949927, 67336, 1119001, 6900578, 66307, 4266796, 8479605, 8999790, 5324663, 5910592, 4861017, 4858930, 4865107, 4870292, 4865125, 3285062, 6958159, 5912904, 4858161, 2235698, 5388651, 131332, 131333, 133406, 5384495, 1185312, 131585, 4342370, 5915235, 4859444, 1183261, 4867686, 5908055, 6438744, 2759449, 5389146, 2758443, 3812148, 2236229, 4336462, 4332335, 7025768, 6499409, 197634, 2302003, 1249316, 4395037, 4931694, 6504551, 723208, 3348777, 5450050, 5978475, 4929868, 196869, 2300206, 5974343, 6496824, 3355201, 5448242, 6500931, 4401740, 197125, 5972542, 5970479, 197376, 1775393, 4934498, 7030619, 7029604, 7023437, 4932446, 3883887];
        }
        return [-1, 1, 2, 4734035, 6308972, 5, 1580078, 7885943, 5785952, 5253433, 4734306, 259, 260, 6308197, 5251382, 525583, 4734560, 2101785, 3154490, 5253699, 3158596, 517, 528926, 4213351, 7358304, 5782353, 3157818, 771, 4202292, 5783389, 5261166, 5259111, 3742760, 5321801, 5325914, 1643555, 3224668, 4798573, 593958, 5324887, 4799832, 1117465, 65794, 2168099, 5850476, 66829, 2694446, 5316919, 5841464, 5846617, 5849706, 5847643, 7947884, 6372973, 4267566, 7948911, 67336, 1119001, 6899554, 66307, 4792108, 8479613, 7949158, 5323639, 5909568, 4336729, 4858938, 4865115, 4870284, 5388381, 2761798, 6434895, 6436168, 4860217, 1710378, 5913963, 131332, 131333, 659758, 5384503, 1710632, 131585, 4866658, 6439523, 4335164, 1182229, 4344422, 5909071, 6963040, 2759449, 5390170, 1709867, 3810092, 3284797, 4862806, 4857647, 8077416, 7551065, 197634, 2302003, 1773604, 2822181, 4931694, 5980263, 722184, 3873065, 5452098, 5979491, 4405580, 196869, 1773854, 5449023, 5972536, 3878457, 4923954, 5976643, 5452372, 197125, 6496830, 4396583, 197376, 1250073, 4934498, 7029595, 6503260, 7023437, 4932446, 3883879];
    }
    if (frame < 34) {
        if (frame < 28) {
            if (frame < 25) {
                if (frame < 24) {
                    return [-1, 1, 2, 5782611, 5783660, 5, 1579054, 7884919, 5260640, 6303041, 4733282, 259, 260, 6308197, 5251382, 525583, 4734552, 2101785, 3154490, 5253691, 4204084, 517, 526870, 4735591, 7358304, 5783377, 4206386, 771, 3152684, 5785445, 5261166, 5259111, 4267048, 5320777, 5325914, 1643555, 3227740, 4799589, 1119278, 5321807, 4274520, 1643809, 65794, 1117467, 5848420, 591117, 2692390, 4792631, 5841464, 5321297, 5849706, 5321299, 7421548, 6375029, 4267566, 7948911, 67336, 1119001, 6899554, 66307, 5317428, 8479613, 6898526, 5847927, 5907512, 3813465, 4859978, 4866139, 4870284, 5386325, 2763846, 6436951, 6435136, 4862273, 1185066, 5913963, 132364, 131333, 661822, 5384503, 2760232, 131585, 4866650, 6964843, 3810884, 657933, 3296878, 5910095, 7488352, 2759457, 5391194, 1185579, 3809060, 3810101, 5389150, 4857647, 8603752, 8078433, 721930, 2302011, 2822180, 1773605, 4930670, 5979239, 722184, 4397353, 5453130, 6504803, 3881300, 196869, 723214, 5447999, 5972536, 4401721, 4399666, 5977667, 5978716, 198157, 6497854, 2299431, 197376, 723729, 4934490, 7029595, 5453652, 7023437, 5457758, 4407143];
                }
                return [-1, 1, 2, 6307915, 5781604, 5, 1054766, 7884919, 4735328, 7352649, 4733282, 259, 260, 5783909, 5251382, 525583, 4210264, 2101785, 3155514, 4729403, 4725292, 517, 1550, 5256799, 7358304, 5260121, 5253930, 771, 2104108, 6311781, 5262190, 4734823, 4267048, 5843009, 5326938, 1643555, 3229780, 4275301, 1120310, 5319751, 4273496, 2169121, 65794, 67859, 5846364, 592149, 3215646, 4268343, 5841464, 4794953, 5850730, 4270667, 6371948, 6377077, 4267566, 7948919, 67328, 1643289, 6898530, 66307, 5317428, 8479613, 6371158, 5846903, 5382192, 2764889, 4335698, 4866147, 4870284, 5385293, 2765894, 5913687, 6434112, 4864329, 660770, 5914987, 132364, 131333, 1188174, 5384503, 3285544, 131585, 4865626, 7490155, 2762316, 132621, 2248302, 6435407, 7489384, 2235169, 5391202, 661291, 3808028, 4334381, 6439782, 5381943, 9130080, 9130089, 721930, 2826299, 3347492, 725029, 4930670, 5979239, 197888, 4922673, 5454154, 7030115, 3357012, 196869, 196870, 5447991, 5972536, 4923953, 3351082, 5978699, 6504028, 199189, 6497854, 725535, 197376, 198401, 4933466, 6505315, 4927308, 7023437, 5457766, 4931431];
            }
            if (frame < 26) {
                return [-1, 1, 2, 6305867, 6306924, 5, 1054766, 7884919, 4733272, 6829385, 4733282, 259, 260, 5783917, 5251382, 525583, 4734544, 2101785, 3155514, 4729411, 3676716, 517, 518, 6306391, 6832992, 5259105, 5253930, 771, 1578788, 6310757, 5261166, 4734823, 4267048, 5843001, 5326938, 1644587, 4275276, 4275293, 1644598, 4793407, 4273504, 3217705, 66826, 66827, 5847388, 1117461, 2691358, 3217711, 6366784, 4794945, 6375018, 5321299, 6374004, 5852781, 4267566, 7948919, 67328, 1643281, 6373210, 66307, 5318460, 8479613, 6897502, 6898551, 4856880, 3291225, 3812434, 4866147, 4870284, 4858941, 3288126, 5913695, 6434112, 5389649, 659746, 5914987, 657684, 131333, 2235710, 4334911, 3809832, 131585, 4865626, 6963819, 2764364, 131589, 3820134, 6435407, 7489384, 2235169, 5392226, 659227, 2757396, 4334381, 6439774, 5382967, 8602720, 8603753, 721930, 2826299, 3872812, 198677, 4930670, 5454951, 196864, 4923705, 4930898, 7031139, 3881300, 196869, 196870, 4922679, 5971504, 4923953, 2825770, 5454411, 7029348, 724501, 6497862, 723479, 197376, 197377, 4933466, 6504291, 5453652, 7023437, 5456734, 4931423];
            }
            if (frame < 27) {
                return [-1, 1, 2, 6303811, 6307948, 5, 1054766, 7885943, 5255504, 6305105, 5257570, 259, 260, 5783917, 4727094, 1287, 4734544, 2100761, 3155514, 4729411, 2628140, 517, 518, 6831695, 6307680, 4734817, 5778218, 771, 1053468, 5785453, 4736878, 4734823, 4268072, 5841977, 5326946, 1644587, 5319748, 4275285, 2169910, 4792375, 4797800, 3743017, 66826, 65795, 5847380, 1117469, 1641758, 1642783, 6367808, 4269633, 6899306, 6372955, 5850740, 5327469, 3743286, 7424631, 67328, 1643281, 6373202, 66307, 5319492, 8479613, 7423846, 8475511, 3808296, 3817561, 3813458, 4866147, 5394580, 4857909, 3809334, 5914719, 6433088, 5391705, 658714, 6438251, 1184028, 131333, 3282222, 3810631, 4334128, 131585, 4865626, 5913187, 2766404, 131589, 4867686, 6435407, 7489384, 2234145, 5392234, 133907, 1182476, 4334381, 6439774, 5382967, 7551064, 7554153, 721930, 3350579, 4398124, 197645, 4930670, 5453935, 196864, 5450049, 4931922, 7556451, 4405596, 196869, 196870, 4922671, 5447216, 4399665, 1776170, 5455435, 7553636, 1249821, 6497862, 198159, 197376, 197377, 5457754, 5980003, 5978972, 7022405, 5454678, 5454687];
            }
            return [-1, 1, 2, 6301763, 6832236, 5, 1054766, 7885951, 5253440, 5781841, 5258594, 259, 260, 5782893, 4727094, 1287, 4735568, 2625049, 3155514, 5253707, 1579572, 517, 518, 7881287, 5783392, 4210537, 5778218, 771, 528148, 5784429, 4736878, 4734815, 4792360, 5840953, 5326946, 1645611, 6365244, 4274261, 2694198, 4790327, 4798824, 4791601, 67858, 65795, 5847372, 1642781, 1117462, 67863, 6367808, 4268601, 6899306, 7424611, 5851764, 4802149, 3743286, 7423607, 67328, 1643281, 5847890, 66307, 5320516, 8478589, 8474470, 9528175, 3282984, 4343897, 3289170, 4866147, 5394580, 4331565, 4855846, 5390439, 6432064, 5392737, 658714, 6438243, 1709348, 131333, 4329758, 3286351, 4858416, 131585, 4865626, 5387867, 2768452, 131589, 6439518, 6435407, 7489384, 2234145, 5392234, 131843, 131844, 4334373, 6439774, 5382975, 7023696, 6503537, 721930, 3349555, 4399148, 196613, 4930670, 5453935, 196864, 5452105, 4931930, 7556451, 4929884, 196869, 196870, 4397359, 5447216, 4399665, 1250858, 5456467, 7554660, 1775141, 6497862, 197127, 197376, 197377, 5457754, 5455715, 6504292, 7022405, 5452630, 5454679];
        }
        if (frame < 31) {
            if (frame < 29) {
                return [-1, 1, 2, 5251131, 7358572, 5, 1053742, 7885943, 4727096, 5781849, 5258594, 259, 260, 5782893, 4727094, 263, 5257800, 2625049, 2630202, 4205139, 1053220, 517, 518, 6830671, 5781336, 4736873, 6303538, 771, 2828, 6307693, 4736878, 4734815, 4792368, 5316657, 5326946, 1644587, 5316668, 4797517, 3218486, 4266031, 5849448, 4792625, 594210, 65795, 5846348, 1643813, 592142, 66831, 6368832, 4269633, 7424610, 7423587, 5851764, 4800085, 3218998, 7423599, 66304, 1643281, 5848922, 66307, 5321548, 7954301, 7949166, 8475503, 2758688, 4865105, 3814474, 4865123, 5394580, 3807277, 3806246, 5390439, 6432064, 5391721, 133394, 6438243, 2233636, 131333, 4329758, 3288399, 4858416, 131585, 4866658, 5912155, 3289660, 131589, 6437462, 6961759, 7489384, 2235169, 4867946, 131843, 131844, 4334381, 5914462, 5383999, 7550040, 6504561, 722954, 3349555, 4399156, 196613, 5454958, 5453935, 196864, 5454161, 4931930, 7556451, 4928860, 196869, 196870, 4398383, 4922920, 2825769, 725530, 5456467, 8078948, 2823717, 6497862, 197127, 197376, 197377, 5456722, 5455715, 7029604, 7022405, 5976910, 5454687];
            }
            if (frame < 30) {
                return [-1, 1, 2, 4201515, 7360620, 5, 1053742, 7885943, 4726064, 5782873, 5782882, 259, 1292, 5258605, 4727094, 263, 5256776, 2625049, 2630202, 3681875, 526868, 517, 518, 5780047, 5256008, 5262185, 6827826, 771, 1804, 6830957, 4736878, 4735839, 4792368, 5315633, 5326946, 1644587, 4793404, 4796485, 3742766, 4266031, 6901096, 4792633, 595242, 65795, 5845324, 2169125, 591110, 65799, 5845576, 4794953, 7949922, 6899299, 5327468, 5322317, 3218998, 6898287, 66304, 1643281, 6373210, 66307, 4798284, 7954301, 7948142, 7948135, 1709088, 5910593, 4338762, 4865123, 5395604, 2758701, 2757670, 5390439, 6432056, 5390697, 133386, 6438243, 3282212, 131333, 4329758, 2766159, 5382704, 131585, 4867690, 5913179, 3809844, 131589, 6959686, 6963823, 7490408, 2235169, 4866914, 131843, 131844, 4334397, 5914462, 5909311, 8076384, 5980273, 722954, 3873843, 4399164, 196613, 5453926, 5454959, 196864, 5980505, 4930906, 8079715, 4928852, 196869, 196870, 3874095, 4922920, 1775137, 199186, 5457499, 8079972, 3348005, 6497862, 197127, 197376, 197377, 5456722, 5454691, 7554916, 7022405, 5975886, 4930399];
            }
            return [-1, 1, 2, 3151907, 7886956, 5, 1053734, 7885943, 4200744, 5783905, 5781850, 259, 1292, 5258605, 4726070, 263, 5780040, 2625041, 2630202, 2633299, 516, 517, 518, 4730455, 4730688, 5787497, 6828858, 771, 772, 6829933, 4736878, 4735839, 4792368, 4791337, 5326946, 2168875, 3744828, 4795461, 4267054, 3741735, 7952736, 5317945, 1121586, 65795, 5844292, 2170149, 65798, 65799, 5845576, 4795985, 7949922, 6375011, 5326436, 5319237, 2695734, 6898279, 66304, 1642265, 6898530, 66307, 4799316, 7954301, 7422830, 6896487, 1184800, 6956089, 4863042, 4864099, 5395604, 2234405, 1708070, 4865127, 6432056, 4866417, 132362, 6438243, 3806500, 131333, 4328734, 2768207, 5382704, 131585, 4869738, 6438499, 4331044, 131589, 6957630, 7490175, 7490408, 2236193, 4342626, 131843, 131844, 3810117, 5389150, 5909319, 8602720, 5980273, 1247242, 3873843, 3874876, 196613, 5453926, 5454959, 196864, 5981537, 4930914, 8078691, 4927828, 196869, 196870, 3874095, 4922920, 725537, 197122, 5457499, 8080996, 4397605, 6497862, 197127, 197376, 197377, 5455698, 4930403, 8080228, 7022405, 5975878, 4930399];
        }
        if (frame < 32) {
            return [-1, 1, 1034, 2102307, 7359588, 5, 529446, 7885943, 3676456, 5783905, 5781850, 259, 527644, 5258605, 4726070, 263, 5779008, 2625049, 2630202, 3159635, 516, 517, 518, 3679815, 5256008, 5787497, 6828858, 771, 772, 7356261, 4736878, 4735839, 4791344, 4791337, 5326946, 2168875, 2694188, 4794429, 4267054, 2693159, 7426408, 5320001, 2169138, 65795, 5317948, 2170149, 65798, 65799, 5846600, 5321297, 7948898, 6373987, 4801116, 5318205, 2694710, 6372959, 66304, 1119001, 6898530, 66307, 4800340, 7954301, 6898542, 6896487, 659480, 5907513, 5385274, 5388387, 5395604, 1709093, 1182750, 5915751, 5906744, 5389681, 132362, 6439267, 4331820, 131333, 4854054, 3813703, 5383736, 131585, 4868714, 6439523, 3806764, 131589, 5908022, 7491199, 7490408, 2234137, 4866906, 131843, 131844, 3285829, 5389158, 5910343, 8602720, 5455985, 1247250, 3873843, 3875900, 196613, 5453926, 4930671, 196864, 5981537, 4930914, 8078691, 4927828, 196869, 196870, 2824495, 4922920, 724505, 197122, 5457499, 8079972, 4398637, 6498886, 197127, 197376, 197377, 5978954, 4931427, 7555940, 6498117, 5974854, 4931431];
        }
        if (frame < 33) {
            return [-1, 1, 1034, 1576987, 6832228, 5, 528422, 7885943, 3152168, 5259617, 5781850, 259, 1053988, 4734309, 4726070, 263, 5777984, 2625049, 2630202, 3161683, 516, 517, 518, 2629175, 5782352, 5262185, 6304578, 771, 772, 8406885, 4736878, 4735831, 4791344, 4266025, 4802658, 2168875, 1643548, 5316661, 4267054, 2167847, 7425384, 5323089, 2693418, 65795, 4267316, 2169133, 65798, 65799, 5846600, 6370905, 7947874, 5848675, 4799052, 4792885, 2170422, 5847647, 66304, 1119001, 6374234, 66307, 4801372, 7954301, 6374254, 7421799, 657424, 4857921, 5907506, 5389411, 5395596, 1182749, 657422, 6441063, 5906744, 5389681, 131330, 6963547, 4331828, 131333, 5379374, 4334911, 5909048, 131585, 4867690, 6964835, 2758188, 131589, 4858422, 7493255, 7490408, 1708825, 5391194, 131843, 131844, 2762565, 4864870, 5387079, 8078432, 5457001, 1247250, 3873843, 3876932, 196613, 5453926, 4930671, 196864, 5981545, 4930914, 8078699, 4402516, 196869, 196870, 2300207, 4922920, 199185, 197122, 5456475, 7555684, 4398637, 6498886, 197127, 197376, 197377, 5978954, 4931427, 7554916, 6497093, 5449534, 4409191];
        }
        return [-1, 1, 2066, 528411, 6829148, 5, 528414, 7885943, 2103592, 5259617, 5781850, 259, 1056052, 4733285, 4726070, 263, 5775928, 2625049, 2105914, 3688019, 516, 517, 518, 2103847, 6307672, 5262177, 6304578, 771, 772, 8933221, 4737902, 4735831, 5315632, 4266025, 4801634, 2168875, 591892, 5315637, 4791342, 1119271, 7423344, 5325145, 3741994, 65795, 3741988, 2169133, 65798, 65799, 5847624, 6896225, 7946858, 5323363, 4798020, 4790837, 1646134, 5845591, 66304, 1119001, 6373210, 66307, 4801372, 7954301, 5849974, 7421799, 132104, 4333633, 6430762, 5913699, 5394572, 133141, 131078, 6966367, 5906744, 5913969, 131330, 6963547, 4857140, 131333, 5903670, 5380407, 6433344, 131585, 4866666, 6965859, 1710636, 131589, 3283502, 7495311, 7490408, 1707793, 5915474, 131843, 131844, 2238277, 4863846, 5388111, 8078432, 4932705, 1248274, 3873843, 3353668, 196613, 5453926, 4930671, 196864, 5457257, 4930914, 7554411, 4402516, 196869, 196870, 1775919, 4922920, 198153, 197122, 4932187, 7031396, 4399669, 6498886, 197127, 197376, 197377, 5977930, 4931427, 7554908, 6497093, 5449534, 4410223];
    }
    if (frame < 40) {
        if (frame < 37) {
            if (frame < 35) {
                return [-1, 1, 527378, 527379, 6830180, 5, 528414, 7885943, 1578272, 5784929, 5781850, 259, 2104620, 4734309, 4726070, 263, 5251640, 2625049, 2105914, 4209227, 516, 517, 518, 1053215, 6831960, 5786473, 5783370, 771, 772, 8406885, 4737902, 4734807, 5315632, 3741737, 4801634, 2168875, 66572, 4790317, 4791342, 593951, 5847384, 5850465, 3741994, 65795, 3217700, 2169133, 65798, 65799, 5323344, 6897249, 7947882, 5323363, 4795964, 4266541, 1646134, 5321303, 66304, 1119001, 6373210, 66307, 4801372, 7954301, 5325678, 7948143, 132104, 3284017, 4857898, 5913699, 5394572, 132109, 131078, 5914711, 5906736, 6440305, 131330, 6964579, 4335940, 131333, 5382462, 4856119, 6433344, 131585, 5389922, 6964835, 1184292, 131589, 2758182, 7496327, 7490408, 1706769, 6437706, 131843, 131844, 2239301, 4863846, 5388111, 7553120, 4931673, 1248274, 3873843, 3354692, 196613, 5453926, 4930671, 196864, 5980521, 4930914, 7029099, 4403540, 196869, 196870, 1251631, 4398632, 198145, 197122, 5456475, 7031396, 4924981, 6498886, 197127, 197376, 197377, 5977930, 4931427, 7030628, 6497085, 4924214, 4934511];
            }
            if (frame < 36) {
                return [-1, 1, 527386, 2059, 7355492, 5, 527390, 7885943, 1052952, 6310241, 6307162, 259, 2629932, 4734317, 4726070, 263, 5250608, 2625049, 2105914, 5254723, 516, 517, 518, 526871, 6831960, 6311785, 5786442, 1795, 772, 7356261, 4736878, 5258063, 5315632, 3742761, 4800610, 2168875, 65540, 4266029, 5315638, 592919, 4795720, 5851489, 4267306, 65795, 2169132, 2169133, 65798, 65799, 5324368, 6897249, 7423594, 4799075, 4793916, 3742253, 1646134, 5321303, 66304, 1119001, 5847898, 66307, 4801372, 7954301, 4801390, 7950191, 131072, 2234409, 3808306, 5913699, 5394572, 132101, 131078, 4338759, 5381424, 7491953, 131330, 6964579, 4337996, 131333, 4860230, 4332855, 6433344, 131585, 5388890, 6439523, 657940, 131589, 1709606, 7496319, 8014696, 1182481, 6436682, 131843, 131844, 2241349, 4339558, 5389135, 6504552, 4930641, 1248274, 3873843, 3355716, 196613, 5978214, 5454951, 196864, 5979497, 5455202, 6503779, 4404572, 196869, 196870, 1250607, 4398632, 197121, 197122, 5456475, 7030372, 4924981, 6499910, 197127, 197376, 197377, 6501194, 4931419, 7030628, 6497085, 4398894, 4933479];
            }
            return [-1, 1, 1052706, 1035, 7879788, 5, 527390, 7885943, 527640, 6835553, 6307162, 259, 3155244, 5258605, 4726062, 263, 5250608, 2625049, 2105914, 5775931, 516, 517, 518, 1551, 6831960, 6837097, 5789522, 1795, 772, 6829925, 4736878, 5257039, 5315632, 3218473, 4800610, 2168875, 65540, 3740709, 5315638, 66575, 3745080, 5852521, 4791594, 65795, 1644844, 2170157, 65798, 65799, 4800080, 7422561, 7424618, 4274787, 5316148, 3217957, 1646134, 5321303, 66304, 1119001, 5847890, 66307, 4801380, 7954301, 4801382, 8475503, 131072, 1709081, 2235442, 5913699, 5393548, 131077, 131078, 3287103, 5381424, 8543601, 131330, 7488867, 4341076, 131333, 4337998, 4332855, 6433352, 131585, 5913170, 6438491, 131588, 131589, 659998, 6973055, 8015728, 657161, 6434626, 131843, 131844, 2242373, 4340582, 5390167, 5979240, 4405321, 1248274, 4399163, 3355724, 196613, 5978214, 5455975, 196864, 5978473, 5454178, 6503779, 4405596, 196869, 196870, 726311, 3874344, 197121, 197122, 5457507, 7030380, 4926013, 6499910, 197127, 197376, 197377, 6501194, 4930395, 7030628, 5971773, 3873582, 4933479];
        }
        if (frame < 38) {
            return [-1, 1, 1578018, 3, 7880804, 5, 527390, 7885943, 2320, 6309217, 6307162, 259, 3679532, 4735341, 4726062, 263, 4726320, 2625049, 2105914, 5775931, 516, 517, 518, 519, 7357280, 6835049, 5265234, 528139, 772, 7355237, 4736878, 5256007, 5315632, 2694185, 4800610, 2168875, 65540, 3741733, 5839926, 66575, 4795712, 5326185, 4791594, 65795, 1118500, 2170157, 65798, 65799, 5324368, 7422561, 6898282, 4274787, 4791860, 2693669, 1120822, 4795991, 66304, 1119001, 5847898, 66307, 4801380, 7954301, 4800358, 7425903, 131072, 1182745, 1709090, 5913691, 5393548, 131077, 131078, 4863047, 5381424, 8541553, 131330, 7489891, 4342108, 131333, 3815766, 3283247, 6434376, 132617, 6437458, 5914211, 131588, 131589, 658966, 7496311, 8014696, 657161, 5909314, 131843, 131844, 3288893, 4340582, 5390167, 5455976, 4929609, 1248274, 4399163, 3354692, 196613, 6503526, 5455975, 196864, 6504809, 5454178, 5452107, 4406620, 196869, 196870, 725287, 3874344, 197121, 197122, 5457507, 7030380, 4927037, 6499910, 197127, 197376, 197377, 6500162, 4931419, 6506340, 5971773, 3349294, 5456743];
        }
        if (frame < 39) {
            return [-1, 1, 1578026, 3, 7881828, 5, 527390, 7885943, 1288, 5783897, 6307162, 259, 4203820, 4735333, 4726062, 263, 4726312, 2625049, 2105914, 5251643, 516, 517, 518, 519, 7358304, 6308705, 4740954, 1578771, 772, 7355237, 4736878, 5254983, 5315632, 2694185, 4801642, 2168883, 65540, 3217445, 5839926, 65543, 5846352, 5325161, 4792618, 65795, 593180, 2694445, 65798, 65799, 5324368, 7422561, 6372962, 4274787, 4791860, 2169381, 1120814, 4271703, 66304, 1117969, 5847898, 66307, 4800356, 7954301, 4276062, 6375287, 131072, 657425, 1182746, 5912667, 5393548, 131077, 131078, 6438999, 5381424, 8015217, 131330, 7489891, 4867420, 131333, 3293526, 1709351, 5912136, 132617, 6437458, 5913187, 131588, 131589, 132622, 7494263, 7490408, 132873, 5383994, 131843, 131844, 3810101, 4341606, 5391191, 5457008, 4928577, 1248274, 4400187, 3354692, 196613, 6503526, 4931687, 196864, 7031153, 5454178, 4400443, 4407644, 196869, 196870, 724255, 3874344, 197121, 197122, 5457507, 6506092, 4927037, 6500934, 197127, 197376, 197377, 6500162, 4931419, 6505316, 5971773, 2825006, 5455711];
        }
        return [-1, 1, 2103338, 3, 7882852, 5, 527382, 7885935, 256, 5257553, 6307162, 259, 4728100, 4735333, 4726062, 263, 4201000, 2625049, 2104890, 5250619, 516, 517, 518, 519, 7359328, 6306657, 4216666, 2106139, 772, 7356261, 4736878, 5778239, 5315632, 2169897, 4801642, 2169907, 65540, 3217453, 5839934, 65543, 6898008, 4799849, 5316914, 65795, 66828, 2694453, 65798, 65799, 5325400, 7423585, 5847650, 4274787, 4790828, 1645093, 1119790, 4270671, 66304, 1117969, 5847898, 66307, 4800356, 7954309, 4275030, 5849975, 131072, 132105, 656394, 5912667, 5392524, 131077, 131078, 7491679, 4857136, 8013169, 131330, 7489891, 5392732, 131333, 2771294, 658719, 5913160, 133649, 6961738, 5388899, 131588, 131589, 131590, 7493231, 7489384, 132873, 4858674, 131843, 131844, 4855597, 4341606, 5391199, 5458032, 4927553, 1248274, 4401211, 3353668, 196613, 6504550, 4931687, 196864, 7557489, 5454178, 3348771, 4408676, 196869, 196870, 723223, 3874352, 197121, 197122, 5457507, 6506092, 4928069, 6500934, 197127, 197376, 197377, 5974850, 4932443, 6504292, 5971773, 2300718, 5979991];
    }
    if (frame < 43) {
        if (frame < 41) {
            return [-1, 1, 2103338, 3, 6833252, 5, 527382, 7885935, 256, 5781849, 6307162, 259, 4728108, 4735333, 4726062, 263, 4201000, 2625049, 2104890, 4202035, 516, 517, 518, 519, 7359328, 5782369, 4214618, 2631451, 772, 7882597, 4736878, 5777215, 5316656, 1644585, 4801642, 2169907, 65540, 2693157, 5840958, 65543, 6898008, 4799857, 4793650, 65795, 66828, 2695477, 65798, 65799, 5325400, 7423585, 5322330, 4274787, 4266540, 1119781, 595502, 4271703, 66304, 1117969, 5323610, 66307, 4800356, 7954309, 4798286, 5324655, 131072, 132105, 132106, 5912667, 5392516, 131077, 131078, 7488607, 4857136, 6437209, 131330, 7489891, 4867428, 131333, 2771294, 657687, 5914192, 657937, 6436426, 5387867, 131588, 131589, 131590, 8018535, 7489384, 131841, 4333362, 131843, 131844, 4331309, 4341598, 4866911, 4932712, 4926521, 1248274, 4400187, 3353668, 196613, 7028838, 4931687, 196864, 8081777, 5978458, 3875123, 4931932, 196869, 196870, 198935, 3350064, 197121, 197122, 5457507, 5980780, 4403781, 6500942, 197127, 197376, 197377, 5974850, 4932443, 5980012, 5972797, 1775398, 6503255];
        }
        if (frame < 42) {
            return [-1, 1, 2627626, 3, 6308972, 5, 526358, 7885935, 256, 6831449, 6307162, 259, 4728108, 4735333, 4726062, 263, 3676712, 2625049, 2104890, 3152435, 516, 517, 518, 519, 7359328, 5781345, 4213594, 3157795, 772, 8408941, 4736878, 5777215, 5316656, 1644585, 4800618, 2169907, 65540, 2168869, 5841982, 65543, 6898008, 5324145, 4794674, 65795, 65796, 2695477, 65798, 65799, 5325400, 7423585, 4797010, 4274779, 3742252, 594461, 595494, 4795991, 66304, 1117969, 5323618, 66307, 4800356, 7954309, 4797262, 4799343, 131072, 131073, 132098, 5387347, 5392516, 131077, 131078, 6962271, 4857128, 4861257, 131330, 7489891, 4866404, 131333, 2770270, 132367, 5389904, 658969, 5912138, 4863579, 131588, 131589, 131590, 8020583, 7490408, 131841, 3283754, 131843, 131844, 4331309, 4865886, 4866911, 4931672, 5449785, 1248274, 4400179, 3353676, 196613, 7029862, 4931687, 196864, 8081777, 5978458, 4925763, 5455196, 196869, 196870, 197903, 3350064, 197121, 197122, 5456483, 5979756, 3879493, 6501966, 197127, 197376, 197377, 5974850, 4931419, 5980012, 5972797, 1250086, 6502223];
        }
        return [-1, 1, 3151914, 3, 5783660, 5, 526358, 7885935, 256, 7356761, 6308186, 259, 4728108, 4735333, 4726062, 263, 3677736, 2625049, 2104890, 2103851, 516, 517, 518, 519, 7358304, 5781337, 4211554, 3683115, 772, 8934253, 4736878, 5776191, 5840952, 1119273, 4800618, 2170931, 65540, 1644581, 5841982, 65543, 6899032, 5848433, 4795706, 65795, 65796, 2695477, 65798, 65799, 5325400, 7423585, 4271690, 4274779, 3217964, 593437, 594470, 5321303, 66304, 1117969, 5323618, 66307, 4800356, 7954309, 4797254, 4798311, 131072, 131073, 131074, 5387347, 5392516, 131077, 131078, 6960223, 4857128, 3285305, 131330, 7489891, 4866412, 131333, 2770278, 131335, 5390928, 1184281, 5386826, 4863579, 131588, 131589, 131590, 8545887, 7490408, 131841, 2758434, 131843, 131844, 3807021, 4865886, 4866911, 4406352, 5448753, 1248274, 4400179, 3354700, 196613, 7029862, 4931687, 196864, 8607089, 5979482, 5452123, 5978460, 196869, 196870, 197903, 2825768, 197121, 197122, 5456483, 5979756, 3355205, 6501966, 197127, 197376, 197377, 5973818, 4931411, 5978988, 5972797, 725790, 7026511];
    }
    if (frame < 44) {
        return [-1, 1, 3152938, 3, 5259372, 5, 526358, 7885935, 256, 7881049, 6307162, 259, 4728108, 4735333, 4726062, 263, 3153448, 2625049, 2104882, 1578531, 516, 517, 518, 519, 6834016, 6305633, 3687266, 3683115, 772, 8409965, 4736878, 5251903, 5840952, 1119273, 4800618, 2170931, 65540, 1643557, 5841982, 65543, 6374744, 6373737, 4795706, 65795, 65796, 2695477, 65798, 65799, 5325400, 7423585, 4269634, 4274779, 2693676, 68117, 594462, 5321311, 66304, 1116945, 5323618, 66307, 5324644, 7954309, 4796230, 4274023, 131072, 131073, 131074, 5387347, 5392508, 131077, 131078, 6434911, 4857128, 4335937, 131330, 7488867, 4865380, 131333, 2769246, 131335, 5389904, 1184289, 4860482, 4863579, 131588, 131589, 131590, 8543839, 7490408, 131841, 2234146, 131843, 131844, 3282733, 4865886, 4866911, 4405328, 5447729, 1248274, 4923443, 3353676, 196613, 7029862, 4931687, 196864, 8080753, 5979482, 5977435, 5978452, 196869, 196870, 197895, 2825776, 197121, 197122, 5456483, 5978732, 3879493, 6501966, 197127, 197376, 197377, 5973818, 4931411, 5454700, 5972797, 724766, 6502223];
    }
    if (frame < 45) {
        return [-1, 1, 3152938, 3, 4735084, 5, 526358, 7885935, 256, 7881049, 6307162, 259, 4729132, 4735333, 4201774, 263, 2628136, 2625049, 2104882, 1053219, 516, 517, 518, 519, 6832992, 6306657, 3686242, 3683115, 772, 8408941, 5261166, 5251895, 5840952, 1119265, 4800618, 2169907, 65540, 1119269, 5843006, 65543, 6373720, 6899049, 4795706, 65795, 65796, 2695477, 65798, 65799, 5325400, 7947873, 3744306, 4274779, 2693676, 67085, 594462, 5321311, 66304, 1116945, 5323618, 66307, 5324644, 7954309, 4795198, 4274015, 131072, 131073, 131074, 5911643, 5391484, 131077, 131078, 6434911, 4332840, 4862289, 131330, 6964579, 4864356, 131333, 2768222, 131335, 4865616, 1185313, 4334130, 4863579, 131588, 131589, 131590, 8541799, 8014696, 131841, 2234146, 131843, 131844, 2758437, 4865886, 5391199, 4405328, 4922417, 1248274, 4923443, 3352644, 196613, 7029862, 4931687, 196864, 7554409, 5979482, 6502755, 5978452, 196869, 196870, 196871, 2825776, 197121, 197122, 5456483, 5454444, 3878469, 6501966, 197127, 197376, 197377, 6498106, 4930387, 5454700, 5972797, 199446, 5977943];
    }
    return [-1, 1, 3677226, 3, 4735084, 5, 526350, 7885935, 256, 7881057, 6307162, 259, 5253420, 4736357, 4201774, 263, 2628136, 2626073, 2104882, 1052187, 516, 517, 518, 519, 6832992, 6831969, 3686242, 3682091, 772, 7883629, 5261166, 5250871, 5840952, 1118241, 4801642, 2169907, 65540, 1119277, 5843014, 65543, 6373720, 7424361, 4795706, 65795, 65796, 2695477, 65798, 65799, 4802136, 7947873, 3217954, 4274771, 2168364, 67085, 593438, 5321311, 66304, 592649, 5324642, 66307, 5323620, 7954309, 4795198, 4274015, 131072, 131073, 131074, 5912667, 5391484, 131077, 131078, 6433887, 4332840, 5912921, 131330, 6964579, 4339036, 131333, 2767198, 131335, 4864584, 1709601, 3807786, 4339291, 131588, 131589, 131590, 8015463, 8015720, 131841, 1709858, 131843, 131844, 2234149, 4865878, 5391199, 4405320, 4922417, 1248274, 4923443, 3352644, 196613, 7029862, 4931687, 196864, 6503777, 5979482, 7028075, 5977420, 196869, 196870, 196871, 2825776, 197121, 197122, 5457507, 5454444, 3878477, 6501974, 197127, 197376, 197377, 6498106, 5454667, 5454700, 5972797, 198414, 5453663];
}

(:extendedCode)
function ray3(frame as Number) as Array<Number> {
    if (frame < 23) {
        if (frame < 11) {
            if (frame < 5) {
                if (frame < 2) {
                    if (frame < 1) {
                        return [-1, 1, 1055778, 5782627, 7378084, 4207693, 3153974, 2628663, 5774640, 8397137, 5774642, 2102563, 260, 4213093, 1575190, 2100511, 1052176, 3681865, 5249586, 5251627, 529972, 1577509, 3158614, 6833791, 2628384, 769, 1580850, 5785451, 5797772, 4212597, 2109262, 2108239, 8993896, 1116177, 5312554, 593955, 3222612, 7950405, 5871774, 2695215, 1646912, 8477017, 2700666, 5329291, 5858724, 4794701, 10061214, 6364479, 3218984, 2695729, 1644066, 1644067, 9005724, 8993381, 6379150, 2170415, 2693928, 10047321, 2699066, 4795211, 1644316, 2179917, 598870, 4268847, 1710112, 10630225, 7480386, 5384251, 6966356, 10630261, 10640494, 6429759, 8550808, 2232601, 3805474, 3284275, 2758948, 4859197, 3809598, 657687, 2763336, 4330025, 3818066, 3806755, 1182236, 10104397, 9600670, 2231839, 3290960, 10102601, 5380922, 10114963, 6436684, 2235181, 8003390, 5386071, 7552112, 1250337, 4401202, 7558299, 8090740, 721933, 9657494, 9644135, 7557520, 4396329, 7556490, 2826547, 2823460, 3346717, 5970214, 10714519, 4408968, 6500929, 7034474, 1775147, 723468, 5458565, 198158, 1248799, 7036808, 1775393, 7024426, 5452627, 4930404, 2830141, 4411206, 198407];
                    }
                    return [-1, 1, 1054754, 5782627, 7378084, 4207693, 3153974, 2628663, 5773616, 8396113, 5774642, 2102563, 260, 4213093, 1576214, 2624799, 1052176, 3681865, 5249586, 4727339, 529964, 1578533, 3158614, 7357063, 2628384, 769, 1580850, 5785451, 5796740, 4211573, 2110278, 1583951, 8993896, 1117201, 4788266, 593947, 3222612, 7949381, 5871774, 2695215, 1122624, 8478041, 2176370, 5329291, 5858716, 4794701, 10061214, 6365503, 3218984, 2695737, 1644074, 1644067, 9004700, 8992357, 6379150, 2170415, 2693928, 10047321, 2700090, 4796235, 2168612, 2179917, 598870, 3745583, 1710112, 10630225, 6956098, 5383227, 6966356, 10630261, 10640494, 6429759, 8550808, 2232601, 3806498, 3807539, 2235692, 4334901, 3809598, 657687, 2763336, 4330025, 3817042, 3807779, 1183260, 10103373, 9600670, 2756127, 3815256, 9578305, 5380922, 10114963, 6436684, 2235181, 7479102, 4861783, 7027824, 1250337, 4401202, 7558299, 8090740, 721933, 9657494, 9644127, 8081808, 4920617, 7556482, 2826547, 2823460, 3346717, 5971238, 10714519, 3884680, 6500929, 7034474, 1775147, 723468, 5982845, 197126, 1248799, 7036800, 1776417, 6500138, 5452627, 4931428, 2830149, 4409158, 198407];
                }
                if (frame < 3) {
                    return [-1, 1, 1054754, 5782627, 7378076, 4207693, 3678262, 2628671, 5249328, 7871825, 6298938, 2103587, 260, 4214117, 2100502, 2624799, 1052184, 4206153, 5249586, 4727347, 529964, 1578533, 3158614, 7357063, 2628384, 769, 1580858, 5785443, 5272452, 4211573, 2111302, 1582927, 8469608, 1117209, 4788258, 592923, 3223636, 7949381, 5870750, 2695215, 1122624, 8478041, 2176370, 4805003, 5858716, 4794701, 10061214, 6365503, 3218984, 2695737, 2169386, 2169379, 9004700, 8992357, 6379150, 2171439, 2693928, 10047321, 2700090, 4796235, 2168612, 2703173, 598870, 3221303, 1711136, 10629193, 6956098, 5905467, 6966356, 10105965, 10640494, 6430783, 8025496, 1708313, 4330794, 4331827, 2235692, 4333877, 3809598, 657679, 2764360, 4330025, 3817042, 3807779, 1183260, 9579085, 9076382, 2756127, 3815256, 9577281, 4856634, 10114963, 6436684, 2235181, 7479102, 4861783, 7027824, 1250337, 4400178, 7557275, 8089716, 721933, 9657494, 9644127, 8081808, 4921641, 7556482, 2827571, 2823460, 3346717, 5446950, 10713495, 3884672, 6500921, 7034482, 1775147, 723476, 5982845, 197126, 1248791, 7036800, 1776417, 6499114, 5452627, 4931428, 2831173, 4932414, 198407];
                }
                if (frame < 4) {
                    return [-1, 1, 529442, 6307939, 7378076, 4207693, 3678270, 2629695, 5248296, 7871825, 6298938, 2627875, 260, 4214117, 2100502, 2624799, 1576472, 4206153, 5249586, 4727347, 528940, 1578533, 2634326, 7357063, 2628384, 769, 1581882, 5785443, 5271428, 4211565, 2636614, 1582919, 8469608, 1117209, 4263970, 592915, 3223636, 7949381, 5870750, 2695215, 1122624, 8478041, 2175346, 4805003, 5857692, 4795725, 10061214, 6365503, 3743272, 2695737, 2169394, 2169379, 9004700, 8467037, 6379142, 2171439, 2693928, 10047321, 3224386, 4796235, 2168612, 2703173, 598870, 2697023, 1711136, 10104905, 6956098, 6428723, 6442060, 10105965, 10115174, 6430783, 8025496, 1709345, 4330794, 5379379, 2236716, 3809581, 3809598, 657679, 2764360, 4330025, 3817042, 3808803, 1183260, 9578053, 9076382, 2756127, 3816280, 9577281, 4856634, 10114963, 6436692, 2235181, 7479094, 4861775, 6503536, 726057, 4400178, 7557267, 8089716, 721933, 9657494, 9644127, 8081808, 4921641, 7556482, 2827579, 2823460, 3346717, 5446950, 10712471, 3883648, 5976633, 7034482, 1775147, 723476, 5982845, 197126, 723479, 7035776, 2300705, 6499106, 5452627, 4931436, 2831173, 4931382, 198407];
                }
                return [-1, 1, 1053730, 6307939, 7377052, 4207693, 3678270, 2629695, 4722984, 7871817, 6298938, 2627875, 260, 4738405, 2100502, 2624799, 1577496, 4207177, 4725298, 4727347, 528940, 1578533, 2634326, 6831751, 2627360, 769, 1581882, 5785443, 5271428, 4211565, 2637638, 1582919, 8469608, 1642521, 4788250, 591891, 3223636, 7949381, 5345438, 2695215, 1121592, 8479065, 2175346, 5329291, 5857692, 4271437, 10061214, 6365503, 3218984, 2696761, 2170418, 2169379, 9004700, 8467037, 6379142, 2171439, 3218216, 9523025, 3224386, 4797259, 2168612, 3225405, 598870, 2172743, 2235424, 10104905, 6956098, 5904435, 6442060, 10105965, 10639462, 6429751, 8025488, 1709345, 4330794, 5379379, 1712428, 3284269, 3809598, 657679, 2764360, 3805729, 3817042, 3808811, 1708572, 9578053, 9076382, 2756127, 3816280, 9577281, 4856634, 10114963, 6436692, 2759469, 7479094, 4337487, 6503536, 726057, 4400178, 7557267, 8089716, 721933, 9656470, 9643103, 8080784, 4921641, 8080762, 2827579, 2823460, 3347741, 4922662, 10712471, 3883648, 5975609, 7033450, 2300459, 1247764, 5982845, 197126, 723479, 7036800, 2300705, 5972770, 5452627, 4931436, 3355461, 5454646, 198407];
            }
            if (frame < 8) {
                if (frame < 6) {
                    return [-1, 1, 1053730, 6307939, 6852764, 4731981, 3678270, 2629695, 4198688, 7871817, 6298938, 2627875, 260, 4738405, 2100502, 3149087, 1577496, 4207185, 4724274, 4727347, 528940, 1578541, 2110030, 6831751, 3151648, 769, 1056570, 5785443, 5271428, 4210541, 3162950, 1582919, 8468584, 2167841, 4789274, 67603, 3224660, 7425085, 5345438, 2695215, 1119536, 9003353, 1650026, 5328259, 5333404, 4271437, 10061206, 6364479, 3218984, 2696769, 2170426, 2169387, 9004708, 8467037, 6378118, 2172471, 3218216, 9523025, 3224386, 5322571, 2692900, 3747645, 598870, 1648463, 2236456, 10104905, 6956098, 5379115, 6965316, 10105965, 10639462, 6429751, 8024464, 1709353, 4330794, 5380403, 1713452, 3283245, 3810622, 657679, 3289672, 3804705, 3292754, 3808811, 1708572, 9578053, 9076382, 2756127, 4340568, 9577281, 4856626, 10113939, 6436692, 2760501, 7479094, 3812175, 6502512, 726057, 4401202, 7556243, 7565428, 721933, 9656470, 9118815, 7556496, 4921641, 8081786, 2827579, 3347748, 3347741, 3874094, 10188183, 3883648, 5975609, 6509162, 2300459, 1248788, 5982845, 197126, 723479, 7036800, 2300713, 5971746, 5452627, 4931428, 3356485, 5977910, 198407];
                }
                if (frame < 7) {
                    return [-1, 1, 1053730, 6832227, 6851740, 4731981, 3155006, 2630719, 3673368, 7871817, 6299962, 2628899, 260, 4738405, 2100502, 3149087, 1577496, 4208209, 4724274, 4726323, 528940, 1578541, 1585742, 6307463, 3151648, 769, 1056570, 6309731, 4747140, 4210541, 3163974, 1581895, 8468584, 2694177, 5313562, 67595, 3224660, 7424061, 5345438, 2695215, 594216, 9004377, 1650026, 5328259, 5332380, 4272461, 10061206, 6364479, 3218984, 2696769, 2170426, 2169387, 9004708, 7942749, 5853830, 2172471, 3219240, 9523025, 3224386, 5323603, 2692900, 3745589, 598870, 1124183, 2236456, 10103881, 6956098, 4853803, 6965316, 10630253, 10639462, 6429751, 8024464, 1710377, 4855082, 5904691, 1713460, 2758957, 3810622, 657679, 3289672, 3804705, 3291730, 3807787, 1708572, 9577029, 8552094, 2231831, 4340568, 9052985, 4855602, 10113939, 6436692, 2760501, 7478070, 3812175, 5978216, 726057, 4401202, 7556243, 7564404, 722957, 9655446, 9118815, 7555472, 4922665, 8081786, 3351867, 3348772, 3347741, 3349806, 10188183, 3883648, 5975609, 6509154, 2301483, 1248788, 5982845, 197126, 723471, 7036800, 2300713, 5970722, 5452627, 4931428, 3356485, 5976886, 198407];
                }
                return [-1, 1, 1052706, 6833251, 6851740, 4731981, 3155014, 3155015, 4198680, 7346505, 5775674, 3153187, 260, 4737373, 2624790, 3150119, 1577496, 4207185, 4724274, 4726323, 528940, 1578541, 2109006, 6833799, 3150624, 769, 1056570, 6309739, 4746108, 3686253, 3685182, 1581895, 8468576, 3219489, 4789274, 67595, 3749972, 7424061, 5345438, 3219503, 593176, 9003353, 1650026, 5330307, 5332380, 4272461, 10061206, 6364471, 2695720, 2697793, 2170426, 2694707, 9003676, 7942749, 5853830, 2172471, 3219248, 9523025, 3224386, 5849939, 2692908, 4268853, 598870, 1123143, 2237480, 10103881, 6956098, 4853795, 6440004, 10104941, 10116198, 5905463, 8024464, 1710377, 4855082, 5381419, 1713460, 2757933, 3810630, 657679, 3290696, 3804705, 3291730, 3807787, 2232860, 9577029, 8551070, 2231839, 4340568, 9052985, 4855602, 10113939, 6436692, 2760501, 7478070, 3287887, 5453928, 726057, 4401210, 7556243, 7564396, 722957, 9655446, 9118815, 7555472, 4922665, 8081778, 3352899, 3348772, 3872037, 2825526, 10187159, 3883648, 5975609, 6508130, 2301491, 1248788, 5981821, 197126, 722447, 7035776, 2300713, 4921122, 5976915, 5456740, 3880773, 5451574, 198415];
            }
            if (frame < 9) {
                return [-1, 1, 1052698, 6833251, 6850716, 4731981, 3155014, 3155015, 4723992, 7346505, 5775674, 3153187, 260, 5261661, 2624790, 3150119, 1578520, 4207185, 4724266, 4726323, 528940, 1579565, 2107974, 6834823, 3674912, 769, 1056562, 6309739, 4746108, 3686253, 3683134, 1581895, 8468576, 3744809, 4266018, 66571, 3749972, 7424061, 5345438, 3219503, 592144, 8478049, 1650026, 5857675, 5332380, 4272469, 10061206, 5839159, 2695728, 3222081, 2170426, 2694707, 9003676, 7942749, 5852798, 2696759, 3219248, 9523025, 3224386, 6375251, 2692908, 4792117, 597846, 1121079, 2237480, 10103881, 6431802, 4328483, 5915716, 10104933, 10116198, 5905463, 8023440, 1710377, 4855082, 5382443, 1189172, 2233637, 3811654, 657679, 3290696, 3804705, 3291722, 3807787, 2233884, 9053765, 8551070, 2231839, 4340568, 8528697, 4855602, 10113939, 5911380, 2761525, 6953782, 2762575, 5452904, 726049, 4401210, 7557267, 7564396, 722957, 9655446, 9117791, 7031184, 4922665, 8081778, 3352899, 3349796, 3873061, 1777982, 10187159, 3358328, 5450297, 6508130, 2302515, 1248788, 5981821, 197126, 198159, 7034744, 2825001, 3872546, 5976915, 5456740, 3880773, 5449518, 198415];
            }
            if (frame < 10) {
                return [-1, 1, 1052698, 7358563, 6326428, 4733013, 3156038, 3156039, 4723992, 7346505, 5775674, 3153187, 260, 5261653, 2625822, 3151143, 1578528, 4731473, 4724266, 4726323, 528940, 2103861, 2106950, 6836871, 3674912, 769, 1056562, 6309739, 4220796, 3686245, 4205366, 1581895, 7944288, 4270121, 3741730, 66571, 3749972, 7424061, 5345438, 3743799, 66824, 8477025, 1650026, 5859723, 5332380, 4272469, 10061206, 5839151, 2172464, 3747393, 2171450, 2694715, 9003676, 7942749, 5852798, 2696759, 3219248, 9522001, 3748674, 6900563, 2692908, 5314357, 597838, 1120039, 2237488, 10103881, 6430778, 4328475, 5915716, 10104933, 10116198, 5905463, 7499160, 1710377, 4856106, 4858147, 1189172, 2232613, 4335942, 657687, 3290688, 3804705, 2766410, 3807787, 2233892, 9053765, 8551070, 1707551, 4864856, 8528697, 4854578, 10112915, 5911380, 2761525, 6953782, 2762575, 4928616, 726049, 3876922, 7032979, 7039084, 722957, 9655438, 9117783, 7030160, 4922665, 7557490, 3352899, 3874084, 3873061, 1253702, 10710423, 3358328, 5450297, 6508130, 2303539, 1248788, 5980797, 197126, 198159, 7034736, 2826025, 2822946, 5976915, 5456740, 3880773, 4923174, 198415];
            }
            return [-1, 1, 1576986, 7358563, 6326428, 4733013, 3156046, 3156039, 4199704, 7346505, 5775674, 3153195, 260, 5783893, 2625822, 3675431, 1578528, 4731465, 4724266, 4202035, 528940, 2103861, 1581630, 6836871, 3674904, 769, 1056562, 5785451, 4220796, 3685221, 4728630, 1581887, 7944288, 4269097, 3218474, 66571, 4274260, 7424061, 5344414, 3742767, 66824, 7950689, 1649002, 5859715, 5331356, 4272469, 10061206, 5840175, 2172464, 3747393, 2695738, 3221059, 9002652, 7942741, 5852798, 2696767, 3220272, 9522001, 3749698, 6900563, 2693932, 4790061, 597838, 593695, 2237488, 10103873, 6430778, 3279899, 5389380, 10104933, 10116198, 5904439, 7498128, 1710377, 4856114, 4858147, 1189172, 2232613, 4336966, 657687, 3291712, 3804705, 2766410, 3807787, 2759204, 9053757, 8551070, 1708575, 4864856, 8004409, 3807026, 10113939, 5911380, 2761533, 6953782, 2238279, 4404328, 726049, 3876922, 7031955, 7039084, 722957, 9655438, 9117783, 7030160, 4922665, 8081770, 3352899, 3874092, 3873061, 727350, 10709399, 3358328, 5450289, 6508130, 2828859, 1248796, 5980797, 197126, 198159, 7034744, 2826025, 2299690, 5976915, 5456740, 4404029, 4922150, 198415];
        }
        if (frame < 17) {
            if (frame < 14) {
                if (frame < 12) {
                    return [-1, 1, 1576986, 7359595, 6325404, 4733013, 3156046, 3680327, 3151128, 7346505, 5775674, 3153195, 260, 5782869, 3150110, 3675431, 2102816, 4731465, 4724266, 4202035, 528940, 2104885, 1580598, 6837895, 3674904, 769, 1580850, 5785451, 4219764, 3685221, 4727606, 1581887, 7420000, 4268073, 2170930, 67595, 4275284, 7424061, 4820126, 3741743, 65792, 7425377, 1648994, 5858691, 5331356, 4272469, 10061206, 5840175, 2171440, 3747401, 3221050, 3222091, 9002652, 7417429, 5852798, 2696767, 3745584, 9521993, 3749698, 7424851, 2694964, 4264741, 597838, 68367, 2761776, 10103873, 6431802, 2231323, 4863036, 10104933, 10116198, 5380143, 6973840, 1710377, 4332850, 4333851, 1189172, 1708325, 4862278, 657679, 3816000, 3280417, 2766410, 3807779, 2759204, 9053757, 8551070, 1184287, 4864856, 8003385, 2759482, 10113931, 5911380, 2761533, 6953782, 2237255, 4403304, 726057, 4401218, 7031947, 7039084, 1247253, 9655438, 9117783, 7030160, 4922665, 8080746, 3877187, 3875116, 3873061, 725294, 10709391, 3358328, 5450289, 6508130, 2829883, 1249820, 5980789, 197126, 197127, 7034744, 2826025, 1252154, 5977939, 5456740, 4403005, 4396838, 198415];
                }
                if (frame < 13) {
                    return [-1, 1, 1576986, 7359595, 6325404, 5258325, 3157070, 3680327, 2626840, 7346497, 5775674, 3153195, 260, 6306125, 3151134, 3676463, 2102816, 5254729, 4724266, 4203059, 528940, 2104893, 1579574, 6837895, 3674904, 769, 1580850, 5784427, 4219764, 3160933, 5251894, 1581887, 7420000, 4267049, 1647674, 67595, 4275284, 7423037, 4819102, 3741743, 65792, 7424353, 1124706, 6382971, 5331356, 3748181, 10061206, 5316911, 2171440, 3747401, 3746362, 3223123, 9001628, 7417429, 5852798, 2697791, 3745584, 8997705, 3749706, 7424851, 3219252, 3740445, 597838, 66311, 2761776, 10103873, 6431802, 658467, 4337724, 10104933, 10115166, 5380143, 6972816, 1710369, 4332850, 4333851, 1714492, 1708325, 4862278, 657679, 3816000, 3280417, 2766402, 3807779, 2759196, 9053757, 8551070, 1184295, 4864856, 7479089, 1711938, 10113931, 5387092, 2762557, 6953774, 2237255, 3879016, 726057, 4400194, 7030923, 7038052, 1247253, 9655438, 8593495, 6505872, 4922673, 8080746, 3877187, 3875116, 3873061, 199966, 10184079, 2833016, 5450289, 6508130, 3354171, 1774108, 5979765, 197126, 197127, 7034744, 2826025, 728906, 5977939, 5456740, 4926269, 4395806, 722703];
                }
                return [-1, 1, 1576986, 7359595, 6324380, 4734037, 3157070, 3680327, 2103592, 6822209, 5251386, 3153195, 260, 6304077, 3151142, 3676463, 2103840, 5255753, 4724266, 4202027, 528940, 2629181, 1054254, 6837895, 3150616, 769, 1580850, 5784419, 4219764, 3159901, 5250862, 1581887, 7420000, 4268073, 1120298, 67603, 4275284, 6898749, 4819102, 4265007, 65792, 6899033, 1124706, 6379891, 4806044, 4272469, 10060182, 4792623, 2171440, 3747401, 3747394, 3223115, 8477340, 7417429, 5851766, 3222079, 3746616, 8997705, 3749706, 6899539, 3220284, 3740445, 597838, 66311, 2762800, 10102849, 6430778, 658459, 3811380, 10104933, 10115166, 5380143, 6972816, 2233633, 4333874, 3809571, 1713460, 1707293, 5386574, 657679, 3816000, 3280417, 2765378, 3807779, 2759204, 9053757, 8550046, 658975, 4863832, 7479089, 1711938, 10113931, 5387092, 2762557, 6953774, 2237247, 3877984, 1250345, 4401218, 7030923, 7038052, 1247253, 9655430, 8593495, 6506896, 4922673, 7555434, 3877187, 3875116, 3873061, 198934, 10184079, 2833016, 5450289, 5983842, 3354171, 1774108, 5455477, 197126, 197127, 7033720, 2826033, 727866, 5978963, 4932452, 4925245, 3348262, 722703];
            }
            if (frame < 15) {
                return [-1, 1, 1576986, 7359587, 6324380, 4734037, 3157070, 4204615, 1580336, 6822209, 5251386, 3154227, 260, 5778757, 3151142, 3677487, 2628128, 5255753, 4724266, 4202027, 528940, 2630205, 1053222, 7361159, 2627360, 769, 1579818, 5784419, 3695476, 3159901, 4726566, 1581887, 7420000, 3743793, 592922, 67603, 4275284, 6898749, 4294814, 4264999, 65792, 6373721, 1124706, 6902131, 4806044, 4273493, 10059158, 4268343, 1646128, 4271689, 3748418, 3222091, 8477340, 7417429, 5327478, 3222079, 4270904, 8997705, 3749706, 6898515, 3220284, 3740445, 597838, 66311, 2762800, 10102849, 6430778, 133139, 3286068, 10104933, 10115166, 4854831, 6972816, 2233633, 4333874, 3286315, 1712436, 1707293, 5386574, 657679, 4339264, 3280417, 2765378, 3807787, 2759204, 9052733, 9074334, 658967, 4863832, 6953777, 1711938, 10112907, 5387092, 2762557, 6952750, 1711935, 3353696, 1250345, 4401218, 7030915, 6512740, 1247253, 9130118, 8593495, 6506896, 4922673, 7030114, 3877187, 3875116, 3873061, 197902, 10184079, 2833016, 5450289, 5984866, 3877435, 1774108, 5455477, 197126, 197127, 6509432, 2826033, 725802, 6503251, 4932452, 4925245, 2299694, 722703];
            }
            if (frame < 16) {
                return [-1, 1, 1576986, 7359587, 5799068, 4734045, 3157062, 4204615, 1057080, 6821185, 5252410, 3154227, 260, 5777733, 3151142, 3677495, 2629152, 5256777, 4724266, 4726315, 528932, 2630205, 1053222, 7361159, 2103072, 769, 1055530, 5784419, 3695476, 3158869, 4726558, 1581887, 7420000, 3744817, 66570, 67603, 4275276, 6898749, 4293790, 4264999, 65792, 5848409, 1123674, 6899051, 4805020, 4273493, 10059150, 3744055, 1646128, 4271689, 4274754, 3746371, 8476316, 7418453, 5326454, 3223111, 4271928, 8997705, 3749706, 6373203, 3221308, 3740445, 597838, 66311, 3287088, 10101825, 5906490, 133139, 3285036, 10104933, 10114142, 4854831, 6448528, 2233633, 4333874, 2763051, 2235700, 1707285, 5386574, 656655, 4338232, 3280409, 2241090, 3807787, 2759212, 9052733, 9073310, 133655, 4863832, 6953777, 1711930, 10112907, 5387092, 2763581, 6952750, 1711927, 3353696, 1250345, 4401226, 7029891, 6512740, 1247253, 9130118, 8593495, 6506896, 5446961, 7029090, 3878219, 3875124, 3873061, 196870, 10183055, 2833016, 5450289, 5984866, 3877427, 1774108, 5455469, 197126, 197127, 6508400, 2827057, 200474, 6504275, 4931428, 5448509, 1251126, 722703];
            }
            return [-1, 1, 1576986, 6834275, 5799068, 4734045, 3157062, 4204615, 529704, 6821185, 5252410, 3154227, 260, 5777733, 3151142, 3678519, 2629160, 5256777, 4198954, 4202027, 528932, 3154493, 527902, 6834815, 1578784, 769, 1579818, 5784419, 3695476, 3159893, 3677990, 1581887, 7420000, 3220537, 65538, 592923, 4799564, 6898741, 4293790, 3740711, 65792, 5848409, 1123674, 6899043, 4805020, 4273485, 10058126, 3219767, 1646128, 4272713, 4273730, 3746371, 8476316, 7417429, 5326454, 3223111, 4270904, 8997705, 3749706, 5847883, 3221308, 2691877, 597838, 66311, 2762808, 10101817, 5907514, 132107, 2759724, 10103909, 10114142, 4854831, 6448528, 2233633, 4335930, 1711387, 2235692, 1707285, 5386574, 656655, 4861496, 3280409, 2241090, 3807787, 2759212, 8528437, 8549022, 132623, 4863832, 6953777, 1709874, 10112907, 5388116, 2763581, 6428462, 1711927, 3353688, 1250345, 4402250, 7029891, 6512740, 1247253, 9130118, 8593495, 6506904, 5446969, 6503778, 3878219, 3875124, 3873061, 196870, 10183047, 2833016, 5450289, 5984866, 4400691, 1774108, 5454445, 197126, 197127, 6509424, 3351345, 199442, 6503251, 4407132, 4923189, 725798, 722703];
        }
        if (frame < 20) {
            if (frame < 18) {
                return [-1, 1, 1576986, 6834267, 5799068, 4735077, 3157062, 4729927, 2320, 6821185, 5253434, 3154227, 260, 5252413, 3150118, 3678519, 2629160, 5256777, 4198954, 4202027, 528932, 3154493, 527902, 6833791, 1053472, 769, 2104106, 5784419, 3694452, 3159893, 3153702, 1581887, 7421024, 3221561, 65538, 592923, 4798540, 6898741, 4293790, 3740711, 65792, 5848409, 1123674, 6899035, 4805020, 3748173, 10058126, 2695479, 1646128, 4797001, 4271682, 4270659, 8476316, 7417429, 5326454, 3223111, 4270904, 8996681, 3748690, 5847883, 3222340, 1644333, 597838, 66311, 2762808, 10101817, 5907522, 131083, 2235428, 10103901, 10114142, 4854831, 6448520, 2757921, 4336962, 658707, 2759980, 1706261, 4862286, 656655, 4860472, 3280409, 2765378, 3807779, 2760244, 8528437, 8549022, 132615, 4862808, 6429489, 1184546, 10111883, 5388116, 2763581, 6428462, 1710903, 2829400, 1250345, 4402250, 7030915, 6512740, 1248277, 9130118, 8068175, 6506904, 5447993, 6503778, 3878219, 3875124, 3872037, 196870, 10183047, 2833016, 5450289, 5459554, 4398643, 1774108, 5454445, 197126, 197127, 6509432, 3351345, 198410, 5978963, 4407132, 4922157, 723734, 722703];
            }
            if (frame < 19) {
                return [-1, 1, 1576986, 6308947, 5799068, 4736101, 3157062, 4729927, 256, 6821185, 5253442, 3154227, 260, 5252413, 3150118, 3679543, 2629160, 5256777, 4198954, 4201003, 528932, 3679805, 526878, 6308471, 1053464, 769, 2629418, 5784419, 3694452, 3159893, 2105126, 1580863, 7421024, 3222593, 65538, 592923, 4797516, 6898741, 4293790, 3740711, 65792, 5847385, 1123674, 6899027, 4805020, 3748173, 10058126, 2171191, 1646128, 4797001, 4794946, 4794947, 8477340, 6893133, 4801142, 3222087, 4270904, 8472393, 3748690, 5322571, 3222340, 596797, 597838, 66311, 2762808, 10102841, 6431810, 131075, 2234404, 10103901, 10114142, 4329511, 6447496, 3283233, 4337986, 131331, 2758956, 1706261, 4862286, 132367, 5383736, 3279385, 2765378, 3807779, 3284532, 8527413, 8549022, 131591, 4862808, 6428457, 1182482, 10111883, 5388116, 3288893, 6428462, 1710903, 2829400, 1774633, 4402250, 6506619, 5988452, 1248277, 9130118, 8068175, 6507928, 5447993, 5978458, 3878219, 4400436, 3872037, 196870, 10183047, 2833016, 5450289, 5459554, 4921899, 2298396, 5454445, 197126, 197127, 6509432, 3351345, 197378, 5977939, 4406108, 4922157, 197382, 722703];
            }
            return [-1, 1, 1576986, 6308947, 5799068, 4735077, 3158086, 4205639, 256, 6821185, 4730178, 3155259, 260, 4728125, 3675430, 3679543, 2629160, 5255753, 4198954, 4202027, 528932, 3679805, 2582, 6309511, 528152, 769, 2628394, 5260131, 3694444, 3159893, 1578790, 1580855, 6896736, 2698305, 65538, 593955, 4796484, 6897717, 4293790, 3216423, 65792, 5847385, 1122650, 6373715, 4279708, 3748173, 10058118, 1644847, 1646128, 4798025, 5318202, 4796995, 8476316, 6893133, 4801142, 3222087, 4270904, 8472393, 3749730, 5322571, 3222340, 594725, 597838, 66311, 2761784, 10101817, 5907522, 131075, 2234404, 9579613, 10114142, 4329511, 6447496, 3282209, 4339018, 131331, 2758948, 1181973, 4862286, 131335, 5382704, 3279385, 2241090, 4332067, 3285564, 8003125, 8550046, 131591, 4863832, 5904169, 1182482, 10111883, 5388116, 3287869, 6428462, 1710903, 2828376, 1774625, 4402250, 6505595, 5988452, 1248277, 8605830, 8068175, 6507928, 4923705, 5453146, 4928851, 4400444, 3872037, 196870, 10182023, 2831984, 5449265, 5458530, 4397611, 2299420, 5454445, 198150, 197127, 6509424, 3351345, 197378, 5977939, 4406108, 4396845, 197382, 722703];
        }
        if (frame < 21) {
            return [-1, 1, 1575954, 6308947, 5798044, 4734045, 3682374, 4204615, 256, 6821185, 4730170, 3155259, 260, 4202813, 3675430, 3156279, 2629160, 5255753, 4198954, 4726315, 528940, 4205117, 2582, 6311567, 527120, 769, 2628394, 5260123, 3170156, 3159893, 528158, 2105143, 6896736, 2698313, 65538, 593955, 4795460, 6897717, 4292766, 2167847, 65792, 5847385, 1122650, 6372691, 4279708, 3747149, 10057094, 1118503, 1647152, 4798033, 5841458, 5323339, 8476316, 6893133, 4801142, 3222087, 4270904, 8472385, 4275050, 5847891, 2698044, 68373, 597838, 66311, 2761784, 10101817, 5907522, 131075, 1709084, 9578589, 10114142, 4329511, 6447504, 3282209, 4865354, 131331, 3283236, 1181973, 4862286, 131335, 5382704, 3279385, 2241082, 4332067, 3285564, 8003125, 8550046, 131591, 4863832, 5379881, 1182482, 10110851, 4864852, 3287869, 6428454, 1186615, 2828376, 1774625, 4402250, 6505595, 5987428, 1248277, 8604798, 8068175, 6507928, 4924729, 5452114, 5455195, 3876156, 4396333, 196870, 10180999, 2831984, 5449265, 4934242, 4397611, 2299420, 5978733, 198158, 197127, 7033712, 3351345, 197378, 5452627, 4407124, 3872549, 197382, 722703];
        }
        if (frame < 22) {
            return [-1, 1, 1051666, 6832211, 5798044, 5258333, 3682374, 4203591, 256, 6821177, 4731194, 3155259, 260, 3678525, 3675438, 3156287, 3153448, 4730441, 4198954, 4726315, 528940, 4205117, 2582, 6313623, 1800, 769, 2628386, 5259099, 3170156, 3159893, 2838, 2105143, 6896736, 2698313, 65538, 593955, 4794428, 6897717, 4292766, 1643559, 65792, 5846361, 1122642, 5848403, 4278676, 3747141, 10057094, 592151, 1647152, 4798041, 6365746, 5325387, 7951004, 6893133, 4800118, 3222087, 4270904, 8472385, 4276090, 5847899, 2698044, 66309, 597838, 66311, 2761784, 9577529, 5907522, 131075, 1708060, 9578589, 10114142, 4329511, 6446480, 3282209, 4866386, 131331, 3283236, 1181973, 4862286, 131335, 5381680, 3280409, 2240058, 4332067, 3286596, 8003125, 8550046, 131591, 4863824, 5379873, 1182482, 10110851, 4864852, 3812149, 6428454, 1186615, 2304088, 2298913, 3877962, 6505595, 5987420, 1248277, 8603774, 8068175, 6507928, 4400441, 4926802, 5981539, 3876156, 4396333, 196870, 10180999, 2831984, 5449265, 4934242, 3873323, 2299420, 5978725, 198158, 197127, 7032688, 3351345, 197378, 5452619, 4407124, 3872549, 197382, 722703];
        }
        return [-1, 1, 1051666, 6832219, 5798044, 4733021, 3681342, 4204615, 256, 6296889, 4206914, 3155259, 260, 3677493, 3676462, 3156287, 2628136, 4205121, 4198954, 4726315, 528940, 4205117, 1550, 6837911, 1792, 769, 2628386, 5259099, 3170156, 3159893, 1806, 2105143, 6896736, 2697289, 65538, 594979, 5317692, 6373429, 4292758, 1642535, 65792, 5847385, 1122642, 5324123, 4278676, 3747141, 10058118, 67863, 2171440, 4798041, 5840426, 5847619, 7950996, 6893133, 4800118, 3222087, 4270904, 8472385, 5323626, 5846867, 2698044, 66309, 597838, 66311, 2760760, 9577529, 5908546, 131075, 1708060, 9578589, 10114142, 4329511, 5922192, 3282209, 5389650, 131331, 2757924, 1181973, 4862286, 131335, 4856360, 3279385, 2240058, 4332075, 3811908, 8003125, 8549022, 131591, 4863824, 5378849, 1182482, 10110851, 4864852, 3811125, 6428454, 1185583, 2304088, 2298913, 3877962, 6505595, 5987420, 1248277, 8603774, 8068175, 6506904, 4402497, 4926794, 6506843, 3876156, 4397357, 196870, 10180991, 2831984, 5449265, 4934242, 3873323, 2299420, 5978725, 198158, 197127, 7032680, 3876657, 197378, 5452627, 4406100, 3348261, 197382, 722703];
    }
    if (frame < 34) {
        if (frame < 28) {
            if (frame < 25) {
                if (frame < 24) {
                    return [-1, 1, 526346, 6832219, 5798044, 4731997, 3681342, 3680335, 256, 6296889, 4207938, 3155259, 260, 3152173, 3676462, 3156287, 2628136, 4205121, 4198954, 4726315, 528940, 3679805, 1550, 7362199, 768, 769, 3152674, 4734811, 3169132, 3159893, 774, 2105143, 6897760, 2172993, 65538, 1119267, 5316668, 6373429, 4291734, 1118239, 65792, 5847385, 1122642, 4800867, 3754388, 3747141, 10058118, 67863, 2171432, 4799073, 5316138, 5844547, 7949972, 6894157, 4799086, 3746375, 4270912, 8472385, 5846882, 5322579, 2698044, 66309, 597838, 66311, 2760760, 9577529, 5385282, 131075, 1708060, 9578589, 10114142, 3805223, 5922192, 3282209, 5389650, 131331, 2232604, 1181973, 4862286, 131335, 4331048, 3279385, 2240058, 4332075, 3811908, 8003125, 8549014, 131591, 5388112, 5378849, 1182482, 10110843, 4340564, 3810101, 6428454, 1185583, 2304080, 2298913, 3877962, 6504571, 5987420, 1248277, 8079486, 8068175, 5982616, 4928849, 4926794, 7031131, 3876156, 4397365, 196870, 9655679, 2831984, 5449265, 4934242, 3873315, 2299428, 5978725, 199190, 197127, 7032680, 3876657, 197378, 5453651, 4406092, 3348261, 197382, 722703];
                }
                return [-1, 1, 526346, 6832219, 5273756, 4731997, 3680318, 3681367, 256, 6296889, 4208962, 3155259, 260, 2626853, 3676462, 2633023, 2628136, 3680833, 4198954, 4725299, 528940, 3679805, 1550, 7363223, 768, 769, 3152674, 4733787, 3169132, 2635605, 774, 2629431, 6897760, 2171961, 65538, 1119267, 5316660, 6373429, 3767446, 592927, 65792, 5848409, 1122642, 4276587, 3753356, 3748165, 10058118, 66831, 2695720, 5323361, 4790826, 5841467, 7949972, 6894157, 4799086, 3746375, 4270912, 7947073, 6894418, 5322571, 2699068, 66309, 597838, 66311, 2760760, 9577529, 5385282, 131075, 1708060, 9578581, 10114134, 3805223, 5396880, 3282209, 5912906, 131331, 2232604, 1181973, 4862286, 131335, 3806752, 3279385, 2240058, 4857387, 4337220, 8003125, 8549014, 131591, 5388112, 4854561, 1182482, 10110843, 4339540, 3809069, 6428454, 1185583, 2304080, 2823201, 3353674, 5980283, 5987428, 1248277, 8079486, 8068175, 5982616, 4930913, 4401482, 7032155, 3876156, 4398389, 196870, 9655679, 2831984, 5449265, 4934242, 3873315, 2299428, 5978725, 199190, 197127, 7032680, 3877689, 197378, 5977939, 4406092, 2823973, 197382, 723727];
            }
            if (frame < 26) {
                return [-1, 1, 525322, 6832219, 5272732, 4731997, 4203574, 4205655, 256, 6296889, 4208978, 2630971, 260, 2626853, 3677486, 2631999, 2629160, 3680833, 4198954, 4725299, 528940, 3678781, 1550, 7887511, 768, 769, 3152674, 4733787, 3169132, 2635605, 774, 2629431, 6373472, 2171961, 65538, 1119267, 5315636, 6373429, 3767446, 591895, 65792, 5323097, 598354, 4274523, 3753364, 3747141, 10057094, 66831, 2693664, 5321305, 4266538, 5840443, 7949972, 6894157, 4799086, 3746375, 4271936, 7947073, 6894418, 4798291, 3223356, 66309, 597838, 66311, 3285048, 9577529, 5385282, 131075, 1183772, 9578581, 10114134, 3805223, 5396872, 3807521, 5912906, 131331, 1182996, 1181973, 4862286, 131335, 3806752, 3279385, 2240058, 4857395, 4337220, 8003125, 8549014, 131591, 5388112, 4854561, 1182482, 10110843, 4339540, 3808045, 6427430, 1185583, 2304080, 2823201, 3353674, 5980275, 5463132, 1248277, 8078462, 8068175, 5982608, 4930905, 4401482, 7556435, 3876164, 4923717, 196870, 9655679, 2307696, 5449265, 4933218, 2824739, 2299428, 5979749, 724502, 197127, 7032680, 3877689, 197378, 5977939, 4406092, 2823973, 197382, 722703];
            }
            if (frame < 27) {
                return [-1, 1, 1026, 6306899, 5272732, 4731997, 4202550, 5255255, 256, 6296889, 3685722, 2630971, 260, 2626853, 3153198, 2631999, 2629168, 4205121, 4198946, 4725299, 528940, 3154485, 518, 7887511, 768, 769, 3676962, 4208467, 3169132, 2634581, 774, 2629423, 6373472, 2171961, 65538, 1643555, 4791348, 6373429, 3767446, 67599, 65792, 5322073, 597330, 4272459, 3753364, 3747133, 10057094, 66823, 2692640, 5843529, 4266538, 5839411, 7948940, 6893133, 4799086, 3746375, 3747656, 7947073, 6894418, 4797267, 3222332, 66309, 597830, 66311, 3285048, 9577529, 5386306, 131075, 1183772, 9054293, 10113110, 3805223, 5396872, 3808553, 5911882, 131331, 657684, 1181973, 4862286, 131335, 3806752, 2755097, 2240058, 4857395, 4337220, 8003125, 8549014, 131591, 5388112, 4854561, 1182482, 9586555, 4339540, 3808045, 6427430, 1185583, 2303056, 2823201, 3353666, 5980275, 5462108, 1248277, 8078454, 8068175, 5458320, 4929873, 4400450, 7555411, 3351876, 5449037, 196870, 9655679, 2307696, 5449257, 4933218, 2300459, 2299428, 5979741, 724510, 197127, 7032672, 4401977, 197378, 5978963, 4406092, 2299685, 197382, 722703];
            }
            return [-1, 1, 2, 5782611, 5272732, 4731997, 4202550, 5779543, 256, 6295865, 3686754, 2630971, 260, 2626853, 3154222, 2631999, 2630192, 4729409, 4198946, 4725299, 528940, 3153461, 518, 7887519, 768, 769, 3676962, 4207443, 3169132, 2634581, 774, 3153711, 5848160, 1647665, 65538, 1643555, 4790316, 6373429, 3767446, 66575, 65792, 4797785, 597330, 4270395, 3752340, 4270397, 10056062, 65799, 3215896, 5841473, 3742250, 5838387, 7948940, 6893133, 4799086, 3746375, 3747664, 7947073, 6894426, 4797267, 3222324, 66309, 597830, 66311, 3286072, 9577529, 5386306, 131075, 1183764, 9054293, 10113110, 3805223, 5921160, 4332841, 5386570, 131331, 132364, 1181973, 4337998, 131335, 3282464, 2755097, 2240058, 4858427, 4337220, 8002093, 8024726, 131591, 5387080, 4854561, 1182482, 9586555, 4338508, 3807013, 6427430, 1185583, 1778768, 3347489, 3353666, 5980275, 5462108, 1248277, 7553142, 7542863, 5458320, 4929865, 3876162, 8079699, 3352900, 5975381, 196870, 9655679, 2307696, 5448233, 4407906, 1776171, 2299428, 5980765, 724510, 197127, 7032672, 4401977, 197378, 6503251, 4405060, 1775397, 197382, 722703];
        }
        if (frame < 31) {
            if (frame < 29) {
                return [-1, 1, 2, 5782611, 5272724, 4207701, 4201518, 6304855, 256, 6295865, 3685722, 2630971, 260, 2102557, 3154230, 2631999, 2629168, 4729409, 4198946, 4726323, 528940, 3154485, 518, 7887519, 768, 769, 3676962, 4208467, 2643812, 2634581, 774, 3153711, 5848160, 1648689, 65538, 1643555, 4266028, 6373429, 3766422, 66567, 65792, 4796761, 597322, 4269371, 3752340, 4270397, 10056062, 65799, 2691608, 5842497, 3217970, 5315115, 7948940, 6367821, 4799086, 3746367, 3747664, 7947073, 6370138, 4271955, 3220276, 66309, 597830, 66311, 3810360, 9052217, 4862018, 131075, 1182740, 9054293, 10113110, 3805223, 5396872, 4859185, 5910866, 131331, 132364, 1181973, 4336974, 131335, 3282464, 2755097, 2240058, 5383755, 4337220, 8002093, 8023702, 131591, 5387080, 4854561, 1182482, 9585531, 4338508, 3282725, 6427430, 1185583, 1778768, 3347489, 3353666, 5979251, 5462108, 1248277, 7553134, 7542863, 5458320, 4929865, 3876162, 7553363, 3352900, 6499661, 196870, 9654647, 2307696, 5448233, 4406882, 1250851, 2299428, 5979741, 724510, 197127, 7033704, 3876665, 197378, 5978963, 4405060, 1775397, 197382, 722703];
            }
            if (frame < 30) {
                return [-1, 1, 2, 5782611, 5271700, 4206677, 4200494, 7355471, 256, 5771577, 3685714, 2630963, 1284, 2101533, 3155254, 2630975, 2629160, 4730433, 4198954, 4727355, 528940, 3678773, 518, 7363231, 768, 769, 3675938, 4208467, 2643812, 2634581, 774, 3153711, 5848160, 1648689, 65538, 2167843, 4266028, 6373429, 3766422, 65543, 65792, 4272473, 597322, 3744051, 3752340, 4269373, 10056062, 65799, 2166296, 5842497, 2169394, 5316131, 7949964, 6367821, 4274798, 3745343, 3222352, 7947073, 6371162, 4271955, 3743532, 66309, 597830, 66311, 3810360, 9052209, 4862018, 131075, 1182740, 9054293, 10114134, 3805215, 5396872, 5384505, 5909842, 131331, 131332, 1181973, 4336974, 131335, 3282464, 2755097, 2239026, 5385811, 4861508, 7477805, 8023702, 131591, 4861768, 4854561, 658194, 10109811, 3814220, 3282725, 5903142, 1185583, 1778768, 3347489, 3354690, 5454955, 5462108, 1248277, 7028846, 7542863, 5983632, 5454153, 3876154, 7551315, 3352900, 6500685, 196870, 9654647, 2307696, 5448233, 4406874, 725531, 2299428, 5979741, 725534, 197127, 7559016, 3352377, 197378, 5979987, 4928324, 1250085, 197382, 722703];
            }
            return [-1, 1, 2, 5781587, 5271700, 3682389, 4200494, 7880783, 256, 5771577, 3684690, 2631987, 1292, 1577245, 2631990, 2630983, 2629160, 5254721, 4198954, 5252675, 528940, 3679797, 518, 7363231, 768, 769, 3675938, 4208467, 2643812, 2634581, 774, 3153711, 5848160, 1649713, 65538, 2167843, 3740708, 6373429, 3766422, 65543, 65792, 4271449, 597322, 3743027, 3228052, 4269365, 10057086, 65799, 1642000, 5842505, 1645106, 4791843, 7949964, 6367821, 4273774, 3221055, 3222352, 7947073, 6371162, 4270931, 3741484, 66309, 597830, 66311, 3811384, 9052209, 4863050, 131075, 1182740, 9054293, 10114134, 3805215, 5396872, 5909825, 5909842, 131331, 131332, 1181973, 3811662, 131335, 2758176, 2755097, 2239026, 5912163, 4861508, 7477805, 8023702, 131591, 4861768, 4854561, 658194, 10109811, 3814220, 3282717, 5903142, 1185575, 1777736, 3347489, 3354690, 5453931, 5462108, 1248277, 7027822, 7542855, 5983632, 5978441, 3875130, 7024979, 2828604, 7025989, 196870, 9129335, 2307696, 5449257, 4405850, 724499, 2299428, 5979741, 1249830, 197127, 8084336, 3351353, 197378, 5979979, 4927300, 725797, 197382, 722703];
        }
        if (frame < 32) {
            return [-1, 1, 2, 5780563, 5271700, 3683413, 3675174, 7879759, 256, 5771577, 4207946, 2630963, 1292, 1577245, 2631990, 2630975, 2629160, 5255745, 4723242, 5253707, 528940, 3679797, 518, 7364255, 768, 769, 4201250, 4208467, 2643812, 2634581, 774, 3153711, 5848160, 2171953, 65538, 2167843, 3740708, 6373429, 3766422, 65543, 65792, 4271449, 597322, 3743027, 3228044, 4268341, 10056062, 65799, 1116688, 6368841, 1119794, 4790819, 7949964, 6367821, 4798062, 3745343, 3222352, 7946041, 5848922, 3746635, 3741476, 66309, 597830, 66311, 3810360, 9052209, 4338762, 131075, 1182740, 9054293, 9589846, 3280927, 5396872, 5908793, 4863322, 131331, 131332, 1181973, 3811662, 131335, 2232864, 2755097, 2239026, 6435419, 4861508, 7477805, 8022670, 131591, 4861760, 4854561, 657170, 9585523, 3814220, 2758429, 5903142, 1185575, 1777736, 3347489, 3354682, 5453931, 5462108, 1248277, 7027822, 7542855, 5459344, 5978449, 3875130, 6501715, 3352892, 7027013, 196870, 9129335, 2307696, 5449265, 4406874, 199187, 2299428, 5978709, 1249830, 197127, 8085360, 2827065, 197378, 5978955, 4926268, 724765, 197382, 722703];
        }
        if (frame < 33) {
            return [-1, 1, 2, 5255251, 5270676, 3684437, 3675174, 7355471, 256, 5771577, 4731202, 3155251, 1292, 1577245, 2630974, 3155263, 2629160, 5255745, 4723242, 5254739, 528940, 4204093, 518, 6839967, 768, 769, 4201250, 4208467, 2643812, 2634581, 774, 3153711, 5848160, 2169897, 65538, 2692131, 3740708, 6373429, 3766422, 65543, 65792, 3747161, 597322, 4266291, 3228044, 4267317, 10055038, 65799, 592392, 6894161, 1119786, 4266531, 7949964, 6367813, 4798062, 3745343, 3747672, 7946041, 5327714, 3746635, 3741476, 66309, 597830, 66311, 3810360, 9052209, 4339786, 131075, 1182740, 9054293, 9589846, 3279903, 5396872, 6432057, 3817826, 131331, 131332, 1181973, 3811662, 131335, 1708576, 2755097, 1714738, 6435411, 4860476, 7477805, 7498382, 131591, 4861760, 4330273, 657170, 9585523, 3814220, 2233117, 5903142, 1185575, 1777736, 3871777, 3354682, 5978219, 5461076, 1248277, 7027822, 7542855, 5458320, 5453137, 3875130, 5453139, 3352892, 7028045, 196870, 9129335, 2307696, 5449265, 4407906, 198155, 2299428, 5978709, 1249830, 197127, 8609640, 2826041, 197378, 5454667, 4926268, 724757, 197382, 722703];
        }
        return [-1, 1, 2, 5254219, 4745356, 3685469, 3674150, 7354447, 256, 5771577, 4730178, 3155243, 2316, 1577245, 2630974, 3155263, 2629160, 5256769, 4723242, 5255771, 528940, 4205117, 518, 6839967, 768, 769, 4201258, 4208467, 2643812, 2634581, 774, 3152679, 5849184, 2692129, 65538, 2693155, 3740708, 6373421, 3242134, 65543, 65792, 3747161, 597322, 4266291, 3228044, 4266293, 9530742, 65799, 67080, 7943761, 594466, 3741219, 7948940, 6367813, 4798062, 3745343, 3747672, 7946041, 4282210, 3746635, 3217188, 66309, 597830, 66311, 3809328, 9052217, 3815506, 131075, 1181716, 9054293, 9588814, 3279903, 4871560, 6431025, 3295586, 131331, 131332, 1181973, 3811654, 131335, 1184288, 2755097, 1714738, 6959691, 4859452, 7477805, 7498382, 131591, 4861760, 4330273, 657170, 9584499, 4338500, 1708829, 5903142, 1185575, 1777736, 3871785, 3353658, 5978219, 5461076, 1248277, 7027822, 7542855, 4933008, 5453137, 3876154, 4929875, 3353916, 6504781, 196870, 9128311, 2307696, 5449265, 4408938, 197123, 2299428, 5978709, 1775142, 197127, 8610664, 2826041, 197378, 5454675, 4400956, 199445, 197382, 722703];
    }
    if (frame < 40) {
        if (frame < 37) {
            if (frame < 35) {
                return [-1, 1, 2, 4729931, 4745356, 3684437, 3149862, 6829143, 256, 5771577, 4730178, 3154219, 526612, 1577245, 2630974, 3155263, 2629160, 5256769, 4723242, 5255771, 528940, 3679805, 518, 6838943, 768, 769, 4727594, 4207443, 2643812, 2634581, 774, 3152687, 5849184, 2691105, 65538, 2692131, 3216420, 6373421, 3242134, 65543, 65792, 3747153, 597322, 4267307, 3752332, 4266285, 9530742, 65799, 66048, 7421521, 593434, 2692651, 7948940, 6367813, 4799086, 4269631, 4798288, 7946041, 4280162, 3746635, 3217180, 66309, 597830, 66311, 3809328, 9052209, 3815498, 131075, 1181716, 9054293, 9588822, 3279903, 5395848, 6431025, 3293538, 131331, 131332, 1181973, 3811654, 131335, 1184288, 2755097, 1714738, 7485003, 5382708, 7477805, 7498382, 131591, 4861760, 4330273, 657170, 9584499, 3814220, 1708829, 5903142, 1184551, 1777736, 3872809, 3353658, 5978219, 5461076, 1248277, 7027814, 7542855, 4933008, 5453137, 3876154, 4406611, 3354948, 5981517, 196870, 9128311, 2307696, 5449265, 4408938, 197123, 2300452, 5978709, 1775142, 197127, 9135976, 2826033, 197378, 5453643, 4400956, 198413, 197382, 722703];
            }
            if (frame < 36) {
                return [-1, 1, 2, 4729939, 4745356, 4208725, 3150886, 6303831, 256, 5771577, 4730186, 3153195, 526612, 1052957, 2630974, 3155263, 2629160, 4731457, 4723242, 5781091, 528940, 3679805, 518, 6838943, 768, 769, 5778226, 4731723, 2642788, 2634581, 774, 3152687, 5849184, 3215385, 65538, 2692131, 3216420, 6373421, 3242134, 65543, 65792, 3748177, 597322, 3743019, 3751308, 4266285, 9529718, 65799, 66048, 6899281, 68106, 2168363, 7948932, 6367813, 4799086, 4270655, 5323600, 7421753, 4279130, 3222347, 3217180, 66309, 597830, 66311, 3809328, 9052209, 3814474, 131075, 657428, 9054293, 9588822, 3279903, 5395848, 5906737, 3292506, 131331, 131332, 1181973, 3287366, 131335, 1184288, 2755097, 1714738, 8010315, 5382708, 7477805, 7498382, 131591, 4861760, 4330273, 657170, 9584499, 3814220, 1183517, 5903142, 1184551, 1777736, 3872801, 3352626, 5978219, 5461076, 1248277, 7027814, 7542855, 5457296, 5453145, 3876154, 4406611, 3880268, 5981525, 196870, 9128311, 2306672, 5449265, 4934250, 197123, 2300452, 5978709, 1775142, 197127, 9137000, 2827057, 197378, 5453643, 4399924, 198413, 197382, 722703];
            }
            return [-1, 1, 2, 4205651, 4745356, 4207693, 3150878, 5778519, 256, 5771577, 4205898, 3152171, 527636, 1052957, 2630974, 3155263, 2629160, 4731457, 4723242, 5782115, 528940, 3154493, 518, 6838943, 768, 769, 6304570, 4731723, 2642788, 2109269, 774, 3152687, 5849184, 3215385, 65538, 2692131, 2692124, 6373421, 3242134, 65543, 65792, 3748177, 597322, 3743019, 3751308, 4266285, 9529718, 65799, 66048, 6378065, 66050, 1120819, 7948932, 6367813, 4799086, 4270655, 6373192, 7421753, 4278106, 3222347, 2692892, 66309, 597830, 66311, 3810352, 9052209, 3814474, 131075, 657428, 9054293, 9588822, 3279903, 5395848, 5906745, 3290458, 131331, 131332, 1181973, 3287366, 131335, 660000, 2755097, 1714738, 8535619, 5381684, 7477805, 7498382, 131591, 4861760, 4330273, 657170, 9584499, 3815244, 659229, 5903142, 1184551, 1777736, 4397089, 3351602, 5978219, 5461076, 1248277, 7027814, 7542863, 5458320, 5453145, 3876154, 4407635, 3881300, 5458261, 196870, 9128311, 2306672, 5449257, 4935282, 197123, 2300452, 5978709, 2299430, 197127, 9138024, 2827057, 197378, 5452619, 4399924, 197381, 197382, 722703];
        }
        if (frame < 38) {
            return [-1, 1, 2, 4205643, 4745356, 3683405, 2625566, 5253207, 256, 5771577, 4205898, 3152163, 527636, 1051933, 2630974, 3155263, 2629160, 4730433, 4723242, 6306395, 528940, 3154493, 518, 6838943, 768, 769, 6829882, 4731723, 2642788, 2634581, 774, 3152687, 5848160, 2691097, 65538, 3216419, 2692132, 6373421, 3241110, 65543, 65792, 3747153, 597322, 3743019, 3751308, 4266285, 9529718, 65799, 66048, 5852753, 66050, 595499, 7948932, 5843525, 4799094, 3745343, 5849928, 7421753, 4276058, 3222347, 2167580, 66309, 597830, 66311, 3810352, 9052209, 3814474, 131075, 1181716, 9054293, 9588822, 3279903, 5395848, 5382457, 3290458, 131331, 131332, 1181973, 3288390, 131335, 659992, 2755097, 1714738, 8013387, 5381684, 7477805, 7498382, 131591, 4861760, 4330273, 657170, 9584499, 3815244, 658197, 5903142, 660263, 1253448, 4397097, 3351602, 5978219, 5460052, 1248277, 7027814, 7542855, 5458320, 4929881, 3876154, 4407635, 3881300, 4932949, 196870, 9128303, 2306672, 5449265, 5459570, 197123, 2300452, 5979733, 2299430, 197127, 9138024, 2827057, 197378, 4928331, 4398900, 197381, 197382, 722703];
        }
        if (frame < 39) {
            return [-1, 1, 2, 4205643, 4745356, 3682381, 2625566, 4727895, 256, 5771577, 4204874, 3152163, 527644, 1051933, 2630974, 3155263, 2629160, 4206153, 4723242, 6305371, 528940, 2630205, 518, 7363231, 768, 769, 7355194, 4731723, 2642788, 2634581, 774, 3152679, 5323872, 2166801, 65538, 3740707, 2167844, 6373421, 3241102, 65543, 65792, 3222857, 597322, 3741995, 3751308, 3741997, 9005430, 65799, 66048, 4803161, 66050, 594467, 7948932, 5843525, 4799094, 3745343, 5849928, 7421753, 4275034, 3746635, 2167580, 66309, 597830, 66311, 3810352, 9052209, 3814474, 131075, 1181716, 9054293, 9588822, 3279903, 5395840, 5382457, 3290458, 131331, 131332, 1181973, 3288390, 131335, 658968, 2755097, 1713714, 8015435, 5381676, 7477805, 7499406, 131591, 4861760, 4330273, 657170, 9584499, 3815244, 133909, 5903142, 660263, 1253440, 4397097, 3350570, 5454955, 5460052, 1248277, 7027814, 7542855, 4934032, 4407649, 3876154, 4931931, 3881308, 4931925, 196870, 9128303, 2306664, 5449265, 5460602, 197123, 2300452, 5979733, 2298406, 197127, 9137000, 2827057, 197378, 4403019, 4398900, 197381, 197382, 722703];
        }
        return [-1, 1, 2, 4205643, 5269644, 3682381, 2101278, 4202575, 256, 5771569, 4204874, 3151139, 1051932, 527637, 3155262, 3155263, 2629160, 4205129, 4723242, 6829651, 528940, 2629181, 518, 7363231, 768, 769, 7356226, 4731723, 2118500, 2634581, 774, 3676967, 5323872, 2166801, 65538, 3740707, 2167844, 6373421, 3240078, 65543, 65792, 3222857, 597322, 3741987, 3751308, 3741997, 9005422, 65799, 66048, 3753561, 66050, 69155, 7424644, 5843525, 4799094, 3744311, 5850952, 7421753, 4272986, 3746627, 1643292, 66309, 597830, 66311, 3810352, 9052209, 4338762, 131075, 1181716, 9054293, 9588822, 3279911, 5394816, 4858169, 3290466, 131331, 131332, 1181965, 3288390, 131335, 658960, 2755097, 1713714, 7492179, 5381676, 6953517, 7499406, 131591, 4861752, 4330273, 657170, 9584499, 3814220, 132877, 5903142, 660263, 1253440, 4398121, 3349546, 5454955, 5460052, 1248285, 7027814, 7542855, 4933008, 3884385, 3876154, 4931931, 3881308, 4407637, 196870, 9128303, 2306664, 5450289, 5460602, 197123, 2300452, 6504021, 2822694, 197127, 9137000, 3352369, 197378, 4403019, 4397876, 197381, 197382, 722703];
    }
    if (frame < 43) {
        if (frame < 41) {
            return [-1, 1, 2, 4205643, 4745348, 3681357, 1576990, 4204631, 256, 5771569, 4204874, 3151139, 1052956, 527637, 3155262, 3155263, 2629160, 4205129, 4723242, 6830675, 528940, 2629181, 518, 7363231, 768, 769, 7881538, 4207435, 2118500, 2634581, 774, 3676975, 5323880, 1641489, 65538, 3740707, 2167844, 5849133, 3241102, 65543, 65792, 3222857, 597322, 3740963, 3751308, 3741989, 9005422, 65799, 66048, 3752537, 66050, 68115, 7947908, 5319237, 4799102, 3745343, 5849928, 7421753, 4272978, 3223371, 1117980, 66309, 597830, 66311, 3810352, 9052209, 3814474, 131075, 1181716, 9054293, 9588822, 3279911, 4870528, 4335929, 3289434, 131331, 131332, 1181973, 3288390, 131335, 657936, 2755097, 1713714, 7492179, 5381668, 6952493, 7498382, 131591, 4862784, 4330273, 657170, 9584499, 3814220, 132877, 5903142, 660263, 1252416, 4398121, 3872810, 5453931, 5460052, 1248277, 7027814, 7542855, 4934032, 3885409, 3876154, 5456219, 3355988, 3883357, 196870, 9127279, 2306664, 5450289, 5461634, 197123, 2300452, 6504021, 2822694, 197127, 9137000, 3352369, 197378, 4403019, 4397868, 197381, 197382, 722703];
        }
        if (frame < 42) {
            return [-1, 1, 2, 4205643, 4744324, 3681357, 1576990, 4730967, 256, 5771569, 4204874, 3151139, 1052956, 527637, 3155262, 3154239, 2629160, 3680833, 5247530, 6831707, 528940, 2630205, 518, 6837919, 768, 769, 8406858, 4207435, 2118500, 2110293, 774, 3676975, 5324904, 591889, 65538, 3740707, 1642532, 5849133, 3241110, 65543, 65792, 3747145, 597322, 3740963, 3752332, 3740965, 9005422, 65799, 66048, 3227225, 66050, 67083, 7947908, 5319237, 4799102, 4270655, 5847880, 7421753, 4271954, 3224395, 1117980, 66309, 597830, 66311, 3285040, 9052209, 3814474, 131075, 1181716, 8530005, 9588822, 3279911, 4870536, 3812665, 3287378, 131331, 131332, 1181973, 3287366, 131335, 133640, 2755097, 1713714, 7492171, 4856356, 6952493, 7498382, 131591, 4862784, 4330273, 657170, 9584491, 3814212, 132869, 5903142, 660263, 1252416, 3874857, 3872810, 5453931, 5460052, 1248277, 7027814, 7542855, 4934032, 3886433, 3876146, 5456211, 3353924, 3359069, 196870, 9127279, 2306664, 5450289, 5462666, 197123, 2300452, 6505045, 2823718, 197127, 9137000, 2828081, 197378, 3877707, 4397868, 197381, 197382, 722703];
        }
        return [-1, 1, 2, 4204619, 4744324, 3680325, 1052702, 4733023, 256, 5771569, 4204874, 2626843, 1052956, 1051925, 3155262, 3154239, 2629160, 3681857, 5247530, 6308443, 528940, 2630205, 518, 6837919, 768, 769, 8932170, 4207435, 2118500, 2110293, 774, 3676975, 4800616, 66569, 65538, 4266019, 1118244, 5848109, 3241110, 65543, 65792, 3747145, 597322, 4265251, 3228044, 3740965, 9005422, 65799, 66048, 2701913, 66050, 66051, 7947908, 5318213, 4799102, 4271687, 5321544, 7421753, 4271954, 3224395, 593684, 66309, 597830, 66311, 3284008, 9053241, 3814474, 131075, 1181716, 8530005, 9588814, 3279911, 4870536, 3289401, 3286354, 131331, 131332, 1181973, 3287358, 131335, 132616, 2755097, 1713714, 6966859, 4856348, 6952493, 7497358, 131591, 4862784, 4330273, 657162, 9583467, 3814212, 131845, 5903142, 660263, 1252416, 3874865, 3872810, 5453931, 5460052, 1248277, 7027814, 7542855, 4934032, 4411745, 3875122, 5457235, 3351868, 2834781, 196870, 9127279, 2830952, 4926001, 5463690, 197123, 2300452, 6505053, 3348006, 197127, 9137000, 2828081, 197378, 3877707, 4397868, 197381, 197382, 722703];
    }
    if (frame < 44) {
        return [-1, 1, 2, 4205643, 4744324, 3680325, 1052702, 4734039, 256, 5771569, 4205898, 2626843, 1577244, 527637, 3155262, 3154231, 2628136, 3681857, 5247530, 6832723, 528940, 2630205, 518, 6314655, 768, 769, 8407882, 4206411, 2118500, 2634581, 774, 3676975, 4800616, 66569, 65538, 4266027, 1118244, 5848109, 3241110, 65543, 65792, 3747145, 597322, 3740963, 3752332, 3740965, 9529710, 65799, 66048, 2702937, 66050, 66051, 7422588, 5318213, 4799102, 3746367, 5320512, 7421753, 4271954, 3224395, 592660, 66309, 597830, 66311, 3285040, 9052209, 3814474, 131075, 1181716, 8530005, 9588814, 3279911, 4871560, 3288377, 3810642, 131331, 131332, 1181973, 3287358, 131335, 132616, 2755097, 1713714, 6967883, 4332068, 6952485, 7497358, 131591, 4862784, 4330265, 657162, 9583467, 3814212, 131845, 5903142, 660263, 1252416, 3875889, 3871786, 5453923, 5460052, 1248277, 7027814, 7542855, 4934032, 3885401, 3876146, 5455187, 3351876, 2834781, 196870, 9127279, 2306664, 4926001, 5463690, 197123, 2300452, 6505053, 3348006, 197127, 9137000, 2828081, 197378, 3877707, 4397868, 197381, 197382, 722703];
    }
    if (frame < 45) {
        return [-1, 1, 2, 4206667, 4743300, 3680325, 1052702, 4734039, 256, 5771569, 4206930, 2625819, 1577244, 527637, 2629950, 3153207, 2628136, 3681857, 5247530, 6831699, 528940, 2630205, 518, 6314655, 768, 769, 7882570, 4206411, 2118500, 2634581, 774, 3676975, 5324904, 65545, 65538, 3741739, 1118244, 5848109, 3241110, 65543, 65792, 3747137, 597322, 3740963, 3751308, 3216677, 9529710, 65799, 66048, 2702937, 66050, 66051, 7422588, 5318213, 4799102, 3221055, 4795192, 7421753, 4271954, 3223363, 592660, 66309, 597830, 66311, 3810352, 9052209, 3814474, 131075, 1181716, 8528981, 9588814, 3279911, 4871560, 2764089, 3810642, 131331, 131332, 1181973, 3287366, 131335, 131584, 2755097, 1713714, 6967891, 3282468, 6952485, 7497358, 131591, 4862784, 3805977, 657162, 9059179, 3814212, 131845, 5903142, 1184551, 1252416, 3875897, 3871786, 5453923, 4935764, 1248277, 7026790, 7542855, 4934032, 3360089, 3876146, 4928851, 3351884, 2834781, 196870, 9128303, 2305640, 4926001, 5987978, 197123, 1776164, 6506077, 3348006, 197127, 9138024, 2828081, 197378, 3877707, 4397868, 197381, 197382, 722703];
    }
    return [-1, 1, 2, 4731979, 4743300, 4204613, 528414, 4735063, 256, 5771569, 4206930, 2101531, 1577244, 527637, 2629942, 3153207, 2628136, 3681865, 5247530, 6830675, 528940, 2630205, 518, 6315679, 768, 769, 7358282, 4206411, 2118492, 2634581, 774, 4201255, 5323880, 65537, 65538, 3741739, 1118244, 5848109, 3242134, 65543, 65792, 3222849, 597322, 3216675, 3751308, 3216677, 9529718, 65799, 66048, 3228249, 66050, 66051, 7421564, 5318213, 4799102, 3220023, 4268848, 7421753, 4796234, 3222331, 68364, 66309, 597830, 66311, 3810360, 9052209, 3814482, 131075, 657428, 8528981, 9588814, 3279911, 5396864, 2763065, 3810642, 131331, 131332, 1181973, 3811654, 131335, 131584, 2755097, 1713714, 6444627, 2758180, 6952485, 7497358, 131591, 4861760, 3804953, 657162, 9059179, 3814212, 131845, 5903142, 1184551, 1252416, 3876921, 3871778, 5453923, 4935764, 1248277, 7026782, 7542855, 4934032, 3359065, 3876154, 4402523, 3876180, 2833757, 196870, 9128303, 2305640, 4926001, 5986954, 197123, 1776164, 6506077, 3348006, 197127, 9138024, 2828081, 197378, 3878731, 4397868, 197381, 197382, 722703];
}

(:extendedCode)
function ray4(frame as Number) as Array<Number> {
    if (frame < 23) {
        if (frame < 11) {
            if (frame < 5) {
                if (frame < 2) {
                    if (frame < 1) {
                        return [-1, 1, 2, 1050627, 4, 1575941, 6, 7, 525568, 525569, 4727042, 525571, 260, 4202757, 2626822, 1050887, 512, 513, 3677698, 3152387, 2101764, 1576453, 2627078, 1576455, 526080, 769, 770, 771, 1575684, 2102021, 526086, 775, 65536, 65537, 590850, 65539, 2166788, 2692101, 65542, 590855, 65792, 65793, 1641730, 3216643, 1641732, 65797, 3216646, 4793607, 66048, 66049, 66050, 591363, 1116676, 66053, 1641990, 1116679, 591616, 2167553, 3743490, 591619, 591620, 591621, 1116934, 66311, 1707008, 2756609, 131074, 1181699, 131076, 131077, 656390, 656391, 4859136, 131329, 5384450, 656643, 1181956, 4333829, 1707270, 1707271, 131584, 656897, 131586, 1182211, 131588, 656901, 131590, 131591, 1182464, 1182465, 1707778, 131843, 2233092, 5384965, 131846, 3283719, 3348480, 196609, 196610, 196611, 721924, 1772549, 2297862, 2823175, 2823424, 196865, 2298114, 1247491, 1772804, 3347717, 196870, 196871, 197120, 722433, 1773058, 3348995, 2823684, 197125, 3347974, 1773063, 2298624, 197377, 197378, 3349251, 197380, 2823941, 197382, 2298631];
                    }
                    return [-1, 1, 2, 1050627, 4, 2626565, 6, 7, 525568, 525569, 4202754, 525571, 260, 4202757, 2101510, 1050887, 512, 513, 3677698, 3152387, 2101764, 1576453, 2627078, 1576455, 1051392, 769, 770, 771, 1051396, 2100997, 1576710, 775, 65536, 65537, 590850, 65539, 2166788, 2692101, 65542, 590855, 65792, 65793, 2167042, 3216643, 1641732, 65797, 2692358, 4793607, 66048, 66049, 66050, 1116675, 1116676, 66053, 1641990, 1116679, 591616, 2167553, 3218178, 591619, 591620, 591621, 1116934, 66311, 1707008, 2756609, 131074, 1181699, 131076, 131077, 656390, 656391, 4859136, 131329, 4858114, 656643, 1181956, 4333829, 1707270, 1707271, 131584, 656897, 131586, 1182211, 131588, 656901, 131590, 131591, 1707776, 1182465, 1707778, 131843, 3283716, 4859653, 131846, 2758407, 3348480, 196609, 196610, 196611, 721924, 1772549, 2297862, 2297863, 2823424, 196865, 2823426, 1247491, 1247492, 2823429, 196870, 196871, 197120, 722433, 1773058, 3348995, 2823684, 197125, 2823686, 2298375, 2823936, 197377, 197378, 3349251, 197380, 2823941, 197382, 2298631];
                }
                if (frame < 3) {
                    return [-1, 1, 525314, 1050627, 4, 3151877, 6, 7, 525568, 525569, 3677442, 525571, 260, 4728069, 1576198, 1050887, 512, 513, 4203010, 3152387, 2101764, 1576453, 2627078, 1576455, 1051392, 769, 770, 771, 1051396, 1576709, 2102022, 775, 65536, 65537, 590850, 65539, 2166788, 2691077, 65542, 590855, 65792, 65793, 2692354, 3216643, 1640708, 591109, 2692358, 5318919, 66048, 66049, 66050, 1116675, 1116676, 66053, 1641990, 1116679, 591616, 2167553, 2691842, 591619, 591620, 1115909, 1116934, 66311, 1707008, 2232321, 131074, 1181699, 131076, 131077, 656390, 656391, 4859136, 131329, 3808514, 656643, 1181956, 4332805, 1707270, 1707271, 131584, 656897, 131586, 1182211, 131588, 656901, 131590, 131591, 1707776, 1182465, 1707778, 131843, 4334340, 4859653, 131846, 2233095, 3348480, 196609, 196610, 196611, 721924, 1772549, 2822150, 2297863, 3348736, 196865, 3348738, 1247491, 1247492, 2823429, 196870, 196871, 197120, 722433, 2298370, 3874307, 2823684, 197125, 2823686, 2298375, 2823936, 197377, 197378, 3349251, 197380, 2823941, 197382, 1773319];
                }
                if (frame < 4) {
                    return [-1, 1, 525314, 1575939, 4, 4202501, 6, 7, 525568, 525569, 3677442, 525571, 260, 4728069, 1050886, 1050887, 512, 513, 4203010, 3676675, 2100740, 1576453, 2627078, 1576455, 1051392, 769, 770, 771, 526084, 1576709, 3152646, 775, 65536, 65537, 590850, 65539, 2166788, 2166789, 65542, 590855, 65792, 65793, 3217666, 3216643, 1640708, 591109, 2692358, 5844239, 66048, 66049, 66050, 1116675, 1640964, 66053, 1641990, 1116679, 591616, 2167553, 1642242, 591619, 591620, 1116933, 1116934, 66311, 1707008, 2232321, 131074, 1181699, 131076, 131077, 656390, 656391, 4859136, 131329, 3283202, 656643, 1707268, 3808517, 1707270, 1707271, 131584, 656897, 131586, 1182211, 131588, 656901, 131590, 131591, 1707776, 1182465, 1707778, 131843, 5383940, 4334341, 131846, 1707783, 3872768, 196609, 196610, 196611, 721924, 1772549, 2823174, 1772551, 3348736, 196865, 3873026, 1247491, 1247492, 2823429, 196870, 196871, 197120, 722433, 2298370, 3874307, 2823684, 197125, 2823686, 2298375, 3349248, 197377, 197378, 3873539, 197380, 3348229, 197382, 1248007];
                }
                return [-1, 1, 525314, 1575939, 4, 4202501, 6, 7, 1576192, 525569, 3152130, 525571, 260, 4727045, 1050886, 1050887, 512, 513, 4727298, 3677699, 1576452, 1576453, 2627078, 2101767, 1051392, 769, 770, 771, 526084, 1051397, 2102022, 775, 65536, 65537, 1116162, 65539, 2166788, 2692101, 65542, 590855, 65792, 65793, 4268290, 2692355, 1641732, 591109, 2691334, 5318919, 66048, 66049, 66050, 1116675, 1116676, 66053, 1641990, 1116679, 591616, 2167553, 1642242, 591619, 591620, 1116933, 1116934, 66311, 1707008, 2757633, 131074, 1707011, 131076, 131077, 656390, 1181703, 4333824, 131329, 2757890, 656643, 1181956, 3808517, 1707270, 1707271, 131584, 656897, 131586, 1182211, 131588, 656901, 131590, 131591, 1707776, 1182465, 1707778, 131843, 4334340, 3808005, 131846, 1707783, 3873792, 196609, 196610, 196611, 721924, 1772549, 2297862, 1772551, 3348736, 196865, 3348738, 1247491, 722180, 2298117, 196870, 196871, 197120, 1247745, 1773058, 3874307, 2823684, 197125, 2823686, 2298375, 3874560, 197377, 197378, 3349251, 722692, 2823941, 197382, 1248007];
            }
            if (frame < 8) {
                if (frame < 6) {
                    return [-1, 1, 525314, 1575939, 4, 4727813, 6, 7, 2101504, 525569, 2626818, 525571, 260, 4202757, 1050886, 1050887, 512, 513, 4728322, 3677699, 1576452, 1576453, 2627078, 2627079, 1051392, 769, 770, 771, 526084, 1051397, 1576710, 775, 65536, 65537, 1116162, 65539, 2166788, 3742725, 65542, 590855, 65792, 65793, 5318914, 2692355, 2167044, 591109, 2167046, 4793607, 66048, 66049, 66050, 1116675, 1116676, 66053, 1641990, 1116679, 591616, 2167553, 1642242, 591619, 591620, 1116933, 1642246, 591623, 1707008, 3282945, 131074, 1707011, 131076, 131077, 656390, 1181703, 3808512, 131329, 2232578, 656643, 1181956, 3283205, 1707270, 2232583, 131584, 656897, 131586, 1182211, 131588, 656901, 131590, 131591, 1707776, 1182465, 1707778, 131843, 3283716, 2758405, 131846, 1182471, 3873792, 196609, 196610, 196611, 721924, 1772549, 2297862, 1247239, 3348736, 196865, 2823426, 1772803, 722180, 2297093, 722182, 196871, 197120, 1247745, 1247746, 4399619, 2823684, 197125, 2823686, 2823687, 4399872, 197377, 197378, 3349251, 722692, 2823941, 197382, 1248007];
                }
                if (frame < 7) {
                    return [-1, 1, 525314, 1575939, 4, 4727813, 6, 7, 2626816, 525569, 2626818, 525571, 260, 4202757, 1050886, 1575175, 512, 513, 4728322, 3677699, 1576452, 1576453, 2627078, 3676679, 1051392, 769, 770, 771, 526084, 526085, 1051398, 775, 65536, 65537, 1116162, 65539, 2166788, 4268037, 65542, 590855, 65792, 65793, 6368522, 2167043, 2692356, 591109, 1641734, 4268295, 66048, 66049, 66050, 1116675, 1116676, 66053, 1641990, 1116679, 591616, 2167553, 1642242, 591619, 1116932, 1116933, 1642246, 591623, 1181696, 3808257, 131074, 1707011, 131076, 131077, 656390, 1707015, 3283200, 131329, 1181954, 656643, 656644, 3283205, 1707270, 2232583, 131584, 656897, 131586, 1182211, 131588, 1182213, 131590, 131591, 1707776, 1707777, 1707778, 131843, 2233092, 1707781, 131846, 1182471, 3873792, 196609, 196610, 196611, 721924, 1772549, 2297862, 1247239, 3348736, 196865, 2298114, 1772803, 722180, 1772805, 722182, 196871, 197120, 1247745, 1246722, 4399619, 2822660, 197125, 2298374, 2823687, 5450496, 197377, 197378, 3349251, 722692, 2298629, 197382, 1248007];
                }
                return [-1, 1, 1050626, 1575939, 4, 3677189, 1030, 7, 2101504, 525569, 2101506, 525571, 260, 4202757, 1050886, 1050887, 512, 513, 5252610, 3677699, 1576452, 1051141, 2627078, 2627079, 1051392, 769, 770, 771, 526084, 526085, 1051398, 775, 66560, 65537, 1116162, 65539, 2166788, 4793349, 65542, 590855, 65792, 65793, 5318914, 2167043, 3217668, 591109, 1116422, 4268295, 66048, 66049, 591362, 1116675, 1116676, 66053, 1641990, 1116679, 591616, 2167553, 2167554, 591619, 1116932, 1116933, 1642246, 591623, 2232320, 3282945, 131074, 1707011, 131076, 131077, 656390, 1707015, 3283200, 131329, 1181954, 656643, 656644, 2757893, 2232582, 2232583, 131584, 656897, 131586, 1182211, 131588, 1182213, 131590, 131591, 1707776, 1182465, 1707778, 131843, 2233092, 1707781, 131846, 657159, 3873792, 196609, 196610, 196611, 721924, 1772549, 2297862, 1247239, 2823424, 196865, 1772802, 2297091, 722180, 1247493, 722182, 196871, 197120, 2823681, 722434, 4399619, 2822660, 197125, 3348998, 2823687, 5449472, 197377, 197378, 3349251, 722692, 2298629, 197382, 1248007];
            }
            if (frame < 9) {
                return [-1, 1, 1050626, 1575939, 4, 2626565, 525318, 7, 1576192, 1050881, 2101506, 1049859, 260, 4202757, 1050886, 1050887, 512, 513, 5253634, 3152387, 1576452, 1051141, 2627078, 2101767, 1051392, 769, 770, 771, 772, 526085, 1050374, 775, 590848, 65537, 1116162, 65539, 2166788, 5842949, 65542, 590855, 65792, 65793, 4268290, 1641731, 4267268, 591109, 1116422, 4268295, 66048, 66049, 591362, 1116675, 1116676, 66053, 1641990, 1116679, 591616, 2167553, 2692866, 591619, 1116932, 1641221, 2167558, 591623, 3282944, 3281921, 131074, 1707011, 131076, 131077, 656390, 1707015, 3808512, 131329, 1181954, 1181955, 656644, 2757893, 2232582, 2232583, 131584, 131585, 131586, 1182211, 131588, 1182213, 131590, 131591, 1707776, 1182465, 1707778, 131843, 1707780, 1182469, 131846, 657159, 3348480, 196609, 196610, 196611, 721924, 1772549, 2297862, 1247239, 2298112, 196865, 1247490, 2298115, 722180, 1247493, 722182, 196871, 197120, 3874305, 722434, 4924931, 2822660, 197125, 3874310, 2298375, 4925184, 197377, 197378, 3349251, 722692, 2298629, 197382, 1248007];
            }
            if (frame < 10) {
                return [-1, 1, 1575938, 1575939, 4, 1575941, 525318, 525319, 525568, 1050881, 1576194, 1050883, 260, 4202757, 525574, 1050887, 512, 525825, 5253634, 2627075, 1576452, 1051141, 2627078, 1576455, 1576704, 769, 526082, 771, 772, 526085, 526086, 775, 590848, 65537, 1641474, 65539, 2692100, 6369293, 65542, 590855, 65792, 65793, 3741954, 1641731, 4793604, 591109, 591110, 4268295, 66048, 66049, 591362, 1116675, 591364, 66053, 1641990, 1116679, 591616, 2167553, 3743490, 1116931, 1116932, 1642245, 2692870, 1116935, 4333568, 2757633, 131074, 1707011, 131076, 131077, 656390, 1707015, 3808512, 131329, 1181954, 1181955, 656644, 2232581, 2232582, 2232583, 131584, 131585, 131586, 1182211, 131588, 1182213, 131590, 131591, 1707776, 1182465, 1707778, 131843, 1707780, 1182469, 131846, 657159, 3348480, 196609, 196610, 196611, 721924, 1772549, 2297862, 1247239, 1772800, 196865, 722178, 2823427, 722180, 722181, 1247494, 196871, 197120, 5450241, 722434, 4924931, 2822660, 197125, 4924934, 2298375, 4925184, 197377, 197378, 3349251, 722692, 2298629, 197382, 1248007];
            }
            return [-1, 1, 1575938, 1575939, 4, 1575941, 525318, 525319, 525568, 1050881, 1576194, 1050883, 260, 4201733, 1050886, 2101511, 512, 525825, 5777930, 2627075, 1576452, 1051141, 2627078, 1576455, 1576704, 769, 526082, 771, 772, 1576709, 1051398, 775, 590848, 589825, 1641474, 65539, 2691076, 4793349, 65542, 590855, 65792, 65793, 2692354, 1116419, 4793604, 591109, 591110, 4268295, 66048, 66049, 1116674, 1641987, 591364, 66053, 1641990, 1116679, 591616, 2167553, 4794114, 1116931, 1116932, 1641221, 2167558, 1642247, 3282944, 2232321, 131074, 2232323, 131076, 131077, 656390, 1707015, 3808512, 131329, 1707266, 1181955, 656644, 2232581, 2232582, 1707271, 131584, 131585, 131586, 656899, 131588, 1182213, 131590, 131591, 1707776, 1182465, 1182466, 131843, 2233092, 1182469, 131846, 657159, 3348480, 196609, 196610, 196611, 721924, 1772549, 2297862, 1247239, 1247488, 196865, 722178, 3348739, 722180, 722181, 1247494, 196871, 197120, 3874305, 722434, 5449219, 2823684, 197125, 3874310, 2823687, 4925184, 197377, 197378, 3349251, 722692, 1773317, 722694, 1248007];
        }
        if (frame < 17) {
            if (frame < 14) {
                if (frame < 12) {
                    return [-1, 1, 2101250, 1575939, 4, 2100229, 1050630, 525319, 525568, 1050881, 1576194, 1050883, 260, 3677445, 1576198, 3152135, 512, 525825, 5777930, 2101763, 1576452, 1051141, 3152390, 1576455, 1576704, 769, 526082, 771, 772, 2627333, 1051398, 775, 590848, 590849, 1641474, 65539, 2166788, 3742725, 65542, 590855, 65792, 65793, 2167042, 1116419, 5317892, 591109, 591110, 4268295, 66048, 66049, 1116674, 2167299, 591364, 66053, 1641990, 591367, 591616, 2167553, 5844746, 1116931, 1116932, 1116933, 1642246, 1642247, 2232320, 2232321, 131074, 2232323, 131076, 131077, 656390, 1707015, 4332800, 131329, 2232578, 1181955, 656644, 1707269, 2232582, 1181959, 131584, 131585, 131586, 656899, 131588, 1707525, 656902, 131591, 1707776, 1182465, 1182466, 131843, 2758404, 1182469, 131846, 657159, 3348480, 196609, 196610, 196611, 721924, 1247237, 1772550, 1247239, 1247488, 196865, 722178, 3874051, 196868, 722181, 1772806, 196871, 197120, 2823681, 722434, 5449219, 3348996, 197125, 2823686, 3874311, 4399872, 722689, 197378, 3349251, 198404, 1773317, 722694, 722695];
                }
                if (frame < 13) {
                    return [-1, 1, 2625538, 1575939, 4, 2101253, 1050630, 525319, 525568, 1050881, 1576194, 1050883, 260, 3677445, 2100486, 4202759, 512, 525825, 5778954, 2101763, 2100740, 1051141, 3152390, 1576455, 1576704, 769, 1050370, 771, 772, 3152645, 1051398, 775, 1116160, 590849, 1641474, 65539, 2166788, 2692101, 65542, 590855, 65792, 65793, 1641730, 1115395, 5318916, 1116421, 591110, 4268295, 66048, 66049, 1641986, 3216899, 591364, 66053, 1641990, 591367, 591616, 2167553, 6895370, 1116931, 1116932, 1116933, 1116934, 2167559, 1181696, 1707009, 131074, 2757635, 131076, 131077, 656390, 1181703, 4333824, 131329, 2757890, 1181955, 131332, 1707269, 2232582, 1181959, 131584, 131585, 655874, 656899, 656900, 1707525, 656902, 131591, 1707776, 1182465, 657154, 131843, 2758404, 1707781, 131846, 657159, 3348480, 196609, 196610, 196611, 721924, 1247237, 1772550, 1247239, 722176, 196865, 722178, 4399363, 196868, 722181, 1772806, 196871, 197120, 1247745, 722434, 5450243, 3873284, 197125, 1773062, 4399623, 4399872, 722689, 197378, 3349251, 197380, 1773317, 722694, 722695];
                }
                return [-1, 1, 2101250, 1575939, 4, 2626565, 1050630, 525319, 525568, 1050881, 1576194, 1050883, 260, 3677445, 1576198, 3152135, 512, 525825, 5777930, 1576451, 2100740, 1051141, 3152390, 1576455, 2100992, 769, 1051394, 771, 772, 2627333, 1051398, 775, 1116160, 590849, 1641474, 590851, 2166788, 3217413, 65542, 590855, 65792, 65793, 1641730, 591107, 4267268, 1641733, 591110, 4268295, 66048, 66049, 1641986, 2692611, 591364, 591365, 2166278, 591367, 591616, 2167553, 5319426, 1116931, 1641220, 1116933, 1116934, 2167559, 1707008, 1707009, 131074, 2757635, 131076, 131077, 656390, 1707015, 3808512, 131329, 3808514, 1181955, 131332, 1707269, 2757894, 1181959, 131584, 131585, 656898, 656899, 656900, 2231813, 656902, 131591, 1707776, 1707777, 657154, 131843, 2758404, 2233093, 131846, 657159, 3348480, 196609, 196610, 196611, 1772548, 1247237, 1772550, 2297863, 722176, 196865, 1247490, 4398339, 196868, 722181, 2298118, 196871, 722432, 1247745, 1773058, 5449219, 3873284, 197125, 2823686, 3874311, 3874560, 722689, 197378, 3349251, 197380, 1248005, 1248006, 722695];
            }
            if (frame < 15) {
                return [-1, 1, 1575938, 1575939, 4, 3151877, 1050630, 1050631, 1050880, 1050881, 1576194, 1050883, 260, 3677445, 1050886, 2101511, 512, 1050113, 5253642, 1576451, 1576452, 525829, 3152390, 1576455, 2102016, 526081, 1051394, 771, 772, 1576709, 1051398, 775, 1641472, 590849, 1641474, 590851, 2166788, 3741701, 65542, 1116167, 65792, 65793, 1641730, 591107, 2692356, 2167045, 591110, 3742983, 66048, 66049, 2167298, 2167299, 591364, 1116677, 2167302, 591367, 591616, 2167553, 3742466, 1642243, 1642244, 1642245, 1116934, 2167559, 1707008, 2232321, 131074, 2232323, 131076, 131077, 1180678, 1707015, 3283200, 131329, 5384450, 1181955, 131332, 1181957, 2757894, 656647, 656896, 131585, 656898, 656899, 656900, 2232837, 656902, 131591, 1707776, 2233089, 657154, 131843, 2758404, 2758405, 131846, 657159, 3348480, 196609, 196610, 196611, 2297860, 1247237, 1772550, 3348487, 722176, 722177, 1247490, 3874051, 196868, 722181, 2298118, 722183, 722432, 1247745, 2823682, 5449219, 3874308, 197125, 3873286, 3348999, 3874560, 722689, 197378, 3349251, 197380, 1248005, 1773318, 722695];
            }
            if (frame < 16) {
                return [-1, 1, 1575938, 2101251, 4, 3677189, 1050630, 1050631, 1050880, 1050881, 1576194, 1050883, 260, 4201733, 525574, 1050887, 512, 1051137, 5253634, 1576451, 1576452, 525829, 3677702, 1576455, 2102016, 526081, 1051394, 771, 772, 1051397, 1051398, 775, 2166784, 1116161, 1641474, 590851, 2166788, 3742725, 65542, 1116167, 65792, 65793, 2167042, 591107, 1641732, 3217669, 591110, 3742983, 66048, 66049, 2167298, 1641987, 66052, 1641989, 2167302, 66055, 591616, 2691841, 1642242, 1642243, 1642244, 1642245, 1116934, 1642247, 1707008, 2232321, 131074, 2232323, 131076, 131077, 1181702, 1707015, 3283200, 131329, 6959370, 1181955, 131332, 1181957, 2757894, 656647, 656896, 131585, 656898, 656899, 656900, 2232837, 656902, 131591, 1707776, 2758401, 657154, 131843, 2758404, 3283717, 131846, 657159, 3348480, 196609, 196610, 196611, 2823172, 1247237, 1772550, 4399111, 722176, 722177, 1772802, 3348739, 196868, 722181, 2298118, 722183, 722432, 722433, 3348994, 4924931, 3874308, 197125, 4399622, 2298375, 3874560, 722689, 197378, 3349251, 197380, 1248005, 1773318, 722695];
            }
            return [-1, 1, 1575938, 1575939, 4, 3676165, 1050630, 1575943, 525568, 1050881, 1576194, 1050883, 260, 4202757, 525574, 1050887, 512, 1576449, 5252610, 1051139, 2100740, 525829, 3677702, 1576455, 2627328, 526081, 1051394, 771, 772, 1051397, 526086, 775, 2166784, 1116161, 1116162, 590851, 2166788, 4267013, 65542, 1116167, 65792, 65793, 3217666, 591107, 1641732, 2692357, 591110, 3742983, 591360, 66049, 2167298, 1641987, 66052, 1641989, 2167302, 66055, 591616, 2692865, 2166530, 1642243, 1642244, 1642245, 1116934, 1642247, 1707008, 2757633, 131074, 2757635, 131076, 131077, 1707014, 2232327, 2757888, 131329, 5384450, 1707267, 131332, 1181957, 2757894, 656647, 656896, 131585, 656898, 656899, 656900, 2758149, 656902, 131591, 1707776, 2233089, 657154, 657155, 2233092, 4334341, 131846, 657159, 3348480, 196609, 196610, 196611, 3873796, 1247237, 1772550, 4399111, 722176, 722177, 2298114, 2823427, 196868, 722181, 1772806, 722183, 722432, 1247745, 3348994, 5450243, 3874308, 197125, 3873286, 2298375, 3874560, 1248001, 197378, 3349251, 197380, 722693, 2298630, 197383];
        }
        if (frame < 20) {
            if (frame < 18) {
                return [-1, 1, 1575938, 1575939, 4, 3151877, 1050630, 2101255, 525568, 1576193, 1576194, 1050883, 260, 4202757, 262, 1050887, 512, 2101761, 4728322, 1051139, 2101764, 525829, 3677702, 1576455, 3152640, 526081, 1576706, 771, 525060, 1051397, 526086, 775, 2166784, 1116161, 1116162, 590851, 2166788, 4268037, 590854, 1116167, 65792, 65793, 4268290, 591107, 1641732, 2167045, 591110, 3742983, 591360, 66049, 1641986, 1641987, 66052, 1641989, 2167302, 66055, 591616, 2692865, 2167554, 1642243, 1642244, 1642245, 591622, 1642247, 1707008, 3282945, 131074, 2757635, 131076, 131077, 2232326, 2756615, 2757888, 131329, 3808514, 1707267, 131332, 1181957, 2757894, 656647, 656896, 131585, 1182210, 656899, 656900, 2758149, 1182214, 131591, 1707776, 2233089, 131842, 657155, 1707780, 5383941, 131846, 1182471, 3348480, 196609, 196610, 196611, 4924420, 1247237, 1772550, 4924423, 722176, 722177, 2823426, 2298115, 196868, 722181, 1247494, 722183, 722432, 1773057, 2823682, 5450243, 3873284, 197125, 2823686, 2298375, 3873536, 1248001, 197378, 3874563, 197380, 722693, 2298630, 197383];
            }
            if (frame < 19) {
                return [-1, 1, 1575938, 1575939, 4, 3150853, 1050630, 2101255, 525568, 1576193, 1576194, 1050883, 260, 4202757, 262, 1050887, 512, 2627073, 4728322, 1051139, 2101764, 525829, 3677702, 1576455, 3676928, 526081, 1576706, 771, 526084, 1051397, 774, 775, 2166784, 1116161, 1116162, 1116163, 1641476, 4268037, 590854, 1116167, 65792, 65793, 5318914, 591107, 1641732, 1641733, 591110, 3742983, 591360, 66049, 1641986, 1116675, 66052, 2167301, 2167302, 66055, 591616, 2692865, 2167554, 1642243, 1642244, 1642245, 591622, 1642247, 1707008, 3808257, 131074, 3282947, 131076, 131077, 2757638, 2757639, 2232576, 131329, 2232578, 1707267, 131332, 1181957, 3283206, 656647, 1182208, 131585, 1182210, 656899, 656900, 2758149, 1182214, 131591, 1707776, 1707777, 131842, 657155, 1182468, 5910285, 131846, 1182471, 3347456, 196609, 196610, 196611, 5975052, 1247237, 1772550, 4924423, 722176, 722177, 3348738, 1772803, 196868, 1246469, 1247494, 722183, 722432, 1773057, 2822658, 5450243, 3873284, 197125, 2297350, 2298375, 3873536, 1248001, 722690, 3874563, 197380, 722693, 2298630, 197383];
            }
            return [-1, 1, 1575938, 1575939, 4, 2626565, 1050630, 2101255, 256, 1576193, 2101506, 1576195, 260, 4202757, 262, 1050887, 512, 2627073, 4203010, 525827, 2101764, 517, 4203014, 1051143, 2627328, 1051393, 1576706, 771, 526084, 1051397, 774, 775, 2165760, 2166785, 590850, 1116163, 1641476, 3742725, 590854, 1116167, 65792, 65793, 4793602, 591107, 2692356, 1641733, 591110, 4268295, 591360, 66049, 1641986, 1116675, 66052, 1640965, 2167302, 66055, 591616, 2692865, 3218178, 1642243, 1642244, 2167557, 591622, 2167559, 1181696, 3282945, 131074, 2757635, 656388, 131077, 3807238, 2232327, 2232576, 131329, 2232578, 1707267, 131332, 1181957, 3283206, 1181959, 1182208, 131585, 1707522, 656899, 656900, 2758149, 1182214, 131591, 1707776, 1707777, 131842, 1182467, 1182468, 4334341, 131846, 2232071, 3348480, 196609, 196610, 196611, 4399108, 1247237, 1247238, 3873799, 722176, 722177, 2823426, 1772803, 196868, 1247493, 722182, 1247495, 722432, 2298369, 1773058, 4924931, 3874308, 197125, 1773062, 2298375, 3349248, 1773313, 722690, 3873539, 197380, 722693, 1773318, 197383];
        }
        if (frame < 21) {
            return [-1, 1, 1575938, 1575939, 4, 2101253, 525318, 2101255, 256, 1576193, 2101506, 1576195, 260, 4202757, 262, 1050887, 512, 2101761, 4203010, 525827, 2101764, 517, 4203014, 1051143, 2102016, 1051393, 2102018, 771, 526084, 1576709, 774, 526087, 1641472, 2692097, 590850, 1116163, 1641476, 3217413, 590854, 1116167, 65792, 65793, 3742978, 591107, 3742980, 1641733, 591110, 4268295, 591360, 66049, 1640962, 1116675, 66052, 1115653, 2167302, 66055, 591616, 2692865, 4793090, 1642243, 1642244, 2167557, 591622, 3217159, 1181696, 2757633, 131074, 2757635, 656388, 131077, 4333574, 1707015, 2232576, 656641, 1707266, 1707267, 131332, 656645, 3283206, 1707271, 1182208, 131585, 1707522, 656899, 656900, 2758149, 1707526, 131591, 2232064, 1182465, 131842, 1182467, 1182468, 2758405, 131846, 2758407, 3348480, 196609, 721922, 196611, 2823172, 721925, 1247238, 2823175, 1247488, 722177, 2298114, 1772803, 196868, 1247493, 722182, 1247495, 722432, 2823681, 1247746, 4398595, 3874308, 197125, 1773062, 2298375, 3349248, 2298625, 722690, 3349251, 197380, 722693, 1773318, 197383];
        }
        if (frame < 22) {
            return [-1, 1, 2101250, 1575939, 4, 1575941, 525318, 2101255, 256, 1576193, 2626818, 1576195, 260, 4202757, 262, 525575, 512, 1576449, 4203010, 525827, 2100740, 517, 4727302, 1051143, 1576704, 1051393, 2102018, 771, 526084, 2102021, 774, 526087, 1116160, 3742721, 590850, 1116163, 1641476, 2692101, 1115142, 1116167, 65792, 65793, 3217666, 1116419, 4792580, 1641733, 591110, 4793607, 591360, 66049, 1116674, 1116675, 66052, 590341, 2167302, 66055, 591616, 2692865, 5844738, 2167555, 1642244, 2167557, 591622, 3743495, 656384, 2232321, 131074, 2232323, 656388, 131077, 5384206, 1181703, 2232576, 656641, 1181954, 2232579, 131332, 656645, 3807494, 1707271, 1182208, 131585, 2232834, 656899, 1182212, 2758149, 1707526, 131591, 2233088, 1182465, 131842, 1707779, 1182468, 1182469, 131846, 3809031, 3348480, 196609, 721922, 196611, 1772548, 721925, 1247238, 1772551, 1247488, 722177, 2298114, 1771779, 196868, 1247493, 196870, 1247495, 1246720, 3348993, 722434, 3348995, 4398596, 197125, 1247750, 2298375, 3349248, 3348225, 722690, 3349251, 197380, 722693, 1248006, 197383];
        }
        return [-1, 1, 2101250, 1575939, 4, 1574917, 525318, 1575943, 256, 2101505, 2626818, 1576195, 260, 4728069, 262, 525575, 512, 1576449, 4201986, 525827, 2101764, 517, 4727302, 525831, 1576704, 1576705, 2102018, 771, 526084, 1576709, 774, 526087, 2166784, 3216385, 590850, 1116163, 1641476, 2692101, 1116166, 1116167, 65792, 65793, 2692354, 1116419, 4793604, 1641733, 591110, 4793607, 1116672, 66049, 1641986, 591363, 66052, 590341, 2167302, 66055, 591616, 2692865, 4794114, 1642243, 1642244, 2167557, 66310, 2692871, 656384, 1707009, 131074, 2757635, 656388, 131077, 4333574, 1181703, 2232576, 656641, 2232578, 2232579, 131332, 656645, 3808518, 2232583, 2232832, 131585, 2232834, 656899, 1182212, 2758149, 1707526, 131591, 2233088, 1182465, 131842, 1707779, 1182468, 1182469, 131846, 3808007, 2823168, 196609, 721922, 196611, 1247236, 721925, 1247238, 1772551, 1247488, 722177, 1772802, 1247491, 196868, 1772805, 196870, 1247495, 1247744, 2823681, 722434, 3347971, 3874308, 722437, 1247750, 2298375, 2823936, 2823937, 722690, 3349251, 197380, 722693, 722694, 197383];
    }
    if (frame < 34) {
        if (frame < 28) {
            if (frame < 25) {
                if (frame < 24) {
                    return [-1, 1, 2101250, 1575939, 4, 1050629, 525318, 1575943, 256, 2101505, 3151106, 1576195, 260, 4728069, 262, 525575, 512, 1576449, 3677698, 525827, 2101764, 517, 4727302, 525831, 1051392, 1576705, 1576706, 771, 526084, 1051397, 774, 526087, 3217408, 2166785, 590850, 1116163, 1641476, 3217413, 1116166, 1116167, 65792, 65793, 2167042, 1116419, 4793604, 2167045, 1116422, 4793607, 1116672, 66049, 1641986, 591363, 66052, 590341, 2167302, 66055, 591616, 2692865, 4267778, 1642243, 1642244, 1642245, 66310, 2167559, 656384, 1181697, 131074, 3281923, 656388, 131077, 3282950, 1181703, 2232576, 656641, 2757890, 2232579, 131332, 656645, 3808518, 2232583, 2758144, 131585, 2232834, 656899, 1182212, 2232837, 2232838, 656903, 2233088, 1181441, 131842, 1707779, 657156, 1182469, 131846, 3283719, 2823168, 196609, 721922, 196611, 1247236, 721925, 721926, 1247239, 1247488, 722177, 1772802, 1247491, 196868, 2298117, 196870, 1771783, 1247744, 2298369, 722434, 2823683, 3873284, 722437, 1247750, 2298375, 2823936, 2298625, 1248002, 2823939, 197380, 197381, 722694, 197383];
                }
                return [-1, 1, 2626562, 1575939, 4, 1050629, 525318, 1050631, 256, 2101505, 3152130, 1576195, 260, 5253381, 262, 525575, 512, 1576449, 3677698, 525827, 2101764, 517, 4727302, 525831, 1051392, 2102017, 1051394, 771, 526084, 526085, 774, 526087, 3742720, 1641473, 65538, 1116163, 1641476, 3217413, 1641478, 1641479, 65792, 65793, 1641730, 1116419, 4793604, 2167045, 1116422, 4793607, 1641984, 66049, 1641986, 591363, 66052, 66053, 2167302, 66055, 591616, 3218177, 3218178, 1116931, 2167556, 1116933, 66310, 1116935, 131072, 1181697, 131074, 3282947, 1181700, 131077, 2232326, 656391, 2232576, 656641, 3283202, 2232579, 131332, 656645, 3808518, 2757895, 3808768, 131585, 2232834, 656899, 1182212, 2232837, 2232838, 656903, 2233088, 657153, 131842, 1707779, 657156, 1182469, 131846, 3283719, 2823168, 196609, 721922, 196611, 722948, 721925, 721926, 1247239, 1247488, 722177, 1247490, 1247491, 196868, 2298117, 196870, 1772807, 1247744, 1247745, 722434, 2298371, 3348996, 722437, 1247750, 2298375, 2298624, 1773313, 1248002, 2823939, 197380, 197381, 721670, 197383];
            }
            if (frame < 26) {
                return [-1, 1, 2101250, 1574915, 4, 1050629, 525318, 1575943, 256, 2101505, 3152130, 1576195, 260, 4728069, 262, 263, 525824, 2101761, 3677698, 525827, 2101764, 517, 4727302, 525831, 1050368, 2102017, 1051394, 771, 1051396, 526085, 774, 1051399, 3216384, 1641473, 65538, 1116163, 1641476, 3742725, 1641478, 1641479, 65792, 591105, 1641730, 1116419, 3742980, 1641733, 1641734, 4268295, 2167296, 66049, 2167298, 591363, 66052, 590341, 2167302, 66055, 591616, 3218177, 2692866, 1642243, 1642244, 1116933, 66310, 1116935, 131072, 656385, 131074, 3282947, 1181700, 131077, 1707014, 656391, 2232576, 656641, 4333826, 2756867, 131332, 656645, 3808518, 2232583, 2758144, 131585, 2232834, 656899, 1182212, 2232837, 2232838, 656903, 2233088, 657153, 131842, 1707779, 657156, 2233093, 131846, 2758407, 2297856, 196609, 1247234, 196611, 722948, 196613, 721926, 1247239, 1772800, 1247489, 1247490, 1247491, 196868, 3348741, 196870, 1772807, 1247744, 1247745, 1247746, 2823683, 3348996, 722437, 1247750, 1773063, 2298624, 1773313, 1773314, 2823939, 197380, 197381, 197382, 197383];
            }
            if (frame < 27) {
                return [-1, 1, 1575938, 1050627, 4, 1050629, 525318, 1575943, 256, 2101505, 3677442, 2100483, 260, 4728069, 262, 263, 525824, 2101761, 3676674, 515, 2627076, 517, 4728326, 519, 526080, 2102017, 526082, 771, 1576708, 526085, 774, 1051399, 2166784, 1641473, 65538, 1116163, 1116164, 4268037, 1641478, 1641479, 65792, 591105, 1641730, 1116419, 2692356, 1116421, 1641734, 4268295, 3216896, 66049, 2167298, 591363, 66052, 590341, 2167302, 66055, 591616, 3218177, 2692866, 1642243, 1642244, 1116933, 66310, 1116935, 131072, 656385, 131074, 2757635, 1181700, 131077, 1181702, 656391, 1707264, 1181953, 4859138, 2757891, 131332, 656645, 4333830, 1707271, 2232832, 131585, 2232834, 656899, 1182212, 2232837, 1707526, 656903, 2233088, 657153, 131842, 1707779, 1182468, 3283717, 131846, 1707783, 2297856, 196609, 1247234, 196611, 722948, 196613, 721926, 1772551, 1772800, 1247489, 1247490, 1247491, 196868, 3874053, 196870, 2298119, 1247744, 1247745, 1773058, 3348995, 3348996, 722437, 722438, 1773063, 2298624, 2297601, 2298626, 2823939, 197380, 197381, 197382, 197383];
            }
            return [-1, 1, 1050626, 1050627, 4, 1050629, 6, 1575943, 256, 2101505, 3677442, 2101507, 525572, 4728069, 262, 263, 1051136, 2627073, 3152386, 515, 2627076, 517, 4728326, 519, 526080, 2102017, 526082, 526083, 1576708, 526085, 774, 1051399, 1116160, 2166785, 65538, 1116163, 1116164, 4793349, 1641478, 1641479, 65792, 591105, 1641730, 1116419, 2167044, 591109, 2167046, 3742983, 3743232, 66049, 2691586, 591363, 66052, 590341, 2167302, 66055, 591616, 3218177, 2167554, 2167555, 1642244, 591621, 66310, 1115911, 131072, 656385, 131074, 2757635, 1181700, 131077, 656390, 656391, 1707264, 1181953, 5908746, 2757891, 131332, 656645, 4333830, 1707271, 1707520, 131585, 1707522, 131587, 1707524, 2232837, 1707526, 656903, 2233088, 657153, 131842, 1707779, 1182468, 4334341, 657158, 1182471, 1772544, 196609, 1247234, 196611, 722948, 196613, 721926, 1772551, 2298112, 1247489, 722178, 1247491, 196868, 4399365, 196870, 2298119, 1247744, 722433, 2298370, 3874307, 3347972, 722437, 722438, 1773063, 2298624, 2298625, 2823938, 3349251, 197380, 197381, 197382, 197383];
        }
        if (frame < 31) {
            if (frame < 29) {
                return [-1, 1, 1049602, 1050627, 4, 1575941, 6, 1575943, 256, 2101505, 3677442, 2101507, 525572, 4728069, 262, 263, 1051136, 2101761, 3152386, 515, 2627076, 517, 4727302, 519, 526080, 2102017, 526082, 526083, 2102020, 526085, 774, 1051399, 1116160, 2166785, 65538, 1116163, 1116164, 4793349, 1641478, 1641479, 65792, 1116417, 1641730, 1116419, 1641732, 591109, 2167046, 3217671, 3217920, 66049, 2167298, 66051, 66052, 591365, 2167302, 66055, 591616, 3218177, 2167554, 1642243, 1642244, 591621, 66310, 591623, 131072, 656385, 131074, 2757635, 1707012, 131077, 656390, 656391, 1707264, 1181953, 4333826, 2757891, 131332, 656645, 4333830, 1181959, 1707520, 131585, 1707522, 131587, 1707524, 2232837, 1707526, 1182215, 2233088, 657153, 657154, 1707779, 1182468, 4858629, 657158, 1182471, 1772544, 196609, 1247234, 196611, 1247236, 196613, 721926, 3348487, 2823424, 1247489, 722178, 1247491, 196868, 3874053, 196870, 2298119, 1773056, 722433, 2823682, 3348995, 2823684, 722437, 722438, 1773063, 2298624, 2297601, 2822914, 2823939, 197380, 197381, 197382, 197383];
            }
            if (frame < 30) {
                return [-1, 1, 525314, 1050627, 4, 2101253, 6, 1575943, 256, 2101505, 3677442, 1576195, 525572, 4728069, 262, 263, 1051136, 1576449, 3151362, 515, 2627076, 517, 4727302, 519, 526080, 2102017, 526082, 526083, 2627332, 526085, 774, 1051399, 1116160, 2166785, 65538, 1116163, 1116164, 5317637, 1641478, 1641479, 65792, 1116417, 1641730, 1116419, 1641732, 591109, 2167046, 2692359, 2691584, 66049, 1641986, 66051, 66052, 1116677, 1641990, 66055, 591616, 3742465, 2167554, 1642243, 1641220, 591621, 66310, 591623, 131072, 656385, 131074, 2757635, 2232324, 656389, 656390, 131079, 1707264, 1181953, 3283202, 2757891, 131332, 656645, 4333830, 1181959, 1707520, 131585, 1182210, 131587, 1707524, 2232837, 1707526, 1182215, 2757376, 131841, 657154, 1707779, 657156, 4859653, 657158, 657159, 1772544, 196609, 1247234, 721923, 1247236, 196613, 721926, 4924423, 3874048, 1247489, 722178, 1247491, 196868, 3348741, 196870, 2298119, 1773056, 722433, 2823682, 3348995, 2823684, 1247749, 722438, 1247751, 1773312, 1773313, 2298626, 2823939, 197380, 197381, 197382, 197383];
            }
            return [-1, 1, 525314, 1050627, 4, 2101253, 6, 1575943, 256, 2626817, 3676418, 1576195, 525572, 4727045, 262, 263, 1576448, 1051137, 2627074, 515, 3152388, 517, 4727302, 519, 768, 2102017, 770, 526083, 3151620, 526085, 774, 1576711, 1116160, 2166785, 65538, 590851, 1116164, 5318661, 1641478, 1641479, 65792, 1641729, 1641730, 1641731, 1116420, 591109, 2167046, 2692359, 1641984, 66049, 1116674, 66051, 66052, 1641989, 1641990, 66055, 591616, 3742465, 2167554, 1642243, 1116932, 591621, 66310, 591623, 131072, 656385, 131074, 2757635, 2757636, 656389, 656390, 131079, 1181952, 1181953, 2232578, 2757891, 131332, 656645, 4333830, 1181959, 1707520, 131585, 656898, 131587, 1707524, 2232837, 1707526, 1182215, 2758400, 131841, 657154, 1706755, 657156, 4859653, 657158, 657159, 1771520, 196609, 1247234, 721923, 1247236, 196613, 721926, 6500367, 4923648, 1247489, 1247490, 722179, 196868, 2823429, 196870, 2298119, 1773056, 722433, 3348994, 3348995, 2823684, 1247749, 197126, 1247751, 1773312, 1773313, 1773314, 2823939, 197380, 197381, 197382, 197383];
        }
        if (frame < 32) {
            return [-1, 1, 525314, 1050627, 4, 2625541, 6, 1575943, 256, 3152129, 3152130, 2101507, 1050884, 4727045, 262, 263, 1051136, 525825, 2627074, 515, 3152388, 517, 4203014, 519, 768, 1576705, 770, 526083, 2627332, 526085, 774, 2102023, 590848, 1641473, 65538, 590851, 1116164, 4793349, 1641478, 1641479, 65792, 1641729, 2692354, 1641731, 1116420, 591109, 1641734, 2167047, 1641984, 66049, 1116674, 66051, 66052, 1641989, 1641990, 66055, 591616, 3218177, 2692866, 1642243, 1116932, 591621, 66310, 591623, 131072, 656385, 131074, 2232323, 2232324, 656389, 656390, 131079, 1181952, 1181953, 1707266, 2757891, 131332, 656645, 4333830, 1181959, 1707520, 131585, 656898, 131587, 1707524, 2232837, 1707526, 1182215, 2233088, 131841, 657154, 1707779, 657156, 3809029, 1182470, 657159, 1247232, 196609, 1247234, 721923, 2297860, 196613, 721926, 5449735, 4399360, 1247489, 1772802, 1247491, 196868, 2298117, 196870, 1772807, 1773056, 722433, 2823682, 3348995, 2823684, 1247749, 197126, 1247751, 1773312, 1773313, 1773314, 2823939, 197380, 197381, 197382, 197383];
        }
        if (frame < 33) {
            return [-1, 1, 525314, 525315, 4, 2626565, 6, 1575943, 256, 3677441, 2626818, 2101507, 1050884, 4202757, 262, 263, 1051136, 525825, 2627074, 515, 3151364, 517, 4203014, 519, 768, 1575681, 770, 526083, 2627332, 526085, 774, 2627335, 590848, 1116161, 65538, 590851, 1116164, 4267013, 1641478, 1641479, 65792, 1641729, 3217666, 2167043, 1116420, 591109, 1641734, 2167047, 1641984, 66049, 591362, 66051, 66052, 2167301, 1641990, 66055, 591616, 3218177, 3218178, 1641219, 1116932, 66309, 66310, 591623, 131072, 656385, 131074, 1707011, 1707012, 656389, 1181702, 131079, 1181952, 1181953, 1707266, 2232579, 131332, 656645, 4859142, 1181959, 1707520, 131585, 656898, 131587, 2231812, 1707525, 1182214, 1182215, 2233088, 131841, 1182466, 2233091, 657156, 2758405, 1182470, 657159, 1247232, 196609, 1247234, 721923, 3873796, 196613, 196614, 4923399, 4399360, 1247489, 2298114, 1247491, 196868, 1772805, 196870, 1772807, 1773056, 1247745, 1773058, 3348995, 2823684, 1247749, 197126, 1247751, 1773312, 2298625, 1773314, 2823939, 197380, 197381, 197382, 197383];
        }
        return [-1, 1, 525314, 525315, 4, 2626565, 6, 1575943, 256, 4728065, 2101506, 2625795, 1050884, 4202757, 262, 263, 1051136, 525825, 2626050, 515, 3151364, 517, 3677702, 519, 768, 1051393, 770, 526083, 2102020, 526085, 774, 3677959, 590848, 590849, 65538, 590851, 1116164, 3217413, 1116166, 1641479, 65792, 1641729, 3742978, 2692355, 1116420, 65797, 1116422, 2167047, 1641984, 591361, 591362, 66051, 66052, 2167301, 1641990, 66055, 591616, 3218177, 4268802, 1116931, 1116932, 66309, 66310, 66311, 131072, 656385, 131074, 1707011, 1181700, 656389, 1181702, 131079, 1181952, 1181953, 1181954, 2232579, 131332, 656645, 4859142, 1180935, 2232832, 131585, 656898, 131587, 2232836, 1707525, 1182214, 1182215, 2233088, 131841, 1182466, 2758403, 657156, 1706757, 1182470, 657159, 1247232, 196609, 1247234, 721923, 4924420, 196613, 196614, 3873799, 4399360, 1771777, 2823426, 1247491, 196868, 1247493, 196870, 1247495, 1773056, 1247745, 1247746, 3347971, 2823684, 1247749, 197126, 1247751, 1773312, 2298625, 1773314, 2298627, 197380, 197381, 197382, 197383];
    }
    if (frame < 40) {
        if (frame < 37) {
            if (frame < 35) {
                return [-1, 1, 2, 525315, 4, 2101253, 6, 1050631, 256, 3677441, 2101506, 2626819, 1050884, 4202757, 262, 263, 1576448, 525825, 2101762, 515, 2627076, 517, 3677702, 519, 768, 526081, 770, 526083, 2102020, 526085, 774, 2627335, 590848, 590849, 65538, 65539, 1116164, 2692101, 1641478, 1641479, 65792, 1116417, 4268290, 3217667, 1641732, 65797, 1116422, 2167047, 1641984, 591361, 591362, 66051, 66052, 1641989, 1641990, 66055, 591616, 3218177, 4268802, 1116931, 1116932, 66309, 66310, 66311, 131072, 656385, 131074, 1181699, 1181700, 1181701, 1181702, 131079, 1181952, 1707265, 1707266, 1707267, 131332, 656645, 5383430, 1181959, 1707520, 131585, 656898, 131587, 2232836, 1707525, 1182214, 1707527, 2233088, 131841, 1182466, 2233091, 131844, 1182469, 1182470, 657159, 1247232, 196609, 721922, 721923, 4924420, 196613, 196614, 2823175, 3348736, 1772801, 3347714, 1247491, 196868, 1247493, 722182, 1247495, 1773056, 1773057, 1246722, 3348995, 2298372, 1247749, 197126, 1247751, 1773312, 2298625, 1772290, 2823939, 197380, 197381, 197382, 197383];
            }
            if (frame < 36) {
                return [-1, 1, 2, 525315, 4, 1575941, 6, 1050631, 256, 3151105, 1576194, 2626819, 1050884, 4202757, 262, 263, 2627072, 525825, 2101762, 515, 2101764, 517, 3677702, 519, 768, 526081, 770, 526083, 1576708, 773, 774, 2102023, 65536, 590849, 65538, 65539, 590852, 2692101, 2166790, 1641479, 65792, 1116417, 4792578, 3217667, 2167044, 65797, 591110, 2167047, 1641984, 591361, 591362, 66051, 66052, 1116677, 1641990, 66055, 591616, 3218177, 4794114, 1116931, 591620, 66309, 66310, 66311, 131072, 656385, 655362, 1181699, 1181700, 1181701, 1707014, 131079, 656640, 2232577, 1707266, 1707267, 131332, 1181957, 5384454, 1181959, 1707520, 131585, 656898, 131587, 2758148, 1707525, 1182214, 1707527, 2233088, 131841, 1707778, 1707779, 131844, 1182469, 1182470, 657159, 1247232, 196609, 721922, 1247235, 4924420, 196613, 196614, 2297863, 2823424, 1772801, 3348738, 1247491, 196868, 1247493, 722182, 1247495, 1773056, 1773057, 722434, 3348995, 2298372, 1247749, 197126, 1247751, 1773312, 1773313, 1772290, 3349251, 197380, 197381, 197382, 197383];
            }
            return [-1, 1, 2, 525315, 4, 1050629, 6, 525319, 256, 2101505, 1576194, 3152131, 1050884, 4201733, 262, 263, 3677696, 513, 2101762, 515, 2101764, 517, 3677702, 519, 768, 526081, 770, 526083, 1051396, 773, 774, 1051399, 65536, 590849, 65538, 65539, 590852, 2166789, 2166790, 1641479, 65792, 1116417, 4793602, 3742979, 2692356, 65797, 591110, 2167047, 1641984, 591361, 66050, 66051, 66052, 590341, 1641990, 66055, 1116928, 3218177, 5319426, 1116931, 591620, 66309, 66310, 66311, 131072, 131073, 656386, 1181699, 1181700, 1181701, 2232326, 131079, 656640, 2232577, 2232578, 1707267, 131332, 1181957, 5384454, 1181959, 1707520, 131585, 131586, 131587, 2758148, 1707525, 1706502, 1707527, 2233088, 131841, 1707778, 1182467, 131844, 1182469, 1182470, 657159, 1247232, 196609, 721922, 1247235, 4924420, 196613, 196614, 1247239, 1772800, 1772801, 3874050, 1772803, 196868, 1247493, 722182, 1247495, 1773056, 2298369, 722434, 3348995, 1773060, 1247749, 197126, 1247751, 1773312, 1773313, 1248002, 3874563, 197380, 197381, 197382, 197383];
        }
        if (frame < 38) {
            return [-1, 1, 2, 525315, 4, 1050629, 6, 525319, 256, 2101505, 1050882, 2626819, 1576196, 4202757, 262, 263, 2627072, 513, 2101762, 515, 1576452, 517, 3676678, 519, 768, 526081, 770, 526083, 1051396, 773, 774, 1051399, 65536, 590849, 65538, 65539, 590852, 1641477, 1641478, 1641479, 65792, 2166017, 4792578, 3742979, 3741956, 65797, 591110, 1641735, 1641984, 591361, 66050, 66051, 66052, 66053, 1641990, 66055, 1116928, 3218177, 4794114, 1116931, 591620, 66309, 66310, 66311, 131072, 131073, 656386, 1181699, 1181700, 1181701, 3282950, 131079, 656640, 2232577, 2757890, 1707267, 131332, 1181957, 5384454, 1181959, 1182208, 131585, 131586, 131587, 2758148, 1707525, 1182214, 1707527, 2233088, 131841, 1707778, 657155, 131844, 1182469, 1182470, 656135, 1247232, 196609, 721922, 1247235, 3873796, 196613, 196614, 1247239, 1772800, 1772801, 3348738, 1772803, 196868, 1247493, 1247494, 1247495, 1773056, 1773057, 722434, 3874307, 1773060, 1247749, 197126, 1247751, 1773312, 1248001, 1773314, 3874563, 197380, 197381, 197382, 197383];
        }
        if (frame < 39) {
            return [-1, 1, 2, 525315, 4, 525317, 6, 525319, 256, 2101505, 1050882, 2626819, 1576196, 4202757, 262, 263, 2101760, 513, 1576450, 515, 1576452, 517, 3152390, 519, 768, 769, 770, 526083, 526084, 773, 774, 1051399, 65536, 65537, 65538, 65539, 590852, 1641477, 1116166, 2165767, 65792, 2692353, 4267266, 3742979, 4268292, 65797, 591110, 1641735, 1116672, 591361, 66050, 66051, 66052, 66053, 1641990, 66055, 1116928, 3218177, 4268802, 1116931, 591620, 66309, 66310, 66311, 131072, 131073, 656386, 656387, 1181700, 1181701, 4858886, 131079, 656640, 2232577, 3283202, 1707267, 131332, 1707269, 5383430, 1707271, 1182208, 131585, 131586, 131587, 2758148, 1707525, 1182214, 1707527, 2233088, 131841, 1707778, 657155, 131844, 1182469, 1182470, 656135, 721920, 196609, 196610, 1247235, 2822148, 196613, 196614, 1247239, 1247488, 1772801, 2823426, 1772803, 196868, 1247493, 1771782, 1247495, 1773056, 1773057, 1247746, 3874307, 1773060, 1773061, 197126, 1247751, 1773312, 1248001, 1773314, 3873539, 197380, 197381, 722694, 197383];
        }
        return [-1, 1, 2, 525315, 4, 525317, 6, 525319, 256, 2100481, 1050882, 2101507, 2101508, 4202757, 262, 263, 1051136, 513, 1576450, 515, 1576452, 517, 3152390, 519, 768, 769, 770, 526083, 526084, 773, 774, 1051399, 65536, 65537, 65538, 65539, 590852, 1641477, 590854, 2165767, 65792, 3217665, 3742978, 3742979, 4793604, 65797, 65798, 1641735, 1116672, 1116673, 66050, 66051, 66052, 66053, 1641990, 66055, 1116928, 3742465, 3743490, 1116931, 591620, 66309, 66310, 66311, 131072, 131073, 656386, 656387, 1181700, 1181701, 5909518, 131079, 656640, 1707265, 3808514, 1707267, 131332, 1707269, 4859142, 2231559, 656896, 131585, 131586, 131587, 2758148, 1707525, 1182214, 1182215, 2233088, 131841, 1707778, 657155, 131844, 1707781, 1182470, 131847, 721920, 196609, 196610, 1247235, 1247236, 196613, 196614, 1247239, 1247488, 1772801, 1772802, 2298115, 196868, 1772805, 1772806, 1247495, 1773056, 1773057, 1247746, 3874307, 1773060, 1773061, 197126, 722439, 1773312, 722689, 1773314, 3349251, 197380, 197381, 722694, 197383];
    }
    if (frame < 43) {
        if (frame < 41) {
            return [-1, 1, 2, 525315, 4, 525317, 6, 525319, 256, 2101505, 526594, 2101507, 1576196, 4202757, 262, 263, 1576448, 513, 1576450, 515, 1051140, 517, 3152390, 519, 768, 769, 770, 526083, 526084, 773, 774, 1051399, 65536, 65537, 65538, 65539, 590852, 1641477, 590854, 2166791, 65792, 2692353, 3217666, 3742979, 4793604, 65797, 65798, 1641735, 591360, 1116673, 66050, 66051, 66052, 66053, 1641990, 66055, 1116928, 3743489, 3218178, 1116931, 591620, 66309, 66310, 66311, 131072, 131073, 656386, 656387, 1181700, 1181701, 5384198, 131079, 656640, 1707265, 4332802, 1707267, 131332, 1707269, 4859142, 2756871, 656896, 131585, 131586, 131587, 2757124, 1706501, 1182214, 1182215, 2233088, 131841, 1707778, 657155, 131844, 2233093, 1707782, 131847, 721920, 721921, 196610, 1247235, 1247236, 196613, 196614, 1247239, 1247488, 1772801, 1772802, 2298115, 196868, 1772805, 1772806, 1247495, 1773056, 1247745, 1247746, 3874307, 1773060, 1773061, 197126, 722439, 1248000, 722689, 1773314, 3874563, 197380, 197381, 722694, 197383];
        }
        if (frame < 42) {
            return [-1, 1, 2, 525315, 4, 525317, 6, 525319, 256, 2101505, 525570, 2101507, 1576196, 4202757, 262, 263, 1576448, 513, 1576450, 515, 1051140, 517, 3152390, 519, 768, 769, 770, 526083, 526084, 773, 774, 1051399, 65536, 65537, 65538, 65539, 590852, 1641477, 590854, 2166791, 65792, 2167041, 2691330, 3217667, 4793604, 65797, 65798, 1641735, 591360, 1116673, 66050, 66051, 66052, 66053, 1641990, 66055, 1116928, 3743489, 2692866, 1116931, 591620, 66309, 66310, 66311, 131072, 131073, 656386, 656387, 1181700, 1181701, 4858886, 131079, 656640, 1707265, 4333826, 1707267, 131332, 1707269, 4859142, 2757895, 656896, 131585, 131586, 131587, 2232836, 1182213, 1182214, 1182215, 2233088, 131841, 1182466, 657155, 131844, 2758405, 2233094, 131847, 721920, 721921, 196610, 1247235, 1247236, 196613, 196614, 1247239, 1772800, 2298113, 1247490, 2298115, 196868, 2298117, 2298118, 1247495, 1773056, 1247745, 1773058, 3874307, 1773060, 1773061, 197126, 722439, 1248000, 722689, 1248002, 4399875, 197380, 197381, 722694, 197383];
        }
        return [-1, 1, 2, 525315, 4, 525317, 6, 7, 256, 2101505, 525570, 2625795, 1576196, 4728069, 262, 263, 1576448, 513, 1576450, 515, 1051140, 517, 3152390, 519, 768, 769, 770, 526083, 526084, 773, 774, 1051399, 65536, 65537, 65538, 65539, 590852, 1641477, 590854, 2166791, 65792, 1116417, 2166018, 2692355, 4793604, 65797, 65798, 1641735, 591360, 1641985, 66050, 66051, 66052, 66053, 1641990, 66055, 1116928, 3743489, 2167554, 591619, 66308, 66309, 66310, 66311, 131072, 131073, 656386, 656387, 1181700, 1181701, 4858886, 131079, 656640, 1707265, 4859138, 1707267, 131332, 2232581, 5383430, 3283207, 655872, 131585, 131586, 131587, 2232836, 1182213, 1182214, 1182215, 2233088, 131841, 1182466, 131843, 131844, 3283717, 2758406, 131847, 721920, 721921, 196610, 1247235, 721924, 196613, 196614, 1247239, 1772800, 2298113, 1247490, 2822403, 196868, 2298117, 2298118, 1247495, 1773056, 722433, 2298370, 3874307, 1773060, 1773061, 197126, 722439, 1248000, 197377, 1248002, 4925187, 197380, 197381, 722694, 197383];
    }
    if (frame < 44) {
        return [-1, 1, 2, 524291, 4, 525317, 6, 7, 256, 2101505, 525570, 2625795, 1050884, 4202757, 262, 263, 1576448, 513, 1051138, 515, 1051140, 517, 3152390, 519, 768, 769, 770, 526083, 526084, 773, 774, 1051399, 65536, 65537, 65538, 65539, 590852, 1641477, 65542, 2166791, 65792, 1116417, 1641730, 2692355, 4268292, 65797, 65798, 1641735, 591360, 1116673, 66050, 66051, 66052, 66053, 1640966, 66055, 1116928, 3743489, 2167554, 591619, 66308, 66309, 66310, 66311, 131072, 131073, 1181698, 656387, 1181700, 1707013, 3808262, 131079, 656640, 1707265, 4333826, 1707267, 131332, 2232581, 4859142, 3808519, 131584, 131585, 131586, 131587, 2232836, 1182213, 656902, 1182215, 2233088, 131841, 1182466, 131843, 131844, 3809029, 2233094, 131847, 721920, 721921, 196610, 1247235, 721924, 196613, 196614, 1247239, 1772800, 2298113, 722178, 2822403, 196868, 2823429, 2298118, 1247495, 1773056, 722433, 1773058, 3874307, 1248772, 1773061, 197126, 722439, 1248000, 197377, 722690, 5450499, 197380, 197381, 1248006, 197383];
    }
    if (frame < 45) {
        return [-1, 1, 2, 3, 4, 525317, 6, 7, 256, 2101505, 525570, 2625795, 1050884, 4202757, 262, 263, 1576448, 513, 1051138, 515, 1051140, 517, 3152390, 519, 768, 769, 770, 526083, 526084, 773, 774, 1051399, 65536, 65537, 65538, 65539, 590852, 1116165, 65542, 2166791, 65792, 1116417, 1641730, 2167043, 3742980, 65797, 65798, 1641735, 591360, 1116673, 66050, 66051, 66052, 66053, 1116678, 66055, 1116928, 4267777, 1642242, 591619, 66308, 66309, 66310, 66311, 131072, 131073, 1181698, 656387, 1181700, 1707013, 2757638, 131079, 656640, 1707265, 4333826, 1707267, 131332, 2232581, 4858118, 4332807, 131584, 131585, 131586, 131587, 2232836, 1182213, 656902, 656903, 2233088, 131841, 1182466, 131843, 131844, 4334341, 1707782, 656135, 721920, 721921, 196610, 1247235, 721924, 196613, 196614, 1247239, 1772800, 2298113, 722178, 2822403, 196868, 3347717, 2298118, 1247495, 1772032, 722433, 1773058, 3874307, 1247748, 1773061, 197126, 722439, 722688, 197377, 722690, 5975819, 197380, 197381, 1248006, 197383];
    }
    return [-1, 1, 2, 3, 4, 525317, 6, 7, 256, 2101505, 525570, 2101507, 1050884, 3677445, 262, 263, 1051136, 513, 1051138, 515, 525828, 517, 3676678, 519, 768, 769, 770, 526083, 526084, 773, 774, 1051399, 65536, 65537, 65538, 65539, 590852, 1116165, 65542, 2166791, 65792, 1116417, 1116418, 2167043, 3217668, 65797, 65798, 1641735, 591360, 1116673, 66050, 66051, 66052, 66053, 1116678, 66055, 1116928, 4267777, 1642242, 591619, 66308, 66309, 66310, 66311, 131072, 131073, 1181698, 656387, 656388, 2232325, 1707014, 131079, 656640, 1181953, 4333826, 1707267, 131332, 2232581, 4333830, 4333831, 131584, 131585, 131586, 131587, 2232836, 1182213, 656902, 656903, 2233088, 131841, 1182466, 131843, 131844, 4859653, 1182470, 656135, 721920, 721921, 196610, 1247235, 721924, 196613, 196614, 1772551, 1772800, 2298113, 722178, 2822403, 196868, 3348741, 2298118, 1247495, 1247744, 722433, 1773058, 3874307, 1247748, 1773061, 197126, 722439, 722688, 197377, 722690, 6501131, 197380, 197381, 1248006, 197383];
}

(:extendedCode)
function ray5(frame as Number) as Array<Number> {
    if (frame < 23) {
        if (frame < 11) {
            if (frame < 5) {
                if (frame < 2) {
                    if (frame < 1) {
                        return [-1, 1, 1574914, 3, 4, 5, 1575942, 7, 256, 525569, 258, 3152131, 260, 2101509, 262, 263, 1051136, 525825, 3152386, 1051139, 1051140, 3676677, 518, 2101767, 1576704, 769, 770, 3677955, 1051396, 773, 2102022, 526087, 590848, 65537, 590850, 65539, 590852, 4793349, 65542, 65543, 65792, 1641729, 2692354, 65795, 2167044, 65797, 65798, 65799, 1641984, 2692609, 591362, 1641987, 66052, 66053, 2167302, 591367, 66304, 2167553, 1642242, 2167555, 2167556, 591621, 591622, 66311, 1181696, 131073, 3808258, 131075, 2232324, 656389, 2757638, 131079, 131328, 2232577, 2232578, 656643, 2757892, 656645, 2232582, 656647, 656896, 2232833, 131586, 1182211, 1182212, 131589, 1707526, 131591, 1707776, 131841, 131842, 2758403, 1707780, 1707781, 2758406, 657159, 196608, 2823169, 196610, 1772547, 721924, 1247237, 721926, 721927, 1772800, 2823425, 2823426, 196867, 722180, 4924677, 1772806, 1772807, 1247744, 3348993, 1773058, 1247747, 197124, 722437, 197126, 1773063, 722688, 722689, 5449474, 197379, 3873540, 3349253, 1773318, 197383];
                    }
                    return [-1, 1, 1574914, 3, 4, 5, 1575942, 7, 256, 525569, 258, 3152131, 260, 2101509, 262, 263, 1051136, 525825, 3152386, 1051139, 1051140, 3152389, 518, 2101767, 1576704, 769, 770, 3677955, 2102020, 773, 2102022, 526087, 590848, 65537, 590850, 65539, 1116164, 4793349, 65542, 65543, 65792, 2167041, 2692354, 65795, 2167044, 65797, 65798, 65799, 1641984, 2692609, 591362, 1641987, 66052, 66053, 2692614, 1116679, 66304, 2167553, 1642242, 2167555, 2167556, 591621, 591622, 591623, 1181696, 131073, 3282946, 131075, 2232324, 656389, 3281926, 131079, 131328, 2757889, 2757890, 656643, 2757892, 656645, 2756870, 656647, 1182208, 2758145, 131586, 1182211, 1182212, 131589, 1707526, 131591, 1707776, 131841, 131842, 2758403, 1707780, 1707781, 2758406, 657159, 196608, 2823169, 196610, 2297859, 721924, 1771525, 721926, 721927, 1772800, 3874049, 2823426, 196867, 722180, 4924677, 1772806, 2823431, 1773056, 3348993, 1773058, 1247747, 197124, 722437, 197126, 1773063, 722688, 722689, 4399874, 197379, 3874564, 3349253, 2298630, 721671];
                }
                if (frame < 3) {
                    return [-1, 1, 1050626, 3, 4, 5, 1575942, 7, 256, 525569, 258, 2626819, 260, 2626821, 262, 263, 1051136, 525825, 3152386, 1051139, 1051140, 3152389, 518, 2101767, 1576704, 769, 770, 3677955, 3152644, 773, 2102022, 526087, 1116160, 65537, 590850, 65539, 1116164, 4793349, 65542, 65543, 65792, 2692353, 2167042, 65795, 2692356, 65797, 65798, 65799, 1641984, 2691585, 591362, 1116675, 66052, 66053, 3743238, 1116679, 66304, 2167553, 1642242, 2692867, 2167556, 591621, 591622, 591623, 1707008, 131073, 3282946, 131075, 2232324, 656389, 3282950, 131079, 131328, 3283201, 2757890, 656643, 2232580, 656645, 2757894, 656647, 1182208, 3283457, 131586, 1182211, 1182212, 131589, 1707526, 131591, 1707776, 131841, 131842, 3283715, 1707780, 2233093, 3283718, 657159, 196608, 2823169, 196610, 2823171, 721924, 1772549, 721926, 721927, 1772800, 4924673, 2823426, 196867, 722180, 4924677, 1772806, 3874055, 1773056, 3348993, 1773058, 1247747, 197124, 1247749, 197126, 1773063, 722688, 722689, 3349250, 197379, 3874564, 3349253, 2298630, 722695];
                }
                if (frame < 4) {
                    return [-1, 1, 1050626, 3, 4, 5, 2101254, 7, 256, 525569, 258, 2626819, 260, 3152133, 262, 263, 1576448, 525825, 3152386, 1576451, 1051140, 3151365, 518, 2100743, 1576704, 769, 770, 3152643, 4203268, 773, 2102022, 526087, 1116160, 65537, 590850, 65539, 1641476, 4793349, 589830, 65543, 65792, 2692353, 1641730, 65795, 2692356, 65797, 65798, 65799, 1641984, 2167297, 1116674, 1116675, 66052, 66053, 4792838, 1116679, 66304, 2167553, 1642242, 2692867, 1642244, 591621, 591622, 591623, 1707008, 131073, 2757634, 131075, 2232324, 656389, 3282950, 131079, 131328, 3808513, 3283202, 656643, 2232580, 131333, 3283206, 656647, 1182208, 3808769, 131586, 1182211, 1182212, 131589, 1707526, 131591, 1707776, 131841, 131842, 3283715, 1707780, 2233093, 3283718, 657159, 196608, 2823169, 196610, 2823171, 721924, 1772549, 721926, 721927, 1772800, 5975305, 2822402, 196867, 722180, 4924677, 1771782, 4923655, 1773056, 3348993, 1773058, 1247747, 197124, 1247749, 197126, 1773063, 722688, 722689, 2298626, 197379, 3874564, 2823941, 2823942, 722695];
                }
                return [-1, 1, 1050626, 3, 4, 5, 2626566, 7, 256, 1050881, 258, 2626819, 260, 3152133, 262, 263, 1576448, 1051137, 3152386, 1576451, 1051140, 2627077, 518, 1576455, 1576704, 769, 770, 3152643, 3152644, 773, 2102022, 526087, 1116160, 590849, 590850, 65539, 2692100, 4793349, 590854, 65543, 65792, 2691329, 1641730, 65795, 2692356, 65797, 65798, 65799, 1641984, 2167297, 1116674, 1116675, 66052, 66053, 3743238, 1116679, 66304, 2167553, 1642242, 3218179, 2167556, 1116933, 591622, 591623, 2232320, 131073, 2757634, 131075, 2232324, 1181701, 3282950, 131079, 131328, 4333825, 4332802, 1181955, 2232580, 131333, 3808518, 656647, 1706496, 3808769, 131586, 1182211, 1182212, 131589, 1707526, 131591, 1707776, 131841, 131842, 3283715, 1707780, 2233093, 3283718, 657159, 196608, 2823169, 196610, 2823171, 721924, 2296837, 721926, 721927, 2823424, 5449985, 2298114, 196867, 722180, 4924677, 1247494, 3348743, 2298368, 3348993, 1773058, 1247747, 197124, 1773061, 197126, 2298375, 722688, 722689, 2823938, 197379, 3873540, 3348229, 3348230, 722695];
            }
            if (frame < 8) {
                if (frame < 6) {
                    return [-1, 1, 1050626, 3, 4, 5, 3151878, 7, 256, 1050881, 258, 2101507, 260, 3152133, 262, 263, 1576448, 1051137, 3152386, 1576451, 1575428, 2627077, 518, 1576455, 1576704, 769, 770, 2627331, 2102020, 773, 2100998, 526087, 1116160, 590849, 1115138, 65539, 3217412, 4793349, 590854, 65543, 65792, 2167041, 1116418, 65795, 2692356, 65797, 65798, 65799, 1641984, 2167297, 1641986, 1641987, 66052, 66053, 2692614, 1116679, 66304, 2167553, 1642242, 3218179, 2167556, 1116933, 591622, 591623, 2232320, 131073, 2232322, 131075, 2232324, 1181701, 2757638, 131079, 131328, 4859137, 4859138, 1181955, 2232580, 131333, 3808518, 656647, 1707520, 3808769, 131586, 1182211, 1182212, 131589, 1706502, 131591, 2232064, 131841, 131842, 3283715, 1707780, 2233093, 3808006, 1181447, 196608, 2823169, 196610, 2297859, 721924, 2297861, 721926, 721927, 3348736, 4924673, 2298114, 196867, 722180, 4399365, 1247494, 2298119, 2823680, 2823681, 1773058, 1772035, 197124, 1773061, 197126, 2298375, 722688, 722689, 3349250, 197379, 3349252, 3349253, 3349254, 722695];
                }
                if (frame < 7) {
                    return [-1, 1, 1050626, 3, 4, 5, 3677190, 7, 256, 1050881, 258, 2101507, 260, 3676421, 262, 263, 1576448, 1051137, 3152386, 1576451, 1576452, 2101765, 518, 1576455, 1576704, 769, 770, 2627331, 1051396, 773, 1576710, 526087, 1116160, 590849, 1116162, 65539, 4268036, 4268037, 590854, 65543, 65792, 1641729, 1116418, 65795, 2167044, 591109, 65798, 65799, 1641984, 1641985, 2167298, 1641987, 66052, 66053, 1641990, 1641991, 66304, 2167553, 1642242, 3218179, 2167556, 1116933, 591622, 591623, 2757632, 131073, 2232322, 131075, 2232324, 1181701, 2757638, 131079, 131328, 5384449, 5909770, 1181955, 2232580, 131333, 4333830, 656647, 1707520, 3808769, 131586, 1182211, 1182212, 131589, 1182214, 131591, 2232064, 131841, 131842, 3809027, 1707780, 2757381, 3809030, 1182471, 196608, 2823169, 721922, 2297859, 721924, 2297861, 721926, 1247239, 3874048, 4399361, 2298114, 196867, 722180, 4399365, 1247494, 1247495, 2823680, 2823681, 1773058, 1773059, 197124, 2298373, 197126, 2823687, 722688, 722689, 3874562, 197379, 2823940, 3349253, 3874566, 722695];
                }
                return [-1, 1, 1050626, 3, 4, 5, 3151878, 7, 256, 1576193, 258, 2101507, 260, 3152133, 262, 263, 1576448, 1051137, 3152386, 1576451, 1576452, 2101765, 518, 1576455, 1576704, 769, 770, 2102019, 1051396, 773, 2627334, 526087, 590848, 1116161, 1116162, 65539, 3217412, 3742725, 590854, 65543, 65792, 1641729, 1116418, 65795, 2692356, 591109, 65798, 65799, 1640960, 2692609, 2692610, 2167299, 66052, 66053, 2167302, 1641991, 66304, 2167553, 1642242, 3743491, 2692868, 1116933, 591622, 1116935, 2757632, 131073, 2232322, 131075, 2232324, 1181701, 2757638, 131079, 131328, 4859137, 5908746, 1181955, 3283204, 131333, 3808518, 656647, 1707520, 3808769, 131586, 1182211, 1182212, 131589, 1182214, 131591, 2233088, 131841, 131842, 3283715, 1707780, 2758405, 3283718, 1182471, 196608, 2823169, 721922, 2297859, 721924, 2297861, 721926, 1247239, 3348736, 3873025, 1772802, 196867, 1247492, 3874053, 1247494, 1247495, 2298368, 2823681, 1773058, 1773059, 197124, 2823685, 197126, 3347975, 722688, 722689, 4399874, 197379, 3348228, 3349253, 3873542, 722695];
            }
            if (frame < 9) {
                return [-1, 1, 1050626, 3, 4, 5, 2626566, 7, 256, 2101505, 258, 2101507, 260, 3152133, 262, 263, 1576448, 1051137, 3152386, 1576451, 1576452, 2101765, 518, 1576455, 1576704, 769, 770, 2102019, 1051396, 526085, 3677958, 526087, 590848, 1116161, 1116162, 65539, 2166788, 3742725, 590854, 65543, 65792, 1641729, 1116418, 65795, 2692356, 591109, 65798, 65799, 1116672, 3217921, 3217922, 2167299, 66052, 66053, 2167302, 1641991, 66304, 2167553, 1642242, 4268803, 3743492, 1642245, 591622, 1116935, 2757632, 131073, 2232322, 131075, 2232324, 1181701, 3282950, 656391, 131328, 4859137, 5384450, 1181955, 4333828, 656645, 3808518, 656647, 2232832, 3808769, 131586, 1182211, 1182212, 131589, 1182214, 131591, 2233088, 131841, 131842, 3283715, 1707780, 2758405, 3283718, 1182471, 196608, 2823169, 721922, 2297859, 721924, 2822149, 721926, 1247239, 2298112, 2823425, 1772802, 196867, 1247492, 3348741, 1247494, 1247495, 2298368, 2823681, 1773058, 1773059, 197124, 3347973, 197126, 3348999, 722688, 198401, 4399874, 197379, 3349252, 3348229, 3349254, 722695];
            }
            if (frame < 10) {
                return [-1, 1, 525314, 3, 4, 5, 2626566, 7, 256, 2101505, 258, 2101507, 260, 2626821, 262, 263, 1576448, 1051137, 3676674, 1576451, 1576452, 2101765, 518, 1576455, 1576704, 526081, 770, 1576707, 526084, 526085, 4728582, 526087, 590848, 1641473, 1641474, 65539, 1641476, 3217413, 590854, 65543, 65792, 1116417, 1116418, 65795, 3216644, 1116421, 65798, 65799, 1116672, 3743233, 3743234, 2692611, 66052, 66053, 2691590, 1641991, 66304, 2167553, 2166530, 4794115, 4268804, 1642245, 591622, 1116935, 3282944, 131073, 2232322, 131075, 2231300, 1181701, 3282950, 656391, 131328, 4859137, 5384450, 1181955, 5384452, 656645, 3283206, 656647, 2232832, 3808769, 131586, 1182211, 1182212, 131589, 1182214, 131591, 2233088, 131841, 131842, 3283715, 2233092, 3282693, 2758406, 1182471, 196608, 2822145, 721922, 2297859, 721924, 2823173, 721926, 1247239, 1772800, 2298113, 1772802, 196867, 1247492, 3347717, 1772806, 1247495, 1773056, 2823681, 2297346, 1773059, 197124, 3348997, 197126, 3874311, 722688, 197377, 4925186, 197379, 3349252, 2823941, 3349254, 722695];
            }
            return [-1, 1, 525314, 3, 4, 5, 2101254, 7, 256, 2101505, 258, 2101507, 260, 2101509, 525574, 263, 1576448, 1051137, 3677698, 1576451, 1576452, 2101765, 518, 1576455, 1576704, 526081, 770, 1576707, 1576708, 526085, 3677958, 526087, 590848, 1641473, 1641474, 65539, 1641476, 2692101, 1116166, 65543, 65792, 1640705, 1116418, 65795, 2692356, 1116421, 65798, 65799, 1116672, 4268545, 4268546, 2167299, 66052, 66053, 3217926, 1641991, 66304, 3218177, 1642242, 4268803, 4794116, 1642245, 591622, 1642247, 2757632, 131073, 2232322, 131075, 2757636, 1181701, 3808262, 656391, 131328, 3808513, 4859138, 1181955, 4333828, 656645, 2757894, 656647, 2232832, 4334081, 131586, 1182211, 1182212, 131589, 1182214, 656903, 2233088, 131841, 131842, 2758403, 2233092, 3283717, 2758406, 1182471, 196608, 2822145, 721922, 2297859, 1247236, 2297861, 721926, 1247239, 1772800, 2823425, 1772802, 196867, 1772804, 2823429, 1772806, 1772807, 1773056, 2822657, 2297346, 1773059, 197124, 3874309, 197126, 3874311, 722688, 197377, 4399874, 197379, 3349252, 2823941, 2823942, 722695];
        }
        if (frame < 17) {
            if (frame < 14) {
                if (frame < 12) {
                    return [-1, 1, 525314, 3, 4, 5, 2100230, 7, 256, 2101505, 258, 2101507, 260, 1577221, 525574, 263, 1576448, 1051137, 3677698, 1576451, 1576452, 2626053, 518, 1051143, 1576704, 526081, 770, 1576707, 2627332, 526085, 2627334, 526087, 590848, 2166785, 2166786, 65539, 1641476, 2166789, 1641478, 65543, 65792, 1640705, 1116418, 65795, 2167044, 1641733, 65798, 65799, 1116672, 4793857, 4793858, 1641987, 66052, 66053, 3743238, 1641991, 66304, 4793089, 1642242, 3743491, 5318404, 1642245, 591622, 2167559, 2232320, 131073, 2232322, 131075, 3282948, 1181701, 3808262, 1181703, 131328, 3283201, 4332802, 1181955, 3283204, 656645, 2232582, 656647, 2758144, 4334081, 131586, 1182211, 1182212, 131589, 1182214, 656903, 2233088, 131841, 131842, 2758403, 2758404, 3283717, 2233094, 1182471, 196608, 2297857, 721922, 2297859, 1247236, 2297861, 721926, 1247239, 1771776, 2823425, 1772802, 196867, 2298116, 2823429, 2298118, 1772807, 1773056, 2298369, 2297346, 1773059, 197124, 3874309, 197126, 3874311, 1246976, 197377, 3874562, 197379, 3349252, 2823941, 2298630, 722695];
                }
                if (frame < 13) {
                    return [-1, 1, 525314, 3, 4, 5, 1575942, 7, 256, 2101505, 258, 1576195, 260, 1576197, 525574, 263, 1576448, 1051137, 3677698, 1576451, 1576452, 2626053, 518, 1051143, 1576704, 1051393, 770, 1051395, 3677956, 526085, 1576710, 526087, 590848, 2692097, 2166786, 65539, 1641476, 2166789, 2166790, 65543, 65792, 1640705, 1116418, 65795, 2166020, 2167045, 65798, 65799, 1116672, 5318145, 4793858, 1641987, 66052, 66053, 4268550, 1641991, 66304, 5844745, 1642242, 3217155, 5319428, 1642245, 591622, 2167559, 2232320, 131073, 1707010, 131075, 3808260, 1181701, 3808262, 1181703, 131328, 2232577, 3283202, 656643, 2232580, 656645, 1707270, 656647, 3282432, 4859393, 131586, 1182211, 1182212, 131589, 1182214, 656903, 2233088, 131841, 131842, 2233091, 3283716, 3809029, 2233094, 1182471, 196608, 2297857, 721922, 2297859, 1247236, 2297861, 721926, 1247239, 1771776, 3348737, 2298114, 196867, 2823428, 2823429, 2823430, 1772807, 1773056, 2298369, 2297346, 1773059, 197124, 4399621, 197126, 3874311, 1248000, 197377, 3874562, 722691, 3349252, 2823941, 1773318, 722695];
                }
                return [-1, 1, 525314, 3, 4, 5, 1575942, 7, 256, 2101505, 258, 1576195, 260, 1050885, 1050886, 263, 2101760, 1576449, 3677698, 1576451, 1576452, 2626053, 518, 1051143, 1576704, 1051393, 770, 1051395, 3152644, 1050373, 1576710, 526087, 590848, 2692097, 2692098, 65539, 2165764, 1641477, 2165766, 65543, 65792, 1116417, 591106, 591107, 2167044, 1641733, 65798, 65799, 1116672, 4793857, 4268546, 1641987, 66052, 66053, 3743238, 1641991, 66304, 4794113, 2166530, 3217155, 5319428, 1642245, 591622, 2692871, 1707008, 131073, 2232322, 131075, 3282948, 1181701, 3808262, 1707015, 131328, 2232577, 3282178, 1181955, 2232580, 656645, 1181958, 656647, 3282432, 4334081, 131586, 1182211, 1182212, 131589, 1181190, 656903, 2233088, 131841, 131842, 2233091, 3809028, 4333317, 2232070, 1182471, 196608, 2297857, 1247234, 2823171, 1772548, 3348485, 721926, 1772551, 1771776, 3348737, 2298114, 196867, 3874052, 2823429, 2298118, 2298119, 1773056, 2298369, 2298370, 1773059, 197124, 3874309, 197126, 3348999, 1248000, 197377, 4399874, 722691, 3349252, 2823941, 1773318, 722695];
            }
            if (frame < 15) {
                return [-1, 1, 525314, 3, 4, 5, 2101254, 7, 256, 1576193, 258, 1576195, 260, 1050885, 1050886, 263, 2627072, 2101761, 4203010, 1576451, 1576452, 2101765, 518, 1051143, 1576704, 1576705, 770, 1051395, 2627332, 1051397, 1576710, 526087, 590848, 2691073, 2692098, 65539, 2166788, 1641477, 1641478, 65543, 65792, 1116417, 591106, 591107, 2167044, 1641733, 65798, 65799, 1116672, 4268545, 4267522, 1641987, 66052, 66053, 3216902, 1641991, 66304, 3742465, 2167554, 3218179, 5319428, 1642245, 591622, 3218183, 1707008, 131073, 2232322, 131075, 2232324, 1705989, 3808262, 2232327, 656640, 1707265, 2757890, 1181955, 2757892, 656645, 1181958, 656647, 3282432, 3807745, 131586, 1182211, 1182212, 131589, 656902, 656903, 2233088, 131841, 131842, 2233091, 4334340, 4334341, 1707782, 1707783, 196608, 2297857, 1772546, 3872771, 1772548, 4399109, 721926, 1772551, 1247488, 3348737, 2297090, 196867, 4399364, 2823429, 2298118, 2298119, 1773056, 2298369, 2298370, 1773059, 197124, 3874309, 197126, 3347975, 1248000, 197377, 4925186, 722691, 3349252, 2823941, 1248006, 1248007];
            }
            if (frame < 16) {
                return [-1, 1, 525314, 3, 4, 5, 2101254, 7, 256, 1576193, 258, 1576195, 260, 525573, 1576198, 263, 3152384, 2627073, 4203010, 1576451, 1575428, 2101765, 518, 1051143, 1576704, 1576705, 526082, 1051395, 2102020, 1051397, 1576710, 526087, 65536, 2691073, 2692098, 65539, 2692100, 1641477, 1641478, 65543, 65792, 1116417, 591106, 591107, 2167044, 1641733, 65798, 65799, 1116672, 4267521, 3742210, 1641987, 66052, 66053, 2167302, 1641991, 66304, 2167553, 2167554, 3218179, 4794116, 1642245, 591622, 3743495, 1707008, 131073, 2232322, 131075, 1707012, 1707013, 3808262, 3281927, 656640, 1181953, 2232578, 1181955, 2757892, 656645, 656646, 1180935, 3282432, 2758145, 131586, 1182211, 1182212, 131589, 656902, 1182215, 2233088, 131841, 131842, 2233091, 4858628, 4859653, 1707782, 1707783, 196608, 2297857, 2296834, 4399107, 2297860, 5449733, 721926, 1772551, 1247488, 3348737, 1772802, 196867, 5449988, 2823429, 1772806, 2298119, 1773056, 2299393, 2822658, 1773059, 197124, 3348997, 197126, 2823687, 1248000, 197377, 5450498, 722691, 3349252, 2823941, 722694, 1248007];
            }
            return [-1, 1, 2, 3, 4, 5, 2626566, 7, 256, 1576193, 258, 1576195, 260, 525573, 1576198, 263, 2627072, 2627073, 4203010, 1576451, 2101764, 2101765, 518, 1051143, 1576704, 1576705, 526082, 526083, 2626308, 1576709, 1576710, 526087, 65536, 2692097, 2692098, 65539, 2692100, 1641477, 1641478, 65543, 65792, 1116417, 591106, 591107, 2167044, 2167045, 65798, 65799, 1116672, 4267521, 2692610, 1641987, 66052, 66053, 2167302, 1641991, 66304, 2692865, 2692866, 3218179, 4268804, 1642245, 591622, 3743495, 1707008, 131073, 2232322, 656387, 1707012, 1707013, 3807238, 2757639, 656640, 1181953, 2232578, 1181955, 3808516, 656645, 656646, 1181959, 3283456, 3283457, 131586, 1182211, 1182212, 131589, 656902, 1182215, 2233088, 131841, 657154, 2233091, 4334340, 4334341, 1707782, 2232071, 196608, 2297857, 2297858, 3873795, 2823172, 4398085, 721926, 1772551, 1247488, 3348737, 2298114, 196867, 5449996, 2823429, 1772806, 2298119, 1773056, 2823681, 3348994, 1773059, 197124, 2823685, 197126, 2298375, 1773312, 197377, 4925186, 722691, 3874564, 2298629, 722694, 1248007];
        }
        if (frame < 20) {
            if (frame < 18) {
                return [-1, 1, 2, 3, 4, 5, 3151878, 7, 256, 1575169, 258, 1576195, 260, 525573, 1576198, 263, 2101760, 2101761, 4203010, 1576451, 2627076, 2101765, 518, 1051143, 1576704, 1051393, 526082, 526083, 3151620, 2102021, 1051398, 526087, 65536, 2692097, 2166786, 65539, 2692100, 1116165, 1641478, 65543, 65792, 591105, 591106, 1116419, 2167044, 2692357, 65798, 65799, 1116672, 4267521, 2167298, 1641987, 66052, 66053, 1641990, 1641991, 66304, 2692865, 3218178, 3743491, 3218180, 1642245, 591622, 4268807, 1707008, 131073, 2232322, 1181699, 1707012, 1707013, 3282950, 2232327, 656640, 1181953, 2232578, 1181955, 4333828, 656645, 656646, 1181959, 3283456, 3283457, 131586, 1182211, 1182212, 131589, 656902, 1707527, 2233088, 131841, 657154, 2233091, 4333316, 3283717, 1707782, 2233095, 196608, 2822145, 2297858, 3348483, 3348484, 2823173, 721926, 1772551, 1247488, 3873025, 2298114, 196867, 5974284, 2823429, 1772806, 1772807, 1773056, 2823681, 3874306, 1773059, 197124, 2298373, 197126, 2298375, 2298624, 197377, 4925186, 722691, 3874564, 2298629, 722694, 1248007];
            }
            if (frame < 19) {
                return [-1, 1, 2, 525315, 525316, 5, 3677190, 7, 256, 1050881, 258, 1050883, 260, 525573, 2101510, 263, 1576448, 2100737, 4203010, 1576451, 3676676, 2626053, 525830, 525831, 1576704, 1051393, 1051394, 526083, 3152644, 3151621, 1051398, 1051399, 65536, 3216385, 2165762, 65539, 2692100, 1116165, 1641478, 65543, 65792, 591105, 65794, 1116419, 2167044, 3217669, 65798, 65799, 1116672, 4267521, 1641986, 1641987, 66052, 66053, 1641990, 1641991, 66304, 3218177, 3743490, 3743491, 2167556, 1642245, 1116934, 4268807, 1707008, 131073, 1707010, 1181699, 1707012, 2232325, 3282950, 2231303, 1181952, 1181953, 2232578, 1181955, 4859140, 656645, 656646, 1181959, 3808768, 3808769, 131586, 1182211, 1182212, 131589, 656902, 2232839, 2233088, 131841, 1182466, 2233091, 3809028, 2758405, 1707782, 2233095, 196608, 2822145, 2822146, 2297859, 3873796, 1772549, 721926, 1772551, 1246464, 3873025, 2298114, 196867, 5975308, 2823429, 1772806, 1772807, 1247744, 2823681, 4924930, 1773059, 197124, 1773061, 197126, 2298375, 2298624, 197377, 4399874, 722691, 3874564, 2298629, 722694, 1248007];
            }
            return [-1, 1, 2, 525315, 525316, 5, 3677190, 7, 256, 1050881, 258, 1050883, 260, 525573, 2101510, 263, 1576448, 2101761, 4201986, 2101763, 2627076, 2627077, 525830, 525831, 1576704, 1051393, 1051394, 526083, 2627332, 3152645, 1051398, 1051399, 65536, 2692097, 1641474, 65539, 2692100, 1116165, 1641478, 65543, 65792, 591105, 65794, 1641731, 2167044, 2692357, 65798, 65799, 1116672, 3743233, 1641986, 1641987, 66052, 66053, 1641990, 2167303, 66304, 3218177, 3743490, 3743491, 2167556, 1642245, 1116934, 4268807, 1705984, 131073, 2232322, 1707011, 1707012, 2232325, 3282950, 2757639, 1707264, 1706241, 2232578, 656643, 4333828, 656645, 656646, 1707271, 2758144, 3283457, 131586, 1182211, 1182212, 131589, 656902, 2232839, 2233088, 131841, 1182466, 2233091, 3283716, 2757381, 1707782, 2233095, 196608, 2823169, 2297858, 2297859, 4398084, 1772549, 721926, 1772551, 722176, 3348737, 2298114, 196867, 4924676, 2823429, 1772806, 2298119, 1247744, 3348993, 4399618, 1773059, 197124, 1773061, 197126, 2298375, 2823936, 197377, 3874562, 722691, 3873540, 2298629, 722694, 1248007];
        }
        if (frame < 21) {
            return [-1, 1, 2, 1050627, 525316, 5, 3151878, 7, 256, 1050881, 258, 1050883, 260, 525573, 2626822, 263, 1576448, 2101761, 4201986, 2627075, 2101764, 2627077, 1051142, 525831, 1576704, 1051393, 1576706, 526083, 2102020, 3152645, 1051398, 1051399, 65536, 2166785, 1116162, 65539, 2691076, 1116165, 1641478, 65543, 591104, 591105, 65794, 2167043, 2167044, 2692357, 65798, 591111, 1116672, 3217921, 1116674, 1641987, 66052, 66053, 1641990, 2167303, 66304, 3218177, 4268802, 3743491, 2167556, 1642245, 1116934, 4268807, 1181696, 656385, 2232322, 1707011, 1181700, 2757637, 3282950, 3282951, 1707264, 1707265, 2232578, 656643, 3283204, 656645, 656646, 1707271, 2232832, 2758145, 131586, 1182211, 1182212, 131589, 131590, 2231815, 1707776, 131841, 1182466, 2233091, 2758404, 2233093, 2233094, 1707783, 196608, 2823169, 2297858, 1772547, 4399108, 1772549, 721926, 1772551, 722176, 3347713, 2298114, 196867, 4399364, 2298117, 1772806, 2298119, 1247744, 3348993, 3874306, 1773059, 722436, 1247749, 197126, 2298375, 3873536, 197377, 3349250, 722691, 3349252, 2298629, 722694, 1248007];
        }
        if (frame < 22) {
            return [-1, 1, 2, 1050627, 1050628, 5, 3151878, 7, 256, 525569, 258, 1050883, 260, 525573, 2626822, 525575, 1576448, 2101761, 4201986, 2627075, 1576452, 3152389, 1051142, 525831, 1576704, 1051393, 1576706, 526083, 1051396, 3152645, 1051398, 1051399, 65536, 2166785, 1116162, 65539, 2166788, 1116165, 1641478, 65543, 591104, 591105, 65794, 2692355, 1641732, 2167045, 65798, 591111, 1116672, 2692609, 1116674, 1116675, 591364, 66053, 2167302, 2692615, 66304, 3218177, 4268802, 3743491, 2167556, 1642245, 1116934, 4268807, 1181696, 656385, 2232322, 2232323, 1181700, 2757637, 3282950, 3808263, 2232576, 1707265, 2232578, 656643, 2232580, 656645, 656646, 1707271, 1707520, 2232833, 131586, 1182211, 1182212, 131589, 131590, 1707527, 1707776, 131841, 1182466, 2233091, 2233092, 2233093, 2233094, 1707783, 196608, 2823169, 2297858, 1772547, 4924420, 1247237, 721926, 2297863, 722176, 2823425, 2298114, 196867, 3348740, 2298117, 1772806, 2823431, 1247744, 3348993, 3348994, 1773059, 722436, 1247749, 197126, 1773063, 4398848, 197377, 2298626, 722691, 3349252, 1773317, 722694, 1248007];
        }
        return [-1, 1, 2, 1575939, 1050628, 5, 3150854, 7, 256, 525569, 258, 1050883, 260, 525573, 2626822, 525575, 1576448, 2627073, 4201986, 2627075, 1576452, 3152389, 1051142, 525831, 1576704, 1576705, 1576706, 526083, 1051396, 3152645, 526086, 1051399, 65536, 2165761, 1116162, 65539, 2166788, 1116165, 2166790, 65543, 591104, 591105, 65794, 2692355, 1641732, 2167045, 65798, 591111, 1116672, 3217921, 1116674, 1116675, 591364, 66053, 1641990, 2167303, 66304, 2692865, 4268802, 3743491, 2167556, 1642245, 1116934, 3743495, 1181696, 656385, 2232322, 2232323, 1181700, 2757637, 3282950, 3808263, 2232576, 2232577, 2232578, 131331, 2232580, 656645, 656646, 2232583, 1707520, 2232833, 131586, 1182211, 1182212, 131589, 131590, 2232839, 2233088, 131841, 1707778, 2233091, 2233092, 2233093, 2233094, 1707783, 196608, 2823169, 1772546, 1772547, 4924420, 1771525, 721926, 2296839, 722176, 2823425, 2298114, 196867, 2823428, 2298117, 1772806, 2298119, 1247744, 3874305, 2823682, 1773059, 722436, 1247749, 197126, 1773063, 4924160, 197377, 2298626, 1246979, 3349252, 1773317, 722694, 1248007];
    }
    if (frame < 34) {
        if (frame < 28) {
            if (frame < 25) {
                if (frame < 24) {
                    return [-1, 1, 2, 1575939, 1575940, 5, 2626566, 7, 256, 525569, 258, 1050883, 260, 525573, 2626822, 525575, 1576448, 2627073, 4201986, 2627075, 1576452, 3152389, 1051142, 525831, 1576704, 2102017, 1576706, 526083, 1051396, 3152645, 526086, 1051399, 65536, 1641473, 1116162, 65539, 2166788, 1116165, 2166790, 590855, 591104, 65793, 65794, 2692355, 1116420, 2692357, 65798, 591111, 1116672, 3217921, 1116674, 1116675, 591364, 66053, 1641990, 2167303, 66304, 2692865, 3743490, 4268803, 2167556, 2167557, 1116934, 3218183, 1181696, 656385, 2232322, 2232323, 1181700, 2757637, 2757638, 3282951, 1707264, 3282177, 2756866, 131331, 2756868, 656645, 1181958, 2757895, 1707520, 2757121, 656898, 1182211, 1182212, 131589, 131590, 2232839, 2233088, 131841, 2233090, 2233091, 1707780, 2233093, 2233094, 1707783, 196608, 2823169, 1772546, 2297859, 5448708, 1772549, 721926, 1772551, 722176, 2298113, 2298114, 196867, 2298116, 2298117, 1772806, 2298119, 1247744, 4398593, 2823682, 2298371, 1247748, 722437, 197126, 1773063, 5449472, 197377, 2298626, 1248003, 3349252, 1773317, 722694, 1248007];
                }
                return [-1, 1, 2, 2101251, 2101252, 5, 2626566, 7, 256, 525569, 258, 525571, 260, 525573, 2626822, 525575, 1576448, 3152385, 4201986, 2627075, 1576452, 3677701, 1051142, 525831, 2102016, 2102017, 1576706, 526083, 1051396, 3151621, 526086, 1051399, 65536, 1641473, 1116162, 65539, 1641476, 1116165, 2166790, 590855, 1116416, 65793, 65794, 2692355, 1116420, 2692357, 65798, 591111, 1116672, 3742209, 1116674, 1116675, 591364, 66053, 1641990, 1641991, 66304, 2167553, 3743490, 4268803, 2167556, 2692869, 1116934, 2692871, 1181696, 656385, 1707010, 2232323, 1181700, 2757637, 2757638, 3282951, 1707264, 3808513, 2757890, 131331, 2757892, 131333, 1181958, 3282183, 1182208, 2758145, 656898, 1182211, 1182212, 131589, 131590, 2757127, 2758400, 131841, 2758402, 2232067, 1707780, 2758405, 1707782, 1707783, 196608, 3348481, 1247234, 2297859, 5449732, 1772549, 721926, 1772551, 196864, 2298113, 2298114, 196867, 1772804, 1772805, 1771782, 2298119, 722432, 4399617, 2823682, 2298371, 1247748, 722437, 197126, 1773063, 5974784, 197377, 2298626, 1248003, 3348228, 1773317, 722694, 1248007];
            }
            if (frame < 26) {
                return [-1, 1, 2, 2101251, 2101252, 5, 2101254, 7, 525568, 525569, 258, 525571, 525572, 525573, 2626822, 525575, 1576448, 2627073, 4203010, 2627075, 1576452, 3677701, 1051142, 525831, 2102016, 2102017, 1576706, 771, 1575684, 3151621, 526086, 1576711, 65536, 1640449, 1116162, 66563, 2166788, 590853, 2166790, 1116167, 1116416, 65793, 65794, 2692355, 1116420, 2692357, 591110, 591111, 1116672, 3217921, 1116674, 1116675, 1641988, 66053, 1641990, 1641991, 66304, 2692865, 3218178, 4268803, 2167556, 2692869, 1116934, 2692871, 1705984, 656385, 1707010, 1707011, 656388, 2757637, 2757638, 2757639, 2232576, 3808513, 2757890, 131331, 2757892, 131333, 1181958, 3283207, 1182208, 2758145, 656898, 1182211, 1182212, 131589, 131590, 2232839, 2758400, 131841, 3282690, 2233091, 1707780, 2758405, 1707782, 1707783, 196608, 3348481, 1247234, 2297859, 4924420, 1247237, 721926, 1772551, 196864, 2298113, 2298114, 196867, 1772804, 1772805, 1247494, 1772807, 722432, 4399617, 2823682, 2298371, 1773060, 722437, 197126, 1773063, 5450496, 197377, 2822914, 1248003, 3348228, 1773317, 722694, 1773319];
            }
            if (frame < 27) {
                return [-1, 1, 2, 1575939, 2101252, 5, 2101254, 7, 525568, 525569, 258, 525571, 525572, 525573, 2626822, 1050887, 1051136, 2627073, 4203010, 2101763, 1576452, 3676677, 1051142, 519, 2102016, 2102017, 1576706, 771, 1576708, 3152645, 526086, 1576711, 65536, 1116161, 1116162, 590851, 2166788, 590853, 2166790, 1116167, 1640704, 65793, 65794, 2692355, 591108, 2692357, 1116422, 591111, 1116672, 3217921, 1116674, 591363, 2167300, 66053, 1641990, 1641991, 66304, 2692865, 3218178, 4268803, 2167556, 2167557, 1116934, 2167559, 1707008, 656385, 2231298, 1181699, 656388, 2757637, 2757638, 2756615, 2757888, 3808513, 2757890, 131331, 2756868, 131333, 1707270, 3808519, 1182208, 2758145, 656898, 1706499, 1182212, 131589, 131590, 2232839, 2758400, 657153, 3283714, 2233091, 2233092, 3283717, 2232070, 2233095, 196608, 3348481, 1247234, 2297859, 4399108, 1247237, 721926, 1772551, 196864, 2298113, 2298114, 196867, 1772804, 1772805, 1247494, 1772807, 722432, 4399617, 2823682, 2298371, 1773060, 722437, 197126, 2298375, 5450504, 197377, 2823938, 1248003, 3348228, 1248005, 722694, 1773319];
            }
            return [-1, 1, 2, 1575939, 2626564, 5, 2101254, 7, 525568, 257, 258, 525571, 525572, 525573, 2626822, 1050887, 1051136, 2101761, 4203010, 2101763, 1576452, 3676677, 1051142, 519, 2102016, 2102017, 1576706, 771, 2102020, 3152645, 526086, 2102023, 65536, 1116161, 1116162, 590851, 2166788, 590853, 2166790, 1641479, 1641728, 65793, 65794, 2692355, 591108, 2167045, 1641734, 591111, 1116672, 3217921, 1116674, 591363, 3217924, 66053, 1640966, 1641991, 66304, 3218177, 2692866, 4268803, 2167556, 2167557, 1116934, 2166535, 1707008, 656385, 2232322, 1181699, 656388, 3282949, 2757638, 2232327, 3282176, 4333825, 2757890, 131331, 2232580, 131333, 2232582, 4333831, 1182208, 2758145, 1182210, 1707523, 1707524, 131589, 131590, 2232839, 2758400, 657153, 3283714, 2758403, 2233092, 3283717, 2233094, 2233095, 196608, 3348481, 721922, 2297859, 4399108, 721925, 721926, 2297863, 196864, 2823425, 2298114, 196867, 1247492, 1772805, 1247494, 1772807, 722432, 4399617, 2823682, 2823683, 1773060, 722437, 197126, 2298375, 5450504, 197377, 2823938, 1248003, 3348228, 1248005, 722694, 2298631];
        }
        if (frame < 31) {
            if (frame < 29) {
                return [-1, 1, 2, 1575939, 2101252, 5, 2101254, 7, 525568, 257, 258, 525571, 525572, 525573, 3152134, 1050887, 1051136, 2101761, 4203010, 2101763, 1576452, 3152389, 1576454, 519, 2102016, 2102017, 2102018, 771, 1576708, 2627333, 1798, 2102023, 65536, 1116161, 1116162, 1116163, 2166788, 590853, 2166790, 1641479, 2167040, 65793, 65794, 2167043, 591108, 2167045, 1640710, 591111, 1116672, 3217921, 1116674, 591363, 2692612, 66053, 1116678, 1641991, 66304, 3218177, 2692866, 4268803, 2167556, 2167557, 1116934, 1642247, 1707008, 1181697, 1707010, 1181699, 656388, 3282949, 2757638, 1707015, 2757888, 3808513, 2756866, 131331, 2232580, 131333, 3283206, 4333831, 1181184, 2758145, 1182210, 1707523, 1707524, 131589, 131590, 2232839, 2758400, 657153, 3283714, 2758403, 2233092, 3283717, 2233094, 2233095, 196608, 3872769, 721922, 2296835, 3873796, 721925, 721926, 2297863, 196864, 2298113, 2298114, 196867, 1771780, 1772805, 1247494, 1772807, 722432, 4923905, 2298370, 2823683, 1773060, 1247749, 722438, 2298375, 5449472, 197377, 2298626, 1248003, 2823940, 1248005, 1248006, 1773319];
            }
            if (frame < 30) {
                return [-1, 1, 2, 1575939, 2101252, 525317, 1575942, 7, 1050880, 257, 258, 525571, 1050884, 525573, 3152134, 1050887, 1051136, 1576449, 4203010, 1576451, 1051140, 3152389, 1576454, 519, 2102016, 2102017, 2627330, 771, 1576708, 2102021, 774, 2102023, 65536, 1116161, 1116162, 1641475, 2166788, 590853, 2166790, 1116167, 2692352, 65793, 65794, 2167043, 591108, 2166021, 1116422, 591111, 1116672, 3216897, 1641986, 591363, 2692612, 66053, 1116678, 1641991, 66304, 3218177, 2692866, 4268803, 2167556, 2167557, 1116934, 1642247, 1707008, 1181697, 1707010, 1180675, 656388, 3282949, 2757638, 1707015, 2232576, 3808513, 2232578, 131331, 2232580, 131333, 3808518, 4859143, 656896, 2758145, 1707522, 1707523, 1707524, 131589, 131590, 2232839, 2758400, 1182465, 3283714, 2758403, 2233092, 3283717, 2233094, 2233095, 196608, 3873793, 721922, 2296835, 3348484, 721925, 721926, 2297863, 196864, 2298113, 2298114, 196867, 1772804, 1772805, 1247494, 1772807, 722432, 4924929, 2298370, 2823683, 1247748, 1247749, 722438, 2298375, 4925184, 197377, 2298626, 1772291, 2823940, 1248005, 1248006, 1773319];
            }
            return [-1, 1, 2, 1575939, 1575940, 525317, 1575942, 7, 1050880, 257, 258, 525571, 1050884, 525573, 3152134, 1050887, 1051136, 1576449, 4203010, 1576451, 1051140, 3152389, 2100742, 519, 2102016, 2102017, 3152642, 771, 1576708, 1576709, 774, 2627335, 65536, 590849, 1641474, 2166787, 2166788, 590853, 2166790, 1116167, 3216640, 65793, 65794, 1641731, 591108, 1641733, 1116422, 591111, 1116672, 2692609, 1641986, 591363, 2167300, 66053, 1116678, 1641991, 591616, 3218177, 2692866, 4267779, 2167556, 2167557, 1116934, 1116935, 1707008, 1705985, 1705986, 656387, 131076, 3281925, 2232326, 1181703, 1707264, 3283201, 2232578, 131331, 1707268, 131333, 4859142, 4859143, 656896, 3283457, 2231810, 1707523, 1707524, 131589, 131590, 2232839, 2758400, 1182465, 3282690, 2758403, 1707780, 3283717, 2233094, 2233095, 196608, 3873793, 721922, 2296835, 2823172, 721925, 721926, 2297863, 196864, 1772801, 2297090, 196867, 1772804, 1772805, 1247494, 1772807, 722432, 4924929, 2298370, 2823683, 1247748, 1247749, 722438, 2298375, 4399872, 197377, 2298626, 1773315, 2298628, 1248005, 1248006, 1773319];
        }
        if (frame < 32) {
            return [-1, 1, 2, 2101251, 1575940, 525317, 1575942, 7, 1575168, 257, 258, 525571, 1576196, 1050885, 3152134, 1050887, 525824, 1576449, 4727298, 1576451, 1051140, 3152389, 1576454, 519, 2102016, 2102017, 2627330, 771, 1051396, 1576709, 774, 2627335, 65536, 590849, 1641474, 2166787, 2166788, 590853, 2166790, 2166791, 3217664, 65793, 65794, 1641731, 65796, 1641733, 1640710, 591111, 591360, 2692609, 2692610, 591363, 2691588, 66053, 1116678, 1641991, 591616, 2692865, 2692866, 3743491, 2167556, 2167557, 1116934, 1116935, 1707008, 1181697, 1707010, 656387, 131076, 3281925, 2232326, 1181703, 2232576, 3283201, 2232578, 131331, 1707268, 131333, 4859142, 5383431, 656896, 2758145, 2231810, 1707523, 1707524, 131589, 131590, 2232839, 2758400, 1182465, 2758402, 2758403, 1707780, 2758405, 2233094, 2233095, 196608, 3873793, 721922, 1772547, 2823172, 721925, 721926, 2297863, 196864, 1772801, 2298114, 196867, 2298116, 1772805, 722182, 1772807, 722432, 4399617, 2298370, 2822659, 1247748, 1247749, 1247750, 2298375, 3874560, 197377, 2298626, 1773315, 2298628, 1248005, 2298630, 1773319];
        }
        if (frame < 33) {
            return [-1, 1, 2, 2626563, 1575940, 525317, 1575942, 525319, 1576192, 257, 258, 525571, 1576196, 1576197, 2626822, 1050887, 525824, 1576449, 4727298, 1576451, 1051140, 3152389, 1576454, 519, 2102016, 2102017, 2626306, 771, 1051396, 1576709, 774, 2627335, 65536, 590849, 2166786, 2166787, 1641476, 590853, 1641478, 2692103, 3217664, 65793, 65794, 1641731, 65796, 1641733, 1641734, 591111, 591360, 2167297, 3217922, 591363, 2691588, 66053, 591366, 1116679, 591616, 2167553, 2692866, 3742467, 2167556, 1642245, 1116934, 1116935, 1707008, 1181697, 1707010, 656387, 131076, 3281925, 1707014, 1181703, 2232576, 2757889, 2232578, 131331, 1707268, 131333, 4333830, 5384455, 656896, 2758145, 1707522, 1707523, 1707524, 131589, 131590, 2232839, 2758400, 1182465, 2758402, 2758403, 1707780, 2758405, 2233094, 2233095, 196608, 3873793, 721922, 1772547, 2297860, 721925, 721926, 2297863, 196864, 1772801, 2298114, 196867, 2823428, 1772805, 722182, 1772807, 197120, 3874305, 2298370, 2298371, 1247748, 1247749, 1247750, 2298375, 3873536, 197377, 1773314, 1773315, 2298628, 722693, 2823942, 1773319];
        }
        return [-1, 1, 2, 3151875, 1050628, 525317, 1575942, 525319, 2101504, 257, 258, 525571, 2101508, 1576197, 2101510, 525575, 525824, 1576449, 4728322, 1576451, 1051140, 3152389, 1576454, 519, 2102016, 2102017, 2102018, 771, 1051396, 1051397, 774, 2627335, 65536, 590849, 2166786, 2166787, 1641476, 590853, 1641478, 3742727, 3217664, 65793, 65794, 1116419, 65796, 1640709, 1641734, 591111, 591360, 2167297, 4268546, 591363, 2692612, 66053, 591366, 1116679, 591616, 1642241, 2692866, 3218179, 1642244, 1642245, 1116934, 1116935, 1707008, 1181697, 1707010, 656387, 131076, 3281925, 1707014, 1181703, 2232576, 2232577, 1707266, 131331, 1707268, 131333, 4333830, 5384455, 656896, 2758145, 1707522, 1707523, 1707524, 656901, 131590, 2232839, 2758400, 1182465, 2758402, 2758403, 1707780, 2758405, 2233094, 2233095, 196608, 3873793, 721922, 1772547, 2297860, 721925, 721926, 2297863, 196864, 1772801, 2298114, 196867, 3348740, 1772805, 722182, 1247495, 197120, 3873281, 2298370, 2298371, 1247748, 1247749, 1773062, 2298375, 3349248, 197377, 1773314, 2298627, 2298628, 722693, 3874566, 1773319];
    }
    if (frame < 40) {
        if (frame < 37) {
            if (frame < 35) {
                return [-1, 1, 2, 3151875, 1050628, 525317, 1575942, 1050631, 1576192, 257, 258, 525571, 2101508, 2626821, 2100486, 525575, 525824, 1051137, 4728322, 1576451, 1051140, 3152389, 2101766, 519, 2626304, 2102017, 2102018, 771, 526084, 1051397, 774, 3152647, 65536, 590849, 2692098, 2166787, 1641476, 590853, 1641478, 3217415, 3217664, 65793, 65794, 1116419, 65796, 1116421, 2166022, 591111, 591360, 2167297, 4792834, 590339, 2692612, 66053, 591366, 1116679, 591616, 1642241, 2692866, 3218179, 1642244, 1642245, 1116934, 1116935, 1705984, 1181697, 1707010, 656387, 131076, 2757637, 1707014, 1181703, 2232576, 2757889, 1707266, 131331, 1707268, 131333, 3808518, 5384455, 656896, 2758145, 2232834, 1707523, 1707524, 656901, 131590, 2232839, 2758400, 1182465, 2758402, 2758403, 2233092, 2758405, 2233094, 2233095, 196608, 3873793, 196610, 1771523, 1772548, 721925, 721926, 2297863, 196864, 1772801, 2298114, 196867, 3348740, 1247493, 722182, 1247495, 197120, 3874305, 2298370, 2298371, 1772036, 1247749, 1773062, 2298375, 2823936, 197377, 1773314, 2298627, 2298628, 722693, 4399878, 2298631];
            }
            if (frame < 36) {
                return [-1, 1, 2, 2626563, 1050628, 525317, 1575942, 1575943, 1576192, 257, 258, 525571, 2626820, 3677445, 1576198, 525575, 525824, 1051137, 4727298, 1576451, 1051140, 2627077, 2627078, 519, 2627328, 2102017, 2102018, 771, 526084, 1051397, 774, 3152647, 65536, 590849, 2692098, 2166787, 1116164, 590853, 1116166, 2692103, 2692352, 65793, 65794, 1116419, 65796, 1116421, 2167046, 591111, 591360, 2167297, 4793858, 66051, 2692612, 66053, 591366, 1116679, 591616, 1642241, 2692866, 3218179, 1642244, 1642245, 1116934, 1116935, 1181696, 1181697, 1181698, 656387, 131076, 2757637, 1707014, 1181703, 2232576, 3283201, 1707266, 131331, 1181956, 131333, 2757894, 5383431, 656896, 3282433, 2758146, 1707523, 1707524, 656901, 131590, 2232839, 2758400, 1707777, 2233090, 2758403, 2233092, 2758405, 1707782, 2233095, 196608, 3873793, 196610, 1247235, 1772548, 196613, 721926, 2297863, 196864, 1771777, 2298114, 196867, 3874052, 1247493, 722182, 722183, 197120, 3874305, 2298370, 2298371, 1773060, 1773061, 1247750, 2298375, 2823936, 197377, 1773314, 2298627, 2298628, 722693, 4925190, 2298631];
            }
            return [-1, 1, 2, 2626563, 1050628, 525317, 1050630, 2101255, 1576192, 257, 258, 259, 3152132, 4202757, 1576198, 525575, 525824, 1051137, 4203010, 1576451, 1051140, 2627077, 3152390, 519, 2627328, 2102017, 2102018, 771, 526084, 1051397, 774, 3152647, 65536, 65537, 2692098, 2166787, 590852, 589829, 1116166, 2166791, 2692352, 65793, 65794, 1116419, 65796, 1116421, 2692358, 1115399, 591360, 2167297, 5319178, 66051, 2692612, 66053, 591366, 1116679, 591616, 1642241, 2692866, 3218179, 1642244, 1642245, 1116934, 1116935, 1181696, 1181697, 1181698, 656387, 131076, 2757637, 1182726, 1180679, 2232576, 3808513, 1707266, 131331, 1181956, 131333, 2232582, 4859143, 656896, 3283457, 3283458, 1707523, 2231812, 656901, 131590, 2231815, 2758400, 1707777, 2233090, 3282691, 2233092, 3283717, 1707782, 2232071, 196608, 3873793, 196610, 1247235, 1772548, 196613, 721926, 2297863, 196864, 1247489, 1772802, 196867, 4399364, 1247493, 722182, 722183, 197120, 3874305, 2298370, 2298371, 1773060, 1773061, 1247750, 2298375, 2823936, 197377, 1773314, 2297603, 2298628, 722693, 5975822, 2298631];
        }
        if (frame < 38) {
            return [-1, 1, 2, 2625539, 1050628, 525317, 1050630, 1575943, 1576192, 257, 258, 259, 3151108, 4728069, 1050886, 525575, 525824, 1051137, 4727298, 1576451, 1051140, 2627077, 2627078, 519, 2627328, 2102017, 2102018, 771, 526084, 1051397, 774, 3676935, 65536, 65537, 2692098, 2692099, 590852, 65541, 1116166, 2692103, 2167040, 65793, 65794, 1116419, 65796, 1116421, 2167046, 1116423, 591360, 2167297, 4793858, 66051, 2692612, 66053, 591366, 1116679, 591616, 1642241, 2692866, 2692867, 1642244, 1642245, 1116934, 1116935, 1181696, 1181697, 1181698, 656387, 131076, 2757637, 1181702, 656391, 2232576, 3808513, 1707266, 131331, 1181956, 131333, 2232582, 4859143, 656896, 3282433, 2758146, 1707523, 2232836, 656901, 131590, 1707527, 2758400, 2233089, 2233090, 2758403, 2233092, 2758405, 1707782, 1707783, 196608, 4399105, 196610, 1247235, 1772548, 196613, 721926, 2297863, 196864, 1247489, 1772802, 196867, 4399364, 1247493, 722182, 722183, 197120, 3874305, 2298370, 2298371, 2298372, 2298373, 1247750, 2298375, 2823936, 197377, 1773314, 2298627, 2298628, 722693, 5450502, 2298631];
        }
        if (frame < 39) {
            return [-1, 1, 2, 2101251, 1050628, 1050629, 1050630, 1575943, 1576192, 257, 258, 259, 2626820, 5253381, 1050886, 263, 525824, 1051137, 4728322, 1576451, 525828, 2627077, 2627078, 519, 3152640, 2102017, 2102018, 771, 526084, 1051397, 774, 3677959, 65536, 65537, 2692098, 3741699, 590852, 65541, 1116166, 3217415, 2167040, 65793, 65794, 591107, 65796, 1116421, 1641734, 1116423, 591360, 2167297, 4268546, 66051, 3216900, 66053, 591366, 1116679, 591616, 1642241, 2692866, 2692867, 1642244, 1642245, 1116934, 1116935, 1181696, 1181697, 1181698, 656387, 131076, 2757637, 1181702, 656391, 2232576, 3808513, 1707266, 131331, 1181956, 131333, 2231558, 4859143, 656896, 2758145, 2232834, 1707523, 2232836, 1181189, 131590, 1707527, 2758400, 2233089, 1707778, 2758403, 2233092, 2758405, 1707782, 1707783, 196608, 4399105, 196610, 1247235, 1772548, 196613, 721926, 2297863, 196864, 1247489, 1772802, 722179, 4399364, 1247493, 722182, 722183, 197120, 3874305, 2298370, 2298371, 2298372, 3347973, 1247750, 2298375, 2823936, 197377, 2297602, 2298627, 2298628, 722693, 4925190, 2298631];
        }
        return [-1, 1, 2, 2101251, 1050628, 1050629, 1050630, 1050631, 1576192, 257, 258, 259, 2101508, 5778701, 1050886, 263, 525824, 1051137, 4728322, 1576451, 525828, 2627077, 2101766, 519, 3152640, 2102017, 2102018, 771, 526084, 526085, 774, 3677959, 65536, 65537, 2692098, 4268035, 590852, 65541, 1116166, 3742727, 1641728, 65793, 65794, 591107, 65796, 1116421, 1116422, 1116423, 591360, 2167297, 4267522, 66051, 3217924, 66053, 591366, 1116679, 591616, 1116929, 2692866, 2692867, 1642244, 1642245, 1116934, 1116935, 1181696, 1707009, 1181698, 655363, 131076, 2757637, 1181702, 656391, 2232576, 3808513, 1707266, 131331, 1181956, 131333, 1707270, 4859143, 656896, 2758145, 2232834, 1707523, 2232836, 1181189, 131590, 1707527, 2758400, 2758401, 1707778, 2758403, 2233092, 2233093, 2233094, 1707783, 196608, 4924417, 196610, 1247235, 1772548, 196613, 721926, 2297863, 196864, 1247489, 1772802, 722179, 4399364, 1247493, 722182, 722183, 197120, 3874305, 2298370, 2298371, 2823684, 3874309, 1247750, 2298375, 2823936, 197377, 2298626, 2298627, 2298628, 722693, 4399878, 2823943];
    }
    if (frame < 43) {
        if (frame < 41) {
            return [-1, 1, 2, 2101251, 1050628, 1050629, 1050630, 1050631, 2101504, 257, 258, 259, 2101508, 5777677, 1050886, 263, 525824, 1051137, 4728322, 1576451, 525828, 2627077, 2101766, 519, 3152640, 2102017, 2102018, 771, 526084, 526085, 774, 3677959, 65536, 65537, 2166786, 3741699, 590852, 65541, 1116166, 3217415, 1641728, 65793, 65794, 591107, 65796, 1116421, 1116422, 1116423, 591360, 2167297, 3743234, 66051, 2692612, 66053, 591366, 1116679, 591616, 1116929, 2692866, 2167555, 1642244, 1642245, 1116934, 1116935, 1181696, 1707009, 1181698, 131075, 131076, 2757637, 1181702, 656391, 2232576, 3808513, 1707266, 131331, 1181956, 131333, 1707270, 4859143, 656896, 2758145, 2758146, 1707523, 2232836, 656901, 131590, 1707527, 2758400, 2758401, 1707778, 3283715, 2233092, 2758405, 2233094, 1707783, 196608, 4924417, 196610, 1247235, 1772548, 196613, 721926, 2297863, 196864, 1247489, 1772802, 722179, 4399364, 1247493, 722182, 722183, 197120, 3874305, 2298370, 2298371, 2823684, 4399621, 1247750, 2298375, 2823936, 197377, 2298626, 2298627, 2298628, 722693, 3874566, 2823943];
        }
        if (frame < 42) {
            return [-1, 1, 2, 2101251, 1050628, 1050629, 1050630, 1575943, 2626816, 257, 258, 259, 2101508, 5253381, 1050886, 263, 524800, 525825, 4728322, 1576451, 525828, 2627077, 2101766, 519, 3152640, 2102017, 2102018, 771, 772, 526085, 774, 3677959, 65536, 65537, 2166786, 2692099, 590852, 65541, 1116166, 2692103, 1641728, 65793, 65794, 591107, 65796, 1115397, 1116422, 1116423, 591360, 2167297, 3217922, 66051, 2691588, 66053, 591366, 1116679, 591616, 1641217, 2692866, 2167555, 1642244, 1642245, 1641222, 1116935, 1181696, 1707009, 1181698, 131075, 131076, 3282949, 1181702, 656391, 2232576, 3808513, 1707266, 131331, 1181956, 131333, 1707270, 4858119, 656896, 2758145, 3283458, 1707523, 2232836, 656901, 131590, 1707527, 2758400, 2233089, 1707778, 3283715, 2233092, 2758405, 2233094, 1707783, 196608, 4924417, 196610, 1247235, 1772548, 196613, 721926, 2297863, 196864, 1247489, 1772802, 722179, 4399364, 1247493, 722182, 722183, 197120, 3874305, 1773058, 2298371, 2823684, 4924933, 1773062, 2298375, 3349248, 197377, 2298626, 2298627, 2298628, 722693, 3349254, 2823943];
        }
        return [-1, 1, 2, 2101251, 525316, 1050629, 1050630, 1575943, 3152128, 257, 258, 259, 1576196, 4728069, 1050886, 263, 512, 525825, 4728322, 1576451, 525828, 2627077, 2101766, 519, 3152640, 1576705, 2102018, 771, 772, 526085, 774, 3677959, 65536, 65537, 1641474, 2166787, 590852, 65541, 1116166, 2692103, 1641728, 65793, 65794, 591107, 65796, 591109, 1116422, 1116423, 591360, 2167297, 2692610, 66051, 2167300, 66053, 591366, 1116679, 591616, 1642241, 2692866, 1642243, 1642244, 1642245, 1642246, 1116935, 1181696, 1707009, 1181698, 131075, 131076, 3282949, 1181702, 656391, 2232576, 3808513, 1181954, 131331, 1181956, 131333, 1707270, 4333831, 656896, 2758145, 3808770, 1707523, 2232836, 656901, 131590, 1707527, 2758400, 2232065, 1182466, 3283715, 2233092, 2758405, 2233094, 1707783, 196608, 4924417, 196610, 1247235, 1772548, 196613, 721926, 2297863, 196864, 1247489, 2298114, 722179, 4399364, 1247493, 721158, 197895, 197120, 3874305, 1773058, 2298371, 2823684, 5450245, 1773062, 2297351, 3349248, 197377, 1773314, 2298627, 2297604, 722693, 2823942, 2823943];
    }
    if (frame < 44) {
        return [-1, 1, 2, 2101251, 525316, 1050629, 1050630, 1575943, 2626816, 257, 258, 259, 1576196, 4202757, 1050886, 263, 512, 525825, 4728322, 1576451, 525828, 2627077, 2101766, 519, 3152640, 1576705, 2100994, 771, 772, 526085, 774, 3677959, 65536, 65537, 1641474, 1641475, 590852, 65541, 1116166, 2166791, 1641728, 65793, 65794, 591107, 65796, 591109, 1116422, 1116423, 591360, 2167297, 2692610, 66051, 2167300, 66053, 591366, 1116679, 591616, 1116929, 2692866, 1642243, 1642244, 1642245, 1642246, 1116935, 1181696, 1707009, 1181698, 656387, 131076, 3282949, 1181702, 656391, 2232576, 3808513, 1706242, 131331, 1181956, 131333, 2232582, 4333831, 656896, 2232833, 3808770, 1707523, 2232836, 656901, 131590, 1707527, 2758400, 2233089, 1182466, 3283715, 2233092, 2758405, 2233094, 1707783, 196608, 4924417, 196610, 1247235, 1772548, 196613, 721926, 2297863, 196864, 1247489, 2298114, 722179, 4398340, 1247493, 196870, 722183, 197120, 4924929, 2298370, 2298371, 2822660, 5450245, 1773062, 2298375, 3349248, 197377, 2298626, 2298627, 1773316, 722693, 2298630, 2823943];
    }
    if (frame < 45) {
        return [-1, 1, 2, 2101251, 525316, 1050629, 1050630, 1575943, 2626816, 257, 258, 259, 1576196, 3677445, 1050886, 263, 512, 525825, 4728322, 1576451, 525828, 2627077, 2101766, 519, 3152640, 1576705, 1576706, 771, 772, 526085, 774, 3677959, 65536, 65537, 1116162, 1641475, 590852, 65541, 1116166, 2166791, 1640704, 65793, 65794, 591107, 65796, 591109, 1641734, 1116423, 591360, 2167297, 2167298, 66051, 2166276, 66053, 591366, 1116679, 591616, 1116929, 2692866, 1642243, 1642244, 1642245, 1642246, 1116935, 1181696, 1707009, 1181698, 656387, 131076, 2757637, 1181702, 656391, 2232576, 4333825, 1706242, 131331, 1181956, 131333, 2232582, 4333831, 656896, 1707521, 3808770, 1707523, 2232836, 656901, 131590, 1707527, 2758400, 2233089, 1182466, 3283715, 2233092, 2758405, 1707782, 1707783, 196608, 4924417, 196610, 1247235, 1772548, 196613, 721926, 2297863, 196864, 1247489, 2298114, 722179, 3874052, 1247493, 196870, 722183, 197120, 5975561, 2298370, 2298371, 2822660, 5450245, 1247750, 2298375, 3349248, 197377, 2298626, 2298627, 1773316, 722693, 2298630, 2823943];
    }
    return [-1, 1, 2, 2101251, 525316, 1575941, 1050630, 1050631, 2101504, 257, 258, 259, 1576196, 3152133, 526598, 263, 512, 525825, 4728322, 1576451, 525828, 2626053, 2100742, 519, 3152640, 1576705, 1576706, 771, 772, 526085, 774, 3677959, 65536, 65537, 1116162, 1641475, 590852, 65541, 1116166, 2166791, 1116416, 65793, 65794, 591107, 65796, 591109, 2167046, 1116423, 591360, 2167297, 2167298, 66051, 1641988, 66053, 591366, 1116679, 591616, 1116929, 2692866, 1642243, 1642244, 1642245, 1642246, 1642247, 1181696, 1707009, 1181698, 656387, 131076, 2757637, 1181702, 656391, 2232576, 4333825, 1706242, 131331, 1181956, 131333, 2232582, 4333831, 656896, 1707521, 3283458, 1707523, 2758148, 656901, 131590, 1707527, 2758400, 2233089, 1182466, 3283715, 2233092, 2757381, 1707782, 1707783, 196608, 4924417, 196610, 1247235, 1772548, 196613, 721926, 2297863, 196864, 1247489, 2298114, 722179, 3874052, 1247493, 196870, 722183, 197120, 7026185, 2298370, 2298371, 2298372, 5975565, 1247750, 2298375, 3349248, 197377, 2298626, 2298627, 1773316, 722693, 2297606, 2823943];
}

(:extendedCode)
function ray6(frame as Number) as Array<Number> {
    if (frame < 23) {
        if (frame < 11) {
            if (frame < 5) {
                if (frame < 2) {
                    if (frame < 1) {
                        return [-1, 1, 2, 3, 4, 2625541, 2101254, 2101255, 1576192, 525569, 1050882, 259, 525572, 1050885, 262, 1576199, 2627072, 513, 514, 1576451, 516, 1576453, 524806, 1576455, 1051392, 769, 1051394, 526083, 772, 1051397, 774, 2102023, 1641472, 65537, 65538, 1116163, 65540, 4793349, 65542, 1116167, 65792, 1641729, 1116418, 1116419, 591108, 65797, 2167046, 1116423, 3216896, 1641985, 591362, 591363, 1641988, 66053, 591366, 66055, 591616, 2692865, 66306, 3743491, 66308, 66309, 66310, 1642247, 3282944, 4333569, 131074, 1707011, 131076, 131077, 1181702, 656391, 1180928, 131329, 131330, 131331, 131332, 131333, 2757894, 656647, 131584, 656897, 3283458, 131587, 4334084, 656901, 2232838, 2232839, 2758400, 1182465, 1707778, 131843, 3283716, 131845, 1182470, 2758407, 721920, 1247233, 3873794, 196611, 196612, 1247237, 4398086, 1247239, 1247488, 1247489, 196866, 722179, 722180, 3874053, 722182, 196871, 1247744, 2298369, 2823682, 2298371, 4924932, 722437, 197126, 3874311, 1773312, 1248001, 2822914, 1773315, 197380, 3348229, 197382, 1248007];
                    }
                    return [-1, 1, 2, 3, 4, 3151877, 2101254, 2101255, 1576192, 525569, 1050882, 259, 525572, 1050885, 262, 1576199, 2627072, 513, 514, 1576451, 516, 1576453, 525830, 1576455, 1051392, 526081, 1051394, 526083, 772, 1051397, 774, 2102023, 1641472, 65537, 65538, 1116163, 65540, 4268037, 65542, 1116167, 65792, 2167041, 1641730, 1116419, 591108, 65797, 2167046, 1116423, 3216896, 1641985, 591362, 1116675, 1641988, 66053, 591366, 66055, 1115904, 2692865, 66306, 3218179, 66308, 66309, 66310, 2167559, 3282944, 4333569, 131074, 1707011, 131076, 131077, 1181702, 131079, 656640, 131329, 131330, 131331, 131332, 131333, 2756870, 656647, 131584, 656897, 3283458, 131587, 4334084, 656901, 2232838, 2232839, 2758400, 1707777, 2232066, 131843, 3809028, 131845, 1182470, 4334343, 721920, 1247233, 3872770, 721923, 196612, 1247237, 4399110, 1247239, 1247488, 1247489, 196866, 722179, 722180, 3874053, 722182, 196871, 1247744, 2298369, 2823682, 2298371, 4924932, 722437, 197126, 3348999, 1773312, 1248001, 3349250, 2298627, 197380, 2823941, 197382, 1248007];
                }
                if (frame < 3) {
                    return [-1, 1, 2, 3, 4, 3677189, 2101254, 2101255, 1576192, 525569, 1576194, 259, 525572, 1050885, 262, 1050887, 3151360, 513, 514, 1576451, 516, 1576453, 525830, 1576455, 1051392, 526081, 1051394, 526083, 772, 1051397, 774, 2102023, 1116160, 590849, 65538, 1116163, 65540, 3217413, 65542, 1116167, 65792, 2692353, 1641730, 1116419, 591108, 65797, 2167046, 1116423, 2692608, 1641985, 1116674, 1116675, 1641988, 66053, 1115654, 66055, 1116928, 3218177, 66306, 3218179, 66308, 66309, 66310, 2167559, 3807232, 4333569, 131074, 1707011, 131076, 131077, 1181702, 131079, 656640, 131329, 131330, 131331, 131332, 131333, 2232582, 656647, 131584, 656897, 3283458, 131587, 3808772, 1182213, 2758150, 2232839, 2758400, 1707777, 2233090, 131843, 3809028, 131845, 1182470, 5384967, 721920, 1247233, 3348482, 721923, 196612, 1247237, 4399110, 1247239, 1247488, 1247489, 196866, 722179, 722180, 3874053, 722182, 196871, 1247744, 2298369, 2823682, 2298371, 4399620, 722437, 722438, 3348999, 2298624, 1248001, 3874562, 2298627, 197380, 2823941, 197382, 1248007];
                }
                if (frame < 4) {
                    return [-1, 1, 2, 1027, 4, 4726789, 2625542, 2101255, 1576192, 525569, 1576194, 259, 525572, 1576197, 262, 525575, 3152384, 513, 514, 1576451, 516, 1576453, 525830, 1576455, 1576704, 526081, 1051394, 1051395, 772, 1051397, 774, 2102023, 1116160, 590849, 65538, 1116163, 65540, 2692101, 65542, 1640455, 65792, 3742977, 1641730, 1116419, 591108, 65797, 2692358, 1116423, 2692608, 1641985, 1116674, 1116675, 1641988, 66053, 1116678, 591367, 1116928, 3218177, 66306, 2692867, 66308, 66309, 66310, 2692871, 3808256, 4333569, 656386, 1707011, 131076, 131077, 1181702, 131079, 656640, 131329, 131330, 131331, 131332, 131333, 2232582, 1181959, 131584, 656897, 3283458, 131587, 3808772, 1182213, 3283462, 2232839, 2758400, 1707777, 2233090, 131843, 4333316, 132869, 1182470, 6959887, 721920, 1247233, 2823170, 721923, 196612, 1247237, 4399110, 1247239, 1772800, 1247489, 196866, 722179, 722180, 4398341, 722182, 196871, 1247744, 2298369, 2823682, 2298371, 4399620, 722437, 722438, 2823687, 2298624, 1248001, 4399874, 2298627, 197380, 2823941, 197382, 1248007];
                }
                return [-1, 1, 2, 525315, 4, 3677189, 2626566, 1575943, 1576192, 525569, 1576194, 259, 1050884, 1576197, 262, 525575, 3152384, 513, 514, 2100739, 516, 1576453, 525830, 1576455, 1576704, 526081, 1576706, 1051395, 772, 1576709, 774, 2627335, 1116160, 590849, 65538, 1116163, 65540, 3217413, 65542, 1641479, 65792, 2692353, 1641730, 1116419, 591108, 65797, 2692358, 1116423, 2692608, 2167297, 1116674, 1116675, 1641988, 66053, 1116678, 591367, 1116928, 4794113, 66306, 2692867, 66308, 66309, 66310, 3218183, 3282944, 4333569, 656386, 1707011, 131076, 131077, 1181702, 131079, 1181952, 131329, 131330, 131331, 131332, 131333, 2232582, 1181959, 131584, 656897, 3283458, 131587, 3808772, 1182213, 3283462, 1707527, 2758400, 1707777, 2233090, 131843, 3283716, 657157, 1707782, 5384967, 721920, 1247233, 2822146, 721923, 196612, 1772549, 4399110, 1247239, 1772800, 1247489, 196866, 722179, 722180, 4398341, 722182, 196871, 1247744, 2298369, 3348994, 3348995, 4399620, 722437, 722438, 2298375, 3349248, 1248001, 3874562, 3349251, 197380, 2823941, 197382, 1248007];
            }
            if (frame < 8) {
                if (frame < 6) {
                    return [-1, 1, 2, 525315, 525316, 3151877, 2626566, 1575943, 1576192, 525569, 1576194, 259, 1050884, 1576197, 262, 525575, 3152384, 513, 514, 2101763, 525828, 2100741, 525830, 1576455, 2102016, 526081, 2102018, 1051395, 526084, 1576709, 774, 2627335, 1116160, 590849, 65538, 1641475, 65540, 4268037, 65542, 1641479, 65792, 2167041, 1641730, 1116419, 591108, 65797, 3216646, 1116423, 2692608, 2167297, 1641986, 1116675, 1641988, 66053, 1116678, 66055, 1116928, 6370057, 66306, 2167555, 66308, 66309, 66310, 3743495, 2757632, 4857857, 656386, 2231299, 131076, 131077, 1181702, 131079, 1181952, 131329, 131330, 131331, 131332, 131333, 1707270, 1181959, 131584, 656897, 3282434, 131587, 3808772, 1707525, 3283462, 1707527, 2758400, 1707777, 2233090, 657155, 2758404, 657157, 1707782, 4334343, 196608, 1247233, 2297858, 721923, 196612, 1772549, 4399110, 1247239, 1772800, 1247489, 196866, 722179, 722180, 4399365, 1246470, 196871, 1247744, 2298369, 3348994, 3874307, 3874308, 722437, 722438, 1773063, 4399872, 1773313, 3348226, 3874563, 197380, 2823941, 197382, 722695];
                }
                if (frame < 7) {
                    return [-1, 1, 2, 525315, 525316, 2626565, 2626566, 1575943, 1576192, 525569, 1576194, 259, 1050884, 1576197, 525574, 525575, 3676672, 513, 514, 2101763, 525828, 2101765, 1051142, 2100743, 2102016, 526081, 2626306, 1051395, 526084, 1576709, 774, 3152647, 1116160, 1116161, 65538, 1641475, 65540, 4793349, 65542, 1641479, 65792, 1116417, 1116418, 1116419, 591108, 65797, 3217670, 1116423, 2692608, 2692609, 1641986, 1116675, 2166276, 66053, 1116678, 66055, 1116928, 7945993, 66306, 2167555, 66308, 66309, 66310, 4268807, 2757632, 4858881, 656386, 2232323, 131076, 131077, 1181702, 131079, 1181952, 131329, 131330, 131331, 656644, 131333, 1707270, 1707271, 131584, 656897, 2758146, 131587, 4333060, 1707525, 3283462, 1707527, 2758400, 1707777, 2233090, 657155, 2233092, 657157, 1707782, 2758407, 196608, 1247233, 2297858, 1247235, 196612, 2297861, 4399110, 1247239, 1772800, 1247489, 196866, 722179, 1247492, 4399365, 1247494, 196871, 1247744, 2823681, 3874306, 4924931, 3874308, 1247749, 722438, 1247751, 5450496, 1773313, 2298626, 4399875, 197380, 2823941, 197382, 722695];
                }
                return [-1, 1, 2, 525315, 1050628, 3151877, 2626566, 1575943, 1576192, 525569, 2101506, 525571, 1050884, 2101509, 525574, 525575, 3676672, 513, 514, 3152387, 525828, 2101765, 1051142, 2101767, 3151616, 1051393, 2102018, 1051395, 526084, 1576709, 526086, 2627335, 1116160, 1116161, 65538, 1641475, 65540, 3742725, 65542, 1641479, 65792, 1116417, 1641730, 1116419, 591108, 65797, 3217670, 1116423, 2692608, 2692609, 1641986, 1641987, 2167300, 66053, 1116678, 66055, 1642240, 6370057, 66306, 2167555, 66308, 66309, 66310, 3743495, 2757632, 4858881, 1181698, 1707011, 131076, 656389, 1705990, 131079, 1181952, 131329, 131330, 131331, 656644, 131333, 1181958, 2232583, 131584, 656897, 2758146, 131587, 3807748, 1707525, 3283462, 1707527, 2758400, 2233089, 2757378, 657155, 3283716, 1182469, 2232070, 2758407, 196608, 1247233, 2823170, 1247235, 196612, 2823173, 4399110, 1247239, 1772800, 1247489, 722178, 722179, 1247492, 4399365, 1247494, 196871, 1247744, 2823681, 4398594, 3874307, 4398596, 1247749, 722438, 1247751, 4925184, 2298625, 2298626, 3874563, 197380, 2823941, 197382, 722695];
            }
            if (frame < 9) {
                return [-1, 1, 2, 525315, 2101252, 3677189, 2626566, 1575943, 1576192, 525569, 2626818, 525571, 1576196, 2101509, 525574, 525575, 3676672, 513, 514, 4203011, 525828, 2101765, 1051142, 2101767, 3677952, 1051393, 2102018, 1576707, 526084, 1576709, 526086, 2627335, 1116160, 590849, 65538, 1641475, 65540, 2692101, 65542, 1641479, 65792, 1116417, 1641730, 1116419, 1115396, 65797, 3217670, 1116423, 2692608, 2692609, 1641986, 1641987, 2167300, 66053, 1116678, 66055, 1642240, 4794113, 66306, 1642243, 66308, 66309, 66310, 3217159, 2757632, 4858881, 1707010, 1181699, 131076, 656389, 1707014, 131079, 1707264, 131329, 656642, 131331, 656644, 131333, 1181958, 2232583, 131584, 656897, 2232834, 131587, 2758148, 2232837, 2758150, 1707527, 2233088, 2233089, 2758402, 657155, 3809028, 1707781, 2233094, 2758407, 196608, 1772545, 3873794, 1247235, 196612, 3873797, 4398086, 1247239, 1772800, 1247489, 722178, 722179, 1772804, 4399365, 1247494, 196871, 1247744, 2823681, 4399618, 3348995, 4399620, 1247749, 722438, 1247751, 3874560, 2822913, 2298626, 3349251, 722692, 2823941, 197382, 722695];
            }
            if (frame < 10) {
                return [-1, 1, 2, 525315, 2626564, 4202501, 2626566, 1575943, 1576192, 1050881, 3152130, 525571, 1576196, 2626821, 525574, 525575, 3152384, 513, 525826, 5252611, 1050116, 2100741, 1051142, 2101767, 4203264, 1051393, 1576706, 1576707, 526084, 2100997, 526086, 2627335, 1116160, 590849, 65538, 2166787, 65540, 2166789, 65542, 1641479, 65792, 591105, 1641730, 1117443, 1116420, 65797, 2692358, 1116423, 2692608, 3216897, 2167298, 1641987, 2167300, 66053, 1116678, 66055, 1642240, 3743489, 66306, 1642243, 66308, 66309, 66310, 2167559, 2757632, 4858881, 2232322, 656387, 131076, 656389, 1707014, 131079, 1707264, 131329, 656642, 131331, 656644, 131333, 1181958, 2757895, 131584, 656897, 2232834, 656899, 2232836, 2232837, 2232838, 1707527, 1707776, 2233089, 2758402, 657155, 4859652, 1707781, 2758406, 2758407, 196608, 1772545, 4399106, 1772547, 196612, 4923397, 3873798, 1247239, 1772800, 1247489, 722178, 722179, 1772804, 4399365, 1247494, 196871, 1247744, 3348993, 4924930, 2298371, 4399620, 1247749, 722438, 722439, 2823936, 2823937, 2298626, 2823939, 722692, 2822917, 197382, 722695];
            }
            return [-1, 1, 2, 525315, 2101252, 3677189, 2626566, 1050631, 1576192, 1050881, 3677442, 525571, 1576196, 3152133, 525574, 525575, 3152384, 513, 525826, 4203011, 1051140, 2100741, 1051142, 2627079, 3677952, 1051393, 1576706, 1576707, 1051396, 2102021, 526086, 2627335, 590848, 590849, 65538, 2166787, 65540, 3217413, 65542, 2166791, 65792, 591105, 2167042, 1641731, 1116420, 65797, 2692358, 1116423, 2692608, 2692609, 2166274, 2167299, 2167300, 66053, 1116678, 66055, 1642240, 3743489, 591618, 1642243, 66308, 66309, 66310, 3217159, 3282944, 4858881, 2757634, 656387, 131076, 656389, 1707014, 131079, 2232576, 656641, 656642, 131331, 1181956, 131333, 656646, 2757895, 131584, 656897, 2232834, 656899, 2232836, 1707525, 2232838, 1707527, 1707776, 2758401, 2758402, 657155, 4333316, 1707781, 2758406, 3808007, 196608, 1772545, 3348482, 1772547, 196612, 3873797, 3872774, 1247239, 2298112, 1246465, 722178, 722179, 2822404, 4399365, 1247494, 196871, 1247744, 3348993, 4924930, 2298371, 3874308, 1247749, 722438, 722439, 2823936, 3349249, 2298626, 2823939, 722692, 2298629, 197382, 722695];
        }
        if (frame < 17) {
            if (frame < 14) {
                if (frame < 12) {
                    return [-1, 1, 2, 525315, 1575940, 2626565, 2626566, 1050631, 1576192, 1050881, 3677442, 525571, 1576196, 3152133, 1286, 525575, 3152384, 513, 525826, 3152387, 1576452, 2100741, 1576454, 2627079, 3152640, 1576705, 1576706, 1576707, 1051396, 2626309, 526086, 3152647, 590848, 590849, 65538, 2166787, 65540, 4267013, 65542, 2166791, 65792, 591105, 2692354, 1641731, 1116420, 591109, 2692358, 1116423, 3216896, 2692609, 1641986, 2692611, 2167300, 66053, 1116678, 66055, 2167552, 4268801, 591618, 1642243, 66308, 66309, 66310, 3743495, 3808256, 4858881, 2757634, 656387, 131076, 656389, 1707014, 131079, 2757888, 656641, 1181954, 131331, 1181956, 131333, 656646, 3283207, 656896, 656897, 2758146, 656899, 2232836, 1182213, 2231814, 1707527, 1182464, 3808001, 2758402, 657155, 3283716, 1707781, 3283718, 4334343, 196608, 1772545, 2823170, 1772547, 196612, 3348485, 3348486, 1247239, 2298112, 1246465, 722178, 722179, 3348740, 4399365, 1247494, 196871, 1773056, 3348993, 4923906, 2823683, 3348996, 1773061, 1247750, 722439, 2822912, 3349249, 2298626, 2823939, 722692, 2298629, 197382, 197383];
                }
                if (frame < 13) {
                    return [-1, 1, 2, 1050627, 1050628, 2101253, 2626566, 1050631, 1576192, 1050881, 4201730, 259, 1576196, 3677445, 262, 263, 2627072, 513, 525826, 2101763, 1576452, 2100741, 1576454, 2627079, 2627328, 1576705, 1576706, 1575683, 1576708, 2627333, 526086, 3677959, 590848, 1115137, 65538, 2692099, 65540, 5317637, 65542, 2166791, 65792, 591105, 2692354, 1641731, 1116420, 591109, 2167046, 1116423, 3217920, 2692609, 1641986, 2692611, 2167300, 66053, 1116678, 66055, 2167552, 4268801, 1116930, 1116931, 66308, 66309, 66310, 4268807, 4333568, 4858881, 3282946, 131075, 131076, 656389, 1707014, 131079, 3283200, 656641, 1181954, 656643, 1181956, 131333, 656646, 3283207, 656896, 656897, 2758146, 1181187, 1707524, 656901, 1707526, 1707527, 657152, 4334337, 3283714, 657155, 2758404, 1707781, 3809030, 4859655, 196608, 1772545, 1772546, 2297859, 196612, 2823173, 2823174, 1247239, 2298112, 722177, 1247490, 722179, 3874052, 4398341, 1247494, 196871, 1773056, 3873281, 4399618, 2823683, 2823684, 1773061, 1247750, 722439, 2298624, 3874561, 2298626, 2298627, 722692, 2298629, 197382, 197383];
                }
                return [-1, 1, 2, 1050627, 1050628, 2100229, 2626566, 1050631, 1576192, 1050881, 4202754, 525571, 2101508, 3152133, 262, 263, 2627072, 513, 525826, 3152387, 2101764, 2100741, 2101766, 3152391, 2627328, 2627329, 1576706, 1051395, 1051396, 3152645, 526086, 3152647, 590848, 1640449, 65538, 2692099, 65540, 4268037, 65542, 2166791, 65792, 591105, 2692354, 1641731, 1116420, 591109, 2167046, 1116423, 3217920, 2167297, 2167298, 2167299, 3217924, 66053, 1640966, 66055, 2692864, 3743489, 1642242, 1116931, 66308, 591621, 66310, 3743495, 3282944, 4858881, 3281922, 131075, 131076, 1181701, 1707014, 131079, 3283200, 1181953, 1181954, 656643, 1707268, 131333, 656646, 3283207, 656896, 656897, 3283458, 1182211, 1707524, 656901, 1707526, 1707527, 657152, 3809025, 3283714, 657155, 2758404, 1707781, 3809030, 3809031, 196608, 2297857, 1772546, 2297859, 196612, 2823173, 2297862, 1247239, 2298112, 722177, 1772802, 722179, 3348740, 4398341, 1247494, 196871, 1773056, 3348993, 3874306, 2298371, 3348996, 1773061, 1773062, 722439, 2823936, 4398849, 1773314, 3348227, 722692, 2298629, 197382, 197383];
            }
            if (frame < 15) {
                return [-1, 1, 2, 1575939, 1050628, 1575941, 2626566, 525319, 1576192, 1576193, 4202754, 525571, 2101508, 2626821, 262, 263, 2627072, 513, 525826, 4203011, 3152388, 2100741, 2101766, 3152391, 2627328, 3152641, 1576706, 1051395, 1051396, 3677957, 1051398, 3152647, 590848, 2165761, 65538, 2692099, 65540, 3217413, 65542, 2166791, 65792, 591105, 2692354, 1641731, 1116420, 591109, 2167046, 1115399, 3217920, 2167297, 2692610, 1641987, 4268548, 66053, 1641990, 591367, 3743488, 3218177, 2167554, 1116931, 66308, 591621, 66310, 3218183, 2757632, 4858881, 2757634, 131075, 131076, 1181701, 2232326, 131079, 3283200, 1181953, 1181954, 656643, 1707268, 131333, 656646, 3808519, 656896, 656897, 3283458, 1182211, 1182212, 656901, 1707526, 1707527, 657152, 3283713, 3283714, 657155, 2758404, 1707781, 3283718, 2758407, 196608, 2297857, 1772546, 2297859, 196612, 2823173, 2297862, 1772551, 2823424, 722177, 2298114, 722179, 3348740, 3874053, 1247494, 196871, 1773056, 3348993, 3348994, 1773059, 3348996, 2298373, 2823686, 722439, 3874560, 4924161, 1248002, 3874563, 722692, 2298629, 722694, 197383];
            }
            if (frame < 16) {
                return [-1, 1, 2, 1575939, 1050628, 1575941, 2626566, 525319, 1576192, 1576193, 4727042, 525571, 2101508, 2101509, 262, 263, 2626048, 513, 525826, 5253635, 3677700, 2100741, 2101766, 3152391, 2627328, 3677953, 2102018, 1051395, 526084, 4203269, 1051398, 3151623, 590848, 2691073, 65538, 3217411, 65540, 2692101, 590854, 2691079, 65792, 65793, 2167042, 1641731, 1641732, 591109, 2167046, 591111, 3217920, 1641985, 2692610, 1116675, 5319172, 66053, 1641990, 591367, 4793088, 2691841, 2692866, 1116931, 66308, 591621, 66310, 2167559, 2232320, 4858881, 2756610, 131075, 132100, 1181701, 2232326, 131079, 3283200, 1181953, 1181954, 656643, 2232580, 131333, 656646, 3808519, 1182208, 656897, 3808770, 1182211, 1182212, 656901, 1182214, 1707527, 657152, 2758401, 3283714, 657155, 2758404, 1707781, 3283718, 1707783, 196608, 2297857, 1247234, 2297859, 197636, 2823173, 1772550, 1772551, 2823424, 722177, 2823426, 722179, 3348740, 3874053, 1247494, 196871, 1773056, 2823681, 2298370, 1773059, 3874308, 2298373, 3348998, 722439, 4399872, 4925185, 1248002, 4399875, 722692, 2298629, 722694, 197383];
            }
            return [-1, 1, 2, 2101251, 1050628, 1050629, 2626566, 525319, 1050880, 1576193, 4201730, 525571, 2101508, 3152133, 262, 263, 2627072, 525825, 525826, 4203011, 3152388, 2100741, 3152390, 3152391, 3152640, 3677953, 3152642, 1051395, 526084, 3677957, 1051398, 3677959, 590848, 1641473, 65538, 3217411, 65540, 2692101, 590854, 2692103, 65792, 65793, 2692354, 2166019, 1641732, 591109, 2167046, 591111, 3217920, 1641985, 2692610, 1116675, 5319172, 66053, 1641990, 591367, 3743488, 3218177, 3218178, 591619, 66308, 1116933, 66310, 2692871, 2232320, 4858881, 3282946, 131075, 656388, 2232325, 2232326, 131079, 2757888, 1707265, 1181954, 1181955, 2232580, 131333, 656646, 4333831, 1182208, 656897, 3283458, 1182211, 1182212, 656901, 1182214, 1707527, 131840, 2758401, 3809026, 1182467, 3283716, 2233093, 2758406, 2758407, 196608, 2823169, 1247234, 3347459, 721924, 2823173, 1772550, 1772551, 2823424, 722177, 2823426, 722179, 3347716, 3874053, 1247494, 196871, 1773056, 2823681, 2298370, 1247747, 3348996, 2823685, 2823686, 197127, 3349248, 4399873, 722690, 3873539, 1248004, 2298629, 722694, 197383];
        }
        if (frame < 20) {
            if (frame < 18) {
                return [-1, 1, 2, 2626563, 1050628, 1050629, 2626566, 525319, 1050880, 1576193, 3152130, 525571, 2101508, 4202757, 262, 263, 2627072, 525825, 525826, 3152387, 3152388, 2100741, 4203014, 3152391, 3152640, 3152641, 4203266, 526083, 526084, 3152645, 1051398, 4203271, 590848, 1116161, 65538, 3217411, 65540, 2692101, 590854, 2692103, 65792, 65793, 3216642, 2167043, 1641732, 591109, 2692358, 591111, 3217920, 1116673, 2692610, 1116675, 5319172, 591365, 1641990, 591367, 2692864, 4268801, 3742466, 591619, 591620, 1642245, 66310, 2692871, 1707008, 4858881, 4333570, 131075, 656388, 2757637, 2756614, 656391, 2232576, 2232577, 1181954, 1181955, 2757892, 131333, 131334, 4333831, 1707520, 656897, 2758146, 1707523, 656900, 656901, 1182214, 1707527, 131840, 2758401, 3809026, 1182467, 4334340, 2233093, 2233094, 3809031, 196608, 2823169, 1247234, 3873795, 721924, 2297861, 1772550, 1772551, 3348736, 722177, 2823426, 722179, 2823428, 3874053, 1772806, 196871, 1773056, 2823681, 1773058, 1247747, 3347972, 2823685, 2298374, 197127, 2823936, 3874561, 722690, 2823939, 1773316, 1773317, 722694, 197383];
            }
            if (frame < 19) {
                return [-1, 1, 2, 2626563, 525316, 525317, 2626566, 525319, 1050880, 2101505, 2626818, 259, 1576196, 5253381, 262, 263, 2627072, 525825, 524802, 2101763, 2627076, 2101765, 5253638, 3152391, 3677952, 3152641, 5253890, 526083, 772, 3151621, 1576710, 4728583, 65536, 590849, 65538, 3742723, 65540, 2692101, 590854, 2692103, 65792, 65793, 3217666, 2167043, 1641732, 591109, 3216646, 591111, 3217920, 1116673, 2692610, 1116675, 5319172, 591365, 1641990, 591367, 2167552, 5319425, 3743490, 591619, 591620, 1642245, 66310, 2692871, 1707008, 4858881, 5384194, 131075, 656388, 3282949, 2757638, 656391, 1707264, 2757889, 1181954, 1707267, 3283204, 131333, 131334, 4859143, 2232832, 656897, 2232834, 1707523, 656900, 131589, 656902, 1707527, 131840, 2758401, 3809026, 1182467, 4859652, 2758405, 2232070, 4859655, 196608, 2823169, 1247234, 4399107, 721924, 2297861, 1247238, 1772551, 3348736, 722177, 2823426, 722179, 2823428, 3874053, 1772806, 722183, 1773056, 2823681, 1773058, 722435, 2823684, 3348997, 2297350, 197127, 1773312, 2823937, 722690, 2298627, 1773316, 1773317, 1248006, 197383];
            }
            return [-1, 1, 2, 2626563, 1050628, 525317, 2626566, 7, 1050880, 2626817, 3676418, 259, 1576196, 4202757, 262, 263, 3151360, 1051137, 524802, 2101763, 3152388, 2100741, 4203014, 3676679, 3152640, 3152641, 4727554, 526083, 772, 2627333, 1576710, 3677959, 65536, 590849, 65538, 3742723, 65540, 3742725, 590854, 3216391, 65792, 65793, 2167042, 2691331, 1641732, 591109, 3217670, 591111, 3217920, 591361, 3743234, 591363, 4793860, 591365, 1641990, 591367, 2692864, 4268801, 3743490, 591619, 591620, 1642245, 66310, 2167559, 1707008, 4858881, 5383170, 131075, 656388, 3282949, 2757638, 656391, 1707264, 3283201, 1181954, 1707267, 3283204, 131333, 131334, 4859143, 1707520, 656897, 2231810, 1707523, 656900, 131589, 656902, 1707527, 131840, 2758401, 3809026, 1707779, 4859652, 2758405, 2758406, 4333319, 196608, 3348481, 721922, 3873795, 1247236, 2297861, 1247238, 2296839, 3348736, 722177, 3348738, 722179, 2823428, 3874053, 1772806, 722183, 2298368, 2298369, 1247746, 722435, 2823684, 3348997, 2298374, 197127, 2822912, 2823937, 197378, 1773315, 1773316, 1773317, 1773318, 197383];
        }
        if (frame < 21) {
            return [-1, 1, 2, 2625539, 1050628, 525317, 2626566, 7, 1050880, 3152129, 4202754, 259, 1576196, 3152133, 262, 263, 3152384, 1051137, 524802, 2101763, 3677700, 2100741, 3152390, 3677703, 2627328, 2627329, 3677954, 771, 772, 2627333, 2100998, 2627335, 65536, 590849, 65538, 3742723, 65540, 4793349, 590854, 3217415, 65792, 65793, 1641730, 2692355, 1116420, 591109, 3217670, 591111, 3216896, 591361, 4793858, 591363, 4268548, 591365, 2167302, 591367, 3743488, 3743489, 3743490, 66307, 1116932, 1116933, 66310, 1642247, 1181696, 4858881, 4858882, 131075, 656388, 2757637, 3282950, 656391, 1181952, 3283201, 1181954, 2232579, 3283204, 131333, 131334, 4859143, 1707520, 656897, 1707522, 2232835, 656900, 131589, 656902, 1707527, 131840, 2758401, 4334338, 1707779, 4859652, 2758405, 3283718, 3283719, 196608, 3348481, 721922, 3348483, 1247236, 1772549, 1247238, 2297863, 3348736, 722177, 3348738, 722179, 2823428, 3874053, 2297094, 722183, 2298368, 2298369, 1247746, 722435, 2823684, 3348997, 2298374, 197127, 3349248, 2823937, 197378, 1773315, 2298628, 1773317, 1773318, 197383];
        }
        if (frame < 22) {
            return [-1, 1, 2, 2101251, 1050628, 5, 2626566, 7, 1050880, 4202753, 4728066, 259, 1050884, 2101509, 262, 263, 3152384, 1051137, 524802, 2101763, 4203012, 1576453, 2101766, 3677703, 1576704, 2627329, 2627330, 771, 772, 2102021, 2102022, 1576711, 65536, 590849, 65538, 4268035, 590852, 5843981, 590854, 3217415, 65792, 65793, 591106, 2692355, 591108, 591109, 3217670, 591111, 2692608, 591361, 5844490, 66051, 3217924, 591365, 2167302, 591367, 4268800, 3218177, 3742466, 66307, 1116932, 1116933, 66310, 1116935, 1181696, 4858881, 4858882, 131075, 131076, 2757637, 3282950, 656391, 1181952, 3283201, 1181954, 2757891, 3283204, 131333, 131334, 4859143, 1707520, 1181185, 1707522, 2232835, 131588, 131589, 131590, 1707527, 131840, 2758401, 4334338, 2233091, 4334340, 2758405, 3809030, 2233095, 196608, 3348481, 721922, 2823171, 1771524, 1772549, 1247238, 2822151, 3348736, 722177, 3874050, 722179, 2823428, 3874053, 2298118, 722183, 2823680, 2298369, 1247746, 197123, 2822660, 3348997, 2823686, 197127, 4399872, 2298625, 197378, 1773315, 2298628, 1773317, 2298630, 197383];
        }
        return [-1, 1, 2, 1575939, 525316, 5, 2626566, 7, 1050880, 3677441, 3677442, 259, 1576196, 2101509, 525574, 263, 3152384, 1576449, 525826, 2101763, 4203012, 2100741, 3152390, 3152391, 1576704, 2627329, 2627330, 771, 772, 3152645, 1576710, 1051399, 65536, 590849, 65538, 4268035, 590852, 4793349, 590854, 3217415, 65792, 65793, 591106, 3217667, 591108, 591109, 2692358, 591111, 2692608, 591361, 4793858, 66051, 4792836, 591365, 2167302, 1116679, 3743488, 3218177, 3743490, 66307, 1642244, 1116933, 66310, 1116935, 1181696, 4858881, 4333570, 131075, 131076, 3282949, 3808262, 656391, 1181952, 3283201, 1181954, 2757891, 2757892, 131333, 131334, 3808519, 1182208, 1182209, 1182210, 2758147, 131588, 131589, 131590, 1182215, 131840, 2758401, 4334338, 2758403, 3809028, 3809029, 3283718, 2233095, 196608, 3872769, 196610, 2823171, 1772548, 1247237, 1247238, 3348487, 3874048, 722177, 3348738, 722179, 2298116, 3874053, 2298118, 1247495, 2823680, 2298369, 1247746, 197123, 2823684, 2823685, 2298374, 197127, 3873536, 2297601, 197378, 1248003, 2298628, 1773317, 2298630, 197383];
    }
    if (frame < 34) {
        if (frame < 28) {
            if (frame < 25) {
                if (frame < 24) {
                    return [-1, 1, 2, 1574915, 525316, 5, 2626566, 7, 1050880, 3152129, 2626818, 259, 2101508, 2101509, 525574, 263, 3152384, 1576449, 525826, 1576451, 4203012, 2100741, 4727302, 3152391, 1051392, 2102017, 2626306, 771, 772, 3677957, 1576710, 1051399, 65536, 65537, 65538, 4268035, 590852, 4268037, 590854, 3217415, 65792, 65793, 591106, 3742979, 591108, 591109, 2167046, 591111, 2692608, 66049, 3742210, 66051, 5844492, 591365, 2167302, 1641991, 3217152, 3218177, 3743490, 66307, 1642244, 591621, 66310, 591623, 656384, 4858881, 3282946, 131075, 131076, 3808261, 3808262, 1181703, 656640, 3283201, 1181954, 2757891, 2757892, 131333, 131334, 2757895, 1182208, 1182209, 1182210, 2758147, 131588, 131589, 131590, 1182215, 131840, 2233089, 4334338, 3283715, 2758404, 4858629, 2758406, 2758407, 196608, 3872769, 196610, 2823171, 1772548, 1247237, 721926, 4399111, 3874048, 722177, 2823426, 722179, 2297092, 3874053, 2298118, 1247495, 3348992, 2298369, 722434, 197123, 2823684, 2823685, 1772038, 197127, 2823936, 1773313, 197378, 1248003, 2298628, 1773317, 2822918, 197383];
                }
                return [-1, 1, 2, 1050627, 4, 5, 2626566, 7, 1050880, 3152129, 2100482, 259, 2101508, 2101509, 525574, 263, 3152384, 1576449, 525826, 1576451, 4201988, 2101765, 5777934, 3152391, 1051392, 2102017, 2102018, 771, 772, 4728581, 1051398, 526087, 65536, 65537, 65538, 4268035, 590852, 3742725, 590854, 3741703, 65792, 65793, 65794, 4268291, 591108, 591109, 1641734, 591111, 2167296, 66049, 2167298, 66051, 6895116, 591365, 2691590, 2167303, 2167552, 3743489, 3743490, 66307, 2167556, 591621, 66310, 591623, 656384, 4858881, 2757634, 131075, 131076, 4333573, 4333574, 1181703, 656640, 2757889, 1181954, 2757891, 2232580, 131333, 131334, 1707271, 656896, 1182209, 1182210, 3283459, 131588, 131589, 131590, 1182215, 131840, 2233089, 4858626, 4334339, 1707780, 5909253, 2758406, 2758407, 196608, 3873793, 196610, 2823171, 1772548, 721925, 721926, 5448711, 3874048, 722177, 2298114, 722179, 1772804, 3874053, 2298118, 1772807, 3874304, 2822657, 722434, 197123, 3347972, 2298373, 722438, 197127, 2298624, 1248001, 197378, 1248003, 2822916, 1248005, 2823942, 197383];
            }
            if (frame < 26) {
                return [-1, 1, 2, 525315, 4, 5, 2626566, 7, 1050880, 2626817, 3152130, 259, 2101508, 2100485, 1050886, 263, 3152384, 1576449, 525826, 1051139, 3676676, 2100741, 4203014, 2627079, 1051392, 1576705, 3152642, 771, 772, 3677957, 1051398, 526087, 65536, 65537, 65538, 4268035, 590852, 3216389, 590854, 3741703, 65792, 65793, 65794, 5317891, 590084, 591109, 1641734, 591111, 2167296, 66049, 2692610, 66051, 5319172, 591365, 2692614, 1641991, 2167552, 4794113, 3743490, 66307, 2167556, 591621, 66310, 591623, 656384, 4858881, 2757634, 131075, 131076, 3282949, 4857862, 1181703, 656640, 2757889, 1181954, 2232579, 2232580, 131333, 131334, 1181959, 656896, 1182209, 1181186, 3282435, 131588, 131589, 131590, 1182215, 131840, 1707777, 4858626, 3809027, 1707780, 4858629, 2233094, 3809031, 196608, 3348481, 196610, 2823171, 1772548, 721925, 721926, 5449735, 3874048, 722177, 3348738, 722179, 1772804, 3874053, 2298118, 1772807, 4399616, 2823681, 722434, 197123, 2823684, 2823685, 722438, 197127, 2298624, 722689, 197378, 722691, 2298628, 1248005, 2823942, 197383];
            }
            if (frame < 27) {
                return [-1, 1, 2, 525315, 4, 5, 2626566, 7, 1050880, 2101505, 4202754, 259, 2101508, 1576197, 2101510, 263, 3152384, 1576449, 525826, 1051139, 2627076, 1576453, 3152390, 2101767, 526080, 1576705, 3677954, 771, 772, 3152645, 1576710, 526087, 65536, 65537, 65538, 4268035, 590852, 2166789, 590854, 3741703, 65792, 65793, 65794, 5844235, 65796, 591109, 1640710, 591111, 2167296, 66049, 2692610, 66051, 4268548, 591365, 2692614, 1116679, 2167552, 5843721, 4267778, 66307, 2166532, 591621, 66310, 66311, 655360, 4858881, 2757634, 131075, 131076, 2232325, 4858886, 1707015, 131328, 2757889, 656642, 1707267, 1707268, 131333, 655622, 1181959, 1181184, 1182209, 656898, 2758147, 131588, 131589, 131590, 656903, 131840, 1182465, 4859650, 3283715, 1182468, 3283717, 2233094, 5383943, 196608, 3348481, 196610, 2822147, 1772548, 721925, 721926, 5974031, 3874048, 722177, 3874050, 722179, 1247492, 3874053, 2823430, 1772807, 5450240, 2823681, 722434, 197123, 2298372, 3348997, 722438, 197127, 2823936, 722689, 197378, 722691, 2298628, 1248005, 3349254, 197383];
            }
            return [-1, 1, 2, 525315, 4, 5, 2626566, 7, 1050880, 2101505, 5253378, 259, 1576196, 1576197, 2626822, 263, 3152384, 1051137, 1051138, 525827, 2101764, 1576453, 2101766, 1576455, 526080, 1051393, 4203266, 771, 772, 2102021, 1576710, 525063, 65536, 65537, 65538, 4268035, 590852, 1641477, 590854, 3741703, 65792, 65793, 65794, 6369547, 65796, 591109, 1116422, 591111, 2167296, 66049, 2692610, 66051, 2692612, 591365, 2692614, 1116679, 1642240, 6894345, 4268802, 66307, 1642244, 591621, 66310, 66311, 131072, 4858881, 3282946, 131075, 131076, 1707013, 5383174, 1707015, 131328, 2757889, 656642, 1181955, 1181956, 131333, 656646, 656647, 1182208, 1182209, 656898, 2232835, 131588, 131589, 131590, 656903, 131840, 657153, 4859650, 2758403, 1182468, 2233093, 1707782, 6434575, 196608, 3347457, 196610, 2297859, 1772548, 196613, 721926, 5975055, 3874048, 722177, 4923650, 722179, 1247492, 3348741, 2823430, 1772807, 5975560, 2823681, 722434, 197123, 2298372, 3874309, 197126, 197127, 3349248, 722689, 197378, 722691, 2298628, 1248005, 3349254, 197383];
        }
        if (frame < 31) {
            if (frame < 29) {
                return [-1, 1, 2, 525315, 4, 5, 3150854, 7, 1050880, 2626817, 4727042, 259, 1576196, 1050885, 2101510, 263, 3152384, 1051137, 1576450, 525827, 2101764, 1576453, 2101766, 2101767, 526080, 1051393, 3677954, 771, 772, 2102021, 1576710, 775, 65536, 65537, 65538, 4268035, 590852, 1641477, 590854, 3742727, 65792, 65793, 65794, 5843203, 65796, 1116421, 1116422, 591111, 1641984, 66049, 2692610, 66051, 4267524, 591365, 3217926, 591367, 1642240, 5319425, 3743490, 66307, 1642244, 591621, 66310, 66311, 131072, 4858881, 2232322, 131075, 131076, 1181701, 5384198, 2232327, 131328, 2232577, 656642, 1181955, 1181956, 655621, 656646, 656647, 1182208, 1707521, 656898, 2232835, 131588, 131589, 131590, 656903, 131840, 657153, 4859650, 2233091, 1182468, 2233093, 1707782, 4859655, 196608, 2823169, 196610, 2297859, 1772548, 196613, 721926, 5448711, 4398336, 722177, 3348738, 722179, 1247492, 3348741, 2823430, 1772807, 5975560, 2823681, 722434, 197123, 1773060, 3348997, 197126, 197127, 3874560, 722689, 197378, 722691, 2823940, 1248005, 2823942, 197383];
            }
            if (frame < 30) {
                return [-1, 1, 2, 3, 4, 5, 3151878, 7, 1050880, 3151105, 3677442, 259, 1576196, 1050885, 1576198, 263, 3152384, 1051137, 2101762, 515, 1576452, 1576453, 1576454, 2101767, 526080, 526081, 3152642, 771, 772, 2102021, 1576710, 775, 65536, 65537, 65538, 4268035, 590852, 1116165, 590854, 3742727, 65792, 65793, 65794, 4793603, 65796, 1116421, 1116422, 591111, 1641984, 66049, 2167298, 66051, 5319172, 591365, 3742214, 591367, 1642240, 3743489, 3218178, 66307, 1642244, 1116933, 66310, 66311, 131072, 4858881, 1707010, 131075, 131076, 1181701, 5384206, 2232327, 131328, 1707265, 131330, 656643, 1181956, 656645, 656646, 656647, 1707520, 1707521, 656898, 2232835, 131588, 131589, 131590, 656903, 131840, 657153, 4859650, 2233091, 1182468, 2233093, 1707782, 3283719, 196608, 2823169, 196610, 2823171, 1772548, 196613, 721926, 4399111, 4399360, 722177, 2298114, 722179, 722180, 3348741, 2823430, 1247495, 5975560, 3347969, 722434, 197123, 1773060, 3347973, 197126, 197127, 4399872, 197377, 197378, 197379, 2823940, 1248005, 2298630, 197383];
            }
            return [-1, 1, 2, 3, 4, 5, 3151878, 7, 1050880, 3676417, 2626818, 259, 1050884, 525573, 1050886, 263, 2627072, 525825, 2627074, 515, 1576452, 1576453, 1576454, 2627079, 526080, 526081, 2102018, 771, 772, 1576709, 1576710, 775, 65536, 65537, 65538, 4268035, 590852, 1116165, 1116166, 3742727, 65792, 65793, 65794, 3742979, 65796, 1116421, 1116422, 591111, 1641984, 66049, 1641986, 66051, 6894092, 591365, 3743238, 591367, 1642240, 2167553, 3218178, 66307, 1642244, 1116933, 66310, 66311, 131072, 4858881, 1181698, 131075, 131076, 1181701, 5909518, 2757639, 131328, 1181953, 131330, 656643, 656644, 656645, 656646, 132359, 2232832, 1707521, 655874, 2232835, 131588, 131589, 131590, 656903, 131840, 657153, 4859650, 1707779, 1182468, 1707781, 1182470, 1707783, 196608, 2823169, 196610, 2823171, 1247236, 196613, 721926, 3873799, 4399360, 722177, 1247490, 196867, 722180, 3348741, 2823430, 1247495, 5975560, 3347969, 722434, 197123, 1247748, 2823685, 197126, 197127, 4924160, 197377, 197378, 197379, 3349252, 1248005, 1248006, 197383];
        }
        if (frame < 32) {
            return [-1, 1, 2, 3, 4, 5, 3151878, 7, 1050880, 3152129, 3152130, 259, 1050884, 525573, 1050886, 263, 2627072, 525825, 2101762, 515, 1051140, 1576453, 1576454, 2627079, 768, 526081, 2627330, 771, 772, 1576709, 1576710, 775, 65536, 65537, 65538, 3742723, 590852, 1116165, 1116166, 3742727, 65792, 65793, 65794, 3742979, 65796, 1116421, 591110, 591111, 1641984, 66049, 1116674, 66051, 5844492, 591365, 4268550, 591367, 1116928, 2167553, 2692866, 66307, 1116932, 2167557, 66310, 66311, 131072, 4858881, 1181698, 131075, 131076, 656389, 5909518, 2232327, 131328, 1181953, 131330, 656643, 656644, 656645, 656646, 131335, 2758144, 2232833, 131586, 2232835, 131588, 131589, 131590, 656903, 131840, 657153, 4859650, 1707779, 1182468, 2233093, 1182470, 1707783, 196608, 2823169, 196610, 2297859, 1247236, 196613, 721926, 3348487, 4398336, 722177, 1247490, 196867, 722180, 2823429, 2823430, 1247495, 5449216, 3348993, 722434, 197123, 1247748, 2298373, 197126, 197127, 3873536, 197377, 197378, 197379, 2823940, 1248005, 1248006, 197383];
        }
        if (frame < 33) {
            return [-1, 1, 2, 3, 4, 5, 3151878, 7, 1050880, 3152129, 3676418, 259, 1050884, 525573, 525574, 263, 2101760, 525825, 1576450, 515, 1051140, 1576453, 1051142, 3152391, 768, 769, 2627330, 771, 772, 1576709, 1051398, 775, 65536, 65537, 65538, 3741699, 590852, 1116165, 1641478, 3742727, 65792, 65793, 65794, 4268291, 65796, 1116421, 591110, 591111, 1641984, 66049, 1116674, 66051, 4793860, 66053, 4268550, 591367, 1116928, 2167553, 2167554, 66307, 591620, 3218181, 66310, 66311, 131072, 4857857, 656386, 131075, 131076, 656389, 5908494, 2231303, 131328, 1181953, 131330, 656643, 656644, 656645, 656646, 131335, 3808768, 2232833, 131586, 2232835, 131588, 131589, 131590, 656903, 131840, 131841, 4859650, 2233091, 657156, 2233093, 1182470, 1706759, 196608, 2297857, 196610, 1772547, 1247236, 196613, 721926, 3347463, 3874048, 722177, 1247490, 196867, 721156, 2823429, 2823430, 1247495, 4399616, 3873281, 197122, 197123, 1247748, 2298373, 197126, 197127, 2823936, 197377, 197378, 197379, 2822916, 1248005, 1248006, 197383];
        }
        return [-1, 1, 2, 3, 4, 5, 3151878, 7, 1049856, 3152129, 3677442, 259, 1050884, 261, 525574, 263, 2101760, 1051137, 1051138, 515, 525828, 1576453, 1051142, 3152391, 768, 769, 2627330, 771, 772, 1051397, 1051398, 775, 65536, 65537, 65538, 3217411, 590852, 1116165, 2166790, 3742727, 65792, 65793, 65794, 4268291, 65796, 1116421, 591110, 591111, 1641984, 66049, 591362, 66051, 4268548, 66053, 4793862, 591367, 591616, 2166529, 1642242, 66307, 591620, 4268805, 66310, 66311, 131072, 4333569, 656386, 131075, 131076, 656389, 5908494, 1707015, 131328, 656641, 131330, 656643, 656644, 656645, 656646, 131335, 4334080, 2232833, 131586, 2232835, 131588, 131589, 131590, 131591, 131840, 131841, 4859650, 2233091, 657156, 2233093, 1182470, 1182471, 196608, 2297857, 196610, 1247235, 721924, 196613, 721926, 2823175, 3874048, 1246465, 722178, 196867, 196868, 2823429, 3347718, 1247495, 3873280, 3874305, 197122, 197123, 1247748, 1773061, 197126, 197127, 1773312, 197377, 197378, 197379, 2298628, 1248005, 722694, 197383];
    }
    if (frame < 40) {
        if (frame < 37) {
            if (frame < 35) {
                return [-1, 1, 2, 3, 4, 5, 3677190, 7, 525568, 3151105, 4202754, 259, 1050884, 261, 525574, 263, 2101760, 1051137, 1051138, 515, 525828, 1576453, 1051142, 3676679, 768, 769, 2627330, 771, 772, 1051397, 1051398, 775, 65536, 65537, 65538, 2692099, 590852, 1116165, 2166790, 3742727, 65792, 65793, 65794, 3742979, 65796, 1116421, 591110, 591111, 1116672, 66049, 591362, 66051, 4793860, 66053, 4793862, 591367, 591616, 1642241, 1116930, 66307, 591620, 3218181, 66310, 66311, 131072, 4333569, 656386, 131075, 131076, 656389, 5384198, 1705991, 131328, 656641, 131330, 131331, 131332, 1181957, 656646, 131335, 3283456, 2757121, 131586, 1707523, 131588, 131589, 131590, 131591, 131840, 131841, 4859650, 2758403, 657156, 1707781, 657158, 1182471, 196608, 2823169, 196610, 1247235, 1247236, 196613, 721926, 3873799, 3874048, 1247489, 722178, 196867, 196868, 2822405, 2823430, 1247495, 3874304, 3348993, 197122, 197123, 1247748, 1773061, 197126, 197127, 1772288, 197377, 197378, 197379, 2298628, 1248005, 722694, 197383];
            }
            if (frame < 36) {
                return [-1, 1, 2, 3, 4, 5, 3677190, 7, 525568, 2626817, 4728066, 259, 1050884, 261, 525574, 263, 2101760, 1051137, 525826, 515, 516, 1576453, 1051142, 3677703, 768, 769, 3151618, 525059, 772, 1051397, 1051398, 775, 65536, 65537, 590850, 2692099, 590852, 590853, 2692102, 3742727, 65792, 65793, 65794, 3217667, 65796, 1116421, 591110, 591111, 1116672, 66049, 66050, 66051, 5844492, 66053, 4793862, 591367, 591616, 1642241, 591618, 66307, 591620, 2692869, 66310, 66311, 131072, 4333569, 131074, 131075, 131076, 656389, 5384198, 1181703, 131328, 656641, 131330, 131331, 131332, 1181957, 656646, 131335, 2232832, 2758145, 131586, 1707523, 131588, 131589, 131590, 131591, 131840, 131841, 4859650, 3283715, 657156, 1182469, 657158, 1182471, 196608, 2823169, 196610, 721923, 1247236, 196613, 721926, 5449735, 3348736, 1247489, 722178, 196867, 196868, 2298117, 2823430, 1247495, 3874304, 3348993, 197122, 197123, 1247748, 1773061, 197126, 197127, 1248000, 197377, 197378, 197379, 1773316, 722693, 722694, 197383];
            }
            return [-1, 1, 2, 3, 4, 5, 3677190, 7, 525568, 2101505, 5253378, 259, 1050884, 261, 525574, 263, 2101760, 1051137, 525826, 515, 516, 2100741, 1050118, 3677703, 768, 769, 3152642, 526083, 772, 1051397, 1051398, 775, 65536, 65537, 590850, 2166787, 590852, 590853, 2692102, 4267015, 65792, 65793, 65794, 2692355, 65796, 1116421, 591110, 591111, 1116672, 66049, 66050, 66051, 6894092, 66053, 5318150, 1116679, 66304, 1642241, 591618, 66307, 591620, 1642245, 66310, 66311, 131072, 4333569, 131074, 131075, 131076, 131077, 4858886, 1181703, 131328, 131329, 131330, 131331, 131332, 1181957, 656646, 131335, 1182208, 2758145, 131586, 1182211, 131588, 131589, 131590, 131591, 131840, 131841, 4859650, 3809027, 657156, 1182469, 657158, 1182471, 196608, 2823169, 196610, 721923, 1247236, 196613, 721926, 7024655, 3348736, 1247489, 722178, 196867, 196868, 2298117, 2823430, 1247495, 3874304, 2823681, 197122, 197123, 1247748, 1773061, 197126, 197127, 1248000, 197377, 197378, 197379, 1773316, 722693, 722694, 197383];
        }
        if (frame < 38) {
            return [-1, 1, 2, 3, 4, 5, 3677190, 7, 525568, 2101505, 4727042, 259, 525572, 261, 525574, 263, 1576448, 1576449, 525826, 515, 516, 1576453, 525830, 3677703, 768, 769, 3677954, 526083, 772, 1051397, 1051398, 775, 65536, 65537, 590850, 2692099, 590852, 590853, 2692102, 4267015, 65792, 65793, 65794, 3742979, 65796, 1116421, 591110, 591111, 1116672, 66049, 66050, 66051, 6368780, 66053, 5318150, 1641991, 66304, 1642241, 591618, 66307, 591620, 1116933, 66310, 66311, 131072, 4333569, 131074, 131075, 131076, 131077, 4858886, 656391, 131328, 131329, 131330, 131331, 131332, 1707269, 656646, 131335, 1182208, 2758145, 131586, 1182211, 131588, 131589, 131590, 131591, 131840, 131841, 4859650, 3283715, 657156, 657157, 657158, 1181447, 196608, 3347457, 196610, 721923, 1247236, 196613, 721926, 5449735, 3348736, 1247489, 196866, 196867, 196868, 2298117, 2823430, 1247495, 3874304, 2298369, 197122, 197123, 1247748, 1247749, 197126, 197127, 1248000, 197377, 197378, 197379, 1773316, 722693, 722694, 197383];
        }
        if (frame < 39) {
            return [-1, 1, 2, 3, 4, 5, 3677190, 7, 525568, 1576193, 3677442, 259, 525572, 261, 525574, 263, 1576448, 1576449, 525826, 515, 516, 1576453, 525830, 3677703, 768, 769, 4728578, 526083, 772, 526085, 526086, 775, 65536, 65537, 590850, 3217411, 590852, 590853, 2166790, 3742727, 65792, 65793, 65794, 4268291, 65796, 1116421, 66822, 591111, 1116672, 66049, 66050, 66051, 5319180, 66053, 5318150, 2167303, 66304, 1642241, 66306, 66307, 66308, 1116933, 591622, 66311, 131072, 4333569, 131074, 131075, 131076, 131077, 4333574, 656391, 131328, 131329, 131330, 131331, 131332, 1707269, 656646, 131335, 1182208, 3283457, 131586, 656899, 131588, 131589, 131590, 131591, 131840, 131841, 4859650, 2758403, 657156, 657157, 657158, 657159, 196608, 3348481, 196610, 196611, 1247236, 196613, 721926, 4399111, 3348736, 1247489, 196866, 196867, 196868, 2298117, 2823430, 1247495, 3874304, 2298369, 197122, 197123, 1247748, 1247749, 197126, 197127, 1248000, 197377, 197378, 197379, 1773316, 722693, 722694, 197383];
        }
        return [-1, 1, 2, 3, 4, 5, 3677190, 7, 525568, 1576193, 3152130, 259, 525572, 261, 1050886, 263, 1576448, 2101761, 525826, 515, 516, 1576453, 525830, 3152391, 768, 769, 5779210, 1051395, 772, 526085, 526086, 775, 65536, 65537, 590850, 3742723, 590852, 590853, 2166790, 3742727, 65792, 65793, 65794, 5318915, 65796, 1641733, 65798, 591111, 1116672, 66049, 66050, 66051, 4793860, 66053, 5318150, 2692615, 66304, 1642241, 66306, 66307, 66308, 591621, 591622, 66311, 131072, 4333569, 131074, 131075, 131076, 131077, 3808262, 656391, 131328, 131329, 131330, 131331, 131332, 2232581, 656646, 131335, 1182208, 3283457, 131586, 656899, 131588, 131589, 131590, 131591, 131840, 131841, 4859650, 2233091, 657156, 657157, 657158, 657159, 196608, 3348481, 196610, 196611, 1247236, 196613, 721926, 3347463, 3873024, 1247489, 196866, 196867, 196868, 2298117, 2823430, 1247495, 3874304, 2298369, 197122, 197123, 1247748, 1247749, 197126, 197127, 1248000, 197377, 197378, 197379, 1773316, 722693, 197382, 197383];
    }
    if (frame < 43) {
        if (frame < 41) {
            return [-1, 1, 2, 3, 4, 5, 3677190, 7, 525568, 1576193, 2626818, 259, 525572, 261, 2101510, 263, 1576448, 3152385, 1051138, 515, 516, 1576453, 524806, 3152391, 768, 769, 4728578, 1051395, 772, 526085, 526086, 775, 65536, 65537, 1116162, 3742723, 590852, 590853, 1641478, 4267015, 65792, 65793, 65794, 4793603, 65796, 1641733, 65798, 591111, 1116672, 66049, 66050, 66051, 4268548, 66053, 4793862, 2167303, 66304, 1116929, 66306, 66307, 66308, 1116933, 591622, 66311, 131072, 4332545, 131074, 131075, 131076, 131077, 3808262, 656391, 131328, 131329, 131330, 131331, 131332, 2232581, 656646, 131335, 1707520, 3283457, 131586, 655875, 131588, 131589, 131590, 131591, 131840, 131841, 4859650, 2233091, 657156, 131845, 131846, 657159, 196608, 3348481, 196610, 196611, 1772548, 196613, 721926, 2823175, 3348736, 1247489, 196866, 196867, 196868, 2298117, 2823430, 1247495, 4924928, 2298369, 197122, 197123, 1246724, 1247749, 197126, 197127, 1248000, 197377, 197378, 197379, 1248004, 722693, 197382, 197383];
        }
        if (frame < 42) {
            return [-1, 1, 2, 3, 4, 5, 3151878, 7, 525568, 1576193, 2625794, 259, 525572, 261, 2626822, 263, 1576448, 3677697, 1576450, 515, 516, 1576453, 518, 3152391, 768, 769, 3676930, 1576707, 772, 526085, 526086, 775, 65536, 65537, 1116162, 3742723, 1116164, 590853, 1641478, 4268039, 65792, 65793, 65794, 4793603, 65796, 1641733, 65798, 591111, 1116672, 66049, 66050, 66051, 3743236, 66053, 4793862, 2167303, 66304, 1116929, 66306, 66307, 66308, 1116933, 591622, 66311, 131072, 3808257, 131074, 131075, 131076, 131077, 3282950, 656391, 131328, 131329, 131330, 131331, 131332, 2757893, 656646, 131335, 2232832, 3283457, 131586, 131587, 131588, 131589, 131590, 131591, 131840, 131841, 4859650, 1707779, 657156, 131845, 131846, 657159, 196608, 3348481, 196610, 196611, 1772548, 196613, 721926, 2823175, 3348736, 1247489, 196866, 196867, 196868, 2298117, 2823430, 1247495, 5975560, 2297345, 197122, 197123, 722436, 1247749, 197126, 197127, 1248000, 197377, 197378, 197379, 1248004, 722693, 197382, 197383];
        }
        return [-1, 1, 2, 3, 4, 5, 3151878, 7, 525568, 1050881, 2101506, 259, 525572, 261, 3677446, 263, 1576448, 4728321, 2100738, 515, 516, 1576453, 518, 2627079, 768, 769, 2102018, 1576707, 772, 526085, 526086, 775, 65536, 65537, 1116162, 3742723, 1116164, 590853, 1116166, 4268039, 65792, 65793, 65794, 4268291, 65796, 1641733, 65798, 591111, 1116672, 66049, 66050, 66051, 3217924, 66053, 4793862, 1641991, 66304, 1116929, 66306, 66307, 66308, 1116933, 591622, 66311, 131072, 3808257, 131074, 131075, 131076, 131077, 3282950, 656391, 131328, 131329, 131330, 131331, 131332, 2757893, 656646, 131335, 3283456, 3283457, 131586, 131587, 131588, 131589, 131590, 131591, 131840, 131841, 4859650, 1707779, 657156, 131845, 131846, 657159, 196608, 3873793, 196610, 196611, 2297860, 196613, 721926, 2823175, 2823424, 1247489, 196866, 196867, 196868, 2297093, 2823430, 1247495, 6500872, 1773057, 197122, 197123, 722436, 1247749, 197126, 197127, 1246976, 197377, 197378, 197379, 1248004, 722693, 197382, 197383];
    }
    if (frame < 44) {
        return [-1, 1, 2, 3, 4, 5, 3676166, 7, 525568, 1050881, 1576194, 259, 525572, 261, 3152134, 263, 1576448, 4728321, 2627074, 515, 516, 1576453, 518, 2627079, 768, 769, 2102018, 2102019, 772, 526085, 526086, 775, 65536, 65537, 1641474, 3742723, 1116164, 590853, 1116166, 4268039, 65792, 65793, 65794, 3742979, 65796, 1641733, 65798, 591111, 1116672, 66049, 66050, 66051, 3217924, 66053, 4793862, 1116679, 66304, 1116929, 66306, 66307, 66308, 1642245, 591622, 66311, 131072, 3808257, 131074, 131075, 131076, 131077, 2757638, 656391, 131328, 131329, 131330, 131331, 131332, 2757893, 656646, 131335, 3808768, 3283457, 131586, 131587, 131588, 131589, 131590, 131591, 131840, 131841, 4859650, 1707779, 657156, 131845, 131846, 657159, 196608, 3872769, 196610, 196611, 2823172, 196613, 720902, 3873799, 2823424, 1247489, 196866, 196867, 196868, 1772805, 2823430, 1247495, 6500872, 1773057, 197122, 197123, 722436, 1247749, 197126, 197127, 722688, 197377, 197378, 197379, 1248004, 722693, 197382, 197383];
    }
    if (frame < 45) {
        return [-1, 1, 2, 3, 4, 5, 3677190, 7, 525568, 1050881, 1576194, 259, 525572, 261, 2626822, 263, 1576448, 4203009, 3152386, 515, 516, 1576453, 518, 2627079, 768, 769, 2102018, 2102019, 772, 526085, 526086, 775, 65536, 65537, 1641474, 4267011, 1116164, 590853, 1116166, 4268039, 65792, 65793, 65794, 3742979, 65796, 1641733, 65798, 591111, 1116672, 66049, 66050, 66051, 3217924, 66053, 4792838, 1116679, 66304, 1116929, 66306, 66307, 66308, 2692869, 591622, 66311, 131072, 3808257, 131074, 131075, 131076, 131077, 2757638, 656391, 131328, 131329, 131330, 131331, 131332, 2757893, 656646, 131335, 4333056, 3807745, 131586, 131587, 131588, 131589, 131590, 131591, 131840, 131841, 4859650, 1707779, 657156, 131845, 131846, 657159, 196608, 3348481, 196610, 196611, 3347460, 196613, 196614, 4399111, 2823424, 1247489, 196866, 196867, 196868, 1772805, 2822406, 1247495, 6499848, 1773057, 197122, 197123, 722436, 722437, 197126, 197127, 722688, 197377, 197378, 197379, 1248004, 722693, 197382, 197383];
    }
    return [-1, 1, 2, 3, 4, 5, 4202502, 7, 525568, 1050881, 1576194, 259, 525572, 261, 1576198, 263, 1576448, 4203009, 3677698, 515, 516, 1576453, 518, 2627079, 768, 769, 2102018, 2102019, 772, 526085, 526086, 775, 65536, 65537, 1641474, 4268035, 1116164, 590853, 1116166, 4268039, 65792, 65793, 65794, 3217667, 65796, 1641733, 65798, 591111, 1116672, 66049, 66050, 66051, 3216900, 66053, 4268550, 591367, 66304, 1116929, 66306, 66307, 66308, 3743493, 591622, 66311, 131072, 3808257, 131074, 131075, 131076, 131077, 2757638, 656391, 131328, 131329, 131330, 131331, 131332, 2757893, 656646, 131335, 4858368, 3808769, 131586, 131587, 131588, 131589, 131590, 131591, 131840, 131841, 4858626, 1707779, 132868, 131845, 131846, 657159, 196608, 3348481, 196610, 196611, 3348484, 196613, 196614, 5448711, 2823424, 1247489, 196866, 196867, 196868, 1772805, 2298118, 1772807, 5975560, 1773057, 197122, 197123, 722436, 722437, 197126, 197127, 722688, 197377, 197378, 197379, 722692, 722693, 197382, 197383];
}

(:extendedCode)
function ray7(frame as Number) as Array<Number> {
    if (frame < 23) {
        if (frame < 11) {
            if (frame < 5) {
                if (frame < 2) {
                    if (frame < 1) {
                        return [-1, 1, 525314, 1050627, 6828044, 1050629, 2101254, 7, 1576192, 3152129, 3152130, 3677443, 4728068, 3152133, 262, 263, 525824, 5778953, 514, 1576451, 1051140, 525829, 3677702, 2627079, 1576704, 526081, 5779210, 3152643, 526084, 2102021, 6303502, 3151623, 2692096, 3742721, 3217410, 2166787, 5842956, 3217413, 2166790, 3217415, 4793600, 1116417, 2692354, 65795, 591108, 1641733, 65798, 591111, 66048, 66049, 5319170, 4793859, 591364, 1116677, 7419406, 1640967, 5319424, 591617, 1116930, 3218179, 2167556, 1642245, 6895374, 1116935, 2232320, 2757633, 2232322, 1707011, 1707012, 5384197, 1181702, 2232327, 5909768, 1181953, 131330, 2232579, 1707268, 3808517, 5384454, 5383431, 131584, 3808769, 131586, 1182211, 3283460, 656901, 656902, 656903, 2233088, 3809025, 4334338, 1182467, 656132, 1181445, 1182470, 2233095, 1247232, 1772545, 3873794, 721923, 1247236, 4399109, 3873798, 1247239, 1247488, 4924673, 3874050, 5974283, 3874052, 3348741, 722182, 722183, 722432, 2823681, 2298370, 7550475, 197124, 3874309, 2298374, 1247751, 1248000, 197377, 5450498, 722691, 722692, 2823941, 197382, 1773319];
                    }
                    return [-1, 1, 525314, 1050627, 6829068, 1050629, 2101254, 7, 1576192, 3152129, 3152130, 3677443, 4728068, 3152133, 262, 263, 1051136, 5778953, 514, 1576451, 1051140, 525829, 3152390, 3152391, 1576704, 526081, 5779210, 3152643, 526084, 2102021, 6303502, 2627335, 2692096, 3742721, 3217410, 2166787, 5318660, 3217413, 2166790, 3217415, 4792576, 1116417, 2692354, 65795, 591108, 1641733, 65798, 591111, 66048, 66049, 5319170, 4793859, 591364, 1116677, 6368782, 1641991, 5318400, 591617, 1116930, 3218179, 2167556, 1642245, 5844750, 1116935, 2232320, 2757633, 2232322, 1707011, 1707012, 5383173, 1181702, 2232327, 5384448, 1180929, 131330, 2232579, 1707268, 3808517, 5384454, 5384455, 131584, 3807745, 131586, 1182211, 3283460, 656901, 656902, 656903, 2757376, 3809025, 4334338, 1182467, 131844, 1181445, 1182470, 2233095, 1247232, 1772545, 3872770, 721923, 1247236, 4399109, 3873798, 1247239, 1247488, 5448961, 3874050, 5975307, 3874052, 3348741, 722182, 722183, 722432, 3348993, 2298370, 7026187, 197124, 4398597, 2298374, 1247751, 1248000, 197377, 5450498, 722691, 722692, 2823941, 197382, 2297607];
                }
                if (frame < 3) {
                    return [-1, 1, 525314, 1050627, 6829068, 1050629, 2101254, 7, 1576192, 3677441, 3152130, 3677443, 4727044, 3152133, 262, 263, 1051136, 5778953, 514, 1576451, 1051140, 525829, 3152390, 3676679, 1576704, 526081, 5779210, 3152643, 526084, 2102021, 6303502, 2626311, 2692096, 3742721, 3217410, 2166787, 5318660, 3217413, 2166790, 3217415, 4268288, 1116417, 2692354, 65795, 591108, 1641733, 65798, 591111, 66048, 66049, 5319170, 4793859, 591364, 1116677, 5319174, 1641991, 4794112, 591617, 1116930, 3217155, 2167556, 1642245, 5319430, 1116935, 2232320, 2757633, 2232322, 1707011, 1707012, 4858885, 1181702, 2232327, 4858112, 656641, 131330, 2232579, 2232580, 4332805, 5384454, 5384455, 131584, 3283457, 131586, 1182211, 3283460, 656901, 656902, 1182215, 2758400, 3808001, 4333314, 1182467, 131844, 1181445, 1182470, 2233095, 1247232, 1772545, 3348482, 721923, 1247236, 4399109, 3348486, 1247239, 1247488, 5449985, 4399362, 6500619, 3874052, 3348741, 722182, 722183, 722432, 3348993, 2298370, 7026187, 197124, 4398597, 2298374, 1247751, 1248000, 197377, 5449474, 722691, 722692, 2823941, 197382, 2298631];
                }
                if (frame < 4) {
                    return [-1, 1, 525314, 1050627, 6829068, 1050629, 2101254, 525319, 1576192, 3677441, 3676418, 3677443, 4202756, 3151109, 262, 263, 1051136, 5778953, 514, 1576451, 1051140, 525829, 2627078, 3677703, 1576704, 526081, 5779210, 2627331, 526084, 2102021, 6304526, 2102023, 2692096, 4267009, 3217410, 2166787, 5318660, 3217413, 2166790, 3217415, 4268288, 1641729, 3216642, 65795, 591108, 1641733, 65798, 591111, 66048, 66049, 5319170, 4793859, 591364, 1116677, 4268550, 1641991, 4794112, 591617, 1116930, 3217155, 2167556, 1642245, 4268806, 1116935, 2232320, 2757633, 2232322, 1707011, 1707012, 4858885, 1181702, 2232327, 3808512, 656641, 131330, 2232579, 2232580, 4333829, 4859142, 5384455, 132608, 3283457, 131586, 1182211, 3283460, 1181189, 656902, 1182215, 2758400, 3283713, 3809026, 1182467, 131844, 1181445, 1182470, 2233095, 1247232, 1247233, 2823170, 721923, 1247236, 4399109, 3348486, 1247239, 1247488, 5975305, 4399362, 7024907, 3874052, 2823429, 722182, 722183, 722432, 3348993, 2298370, 7026187, 197124, 4398597, 2298374, 1772039, 1248000, 197377, 4925186, 722691, 722692, 2823941, 197382, 2298631];
                }
                return [-1, 1, 525314, 1050627, 6829068, 1575941, 2625542, 525319, 1576192, 3152129, 3152130, 3677443, 4202756, 2626821, 262, 263, 1051136, 5778953, 514, 1576451, 1575428, 525829, 2627078, 3677703, 1576704, 526081, 5779210, 2627331, 526084, 2102021, 6303502, 2102023, 2692096, 4268033, 3217410, 2166787, 5317636, 3217413, 2166790, 3217415, 4268288, 1641729, 3742978, 65795, 591108, 1641733, 65798, 591111, 66048, 66049, 5319170, 4793859, 591364, 1116677, 3743238, 1641991, 4794112, 591617, 1116930, 2692867, 2167556, 1642245, 3743494, 1116935, 2232320, 2757633, 2232322, 1705987, 1707012, 4333573, 1181702, 2757639, 3283200, 656641, 131330, 2232579, 2232580, 4333829, 4859142, 5908743, 656896, 3283457, 655874, 1182211, 3808772, 1182213, 656902, 1182215, 3282688, 3283713, 3809026, 1182467, 131844, 1182469, 1182470, 2233095, 1247232, 1247233, 2297858, 721923, 1247236, 4399109, 3348486, 1247239, 1247488, 5449985, 4924674, 6500619, 3874052, 3348741, 722182, 722183, 722432, 3348993, 2298370, 7026187, 197124, 4399621, 2297350, 1773063, 1773312, 197377, 4399874, 722691, 722692, 2823941, 197382, 2298631];
            }
            if (frame < 8) {
                if (frame < 6) {
                    return [-1, 1, 525314, 1050627, 6829068, 1575941, 2626566, 525319, 1576192, 3152129, 3152130, 3677443, 3677444, 2101509, 262, 263, 1576448, 5253633, 514, 1576451, 1576452, 525829, 2101766, 4201991, 1576704, 526081, 5779210, 2102019, 1051396, 2102021, 6303502, 2102023, 2692096, 4268033, 3217410, 2691075, 4793348, 3217413, 2166790, 3216391, 4268288, 2167041, 4268290, 65795, 591108, 1641733, 65798, 591111, 66048, 66049, 5319170, 4268547, 591364, 1116677, 3742214, 1641991, 4794112, 591617, 1116930, 2692867, 2167556, 1642245, 3218182, 1641223, 2232320, 2756609, 2232322, 1181699, 2232324, 4332549, 1181702, 2757639, 3282176, 656641, 131330, 2756867, 2757892, 4333829, 4859142, 5909775, 656896, 3283457, 656898, 1182211, 3808772, 1182213, 656902, 1707527, 3283712, 3283713, 3809026, 1182467, 657156, 1182469, 1182470, 1707783, 1772544, 1247233, 2297858, 721923, 1247236, 3873797, 3348486, 1247239, 1772800, 5448961, 5449986, 6499595, 3874052, 3348741, 722182, 1247495, 722432, 3873281, 2298370, 7026187, 197124, 4924933, 1773062, 1773063, 2298624, 197377, 3874562, 722691, 722692, 3349253, 197382, 2822919];
                }
                if (frame < 7) {
                    return [-1, 1, 525314, 1050627, 7353356, 1575941, 2626566, 525319, 1576192, 3152129, 3151106, 3677443, 3676420, 1576197, 262, 263, 1576448, 5253633, 514, 1576451, 1576452, 525829, 2101766, 4203015, 1051392, 526081, 5779210, 1576707, 1051396, 2102021, 6303502, 2102023, 2692096, 4793345, 3741698, 2691075, 4792324, 3217413, 2166790, 3216391, 4267264, 2167041, 4793602, 65795, 591108, 1641733, 65798, 1115399, 66048, 66049, 5843466, 4268547, 591364, 1116677, 3217926, 1641991, 4794112, 591617, 1116930, 2691843, 2167556, 1642245, 2691846, 1642247, 2232320, 2232321, 2232322, 1181699, 2232324, 3808261, 1181702, 3282951, 2757888, 656641, 131330, 2756867, 2757892, 4333829, 4858118, 5909775, 656896, 2758145, 656898, 1182211, 3808772, 1182213, 656902, 2232839, 3809024, 3808001, 3809026, 1182467, 657156, 1182469, 1707782, 1707783, 1772544, 1247233, 1772546, 721923, 1247236, 3873797, 3873798, 1247239, 1772800, 4924673, 5974282, 5975307, 3348740, 3348741, 1247494, 1247495, 722432, 3874305, 2298370, 7026187, 197124, 5449221, 1773062, 1773063, 2298624, 197377, 2823938, 722691, 722692, 3349253, 197382, 2823943];
                }
                return [-1, 1, 525314, 1050627, 6829068, 2101253, 2626566, 525319, 2101504, 3676417, 3151106, 3677443, 3152132, 2101509, 262, 263, 1576448, 4728321, 514, 1576451, 1576452, 1050117, 2101766, 3677703, 1051392, 526081, 5779210, 1576707, 1051396, 2102021, 5779214, 2102023, 2692096, 4792321, 3742722, 2691075, 4268036, 3217413, 2166790, 2692103, 4267264, 2167041, 4268290, 65795, 591108, 1641733, 65798, 1116423, 66048, 66049, 5844490, 3743235, 591364, 1116677, 3743238, 1641991, 4794112, 591617, 1115906, 2167555, 2167556, 1642245, 2167558, 1116935, 2232320, 2232321, 2232322, 1707011, 2757636, 3282949, 1181702, 3282951, 2757888, 656641, 131330, 2756867, 2756868, 4333829, 5909766, 6435087, 656896, 2758145, 656898, 1182211, 4334084, 1182213, 656902, 2758151, 4334336, 3809025, 3283714, 1182467, 657156, 1182469, 1707782, 1707783, 1247232, 1247233, 1772546, 1247235, 1772548, 3873797, 3873798, 1247239, 1772800, 4399361, 4923650, 5449987, 3348740, 3348741, 1247494, 1247495, 722432, 3348993, 2298370, 7025163, 197124, 5975565, 1773062, 1773063, 2823936, 197377, 2298626, 722691, 722692, 4398853, 197382, 2298631];
            }
            if (frame < 9) {
                return [-1, 1, 525314, 1050627, 6829068, 2626565, 2626566, 525319, 2101504, 3677441, 3151106, 3677443, 2626820, 2101509, 262, 263, 1576448, 4203009, 514, 1576451, 1576452, 1051141, 2101766, 3152391, 1051392, 526081, 5779210, 1051395, 1051396, 2102021, 5779214, 2102023, 2692096, 4268033, 3742722, 2166787, 3742724, 3217413, 2166790, 2692103, 4267264, 2167041, 3742978, 65795, 591108, 1116421, 65798, 1116423, 66048, 66049, 5844490, 3743235, 591364, 1116677, 4792838, 1641991, 4794112, 591617, 591618, 1642243, 2167556, 1642245, 2167558, 1116935, 2232320, 2232321, 2232322, 1707011, 3282948, 3281925, 1181702, 3808263, 2757888, 656641, 131330, 2756867, 2232580, 4332805, 6960398, 6960399, 656896, 2758145, 656898, 1182211, 4859396, 1182213, 656902, 3283463, 4859648, 4334337, 3283714, 1182467, 657156, 1182469, 1707782, 1707783, 1247232, 1247233, 1247234, 1247235, 1772548, 3873797, 3873798, 1246215, 1772800, 3874049, 3874050, 4924675, 3348740, 3873029, 1247494, 1247495, 722432, 2822657, 2298370, 6500875, 197124, 7026189, 1773062, 1773063, 2823936, 197377, 2298626, 722691, 722692, 4925189, 197382, 1773319];
            }
            if (frame < 10) {
                return [-1, 1, 2, 1050627, 6829068, 2626565, 2626566, 525319, 2626816, 4202753, 3151106, 3677443, 2101508, 2626821, 262, 263, 1576448, 4201985, 514, 1576451, 1576452, 1051141, 2101766, 2626055, 1051392, 526081, 5779210, 526083, 1576708, 2102021, 5253894, 2102023, 2692096, 4268033, 3742722, 2166787, 3217412, 3217413, 2166790, 2692103, 3742976, 2167041, 3217666, 65795, 591108, 1116421, 65798, 1116423, 66048, 66049, 5844490, 3217923, 591364, 1116677, 5319174, 1641991, 4794112, 66305, 591618, 1642243, 2691844, 1642245, 2167558, 1116935, 2232320, 2232321, 2232322, 2232323, 3808260, 2757637, 1181702, 4333575, 2757888, 656641, 131330, 2232579, 2232580, 3808517, 8535310, 8009999, 656896, 2758145, 656898, 1182211, 5384708, 1182213, 656902, 3808775, 5384960, 4859649, 2758402, 1182467, 657156, 1182469, 1707782, 1707783, 721920, 1247233, 1247234, 1247235, 1772548, 3872773, 4398086, 721927, 1772800, 3874049, 2823426, 4399363, 3348740, 3874053, 1247494, 1772807, 722432, 1773057, 2298370, 6500875, 197124, 8076813, 1773062, 1773063, 3349248, 197377, 1773314, 722691, 722692, 5450501, 197382, 1773319];
            }
            return [-1, 1, 2, 1050627, 6302732, 2626565, 2101254, 525319, 3152128, 4728065, 3152130, 3677443, 2101508, 2626821, 262, 263, 1576448, 3677697, 514, 1576451, 1576452, 1051141, 2101766, 2101767, 1051392, 526081, 5779210, 526083, 1576708, 2102021, 4728582, 2102023, 2692096, 3742721, 3742722, 2691075, 2692100, 3217413, 2166790, 2692103, 3742976, 2167041, 2692354, 65795, 591108, 1116421, 65798, 1641735, 66048, 66049, 5844490, 2692611, 1116676, 1116677, 4792838, 1641991, 4794112, 66305, 591618, 1642243, 2691844, 1642245, 2167558, 1641223, 2231296, 2232321, 2232322, 1707011, 3282948, 2757637, 1181702, 4333575, 3283200, 656641, 131330, 2232579, 1707268, 4333829, 7484686, 8011023, 656896, 2758145, 656898, 1182211, 5384708, 1182213, 656902, 3283463, 4334336, 5384961, 2758402, 1182467, 657156, 1182469, 1707782, 1707783, 721920, 1247233, 1247234, 1247235, 2297860, 3348485, 4399110, 721927, 1772800, 3874049, 2298114, 3874051, 3348740, 4399365, 1247494, 2823431, 1247744, 1773057, 2298370, 5975563, 197124, 6500877, 1773062, 2298375, 2822912, 197377, 1773314, 722691, 1248004, 4924165, 197382, 1773319];
        }
        if (frame < 17) {
            if (frame < 14) {
                if (frame < 12) {
                    return [-1, 1, 2, 1050627, 5253124, 2101253, 2101254, 525319, 3677440, 5777673, 3152130, 4202755, 1576196, 2626821, 262, 263, 1051136, 3152385, 514, 2100739, 1576452, 1051141, 2101766, 1576455, 1051392, 526081, 5779210, 526083, 1576708, 2102021, 4203270, 2627335, 2691072, 3217409, 3742722, 2692099, 2166788, 3742725, 2692102, 2692103, 3742976, 2167041, 2692354, 65795, 591108, 1116421, 65798, 1641735, 66048, 66049, 5844490, 2692611, 1116676, 1116677, 3743238, 1641991, 4794112, 66305, 591618, 1116931, 2691844, 1642245, 2167558, 1642247, 1707008, 2232321, 2232322, 1181699, 2757636, 2756613, 1181702, 4333575, 3808512, 656641, 131330, 2232579, 1707268, 4333829, 6434062, 8536335, 656896, 2758145, 656898, 1182211, 5384708, 1707525, 656902, 2758151, 3809024, 5910281, 2758402, 1182467, 657156, 1182469, 1707782, 1707783, 197632, 1247233, 1247234, 1247235, 2823172, 3348485, 4924422, 721927, 2298112, 3874049, 2298114, 3348739, 3348740, 4924677, 1247494, 3874055, 1247744, 1773057, 2298370, 5975563, 197124, 4923909, 1773062, 2823687, 1773312, 197377, 1773314, 722691, 1248004, 3874565, 197382, 1773319];
                }
                if (frame < 13) {
                    return [-1, 1, 2, 1050627, 4727812, 1575941, 1575942, 525319, 4728064, 6304009, 3152130, 4202755, 1050884, 2626821, 262, 263, 1051136, 2627073, 514, 2101763, 1576452, 1051141, 2101766, 1051143, 1051392, 526081, 5779210, 526083, 1051396, 2100997, 4202246, 3152647, 2166784, 2692097, 3742722, 2692099, 1641476, 4268037, 3217414, 2692103, 3742976, 2167041, 2167042, 65795, 591108, 1116421, 65798, 1641735, 66048, 66049, 5844490, 2167299, 1116676, 1641989, 3217926, 1641991, 4794112, 66305, 591618, 1116931, 2692868, 1642245, 2167558, 1642247, 1707008, 2232321, 2232322, 656387, 2232324, 2232325, 1181702, 4333575, 4859136, 656641, 131330, 2232579, 1707268, 4333829, 5383430, 9061647, 656896, 2758145, 656898, 1707523, 5909004, 1707525, 656902, 2758151, 2758400, 6435593, 3282690, 1182467, 657156, 1182469, 1707782, 1182471, 196608, 1247233, 1247234, 1247235, 3348484, 3348485, 5449734, 721927, 2298112, 3874049, 1772802, 2823427, 3347716, 5449989, 1247494, 4924679, 1247744, 1772033, 2298370, 5450243, 197124, 2823685, 1773062, 2823687, 1248000, 197377, 1248002, 722691, 1248004, 2823941, 197382, 1773319];
                }
                return [-1, 1, 2, 1574915, 4202500, 1575941, 1575942, 525319, 4201728, 6829321, 3152130, 4727043, 1050884, 2101509, 262, 263, 525824, 2627073, 514, 2101763, 1576452, 1051141, 2627078, 1051143, 1051392, 526081, 5253890, 526083, 1051396, 2102021, 3676934, 3677959, 2166784, 2692097, 3742722, 2692099, 1116164, 4793349, 3217414, 2691079, 3742976, 2167041, 2167042, 65795, 591108, 1116421, 591110, 2167047, 66048, 66049, 5844490, 2167299, 1116676, 1641989, 3743238, 1641991, 4794112, 66305, 591618, 1116931, 2692868, 2167557, 2692870, 2167559, 1707008, 2232321, 2232322, 656387, 1707012, 2232325, 1181702, 3807239, 4333824, 656641, 131330, 2232579, 1181956, 4333829, 4859142, 8536335, 656896, 2758145, 656898, 1707523, 4859396, 1707525, 1181190, 2758151, 2757376, 5909257, 2758402, 1182467, 657156, 1182469, 1707782, 1182471, 196608, 721921, 1246210, 1247235, 2823172, 3348485, 5449734, 721927, 2822400, 3348737, 1772802, 3874051, 2823428, 5449989, 1247494, 3874055, 722432, 1773057, 2823682, 5449219, 197124, 2823685, 1773062, 2822663, 1773312, 197377, 1248002, 722691, 1248004, 3349253, 197382, 1773319];
            }
            if (frame < 15) {
                return [-1, 1, 2, 1575939, 4201476, 1575941, 1574918, 1050631, 3152128, 7353609, 3152130, 4728067, 1050884, 2101509, 262, 263, 525824, 2627073, 514, 2101763, 2101764, 1051141, 3152390, 1051143, 1575680, 1051393, 5253890, 526083, 1051396, 2102021, 3152646, 4203271, 2166784, 2166785, 4267010, 3217411, 1116164, 5318661, 3742726, 2166791, 3742976, 1641729, 2167042, 65795, 591108, 1116421, 591110, 2692359, 66048, 66049, 5844490, 1641987, 1116676, 1641989, 4268550, 1641991, 4794112, 66305, 591618, 1116931, 2692868, 2692869, 3218182, 2692871, 1707008, 2231297, 2232322, 131075, 1707012, 2756613, 1181702, 2757639, 3808512, 656641, 131330, 2232579, 1181956, 4332805, 4859142, 8009999, 656896, 2758145, 656898, 1707523, 4334084, 2232837, 1182214, 2758151, 2233088, 4859649, 2758402, 1182467, 657156, 1182469, 1707782, 1182471, 196608, 721921, 721922, 1247235, 2297860, 3347461, 5975054, 721927, 2823424, 3348737, 2298114, 4399363, 2823428, 5974285, 1247494, 2823431, 722432, 1773057, 2823682, 4924931, 721412, 2298373, 1773062, 2298375, 1773312, 197377, 1248002, 722691, 1248004, 3349253, 197382, 1773319];
            }
            if (frame < 16) {
                return [-1, 1, 2, 1575939, 3677188, 1575941, 1050630, 1050631, 2626816, 7878921, 3152130, 5252355, 525572, 1576197, 262, 263, 525824, 2627073, 514, 2101763, 2101764, 1051141, 3152390, 1051143, 1576704, 1051393, 5253890, 526083, 526084, 2102021, 2627334, 5253895, 2166784, 1641473, 4268034, 3217411, 590852, 5843981, 4268038, 2166791, 3217664, 1116417, 2167042, 65795, 591108, 1116421, 591110, 3217671, 66048, 66049, 5844490, 1641987, 1641988, 1641989, 4793862, 1641991, 4794112, 66305, 591618, 1116931, 2692868, 2692869, 3743494, 3218183, 1707008, 1707009, 2232322, 131075, 1707012, 2757637, 1181702, 2232327, 3808512, 656641, 131330, 2232579, 1181956, 3808517, 4333830, 7484687, 656896, 2758145, 656898, 1707523, 3283460, 2232837, 1182214, 2758151, 1707776, 4334337, 2758402, 1182467, 657156, 1182469, 1707782, 1182471, 196608, 721921, 721922, 1247235, 1772548, 2823173, 5975054, 721927, 3348736, 2823425, 2298114, 4924675, 2823428, 5975309, 1247494, 2298119, 722432, 1773057, 2823682, 4399619, 722436, 1773061, 1773062, 1773063, 1773312, 197377, 1248002, 722691, 1248004, 3874565, 197382, 1773319];
            }
            return [-1, 1, 2, 1575939, 3676164, 1575941, 1050630, 1050631, 2626816, 7354633, 3677442, 5253379, 525572, 1576197, 262, 263, 525824, 2627073, 514, 2626051, 2101764, 1051141, 3677702, 1051143, 1051392, 1051393, 4728578, 525059, 526084, 2102021, 2102022, 4728583, 2166784, 1116161, 4268034, 3741699, 590852, 5843981, 3742726, 2166791, 3217664, 1116417, 2692354, 65795, 591108, 1116421, 591110, 2692359, 66048, 66049, 5844490, 1641987, 1641988, 1641989, 3743238, 1641991, 4794112, 66305, 591618, 1116931, 2692868, 2692869, 4268806, 2692871, 1707008, 1707009, 2232322, 131075, 1707012, 2756613, 1181702, 1707015, 3283200, 656641, 131330, 2232579, 1707268, 4332805, 4333830, 6435087, 656896, 2758145, 656898, 2232835, 3283460, 2758149, 1182214, 2232839, 1707776, 3809025, 2758402, 1182467, 657156, 1182469, 1707782, 1182471, 196608, 721921, 721922, 1771523, 1772548, 3348485, 5449734, 721927, 2823424, 3347713, 2298114, 4924675, 2823428, 5449989, 1772806, 2298119, 197120, 1773057, 2823682, 4924931, 722436, 2298373, 2297350, 1773063, 2298624, 197377, 1773314, 722691, 1248004, 3349253, 197382, 1773319];
        }
        if (frame < 20) {
            if (frame < 18) {
                return [-1, 1, 2, 1575939, 3151876, 1575941, 1050630, 1050631, 2101504, 7354633, 3677442, 5253379, 525572, 1050885, 262, 263, 525824, 2627073, 514, 2627075, 2101764, 1576453, 4203014, 1051143, 1051392, 1051393, 4728578, 771, 526084, 2102021, 2102022, 4203271, 2691072, 1116161, 4268034, 3742723, 590852, 6368269, 3742726, 2166791, 3217664, 591105, 3741954, 65795, 591108, 1116421, 591110, 2692359, 66048, 66049, 5844490, 1641987, 1641988, 1641989, 3217926, 1641991, 4794112, 66305, 591618, 1116931, 2692868, 2692869, 4794118, 2691847, 1707008, 1707009, 2232322, 131075, 1707012, 2232325, 1181702, 1707015, 2757888, 656641, 131330, 2232579, 2232580, 4333829, 4333830, 5909775, 656896, 2757121, 1181186, 2758147, 2758148, 2758149, 1182214, 2231815, 1707776, 3283713, 3282690, 1182467, 657156, 1182469, 1707782, 1182471, 196608, 721921, 721922, 1772547, 1772548, 3873797, 4924422, 721927, 2298112, 3348737, 2298114, 4924675, 2823428, 4924677, 1772806, 2298119, 197120, 1773057, 2823682, 4924931, 722436, 2298373, 2298374, 1772039, 2298624, 197377, 1773314, 722691, 1248004, 3348229, 197382, 1773319];
            }
            if (frame < 19) {
                return [-1, 1, 2, 1575939, 3151876, 1575941, 1050630, 1050631, 1576192, 7354633, 4201730, 5253379, 525572, 1050885, 262, 263, 525824, 2627073, 514, 2627075, 2101764, 1576453, 4728326, 1051143, 1051392, 1051393, 4203266, 771, 526084, 2102021, 1576710, 3677959, 2691072, 590849, 4268034, 3742723, 590852, 6368269, 3217414, 2166791, 3217664, 591105, 4268290, 65795, 591108, 1116421, 591110, 2167047, 66048, 591361, 5843466, 1641987, 2166276, 1641989, 2167302, 1641991, 4794112, 66305, 591618, 1116931, 2692868, 2692869, 5843718, 2167559, 1181696, 1707009, 2232322, 131075, 1707012, 2232325, 1181702, 1181703, 2232576, 656641, 131330, 1707267, 2756868, 4333829, 3808518, 5384455, 656896, 2757121, 1182210, 3807747, 2758148, 3282437, 1182214, 1707527, 1707776, 2758401, 3283714, 1182467, 657156, 1182469, 2233094, 1182471, 196608, 721921, 721922, 1772547, 1772548, 3873797, 4399110, 721927, 1772800, 3348737, 2298114, 4923651, 2823428, 4399365, 2297094, 2298119, 197120, 1773057, 2823682, 5450243, 722436, 2822661, 2298374, 1247751, 2298624, 197377, 1773314, 722691, 1248004, 2823941, 722694, 1773319];
            }
            return [-1, 1, 2, 1575939, 2626564, 1575941, 1050630, 1050631, 1576192, 6828297, 4202754, 5253379, 525572, 525573, 262, 525575, 512, 2627073, 514, 2627075, 2101764, 1576453, 5253638, 1051143, 526080, 1576705, 4202242, 771, 526084, 2102021, 1576710, 3151623, 2691072, 590849, 4268034, 3742723, 590852, 5843981, 3217414, 2166791, 3217664, 591105, 3217666, 65795, 591108, 1116421, 591110, 2692359, 66048, 591361, 5319170, 1641987, 1641988, 2167301, 2692614, 1641991, 4794112, 66305, 66306, 591619, 2692868, 2692869, 4793094, 1642247, 1181696, 1707009, 2756610, 131075, 1707012, 2232325, 1181702, 656391, 2757888, 656641, 131330, 1707267, 1707268, 4858117, 3808518, 4859143, 656896, 2232833, 1182210, 3283459, 2232836, 2758149, 1182214, 1182215, 1707776, 2758401, 3283714, 1182467, 657156, 1182469, 2233094, 1181447, 196608, 721921, 721922, 1772547, 1772548, 4399109, 3348486, 721927, 1772800, 3348737, 2298114, 4399363, 2823428, 3874053, 2298118, 2298119, 197120, 1773057, 3347970, 5450243, 722436, 2298373, 2298374, 1773063, 2298624, 197377, 2298626, 722691, 1248004, 3349253, 722694, 2298631];
        }
        if (frame < 21) {
            return [-1, 1, 2, 1575939, 2626564, 1050629, 1050630, 1050631, 1576192, 5778697, 4202754, 5253379, 525572, 525573, 262, 525575, 512, 2627073, 514, 2627075, 1576452, 1576453, 5777934, 1051143, 526080, 1576705, 3677954, 771, 526084, 2102021, 1051398, 2102023, 2166784, 590849, 4268034, 3742723, 66564, 5318669, 3217414, 2165767, 3217664, 65793, 2692354, 65795, 591108, 591109, 591110, 2692359, 66048, 591361, 5319170, 1641987, 1641988, 2167301, 2692614, 2166279, 4794112, 66305, 66306, 591619, 2692868, 2692869, 3218182, 1642247, 1181696, 1707009, 2757634, 131075, 1707012, 2232325, 1181702, 656391, 2757888, 656641, 131330, 1707267, 1181956, 4859141, 3808518, 4333831, 656896, 2232833, 1182210, 3283459, 2232836, 2232837, 1182214, 1182215, 2232064, 2758401, 3283714, 1707779, 657156, 1182469, 2233094, 657159, 196608, 721921, 721922, 1772547, 1772548, 4399109, 2823174, 1247239, 1771776, 3348737, 2298114, 3874051, 2822404, 3348741, 2823430, 2298119, 197120, 1773057, 3348994, 5974531, 722436, 2298373, 2297350, 1773063, 2298624, 197377, 3348226, 722691, 1248004, 3874565, 722694, 2823943];
        }
        if (frame < 22) {
            return [-1, 1, 2, 2101251, 2626564, 1050629, 1575942, 1050631, 1576192, 4728065, 4728066, 5253379, 525572, 525573, 262, 525575, 512, 2627073, 514, 2627075, 1576452, 1576453, 5778958, 1051143, 768, 1576705, 3152642, 771, 1051396, 2102021, 1051398, 1051399, 2166784, 590849, 4792322, 4267011, 65540, 5318661, 2692102, 1641479, 3217664, 65793, 2167042, 65795, 1116420, 591109, 591110, 2692359, 66048, 591361, 5319170, 1641987, 1641988, 2167301, 3217926, 2166279, 4794112, 66305, 66306, 591619, 2692868, 2167557, 2167558, 1642247, 1181696, 1707009, 2757634, 131075, 1707012, 2232325, 1181702, 656391, 3283200, 656641, 131330, 1707267, 656644, 5383429, 3808518, 4332807, 656896, 2232833, 1182210, 3283459, 2232836, 1707525, 1182214, 656903, 2233088, 2758401, 3809026, 1707779, 657156, 1182469, 2233094, 657159, 196608, 721921, 721922, 1772547, 1772548, 4399109, 2297862, 1247239, 1247488, 3348737, 2298114, 3348739, 2298116, 3348741, 3348742, 2298119, 197120, 1773057, 3348994, 5975563, 722436, 2298373, 1773062, 1773063, 2298624, 197377, 3874562, 1248003, 1772292, 4399877, 722694, 2823943];
        }
        return [-1, 1, 2, 2101251, 2626564, 1050629, 1050630, 1050631, 1576192, 4202753, 4727042, 5777675, 525572, 525573, 262, 525575, 512, 2627073, 514, 2627075, 1576452, 1576453, 5778958, 1575431, 768, 1576705, 3152642, 771, 1051396, 2102021, 1051398, 1051399, 2166784, 590849, 4268034, 4268035, 65540, 4793349, 2692102, 1641479, 3217664, 65793, 2692354, 65795, 1116420, 591109, 591110, 2692359, 66048, 591361, 4793858, 1641987, 1641988, 2692613, 4267526, 2167303, 4793088, 66305, 66306, 591619, 2692868, 2167557, 2167558, 1642247, 1181696, 1707009, 2757634, 131075, 1707012, 2232325, 1181702, 656391, 2757888, 656641, 131330, 1707267, 656644, 4859141, 3808518, 3808519, 656896, 2232833, 1182210, 3283459, 2232836, 1707525, 1182214, 656903, 2233088, 2233089, 3809026, 1707779, 657156, 1706757, 2233094, 657159, 196608, 721921, 721922, 1772547, 1772548, 3873797, 1772550, 1772551, 1772800, 3348737, 2298114, 3874051, 2298116, 2823429, 3347718, 1772807, 197120, 1773057, 3348994, 6500875, 1247748, 2298373, 1773062, 1773063, 2298624, 197377, 3874562, 722691, 1773316, 3874565, 722694, 2298631];
    }
    if (frame < 34) {
        if (frame < 28) {
            if (frame < 25) {
                if (frame < 24) {
                    return [-1, 1, 2, 2101251, 2626564, 525317, 1050630, 1050631, 1576192, 3676417, 4202754, 5778699, 525572, 261, 262, 525575, 512, 2627073, 514, 3152387, 1051140, 1576453, 5778958, 1576455, 768, 1576705, 2627330, 771, 1051396, 2102021, 1051398, 1051399, 2166784, 590849, 4268034, 4268035, 65540, 4268037, 2692102, 1641479, 3217664, 65793, 3742978, 65795, 1116420, 591109, 591110, 2692359, 66048, 1116673, 4792834, 1641987, 1641988, 2692613, 4793862, 2167303, 4268800, 66305, 66306, 591619, 2692868, 2167557, 1642246, 1642247, 1181696, 1707009, 2757634, 131075, 1707012, 2232325, 1181702, 656391, 2757888, 131329, 131330, 1707267, 656644, 4858117, 3808518, 3283207, 656896, 2232833, 1182210, 3807747, 2232836, 1182213, 1182214, 656903, 2233088, 2233089, 3809026, 2233091, 657156, 1707781, 1707782, 657159, 196608, 721921, 721922, 1772547, 1772548, 3348485, 1772550, 2297863, 1772800, 3874049, 2298114, 4399363, 2298116, 2823429, 2823430, 1772807, 197120, 1773057, 3348994, 7026187, 1247748, 2822661, 1773062, 1247751, 1773312, 197377, 3874562, 722691, 1773316, 2823941, 722694, 1773319];
                }
                return [-1, 1, 2, 2101251, 3150852, 525317, 1050630, 1575943, 1576192, 2626817, 4202754, 5778699, 525572, 261, 262, 525575, 512, 2627073, 514, 3152387, 1051140, 1576453, 5253638, 2100743, 768, 1576705, 2627330, 771, 1051396, 2102021, 526086, 1051399, 2166784, 590849, 4268034, 4268035, 65540, 4267013, 2692102, 1641479, 3217664, 65793, 4268290, 65795, 1116420, 591109, 591110, 2692359, 66048, 1116673, 4268546, 1641987, 1641988, 2692613, 5844494, 2167303, 4268800, 66305, 66306, 591619, 3217156, 2167557, 1116934, 1642247, 1181696, 1707009, 2757634, 131075, 1707012, 2756613, 1181702, 656391, 2757888, 131329, 131330, 1706243, 131332, 4333829, 3808518, 3283207, 656896, 2232833, 1182210, 3808771, 2232836, 1182213, 1182214, 131591, 2233088, 2232065, 3809026, 2233091, 657156, 1707781, 1707782, 657159, 196608, 721921, 721922, 1772547, 1772548, 2823173, 1247238, 2823175, 1772800, 3874049, 2298114, 4924675, 2298116, 2298117, 2298118, 1247495, 197120, 1773057, 3348994, 8075787, 1247748, 2823685, 1773062, 722439, 1773312, 197377, 3874562, 722691, 1773316, 2298629, 722694, 1773319];
            }
            if (frame < 26) {
                return [-1, 1, 2, 2626563, 3151876, 5, 1050630, 1575943, 1576192, 2626817, 4202754, 5778699, 525572, 261, 262, 525575, 512, 2627073, 514, 3152387, 1051140, 1576453, 4728326, 2101767, 768, 1576705, 2102018, 771, 2100996, 2102021, 526086, 1051399, 2166784, 590849, 4792322, 4268035, 65540, 3742725, 2692102, 1641479, 3217664, 65793, 3742978, 65795, 1116420, 591109, 591110, 2167047, 66048, 1116673, 4268546, 1116675, 1641988, 2692613, 4793862, 2167303, 4268800, 66305, 66306, 591619, 3217156, 2167557, 1116934, 1642247, 1181696, 1181697, 2757634, 131075, 1707012, 2232325, 1181702, 656391, 2232576, 131329, 656642, 1181955, 131332, 3808517, 3808518, 3283207, 1182208, 2232833, 1182210, 3808771, 2232836, 1182213, 1706502, 131591, 2232064, 2233089, 4333314, 2758403, 657156, 1707781, 1707782, 657159, 196608, 721921, 1247234, 1772547, 1772548, 2297861, 1247238, 2297863, 1772800, 4399361, 2297090, 4924675, 2298116, 2298117, 2298118, 1247495, 197120, 1773057, 3348994, 7026187, 1773060, 2822661, 1773062, 722439, 1773312, 197377, 3349250, 722691, 1773316, 2823941, 722694, 1248007];
            }
            if (frame < 27) {
                return [-1, 1, 2, 2626563, 3151876, 5, 525318, 1575943, 1576192, 2626817, 3677442, 5253387, 525572, 261, 262, 525575, 512, 2627073, 514, 3152387, 1051140, 1576453, 4203014, 2627079, 768, 1575681, 2102018, 771, 2627332, 2102021, 526086, 1051399, 2166784, 590849, 4793346, 4268035, 65540, 3217413, 2166790, 1641479, 3742976, 65793, 2692354, 65795, 1116420, 591109, 1116422, 1641735, 66048, 1116673, 3743234, 1116675, 1641988, 2691589, 3743238, 2167303, 4268800, 66305, 66306, 591619, 3218180, 2167557, 1116934, 1642247, 1181696, 1181697, 2757634, 131075, 1707012, 2232325, 1181702, 656391, 2232576, 131329, 656642, 1181955, 131332, 3808517, 3808518, 3283207, 1707520, 2231809, 1182210, 3808771, 2232836, 656901, 1707526, 131591, 2232064, 2757377, 4334338, 3283715, 657156, 1707781, 1707782, 657159, 196608, 721921, 1247234, 1772547, 1772548, 1772549, 1247238, 1772551, 1247488, 4924673, 1772802, 4399363, 2298116, 2822405, 2298118, 1247495, 197120, 1247745, 3873282, 5975563, 1773060, 2298373, 1773062, 722439, 1248000, 197377, 2298626, 722691, 1773316, 3349253, 722694, 1248007];
            }
            return [-1, 1, 2, 3151875, 3677188, 5, 525318, 1575943, 1576192, 2626817, 3677442, 5253379, 525572, 261, 262, 525575, 512, 2627073, 514, 3152387, 1051140, 1576453, 3152390, 3152391, 768, 1051393, 1576706, 771, 3152644, 2627333, 526086, 1051399, 2166784, 590849, 4793346, 4268035, 65540, 3217413, 2166790, 1641479, 3742976, 65793, 2167042, 65795, 1116420, 591109, 1116422, 1116423, 66048, 1116673, 3743234, 1116675, 1641988, 2167301, 2692614, 2167303, 4268800, 66305, 66306, 591619, 3218180, 1642245, 1116934, 1642247, 656384, 1181697, 2757634, 131075, 1705988, 2232325, 1181702, 656391, 1708288, 131329, 656642, 1181955, 131332, 3283205, 3808518, 3283207, 1707520, 1707521, 1182210, 3808771, 2232836, 656901, 1707526, 131591, 1707776, 2758401, 4858626, 3809027, 657156, 1707781, 1707782, 657159, 196608, 721921, 1247234, 1772547, 1247236, 1247237, 721926, 1247239, 722176, 5449985, 1772802, 4398339, 2298116, 2822405, 2823430, 1247495, 197120, 1247745, 3874306, 4924931, 2297348, 2298373, 1247750, 197127, 1248000, 197377, 1773314, 722691, 1773316, 3874565, 722694, 1248007];
        }
        if (frame < 31) {
            if (frame < 29) {
                return [-1, 1, 2, 3151875, 3677188, 5, 525318, 1575943, 1576192, 3677441, 3677442, 5252355, 525572, 261, 262, 525575, 512, 2627073, 514, 3152387, 1051140, 1576453, 2627078, 3152391, 768, 1051393, 1576706, 771, 2627332, 2627333, 526086, 1051399, 2166784, 590849, 4268034, 4267011, 65540, 2692101, 2166790, 1116167, 3742976, 65793, 2167042, 65795, 1641732, 591109, 1116422, 1116423, 66048, 1116673, 3742210, 1116675, 2167300, 2167301, 2167302, 2167303, 4268800, 66305, 66306, 591619, 3217156, 1642245, 1116934, 1642247, 656384, 1181697, 2757634, 131075, 1707012, 2232325, 1181702, 656391, 2232576, 131329, 656642, 1181955, 131332, 3282181, 4332806, 3283207, 1707520, 1707521, 1707522, 3283459, 2232836, 656901, 1707526, 131591, 1707776, 2758401, 4859650, 3809027, 1182468, 1707781, 1707782, 657159, 196608, 196609, 1247234, 1772547, 1247236, 1247237, 721926, 1247239, 722176, 4924673, 1772802, 3874051, 2298116, 2298117, 2298118, 722183, 197120, 1247745, 3874306, 4923907, 1773060, 2298373, 1247750, 197127, 1248000, 197377, 1772290, 722691, 1773316, 3874565, 722694, 1248007];
            }
            if (frame < 30) {
                return [-1, 1, 2, 3151875, 3151876, 5, 6, 1575943, 1576192, 4728065, 3677442, 4728067, 525572, 261, 524550, 525575, 512, 2627073, 514, 3677699, 1051140, 1576453, 2101766, 2627079, 768, 1051393, 1576706, 771, 2626308, 2627333, 526086, 1051399, 2166784, 590849, 4268034, 3742723, 65540, 2692101, 2166790, 1116167, 3741952, 65793, 1641730, 65795, 1641732, 591109, 1116422, 591111, 66048, 1116673, 3217922, 1640963, 2691588, 2167301, 1641990, 2167303, 3743488, 66305, 66306, 591619, 2692868, 1642245, 1116934, 1642247, 656384, 1181697, 2757634, 131075, 1707012, 2232325, 1181702, 655367, 2757888, 131329, 656642, 1181955, 131332, 2757893, 4333830, 3808519, 1707520, 1707521, 1707522, 2758147, 2232836, 656901, 1707526, 131591, 1707776, 2233089, 5383938, 3809027, 1182468, 2233093, 1707782, 131847, 196608, 196609, 1772546, 1772547, 1247236, 721925, 721926, 1247239, 722176, 4399361, 1772802, 3348739, 2298116, 2298117, 2298118, 722183, 197120, 1247745, 4399618, 4399619, 1773060, 2298373, 1247750, 197127, 1248000, 197377, 1248002, 722691, 1773316, 3874565, 722694, 1773319];
            }
            return [-1, 1, 2, 3151875, 3151876, 5, 6, 1575943, 1576192, 5778689, 4202754, 4728067, 525572, 261, 525574, 525575, 512, 2627073, 514, 3677699, 1051140, 1576453, 1576454, 2101767, 768, 526081, 1051394, 771, 2102020, 2627333, 526086, 1051399, 2166784, 590849, 3742722, 3742723, 65540, 2692101, 2166790, 1116167, 3217664, 65793, 1641730, 65795, 1641732, 591109, 1116422, 591111, 66048, 591361, 3217922, 1641987, 2692612, 2167301, 1116678, 2167303, 3743488, 66305, 66306, 591619, 2692868, 1642245, 1116934, 1116935, 656384, 1181697, 2757634, 131075, 1707012, 2232325, 1181702, 131079, 3283200, 131329, 656642, 1180931, 131332, 2232581, 4333830, 3808519, 1182208, 1707521, 1707522, 2758147, 2232836, 131589, 1707526, 131591, 1706752, 2233089, 5384962, 3809027, 1182468, 2233093, 1707782, 131847, 196608, 196609, 1772546, 1772547, 1247236, 721925, 721926, 721927, 196864, 3874049, 1772802, 2823427, 2298116, 2298117, 1772806, 722183, 197120, 1247745, 4399618, 4398595, 1773060, 2297349, 722438, 197127, 1248000, 197377, 1246978, 722691, 2298628, 3874565, 722694, 1773319];
        }
        if (frame < 32) {
            return [-1, 1, 2, 3151875, 3151876, 5, 6, 1575943, 1576192, 5253377, 4202754, 4202755, 525572, 261, 525574, 525575, 512, 2627073, 514, 3677699, 1051140, 1576453, 1576454, 2101767, 768, 526081, 1051394, 771, 1576708, 2627333, 526086, 1051399, 2691072, 589825, 3742722, 3217411, 65540, 2692101, 1641478, 1116167, 3217664, 65793, 2167042, 65795, 1641732, 591109, 1116422, 591111, 66048, 591361, 3217922, 1641987, 2692612, 2167301, 1116678, 2167303, 3743488, 66305, 66306, 591619, 2692868, 1642245, 1116934, 1116935, 656384, 1181697, 2757634, 131075, 1181700, 2232325, 1181702, 131079, 3808512, 131329, 656642, 656643, 131332, 2232581, 4333830, 3808519, 1182208, 1707521, 1707522, 2232835, 2232836, 131589, 1707526, 131591, 1182464, 2233089, 5384962, 3283715, 1182468, 2758405, 1706758, 131847, 196608, 196609, 2297858, 1772547, 1247236, 721925, 721926, 721927, 196864, 3348737, 1772802, 2823427, 2298116, 2298117, 1772806, 196871, 197120, 1247745, 4924930, 3874307, 1773060, 2298373, 722438, 197127, 1248000, 197377, 722690, 1246979, 2298628, 3349253, 1248006, 1248007];
        }
        if (frame < 33) {
            return [-1, 1, 2, 3151875, 3151876, 5, 6, 1575943, 1576192, 4728065, 4728066, 4202755, 260, 261, 525574, 525575, 512, 2627073, 514, 3677699, 525828, 1576453, 1051142, 1576455, 768, 526081, 1051394, 771, 1575684, 2627333, 526086, 1051399, 2692096, 65537, 3742722, 3217411, 65540, 2692101, 1641478, 1116167, 3217664, 65793, 2691330, 65795, 2167044, 591109, 1116422, 65799, 66048, 1116673, 3216898, 1641987, 2692612, 2167301, 1116678, 2166279, 3743488, 66305, 66306, 591619, 2167556, 1642245, 1641222, 1116935, 656384, 1181697, 3282946, 131075, 1181700, 2232325, 1181702, 131079, 4333824, 131329, 656642, 656643, 131332, 1707269, 4858118, 3808519, 1182208, 1707521, 1707522, 1707523, 2232836, 131589, 1707526, 131591, 1182464, 2233089, 5384962, 3283715, 1182468, 3283717, 1182470, 131847, 196608, 196609, 2297858, 1772547, 1247236, 721925, 721926, 721927, 196864, 2823425, 1772802, 3348739, 2298116, 2298117, 1772806, 196871, 197120, 1246721, 5449218, 3874307, 1773060, 2298373, 722438, 197127, 722688, 197377, 722690, 1248003, 2822916, 2298629, 1248006, 1248007];
        }
        return [-1, 1, 2, 3676163, 3151876, 5, 6, 1575943, 1576192, 4728065, 5252354, 3677443, 260, 261, 525574, 525575, 512, 2101761, 514, 3677699, 525828, 1576453, 1051142, 1051143, 768, 769, 1051394, 771, 1051396, 2627333, 526086, 1051399, 2692096, 65537, 3742722, 2692099, 65540, 2692101, 1641478, 1116167, 3217664, 65793, 2692354, 65795, 2167044, 591109, 1116422, 65799, 66048, 1116673, 2692610, 1641987, 2692612, 2166277, 591366, 1641991, 3743488, 66305, 66306, 591619, 2167556, 1642245, 1642246, 1116935, 656384, 1181697, 3282946, 131075, 1181700, 2232325, 1181702, 131079, 4859136, 131329, 656642, 656643, 131332, 1707269, 4859142, 3808519, 1182208, 1707521, 2231810, 1707523, 2232836, 131589, 1707526, 131591, 1182464, 2233089, 5384962, 2758403, 1182468, 3283717, 1182470, 131847, 196608, 196609, 2823170, 1772547, 1247236, 721925, 721926, 721927, 196864, 2298113, 1772802, 3348739, 1772804, 2298117, 1772806, 196871, 197120, 722433, 5450242, 3348995, 1773060, 2298373, 722438, 197127, 722688, 197377, 722690, 1248003, 2823940, 1248005, 1248006, 722695];
    }
    if (frame < 40) {
        if (frame < 37) {
            if (frame < 35) {
                return [-1, 1, 2, 3677187, 3151876, 5, 6, 1575943, 1576192, 4202753, 4727042, 3677443, 260, 261, 1050886, 525575, 512, 2101761, 514, 3152387, 525828, 1051141, 1051142, 1051143, 768, 769, 1051394, 771, 1051396, 2102021, 526086, 1576711, 2692096, 65537, 3742722, 2692099, 65540, 2692101, 1641478, 1116167, 3217664, 65793, 3217666, 65795, 2167044, 591109, 1116422, 65799, 66048, 1116673, 2692610, 1641987, 2167300, 2167301, 591366, 2166279, 3743488, 66305, 66306, 591619, 2167556, 1116933, 2166534, 1116935, 656384, 1181697, 3808258, 131075, 1181700, 2232325, 1181702, 131079, 4333824, 131329, 656642, 656643, 131332, 1707269, 4859142, 3283207, 656896, 1707521, 1707522, 1182211, 2232836, 131589, 1707526, 131591, 1182464, 2233089, 5384962, 2758403, 1182468, 3283717, 1182470, 131847, 196608, 196609, 2823170, 1772547, 1247236, 721925, 721926, 1247239, 196864, 2298113, 1247490, 4399363, 1772804, 2298117, 1772806, 196871, 197120, 722433, 5450242, 3874307, 1773060, 2298373, 722438, 197127, 722688, 722689, 722690, 1248003, 2823940, 1248005, 1248006, 722695];
            }
            if (frame < 36) {
                return [-1, 1, 2, 3677187, 3151876, 5, 6, 1575943, 1575168, 3677441, 4202754, 3677443, 260, 261, 1576198, 525575, 512, 2101761, 514, 3152387, 525828, 1051141, 525830, 525831, 768, 769, 1050370, 771, 1051396, 2102021, 526086, 1576711, 2692096, 589825, 4267010, 2692099, 65540, 2692101, 1641478, 1116167, 3217664, 65793, 3217666, 65795, 2692356, 591109, 1116422, 65799, 66048, 1116673, 2692610, 1641987, 2167300, 2692613, 591366, 2167303, 3743488, 66305, 66306, 591619, 2167556, 1116933, 2167558, 1116935, 656384, 1180673, 4333570, 131075, 1181700, 2232325, 1705990, 131079, 4332800, 131329, 656642, 656643, 131332, 1181957, 4859142, 3283207, 656896, 1707521, 1707522, 1182211, 2232836, 131589, 2232838, 131591, 1182464, 2233089, 4859650, 2233091, 1182468, 3283717, 1182470, 131847, 196608, 196609, 3347458, 2296835, 721924, 721925, 721926, 1247239, 196864, 1772801, 1247490, 4924675, 1772804, 2298117, 1247494, 196871, 197120, 722433, 5450242, 3874307, 1773060, 1773061, 197126, 197127, 722688, 722689, 722690, 1248003, 3349252, 722693, 1248006, 722695];
            }
            return [-1, 1, 2, 3677187, 3151876, 5, 6, 1575943, 1050880, 3152129, 3677442, 4201731, 260, 261, 2101510, 525575, 512, 2101761, 514, 2627075, 525828, 1051141, 525830, 525831, 768, 769, 526082, 771, 1051396, 2102021, 526086, 2102023, 3216384, 589825, 4268034, 3216387, 65540, 2692101, 1641478, 1116167, 3217664, 65793, 3742978, 65795, 2692356, 591109, 1641734, 65799, 66048, 1116673, 2692610, 1640963, 2167300, 3217925, 591366, 2167303, 3743488, 66305, 66306, 591619, 2167556, 1116933, 2692870, 591623, 655360, 656385, 4858882, 131075, 656388, 2757637, 1707014, 131079, 3808512, 131329, 1180930, 656643, 131332, 1181957, 5383430, 2757895, 656896, 1182209, 1707522, 656899, 2232836, 131589, 2232838, 131591, 1182464, 1707777, 4859650, 2233091, 1182468, 3283717, 1182470, 131847, 196608, 196609, 3348482, 2297859, 721924, 721925, 721926, 1772551, 196864, 1772801, 1247490, 5449995, 1772804, 2298117, 1247494, 196871, 197120, 722433, 5450242, 3874307, 1773060, 1773061, 197126, 197127, 722688, 722689, 722690, 1248003, 3349252, 722693, 1248006, 197383];
        }
        if (frame < 38) {
            return [-1, 1, 2, 3677187, 3151876, 5, 6, 1575943, 1050880, 3677441, 3677442, 4201731, 260, 261, 1576198, 525575, 512, 2101761, 514, 2627075, 525828, 1051141, 525830, 525831, 768, 769, 526082, 771, 1576708, 2102021, 526086, 2102023, 3216384, 590849, 4268034, 2692099, 65540, 2166789, 1641478, 1116167, 3217664, 65793, 3217666, 65795, 2692356, 591109, 1641734, 65799, 66048, 2167297, 2691586, 1116675, 2167300, 3743237, 591366, 2167303, 3743488, 66305, 66306, 591619, 2691844, 1116933, 3218182, 591623, 131072, 656385, 5383170, 131075, 656388, 2757637, 1705990, 131079, 3282176, 131329, 1181954, 656643, 131332, 1181957, 5383430, 2757895, 656896, 1182209, 1707522, 656899, 1707524, 131589, 2232838, 131591, 1182464, 2233089, 4859650, 2233091, 1182468, 3283717, 1182470, 131847, 196608, 196609, 3347458, 2296835, 721924, 721925, 721926, 2297863, 196864, 1247489, 1247490, 5449995, 1772804, 2298117, 1247494, 196871, 197120, 722433, 4924930, 4399619, 1773060, 1773061, 197126, 197127, 197376, 722689, 722690, 1248003, 3873540, 722693, 1773318, 197383];
        }
        if (frame < 39) {
            return [-1, 1, 2, 3677187, 3151876, 5, 6, 1575943, 1050880, 3677441, 4202754, 4201731, 525572, 261, 1050886, 525575, 512, 2101761, 514, 2101763, 525828, 1051141, 525830, 525831, 768, 769, 526082, 771, 2100996, 1576709, 526086, 2627335, 3216384, 590849, 4268034, 2692099, 65540, 2166789, 1641478, 1116167, 3217664, 65793, 2692354, 65795, 2692356, 591109, 1641734, 65799, 66048, 2692609, 2167298, 1116675, 2167300, 4268549, 591366, 2166279, 3743488, 66305, 66306, 591619, 2692868, 1116933, 3743494, 591623, 131072, 656385, 5908490, 131075, 656388, 2757637, 1181702, 131079, 2232576, 131329, 1181954, 656643, 131332, 1181957, 5384454, 3282183, 1182208, 1182209, 1707522, 656899, 1707524, 131589, 2232838, 131591, 1182464, 2233089, 4859650, 2233091, 1706756, 3283717, 1182470, 131847, 196608, 196609, 2823170, 1772547, 721924, 721925, 721926, 2823175, 196864, 1247489, 1247490, 5449987, 1772804, 2298117, 722182, 196871, 197120, 722433, 4399618, 4923907, 1773060, 2298373, 197126, 197127, 197376, 722689, 722690, 722691, 3874564, 722693, 1773318, 197383];
        }
        return [-1, 1, 2, 3677187, 3151876, 5, 6, 1575943, 1050880, 4202753, 4727042, 4201731, 525572, 261, 525574, 525575, 512, 2100737, 514, 2101763, 525828, 525829, 525830, 525831, 768, 769, 526082, 771, 2102020, 1576709, 526086, 3152647, 3216384, 590849, 4793346, 2692099, 65540, 2166789, 1116166, 1116167, 3741952, 65793, 2167042, 65795, 2692356, 591109, 1641734, 65799, 66048, 3217921, 2167298, 1116675, 2167300, 4793861, 591366, 1641991, 3743488, 66305, 66306, 591619, 2692868, 1116933, 4268806, 591623, 131072, 656385, 5909514, 131075, 656388, 3282949, 1181702, 132103, 1707264, 131329, 1181954, 656643, 131332, 1181957, 5384454, 3283207, 1182208, 1182209, 1182210, 656899, 1707524, 131589, 2232838, 131591, 657152, 2758401, 4859650, 2233091, 1707780, 2758405, 1182470, 131847, 196608, 196609, 2823170, 1772547, 721924, 720901, 721926, 3348487, 196864, 1247489, 1247490, 5449987, 1772804, 2298117, 722182, 196871, 197120, 722433, 4399618, 4924931, 2298372, 2823685, 197126, 197127, 197376, 722689, 722690, 722691, 3874564, 722693, 2297606, 197383];
    }
    if (frame < 43) {
        if (frame < 41) {
            return [-1, 1, 2, 3677187, 3151876, 5, 6, 1575943, 1050880, 4202753, 4728066, 3677443, 525572, 261, 525574, 525575, 512, 2100737, 514, 2101763, 525828, 525829, 525830, 525831, 768, 769, 526082, 771, 3151620, 1576709, 526086, 3152647, 2692096, 590849, 4268034, 2166787, 65540, 2166789, 1116166, 1116167, 3217664, 65793, 1641730, 65795, 3217668, 591109, 1641734, 65799, 66048, 2692609, 2167298, 1116675, 2692612, 3743237, 591366, 2166279, 3743488, 66305, 66306, 591619, 3742468, 1116933, 4267782, 591623, 131072, 656385, 5909514, 131075, 656388, 3282949, 1707014, 656391, 1706240, 131329, 1181954, 656643, 131332, 1181957, 5384454, 3282183, 1707520, 1182209, 1182210, 656899, 1182212, 131589, 2757126, 131591, 657152, 3283713, 4859650, 2233091, 1707780, 2758405, 657158, 131847, 196608, 196609, 2822146, 1772547, 721924, 196613, 721926, 2822151, 196864, 1247489, 722178, 4399363, 1772804, 2298117, 722182, 196871, 197120, 722433, 3874306, 4924931, 2823684, 2823685, 197126, 197127, 197376, 722689, 722690, 722691, 4399876, 722693, 2298630, 197383];
        }
        if (frame < 42) {
            return [-1, 1, 2, 3677187, 3151876, 5, 6, 1050631, 1050880, 4728065, 4728066, 3152131, 525572, 261, 525574, 525575, 512, 2101761, 514, 2101763, 516, 525829, 525830, 525831, 768, 769, 526082, 771, 3677956, 1576709, 526086, 3152647, 2692096, 590849, 4268034, 2166787, 65540, 2166789, 1116166, 1115143, 3217664, 65793, 1641730, 65795, 3217668, 591109, 1641734, 65799, 66048, 2691585, 2167298, 1116675, 3743236, 3217925, 591366, 2167303, 3743488, 66305, 66306, 591619, 4268804, 1116933, 3743494, 591623, 131072, 656385, 5909514, 131075, 656388, 2757637, 1707014, 656391, 1181952, 131329, 1181954, 656643, 131332, 1181957, 5383430, 3282183, 2232832, 1182209, 1707522, 655875, 1182212, 131589, 2758150, 131591, 657152, 4333313, 4859650, 1707779, 1707780, 2758405, 657158, 131847, 196608, 196609, 2297858, 1772547, 721924, 196613, 721926, 1772551, 196864, 1247489, 722178, 3874051, 1772804, 2823429, 722182, 196871, 197120, 722433, 3348994, 4924931, 3874308, 3348997, 197126, 197127, 197376, 722689, 722690, 722691, 4399876, 722693, 2298630, 197383];
        }
        return [-1, 1, 2, 3677187, 3151876, 5, 6, 1050631, 1049856, 4728065, 4728066, 3152131, 525572, 261, 525574, 525575, 512, 2101761, 514, 2101763, 516, 525829, 525830, 525831, 768, 769, 526082, 771, 4203268, 1576709, 526086, 3677959, 2692096, 590849, 3742722, 2166787, 65540, 2166789, 1116166, 590855, 3217664, 65793, 1640706, 65795, 3217668, 591109, 1641734, 65799, 66048, 2166273, 2167298, 1116675, 4793860, 2167301, 591366, 2167303, 3743488, 66305, 66306, 591619, 4794116, 1116933, 3743494, 591623, 131072, 656385, 5909514, 131075, 656388, 2757637, 1707014, 656391, 656640, 131329, 1181954, 656643, 131332, 1181957, 4859142, 2757895, 2758144, 1182209, 1707522, 131587, 1182212, 131589, 2758150, 131591, 657152, 4859649, 4334338, 1707779, 1707780, 2758405, 657158, 131847, 196608, 196609, 1772546, 1772547, 721924, 196613, 721926, 1247239, 196864, 1247489, 722178, 2823427, 1772804, 2823429, 196870, 196871, 197120, 722433, 3348994, 4924931, 4924932, 3348997, 197126, 197127, 197376, 722689, 722690, 722691, 4924164, 722693, 2823942, 197383];
    }
    if (frame < 44) {
        return [-1, 1, 2, 3677187, 3150852, 5, 6, 1050631, 525568, 4727041, 4728066, 3151107, 525572, 261, 525574, 525575, 512, 2101761, 514, 2627075, 516, 525829, 525830, 525831, 768, 769, 526082, 771, 3152644, 1576709, 526086, 3152647, 2691072, 590849, 4268034, 2166787, 65540, 2166789, 1116166, 590855, 3217664, 65793, 1116418, 65795, 3741956, 591109, 1641734, 65799, 66048, 1641985, 2167298, 1116675, 3743236, 2167301, 591366, 2167303, 3742464, 66305, 66306, 591619, 4794116, 1116933, 3742470, 591623, 131072, 656385, 5384194, 131075, 656388, 2757637, 1707014, 656391, 656640, 131329, 1181954, 656643, 131332, 1181957, 4859142, 2757895, 2232832, 1182209, 1707522, 131587, 1182212, 131589, 2758150, 131591, 657152, 4859649, 4334338, 1707779, 2233092, 2758405, 657158, 131847, 196608, 196609, 1772546, 1247235, 721924, 196613, 721926, 721927, 196864, 1247489, 722178, 2822403, 1772804, 2823429, 196870, 196871, 197120, 722433, 3347970, 4399619, 3874308, 3348997, 197126, 197127, 197376, 722689, 722690, 722691, 4399876, 722693, 2298630, 197383];
    }
    if (frame < 45) {
        return [-1, 1, 2, 4202499, 3150852, 5, 6, 1050631, 525568, 4202753, 4202754, 2626819, 525572, 261, 525574, 525575, 512, 2101761, 514, 3152387, 516, 525829, 525830, 525831, 768, 769, 526082, 771, 2102020, 1051397, 526086, 3152647, 2166784, 590849, 4268034, 2166787, 65540, 2166789, 1116166, 590855, 3217664, 65793, 1116418, 65795, 3742980, 591109, 1116422, 65799, 66048, 1641985, 2167298, 1116675, 3217924, 2167301, 67078, 2167303, 3742464, 66305, 66306, 591619, 4794116, 1116933, 3218182, 591623, 131072, 656385, 4858882, 131075, 655364, 2232325, 1707014, 656391, 656640, 131329, 1181954, 132355, 131332, 1707269, 4859142, 2757895, 1707520, 1182209, 1707522, 131587, 1182212, 131589, 2758150, 131591, 657152, 4858625, 4334338, 1707779, 2233092, 2233093, 657158, 131847, 196608, 196609, 1247234, 1247235, 721924, 196613, 721926, 721927, 196864, 1247489, 722178, 2298115, 1772804, 3347717, 196870, 196871, 197120, 722433, 2823682, 4399619, 3348996, 2823685, 197126, 197127, 197376, 722689, 1248002, 722691, 4399876, 1248005, 2298630, 197383];
    }
    return [-1, 1, 2, 4202499, 2626564, 5, 6, 1050631, 525568, 4201729, 4202754, 2626819, 525572, 261, 1049862, 525575, 512, 2101761, 514, 3676675, 516, 525829, 525830, 525831, 768, 769, 526082, 771, 1051396, 1051397, 526086, 3152647, 2166784, 1116161, 4792322, 2166787, 65540, 2166789, 1116166, 590855, 3217664, 65793, 1116418, 65795, 3742980, 591109, 1116422, 65799, 66048, 1641985, 2167298, 1116675, 2167300, 2167301, 66054, 2167303, 3742464, 66305, 66306, 591619, 4794116, 1116933, 2692870, 591623, 131072, 656385, 4857858, 131075, 131076, 2232325, 1707014, 656391, 656640, 131329, 1707266, 131331, 131332, 1707269, 4858118, 2757895, 1182208, 1182209, 2232834, 131587, 1182212, 131589, 2758150, 131591, 657152, 4334337, 4333314, 1182467, 2758404, 2233093, 657158, 131847, 196608, 196609, 1247234, 1247235, 721924, 196613, 721926, 721927, 196864, 1247489, 722178, 1772803, 1772804, 3348741, 196870, 196871, 197120, 722433, 2823682, 3874307, 2298372, 2823685, 197126, 197127, 197376, 722689, 1248002, 722691, 3874564, 1248005, 1773318, 197383];
}

(:extendedCode)
function ray8(frame as Number) as Array<Number> {
    if (frame < 23) {
        if (frame < 11) {
            if (frame < 5) {
                if (frame < 2) {
                    if (frame < 1) {
                        return [-1, 1, 2, 2623491, 3673092, 5772293, 524294, 1049607, 256, 257, 258, 259, 524548, 524549, 1574150, 1048839, 1574400, 3673601, 1574402, 524803, 4197892, 524805, 4197894, 519, 1050368, 1574657, 3148546, 771, 772, 2624261, 774, 775, 2163712, 589825, 1115138, 4262915, 65540, 2164741, 1639430, 1639431, 65792, 5312769, 65794, 2689283, 65796, 590085, 5312774, 65799, 3213824, 66049, 1115650, 2164227, 3739140, 3213829, 3739142, 2165255, 1640192, 66305, 66306, 66307, 2689796, 66309, 590598, 1115911, 131072, 2754561, 2229250, 655363, 2230276, 131077, 131078, 1179655, 1705216, 2230529, 655618, 1705219, 1705220, 1705221, 3279110, 3280135, 2755072, 131585, 131586, 1181187, 3279364, 131589, 5378566, 131591, 3279616, 3804929, 2755330, 1181443, 1705732, 4329221, 656134, 3804935, 4393984, 1770497, 3869698, 3344387, 1770500, 196613, 4919302, 5443591, 5443840, 3344641, 1770754, 2820355, 196868, 1245445, 721158, 196871, 1246720, 2820609, 2295298, 1771011, 5968388, 721413, 197126, 721415, 721664, 3346177, 1771266, 197379, 197380, 2295557, 721670, 1771271];
                    }
                    return [-1, 1, 2, 2623491, 3673092, 5772293, 524294, 1049607, 256, 257, 258, 259, 524548, 524549, 1574150, 1048839, 1574400, 3673601, 1574402, 524803, 3673604, 524805, 4197894, 519, 1574656, 1574657, 3148546, 771, 772, 2099973, 774, 775, 2163712, 589825, 1115138, 4787203, 65540, 2164741, 1639430, 1639431, 590080, 5312769, 65794, 2689283, 65796, 1115397, 5312774, 65799, 3213824, 66049, 1115650, 2689539, 3739140, 3213829, 3739142, 2164231, 2164480, 66305, 66306, 66307, 2689796, 66309, 590598, 1115911, 131072, 2754561, 2230274, 655363, 2754564, 131077, 131078, 655367, 1705216, 2230529, 655618, 1180931, 1705220, 2229509, 3804422, 3804423, 2230784, 131585, 131586, 1181187, 3279364, 131589, 5378566, 131591, 3279616, 4329217, 2230018, 1181443, 1705732, 4329221, 656134, 3279623, 4393984, 1770497, 3344386, 3344387, 2294788, 196613, 4918278, 5443591, 5443840, 2820353, 1770754, 2820355, 196868, 1245445, 721158, 196871, 1246720, 2296321, 2295298, 1771011, 5968388, 721413, 197126, 1246727, 721664, 3870465, 1771266, 197379, 197380, 2295557, 721670, 2295559];
                }
                if (frame < 3) {
                    return [-1, 1, 2, 2623491, 3673092, 5772293, 524294, 1573895, 256, 257, 258, 259, 524548, 261, 1574150, 1048839, 2098688, 3673601, 1574402, 524803, 3673604, 524805, 3673606, 519, 2098944, 1574657, 2624258, 771, 772, 2098949, 774, 775, 1639424, 589825, 1115138, 4788227, 65540, 2164741, 1639430, 1639431, 590080, 5312769, 65794, 3213571, 65796, 1639685, 5312774, 65799, 3213824, 66049, 1115650, 2689539, 3739140, 3214853, 3739142, 2164231, 2165504, 66305, 66306, 66307, 2689796, 66309, 1114886, 1115911, 131072, 3278849, 2230274, 655363, 2754564, 131077, 131078, 655367, 1705216, 2230529, 655618, 1180931, 1705220, 2230533, 3804422, 3804423, 2229760, 131585, 131586, 1181187, 3279364, 131589, 5378566, 131591, 3279616, 4329217, 1705730, 1181443, 1705732, 4329221, 656134, 3279623, 3869696, 1770497, 3344386, 2820099, 2295812, 196613, 4393990, 5443591, 5443840, 2820353, 1770754, 3344643, 196868, 1245445, 721158, 196871, 1246720, 2295297, 2295298, 1771011, 5969412, 721413, 197126, 1771015, 721664, 3870465, 2295554, 197379, 197380, 2295557, 721670, 2296583];
                }
                if (frame < 4) {
                    return [-1, 1, 2, 2099203, 3673092, 6296581, 1048582, 1573895, 256, 257, 258, 259, 524548, 261, 1574150, 1048839, 2098688, 3673601, 1574402, 524803, 3673604, 1049093, 3673606, 519, 2099968, 1574657, 2624258, 771, 772, 2098949, 774, 775, 1639424, 1114113, 1115138, 5312515, 65540, 2164741, 1639430, 1639431, 590080, 5312769, 65794, 3213571, 65796, 2163973, 5312774, 65799, 2689536, 66049, 1115650, 3213827, 3739140, 3214853, 4263430, 2164231, 2689792, 66305, 66306, 66307, 3214084, 66309, 1114886, 1115911, 131072, 3278849, 2754562, 655363, 2754564, 131077, 131078, 655367, 1705216, 2754817, 655618, 1179907, 1705220, 2230533, 3804422, 3804423, 2229760, 131585, 131586, 1705475, 3279364, 131589, 5378566, 131591, 3279616, 4329217, 1705730, 1181443, 1705732, 4854533, 656134, 3279623, 3869696, 2294785, 3344386, 2820099, 2820100, 196613, 4393990, 5443591, 5443840, 2820353, 1770754, 3344643, 196868, 1245445, 721158, 196871, 1246720, 1771009, 1771010, 1771011, 5969412, 721413, 197126, 2296327, 721664, 3870465, 2295554, 197379, 197380, 2295557, 721670, 2820871];
                }
                return [-1, 1, 2, 2099203, 2623492, 6296581, 524294, 1573895, 256, 257, 258, 259, 524548, 261, 1574150, 1048839, 2098688, 3673601, 2098690, 524803, 3148292, 1049093, 3673606, 519, 2098944, 1574657, 2624258, 771, 772, 2098949, 774, 775, 1639424, 1114113, 1115138, 5312515, 65540, 2164741, 1639430, 1639431, 590080, 5837057, 65794, 3213571, 65796, 1639685, 5312774, 65799, 2689536, 66049, 1115650, 3739139, 3213828, 3213829, 4263430, 2164231, 2689792, 66305, 66306, 66307, 3214084, 66309, 1114886, 1115911, 655360, 3804161, 2754562, 1179651, 3278852, 131077, 131078, 655367, 2230528, 2754817, 655618, 655619, 1705220, 2754821, 4328710, 3804423, 1705472, 131585, 131586, 1705475, 3279364, 131589, 5378566, 131591, 2755328, 3804929, 1705730, 1181443, 1705732, 4854533, 656134, 2755335, 3344384, 2294785, 2820098, 2820099, 3344388, 196613, 3869702, 5443591, 5443840, 2820353, 1770754, 3869955, 196868, 1245445, 721158, 196871, 1246720, 1771009, 1771010, 1771011, 5969412, 721413, 197126, 2295303, 721664, 3870465, 2296578, 197379, 197380, 2295557, 721670, 2820871];
            }
            if (frame < 8) {
                if (frame < 6) {
                    return [-1, 1, 2, 2099203, 2099204, 6296581, 524294, 1573895, 256, 257, 258, 259, 524548, 261, 1574150, 1049863, 2098688, 4197889, 2099714, 524803, 2624004, 1049093, 3673606, 519, 1574656, 1574657, 3148546, 771, 772, 2099973, 525062, 775, 1639424, 1114113, 1115138, 5836803, 65540, 2164741, 2163718, 1639431, 590080, 5837057, 65794, 3213571, 65796, 1115397, 5312774, 65799, 2164224, 66049, 1115650, 3739139, 2689540, 2689541, 4263430, 1639943, 2689792, 66305, 66306, 66307, 3215108, 66309, 1115910, 1115911, 655360, 3804161, 3278850, 1180675, 3279876, 131077, 131078, 655367, 2754816, 2754817, 655618, 655619, 1705220, 3279109, 4328710, 3804423, 1705472, 131585, 131586, 1705475, 3279364, 131589, 4854278, 131591, 2230016, 3804929, 1705730, 1181443, 1705732, 4854533, 656134, 2755335, 2820096, 2294785, 2820098, 2820099, 3345412, 196613, 3345414, 5443591, 5443840, 2296065, 1770754, 3869955, 196868, 1245445, 721158, 196871, 1246720, 1771009, 2295298, 1771011, 5969412, 721413, 197126, 1771015, 721664, 3870465, 2820866, 197379, 197380, 2295557, 721670, 3345159];
                }
                if (frame < 7) {
                    return [-1, 1, 2, 2099203, 1573892, 6296581, 6, 1573895, 256, 257, 258, 259, 524548, 261, 1574150, 1049863, 2098688, 4197889, 2624002, 524803, 2099716, 1049093, 3148294, 519, 1574656, 1574657, 3148546, 771, 525060, 2099973, 525062, 775, 1115136, 1114113, 1115138, 5837827, 65540, 2164741, 2163718, 1639431, 590080, 5837057, 65794, 3213571, 65796, 590085, 5312774, 65799, 1639936, 66049, 1115650, 4263427, 2689540, 2165253, 4263430, 1639943, 3214080, 66305, 66306, 66307, 3739396, 66309, 1115910, 1115911, 655360, 4328449, 3278850, 1180675, 3804164, 131077, 131078, 655367, 3279104, 2754817, 655618, 655619, 1705220, 3280133, 4328710, 4328711, 1705472, 131585, 131586, 1705475, 3279364, 131589, 4854278, 131591, 1181440, 3279617, 1705730, 1181443, 2230020, 4854533, 656134, 2230023, 2294784, 2295809, 2295810, 2820099, 3869700, 196613, 3344390, 5443591, 5443840, 2295041, 1770754, 4394243, 196868, 1245445, 721158, 196871, 1771008, 1771009, 2295298, 1771011, 5969412, 721413, 197126, 1771015, 721664, 3870465, 3345154, 197379, 197380, 2295557, 721670, 3870471];
                }
                return [-1, 1, 2, 2623491, 1573892, 6296581, 6, 2098183, 256, 257, 258, 259, 524548, 261, 1574150, 1049863, 2098688, 4197889, 2624002, 524803, 2098692, 1049093, 3148294, 519, 1574656, 2099969, 2624258, 771, 525060, 2624261, 525062, 775, 1115136, 1114113, 1115138, 5837827, 65540, 2689029, 2163718, 1639431, 590080, 5837057, 65794, 3213571, 65796, 1115397, 5312774, 590087, 1639936, 66049, 1115650, 4263427, 2165252, 2164229, 4263430, 1639943, 2689792, 66305, 66306, 66307, 3739396, 66309, 1115910, 1115911, 655360, 4852737, 3278850, 1180675, 4328452, 131077, 131078, 655367, 3804416, 2754817, 655618, 655619, 1705220, 3804421, 4854022, 3804423, 1705472, 131585, 131586, 1705475, 3279364, 131589, 4854278, 655879, 1181440, 2755329, 2230018, 1705731, 1705732, 4854533, 656134, 2755335, 2294784, 2295809, 2295810, 2820099, 3869700, 196613, 2820102, 5443591, 4919552, 1770753, 1770754, 4394243, 196868, 1245445, 721158, 196871, 1771008, 1771009, 2295298, 1771011, 5969412, 721413, 197126, 2295303, 721664, 3870465, 3345154, 197379, 197380, 2295557, 721670, 3870471];
            }
            if (frame < 9) {
                return [-1, 1, 2, 2623491, 1573892, 6296581, 6, 2099207, 256, 257, 258, 259, 524548, 261, 1574150, 1049863, 2098688, 4197889, 2624002, 524803, 1574404, 1049093, 2624006, 519, 2098944, 2624257, 2624258, 771, 772, 2624261, 1050374, 775, 1115136, 1114113, 1115138, 5837827, 65540, 2689029, 1639430, 1639431, 590080, 5837057, 65794, 2689283, 65796, 2163973, 5312774, 1115399, 1639936, 590337, 1114626, 3739139, 2164228, 1639941, 4263430, 1639943, 2689792, 66305, 66306, 66307, 3739396, 66309, 1115910, 1115911, 655360, 4853761, 3278850, 1704963, 4328452, 131077, 131078, 131079, 4328704, 2754817, 1180930, 655619, 1705220, 4328709, 4854022, 3804423, 1705472, 131585, 131586, 1705475, 3279364, 131589, 4854278, 655879, 1181440, 2755329, 2755330, 1705731, 1705732, 4854533, 656134, 2755335, 2294784, 2295809, 2295810, 2820099, 3344388, 196613, 2295814, 5443591, 4918528, 1770753, 1770754, 4394243, 196868, 1245445, 721158, 196871, 1771008, 1246721, 2295298, 1771011, 5969412, 721413, 197126, 2820615, 721664, 3870465, 3870466, 197379, 197380, 2295557, 721670, 3870471];
            }
            if (frame < 10) {
                return [-1, 1, 2, 2623491, 2098180, 6296581, 6, 2623495, 256, 257, 258, 259, 524548, 261, 1574150, 1049863, 2099712, 4197889, 2624002, 524803, 1574404, 1049093, 2624006, 519, 2624256, 2624257, 2099970, 771, 772, 3148549, 1574662, 775, 1114112, 589825, 1115138, 5837827, 65540, 2689029, 1639430, 1639431, 590080, 5837057, 65794, 2689283, 65796, 2689285, 5837062, 1639687, 1639936, 590337, 1114626, 3739139, 1639940, 1115653, 4263430, 1639943, 2689792, 590593, 66306, 66307, 4263684, 66309, 1115910, 1115911, 655360, 4853761, 3278850, 1704963, 4852740, 131077, 131078, 131079, 4854016, 2754817, 1180930, 655619, 1705220, 4854021, 5378310, 3804423, 2229760, 131585, 131586, 1705475, 3804676, 131589, 4854278, 655879, 1181440, 2230017, 3279618, 1705731, 1705732, 4854533, 656134, 3279623, 1770496, 2294785, 2295810, 2820099, 3344388, 196613, 2294790, 4919303, 4394240, 1246465, 1770754, 4394243, 196868, 1245445, 721158, 196871, 1771008, 1246721, 2295298, 1771011, 5969412, 721413, 197126, 3344903, 721664, 3870465, 3870466, 197379, 197380, 2295557, 721670, 4394759];
            }
            return [-1, 1, 2, 2623491, 2623492, 6296581, 6, 3147783, 256, 257, 258, 259, 524548, 261, 1574150, 1049863, 2099712, 4197889, 2624002, 524803, 2098692, 1050117, 2624006, 519, 2624256, 3149569, 2624258, 771, 772, 3673861, 1574662, 775, 1115136, 1115137, 1639426, 5836803, 65540, 3213317, 2163718, 1639431, 590080, 5838081, 65794, 3213571, 65796, 2164997, 5837062, 1639687, 2689536, 590337, 590338, 3213827, 2164228, 1639941, 4263430, 1639943, 2165504, 590593, 66306, 66307, 4263684, 66309, 1115910, 1115911, 655360, 4328449, 3278850, 1704963, 4853764, 131077, 131078, 131079, 4854016, 3279105, 1705218, 131331, 1705220, 5378309, 5902598, 3279111, 2755072, 131585, 131586, 1705475, 3804676, 131589, 4854278, 1181191, 1181440, 2230017, 3804930, 1705731, 1705732, 4329221, 656134, 3804935, 1770496, 2295809, 2295810, 2820099, 2820100, 196613, 2294790, 4919303, 3869952, 1246465, 2295042, 4918531, 196868, 1245445, 721158, 196871, 1246720, 1246721, 2820610, 1771011, 5969412, 721413, 197126, 2820615, 721664, 3870465, 3345154, 197379, 197380, 2295557, 721670, 3870471];
        }
        if (frame < 17) {
            if (frame < 14) {
                if (frame < 12) {
                    return [-1, 1, 2, 2623491, 3673092, 6296581, 6, 3673095, 256, 257, 258, 259, 524548, 261, 1574150, 1049863, 2099712, 4197889, 2624002, 1049091, 2624004, 1050117, 2624006, 519, 2099968, 3673857, 3148546, 771, 772, 4198149, 1050374, 775, 1115136, 1115137, 1639426, 5312515, 65540, 3214341, 2164742, 1639431, 590080, 5838081, 590082, 3214595, 65796, 2163973, 5837062, 1115399, 3213824, 590337, 590338, 2689539, 2164228, 2165253, 4263430, 1639943, 1640192, 590593, 66306, 66307, 4263684, 66309, 1115910, 1115911, 655360, 3804161, 2754562, 1704963, 5378052, 131077, 131078, 131079, 4328704, 3279105, 2230530, 131331, 1705220, 5378309, 5903622, 2754823, 3279360, 131585, 131586, 1705475, 3804676, 131589, 4854278, 1705479, 1181440, 1705729, 4329218, 1705731, 2230020, 4329221, 1180422, 4329223, 1770496, 2295809, 2295810, 2820099, 2294788, 196613, 2294790, 4393991, 3869952, 1246465, 2295042, 4919555, 196868, 721157, 721158, 196871, 1246720, 1245697, 2820610, 1771011, 6493700, 721413, 197126, 2296327, 721664, 3870465, 2820866, 197379, 197380, 2296581, 721670, 2820871];
                }
                if (frame < 13) {
                    return [-1, 1, 2, 2623491, 4197380, 6820869, 6, 4197383, 256, 257, 258, 259, 524548, 261, 1574150, 1574151, 2099712, 4722177, 2624002, 1049091, 3148292, 1050117, 3148294, 519, 2099968, 4723457, 3673858, 771, 772, 4723461, 1050374, 775, 1639424, 1639425, 1639426, 5312515, 65540, 3738629, 2689030, 1639431, 1114368, 5838081, 590082, 3738883, 65796, 1639685, 5838086, 590087, 3739136, 590337, 590338, 2165251, 2165252, 2689541, 4263430, 1639943, 1640192, 590593, 66306, 66307, 4788996, 66309, 1115910, 1115911, 655360, 2754561, 2754562, 1704963, 5903364, 131077, 131078, 131079, 4328704, 3280129, 2754818, 131331, 1705220, 5903621, 6427910, 2754823, 3280384, 131585, 131586, 1705475, 3804676, 131589, 4854278, 1705479, 1180416, 1705729, 4854530, 1705731, 2230020, 3804933, 1180422, 4854535, 1770496, 2295809, 2295810, 2820099, 1246212, 196613, 1770502, 3869703, 3344640, 1246465, 2295042, 4919555, 196868, 721157, 721158, 196871, 1246720, 721409, 3344898, 1771011, 6493700, 721413, 197126, 1771015, 721664, 3870465, 2296578, 197379, 197380, 2296581, 721670, 2296583];
                }
                return [-1, 1, 2, 2099203, 3673092, 6820877, 6, 4722695, 256, 257, 258, 259, 524548, 261, 1574150, 1574151, 2624000, 4723201, 2624002, 1050115, 4197892, 1050117, 3149318, 519, 2098944, 4198145, 3673858, 771, 772, 5247749, 1574662, 775, 1639424, 1639425, 1639426, 4788227, 65540, 4262917, 2689030, 1639431, 1639680, 5838081, 590082, 3738883, 65796, 1639685, 5838086, 1639687, 3739136, 590337, 590338, 2164227, 3213828, 3739141, 4263430, 1639943, 1115904, 590593, 66306, 590595, 4788996, 66309, 1115910, 1115911, 1179648, 2754561, 2754562, 1704963, 6427652, 131077, 131078, 131079, 3279104, 3804417, 3280130, 131331, 1705220, 5903621, 6427910, 2230535, 4328960, 131585, 131586, 1705475, 3280388, 131589, 4854278, 1705479, 1181440, 2230017, 4329218, 1705731, 2230020, 3279621, 1180422, 3804935, 1770496, 2295809, 2295810, 2820099, 2294788, 196613, 1770502, 3869703, 2820352, 1246465, 2295042, 4394243, 196868, 721157, 721158, 196871, 1245696, 721409, 3870210, 2295299, 6493700, 721413, 197126, 2295303, 197376, 3870465, 2295554, 197379, 197380, 2296581, 1245958, 2295559];
            }
            if (frame < 15) {
                return [-1, 1, 2, 2098179, 2623492, 6821901, 6, 5771271, 256, 257, 258, 524547, 524548, 261, 1049862, 1574151, 2624000, 4723201, 3148290, 1050115, 5247492, 1050117, 3673606, 519, 1574656, 4198145, 4198146, 771, 525060, 5247749, 1574662, 775, 2163712, 1639425, 1639426, 4787203, 65540, 4788229, 2689030, 1639431, 2164992, 6362369, 590082, 3738883, 65796, 1639685, 6362374, 2689287, 3213824, 590337, 590338, 1639939, 4263428, 4263429, 3739142, 1639943, 1115904, 590593, 66306, 590595, 5313284, 66309, 1640198, 1115911, 1180672, 2230273, 2754562, 2229251, 6951940, 131077, 131078, 131079, 2230528, 3804417, 4328706, 131331, 2229508, 5903621, 6427910, 2229511, 4854272, 131585, 131586, 1705475, 3279364, 131589, 4854278, 1181191, 1705728, 2231041, 3279618, 1705731, 2230020, 3279621, 1180422, 3279623, 1246208, 2295809, 2294786, 2820099, 2820100, 196613, 1770502, 3345415, 2820352, 1246465, 2295042, 3869955, 196868, 721157, 721158, 196871, 721408, 721409, 4394498, 2295299, 6493700, 721413, 197126, 2296327, 197376, 3870465, 2295554, 197379, 197380, 2295557, 1246982, 1771271];
            }
            if (frame < 16) {
                return [-1, 1, 2, 1573891, 1573892, 7346189, 6, 6296583, 256, 257, 258, 524547, 524548, 261, 1049862, 1574151, 2624000, 5247489, 3673602, 1574403, 5772804, 1050117, 4197894, 519, 1050368, 4198145, 4198146, 771, 525060, 5772037, 1574662, 775, 2164736, 1639425, 1639426, 4262915, 65540, 5312517, 2689030, 1639431, 3213568, 6362369, 1115394, 4263171, 65796, 1115397, 6362374, 3738887, 2689536, 1114625, 66050, 1115651, 4788740, 4788741, 3739142, 1639943, 1114880, 590593, 66306, 1115907, 5837572, 66309, 1640198, 1115911, 1180672, 2229249, 3278850, 2754563, 6952972, 131077, 131078, 131079, 1705216, 3804417, 4854018, 131331, 2229508, 5903621, 6427910, 1705223, 5902848, 131585, 131586, 1705475, 3279364, 131589, 4854278, 1181191, 1705728, 2755329, 2231042, 1705731, 2230020, 2755333, 1180422, 2231047, 1246208, 2820097, 2294786, 2820099, 3869700, 196613, 1770502, 3344391, 2295040, 1246465, 2295042, 3345667, 196868, 721157, 721158, 196871, 721408, 721409, 4919810, 2296323, 7017988, 721413, 197126, 2820615, 197376, 4394753, 1771266, 197379, 197380, 2295557, 1246982, 1246983];
            }
            return [-1, 1, 2, 1573891, 2623492, 7346189, 6, 6296583, 256, 257, 258, 524547, 524548, 261, 1049862, 1574151, 3148288, 5247489, 3673602, 1574403, 5247492, 1050117, 4723206, 519, 1574656, 3673857, 3149570, 771, 525060, 4723461, 1574662, 775, 3213312, 1639425, 1639426, 3738627, 65540, 5837829, 2164742, 2163719, 3738880, 6362369, 1114370, 3214595, 65796, 2163973, 6362374, 3214599, 2689536, 1114625, 66050, 1639939, 5313028, 3739141, 3739142, 1639943, 590592, 590593, 66306, 2165507, 5838596, 66309, 1640198, 1115911, 1704960, 1704961, 3804162, 2754563, 6951940, 131077, 131078, 131079, 1705216, 4328705, 5378306, 131331, 2230532, 5378309, 5903622, 2229511, 5903872, 131585, 655874, 1705475, 3279364, 131589, 4328966, 1181191, 1705728, 3804929, 2230018, 1705731, 2230020, 2231045, 656134, 2755335, 720896, 2295809, 2294786, 2820099, 3869700, 196613, 2294790, 2820103, 2295040, 2295041, 2296066, 2820355, 196868, 721157, 721158, 196871, 721408, 197121, 4919810, 2295299, 6493700, 1245701, 197126, 3344903, 197376, 3870465, 2820866, 197379, 197380, 2296581, 1246982, 2296583];
        }
        if (frame < 20) {
            if (frame < 18) {
                return [-1, 1, 2, 1049603, 3673092, 7346189, 6, 6296583, 256, 257, 258, 524547, 1048836, 261, 1048838, 1574151, 3673600, 5771777, 3149314, 1574403, 4197892, 1050117, 4723206, 519, 1574656, 2624257, 2624258, 771, 772, 3673861, 1050374, 775, 4262912, 2163713, 1639426, 3213315, 65540, 6362117, 1639430, 2163719, 4263168, 5838081, 1114370, 2689283, 65796, 2689285, 5838086, 3213575, 2164224, 1114625, 66050, 1639939, 5838340, 3213829, 3739142, 1639943, 590592, 590593, 590594, 3215107, 6362884, 66309, 1640198, 1640199, 2229248, 1704961, 4328450, 2754563, 6427652, 131077, 131078, 131079, 2229504, 4854017, 5903618, 131331, 2754820, 4328709, 5902598, 2754823, 5903872, 131585, 655874, 1705475, 3804676, 131589, 4328966, 1705479, 1705728, 4854529, 2230018, 1181443, 2230020, 1705733, 656134, 2755335, 720896, 2295809, 2294786, 2820099, 4393988, 196613, 2820102, 2820103, 2296064, 2820353, 2296066, 2296067, 721156, 721157, 721158, 196871, 721408, 197121, 5444098, 2295299, 6493700, 1246725, 197126, 3870215, 197376, 3870465, 3870466, 197379, 197380, 2296581, 1771270, 3345159];
            }
            if (frame < 19) {
                return [-1, 1, 2, 1049603, 4197380, 7346189, 6, 6296583, 256, 257, 258, 524547, 1048836, 261, 524550, 1574151, 3673600, 5772801, 3148290, 1574403, 3149316, 1050117, 5247494, 519, 2098944, 1574657, 1574658, 771, 772, 3148549, 1050374, 775, 5312512, 2164737, 1639426, 3213315, 65540, 6886405, 1639430, 2164743, 5312768, 5838081, 1114370, 1639683, 65796, 3213573, 5838086, 2689287, 1639936, 1115649, 66050, 2164227, 6362628, 2164229, 3739142, 2164231, 66304, 590593, 590594, 4788995, 6887172, 590597, 1640198, 1640199, 2754560, 1704961, 4853762, 2754563, 5903364, 131077, 131078, 131079, 2754816, 5378305, 6427906, 131331, 2754820, 3804421, 5378310, 2754823, 6428160, 131585, 655874, 1705475, 3804676, 131589, 3804678, 1705479, 1181440, 5904129, 1705730, 1181443, 2230020, 1705733, 656134, 2755335, 720896, 2294785, 2294786, 2820099, 4919300, 196613, 3344390, 2820103, 2296064, 3344641, 2820354, 1770755, 721156, 721157, 721158, 196871, 197120, 197121, 5969410, 2295299, 6493700, 1246725, 197126, 4394503, 197376, 3870465, 4920066, 197379, 197380, 2296581, 1771270, 4394759];
            }
            return [-1, 1, 2, 524291, 3673092, 7346189, 6, 5772295, 256, 257, 258, 524547, 524548, 261, 524550, 1574151, 3673600, 5772801, 3148290, 1574403, 2624004, 1050117, 4197894, 519, 2624256, 1574657, 2099970, 771, 525060, 2624261, 1574662, 775, 5837824, 2689025, 1639426, 2689027, 65540, 6887437, 1639430, 2164743, 4788480, 5838081, 1115394, 1639683, 65796, 3738885, 6362374, 2164999, 2689536, 1115649, 66050, 3213827, 5313028, 2164229, 3739142, 2164231, 66304, 590593, 1640194, 3739395, 6887180, 590597, 1640198, 1640199, 2229248, 1180673, 4328450, 2754563, 5902340, 131077, 131078, 131079, 3279104, 5378305, 6427906, 131331, 3279108, 3279109, 4854022, 3804423, 5378560, 655873, 655874, 1705475, 3279364, 131589, 3804678, 2755079, 1181440, 6428417, 3279618, 1180419, 2231044, 1705733, 656134, 3804935, 196608, 1770497, 1770498, 2820099, 3869700, 196613, 3869702, 2295815, 2295040, 3869953, 2820354, 1770755, 721156, 721157, 1245446, 196871, 197120, 197121, 6493698, 1771011, 7017988, 1246725, 197126, 3344903, 197376, 3870465, 4394754, 197379, 197380, 2296581, 1246982, 4920071];
        }
        if (frame < 21) {
            return [-1, 1, 2, 524291, 3147780, 7870477, 6, 5772295, 256, 257, 258, 524547, 524548, 261, 262, 1574151, 3673600, 5772801, 2624002, 1574403, 2098692, 1049093, 3148294, 519, 3673856, 1574657, 3148546, 771, 1049348, 2098949, 2098950, 775, 6362112, 2689025, 1639426, 2163715, 65540, 7411725, 2163718, 2163719, 4263168, 6362369, 1639682, 1115395, 65796, 3738885, 6886662, 1639687, 3739136, 1639937, 66050, 4264451, 4263428, 2164229, 4263430, 2164231, 66304, 590593, 2165506, 2689795, 6888204, 1114885, 1640198, 1640199, 1704960, 655361, 3804162, 2230275, 5378052, 131077, 655366, 131079, 4328704, 5378305, 6427906, 131331, 3279108, 3279109, 4328710, 4852999, 4853248, 1180161, 655874, 1181187, 2755076, 131589, 3804678, 3279367, 1181440, 6428417, 4329218, 656131, 2755332, 1705733, 656134, 4854535, 196608, 1246209, 1770498, 2820099, 2820100, 196613, 3869702, 2294791, 2295040, 3869953, 2820354, 1770755, 721156, 721157, 1246470, 196871, 197120, 197121, 7017986, 1771011, 7019020, 1246725, 197126, 2295303, 197376, 4394753, 3870466, 197379, 721668, 2295557, 1246982, 5444359];
        }
        if (frame < 22) {
            return [-1, 1, 2, 3, 2623492, 8395789, 6, 5771271, 256, 524545, 258, 524547, 524548, 261, 262, 1574151, 3673600, 5772801, 2624002, 2098691, 1050116, 524805, 1574406, 519, 4198144, 1574657, 3673858, 771, 1050372, 1574661, 2624262, 775, 6886408, 3213313, 1639426, 1639427, 65540, 7411725, 2164742, 2163719, 3738880, 6362369, 2163970, 590083, 65796, 3738885, 6887694, 1115399, 4788736, 1639937, 66050, 5838339, 3214852, 2164229, 4263430, 2164231, 66304, 590593, 3214082, 2164483, 7412492, 1115909, 1640198, 1640199, 1180672, 131073, 3278850, 2229251, 5378052, 131077, 655366, 131079, 4854016, 5902593, 6427906, 131331, 3279108, 2754821, 3804422, 5378311, 3804672, 1181185, 655874, 1181187, 1705476, 131589, 3804678, 4328967, 1181440, 6952705, 5378818, 131843, 2755332, 1705733, 656134, 5904135, 196608, 720897, 1246210, 3344387, 1770500, 196613, 4393990, 1770503, 1770752, 4394241, 2820354, 1246467, 1246468, 721157, 1246470, 196871, 197120, 197121, 7543306, 1246723, 7543308, 1771013, 197126, 1246727, 197376, 4394753, 3870466, 197379, 721668, 1771269, 1246982, 5969671];
        }
        return [-1, 1, 2, 3, 2623492, 7870477, 6, 4722695, 256, 524545, 258, 524547, 260, 261, 262, 1574151, 4197888, 6297089, 3148290, 2098691, 2098692, 1050117, 1574406, 519, 3148544, 3148545, 3673858, 771, 1050372, 2098949, 2624262, 525063, 6886400, 2689025, 1639426, 1639427, 65540, 5837829, 2689030, 2164743, 3213568, 5837057, 3213570, 590083, 590084, 3214597, 6886662, 1639687, 4263424, 1639937, 66050, 5313027, 2689540, 3213829, 3739142, 2689543, 66304, 2164481, 2689794, 1640195, 6887180, 1114885, 1640198, 1640199, 1180672, 131073, 2754562, 1704963, 4328452, 131077, 655366, 131079, 5378304, 5903617, 5378306, 131331, 3804420, 2754821, 2754822, 5902599, 3279360, 1705473, 1181186, 1705475, 2229764, 131589, 3804678, 3279367, 1181440, 5378817, 4854530, 131843, 2230020, 2231045, 1180422, 4329223, 196608, 720897, 1245186, 2820099, 2295812, 196613, 4919302, 1770503, 2820352, 4919553, 2820354, 2295043, 2295044, 721157, 1770758, 196871, 197120, 197121, 6493698, 1771011, 7017988, 1771013, 197126, 721415, 197376, 4394753, 3345154, 197379, 721668, 2295557, 1245958, 4920071];
    }
    if (frame < 34) {
        if (frame < 28) {
            if (frame < 25) {
                if (frame < 24) {
                    return [-1, 1, 2, 3, 2623492, 7346189, 6, 3673095, 256, 524545, 258, 524547, 260, 261, 262, 1574151, 4197888, 6821377, 3149314, 2099715, 3148292, 1050117, 1574406, 519, 2098944, 4198145, 4198146, 771, 525060, 2624261, 3148550, 1050375, 6362112, 2163713, 1115138, 2163715, 65540, 4262917, 3213318, 2689031, 2689280, 4788481, 3738882, 65795, 1115396, 3213573, 6362374, 2164999, 3214848, 1639937, 66050, 5313027, 2689540, 4263429, 3739142, 3213831, 66304, 3215105, 2689794, 1640195, 6362884, 1114885, 1640198, 1640199, 1180672, 131073, 2229250, 1704963, 3804164, 131077, 1180678, 131079, 5378304, 5903617, 4328706, 131331, 4328708, 2754821, 1705222, 5903623, 2755072, 1705473, 1181186, 1705475, 2229764, 131589, 3279366, 2229767, 1705728, 4329217, 4854530, 131843, 1705732, 3279621, 1181446, 3279623, 196608, 720897, 720898, 2820099, 3344388, 196613, 5443590, 1246215, 3869952, 5443841, 2296066, 2820355, 2820356, 721157, 2296070, 196871, 197120, 197121, 5968386, 2295299, 5969412, 1771013, 197126, 721415, 197376, 3870465, 2296578, 197379, 721668, 2295557, 1245958, 3346183];
                }
                return [-1, 1, 2, 3, 2623492, 7346189, 6, 2623495, 256, 524545, 258, 524547, 260, 261, 262, 1574151, 4723200, 6822409, 3673602, 2099715, 3673604, 1574405, 1574406, 519, 1050368, 5247745, 4198146, 525059, 525060, 3148549, 3673862, 1574663, 5837824, 1639425, 1115138, 2689027, 65540, 2164741, 3214342, 2689031, 1639680, 4263169, 4788482, 65795, 1639684, 2689285, 5838086, 2689287, 2689536, 1639937, 66050, 4788739, 2164228, 5837317, 3739142, 3739143, 66304, 4788993, 2689794, 1115907, 5838596, 590597, 1640198, 2164487, 1180672, 131073, 1704962, 1704963, 2754564, 131077, 1704966, 131079, 5902592, 5903617, 3279106, 131331, 5378308, 2230533, 655622, 5903623, 2229760, 2229761, 1181186, 1705475, 2230788, 131589, 2755078, 1181191, 1705728, 2755329, 4329218, 131843, 1180420, 3804933, 1181446, 1705735, 196608, 720897, 720898, 2295811, 3869700, 196613, 6493190, 1246215, 4394240, 6493441, 2295042, 3869955, 3869956, 721157, 2820358, 196871, 197120, 197121, 4919810, 2820611, 5444100, 1771013, 197126, 197127, 197376, 3870465, 1771266, 197379, 1245956, 2296581, 721670, 2295559];
            }
            if (frame < 26) {
                return [-1, 1, 2, 3, 3147780, 7346189, 6, 2099207, 524544, 524545, 258, 524547, 524548, 261, 262, 1574151, 4723200, 6821377, 3149314, 2099715, 4197892, 1574405, 2098694, 519, 525056, 5247745, 3148546, 1049347, 525060, 4198149, 3148550, 2099975, 5837824, 1639425, 1114114, 2689027, 589828, 1639429, 2689030, 2689031, 2164992, 4263169, 4263170, 65795, 1639684, 2163973, 5838086, 3214599, 2689536, 1639937, 66050, 4263427, 2165252, 4788741, 3213830, 3739143, 66304, 4788993, 2689794, 2164483, 5837572, 1114885, 1115910, 2164487, 1704960, 131073, 2229250, 1704963, 2230276, 131077, 2229254, 131079, 4854016, 5903617, 3279106, 131331, 5378308, 2230533, 655622, 5378311, 2229760, 2229761, 1705474, 1705475, 1705476, 131589, 2755078, 1705479, 1705728, 2231041, 3279618, 131843, 656132, 3804933, 1181446, 1705735, 196608, 196609, 720898, 2820099, 4393988, 196613, 6493190, 720903, 4919552, 6493441, 1770754, 4394243, 3344644, 721157, 2820358, 196871, 197120, 197121, 3870210, 2820611, 5444100, 1771013, 197126, 197127, 197376, 3870465, 2820866, 197379, 1246980, 2295557, 1245958, 2295559];
            }
            if (frame < 27) {
                return [-1, 1, 2, 3, 3673092, 7346189, 6, 2098183, 1049856, 524545, 258, 524547, 524548, 261, 262, 1574151, 4723200, 6297089, 3148290, 2098691, 5247492, 1574405, 2624006, 519, 768, 5247745, 2098946, 1050371, 1050372, 5247749, 2624262, 3148551, 5836800, 2163713, 1114114, 2689027, 589828, 1115141, 1639430, 2689031, 2689280, 3738881, 3738882, 65795, 1639684, 1639685, 5838086, 4263175, 2164224, 1115649, 66050, 3213827, 2689540, 4263429, 2689542, 3739143, 66304, 5313281, 2165506, 2689795, 5313284, 1115909, 590598, 2165511, 1704960, 131073, 2754562, 1704963, 1704964, 131077, 2754566, 131079, 3804416, 5903617, 3279106, 131331, 5378308, 2229509, 655622, 4328711, 2229760, 1705473, 2229762, 1181187, 1705476, 131589, 2755078, 2755079, 1180416, 2230017, 2231042, 131843, 656132, 3804933, 1180422, 1705735, 196608, 196609, 720898, 2820099, 4919300, 196613, 7017478, 720903, 5443840, 6493441, 1770754, 4919555, 2820356, 196869, 2296070, 196871, 197120, 197121, 3344898, 2820611, 5968388, 1771013, 197126, 197127, 197376, 3870465, 3345154, 197379, 1771268, 1771269, 1245958, 2295559];
            }
            return [-1, 1, 2, 3, 4197380, 7346189, 6, 1573895, 1574144, 524545, 524546, 1048835, 524548, 261, 262, 1574151, 4197888, 6297089, 2624002, 2098691, 5771780, 2098693, 3148294, 519, 768, 5247745, 525058, 1574659, 1574660, 5773061, 2624262, 3673863, 5312512, 2164737, 1114114, 2689027, 1115140, 589829, 589830, 3213319, 3213568, 3738881, 3213570, 65795, 1639684, 1115397, 5838086, 4788487, 1639936, 1115649, 66050, 2689539, 2689540, 3739141, 2165254, 4263431, 66304, 5313281, 2164482, 3214083, 5313284, 1640197, 66310, 2689799, 2229248, 131073, 3278850, 1704963, 1704964, 131077, 3278854, 131079, 2754816, 5903617, 3279106, 131331, 5378308, 2229509, 655622, 3804423, 2230784, 1705473, 2230786, 1181187, 1181188, 131589, 2755078, 3279367, 656128, 1705729, 1705730, 131843, 656132, 3804933, 656134, 1705735, 196608, 196609, 196610, 3344387, 4919300, 196613, 7018510, 196615, 5969152, 7017737, 1770754, 5443843, 2296068, 196869, 2295046, 196871, 197120, 197121, 2296322, 2820611, 5968388, 1771013, 197126, 197127, 197376, 4394753, 3870466, 197379, 2296580, 1771269, 1246982, 2295559];
        }
        if (frame < 31) {
            if (frame < 29) {
                return [-1, 1, 2, 3, 3148804, 6821901, 6, 2098183, 1574144, 524545, 524546, 1048835, 524548, 261, 262, 1574151, 4722176, 6297089, 2624002, 2098691, 4723204, 1574405, 2099718, 519, 768, 4722433, 1050370, 2098947, 1050372, 5247749, 2099974, 3148551, 4788224, 2163713, 589826, 3213315, 1115140, 589829, 589830, 2689031, 3738880, 3214593, 2689282, 65795, 1639684, 1115397, 5838086, 3738887, 2689536, 1115649, 66050, 2165251, 3739140, 2689541, 2164230, 3739143, 66304, 5313281, 2164482, 3214083, 4788996, 1640197, 66310, 2165511, 1704960, 131073, 2754562, 2229251, 1704964, 131077, 3804166, 131079, 2230528, 5903617, 2754818, 131331, 5378308, 2754821, 655622, 3279111, 2755072, 1705473, 2755074, 1181187, 655876, 655877, 2755078, 3804679, 1180416, 2230017, 2230018, 131843, 131844, 4329221, 656134, 1705735, 196608, 196609, 720898, 2820099, 3869700, 196613, 6493190, 196615, 5969152, 7017729, 1770754, 4919555, 2295044, 196869, 2295046, 196871, 197120, 197121, 1771010, 2820611, 5444100, 1771013, 197126, 197127, 197376, 4394753, 3870466, 721667, 2820868, 1771269, 1246982, 3345159];
            }
            if (frame < 30) {
                return [-1, 1, 2, 3, 2623492, 6821901, 6, 2098183, 1574144, 524545, 1049858, 1048835, 524548, 261, 262, 1574151, 4723200, 6297089, 3148290, 2098691, 3673604, 1574405, 1574406, 519, 768, 3673857, 1574658, 2099971, 1050372, 5247749, 1574662, 2624263, 3738624, 2163713, 589826, 3738627, 1115140, 589829, 589830, 2689031, 4263168, 3213569, 2689282, 65795, 1639684, 1639685, 5838086, 2689287, 3213824, 1115649, 66050, 2164227, 4263428, 2165253, 1639942, 3739143, 66304, 5837569, 1640194, 3215107, 4263684, 1640197, 66310, 2165511, 1180672, 131073, 2754562, 2230275, 1704964, 131077, 4328454, 131079, 2229504, 5902593, 2754818, 131331, 5378308, 3279109, 655622, 2754823, 3280384, 1705473, 2755074, 1180163, 655876, 655877, 2230790, 3804679, 1181440, 2231041, 2755330, 131843, 131844, 5378821, 656134, 1705735, 196608, 196609, 720898, 2820099, 2820100, 196613, 5443590, 196615, 5969152, 7017729, 1246466, 4919555, 2295044, 196869, 2295046, 196871, 197120, 197121, 1246722, 2295299, 4919812, 1771013, 197126, 197127, 197376, 4394753, 3870466, 721667, 3345156, 1771269, 1246982, 4394759];
            }
            return [-1, 1, 2, 3, 1573892, 6820877, 6, 2098183, 2098432, 524545, 1049858, 1048835, 524548, 261, 262, 1574151, 4723200, 6821377, 3149314, 1574403, 2099716, 1574405, 524806, 519, 768, 2624257, 2098946, 2099971, 1050372, 4723461, 1574662, 2099975, 3213312, 2163713, 589826, 4262915, 1639428, 589829, 589830, 2689031, 4788480, 2689281, 2689282, 65795, 1639684, 1639685, 5838086, 1639687, 4263424, 1114625, 66050, 2164227, 5313028, 1639941, 1639942, 3739143, 66304, 5837569, 1640194, 3215107, 3739396, 1640197, 66310, 2164487, 655360, 131073, 2754562, 2754563, 1704964, 131077, 4328454, 131079, 1705216, 5378305, 2754818, 131331, 5378308, 3804421, 655622, 2229511, 4328960, 1705473, 2755074, 655875, 655876, 1180165, 2229766, 4328967, 1705728, 2755329, 3279618, 131843, 131844, 5903109, 656134, 1705735, 196608, 196609, 720898, 2295811, 1770500, 196613, 4919302, 196615, 5969152, 7017729, 1246466, 4394243, 1770756, 196869, 2295046, 196871, 197120, 197121, 721410, 1771011, 4919812, 1771013, 197126, 197127, 197376, 4394753, 4394754, 1245955, 3870468, 1771269, 1246982, 5444359];
        }
        if (frame < 32) {
            return [-1, 1, 2, 3, 2623492, 6820869, 6, 2099207, 2099456, 257, 1574146, 1048835, 524548, 261, 262, 1574151, 4723200, 6297089, 3148290, 1574403, 2098692, 1574405, 524806, 524807, 768, 2099969, 2099970, 2624259, 1050372, 3673861, 1050374, 2099975, 2689024, 2163713, 589826, 4788227, 1639428, 589829, 65542, 2689031, 4788480, 2689281, 3213570, 65795, 1639684, 1639685, 5837062, 1639687, 3739136, 1114625, 66050, 2165251, 4788740, 2689541, 1639942, 3739143, 66304, 5313281, 1640194, 2689795, 3739396, 1640197, 66310, 2164487, 655360, 131073, 2229250, 2230275, 1704964, 131077, 4328454, 131079, 2230528, 5378305, 2754818, 131331, 5378308, 3804421, 655622, 1705223, 4328960, 1705473, 2755074, 655875, 655876, 1180165, 2230790, 3280391, 1181440, 3279617, 3804930, 131843, 131844, 5904133, 656134, 1181447, 196608, 196609, 196610, 2295811, 1770500, 196613, 4393990, 196615, 5968128, 6493441, 1245442, 3869955, 2295044, 196869, 2295046, 196871, 197120, 197121, 721410, 1246723, 4394500, 1771013, 197126, 197127, 197376, 4394753, 3345154, 1246979, 3345156, 1771269, 1246982, 4920071];
        }
        if (frame < 33) {
            return [-1, 1, 2, 3, 3147780, 6296581, 6, 2099207, 2623744, 257, 1574146, 1048835, 524548, 261, 262, 1049863, 4722176, 6297089, 2624002, 1574403, 1574404, 1050117, 524806, 524807, 768, 2098945, 2624258, 2624259, 1050372, 3148549, 1050374, 2624263, 2689024, 2163713, 589826, 4788227, 1639428, 589829, 65542, 2689031, 4788480, 2689281, 3738882, 65795, 1639684, 1639685, 5312774, 1639687, 3214848, 590337, 66050, 2689539, 4788740, 3213829, 1115654, 3739143, 66304, 5313281, 1640194, 2164483, 3739396, 1640197, 66310, 2164487, 655360, 131073, 1704962, 2229251, 1704964, 131077, 4328454, 131079, 2754816, 5378305, 2754818, 131331, 5378308, 4328709, 655622, 1705223, 4854272, 1181185, 2230786, 655875, 655876, 1181189, 2230790, 2755079, 1180416, 3804929, 4329218, 131843, 131844, 5904133, 656134, 656135, 196608, 196609, 196610, 2295811, 2294788, 196613, 3869702, 196615, 5443840, 5969153, 1245442, 3345667, 2295044, 196869, 2295046, 196871, 197120, 197121, 721410, 1246723, 4394500, 1771013, 197126, 197127, 197376, 3870465, 2296578, 1246979, 2820868, 1771269, 1246982, 4394759];
        }
        return [-1, 1, 2, 3, 4197380, 6296581, 6, 2623495, 2623744, 257, 1574146, 1048835, 524548, 261, 262, 1049863, 4197888, 6297089, 2624002, 1574403, 1050116, 1050117, 518, 524807, 768, 2098945, 2624258, 2624259, 1574660, 2624261, 525062, 2624263, 2689024, 2163713, 589826, 4788227, 1639428, 589829, 65542, 2689031, 4788480, 2689281, 4263170, 65795, 1639684, 1639685, 5312774, 1639687, 3213824, 590337, 66050, 2689539, 4263428, 3739141, 1115654, 4263431, 66304, 4788993, 1640194, 1640195, 3215108, 1640197, 66310, 2164487, 131072, 131073, 1180674, 1704963, 1704964, 131077, 4328454, 131079, 3804416, 4854017, 2754818, 131331, 5378308, 4328709, 655622, 1705223, 4854272, 1181185, 2230786, 655875, 131588, 1181189, 2230790, 1705479, 656128, 4329217, 5378818, 131843, 131844, 5904133, 656134, 656135, 196608, 196609, 196610, 2294787, 2295812, 196613, 3344390, 196615, 5443840, 5443841, 1245442, 3344643, 2296068, 196869, 2295046, 196871, 197120, 197121, 721410, 1246723, 4394500, 1771013, 197126, 197127, 197376, 3870465, 1246978, 1771267, 2295556, 1771269, 1246982, 4394759];
    }
    if (frame < 40) {
        if (frame < 37) {
            if (frame < 35) {
                return [-1, 1, 2, 3, 3148804, 6296581, 6, 2623495, 2623744, 257, 2098434, 1048835, 524548, 261, 262, 1049863, 4197888, 6297089, 2624002, 1574403, 1574404, 1050117, 518, 524807, 768, 2099969, 2099970, 2624259, 1574660, 2099973, 525062, 2624263, 2164736, 2163713, 589826, 4788227, 1639428, 589829, 65542, 2689031, 4788480, 2689281, 3738882, 65795, 1639684, 1115397, 5312774, 1639687, 2689536, 590337, 66050, 3213827, 3739140, 3739141, 1115654, 4263431, 66304, 4787969, 1640194, 1640195, 3214084, 1640197, 66310, 1640199, 131072, 131073, 1179650, 1704963, 2229252, 131077, 4328454, 131079, 3804416, 4854017, 2754818, 131331, 5378308, 4854021, 655622, 1705223, 4854272, 1181185, 2230786, 655875, 131588, 1181189, 2230790, 2229767, 656128, 4329217, 4329218, 131843, 131844, 5904133, 656134, 131847, 196608, 196609, 196610, 2294787, 2820100, 196613, 2820102, 196615, 4919552, 5443841, 721154, 2820355, 2296068, 196869, 2295046, 196871, 197120, 197121, 1245698, 1246723, 4394500, 1771013, 197126, 197127, 197376, 3870465, 1771266, 1771267, 2295556, 1771269, 1246982, 3346183];
            }
            if (frame < 36) {
                return [-1, 1, 524290, 3, 2623492, 6296581, 6, 2623495, 2623744, 257, 2098434, 1048835, 524548, 261, 262, 1049863, 4197888, 6297089, 2099714, 1574403, 2098692, 1050117, 518, 524807, 768, 2624257, 1574658, 3148547, 1050372, 1574661, 525062, 3148551, 2163712, 2163713, 589826, 4788227, 1639428, 589829, 65542, 2689031, 4263168, 2164993, 3738882, 65795, 1639684, 590085, 5312774, 2163975, 2164224, 590337, 66050, 3739139, 3213828, 4263429, 1115654, 4263431, 66304, 4263681, 1640194, 2164483, 2689796, 1640197, 66310, 1640199, 131072, 131073, 655362, 1704963, 2229252, 131077, 4328454, 131079, 4328704, 4854017, 2754818, 131331, 5902596, 4854021, 655622, 2229511, 4854272, 1180161, 2230786, 655875, 131588, 1181189, 2229766, 2230791, 656128, 4854529, 3804930, 131843, 131844, 5904133, 656134, 131847, 196608, 196609, 196610, 2294787, 3344388, 196613, 2295814, 196615, 4394240, 4919553, 721154, 2295043, 2296068, 196869, 1770758, 196871, 197120, 197121, 1246722, 1245699, 4394500, 1771013, 197126, 197127, 197376, 3870465, 1771266, 1771267, 1771268, 1771269, 1246982, 2820871];
            }
            return [-1, 1, 524290, 3, 2098180, 6296581, 6, 3147783, 3148032, 257, 2099458, 1048835, 524548, 261, 262, 1049863, 4197888, 6297089, 2099714, 1574403, 2624004, 1049093, 518, 1049095, 768, 2624257, 1050370, 3148547, 1050372, 1574661, 525062, 3148551, 2163712, 2163713, 589826, 4788227, 1639428, 589829, 65542, 2689031, 4263168, 2164993, 3213570, 65795, 1639684, 65797, 5312774, 2163975, 1639936, 66049, 66050, 4263427, 2165252, 4263429, 1115654, 4263431, 66304, 3739393, 2164482, 2689795, 2689796, 1640197, 66310, 1640199, 131072, 131073, 655362, 1704963, 2230276, 131077, 3804166, 131079, 4854016, 4852993, 2754818, 131331, 5902596, 4854021, 655622, 2229511, 4328960, 655873, 2230786, 655875, 131588, 1181189, 2229766, 2755079, 656128, 4854529, 2755330, 131843, 131844, 5903109, 656134, 131847, 196608, 196609, 196610, 2294787, 3869700, 196613, 1770502, 196615, 3869952, 4394241, 721154, 1770755, 2296068, 196869, 1770758, 196871, 197120, 197121, 1246722, 721411, 4394500, 1771013, 197126, 197127, 197376, 3870465, 2295554, 1771267, 1771268, 1771269, 1246982, 2295559];
        }
        if (frame < 38) {
            return [-1, 1, 524290, 3, 1573892, 6296581, 6, 3673095, 2623744, 257, 2099458, 1048835, 524548, 261, 262, 1049863, 4197888, 5772801, 2099714, 1574403, 3148292, 1049093, 518, 1049095, 768, 3148545, 525058, 3673859, 1050372, 1574661, 525062, 2624263, 2163712, 1639425, 589826, 4262915, 1639428, 589829, 65542, 2689031, 4263168, 2164993, 3213570, 65795, 1639684, 65797, 5312774, 1639687, 1639936, 66049, 66050, 4263427, 2164228, 3739141, 1115654, 4263431, 66304, 3739393, 1640194, 2165507, 2689796, 1640197, 66310, 1640199, 131072, 131073, 655362, 1704963, 2754564, 131077, 4328454, 131079, 4854016, 4328705, 3279106, 131331, 5378308, 5378309, 655622, 2230535, 4328960, 1180161, 2230786, 655875, 131588, 1181189, 2229766, 3279367, 1181440, 4329217, 2231042, 131843, 131844, 5378821, 656134, 131847, 196608, 196609, 196610, 2294787, 3869700, 196613, 1770502, 196615, 3344640, 4394241, 721154, 1246467, 2295044, 196869, 1770758, 721159, 197120, 197121, 1246722, 721411, 4394500, 1771013, 197126, 197127, 197376, 3870465, 2820866, 2295555, 2295556, 1771269, 1246982, 2295559];
        }
        if (frame < 39) {
            return [-1, 1, 524290, 3, 1573892, 6296581, 6, 3673095, 2623744, 257, 2098434, 524547, 524548, 261, 262, 1049863, 4197888, 5772801, 2624002, 1574403, 3673604, 524805, 518, 1050119, 768, 3673857, 525058, 4198147, 1050372, 1574661, 525062, 2098951, 2163712, 1639425, 589826, 4262915, 1639428, 589829, 65542, 2689031, 3738880, 2164993, 3213570, 65795, 1639684, 65797, 5312774, 1115399, 2164224, 66049, 66050, 4263427, 2164228, 2689541, 1115654, 4263431, 66304, 3215105, 1640194, 2164483, 2165508, 1640197, 66310, 2164487, 131072, 131073, 655362, 1704963, 2754564, 131077, 4328454, 131079, 4328704, 4328705, 3279106, 131331, 5378308, 5378309, 655622, 2754823, 3804672, 1180161, 2230786, 655875, 131588, 1181189, 2229766, 3279367, 1181440, 4329217, 1705730, 131843, 131844, 5378821, 656134, 131847, 196608, 196609, 196610, 2294787, 3344388, 196613, 1770502, 196615, 2820352, 3869953, 721154, 1246467, 2295044, 196869, 1770758, 721159, 197120, 197121, 1771010, 721411, 4394500, 1771013, 197126, 197127, 197376, 3870465, 3345154, 2296579, 2296580, 1771269, 1246982, 2295559];
        }
        return [-1, 1, 524290, 3, 1573892, 5772293, 6, 4197383, 2623744, 257, 1574146, 524547, 524548, 261, 262, 1048839, 3673600, 5772801, 2624002, 1050115, 4197892, 524805, 518, 1050119, 768, 4198145, 770, 4722435, 1049348, 2098949, 774, 1574663, 2163712, 1639425, 65538, 3738627, 1115140, 589829, 65542, 2689031, 3738880, 2164993, 2689282, 65795, 1639684, 65797, 5312774, 590087, 2165248, 66049, 66050, 4787715, 1639940, 2165253, 1115654, 4263431, 66304, 3214081, 1640194, 1640195, 2165508, 1640197, 66310, 2164487, 131072, 131073, 655362, 1704963, 3278852, 131077, 4328454, 131079, 3804416, 4328705, 3804418, 131331, 5378308, 5378309, 655622, 3279111, 3279360, 1180161, 2230786, 655875, 131588, 1181189, 2229766, 3804679, 1705728, 3804929, 1181442, 131843, 131844, 4854533, 656134, 131847, 196608, 196609, 196610, 2294787, 2820100, 196613, 1770502, 196615, 2820352, 3869953, 721154, 1245443, 1770756, 196869, 1770758, 721159, 197120, 197121, 1771010, 721411, 3870212, 1771013, 197126, 197127, 197376, 3870465, 3870466, 2820867, 2820868, 1771269, 1246982, 2295559];
    }
    if (frame < 43) {
        if (frame < 41) {
            return [-1, 1, 524290, 3, 2098180, 5772293, 6, 4197383, 2099456, 257, 2099458, 524547, 524548, 261, 262, 1048839, 3673600, 5772801, 2099714, 1050115, 3673604, 524805, 518, 1050119, 768, 4198145, 770, 4723459, 2098948, 2099973, 774, 1574663, 2163712, 1639425, 65538, 3738627, 1639428, 589829, 65542, 2689031, 3738880, 2164993, 2689282, 65795, 1639684, 65797, 4788486, 1114375, 2689536, 66049, 66050, 4263427, 1639940, 2164229, 1115654, 4263431, 66304, 3214081, 1640194, 1640195, 2165508, 1640197, 66310, 2164487, 131072, 131073, 655362, 1704963, 3279876, 131077, 4328454, 131079, 3280128, 4328705, 4328706, 131331, 5378308, 5378309, 655622, 3279111, 2755072, 655873, 2755074, 655875, 131588, 1181189, 2229766, 3280391, 1181440, 3279617, 1705730, 131843, 131844, 4329221, 656134, 131847, 196608, 196609, 196610, 2294787, 2295812, 196613, 1246214, 196615, 2296064, 3869953, 721154, 1245443, 1770756, 196869, 1770758, 721159, 197120, 197121, 2295298, 721411, 3870212, 1771013, 197126, 197127, 197376, 3870465, 3870466, 2296579, 2296580, 1771269, 1246982, 2296583];
        }
        if (frame < 42) {
            return [-1, 1, 524290, 3, 2623492, 5772293, 6, 4722695, 2099456, 257, 2623746, 524547, 524548, 261, 262, 1048839, 3673600, 5772801, 2099714, 1050115, 3673604, 524805, 518, 1050119, 768, 4198145, 770, 4723459, 3148548, 2624261, 774, 2098951, 2164736, 1639425, 65538, 3213315, 1639428, 589829, 65542, 2689031, 3738880, 2164993, 3213570, 65795, 1639684, 65797, 4788486, 1115399, 2689536, 66049, 66050, 4263427, 1639940, 1639941, 1115654, 4263431, 66304, 3214081, 1115906, 1640195, 2164484, 1640197, 66310, 1640199, 131072, 131073, 131074, 1180675, 3804164, 131077, 3804166, 131079, 3279104, 4328705, 4328706, 131331, 5378308, 5378309, 655622, 3804423, 2230784, 655873, 2755074, 655875, 131588, 1181189, 2229766, 3279367, 1181440, 3279617, 1705730, 131843, 131844, 4329221, 656134, 131847, 196608, 196609, 196610, 2294787, 1770500, 196613, 1246214, 196615, 2295040, 3344641, 721154, 1245443, 1770756, 196869, 1770758, 721159, 197120, 197121, 2296322, 721411, 3870212, 1771013, 197126, 197127, 197376, 3346177, 3870466, 2295555, 1771268, 1771269, 1246982, 2820871];
        }
        return [-1, 1, 524290, 3, 2623492, 5772293, 6, 4722695, 2099456, 257, 3148034, 524547, 524548, 261, 262, 524551, 3673600, 5772801, 2098690, 1050115, 3673604, 524805, 518, 1050119, 768, 4198145, 770, 4723459, 4198148, 3148549, 774, 2099975, 2164736, 1639425, 65538, 3213315, 1639428, 589829, 65542, 2689031, 3214592, 2163969, 3213570, 65795, 1639684, 65797, 4788486, 1639687, 3213824, 66049, 66050, 3739139, 2164228, 1639941, 1114630, 4263431, 66304, 3214081, 1115906, 1640195, 2164484, 1640197, 66310, 1640199, 131072, 131073, 131074, 1179651, 3804164, 131077, 3804166, 131079, 2754816, 4328705, 4854018, 131331, 5902596, 5378309, 655622, 3804423, 2229760, 655873, 2755074, 655875, 131588, 1181189, 2229766, 3279367, 1181440, 2755329, 1705730, 131843, 131844, 3804933, 656134, 131847, 196608, 196609, 196610, 2294787, 1246212, 196613, 1246214, 196615, 1770752, 3344641, 721154, 1246467, 1770756, 196869, 1770758, 721159, 197120, 197121, 2820610, 721411, 3870212, 1771013, 197126, 197127, 197376, 3346177, 3345154, 1771267, 1771268, 1771269, 1246982, 2820871];
    }
    if (frame < 44) {
        return [-1, 1, 1048578, 3, 2623492, 5772293, 6, 4722695, 2099456, 257, 3148034, 1048835, 524548, 261, 262, 524551, 3673600, 5772801, 2098690, 1050115, 3148292, 524805, 518, 1050119, 768, 3673857, 770, 4723459, 3673860, 3148549, 774, 2098951, 2689024, 1639425, 65538, 2689027, 1639428, 589829, 65542, 2689031, 3213568, 2163969, 3213570, 65795, 1639684, 65797, 4788486, 1115399, 3213824, 66049, 66050, 3739139, 2164228, 1639941, 1114630, 4263431, 66304, 2689793, 1115906, 1640195, 2164484, 1640197, 66310, 1640199, 131072, 131073, 131074, 655363, 3804164, 131077, 3804166, 131079, 2230528, 4328705, 5378306, 131331, 5902596, 4854021, 131334, 3804423, 2229760, 655873, 2755074, 655875, 131588, 1181189, 2229766, 2755079, 1705728, 2755329, 2231042, 131843, 131844, 3280645, 656134, 131847, 196608, 196609, 196610, 2294787, 1246212, 720901, 1246214, 196615, 1770752, 3344641, 721154, 1246467, 1770756, 196869, 1770758, 721159, 197120, 197121, 2820610, 721411, 3870212, 1246725, 197126, 197127, 197376, 3346177, 3345154, 1771267, 1771268, 1771269, 1246982, 3345159];
    }
    if (frame < 45) {
        return [-1, 1, 1048578, 3, 2623492, 5772293, 6, 4722695, 2099456, 257, 3148034, 1048835, 1048836, 261, 262, 524551, 3673600, 5772801, 2098690, 1050115, 3148292, 524805, 518, 1050119, 768, 3673857, 770, 4723459, 3148548, 3148549, 774, 2098951, 2689024, 1639425, 65538, 2689027, 1639428, 589829, 65542, 2689031, 3213568, 2163969, 3213570, 65795, 1639684, 65797, 4788486, 590087, 3213824, 66049, 66050, 3213827, 2165252, 2164229, 590342, 4263431, 66304, 2689793, 1115906, 1115907, 2164484, 1115909, 66310, 1640199, 131072, 131073, 131074, 655363, 4328452, 131077, 3804166, 131079, 2229504, 4328705, 5378306, 131331, 5902596, 4328709, 131334, 3804423, 2229760, 655873, 3279362, 655875, 131588, 1181189, 2229766, 2230791, 1705728, 2755329, 2755330, 131843, 131844, 3279621, 656134, 131847, 196608, 196609, 196610, 2294787, 1246212, 720901, 1246214, 196615, 1770752, 2820353, 721154, 1246467, 1770756, 196869, 1770758, 721159, 197120, 197121, 2820610, 721411, 3870212, 1246725, 197126, 197127, 197376, 3346177, 2820866, 2295555, 1771268, 1771269, 1246982, 3345159];
    }
    return [-1, 1, 1049602, 3, 2623492, 5772293, 6, 4722695, 2099456, 257, 3149058, 1048835, 1048836, 261, 262, 524551, 3673600, 5772801, 2098690, 1050115, 2624004, 524805, 518, 1050119, 768, 3148545, 770, 4198147, 2624260, 3149573, 774, 1574663, 2689024, 1639425, 65538, 2164739, 1639428, 589829, 65542, 2689031, 3213568, 2163969, 3213570, 65795, 1639684, 65797, 4788486, 65799, 3213824, 66049, 66050, 2689539, 2689540, 2164229, 590342, 4263431, 66304, 2689793, 1640194, 1115907, 2164484, 1115909, 66310, 1640199, 131072, 131073, 131074, 655363, 4328452, 131077, 3804166, 131079, 1705216, 3804417, 5902594, 131331, 5902596, 4328709, 131334, 3804423, 1705472, 655873, 3279362, 655875, 131588, 1181189, 2229766, 2229767, 2230016, 2231041, 3279618, 131843, 131844, 3279621, 656134, 131847, 196608, 196609, 196610, 2294787, 1246212, 720901, 1246214, 196615, 1246464, 2820353, 721154, 1245443, 1246468, 196869, 1770758, 721159, 197120, 197121, 3344898, 721411, 3870212, 1246725, 197126, 197127, 197376, 3346177, 2296578, 2295555, 2295556, 1771269, 1246982, 3346183];
}

(:extendedCode)
function ray9(frame as Number) as Array<Number> {
    if (frame < 23) {
        if (frame < 11) {
            if (frame < 5) {
                if (frame < 2) {
                    if (frame < 1) {
                        return [-1, 1, 1049602, 3673091, 4197380, 5772293, 2098182, 1573895, 3673344, 257, 2623746, 4197635, 260, 5772549, 2099462, 1574151, 5247488, 513, 1574402, 524803, 516, 2624005, 4723206, 1574407, 2098944, 6821633, 2099970, 1050371, 3673860, 773, 1574662, 2098951, 1115136, 5312513, 4262914, 2163715, 5312516, 2163717, 2689030, 1114119, 1639680, 4788481, 65794, 590083, 4263172, 7411981, 6362374, 65799, 2164224, 2164225, 2689538, 3739139, 2165252, 66053, 2165254, 2165255, 2165504, 66305, 66306, 6362883, 2689796, 66309, 4788998, 1640199, 5378048, 131073, 131074, 131075, 4853764, 131077, 131078, 5378055, 131328, 131329, 1179906, 2754819, 2230532, 1705221, 1705222, 131335, 2755072, 2229761, 131586, 2755075, 131588, 3279365, 1181190, 2755079, 2231040, 131841, 131842, 5904131, 2755332, 131845, 131846, 1705735, 720896, 196609, 5968898, 1770499, 6493188, 1246213, 1246214, 196615, 1770752, 196865, 196866, 721155, 4919556, 3869957, 196870, 3869959, 4394496, 5968385, 4919810, 5968387, 2296324, 3344901, 4394502, 1771015, 2296576, 1771265, 2296578, 197379, 2820868, 197381, 7018246, 3870471];
                    }
                    return [-1, 1, 1048578, 3673091, 3147780, 6296581, 2098182, 1573895, 3673344, 257, 2623746, 5247235, 260, 5247237, 2099462, 1574151, 5771776, 513, 1574402, 524803, 516, 2098693, 4197894, 2099719, 1574656, 6821633, 3148546, 1574659, 4198148, 773, 2099974, 2098951, 1115136, 4788225, 4788226, 2164739, 4788228, 1639429, 2164742, 589831, 1639680, 4263169, 65794, 590083, 4788484, 7411981, 6362374, 65799, 2164224, 1639937, 2164226, 3213827, 2164228, 66053, 2689542, 2689543, 2689792, 66305, 66306, 6362883, 2165508, 66309, 4263686, 1640199, 4853760, 131073, 131074, 131075, 4852740, 131077, 131078, 5903367, 131328, 131329, 1180930, 2754819, 2754820, 1705221, 2754822, 131335, 2755072, 1705473, 131586, 2230787, 131588, 4328965, 1181190, 2230791, 2230016, 131841, 131842, 5904131, 3279620, 131845, 131846, 1705735, 1246208, 196609, 5968898, 2294787, 6493188, 1245189, 1770502, 196615, 2820352, 196865, 196866, 721155, 4919556, 3869957, 196870, 4394247, 5444096, 5444097, 5444098, 5969411, 2296324, 2820613, 3870214, 1771015, 3345152, 1771265, 2820866, 197379, 2296580, 197381, 7019278, 3870471];
                }
                if (frame < 3) {
                    return [-1, 1, 524290, 3673091, 2099204, 6820869, 2098182, 1573895, 4197632, 257, 2623746, 6296835, 260, 4197637, 2099462, 1574151, 6297088, 513, 1574402, 524803, 516, 1050117, 3673606, 3148295, 1050368, 6821641, 4198146, 1574659, 4198148, 773, 2624262, 2099975, 1639424, 4262913, 5312514, 2689027, 4787204, 1639429, 2163718, 589831, 1639680, 3738881, 65794, 590083, 5312772, 7411981, 6362374, 65799, 1639936, 1639937, 1639938, 2165251, 1639940, 66053, 3213830, 2689543, 3214080, 66305, 66306, 6887171, 2165508, 66309, 3739398, 1640199, 3804160, 131073, 131074, 131075, 4328452, 655365, 131078, 6427655, 131328, 131329, 1705218, 2230531, 2754820, 1705221, 3279110, 131335, 3279360, 1705473, 131586, 1705475, 131588, 4854277, 1181190, 2229767, 1705728, 131841, 131842, 6428419, 4329220, 131845, 131846, 1705735, 1770496, 196609, 6493186, 2294787, 7017484, 720901, 2820102, 196615, 3869952, 196865, 196866, 721155, 4919556, 4394245, 196870, 4919559, 5969408, 5444097, 5969410, 5969411, 2296324, 2296325, 2820614, 1771015, 3870464, 1771265, 3346178, 197379, 2295556, 197381, 7543566, 4394759];
                }
                if (frame < 4) {
                    return [-1, 1, 524290, 3147779, 1573892, 6820877, 2098182, 1573895, 4197632, 257, 2623746, 7346443, 260, 3673349, 2099462, 1574151, 6821376, 513, 1574402, 524803, 516, 524805, 2624006, 3673607, 525056, 6822665, 4723458, 2098947, 4198148, 773, 3673862, 2624263, 2163712, 3738625, 5836802, 2689027, 4262916, 1115141, 1639430, 589831, 1115392, 3213569, 65794, 590083, 5838084, 7411981, 6362374, 65799, 1639936, 1639937, 1639938, 1639939, 1639940, 66053, 3739142, 3213831, 3739392, 66305, 66306, 6888203, 2165508, 66309, 3214086, 1115911, 2754560, 131073, 131074, 131075, 3804164, 655365, 131078, 6951951, 131328, 131329, 1705218, 2229507, 3279108, 1705221, 4328710, 131335, 3280384, 1705473, 131586, 1705475, 131588, 5378565, 1705478, 1705479, 1705728, 131841, 131842, 6428419, 4854532, 131845, 131846, 1705735, 2294784, 196609, 6493186, 2295811, 7542796, 720901, 3344390, 196615, 4919552, 196865, 196866, 721155, 4919556, 4919557, 196870, 5443847, 6493696, 4919809, 6493698, 6493699, 2296324, 1771013, 1771014, 2295303, 4394752, 1246977, 4394754, 197379, 1771268, 197381, 7543566, 4394759];
                }
                return [-1, 1, 524290, 2623491, 2098180, 6821901, 1573894, 2623495, 4197632, 257, 3148034, 6822155, 260, 2623749, 2099462, 2623751, 5771776, 513, 1574402, 524803, 516, 524805, 2099718, 3148295, 1050368, 5773057, 4198146, 3149571, 4723460, 773, 3148550, 3673863, 1639424, 3213313, 5837826, 3738627, 3738628, 1639429, 1639430, 1639431, 2163968, 2689281, 65794, 1115395, 5837060, 6362373, 5312774, 65799, 1639936, 2164225, 2164226, 1639939, 2164228, 66053, 4788742, 3213831, 3214080, 66305, 66306, 6887171, 2164484, 66309, 2689798, 2164487, 2754560, 131073, 131074, 131075, 3278852, 655365, 131078, 5903367, 131328, 131329, 1180930, 2230531, 2754820, 1705221, 4328710, 131335, 4328960, 2229761, 131586, 1705475, 131588, 5903877, 1181190, 1705479, 2230016, 656129, 131842, 5378819, 4854532, 131845, 131846, 2755335, 1770496, 196609, 7018506, 3345411, 7017476, 720901, 2820102, 196615, 4394240, 196865, 196866, 721155, 3869956, 5443845, 196870, 4394247, 5444096, 3870209, 6493698, 5444099, 2820612, 2295301, 1771014, 3344903, 3870464, 1771265, 4394754, 197379, 2295556, 197381, 7543566, 3870471];
            }
            if (frame < 8) {
                if (frame < 6) {
                    return [-1, 1, 524290, 2098179, 2623492, 7346189, 1049606, 3673095, 4197632, 257, 3673346, 6296835, 260, 1574149, 2099462, 3673351, 4723200, 513, 1574402, 1050115, 516, 524805, 1574406, 2099719, 1050368, 5247745, 3673858, 4723459, 5247748, 773, 2099974, 4723463, 1115136, 2689025, 6362114, 4788227, 3213316, 2163717, 2163718, 2689031, 2689280, 2689281, 65794, 1115395, 5312772, 5312773, 4788486, 65799, 1639936, 2165249, 2689538, 1639939, 2689540, 66053, 5313030, 3739143, 2689792, 66305, 66306, 6362883, 1640196, 66309, 2164486, 2689799, 2230272, 131073, 131074, 131075, 2229252, 655365, 131078, 4853767, 131328, 131329, 1179906, 2230531, 2230532, 1705221, 4854022, 655623, 5378560, 2230785, 131586, 2230787, 131588, 6428165, 1181190, 2230791, 2755328, 656129, 131842, 3804931, 5378820, 131845, 131846, 3280647, 1246208, 196609, 7542794, 4919299, 6493188, 1246213, 1770502, 196615, 4394240, 196865, 196866, 721155, 2820356, 6493445, 196870, 3345671, 4394496, 3344897, 5968386, 4394499, 3345924, 2296325, 1246726, 4394503, 2820864, 2295553, 4920066, 197379, 2820868, 197381, 7018254, 2820871];
                }
                if (frame < 7) {
                    return [-1, 1, 524290, 1573891, 2623492, 7346189, 1048582, 4197383, 3673344, 257, 4197634, 5772547, 260, 1048837, 2099462, 4722951, 3673600, 513, 1574402, 1050115, 516, 524805, 1050118, 1574407, 1574656, 4198145, 3148546, 5773059, 5773060, 773, 1574662, 6297351, 1114112, 1639425, 6886402, 5837827, 2689028, 2689029, 2164742, 4262919, 3738880, 2163969, 65794, 1639683, 4788484, 4263173, 3738886, 65799, 2164224, 2689537, 3739138, 1639939, 3213828, 66053, 6362630, 4263431, 2165504, 66305, 66306, 6362883, 1640196, 66309, 1640198, 3214087, 2229248, 131073, 131074, 131075, 1180676, 1179653, 131078, 4328455, 131328, 131329, 655618, 2230531, 1705220, 2229509, 5378310, 655623, 6428160, 2755073, 655874, 2755075, 131588, 6952461, 1181190, 2755079, 3279616, 656129, 131842, 2755331, 5378820, 131845, 131846, 4329223, 720896, 196609, 8068106, 5967875, 5967876, 1246213, 1246214, 196615, 4394240, 196865, 196866, 721155, 1770756, 7018765, 196870, 2296071, 3344896, 2295297, 5444098, 3344899, 3870212, 2820613, 1245702, 5444103, 2296576, 2296577, 5444354, 197379, 2820868, 197381, 7018246, 2296583];
                }
                return [-1, 1, 2, 2098179, 2623492, 6820877, 1049606, 4197383, 3673344, 257, 4197634, 5772547, 260, 524549, 2099462, 4722951, 2624000, 513, 1050114, 1574403, 516, 524805, 2624006, 2098695, 1050368, 3673857, 2624258, 5247747, 5772036, 773, 2098950, 6297351, 1639424, 2164737, 6362114, 5837827, 2689028, 2163717, 3214342, 3213319, 4263168, 2163969, 65794, 1639683, 3738884, 3738885, 3738886, 65799, 2164224, 2689537, 3739138, 2689539, 3739140, 66053, 5838342, 4263431, 2164480, 66305, 66306, 5837571, 2164484, 66309, 2165510, 3739399, 2229248, 131073, 131074, 131075, 2229252, 1704965, 131078, 3804167, 131328, 131329, 655618, 2230531, 1705220, 2230533, 3804422, 655623, 6428160, 2230785, 1180162, 3279363, 131588, 6428165, 1705478, 2755079, 3804928, 1180417, 131842, 2755331, 5378820, 131845, 656134, 3804935, 1245184, 196609, 7542794, 5443587, 5443588, 1246213, 1770502, 196615, 3344640, 196865, 196866, 721155, 2295044, 7018765, 196870, 2295047, 2820608, 2295297, 4919810, 2296323, 4394500, 2296325, 721414, 4394503, 2295552, 2820865, 4394754, 197379, 3870468, 197381, 6493958, 2296583];
            }
            if (frame < 9) {
                return [-1, 1, 2, 2623491, 2623492, 6296581, 1573894, 4197383, 3673344, 257, 4197634, 5772547, 260, 524549, 2099462, 4722951, 2099712, 513, 1050114, 1574403, 516, 524805, 3673606, 2624007, 1050368, 3149569, 2098946, 4198147, 5247748, 773, 2099974, 5773063, 2163712, 2689025, 6362114, 5837827, 2689028, 1639429, 4262918, 2164743, 4788480, 2164993, 65794, 1639683, 3213572, 3738885, 3738886, 65799, 2165248, 3213825, 3739138, 3739139, 4263428, 590341, 5313030, 3739143, 1640192, 66305, 66306, 5313283, 2165508, 66309, 3214086, 4263687, 2229248, 131073, 131074, 655363, 2754564, 2230277, 131078, 3278855, 131328, 131329, 655618, 2230531, 1705220, 2754821, 2754822, 655623, 6428160, 2229761, 1705474, 3279363, 131588, 5903877, 1705478, 2755079, 4329216, 1705729, 131842, 2231043, 4854532, 131845, 656134, 3279623, 1246208, 196609, 7018506, 4393987, 4919300, 1245189, 2294790, 196615, 2820352, 196865, 196866, 721155, 2296068, 7017741, 196870, 1770759, 2820608, 2296321, 3870210, 1771011, 4394500, 2296325, 721414, 3344903, 1771264, 3345153, 3346178, 197379, 4394756, 197381, 6493958, 2296583];
            }
            if (frame < 10) {
                return [-1, 1, 2, 3147779, 2623492, 5772293, 1573894, 4197383, 3673344, 257, 4197634, 5772547, 260, 524549, 2098438, 4722951, 1574400, 513, 1049090, 2098691, 516, 524805, 4723206, 3673607, 525056, 3148545, 1050370, 3673859, 5247748, 773, 2624262, 5773063, 2689024, 3213313, 5837826, 5837827, 2689028, 1115141, 5312518, 1639431, 5312768, 2164993, 65794, 1115395, 2689284, 3213573, 3738886, 65799, 2165248, 3739137, 3739138, 4263427, 4788740, 590341, 4263430, 3739143, 1640192, 66305, 66306, 4263683, 2689796, 66309, 3739398, 4263687, 2230272, 131073, 131074, 655363, 3279876, 2754565, 131078, 2754567, 131328, 131329, 655618, 2754819, 1705220, 2754821, 1705222, 1179911, 6428160, 1705473, 2229762, 3804675, 131588, 5378565, 1705478, 2755079, 4329216, 1705729, 131842, 2230019, 4854532, 131845, 656134, 2231047, 1770496, 196609, 6493186, 3869699, 4393988, 720901, 2820102, 196615, 1770752, 196865, 196866, 721155, 2296068, 7017741, 196870, 1770759, 2295296, 2296321, 3344898, 1246723, 4919812, 2296325, 721414, 2295303, 1771264, 3870465, 2820866, 197379, 4920068, 197381, 6493958, 2296583];
            }
            return [-1, 1, 2, 3147779, 3147780, 5246981, 1573894, 3147783, 3673344, 257, 4197634, 5771523, 260, 524549, 2099462, 4197639, 1574400, 513, 524802, 2098691, 516, 524805, 4722182, 2624007, 525056, 2624257, 1050370, 2624259, 5772036, 773, 2624262, 5247751, 2163712, 3738625, 5312514, 5312515, 2689028, 1639429, 5312518, 2163719, 4788480, 2689281, 65794, 1115395, 2164996, 3213573, 3738886, 65799, 2165248, 3739137, 3213826, 3739139, 4787716, 1115653, 3739142, 3739143, 2165504, 66305, 66306, 4263683, 2689796, 66309, 4263686, 3739399, 3278848, 131073, 131074, 1179651, 3279876, 2754565, 131078, 2754567, 131328, 131329, 655618, 2754819, 1705220, 2754821, 2229510, 1180935, 6428160, 1705473, 2755074, 4328963, 131588, 4328965, 1705478, 2755079, 5378816, 2230017, 131842, 2231043, 3804932, 656133, 656134, 2231047, 1246208, 196609, 6493186, 3344387, 3869700, 720901, 2295814, 196615, 1770752, 196865, 196866, 721155, 3344644, 7017741, 196870, 2820359, 2296320, 2820609, 2820610, 1246723, 4919812, 2820613, 721414, 2295303, 2820864, 3870465, 2296578, 197379, 5444356, 197381, 6493958, 2296583];
        }
        if (frame < 17) {
            if (frame < 14) {
                if (frame < 12) {
                    return [-1, 1, 2, 3148803, 3673092, 5246981, 1573894, 2098183, 3673344, 257, 4197634, 5247235, 260, 524549, 2099462, 3148039, 1574400, 513, 524802, 2099715, 516, 517, 4197894, 2099719, 525056, 2624257, 1049346, 2098947, 5772036, 773, 2624262, 4723463, 1115136, 4788225, 4788226, 4788227, 2164740, 2163717, 5312518, 2689031, 4263168, 3213569, 65794, 1115395, 2164996, 2689285, 3738886, 65799, 2689536, 3739137, 2164226, 2689539, 4263428, 1639941, 2689542, 4263431, 3214080, 66305, 66306, 3739395, 2165508, 66309, 4787974, 3215111, 3804160, 655361, 655362, 1180675, 3804164, 2754565, 655366, 2229255, 131328, 131329, 655618, 2754819, 1705220, 2754821, 2230534, 1180935, 6428160, 1705473, 3804674, 4854275, 131588, 3804677, 1181190, 2755079, 5903104, 2230017, 131842, 2231043, 3279620, 656133, 656134, 2231047, 720896, 196609, 6493186, 2820099, 2820100, 1245189, 2295814, 196615, 2295040, 196865, 196866, 721155, 3869956, 7017741, 196870, 3869959, 2820608, 3870209, 1771010, 721411, 5444100, 3344901, 721414, 2295303, 3345152, 4394753, 2295554, 197379, 5968644, 197381, 5969670, 2296583];
                }
                if (frame < 13) {
                    return [-1, 1, 2, 3673091, 4197380, 4722693, 1573894, 1048583, 3673344, 257, 4197634, 5247235, 260, 524549, 2099462, 2099463, 2098688, 513, 524802, 2099715, 516, 517, 4197894, 1574407, 525056, 2098945, 525058, 1574659, 5773060, 773, 2099974, 3673863, 589824, 5312513, 3738626, 4262915, 2164740, 2164741, 5312518, 3213319, 3214592, 3213569, 65794, 1115395, 2163972, 2164997, 3738886, 65799, 2689536, 3739137, 1115650, 2164227, 4263428, 1639941, 2164230, 4263431, 3739392, 66305, 66306, 3214083, 2164484, 66309, 4788998, 2689799, 4853760, 655361, 655362, 1704963, 3804164, 2754565, 655366, 1704967, 131328, 655617, 1179906, 2754819, 1705220, 2754821, 2754822, 1180935, 6428160, 2229761, 4854274, 5378563, 131588, 2755077, 1180166, 2755079, 6428416, 2230017, 131842, 2755331, 2231044, 656133, 656134, 2231047, 196608, 196609, 7017474, 2295811, 2295812, 1246213, 2294790, 196615, 2296064, 196865, 196866, 721155, 4919556, 7017741, 196870, 4919559, 2820608, 4394497, 1245698, 721411, 5444100, 3870213, 721414, 2295303, 4394752, 4920065, 1771266, 197379, 5969668, 197381, 5969670, 2296583];
                }
                return [-1, 1, 2, 4197379, 3673092, 4197381, 1573894, 1049607, 3149056, 257, 4197634, 4722947, 260, 524549, 2099462, 2099463, 2624000, 513, 514, 2098691, 516, 517, 3148294, 2098695, 1049344, 2099969, 525058, 2624259, 5773060, 773, 2099974, 3148551, 1115136, 5312513, 3213314, 3738627, 2689028, 2163717, 4262918, 2689031, 2689280, 3738881, 590082, 1115395, 3213572, 2163973, 3213574, 65799, 2689536, 4263425, 2164226, 1639939, 3213828, 2164229, 2164230, 3739143, 2689792, 66305, 66306, 3214083, 2164484, 66309, 3739398, 2689799, 3804160, 1179649, 1180674, 2229251, 2754564, 3278853, 655366, 2230279, 131328, 655617, 1179906, 2754819, 1180932, 2754821, 3804422, 1180935, 5378560, 2229761, 3804674, 5378563, 131588, 2755077, 1180166, 3280391, 5904128, 2755329, 131842, 3279619, 2230020, 1180421, 656134, 2230023, 196608, 196609, 7017474, 3344387, 1770500, 720901, 1770502, 196615, 2820352, 196865, 196866, 721155, 4394244, 6493445, 196870, 3869959, 3870208, 4919809, 1246722, 721411, 5969412, 4394501, 721414, 2820615, 3345152, 5444353, 2820866, 197379, 5444356, 197381, 5444358, 2295559];
            }
            if (frame < 15) {
                return [-1, 1, 2, 4722691, 3147780, 3673093, 1573894, 1573895, 3148032, 524545, 4722946, 4197635, 260, 261, 2098438, 2099463, 3673600, 513, 514, 2098691, 516, 517, 2099718, 2099719, 1049344, 2624257, 525058, 3673859, 5773060, 773, 2099974, 2099975, 1639424, 4788225, 2689026, 2689027, 2689028, 1639429, 3213318, 2163719, 2164992, 4263169, 590082, 1115395, 3738884, 1639685, 2689286, 65799, 2689536, 4788737, 3213826, 1639939, 2164228, 2165253, 2165254, 3214855, 2164480, 66305, 66306, 2689795, 2165508, 66309, 2689798, 2164487, 2230272, 1180673, 1704962, 2754563, 2229252, 3804165, 1180678, 2754567, 131328, 1179905, 1179906, 2754819, 1180932, 3279109, 4328710, 1180935, 4854272, 2230785, 2755074, 4854275, 131588, 2229765, 1180166, 4328967, 5903104, 3279617, 131842, 4329219, 1705732, 1181445, 656134, 2230023, 196608, 196609, 7017474, 4393987, 1770500, 720901, 1770502, 196615, 2820352, 196865, 196866, 721155, 3869956, 5968133, 196870, 3344647, 4919808, 5444097, 1246722, 721411, 6493700, 4918789, 721414, 3344903, 2820864, 5444353, 3345154, 197379, 4920068, 197381, 4920070, 1771271];
            }
            if (frame < 16) {
                return [-1, 1, 2, 5246979, 2099204, 2623493, 1573894, 2099207, 3148032, 524545, 4722946, 4197635, 260, 261, 2098438, 2623751, 4723200, 513, 514, 2098691, 516, 517, 1574406, 2624007, 1049344, 2624257, 525058, 4723459, 5773060, 773, 2099974, 1574663, 1639424, 4262913, 2163714, 2164739, 2689028, 1639429, 2163718, 1639431, 1639680, 4788481, 1115394, 1115395, 4788484, 1115397, 2164998, 65799, 2689536, 5313025, 3739138, 1639939, 1115652, 2165253, 2165254, 3213831, 1115904, 66305, 66306, 2165507, 2689796, 66309, 1640198, 1640199, 1180672, 1704961, 1704962, 3278851, 1180676, 4328453, 1180678, 3278855, 131328, 1180929, 1179906, 2754819, 1180932, 3279109, 4854022, 1180935, 3804672, 2230785, 1705474, 4854275, 655876, 1705477, 1180166, 4854279, 5378816, 3804929, 131842, 4854531, 1181444, 1181445, 656134, 1705735, 720896, 196609, 7017482, 5443587, 1246212, 720901, 1770502, 196615, 3344640, 196865, 721154, 721155, 3345668, 5443845, 196870, 2820359, 5968384, 5968385, 1771010, 721411, 7019020, 4919813, 197126, 3870215, 1771264, 5968641, 4394754, 197379, 4394756, 197381, 4919046, 1771271];
            }
            return [-1, 1, 2, 5771267, 2098180, 2623493, 1573894, 2099207, 3148032, 1049857, 4722946, 3673347, 260, 261, 2098438, 3148039, 3673600, 513, 514, 2098691, 516, 517, 2624006, 2624007, 1049344, 3673857, 770, 4198147, 5773060, 773, 2098950, 2098951, 1639424, 3214337, 2163714, 2164739, 3213316, 1115141, 2164742, 2164743, 2689280, 4788481, 1115394, 1115395, 4788484, 1639685, 2164998, 65799, 3213824, 5837313, 3213826, 2164227, 1115652, 2689541, 3213830, 2689543, 2164480, 66305, 66306, 2689795, 2165508, 66309, 2164486, 2165511, 1180672, 1704961, 2229250, 3278851, 2229252, 3804165, 1704966, 3804167, 131328, 1180929, 1179906, 2754819, 1179908, 3279109, 3804422, 1180935, 3280384, 2230785, 2229762, 3804675, 655876, 2230789, 655878, 4854279, 4854528, 4329217, 131842, 4854531, 1180420, 1181445, 656134, 2230023, 196608, 196609, 6493186, 4393987, 1246212, 720901, 1770502, 196615, 2296064, 196865, 721154, 721155, 2820356, 4394245, 196870, 2296071, 4394496, 4919809, 2296322, 721411, 7017988, 4394501, 197126, 2820615, 2295552, 5968641, 3870466, 197379, 3870468, 197381, 4394758, 1771271];
        }
        if (frame < 20) {
            if (frame < 18) {
                return [-1, 1, 2, 5772291, 1573892, 2623493, 1573894, 2099207, 3148032, 1574145, 4722946, 3148035, 260, 261, 2098438, 4197639, 2624000, 513, 514, 2099715, 524804, 517, 3673606, 2624007, 1049344, 4198145, 770, 3673859, 5773060, 773, 2098950, 2624263, 1639424, 2689025, 1639426, 2164739, 3738628, 1115141, 2164742, 3213319, 3214592, 5312769, 1639682, 1115395, 4788484, 2163973, 2164998, 65799, 3213824, 5838337, 2689538, 2689539, 1115652, 2689541, 4263430, 2689543, 3214080, 66305, 66306, 3214083, 2165508, 66309, 2689798, 3214087, 1180672, 1704961, 2230274, 3804163, 3278852, 2754565, 2230278, 4328455, 131328, 1180929, 655618, 2230531, 1179908, 3279109, 2754822, 1180935, 2755072, 2230785, 2755074, 3279363, 655876, 3279365, 655878, 5378567, 4329216, 4854529, 131842, 4854531, 656132, 1705733, 656134, 2230023, 196608, 196609, 6493186, 3869699, 1246212, 720901, 1770502, 196615, 1770752, 196865, 1245442, 721155, 2296068, 3869957, 721158, 2295047, 3344896, 3870209, 3344898, 721411, 6493700, 3870213, 197126, 2295303, 2296576, 5444353, 3870466, 721667, 2820868, 197381, 4394758, 1771271];
            }
            if (frame < 19) {
                return [-1, 1, 2, 6296579, 1048580, 2623493, 1573894, 2099207, 3148032, 1574145, 4722946, 2623747, 260, 261, 2098438, 4722951, 2098688, 513, 514, 2099715, 524804, 517, 4723206, 2624007, 1049344, 4723457, 770, 3673859, 5773060, 773, 1574662, 3673863, 1639424, 1639425, 1639426, 2164739, 3738628, 1115141, 2164742, 4262919, 4263168, 5312769, 1639682, 1115395, 4788484, 2689285, 2164998, 65799, 3739136, 6362625, 2165250, 2689539, 1115652, 2689541, 5313030, 2689543, 3739392, 66305, 66306, 3214083, 2164484, 590597, 2689798, 4263687, 1180672, 1704961, 2754562, 3804163, 3804164, 2229253, 2754566, 4853767, 131328, 1180929, 655618, 2230531, 1179908, 3279109, 1705222, 1180935, 2230784, 2230785, 3279362, 2230787, 655876, 3804677, 655878, 5378567, 3280640, 5378817, 131842, 4854531, 656132, 1705733, 656134, 2230023, 196608, 196609, 5968898, 2820099, 1245188, 196613, 1770502, 196615, 1246464, 721153, 1246466, 721155, 1770756, 3344645, 721158, 1770759, 1771008, 2820609, 3870210, 197123, 5969412, 3345925, 197126, 1246727, 2820864, 5444353, 3870466, 721667, 2295556, 197381, 3870470, 1771271];
            }
            return [-1, 1, 2, 6296579, 1573892, 2099205, 1573894, 1573895, 3148032, 1574145, 4722946, 2099459, 260, 261, 1574150, 3673351, 1574400, 513, 514, 2099715, 524804, 517, 3673606, 2624007, 525056, 5247745, 770, 2624259, 5772036, 773, 2098950, 4198151, 1639424, 2163713, 2163714, 2689027, 4262916, 1115141, 3213318, 3213319, 4263168, 4788481, 2163970, 1114371, 3738884, 2689285, 2164998, 65799, 3739136, 6362625, 2165250, 2165251, 1639940, 3213829, 4788742, 2165255, 2689792, 66305, 66306, 3739395, 2165508, 590597, 3214086, 3214087, 1704960, 2229249, 2754562, 3278851, 2754564, 2754565, 3278854, 4853767, 131328, 2229505, 655618, 2230531, 655620, 3279109, 2230534, 1180935, 2230784, 2230785, 3280386, 1705475, 655876, 4328965, 655878, 5378567, 3279616, 4854529, 131842, 4329219, 656132, 1705733, 656134, 1705735, 196608, 196609, 5967874, 2820099, 1245188, 196613, 2294790, 196615, 1246464, 721153, 1770754, 721155, 2820356, 3344645, 721158, 2296071, 1771008, 2296321, 3870210, 197123, 5444100, 2820613, 197126, 2295303, 2820864, 4920065, 2820866, 721667, 2295556, 197381, 3870470, 1246983];
        }
        if (frame < 21) {
            return [-1, 1, 2, 5772291, 2098180, 2099205, 1573894, 1049607, 2623744, 1574145, 4722946, 2098435, 260, 261, 1574150, 2623751, 1050112, 513, 514, 2099715, 524804, 517, 2624006, 2098695, 525056, 5247745, 770, 2098947, 5247748, 773, 2624262, 4723463, 1115136, 2689025, 2164738, 3213315, 4788228, 1114117, 4262918, 2163719, 3738880, 4263169, 2164994, 1114371, 2689284, 2689285, 2163974, 65799, 3739136, 6362625, 2165250, 1639939, 1639940, 3213829, 3739142, 2165255, 2164480, 66305, 66306, 3739395, 2165508, 590597, 3739398, 2689799, 1704960, 2754561, 3278850, 2754563, 1704964, 2754565, 3278854, 4328455, 131328, 2754817, 655618, 2230531, 655620, 3279109, 3279110, 1705223, 2229760, 2229761, 3804674, 1705475, 1180164, 4854277, 655878, 5378567, 2755328, 3804929, 131842, 3279619, 656132, 1705733, 656134, 1705735, 196608, 196609, 5967874, 2820099, 1246212, 196613, 2294790, 196615, 1246464, 721153, 1770754, 721155, 3345668, 2820357, 1245446, 2820359, 1771008, 2295297, 3870210, 197123, 4919812, 2296325, 197126, 2820615, 2820864, 4394753, 2295554, 1245955, 2296580, 197381, 3870470, 1246983];
        }
        if (frame < 22) {
            return [-1, 1, 2, 5772291, 2623492, 2099205, 1049606, 524295, 2623744, 1049857, 5247234, 1574147, 260, 261, 1574150, 1574151, 524800, 513, 514, 2099715, 1049092, 517, 2098694, 1574407, 525056, 5772033, 770, 1574659, 5247748, 773, 2624262, 5247751, 1114112, 3213313, 2689026, 3738627, 4788228, 589829, 5312518, 589831, 3738880, 3738881, 2689282, 1114371, 1639684, 3213573, 2163974, 65799, 4263424, 6362625, 2165250, 1115651, 2165252, 3739141, 3213830, 2164231, 1115904, 66305, 66306, 4263683, 2689796, 590597, 4263686, 1640199, 1704960, 2754561, 3278850, 1704963, 1179652, 3278853, 3278854, 4328455, 131328, 3804417, 655618, 2754819, 655620, 3279109, 4328710, 1705223, 2229760, 1705473, 3804674, 1181187, 1180164, 5378565, 655878, 5378567, 2230016, 3279617, 131842, 2231043, 656132, 1705733, 131846, 1705735, 196608, 196609, 5443586, 2820099, 1246212, 196613, 2295814, 196615, 1246464, 721153, 2295042, 721155, 4394244, 2296069, 1246470, 3345671, 1771008, 1771009, 3870210, 197123, 4394500, 1771013, 197126, 3870215, 2820864, 3870465, 1246978, 1246979, 2296580, 197381, 3346182, 1246983];
        }
        return [-1, 1, 2, 5246979, 2623492, 2099205, 1049606, 524295, 2623744, 1574145, 5247234, 1574147, 260, 261, 1574150, 2098439, 1050112, 513, 514, 2099715, 1050116, 517, 2098694, 1574407, 525056, 5247745, 770, 2624259, 5247748, 525061, 2099974, 4198151, 589824, 3738625, 3213314, 4262915, 5312516, 589829, 4262918, 2163719, 3213568, 3213569, 2689282, 1114371, 1639684, 3738885, 2163974, 65799, 4263424, 6362625, 2689538, 1115651, 1639940, 3739141, 2165254, 2164231, 2164480, 66305, 66306, 4788995, 2165508, 1114885, 3214086, 1640199, 1180672, 2754561, 3804162, 2754563, 1704964, 3278853, 2754566, 3278855, 131328, 3279105, 655618, 2754819, 655620, 3279109, 3804422, 1180935, 2755072, 2229761, 3279362, 1705475, 1181188, 4854277, 655878, 4854279, 2231040, 2755329, 131842, 2230019, 131844, 1705733, 131846, 1705735, 196608, 196609, 5443586, 3344387, 1245188, 196613, 1770502, 196615, 721152, 721153, 2296066, 721155, 3869956, 2295045, 1770758, 2820359, 2820608, 2296321, 3344898, 197123, 3870212, 1246725, 197126, 2820615, 2296576, 3345153, 2295554, 1246979, 3345156, 721669, 3345158, 1246983];
    }
    if (frame < 34) {
        if (frame < 28) {
            if (frame < 25) {
                if (frame < 24) {
                    return [-1, 1, 2, 4722691, 2623492, 2623493, 1049606, 524295, 2623744, 2099457, 5247234, 1574147, 260, 261, 1574150, 2098439, 1574400, 513, 514, 2098691, 1050116, 517, 2099718, 1574407, 525056, 4723457, 770, 3673859, 4723460, 525061, 1574662, 3149575, 589824, 4262913, 3738626, 4787203, 5312516, 589829, 3214342, 3213319, 2164992, 2164993, 3213570, 590083, 1639684, 4263173, 2163974, 65799, 4788736, 6362625, 2689538, 1115651, 1639940, 4263429, 1639942, 2164231, 2689792, 66305, 66306, 5313283, 2164484, 1114885, 2165510, 1640199, 655360, 2754561, 4328450, 3278851, 2229252, 3279877, 2230278, 2754567, 131328, 3279105, 655618, 2754819, 655620, 3280133, 3279110, 1180935, 2755072, 2230785, 2230786, 1705475, 1181188, 4328965, 131590, 4328967, 2231040, 2755329, 131842, 1705731, 131844, 1705733, 131846, 1705735, 196608, 196609, 4919298, 3869699, 720900, 196613, 1770502, 196615, 721152, 1245441, 2820354, 721155, 3344644, 2295045, 2295046, 1770759, 3344896, 2820609, 2820610, 197123, 3345924, 1246725, 197126, 1771015, 1771264, 2820865, 2820866, 1771267, 3870468, 721669, 2820870, 1246983];
                }
                return [-1, 1, 2, 3673091, 3147780, 2623493, 1049606, 524295, 2623744, 2623745, 5247234, 1049859, 260, 261, 1574150, 2098439, 1574400, 524801, 514, 2098691, 1050116, 517, 2099718, 1574407, 525056, 4198145, 770, 4723459, 4723460, 525061, 1050374, 2624263, 589824, 4788225, 4262914, 4788227, 5312516, 589829, 2689030, 4262919, 1639680, 1639681, 3738882, 590083, 2163972, 4263173, 1639686, 65799, 4788736, 6362625, 3213826, 1115651, 1115652, 4263429, 1115654, 2165255, 3739392, 66305, 590594, 5313283, 2164484, 1115909, 1115910, 1640199, 655360, 2754561, 4328450, 4328451, 2754564, 3804165, 1704966, 1704967, 131328, 2754817, 655618, 2754819, 655620, 3804421, 2754822, 1180935, 3279360, 2230785, 1705474, 2229763, 1181188, 4328965, 131590, 3804679, 2231040, 2231041, 131842, 1181443, 131844, 1705733, 131846, 1705735, 196608, 196609, 4919298, 4393987, 720900, 196613, 1246214, 196615, 196864, 1246465, 3344642, 721155, 2820356, 1770757, 2820358, 1246471, 4394496, 3870209, 2295298, 197123, 2820612, 721413, 197126, 1246727, 1246976, 2295553, 3345154, 1771267, 4394756, 721669, 2820870, 1246983];
            }
            if (frame < 26) {
                return [-1, 1, 2, 3148803, 2623492, 2623493, 1049606, 524295, 2623744, 3148033, 5247234, 1049859, 260, 261, 1574150, 2623751, 1574400, 524801, 514, 2098691, 1574404, 517, 2624006, 2098695, 525056, 3673857, 770, 3673859, 4198148, 525061, 1574662, 2098951, 589824, 3738625, 4787202, 4262915, 5312516, 65541, 2163718, 3213319, 2163968, 1639681, 2689282, 590083, 2689284, 4788485, 1639686, 65799, 4788736, 5838337, 2689538, 590339, 1115652, 3739141, 1639942, 2165255, 2689792, 590593, 590594, 5313283, 2164484, 1115909, 1640198, 2165511, 131072, 2754561, 3278850, 3804163, 2230276, 2754565, 2229254, 1704967, 655616, 2229505, 655618, 2754819, 655620, 3804421, 2230534, 1180935, 3804672, 2230785, 2755074, 2755075, 1181188, 3279365, 131590, 3280391, 2755328, 3279617, 131842, 1705731, 131844, 1705733, 131846, 1705735, 196608, 196609, 4393986, 3344387, 720900, 196613, 720902, 196615, 196864, 1246465, 3344642, 721155, 2296068, 1770757, 2820358, 1770759, 3344896, 3870209, 1771010, 197123, 2820612, 721413, 197126, 1771015, 1771264, 2295553, 3345154, 2295555, 4394756, 721669, 2820870, 1246983];
            }
            if (frame < 27) {
                return [-1, 1, 2, 2623491, 2098180, 3147781, 1049606, 7, 2099456, 3673345, 5247234, 1048835, 260, 261, 1574150, 3149063, 1574400, 524801, 514, 2099715, 1574404, 517, 3148294, 2099719, 525056, 3148545, 770, 2624259, 4198148, 525061, 2624262, 1574663, 65536, 3213313, 4788226, 3738627, 5312516, 65541, 1639430, 2163719, 2689280, 1115393, 2163970, 590083, 3738884, 4788485, 1639686, 65799, 5313024, 5313025, 1639938, 590339, 590340, 3739141, 2689542, 2689543, 1640192, 590593, 590594, 5313283, 2164484, 1640197, 2165510, 2689799, 131072, 2754561, 2230274, 3804163, 1704964, 2230277, 2230278, 1704967, 655616, 1705217, 655618, 2754819, 655620, 3804421, 2229510, 1180935, 4328960, 2229761, 3279362, 3279363, 1181188, 2755077, 131590, 2755079, 3279616, 3804929, 131842, 2755331, 131844, 1705733, 131846, 1705735, 196608, 196609, 4393986, 2294787, 720900, 196613, 720902, 720903, 196864, 1246465, 3344642, 721155, 2295044, 1770757, 2820358, 1770759, 2820608, 3870209, 1771010, 197123, 2296324, 721413, 197126, 2296327, 2820864, 2295553, 3345154, 2296579, 4394756, 1245957, 2296582, 1245959];
            }
            return [-1, 1, 2, 2099203, 1573892, 3147781, 1049606, 7, 2099456, 4197633, 5247234, 524547, 260, 261, 1574150, 4197639, 1050112, 524801, 514, 2099715, 1574404, 517, 3149318, 2624007, 525056, 2099969, 770, 1574659, 4198148, 525061, 3148550, 1050375, 65536, 2164737, 4788226, 3213315, 5312516, 65541, 1115142, 1115143, 3213568, 1115393, 1115394, 590083, 4263172, 5312773, 1639686, 65799, 5313024, 5313025, 1115650, 66051, 590340, 3213829, 3213830, 2689543, 590592, 590593, 1114882, 5837571, 1640196, 2164485, 2689798, 2689799, 131072, 2230273, 1180674, 3804163, 1180676, 1704965, 2230278, 1704967, 655616, 1180929, 655618, 2754819, 655620, 4328709, 1705222, 1180935, 4854272, 1705473, 4328962, 3804675, 1181188, 1705477, 131590, 2230791, 3279616, 4329217, 131842, 3279619, 131844, 1705733, 131846, 1181447, 196608, 196609, 4393986, 1246211, 720900, 196613, 720902, 720903, 196864, 1246465, 3345666, 721155, 1770756, 1770757, 3344646, 2296071, 1771008, 4394497, 1246722, 197123, 1771012, 721413, 197126, 2820615, 3345152, 1771265, 3345154, 2820867, 4394756, 1246981, 2295558, 721671];
        }
        if (frame < 31) {
            if (frame < 29) {
                return [-1, 1, 2, 2099203, 1049604, 3673093, 1049606, 7, 2099456, 3148033, 5247234, 524547, 260, 261, 1574150, 3148039, 1050112, 1049089, 514, 2098691, 1574404, 517, 2624006, 2099719, 525056, 2098945, 770, 1574659, 3673860, 1049349, 2099974, 1574663, 65536, 2163713, 4262914, 2689027, 4262916, 65541, 2163718, 1115143, 3214592, 1639681, 2164994, 590083, 3738884, 4788485, 1639686, 65799, 5313024, 4788737, 1639938, 66051, 590340, 3213829, 3739142, 2689543, 1640192, 590593, 1115906, 5313283, 2164484, 2689797, 2689798, 2689799, 131072, 2230273, 2754562, 2754563, 1180676, 2230277, 2754566, 2229255, 1180928, 1705217, 655618, 2754819, 655620, 4328709, 2230534, 1180935, 4854272, 1181185, 3279362, 3804675, 1181188, 1705477, 131590, 2229767, 3804928, 4329217, 131842, 3280643, 131844, 1705733, 131846, 1181447, 196608, 196609, 3869698, 2294787, 720900, 196613, 196614, 720903, 196864, 1246465, 2820354, 721155, 2296068, 2295045, 2820358, 2296071, 1771008, 3345921, 1246722, 197123, 1771012, 721413, 197126, 2296327, 2296576, 2296577, 2820866, 2820867, 3870468, 1246981, 1771270, 721671];
            }
            if (frame < 30) {
                return [-1, 1, 2, 2099203, 524292, 4197381, 1049606, 7, 2098432, 2623745, 5247234, 524547, 260, 261, 1574150, 2099463, 524800, 1050113, 514, 1574403, 1574404, 517, 2098694, 1574407, 768, 1574657, 770, 2098947, 3673860, 1049349, 1574662, 2099975, 65536, 1639425, 3738626, 2163715, 3738628, 65541, 2689030, 1639431, 3738880, 2163969, 3214594, 590083, 3214596, 4788485, 1639686, 65799, 5313024, 4263425, 2165250, 66051, 66052, 3213829, 3739142, 2689543, 2165504, 590593, 1115906, 4788995, 2164484, 3215109, 3214086, 2164487, 131072, 2754561, 4328450, 2230275, 1704964, 2754565, 3278854, 2754567, 1705216, 2230529, 131330, 2754819, 655620, 4854021, 3279110, 1180935, 4854272, 1181185, 2755074, 3804675, 1181188, 1705477, 131590, 1705479, 4329216, 4329217, 131842, 3804931, 131844, 1705733, 131846, 1181447, 196608, 720897, 3869698, 3344387, 720900, 196613, 196614, 720903, 196864, 1246465, 2296066, 721155, 3344644, 2296069, 2820358, 2295047, 1246720, 2820609, 1245698, 197123, 1771012, 721413, 197126, 1771015, 1771264, 2820865, 2295554, 3345155, 3345156, 1246981, 1771270, 1245959];
            }
            return [-1, 1, 2, 2099203, 524292, 4197381, 1048582, 7, 2098432, 1574145, 4722946, 1048835, 260, 261, 1049862, 1574151, 512, 1050113, 514, 1574403, 1574404, 517, 1050118, 1050119, 768, 1574657, 770, 2098947, 3148548, 1050373, 525062, 3148551, 65536, 1639425, 3213314, 1639427, 3214340, 65541, 3738630, 1639431, 3738880, 2689281, 4263170, 590083, 2689284, 4263173, 2163974, 65799, 4788736, 3739137, 3213826, 66051, 66052, 3213829, 4263430, 2689543, 3214080, 590593, 1115906, 4263683, 2164484, 4263685, 3214086, 1640199, 131072, 2754561, 5378050, 1704963, 1704964, 3278853, 3278854, 3278855, 2230528, 2754817, 131330, 3279107, 655620, 4854021, 3804422, 1180935, 4854272, 655873, 1705474, 3804675, 1181188, 1705477, 131590, 1181191, 4854528, 4329217, 131842, 4329219, 131844, 1705733, 131846, 1181447, 196608, 720897, 3869698, 3869699, 720900, 196613, 196614, 720903, 196864, 1246465, 1770754, 721155, 3869956, 2820357, 2296070, 2295047, 1246720, 1771009, 721410, 197123, 1771012, 721413, 197126, 1246727, 721664, 3345153, 1246978, 3346179, 2820868, 1246981, 1771270, 1245959];
        }
        if (frame < 32) {
            return [-1, 1, 2, 2099203, 524292, 4722693, 1048582, 7, 2098432, 1574145, 4722946, 524547, 260, 261, 1049862, 1574151, 512, 1050113, 514, 1574403, 1574404, 517, 1574406, 1050119, 768, 1574657, 770, 2624259, 3148548, 1049349, 1574662, 3149575, 65536, 2163713, 2689026, 1639427, 3213316, 65541, 3738630, 1639431, 3213568, 2689281, 3214594, 1114371, 2164996, 3738885, 2163974, 65799, 4788736, 3739137, 2689538, 66051, 66052, 3213829, 3213830, 3213831, 2165504, 590593, 1640194, 3739395, 1640196, 3739397, 2689798, 1640199, 131072, 2754561, 4328450, 2230275, 1704964, 2754565, 2754566, 3278855, 2754816, 2754817, 131330, 3279107, 655620, 4854021, 3279110, 1179911, 4328960, 655873, 2229762, 3279363, 1181188, 2230789, 131590, 1181191, 4854528, 3804929, 656130, 3804931, 131844, 1705733, 131846, 1181447, 196608, 720897, 3344386, 3344387, 196612, 196613, 196614, 720903, 196864, 1246465, 2296066, 721155, 3344644, 2820357, 2295046, 1770759, 2295296, 1771009, 721410, 197123, 1771012, 721413, 197126, 1246727, 1771264, 3870465, 1771266, 2820867, 2296580, 2295557, 1771270, 1246983];
        }
        if (frame < 33) {
            return [-1, 1, 2, 2623491, 524292, 4722693, 1048582, 7, 1574144, 1574145, 4722946, 524547, 260, 261, 1049862, 1574151, 512, 1574401, 514, 1574403, 1574404, 517, 2624006, 1049095, 768, 2098945, 770, 3148547, 3148548, 1049349, 2624262, 3673863, 65536, 2689025, 2689026, 2163715, 2689028, 65541, 3738630, 1639431, 2164992, 3214593, 2164994, 1114371, 1639684, 3738885, 2163974, 65799, 4787712, 3739137, 2164226, 66051, 66052, 3213829, 2165254, 3213831, 1115904, 1115905, 2165506, 3215107, 1640196, 3215109, 1640198, 1115911, 131072, 2754561, 2754562, 3278851, 1704964, 2230277, 1704966, 3804167, 2754816, 3279105, 131330, 3279107, 655620, 4854021, 2230534, 655623, 4328960, 655873, 2229762, 2755075, 1180164, 2755077, 131590, 1181191, 4329216, 3804929, 656130, 3279619, 131844, 1705733, 131846, 1181447, 196608, 720897, 3344386, 2820099, 196612, 196613, 196614, 1245191, 196864, 1246465, 2820354, 721155, 3344644, 3344645, 1770758, 1246471, 2820608, 1771009, 721410, 197123, 2295300, 721413, 197126, 1771015, 2296576, 4394753, 2295554, 1771267, 2295556, 2820869, 1771270, 1246983];
        }
        return [-1, 1, 2, 2623491, 524292, 4722693, 1048582, 7, 1574144, 1049857, 4722946, 524547, 260, 261, 1049862, 1574151, 512, 1574401, 514, 1574403, 1574404, 517, 3148294, 524807, 768, 2099969, 770, 3673859, 2624260, 1049349, 3673862, 4198151, 65536, 3214337, 2163714, 2163715, 2164740, 65541, 3738630, 2163719, 1639680, 3738881, 1115394, 1114371, 1115396, 3213573, 2164998, 65799, 4263424, 3213825, 1115650, 66051, 66052, 3213829, 1639942, 3213831, 590592, 1115905, 3214082, 3214083, 1640196, 3214085, 1115910, 1115911, 131072, 2754561, 1180674, 3804163, 2229252, 2229253, 1180678, 3804167, 3279104, 3279105, 131330, 3279107, 655620, 4854021, 1705222, 655623, 3804672, 655873, 2229762, 2229763, 1180164, 3279365, 131590, 1181191, 4329216, 3279617, 1180418, 2755331, 131844, 1705733, 131846, 1181447, 196608, 196609, 3344386, 2294787, 196612, 196613, 196614, 1246215, 196864, 1246465, 3344642, 721155, 2820356, 3869957, 1770758, 721159, 3345920, 1771009, 197122, 197123, 2295300, 721413, 197126, 2295303, 2820864, 4394753, 2820866, 1246979, 1771268, 3870469, 1771270, 1246983];
    }
    if (frame < 40) {
        if (frame < 37) {
            if (frame < 35) {
                return [-1, 1, 2, 3147779, 524292, 4722693, 1048582, 7, 1574144, 2098433, 4722946, 524547, 260, 261, 1049862, 2099463, 512, 1574401, 514, 1574403, 1574404, 517, 2624006, 524807, 768, 2624257, 770, 2624259, 2624260, 1049349, 2624262, 3673863, 65536, 3214337, 1639426, 2689027, 2163716, 65541, 2689030, 1639431, 1639680, 3738881, 2163970, 1114371, 1639684, 2689285, 2164998, 65799, 4263424, 3213825, 1115650, 66051, 66052, 3213829, 1639942, 3213831, 1640192, 1115905, 3214082, 2689795, 1640196, 2165509, 1640198, 1115911, 131072, 2754561, 2754562, 3278851, 1704964, 2230277, 1704966, 3804167, 2754816, 2230529, 131330, 2754819, 655620, 4854021, 1705222, 655623, 3279360, 131585, 2755074, 1705475, 1180164, 3804677, 131590, 1181191, 3804928, 2755329, 656130, 2231043, 131844, 1705733, 131846, 1181447, 196608, 720897, 3344386, 1770499, 196612, 196613, 196614, 1246215, 196864, 1246465, 2820354, 721155, 2296068, 3869957, 1770758, 721159, 3344896, 2295297, 197122, 197123, 2820612, 721413, 197126, 1771015, 2296576, 4394753, 2820866, 1771267, 2295556, 2820869, 1771270, 1246983];
            }
            if (frame < 36) {
                return [-1, 1, 2, 3148803, 4, 4722693, 1048582, 7, 1574144, 2623745, 4722946, 524547, 260, 261, 1049862, 3148039, 512, 2098689, 514, 1574403, 1574404, 517, 2624006, 519, 768, 3148545, 770, 2098947, 2624260, 1050373, 1574662, 3148551, 65536, 3214337, 1639426, 2689027, 1639428, 65541, 2164742, 1639431, 1639680, 3738881, 2689282, 1114371, 2163972, 2164997, 2164998, 65799, 3739136, 2689537, 1115650, 66051, 66052, 3214853, 1639942, 2689543, 2165504, 1114881, 3214082, 2689795, 1640196, 1640197, 1640198, 590599, 131072, 2230273, 3804162, 2754563, 1180676, 2754565, 2230278, 3278855, 1705216, 1705217, 131330, 2754819, 655620, 4854021, 2229510, 655623, 2755072, 131585, 2755074, 1705475, 655876, 3804677, 131590, 1181191, 3279616, 2755329, 656130, 2230019, 131844, 1705733, 131846, 1181447, 196608, 720897, 2820098, 1770499, 196612, 196613, 196614, 1770503, 196864, 1246465, 2295042, 721155, 1770756, 4394245, 1770758, 196871, 2820608, 2820609, 197122, 197123, 2820612, 721413, 197126, 1771015, 2295552, 4394753, 3345154, 2820867, 2296580, 2296581, 1771270, 721671];
            }
            return [-1, 1, 2, 3673091, 4, 4722693, 1048582, 7, 1574144, 3673345, 4722946, 524547, 260, 261, 1048838, 3673351, 512, 2098689, 514, 1050115, 1050116, 517, 2099718, 519, 768, 3149569, 770, 1050371, 2624260, 1050373, 525062, 2624263, 65536, 3214337, 1639426, 3213315, 1639428, 65541, 1639430, 1115143, 2163968, 4263169, 3738882, 1114371, 2164996, 2163973, 2689286, 65799, 3214848, 2689537, 1115650, 66051, 66052, 3739141, 1115654, 2689543, 3215104, 590593, 3214082, 2165507, 1640196, 590597, 2164486, 590599, 131072, 2230273, 5378050, 1704963, 655364, 3278853, 2754566, 3278855, 1180928, 1179905, 131330, 2754819, 655620, 4854021, 2229510, 655623, 2230784, 131585, 3279362, 1181187, 655876, 4328965, 131590, 1181191, 2755328, 2755329, 656130, 1705731, 131844, 1705733, 131846, 1181447, 196608, 720897, 2820098, 1770499, 196612, 196613, 196614, 2294791, 196864, 1246465, 1770754, 721155, 1246468, 4919557, 1770758, 196871, 2820608, 3344897, 197122, 197123, 3344900, 721413, 197126, 1771015, 1771264, 4394753, 3870466, 3345155, 2820868, 1771269, 1771270, 721671];
        }
        if (frame < 38) {
            return [-1, 1, 2, 4197379, 4, 4721669, 524294, 7, 1574144, 2623745, 4197634, 524547, 260, 261, 1048838, 3148039, 512, 2098689, 514, 1574403, 1574404, 517, 2098694, 519, 768, 3673857, 770, 1574659, 2099972, 1050373, 1574662, 2099975, 65536, 3213313, 1639426, 3213315, 1115140, 65541, 1639430, 1115143, 2689280, 3738881, 2689282, 1114371, 2689284, 1639685, 2689286, 65799, 3213824, 2165249, 1639938, 66051, 66052, 3739141, 1639942, 2689543, 2689792, 590593, 2689794, 2165507, 1640196, 1115909, 2689798, 66311, 131072, 2230273, 3804162, 2229251, 1179652, 2754565, 2230278, 2754567, 1180928, 1705217, 131330, 3279107, 655620, 4854021, 2230534, 655623, 2229760, 131585, 2755074, 1181187, 655876, 3804677, 131590, 1705479, 2755328, 2755329, 1180418, 1705731, 131844, 1705733, 131846, 1181447, 196608, 720897, 2820098, 2294787, 196612, 196613, 196614, 2294791, 196864, 1246465, 2295042, 721155, 1770756, 4919557, 1770758, 196871, 2295296, 3344897, 197122, 197123, 3870212, 721413, 197126, 1246727, 1771264, 4394753, 3345154, 2820867, 2820868, 2295557, 1771270, 1246983];
        }
        if (frame < 39) {
            return [-1, 1, 2, 4197379, 4, 4197381, 524294, 7, 1574144, 1574145, 4197634, 524547, 260, 261, 1048838, 3148039, 512, 2099713, 514, 1574403, 1574404, 517, 1574406, 519, 768, 3673857, 770, 1574659, 2099972, 1050373, 2099974, 2098951, 65536, 2689025, 1639426, 3214339, 1115140, 65541, 1639430, 1115143, 2689280, 3214593, 1639682, 590083, 3213572, 1639685, 2689286, 65799, 3213824, 2165249, 2164226, 66051, 66052, 3739141, 2164230, 2165255, 1640192, 590593, 2165506, 2165507, 1640196, 1640197, 2689798, 66311, 131072, 2229249, 2229250, 2754563, 1180676, 2229253, 1704966, 2230279, 1179904, 2754817, 131330, 3279107, 655620, 4854021, 2230534, 655623, 1705472, 131585, 2229762, 1181187, 655876, 3804677, 131590, 1705479, 2231040, 2755329, 1181442, 1181443, 131844, 1705733, 131846, 1181447, 196608, 1245185, 2820098, 2820099, 196612, 196613, 196614, 1770503, 196864, 1246465, 2820354, 721155, 2296068, 4919557, 2295046, 196871, 1771008, 3344897, 197122, 197123, 3870212, 197125, 197126, 1246727, 1771264, 4394753, 2296578, 2295555, 3345156, 2820869, 1771270, 1771271];
        }
        return [-1, 1, 2, 4722691, 4, 4197381, 524294, 7, 1574144, 1048833, 4197634, 524547, 260, 261, 1048838, 2623751, 512, 2099713, 514, 2098691, 1574404, 517, 1574406, 519, 768, 4198145, 770, 1574659, 2099972, 1050373, 3149574, 1574663, 65536, 2163713, 1639426, 3214339, 1115140, 65541, 1639430, 1115143, 3214592, 3213569, 590082, 590083, 3738884, 1115397, 2689286, 65799, 2689536, 2164225, 2165250, 66051, 66052, 4263429, 2689542, 2164231, 1115904, 590593, 1640194, 2689795, 1640196, 2164485, 3214086, 66311, 131072, 2229249, 655362, 2754563, 1704964, 1704965, 1180678, 1704967, 655616, 3279105, 131330, 3279107, 655620, 4328709, 2754822, 131335, 1705472, 131585, 1705474, 1180163, 1180164, 3280389, 131590, 1705479, 1705728, 3279617, 1705730, 1181443, 131844, 1705733, 131846, 1181447, 196608, 1245185, 2820098, 3344387, 196612, 196613, 196614, 1770503, 196864, 1245441, 3344642, 721155, 2820356, 4919557, 2295046, 196871, 1245696, 3345921, 197122, 197123, 4394500, 197125, 197126, 1246727, 1771264, 3870465, 1771266, 1246979, 3345156, 3346181, 1771270, 1771271];
    }
    if (frame < 43) {
        if (frame < 41) {
            return [-1, 1, 2, 4722691, 4, 3673093, 524294, 7, 1574144, 2098433, 4197634, 259, 260, 261, 1048838, 2098439, 512, 2098689, 514, 1574403, 2098692, 517, 1574406, 519, 768, 4198145, 770, 2098947, 2099972, 1049349, 2624262, 1574663, 65536, 1639425, 1639426, 3213315, 1115140, 65541, 2163718, 2163719, 3213568, 2689281, 2163970, 590083, 3214596, 1115397, 2689286, 65799, 2689536, 2164225, 2164226, 66051, 66052, 4263429, 2689542, 1639943, 1115904, 590593, 2164482, 2689795, 1640196, 2164485, 2689798, 66311, 131072, 2230273, 1180674, 2754563, 1180676, 2229253, 1704966, 1704967, 1179904, 2754817, 131330, 3279107, 655620, 4328709, 2230534, 131335, 1705472, 131585, 1705474, 1181187, 655876, 3279365, 131590, 1705479, 1705728, 3279617, 1705730, 1705731, 131844, 1705733, 131846, 1181447, 196608, 1245185, 2820098, 2820099, 196612, 196613, 196614, 2294791, 196864, 1246465, 2296066, 721155, 2820356, 4919557, 1770758, 196871, 721408, 3344897, 197122, 197123, 4394500, 197125, 197126, 1246727, 1771264, 3870465, 1771266, 1771267, 3345156, 2820869, 1771270, 1771271];
        }
        if (frame < 42) {
            return [-1, 1, 2, 4722691, 4, 3148805, 524294, 7, 1574144, 2623745, 4197634, 259, 524548, 261, 524550, 1574151, 512, 1574401, 514, 1574403, 2624004, 517, 1574406, 519, 768, 3673857, 770, 2099971, 2099972, 525061, 1574662, 1574663, 65536, 1639425, 1639426, 3213315, 1115140, 65541, 2164742, 3213319, 3213568, 2164993, 3213570, 590083, 3213572, 1115397, 3213574, 65799, 2689536, 2165249, 1639938, 66051, 66052, 4263429, 2689542, 1639943, 1114880, 590593, 2165506, 2689795, 1640196, 2164485, 2689798, 66311, 131072, 2230273, 2229250, 2230275, 1180676, 2754565, 2229254, 1704967, 1180928, 1705217, 131330, 3279107, 655620, 4328709, 2229510, 131335, 1705472, 131585, 1705474, 1181187, 655876, 2755077, 131590, 2229767, 1705728, 2755329, 2230018, 1705731, 131844, 1705733, 131846, 1181447, 196608, 1245185, 2820098, 2820099, 196612, 196613, 196614, 2820103, 196864, 1770753, 1770754, 721155, 3344644, 4919557, 1770758, 196871, 721408, 2820609, 197122, 197123, 4919812, 197125, 197126, 1771015, 2295552, 3345153, 1771266, 2820867, 3346180, 1771269, 1771270, 1771271];
        }
        return [-1, 1, 2, 4722691, 4, 3147781, 524294, 7, 1574144, 3673345, 3673346, 259, 524548, 261, 524550, 1049863, 512, 1574401, 514, 1050115, 3148292, 517, 2098694, 519, 768, 3673857, 770, 2624259, 2099972, 525061, 1050374, 1574663, 65536, 1639425, 2163714, 3213315, 1115140, 65541, 2689030, 4262919, 3213568, 2163969, 4263170, 590083, 3213572, 1115397, 3213574, 65799, 2165248, 2165249, 1115650, 66051, 66052, 4263429, 2689542, 1639943, 590592, 1114881, 2689794, 2689795, 1640196, 2164485, 2165510, 66311, 131072, 2754561, 2754562, 1704963, 1180676, 3278853, 2230278, 1180679, 1180928, 1180929, 131330, 3279107, 655620, 4328709, 1705222, 131335, 2229760, 131585, 1705474, 1181187, 655876, 2755077, 131590, 2229767, 1705728, 2755329, 2231042, 1705731, 131844, 1705733, 131846, 1181447, 196608, 1245185, 2295810, 2820099, 196612, 196613, 196614, 3344391, 196864, 2295041, 1246466, 721155, 3344644, 4918533, 1770758, 196871, 721408, 2820609, 197122, 197123, 4919812, 197125, 197126, 2295303, 2295552, 2820865, 1246978, 3345155, 3870468, 1246981, 1771270, 1771271];
    }
    if (frame < 44) {
        return [-1, 1, 2, 4721667, 4, 3147781, 524294, 7, 1574144, 3148033, 3673346, 259, 524548, 261, 524550, 1049863, 512, 1574401, 514, 1050115, 3148292, 517, 2099718, 519, 768, 3673857, 770, 2624259, 2099972, 1049349, 525062, 1574663, 65536, 1639425, 2163714, 3213315, 1639428, 65541, 2689030, 2689031, 2689280, 2163969, 3213570, 590083, 2689284, 1115397, 3213574, 65799, 2165248, 2165249, 1114626, 66051, 66052, 4263429, 2689542, 1639943, 1640192, 590593, 2165506, 2689795, 1640196, 2164485, 2164486, 66311, 131072, 2754561, 3278850, 2230275, 655364, 3278853, 2229254, 1180679, 1705216, 1705217, 131330, 3279107, 655620, 4328709, 1705222, 131335, 2229760, 131585, 2230786, 1705475, 655876, 2230789, 131590, 2230791, 1705728, 2755329, 2755330, 2230019, 131844, 1705733, 131846, 1181447, 196608, 1245185, 2295810, 2295811, 196612, 196613, 196614, 2820103, 196864, 1770753, 1770754, 721155, 3344644, 4394245, 1770758, 196871, 1245696, 2296321, 197122, 197123, 4919812, 197125, 197126, 1771015, 2295552, 2820865, 1246978, 2820867, 3870468, 1771269, 1771270, 1771271];
    }
    if (frame < 45) {
        return [-1, 1, 2, 4197379, 4, 2623493, 524294, 7, 1574144, 2098433, 3673346, 524547, 524548, 261, 524550, 1049863, 512, 2098689, 514, 1050115, 3148292, 517, 2099718, 519, 768, 3673857, 770, 2624259, 2098948, 1050373, 525062, 2098951, 65536, 1639425, 2164738, 2689027, 1639428, 65541, 2689030, 1639431, 2689280, 1639681, 2164994, 590083, 2689284, 1115397, 3213574, 65799, 2164224, 2689537, 590338, 66051, 66052, 4263429, 2689542, 1115655, 2689792, 590593, 2164482, 3214083, 1640196, 1640197, 1640198, 66311, 131072, 2230273, 3278850, 2754563, 655364, 2754565, 1704966, 1180679, 2230528, 2229505, 131330, 3279107, 655620, 3804421, 1705222, 131335, 2229760, 131585, 2755074, 1705475, 655876, 2229765, 131590, 2755079, 1705728, 2755329, 2755330, 2230019, 131844, 1705733, 131846, 1181447, 196608, 1245185, 2820098, 1770499, 196612, 196613, 196614, 1770503, 196864, 1246465, 2295042, 721155, 2820356, 4394245, 1770758, 196871, 1246720, 2296321, 197122, 197123, 4919812, 197125, 197126, 1771015, 1771264, 2296577, 1771266, 2295555, 3345156, 2296581, 1771270, 1771271];
    }
    return [-1, 1, 2, 4197379, 4, 2623493, 524294, 7, 1049856, 1049857, 3673346, 524547, 524548, 261, 524550, 1049863, 512, 2099713, 514, 1050115, 3673604, 517, 2624006, 519, 768, 3148545, 770, 2624259, 2098948, 1574661, 525062, 2099975, 65536, 1639425, 2164738, 2689027, 1639428, 65541, 3213318, 589831, 2163968, 1639681, 1115394, 590083, 2164996, 1115397, 3213574, 65799, 2164224, 2689537, 590338, 66051, 66052, 4263429, 2165254, 1115655, 3215104, 590593, 1640194, 3214083, 1640196, 1640197, 1640198, 66311, 131072, 2230273, 3279874, 3279875, 655364, 2754565, 1180678, 1180679, 2754816, 2230529, 131330, 3279107, 655620, 3804421, 1180934, 131335, 2230784, 131585, 3280386, 1705475, 655876, 1705477, 131590, 2755079, 1705728, 3279617, 2755330, 2231043, 131844, 1705733, 131846, 1181447, 196608, 1245185, 2820098, 1246211, 196612, 196613, 196614, 1246215, 196864, 721153, 2820354, 721155, 2820356, 3869957, 1246470, 196871, 1246720, 2295297, 197122, 197123, 4919812, 197125, 197126, 1246727, 1771264, 2295553, 1771266, 1771267, 3345156, 2820869, 1771270, 1246983];
}

(:extendedCode)
function ray10(frame as Number) as Array<Number> {
    if (frame < 23) {
        if (frame < 11) {
            if (frame < 5) {
                if (frame < 2) {
                    if (frame < 1) {
                        return [-1, 1, 2, 6296579, 4, 5246981, 1049606, 7, 4721920, 1049857, 258, 259, 5772548, 261, 5772550, 2098439, 512, 513, 3149314, 2098691, 2098692, 2624005, 524806, 3148295, 3149568, 4198145, 770, 771, 4198148, 773, 2099974, 3673863, 65536, 65537, 4788226, 1639427, 3738628, 1639429, 2689030, 5312519, 65792, 65793, 6362370, 65795, 65796, 4263173, 3214598, 1115399, 1114624, 66049, 4788738, 1639939, 66052, 4263429, 4263430, 1115655, 3214080, 66305, 2165506, 3739395, 66308, 3739397, 1640198, 66311, 2230272, 131073, 2754562, 131075, 131076, 2229253, 1180678, 131079, 131328, 3279105, 2229506, 3279107, 3804420, 3280133, 1705222, 131335, 2755072, 4328961, 3804674, 131587, 3804676, 3804677, 131590, 131591, 131840, 131841, 131842, 131843, 131844, 3279621, 4329222, 4329223, 2295808, 3869697, 4919298, 1246211, 2820100, 1246213, 196614, 3345415, 4919552, 1770753, 3345666, 196867, 196868, 5443845, 2820358, 196871, 4919808, 197121, 197122, 7017987, 2820612, 5444101, 197126, 2820615, 197376, 197377, 1771266, 197379, 197380, 1771269, 197382, 6493959];
                    }
                    return [-1, 1, 2, 5246979, 4, 4722693, 1049606, 7, 4722944, 1049857, 258, 259, 4722948, 261, 4722950, 3149063, 512, 513, 3673602, 2098691, 1574404, 2099717, 1050118, 4722183, 4723456, 4198145, 770, 771, 4198148, 773, 2099974, 4198151, 65536, 65537, 4262914, 2163715, 3738628, 1639429, 3213318, 4262919, 65792, 65793, 5312770, 65795, 65796, 3738885, 3213574, 1639687, 1115648, 66049, 4263426, 2689539, 66052, 4263429, 3739142, 1639943, 4263680, 66305, 2164482, 4263683, 66308, 3739397, 1640198, 66311, 2754560, 131073, 3278850, 131075, 131076, 2754565, 1180678, 131079, 131328, 3279105, 2229506, 4328707, 4328708, 2754821, 2229510, 131335, 3279360, 5378561, 3804674, 131587, 3804676, 4328965, 131590, 131591, 131840, 656129, 131842, 131843, 131844, 2755333, 4854534, 4854535, 3869696, 3344385, 4393986, 1770499, 2295812, 1770501, 196614, 4919303, 4394240, 1770753, 3344642, 196867, 196868, 4394245, 3869958, 196871, 3870208, 197121, 197122, 5444099, 3344900, 5444101, 197126, 2295303, 197376, 197377, 1771266, 197379, 721668, 2295557, 197382, 5444359];
                }
                if (frame < 3) {
                    return [-1, 1, 2, 3673091, 4, 4197381, 1048582, 7, 5247232, 1049857, 258, 259, 3149060, 261, 3673350, 4722951, 512, 513, 4197890, 1574403, 1574404, 2098693, 1050118, 6297095, 5773056, 4198145, 770, 771, 3673860, 773, 2099974, 5247751, 65536, 65537, 4262914, 2689027, 3738628, 2164741, 3738630, 3738631, 65792, 65793, 4263170, 65795, 65796, 3214597, 3213574, 2164999, 1639936, 66049, 3739138, 3213827, 66052, 3739141, 3213830, 2165255, 4788992, 66305, 1640194, 4788995, 66308, 3739397, 1640198, 66311, 3804160, 655361, 4328450, 131075, 131076, 3278853, 655366, 131079, 131328, 3804417, 1705218, 5378307, 4854020, 2229509, 2229510, 131335, 3804672, 5903873, 4328962, 131587, 4328964, 4854277, 131590, 131591, 656128, 656129, 131842, 131843, 131844, 2231045, 5378822, 5378823, 4919296, 2820097, 3869698, 2294787, 1770500, 1770501, 196614, 5968903, 3345664, 1770753, 3344642, 196867, 721156, 3869957, 4919558, 196871, 3344896, 197121, 197122, 4394499, 3345924, 4919813, 197126, 1771015, 197376, 721665, 1246978, 197379, 721668, 2820869, 197382, 4394759];
                }
                if (frame < 4) {
                    return [-1, 1, 2, 2623491, 4, 3673093, 1048582, 7, 5772544, 1049857, 258, 259, 2098436, 261, 2099462, 6296839, 512, 513, 4197890, 1574403, 1050116, 1574405, 1574406, 7870991, 7346952, 4198145, 770, 771, 3673860, 773, 2099974, 5773063, 65536, 65537, 3738626, 3213315, 4262916, 2689029, 4787206, 3213319, 65792, 65793, 3213570, 65795, 65796, 3213573, 2689286, 2689287, 1639936, 66049, 3213826, 3739139, 66052, 3739141, 2689542, 2689543, 5313280, 66305, 1115906, 4788995, 66308, 3739397, 1640198, 66311, 4328448, 655361, 4853762, 131075, 131076, 3804165, 655366, 131079, 131328, 3804417, 1705218, 5903619, 5902596, 1180933, 2229510, 131335, 4328960, 6952449, 4328962, 131587, 4854276, 5378565, 131590, 131591, 656128, 1181441, 131842, 131843, 131844, 1705733, 6428422, 5378823, 6493184, 2294785, 3344386, 2295811, 1246212, 2294789, 196614, 7542799, 2820352, 1770753, 2820354, 196867, 721156, 2820357, 5969158, 196871, 2296320, 197121, 197122, 2820611, 3870212, 4919813, 197126, 1246727, 721664, 721665, 1246978, 197379, 721668, 2820869, 197382, 2820871];
                }
                return [-1, 1, 2, 3673091, 4, 4197381, 1049606, 7, 4722944, 1049857, 258, 259, 3148036, 261, 3673350, 5247239, 512, 513, 4197890, 1574403, 1050116, 2099717, 3148294, 5772807, 5247744, 4198145, 770, 771, 3673860, 773, 3149574, 4723463, 65536, 65537, 3213314, 2689027, 4262916, 3738629, 4262918, 3738631, 65792, 65793, 2689282, 65795, 65796, 3738885, 3213574, 3213575, 1639936, 66049, 3213826, 4788739, 66052, 3213829, 2689542, 2689543, 4263680, 66305, 2164482, 4788995, 66308, 3739397, 1640198, 590599, 4328448, 1180673, 3804162, 131075, 131076, 4852741, 655366, 655367, 131328, 4328705, 3279106, 4854019, 4854020, 1705221, 1705222, 131335, 3804672, 5378561, 4854274, 131587, 4853252, 4854277, 131590, 131591, 1180416, 2755329, 131842, 131843, 131844, 1705733, 4854534, 4329223, 4919296, 1770497, 4393986, 3869699, 1246212, 2820101, 196614, 5443591, 4394240, 2295041, 4394242, 196867, 1245444, 2820357, 4919558, 196871, 2296320, 197121, 197122, 4394499, 3870212, 3870213, 197126, 2296327, 721664, 1246977, 1771266, 197379, 1771268, 3870469, 197382, 2296583];
            }
            if (frame < 8) {
                if (frame < 6) {
                    return [-1, 1, 2, 5246979, 524292, 5246981, 1573894, 7, 3673344, 1049857, 524546, 259, 4197636, 261, 4722950, 3673351, 512, 513, 3673602, 1574403, 1574404, 2624005, 4722182, 3673607, 3673856, 3673857, 770, 771, 4198148, 773, 4198150, 4198151, 65536, 65537, 2689026, 2689027, 4788228, 4788229, 3738630, 4788231, 65792, 65793, 1639682, 65795, 65796, 4263173, 3738886, 3738887, 2164224, 66049, 3214850, 5837315, 66052, 2165253, 3213830, 3213831, 3739392, 66305, 2689794, 4788995, 66308, 3739397, 1640198, 1115911, 3804160, 1704961, 2754562, 131075, 131076, 5378053, 131078, 655367, 131328, 4328705, 4854018, 3804419, 3280132, 1705221, 1705222, 131335, 3279360, 3804673, 5378562, 131587, 4328964, 3804677, 131590, 131591, 1181440, 4329217, 131842, 131843, 131844, 2230021, 3279622, 3279623, 3344384, 1246209, 5443586, 4919299, 1770500, 2820101, 196614, 3345415, 5443840, 2295041, 5443842, 196867, 1246468, 2295045, 4394246, 196871, 2296320, 197121, 197122, 5444099, 4394500, 2296325, 197126, 3345927, 721664, 1246977, 1771266, 721667, 2295556, 4394757, 197382, 2295559];
                }
                if (frame < 7) {
                    return [-1, 1, 2, 6820875, 1049604, 5772293, 1573894, 7, 2623744, 1049857, 524546, 259, 5247236, 261, 6296838, 2099463, 512, 513, 3673602, 1050115, 1574404, 3149317, 5772806, 2098695, 1574656, 3673857, 770, 771, 4723460, 773, 5247750, 3148551, 65536, 65537, 1639426, 2689027, 4788228, 5837829, 3213318, 5312519, 65792, 65793, 1114370, 65795, 65796, 4263173, 3738886, 4263175, 2164224, 66049, 3214850, 6362627, 66052, 1639941, 3213830, 3213831, 2689792, 66305, 3739394, 4263683, 66308, 3215109, 1640198, 1115911, 3278848, 2230273, 1180674, 131075, 131076, 5902341, 131078, 1180679, 131328, 4328705, 6427906, 2754819, 2230532, 2229509, 1180934, 131335, 2755072, 2230785, 6428162, 131587, 4328964, 3279365, 131590, 131591, 1705728, 5903105, 131842, 131843, 131844, 2230021, 2230022, 2230023, 1770496, 720897, 6493186, 5968899, 1770500, 3344389, 196614, 1770503, 7017736, 2295041, 6493442, 196867, 1770756, 1770757, 3344646, 196871, 2296320, 197121, 197122, 6493699, 4394500, 1246725, 197126, 4394503, 721664, 1771265, 2295554, 721667, 2820868, 4920069, 197382, 1771271];
                }
                return [-1, 1, 2, 5246979, 2623492, 4722693, 2623494, 7, 2623744, 1049857, 1049858, 259, 5247236, 524549, 5247238, 2098439, 512, 513, 3673602, 1574403, 2624004, 4197893, 4723206, 4197895, 3673856, 3673857, 770, 771, 4198148, 773, 4198150, 4198151, 65536, 65537, 1639426, 2689027, 4262916, 4788229, 4787206, 4262919, 65792, 65793, 2163970, 65795, 65796, 4263173, 3738886, 4263175, 1639936, 66049, 4263426, 5313027, 66052, 3213829, 3739142, 3739143, 2689792, 66305, 4788994, 3739395, 66308, 2689797, 1640198, 2164487, 4328448, 2229249, 1180674, 655363, 131076, 5378053, 131078, 2230279, 131328, 4328705, 4852994, 2754819, 3804420, 3280133, 1180934, 131335, 2755072, 3804673, 4854274, 131587, 3804676, 4328965, 131590, 131591, 3279616, 4853505, 131842, 131843, 131844, 2231045, 4329222, 2231047, 3344384, 720897, 5443586, 4393987, 2820100, 3869701, 196614, 2820103, 5443840, 2295041, 5443842, 196867, 1770756, 3344645, 3345670, 196871, 2820608, 197121, 197122, 4919811, 4394500, 2295301, 197126, 4919815, 1246976, 1771265, 3345154, 721667, 3345156, 4919045, 197382, 2820871];
            }
            if (frame < 9) {
                return [-1, 1, 2, 3673091, 3673092, 3673093, 3147782, 7, 2098432, 1049857, 1574146, 259, 5247236, 1049861, 4197638, 1574151, 512, 513, 4197890, 1574403, 3149316, 5247493, 3673606, 6297095, 5772032, 4198145, 770, 771, 3148548, 773, 3149574, 5773063, 65536, 65537, 1115138, 2163715, 3214340, 3738629, 5837830, 3738631, 65792, 65793, 3213570, 65795, 65796, 4263173, 3214598, 4263175, 1639936, 66049, 5313026, 4263427, 66052, 4787717, 4263430, 4263431, 2165504, 66305, 5837570, 3214083, 66308, 2164485, 1640198, 2689799, 5902336, 2229249, 655362, 655363, 131076, 4853765, 131078, 3804167, 131328, 3804417, 2754818, 2754819, 5902596, 4854021, 1180934, 131335, 2755072, 4854273, 3804674, 131587, 2755076, 5378565, 131590, 131591, 4854528, 3280641, 131842, 131843, 656132, 2755333, 6428422, 2231047, 4393984, 720897, 3869698, 2820099, 3869700, 3869701, 196614, 4393991, 3869952, 2295041, 4394242, 196867, 1770756, 4394245, 3869958, 196871, 2820608, 197121, 721410, 3344899, 3870212, 3344901, 197126, 4919815, 1771264, 1771265, 3870466, 1245955, 3345156, 4394757, 197382, 4394759];
            }
            if (frame < 10) {
                return [-1, 1, 2, 2098179, 5246980, 2099205, 3673094, 7, 1574144, 1048833, 1574146, 259, 5247236, 1574149, 3148038, 1574151, 512, 513, 4197890, 1574403, 4197892, 5772805, 2099718, 8396303, 7346952, 4198145, 770, 771, 2624260, 773, 2099974, 6822671, 65536, 65537, 1115138, 1639427, 2689028, 2689029, 7411726, 2689031, 65792, 65793, 4788482, 65795, 65796, 3738885, 3213574, 4263175, 1639936, 66049, 6362626, 3213827, 66052, 5838341, 4788742, 4263431, 2164480, 66305, 6362882, 2689795, 590596, 1115909, 1640198, 3739399, 6951944, 2229249, 655362, 655363, 131076, 4328453, 131078, 4853767, 131328, 3804417, 1180930, 2230531, 7477516, 6427909, 1180934, 131335, 2755072, 6428161, 2755074, 131587, 1705476, 6952461, 131590, 131591, 6428416, 2231041, 131842, 131843, 656132, 2755333, 8527630, 2231047, 5967872, 196609, 2820098, 720899, 4393988, 4393989, 196614, 5967879, 2295040, 2295041, 3344642, 196867, 1770756, 5443845, 4394246, 196871, 3344896, 197121, 721410, 1771011, 3870212, 4394501, 197126, 4919815, 1771264, 1771265, 4920066, 1246979, 3870468, 3870469, 197382, 5444359];
            }
            return [-1, 1, 2, 2099203, 4721668, 3673093, 3673094, 7, 3148032, 524545, 1574146, 259, 4197636, 1574149, 2623750, 2623751, 512, 513, 3149314, 2624003, 4723204, 4723205, 4197894, 5772807, 6297344, 4722433, 770, 771, 4198148, 773, 2099974, 5247751, 65536, 589825, 2163714, 2164739, 2164740, 2164741, 5312518, 2163719, 590080, 65793, 5312770, 65795, 65796, 4263173, 2689286, 3738887, 1639936, 66049, 5837314, 2689539, 590340, 4263429, 3739142, 4263431, 3214080, 66305, 4788994, 3739395, 590596, 1114885, 1640198, 4263687, 5378048, 3804161, 655362, 1180675, 131076, 3278853, 131078, 4328455, 131328, 3279105, 3279106, 3804419, 5378308, 5902597, 1180934, 131335, 2755072, 5903873, 3279362, 131587, 1705476, 5378565, 131590, 131591, 4854528, 2755329, 131842, 131843, 2230020, 2755333, 5904134, 3279623, 5968896, 196609, 4393986, 2295811, 4919300, 4393989, 196614, 6493191, 3869952, 1770753, 3344642, 196867, 2295044, 3869957, 3869958, 196871, 3344896, 197121, 1246722, 3870211, 3345924, 3870213, 197126, 3870215, 2820864, 1771265, 4920066, 1771267, 3346180, 3345157, 721670, 4394759];
        }
        if (frame < 17) {
            if (frame < 14) {
                if (frame < 12) {
                    return [-1, 1, 2, 2623491, 3673092, 4722693, 3673094, 7, 4722944, 524545, 1574146, 259, 3149060, 2098437, 1574150, 3673351, 512, 513, 2099714, 3149315, 4723204, 4197893, 5771782, 3673607, 5247744, 4723457, 770, 771, 6297348, 773, 2099974, 3673863, 65536, 1114113, 2689026, 2689027, 2163716, 2164741, 3738630, 1639431, 1639680, 65793, 5312770, 65795, 65796, 5312773, 2689286, 2689287, 1639936, 66049, 5313026, 1639939, 590340, 2689541, 2689542, 3739143, 4263680, 66305, 3739394, 4263683, 590596, 590597, 1640198, 4263687, 4328448, 5378049, 655362, 1704963, 655364, 2229253, 131078, 3278855, 131328, 2754817, 4854018, 5378307, 3279108, 4854021, 1180934, 131335, 2755072, 5902849, 3804674, 131587, 1181188, 3804677, 131590, 131591, 3804928, 2755329, 131842, 131843, 3279620, 2755333, 3804934, 3804935, 5968896, 196609, 6493186, 3869699, 5443588, 3869701, 196614, 6493191, 5969152, 1770753, 3345666, 196867, 2295044, 2820357, 3345670, 196871, 3344896, 197121, 1771010, 5968387, 3344900, 3870213, 197126, 2296327, 3870464, 1771265, 5444354, 2296579, 3345156, 2295557, 721670, 3346183];
                }
                if (frame < 13) {
                    return [-1, 1, 2, 3147779, 2623492, 6296581, 3673094, 7, 5772544, 524545, 1574146, 259, 2623748, 2099461, 1049862, 5247239, 512, 513, 1050114, 4197891, 4723204, 3148293, 7346702, 1050119, 4198144, 4723457, 770, 771, 7871244, 773, 2099974, 2098951, 65536, 1115137, 3738626, 3213315, 1639428, 2163717, 2163718, 1115143, 2164992, 65793, 5838082, 65795, 65796, 5837061, 2164998, 1639687, 2164224, 66049, 4788738, 1115651, 1115652, 1115653, 1639942, 3739143, 5313280, 66305, 2164482, 5313283, 1114884, 66309, 1640198, 4788999, 3278848, 6951945, 131074, 1704963, 1179652, 1179653, 131078, 2754567, 131328, 2229505, 6427906, 6427907, 1180932, 4328709, 1179910, 131335, 2755072, 5378561, 4328962, 131587, 1180164, 2229765, 131590, 131591, 2230016, 2755329, 131842, 131843, 4329220, 2755333, 1181446, 4854535, 6493184, 196609, 8592394, 4919299, 5443588, 3869701, 196614, 7018511, 8067336, 1246465, 3869954, 196867, 2296068, 1246469, 3344646, 196871, 3344896, 197121, 2296322, 8067595, 2820612, 3345925, 197126, 1245703, 4394752, 1246977, 5444354, 3345155, 3345156, 1246981, 1246982, 2296583];
                }
                return [-1, 1, 2, 4197379, 2623492, 6296581, 3147782, 7, 4722944, 257, 1574146, 259, 2099460, 2099461, 1574150, 5247239, 524800, 513, 524802, 3149315, 3673604, 3673605, 6297094, 2624007, 3148544, 3673857, 525058, 771, 5773060, 773, 3148550, 2624263, 65536, 2164737, 4262914, 2689027, 2689028, 2689029, 1639430, 589831, 3738880, 65793, 4263170, 65795, 65796, 4263173, 3213574, 1115399, 1639936, 66049, 3739138, 3213827, 1639940, 3214853, 2689542, 2689543, 4263680, 590593, 2165506, 5313283, 1115908, 66309, 2689798, 4788999, 2754560, 5378049, 131074, 3278851, 1180676, 1180677, 131078, 3278855, 131328, 3279105, 4852994, 6427907, 3804420, 3279109, 1180934, 131335, 2755072, 4328961, 5378562, 131587, 2229764, 3804677, 131590, 131591, 3804928, 3804929, 131842, 131843, 4329220, 2231045, 3280646, 3280647, 5443584, 196609, 6493186, 3869699, 4919300, 2820101, 196614, 5443591, 6493440, 1245441, 4919554, 196867, 2820356, 2820357, 4919558, 196871, 3344896, 197121, 2820610, 7019019, 3870212, 2820613, 197126, 2296327, 3870464, 1246977, 4394754, 3870467, 2820868, 1771269, 2820870, 2296583];
            }
            if (frame < 15) {
                return [-1, 1, 2, 5771267, 2623492, 5772293, 2099206, 7, 4197632, 257, 1574146, 259, 1574148, 2099461, 2623750, 5772551, 1050112, 513, 524802, 2624003, 2624004, 3673605, 5247494, 4197895, 2099968, 2624257, 1049346, 525059, 3673860, 773, 3673862, 3673863, 65536, 3213313, 4788226, 2689027, 3738628, 3738629, 1639430, 589831, 4788480, 65793, 2689282, 65795, 65796, 3213573, 3738886, 1114375, 1639936, 66049, 2689538, 4788739, 2164228, 5837317, 3739142, 2164231, 2689792, 590593, 2689794, 5313283, 1115908, 66309, 3214086, 4263687, 2229248, 3804161, 131074, 4853763, 1704964, 1180677, 131078, 4328455, 131328, 3804417, 2754818, 6952195, 6427908, 1705221, 1180934, 131335, 2755072, 2755073, 5903874, 131587, 3279364, 5378565, 131590, 131591, 5903104, 4854529, 131842, 656131, 4329220, 2230021, 5903110, 2231047, 4393984, 196609, 4393986, 2820099, 3869700, 1770501, 720902, 3344391, 4919552, 721153, 6493442, 196867, 3345668, 3869957, 6493446, 196871, 3344896, 197121, 2820610, 6493699, 5444100, 1771013, 197126, 3870215, 3345152, 1246977, 3345154, 4920067, 2820868, 1771269, 4394758, 2296583];
            }
            if (frame < 16) {
                return [-1, 1, 2, 6821899, 2099204, 5771269, 1573894, 7, 3148032, 257, 1049858, 259, 1574148, 2099461, 3148038, 6296839, 1574400, 513, 514, 1574403, 1050116, 4197893, 4723206, 6297095, 1050368, 1050369, 1050370, 1050371, 1574660, 773, 4723462, 4198151, 65536, 4262913, 5312514, 2689027, 4262916, 4262917, 1115142, 589831, 6362368, 65793, 590082, 65795, 65796, 2163973, 4263174, 590087, 1639936, 66049, 1639938, 6362627, 2689540, 7936525, 4788742, 1115655, 1640192, 1114881, 2689794, 5313283, 1115908, 66309, 3739398, 4263687, 1704960, 2754561, 131074, 5903363, 1704964, 1704965, 131078, 4853767, 131328, 4854017, 1179906, 6952203, 8527116, 655621, 1180934, 655623, 2755072, 1181185, 6953482, 131587, 4328964, 6952453, 131590, 131591, 7478024, 5378817, 131842, 656131, 4329220, 1705733, 8002318, 1181447, 3345408, 196609, 2294786, 1246211, 2820100, 720901, 720902, 1770503, 2820352, 196865, 7543050, 196867, 4394244, 5443845, 8067342, 196871, 3344896, 197121, 2820610, 5444099, 6493700, 1245701, 197126, 4919815, 2296576, 1245953, 1771266, 5969667, 2296580, 2295557, 5444358, 2296583];
            }
            return [-1, 1, 2, 6820875, 2623492, 4197381, 1049606, 7, 2623744, 257, 1574146, 259, 1049860, 2623749, 4197638, 6296839, 3148288, 513, 514, 1050115, 1574404, 5247493, 3673606, 6297095, 2624256, 1050369, 2098946, 2099971, 2624260, 773, 3673862, 5247751, 589824, 3738625, 4262914, 1639427, 4788228, 3214341, 2689030, 65543, 5312768, 65793, 2164994, 65795, 65796, 3738885, 4263174, 1115399, 2165248, 66049, 4263426, 5313027, 3739140, 5837317, 3739142, 2689543, 2165504, 590593, 3739394, 3739395, 1115908, 66309, 2689798, 3739399, 1704960, 3279873, 131074, 4853763, 1704964, 2754565, 131078, 4853767, 131328, 3804417, 3804418, 5903619, 6953228, 2754821, 1705222, 1180935, 2755072, 2230785, 5378562, 131587, 4328964, 5378565, 131590, 131591, 6428416, 5903105, 131842, 1181443, 3804932, 1181445, 6952718, 2231047, 2820096, 196609, 2820098, 2820099, 2820100, 720901, 1246214, 1770503, 3344640, 196865, 7017730, 196867, 3344644, 3869957, 5968134, 196871, 3344896, 197121, 2820610, 4394499, 4919812, 2820613, 197126, 4394503, 2820864, 1245953, 1771266, 5444355, 2820868, 2820869, 5444358, 2820871];
        }
        if (frame < 20) {
            if (frame < 18) {
                return [-1, 1, 2, 6820867, 3147780, 3147781, 1048582, 7, 2623744, 257, 2098434, 259, 1049860, 2623749, 4722950, 6296839, 4197888, 513, 514, 1049091, 1574404, 6297093, 2624006, 6822415, 4198144, 525057, 2624258, 3673859, 3673860, 773, 2099974, 6297351, 589824, 3214337, 2689026, 1115139, 4788228, 2164741, 3738630, 65543, 4263168, 590081, 3738882, 65795, 65796, 5312773, 3738886, 2164999, 2689536, 66049, 6362626, 3739139, 4263428, 3739141, 2689542, 3739143, 3214080, 590593, 4788994, 2689795, 1115908, 66309, 1640198, 3739399, 2230272, 4328449, 131074, 3804163, 1704964, 4328453, 131078, 5378055, 131328, 2230529, 6427906, 5378307, 5378308, 4328709, 2230534, 1705223, 2755072, 3804673, 3280386, 131587, 4854276, 3804677, 131590, 131591, 5903104, 5904129, 131842, 1181443, 3279620, 656133, 5904134, 3280647, 2294784, 196609, 3869698, 4393987, 2820100, 720901, 1770502, 1770503, 3345664, 196865, 5969154, 196867, 2296068, 2820357, 3869958, 196871, 3344896, 197121, 2820610, 2820611, 3344900, 4394501, 197126, 3344903, 3345152, 1245953, 1771266, 4394755, 2820868, 3870469, 5444358, 3346183];
            }
            if (frame < 19) {
                return [-1, 1, 2, 6296579, 3148804, 1573893, 524294, 7, 2099456, 257, 2623746, 259, 1049860, 3148037, 5771526, 6296839, 5772800, 513, 514, 524803, 2098692, 7346701, 1574406, 7346703, 5247744, 769, 3673858, 4723459, 4723460, 773, 1050374, 7346959, 1115136, 3213313, 1639426, 589827, 4788228, 1115141, 4788230, 65543, 3213568, 590081, 5312770, 65795, 65796, 7411981, 3738886, 3213575, 3213824, 66049, 8461834, 2689539, 5313028, 1639941, 1639942, 4788743, 4263680, 590593, 6362882, 1640195, 1115908, 66309, 590598, 3214087, 2754560, 5378049, 131074, 2754563, 1704964, 5903365, 131078, 5902343, 655616, 1179905, 9051402, 4854019, 3804420, 6427909, 2754822, 2754823, 2755072, 4854273, 1705474, 131587, 4854276, 2229765, 131590, 131591, 4854528, 6428417, 131842, 1705731, 2755332, 656133, 4854534, 4854535, 1770496, 196609, 4393986, 5968899, 2295812, 196613, 2295814, 1770503, 3869952, 196865, 4919554, 721155, 1246468, 1246469, 1770758, 196871, 2820608, 197121, 2820610, 1246723, 1771012, 5968389, 197126, 2820615, 3870464, 1245953, 1246978, 3870467, 2820868, 4920069, 5968646, 4394759];
            }
            return [-1, 1, 2, 5246979, 3673092, 1049605, 1573894, 7, 3673344, 257, 2623746, 259, 1049860, 2623749, 5772550, 6296839, 5771776, 513, 514, 524803, 3148292, 5772805, 2624006, 5771783, 6297344, 769, 3673858, 4723459, 5772036, 773, 2624262, 5773063, 1115136, 2689025, 1639426, 589827, 3738628, 2164741, 5837830, 65543, 3738880, 2163969, 4788482, 65795, 65796, 5837061, 2689286, 3738887, 2164224, 66049, 6886922, 2689539, 4788740, 3213829, 2689542, 3213831, 3739392, 590593, 4787970, 3214083, 1115908, 66309, 590598, 3214087, 3278848, 5902337, 131074, 3804163, 2229252, 5378053, 131078, 5378055, 1180928, 655617, 6427906, 3804419, 3804420, 5378309, 2754822, 3279111, 2755072, 5903873, 2230786, 131587, 3804676, 1705477, 131590, 131591, 4329216, 5904129, 131842, 1705731, 2755332, 131845, 4329222, 3804935, 1246208, 196609, 5443586, 4393987, 3344388, 196613, 2820102, 2820103, 4919552, 196865, 3869954, 721155, 2295044, 2820357, 2820358, 196871, 2295296, 197121, 2820610, 2295299, 2820612, 3870213, 197126, 2820615, 3346176, 1246977, 2820866, 3345155, 2820868, 3870469, 4920070, 3345159];
        }
        if (frame < 21) {
            return [-1, 1, 2, 4197379, 4197380, 1049605, 2623494, 7, 4722944, 257, 2623746, 259, 1049860, 2098437, 6296838, 6296839, 5247488, 524801, 514, 515, 4197892, 4197893, 3673606, 3673607, 6821640, 769, 3149570, 4723459, 6297348, 773, 3673862, 4198151, 1115136, 2689025, 1639426, 65539, 2689028, 3213317, 6886414, 65543, 3738880, 3214593, 4263170, 590083, 65796, 3738885, 2164998, 4263175, 1115648, 66049, 4788738, 2689539, 4788740, 4788741, 3214854, 1639943, 3214080, 590593, 3214082, 4263683, 1114884, 66309, 66310, 2689799, 3804160, 5903361, 131074, 4853763, 2230276, 4328453, 131078, 5378055, 1705216, 655617, 4328706, 3279107, 3279108, 4328709, 2754822, 4328711, 2755072, 6952449, 3279362, 655875, 2230788, 1181189, 131590, 131591, 3804928, 5904129, 131842, 1705731, 2755332, 131845, 3279622, 2755335, 1246208, 196609, 6493186, 2820099, 3869700, 196613, 2820102, 3869703, 5969152, 196865, 2820354, 1246467, 3344644, 4394245, 4394246, 196871, 1771008, 197121, 2296322, 2820611, 3870212, 2295301, 197126, 2820615, 3345152, 1771265, 4394754, 2820867, 2820868, 3345157, 4394758, 2296583];
        }
        if (frame < 22) {
            return [-1, 1, 2, 3148803, 4722692, 524293, 3148806, 7, 5772544, 257, 2623746, 259, 1048836, 1049861, 6296838, 5772551, 5247488, 524801, 514, 515, 5247492, 2624005, 4197894, 2098695, 7346952, 769, 3148546, 4723459, 7346956, 773, 5247750, 2624263, 1115136, 2689025, 1115138, 65539, 1639428, 4262917, 7411726, 65543, 4263168, 4788481, 3738882, 590083, 65796, 2164997, 1639686, 4788487, 66048, 66049, 2689538, 2165251, 4263428, 6362629, 4263430, 590343, 2165504, 590593, 1640194, 5837571, 590596, 66309, 66310, 2689799, 4853760, 6427649, 131074, 5378051, 2230276, 3804165, 131078, 5378055, 2754816, 131329, 1705218, 2229507, 2754820, 3279109, 2230534, 4854023, 2755072, 7477769, 3804674, 655875, 1181188, 655877, 131590, 131591, 3279616, 5903105, 131842, 1705731, 2755332, 131845, 2755334, 1705735, 1246208, 196609, 7542794, 1245187, 4393988, 196613, 3344390, 5443591, 7543048, 196865, 2295042, 1770755, 3869956, 5443845, 5969158, 196871, 721408, 197121, 2295298, 3344899, 4919812, 197125, 721414, 2820615, 3345152, 1771265, 5444354, 2296579, 2296580, 2820869, 3870470, 1246983];
        }
        return [-1, 1, 2, 2623491, 4722692, 524293, 3673094, 7, 4722944, 257, 2098434, 259, 524548, 1574149, 6296838, 5247239, 4723200, 524801, 514, 515, 4197892, 3149317, 5247494, 2624007, 5773056, 769, 3148546, 4723459, 5247748, 773, 3673862, 2098951, 1115136, 3213313, 2689026, 65539, 1639428, 3214341, 7411726, 65543, 4788480, 4788481, 3213570, 590083, 65796, 2163973, 2689286, 3738887, 66048, 66049, 3213826, 3214851, 4787716, 4788741, 3213830, 66055, 2689792, 1640193, 2689794, 4263683, 590596, 66309, 66310, 2689799, 4853760, 5378049, 131074, 5378051, 2230276, 2754565, 131078, 4853767, 2754816, 131329, 3279106, 1705219, 4328708, 2754821, 1705222, 4854023, 2230784, 6952457, 4854274, 1705475, 1181188, 131589, 131590, 131591, 3804928, 5378817, 131842, 1705731, 2755332, 131845, 3804934, 2231047, 1246208, 196609, 5968898, 2820099, 4393988, 196613, 3344390, 5967879, 6493440, 196865, 2296066, 3344643, 2820356, 4394245, 5968134, 196871, 721408, 197121, 2295298, 4394499, 4919812, 2295301, 1246726, 3344903, 3345152, 2295553, 4920066, 2820867, 2295556, 2296581, 3870470, 2296583];
    }
    if (frame < 34) {
        if (frame < 28) {
            if (frame < 25) {
                if (frame < 24) {
                    return [-1, 1, 2, 1573891, 5246980, 5, 3673094, 7, 3148032, 257, 1574146, 259, 524548, 2098437, 5772550, 5247239, 4197888, 1050113, 514, 515, 3148292, 4197893, 5772806, 3148295, 4198144, 769, 3148546, 4198147, 3673860, 773, 2624262, 1050375, 1639424, 3213313, 3738626, 65539, 1115140, 2689029, 7411726, 65543, 5312768, 4788481, 2689282, 590083, 65796, 1639685, 3738886, 2689287, 66048, 66049, 3213826, 4787715, 4788740, 3213829, 2165254, 66055, 2689792, 2689793, 3739394, 3214083, 590596, 66309, 66310, 2689799, 5378048, 4853761, 131074, 5378051, 2230276, 1704965, 131078, 4328455, 2754816, 131329, 4328706, 1180931, 5903620, 2754821, 655622, 5378311, 2229760, 5903873, 5902850, 2755075, 1705476, 131589, 131590, 131591, 4854528, 4854529, 656130, 1705731, 3279620, 131845, 5378822, 3279623, 1246208, 196609, 4393986, 4393987, 3869700, 196613, 3344390, 6493191, 5443840, 196865, 2820354, 4919555, 1770756, 3344645, 5443846, 196871, 197120, 721409, 2295298, 5444099, 4919812, 3870213, 2295302, 3870215, 3345152, 2295553, 4920066, 2820867, 1771268, 2296581, 3870470, 3345159];
                }
                return [-1, 1, 2, 1049603, 5246980, 5, 4197382, 7, 2098432, 257, 1048834, 259, 524548, 2623749, 5771526, 4722951, 3673600, 1050113, 514, 515, 2099716, 5247493, 6297094, 3673607, 2624256, 769, 3148546, 4198147, 2098948, 773, 1574662, 525063, 1639424, 3213313, 4788226, 65539, 589828, 1639429, 7411726, 65543, 6362368, 4263169, 2163970, 1115395, 65796, 1639685, 5312774, 1639687, 66048, 66049, 3213826, 5837315, 4788740, 1639941, 1639942, 66055, 2689792, 3739393, 4788994, 1640195, 590596, 66309, 66310, 2689799, 5903360, 4328449, 131074, 5378051, 2229252, 655365, 131078, 3279879, 3279104, 131329, 5378306, 655619, 7477516, 2229509, 131334, 5378311, 1705472, 4854273, 6952450, 3804675, 2229764, 131589, 131590, 131591, 5378816, 4854529, 656130, 1705731, 3280644, 131845, 6428422, 3804935, 1246208, 196609, 2295810, 5968899, 3869700, 196613, 3344390, 7018511, 4919552, 196865, 2820354, 6493443, 721156, 1770757, 5443846, 196871, 197120, 721409, 2295298, 6493699, 4919812, 5444101, 2820614, 3870215, 3346176, 2296577, 4394754, 3346179, 1771268, 2295557, 3870470, 4394759];
            }
            if (frame < 26) {
                return [-1, 1, 2, 524291, 5771268, 5, 3147782, 7, 2623744, 257, 524546, 524547, 524548, 2098437, 4722950, 3673351, 4197888, 1574401, 514, 515, 2098692, 5247493, 5772806, 4723207, 2098944, 769, 3148546, 4198147, 3148548, 773, 2099974, 525063, 1115136, 3213313, 4262914, 65539, 589828, 2164741, 5837830, 65543, 5838080, 4263169, 3213570, 1115395, 65796, 1115397, 4263174, 1639687, 66048, 66049, 4263426, 4263427, 5313028, 1639941, 1115654, 66055, 3214080, 3739393, 4788994, 1640195, 590596, 66309, 66310, 2689799, 5903360, 4328449, 131074, 4853763, 2229252, 1704965, 131078, 3804167, 3279104, 131329, 5378306, 655619, 5903620, 3279109, 131334, 5378311, 1181184, 4328961, 4854274, 3804675, 3279364, 131589, 131590, 131591, 5378816, 4329217, 656130, 1705731, 3279620, 131845, 5904134, 3279623, 1246208, 196609, 1770498, 4919299, 2820100, 196613, 2820102, 5968903, 4394240, 196865, 3869954, 5443843, 721156, 2820357, 4919558, 196871, 197120, 2295297, 2295298, 5969411, 3870212, 3870213, 3345926, 3344903, 3346176, 2295553, 3346178, 3870467, 1246980, 2820869, 3870470, 3345159];
            }
            if (frame < 27) {
                return [-1, 1, 2, 524291, 5772292, 5, 2099206, 524295, 3673344, 257, 524546, 1049859, 524548, 1574149, 3673350, 3148039, 4723200, 2098689, 514, 515, 1574404, 5247493, 5247494, 5772807, 1574656, 769, 3148546, 4198147, 4198148, 525061, 3148550, 775, 1115136, 3213313, 3738626, 65539, 65540, 2689029, 4262918, 65543, 5837056, 4263169, 4263170, 1115395, 65796, 590085, 3213574, 1115399, 66048, 66049, 5313026, 3213827, 5313028, 1639941, 1115654, 66055, 3215104, 4263681, 4263682, 1115907, 66308, 66309, 66310, 2689799, 5903360, 4328449, 131074, 4328451, 2229252, 2754565, 131078, 3804167, 3280128, 131329, 4854018, 655619, 4328708, 4328709, 131334, 5378311, 1180160, 3804673, 3279362, 3804675, 4328964, 131589, 131590, 131591, 5378816, 4329217, 1181442, 1705731, 3279620, 131845, 5903110, 2755335, 1245184, 196609, 1246210, 3344387, 2295812, 196613, 2820102, 4919303, 4394240, 196865, 4394242, 4919555, 196868, 3869957, 4394246, 196871, 197120, 3344897, 2296322, 5968387, 3344900, 2296325, 4394502, 2820615, 3346176, 1771265, 2296578, 4920067, 721668, 3345157, 3870470, 2820871];
            }
            return [-1, 1, 2, 524291, 5772292, 5, 1049606, 1048583, 4722944, 257, 258, 1574147, 524548, 1049861, 2623750, 2623751, 5247488, 2099713, 514, 515, 1574404, 5771781, 5247494, 6821383, 1050368, 769, 3148546, 4198147, 4723460, 525061, 4198150, 775, 1115136, 3214337, 3738626, 65539, 65540, 3213317, 3213318, 65543, 5312768, 4263169, 5312770, 1115395, 65796, 65797, 2164998, 1115399, 66048, 66049, 6362626, 2164227, 5313028, 1639941, 590342, 66055, 3739392, 4787969, 3739394, 590595, 66308, 66309, 66310, 2689799, 6427648, 4328449, 131074, 3804163, 2230276, 3278853, 131078, 3804167, 3804416, 131329, 4854018, 131331, 3279108, 5903621, 131334, 4854023, 655872, 2755073, 1705474, 3804675, 5378564, 131589, 131590, 131591, 5378816, 3804929, 1181442, 1705731, 3279620, 131845, 5378822, 2231047, 720896, 196609, 1246210, 1770499, 1770500, 196613, 2820102, 3869703, 3869952, 196865, 4919554, 4394243, 196868, 4918533, 3345670, 196871, 197120, 4394497, 2296322, 5444099, 2295300, 1245701, 4919814, 2295303, 3346176, 1771265, 1246978, 5444355, 721668, 3870469, 4394758, 1771271];
        }
        if (frame < 31) {
            if (frame < 29) {
                return [-1, 1, 2, 524291, 5772292, 5, 1049606, 1048583, 4197632, 257, 258, 2623747, 260, 524549, 2098438, 1574151, 5771776, 2624001, 514, 515, 2624004, 5247493, 4723206, 5772807, 525056, 769, 3149570, 4198147, 4723460, 1050373, 3673862, 775, 1115136, 3213313, 2689026, 65539, 65540, 3213317, 2164742, 65543, 4788480, 4263169, 4263170, 1115395, 65796, 65797, 2164998, 1639687, 66048, 66049, 5313026, 2689539, 4788740, 1115653, 590342, 66055, 3214080, 3214081, 3214082, 590595, 66308, 66309, 66310, 2689799, 5378048, 4853761, 131074, 4328451, 1704964, 3804165, 131078, 3804167, 3280128, 131329, 4328706, 655619, 2754820, 4854021, 131334, 4328711, 131584, 3279361, 1705474, 4328963, 4328964, 131589, 131590, 655879, 5378816, 3804929, 2230018, 1705731, 3279620, 131845, 4854534, 2755335, 720896, 196609, 720898, 2820099, 1246212, 196613, 2820102, 3344391, 4394240, 196865, 4919554, 4394243, 196868, 3869957, 4394246, 196871, 197120, 4919809, 2296322, 4919811, 3344900, 1771013, 4394502, 2820615, 3346176, 1246977, 1771266, 4920067, 721668, 3870469, 4394758, 2820871];
            }
            if (frame < 30) {
                return [-1, 1, 2, 3, 5772292, 5, 1048582, 1048583, 3673344, 257, 258, 3148035, 260, 524549, 1049862, 1049863, 5772800, 2624001, 514, 515, 3673604, 4723205, 4197894, 4723207, 525056, 769, 3673858, 4198147, 4723460, 1574661, 3148550, 775, 1115136, 3213313, 2163714, 65539, 65540, 2689029, 1639430, 65543, 4263168, 4788481, 3738882, 1115395, 65796, 65797, 2164998, 2689287, 66048, 66049, 3739138, 3739139, 4263428, 590341, 590342, 66055, 2689792, 2165505, 3214082, 66307, 66308, 66309, 66310, 2689799, 4328448, 4853761, 131074, 4328451, 1704964, 4853765, 131078, 3804167, 3279104, 131329, 3804418, 655619, 2230532, 3804421, 131334, 3804423, 131584, 3804673, 1181186, 4853251, 3804676, 131589, 131590, 655879, 4854528, 3804929, 2755330, 2230019, 3280644, 131845, 4854534, 2755335, 720896, 196609, 720898, 3869699, 1246212, 196613, 2820102, 2295815, 4919552, 196865, 4919554, 3869955, 196868, 3344645, 4918534, 196871, 197120, 5444097, 2296322, 4394499, 4394500, 2820613, 4394502, 3870215, 3345152, 721665, 2296578, 4920067, 197380, 3870469, 4394758, 3345159];
            }
            return [-1, 1, 2, 3, 5772292, 5, 524294, 1048583, 3673344, 257, 258, 4197635, 260, 261, 524550, 524551, 5772800, 2624001, 514, 515, 4197892, 4197893, 3673606, 3673607, 525056, 769, 3673858, 4723459, 4723460, 2098949, 2624262, 775, 1115136, 3213313, 1639426, 65539, 65540, 2689029, 589830, 65543, 3738880, 5312769, 2689282, 1115395, 65796, 65797, 2164998, 3214599, 66048, 66049, 2689538, 4263427, 3739140, 66053, 66054, 66055, 2164480, 1115905, 2689794, 66307, 66308, 66309, 66310, 2689799, 3804160, 5378049, 131074, 4328451, 1180676, 5378053, 131078, 3804167, 3279104, 131329, 3804418, 655619, 1705220, 2230533, 131334, 3280135, 131584, 4328961, 1181186, 4854275, 3279364, 131589, 131590, 655879, 4854528, 3804929, 3279618, 2230019, 3280644, 131845, 4329222, 3279623, 720896, 196609, 196610, 5443587, 1246212, 196613, 3344390, 1770503, 5443840, 196865, 4919554, 3344643, 196868, 2820357, 5443846, 196871, 197120, 5969409, 2296322, 3870211, 5968388, 3870213, 4394502, 4394503, 3345152, 721665, 2820866, 4394755, 197380, 3346181, 4920070, 3870471];
        }
        if (frame < 32) {
            return [-1, 1, 2, 3, 5246980, 5, 1573894, 1049607, 3673344, 257, 258, 4722947, 260, 261, 262, 263, 5247488, 2624001, 514, 515, 4197892, 4197893, 3673606, 3148295, 768, 769, 3673858, 4723459, 3673860, 2624261, 2624262, 775, 1115136, 2689025, 2163714, 65539, 65540, 2689029, 1115142, 65543, 4263168, 4788481, 3213570, 1115395, 65796, 65797, 1639686, 3738887, 66048, 66049, 2165250, 4263427, 3739140, 66053, 66054, 66055, 1640192, 1115905, 3739394, 66307, 66308, 66309, 66310, 3214087, 2754560, 4853761, 131074, 4852739, 655364, 4328453, 131078, 4328455, 3279104, 131329, 2754818, 655619, 1180932, 2754821, 131334, 3804423, 131584, 4328961, 655874, 4854275, 2230788, 131589, 131590, 1180167, 4854528, 3279617, 2755330, 2230019, 3804932, 131845, 4329222, 3279623, 196608, 196609, 196610, 4393987, 1246212, 196613, 3344390, 1246215, 5443840, 196865, 4394242, 4394243, 196868, 3344645, 4919558, 196871, 197120, 4919809, 2295298, 2820611, 4394500, 3344901, 3870214, 3870215, 3345152, 197377, 3870466, 3870467, 197380, 2820869, 4920070, 3345159];
        }
        if (frame < 33) {
            return [-1, 1, 2, 3, 4722692, 5, 2099206, 1573895, 3673344, 257, 258, 5247235, 260, 261, 262, 263, 4197888, 2624001, 514, 515, 4197892, 4197893, 4197894, 2624007, 768, 769, 4198146, 4723459, 3148548, 2624261, 2624262, 775, 1115136, 2689025, 2164738, 65539, 65540, 2689029, 1115142, 65543, 4263168, 4263169, 3738882, 1115395, 65796, 65797, 1115398, 3738887, 66048, 66049, 2164226, 4263427, 3739140, 66053, 66054, 66055, 1640192, 1115905, 4263682, 66307, 66308, 66309, 66310, 3214087, 1704960, 4853761, 131074, 4853763, 655364, 3278853, 131078, 4328455, 3280128, 131329, 2230530, 131331, 655620, 3279109, 131334, 4328711, 131584, 4328961, 655874, 4854275, 1705476, 131589, 655878, 1181191, 4854528, 2755329, 2755330, 2230019, 4329220, 131845, 4854534, 3279623, 196608, 196609, 196610, 3344387, 720900, 196613, 3344390, 720903, 5443840, 196865, 3869954, 5443843, 196868, 3345669, 4919558, 196871, 197120, 4394497, 1771010, 2295299, 3345924, 2820613, 3870214, 3344903, 3345152, 197377, 4394754, 2820867, 197380, 2295557, 4920070, 2820871];
        }
        return [-1, 1, 2, 3, 3673092, 5, 3147782, 2098183, 3148032, 257, 258, 5772547, 260, 261, 262, 263, 3148288, 2624001, 514, 515, 3673604, 4722181, 4197894, 1574407, 768, 769, 4198146, 4723459, 2098948, 3148549, 2624262, 775, 1114112, 2164737, 2689026, 65539, 65540, 3213317, 1639430, 65543, 4788480, 4263169, 3738882, 1115395, 65796, 65797, 590086, 3738887, 66048, 66049, 1639938, 3739139, 4263428, 66053, 66054, 66055, 1115904, 1640193, 4788994, 66307, 66308, 66309, 66310, 3214087, 655360, 4853761, 131074, 4853763, 131076, 2230277, 131078, 4853767, 3804416, 131329, 1705218, 131331, 131332, 3804421, 131334, 4328711, 131584, 4329985, 131586, 4854275, 1181188, 131589, 655878, 1181191, 4854528, 2231041, 2230018, 2231043, 4329220, 131845, 5378822, 3279623, 196608, 196609, 196610, 2295811, 720900, 196613, 3344390, 196615, 5443840, 196865, 3344642, 6493443, 196868, 3869957, 4394246, 196871, 197120, 3344897, 1771010, 1246723, 2296324, 2295301, 3870214, 2296327, 3345152, 197377, 5444354, 2295555, 197380, 1771269, 4920070, 2296583];
    }
    if (frame < 40) {
        if (frame < 37) {
            if (frame < 35) {
                return [-1, 1, 2, 3, 3148804, 5, 3673094, 3147783, 3673344, 257, 258, 4722947, 260, 261, 262, 263, 4197888, 2624001, 514, 515, 3148292, 4723205, 4723206, 1574407, 768, 769, 3673858, 4198147, 1574660, 3673861, 2624262, 775, 589824, 2689025, 3213314, 65539, 65540, 3213317, 1115142, 65543, 5312768, 3738881, 4263170, 1115395, 65796, 65797, 590086, 3213575, 66048, 590337, 1115650, 3739139, 3739140, 66053, 66054, 66055, 590592, 2165505, 4263682, 66307, 66308, 66309, 66310, 2165511, 655360, 4853761, 131074, 4328451, 131076, 2229253, 131078, 4328455, 3804416, 131329, 1180930, 131331, 131332, 4328709, 131334, 4854023, 131584, 3804673, 131586, 4328963, 1705476, 131589, 655878, 1705479, 4854528, 1705729, 2755330, 2231043, 4329220, 131845, 4854534, 3279623, 196608, 196609, 196610, 2820099, 720900, 196613, 3344390, 196615, 4919552, 196865, 2820354, 5443843, 196868, 3344645, 4394246, 721159, 197120, 3345921, 1246722, 721411, 1771012, 1771013, 4919814, 2820615, 3345152, 197377, 4920066, 2820867, 197380, 1246981, 4920070, 2820871];
            }
            if (frame < 36) {
                return [-1, 1, 2, 3, 2623492, 5, 3673094, 3673095, 3673344, 257, 258, 4197635, 260, 261, 262, 263, 4723200, 2099713, 514, 515, 2624004, 4723205, 4723206, 1050119, 768, 769, 3673858, 4198147, 1050372, 3673861, 2099974, 775, 589824, 3213313, 3738626, 65539, 65540, 3213317, 589830, 65543, 5312768, 3738881, 4263170, 1115395, 65796, 65797, 590086, 2689287, 66048, 590337, 590338, 3213827, 3739140, 66053, 66054, 66055, 590592, 3214081, 3739394, 66307, 66308, 66309, 66310, 1640199, 131072, 4853761, 131074, 4328451, 131076, 1704965, 131078, 4328455, 3804416, 131329, 1180930, 131331, 131332, 4328709, 131334, 5378311, 131584, 2755073, 131586, 3804675, 2755076, 131589, 1181190, 1705479, 4854528, 1181441, 3279618, 2231043, 4854532, 131845, 4854534, 2755335, 196608, 196609, 196610, 3345411, 720900, 196613, 3345414, 196615, 4394240, 196865, 2295042, 4394243, 196868, 3344645, 3869958, 721159, 197120, 3345921, 721410, 721411, 1771012, 1771013, 5444102, 3344903, 3345152, 197377, 4394754, 3345155, 197380, 1246981, 4920070, 3345159];
            }
            return [-1, 1, 2, 3, 2099204, 5, 4197382, 4722695, 3673344, 257, 258, 3149059, 260, 261, 262, 263, 5247488, 2098689, 514, 515, 2098692, 4723205, 4723206, 1050119, 768, 769, 3673858, 3673859, 525060, 4198149, 2099974, 775, 65536, 3214337, 4262914, 65539, 65540, 3213317, 65542, 65543, 5837056, 3738881, 4263170, 1115395, 65796, 65797, 590086, 2163975, 66048, 1114625, 590338, 2689539, 3214852, 66053, 66054, 66055, 66304, 3739393, 2689794, 66307, 66308, 66309, 66310, 590599, 131072, 4853761, 131074, 3804163, 131076, 1704965, 131078, 4328455, 3804416, 131329, 655618, 131331, 131332, 4328709, 131334, 6427911, 131584, 1705473, 131586, 2755075, 3279364, 131589, 1181190, 1705479, 4854528, 131841, 3804930, 2231043, 4854532, 131845, 4854534, 2755335, 196608, 196609, 196610, 4393987, 196612, 196613, 3869702, 196615, 3869952, 196865, 1770754, 3869955, 196868, 2820357, 3869958, 721159, 197120, 3870209, 197122, 197123, 1246724, 1246725, 5969414, 3870215, 3345152, 197377, 3346178, 3346179, 197380, 721669, 4920070, 3870471];
        }
        if (frame < 38) {
            return [-1, 1, 2, 3, 1573892, 5, 3673094, 4722695, 3673344, 257, 258, 3673347, 260, 261, 262, 263, 4723200, 2624001, 514, 515, 2098692, 4197893, 4723206, 524807, 768, 769, 3148546, 4198147, 772, 3673861, 2098950, 775, 65536, 3738625, 3738626, 65539, 65540, 3213317, 65542, 65543, 5312768, 4263169, 3738882, 1115395, 65796, 65797, 65798, 1639687, 66048, 1115649, 66050, 3213827, 3739140, 66053, 66054, 66055, 66304, 4263681, 3214082, 66307, 66308, 66309, 66310, 66311, 131072, 4853761, 131074, 3804163, 131076, 2230277, 131078, 3804167, 3804416, 131329, 655618, 131331, 131332, 3804421, 131334, 5378311, 131584, 1181185, 131586, 3804675, 3280388, 131589, 1705478, 2230791, 4854528, 131841, 4329218, 1705731, 4329220, 131845, 3804934, 3279623, 196608, 196609, 196610, 3869699, 196612, 196613, 3869702, 196615, 3344640, 196865, 1246466, 3869955, 196868, 2820357, 3869958, 721159, 197120, 4394497, 197122, 197123, 721412, 1246725, 4919814, 3870215, 3345152, 197377, 2820866, 4394755, 197380, 721669, 4919046, 3870471];
        }
        if (frame < 39) {
            return [-1, 1, 2, 3, 1048580, 5, 3147782, 4197383, 3673344, 257, 258, 4197635, 260, 261, 262, 263, 4197888, 2624001, 514, 515, 2098692, 3673605, 4197894, 524807, 768, 769, 3148546, 4723459, 772, 3673861, 1574662, 775, 65536, 3738625, 3738626, 65539, 65540, 3738629, 65542, 65543, 4787456, 4787457, 3214594, 1115395, 65796, 65797, 65798, 1639687, 66048, 1115649, 66050, 3739139, 4263428, 66053, 66054, 66055, 66304, 4263681, 3214082, 66307, 66308, 66309, 66310, 66311, 131072, 4853761, 131074, 3804163, 131076, 2754565, 131078, 3804167, 3804416, 131329, 131330, 131331, 131332, 3279109, 131334, 4328711, 131584, 655873, 131586, 4328963, 3804676, 131589, 1705478, 2755079, 4853504, 131841, 4329218, 1705731, 3279620, 131845, 3279622, 3280647, 196608, 196609, 196610, 2820099, 196612, 196613, 3869702, 196615, 2820352, 196865, 721154, 3869955, 196868, 2820357, 3869958, 721159, 197120, 4394497, 197122, 197123, 721412, 1245701, 4394502, 3870215, 3870464, 197377, 2296578, 4920067, 197380, 721669, 4394758, 3870471];
        }
        return [-1, 1, 524290, 3, 4, 5, 2099206, 3673095, 3673344, 257, 258, 4197635, 260, 261, 262, 263, 3673600, 3148289, 514, 515, 2098692, 3148293, 3673606, 519, 768, 769, 2624258, 5247747, 772, 3148549, 1050374, 775, 65536, 3738625, 3214338, 65539, 65540, 3738629, 65542, 65543, 4263168, 4788481, 3213570, 1115395, 65796, 65797, 65798, 1639687, 66048, 1115649, 66050, 4263427, 4263428, 66053, 66054, 66055, 66304, 4788993, 3739394, 66307, 66308, 66309, 66310, 66311, 131072, 4853761, 131074, 3804163, 131076, 3279877, 131078, 3804167, 3280128, 131329, 131330, 131331, 131332, 2754821, 131334, 3804423, 131584, 131585, 131586, 4854275, 4328964, 131589, 1705478, 3279367, 4329216, 131841, 4854530, 1181443, 2755332, 131845, 2755334, 3804935, 196608, 196609, 196610, 2295811, 196612, 196613, 3869702, 196615, 1770752, 196865, 721154, 4394243, 196868, 2820357, 3869958, 721159, 197120, 4919809, 197122, 197123, 197124, 721413, 3344902, 3870215, 4394752, 197377, 2295554, 5444355, 197380, 721669, 4394758, 3346183];
    }
    if (frame < 43) {
        if (frame < 41) {
            return [-1, 1, 524290, 3, 4, 5, 2098182, 3147783, 3149056, 257, 258, 4197635, 260, 261, 262, 263, 4197888, 3148289, 514, 515, 2624004, 3148293, 2624006, 519, 768, 769, 3673858, 4723459, 772, 3673861, 1050374, 775, 65536, 3214337, 3213314, 65539, 65540, 3738629, 65542, 65543, 4263168, 4788481, 3213570, 1115395, 65796, 65797, 65798, 1639687, 66048, 1639937, 66050, 4263427, 3739140, 66053, 66054, 66055, 66304, 4263681, 4263682, 66307, 66308, 66309, 66310, 66311, 131072, 4853761, 131074, 3804163, 131076, 3804165, 131078, 3278855, 3279104, 131329, 131330, 131331, 131332, 2754821, 131334, 4328711, 131584, 131585, 131586, 4853251, 4328964, 131589, 2230790, 2755079, 4853504, 131841, 4329218, 656131, 2230020, 131845, 2230022, 3804935, 196608, 196609, 196610, 2295811, 196612, 196613, 3344390, 196615, 1246464, 196865, 196866, 4394243, 196868, 2820357, 3344646, 721159, 197120, 4394497, 197122, 197123, 197124, 721413, 3870214, 3870215, 3870464, 197377, 2295554, 4920067, 197380, 721669, 4394758, 3345159];
        }
        if (frame < 42) {
            return [-1, 1, 524290, 3, 4, 5, 1573894, 2099207, 3148032, 257, 258, 4721923, 260, 261, 262, 263, 4197888, 3673601, 514, 515, 3148292, 3148293, 2098694, 519, 768, 769, 4198146, 4198147, 772, 3673861, 525062, 775, 65536, 3213313, 2689026, 65539, 65540, 3738629, 65542, 65543, 4788480, 4263169, 3738882, 1115395, 65796, 65797, 65798, 2164999, 66048, 2164225, 66050, 4263427, 3214852, 66053, 66054, 66055, 66304, 3739393, 4788994, 66307, 66308, 66309, 66310, 66311, 131072, 4328449, 131074, 3804163, 131076, 4328453, 131078, 2754567, 3279104, 131329, 131330, 131331, 131332, 2754821, 131334, 5378311, 131584, 131585, 131586, 4328963, 3804676, 131589, 3279366, 2755079, 4854528, 131841, 3280642, 656131, 1705732, 131845, 1705734, 3279623, 196608, 196609, 196610, 2295811, 196612, 196613, 2820102, 196615, 1245440, 196865, 196866, 3869955, 196868, 2820357, 2820358, 721159, 197120, 3870209, 197122, 197123, 197124, 721413, 4394502, 3870215, 3870464, 197377, 2295554, 4920067, 197380, 721669, 4920070, 3345159];
        }
        return [-1, 1, 524290, 3, 4, 5, 1049606, 1573895, 3148032, 257, 258, 4722947, 260, 261, 262, 263, 4197888, 3673601, 514, 515, 3673604, 2624005, 1574406, 519, 768, 769, 4723458, 3673859, 772, 4198149, 525062, 775, 65536, 2689025, 2164738, 65539, 65540, 4262917, 65542, 65543, 5312768, 3738881, 3738882, 1115395, 65796, 65797, 65798, 2689287, 66048, 2689537, 66050, 4263427, 2689540, 66053, 66054, 66055, 66304, 2689793, 5313282, 66307, 66308, 66309, 66310, 66311, 131072, 4328449, 131074, 3279875, 131076, 4852741, 131078, 2229255, 3279104, 131329, 131330, 131331, 131332, 2754821, 131334, 5903623, 131584, 131585, 131586, 4328963, 3804676, 131589, 3804678, 2755079, 4854528, 131841, 2755330, 131843, 1181444, 131845, 1181446, 3279623, 196608, 196609, 196610, 2295811, 196612, 196613, 2294790, 196615, 721152, 196865, 196866, 3869955, 196868, 2820357, 2820358, 721159, 197120, 3344897, 197122, 197123, 197124, 197125, 5444102, 3870215, 3345152, 197377, 2295554, 4394755, 197380, 197381, 5444358, 2820871];
    }
    if (frame < 44) {
        return [-1, 1, 1049602, 3, 4, 5, 1049606, 1573895, 3148032, 257, 258, 4197635, 260, 261, 262, 263, 4197888, 3149313, 514, 515, 4197892, 2624005, 1050118, 519, 768, 769, 4198146, 4198147, 772, 4198149, 525062, 775, 65536, 2689025, 2164738, 65539, 65540, 3738629, 65542, 65543, 5312768, 4263169, 3738882, 1115395, 65796, 65797, 65798, 2689287, 66048, 2165249, 66050, 3739139, 2689540, 66053, 66054, 66055, 66304, 2165505, 4788994, 66307, 66308, 66309, 66310, 66311, 131072, 4328449, 131074, 3279875, 131076, 4328453, 131078, 1704967, 3280128, 131329, 131330, 131331, 131332, 3279109, 131334, 5378311, 131584, 131585, 131586, 4328963, 3279364, 131589, 4328966, 2755079, 4329216, 131841, 3279618, 131843, 1180420, 131845, 1181446, 2755335, 196608, 196609, 196610, 2294787, 196612, 196613, 1770502, 196615, 721152, 196865, 196866, 3869955, 196868, 2820357, 2296070, 721159, 197120, 3870209, 197122, 197123, 197124, 197125, 4919814, 3345927, 3345152, 197377, 2296578, 3870467, 197380, 197381, 4920070, 3345159];
    }
    if (frame < 45) {
        return [-1, 1, 1573890, 3, 4, 5, 1049606, 1049607, 3148032, 257, 258, 4197635, 260, 261, 262, 263, 3673600, 3148289, 514, 515, 4197892, 2099717, 524806, 519, 768, 769, 3673858, 4723459, 772, 4198149, 774, 775, 65536, 2164737, 2163714, 65539, 65540, 3738629, 65542, 65543, 4788480, 4787457, 4263170, 1115395, 65796, 65797, 65798, 3213575, 66048, 2164225, 66050, 3214851, 2165252, 66053, 66054, 66055, 66304, 1640193, 4788994, 66307, 66308, 66309, 66310, 66311, 131072, 3804161, 131074, 3278851, 131076, 4328453, 131078, 1704967, 3804416, 131329, 131330, 131331, 131332, 3804421, 131334, 4328711, 131584, 131585, 131586, 4854275, 2755076, 131589, 4328966, 2755079, 3804928, 131841, 3804930, 131843, 656132, 131845, 1180422, 2755335, 196608, 196609, 196610, 1770499, 196612, 196613, 1770502, 196615, 196864, 196865, 196866, 3869955, 196868, 2296069, 2295046, 721159, 197120, 4394497, 197122, 197123, 197124, 197125, 4394502, 3345927, 3870464, 197377, 2820866, 3345155, 197380, 197381, 4394758, 3345159];
    }
    return [-1, 1, 2099202, 3, 4, 5, 1049606, 1049607, 3148032, 257, 258, 3673347, 260, 261, 262, 263, 3673600, 2624001, 514, 515, 4197892, 2098693, 524806, 519, 768, 769, 3673858, 4723459, 772, 4198149, 774, 775, 65536, 2164737, 2163714, 65539, 65540, 3213317, 65542, 65543, 4788480, 4788481, 4263170, 1115395, 65796, 65797, 65798, 3213575, 66048, 1639937, 66050, 3213827, 1639940, 66053, 66054, 66055, 66304, 1640193, 4263682, 66307, 66308, 66309, 66310, 66311, 131072, 3804161, 131074, 3278851, 131076, 4328453, 131078, 1180679, 4328704, 131329, 131330, 131331, 131332, 3804421, 131334, 3804423, 131584, 131585, 131586, 4854275, 2755076, 131589, 4854278, 2755079, 3279616, 131841, 4329218, 131843, 656132, 131845, 656134, 2755335, 196608, 196609, 196610, 1770499, 196612, 196613, 1246214, 196615, 196864, 196865, 196866, 3869955, 196868, 2296069, 1770758, 721159, 197120, 4394497, 197122, 197123, 197124, 197125, 3870214, 3344903, 3870464, 197377, 2820866, 2820867, 197380, 197381, 4394758, 3345159];
}

(:extendedCode)
function ray11(frame as Number) as Array<Number> {
    if (frame < 23) {
        if (frame < 11) {
            if (frame < 5) {
                if (frame < 2) {
                    if (frame < 1) {
                        return [-1, 1, 2, 2098179, 4, 1573893, 1573894, 524295, 6296832, 2098433, 1049858, 259, 260, 1049861, 3148038, 3673351, 2624000, 513, 2098690, 515, 524804, 1574405, 6297094, 524807, 525056, 1050369, 770, 525059, 525060, 1050373, 3148550, 3148551, 3738624, 1114113, 2164738, 65539, 1114116, 1115141, 65542, 1115143, 2689280, 2164993, 3213570, 65795, 4788484, 65797, 590086, 2163975, 66048, 66049, 1114626, 1639939, 66052, 4788741, 590342, 1639943, 3214080, 1114881, 3739394, 1640195, 66308, 2689797, 1640198, 590599, 2754560, 131073, 131074, 2230275, 4853764, 1704965, 131078, 131079, 131328, 655617, 2754818, 1180931, 3804420, 2754821, 1180934, 4854023, 131584, 131585, 1181186, 655875, 131588, 655877, 131590, 1180167, 1705728, 5378817, 3279618, 3279619, 131844, 656133, 131846, 656135, 196608, 1246209, 196610, 196611, 2295812, 2820101, 196614, 1770503, 196864, 196865, 721154, 3869955, 3869956, 2296069, 196870, 2820359, 1246720, 721409, 1246722, 2820611, 721412, 721413, 1771014, 197127, 197376, 197377, 4920066, 197379, 721668, 721669, 2820870, 197383];
                    }
                    return [-1, 1, 2, 2099203, 4, 1049605, 1573894, 524295, 6296832, 2098433, 1049858, 259, 260, 1049861, 2623750, 2623751, 2624000, 513, 2099714, 515, 524804, 1574405, 6297094, 524807, 525056, 1574657, 770, 771, 525060, 1050373, 2624262, 3148551, 3738624, 1114113, 1639426, 65539, 1115140, 1115141, 589830, 1115143, 2689280, 2163969, 3213570, 65795, 4263172, 65797, 590086, 2163975, 66048, 66049, 1114626, 1639939, 66052, 4788741, 1639942, 1639943, 3214080, 1640193, 2689794, 1640195, 590596, 2689797, 1115910, 590599, 3278848, 131073, 131074, 1704963, 4853764, 1704965, 131078, 131079, 131328, 1180929, 2754818, 1179907, 3804420, 3279109, 1705222, 4854023, 131584, 131585, 1181186, 655875, 131588, 655877, 131590, 1180167, 1181440, 5378817, 2231042, 3279619, 131844, 656133, 131846, 656135, 196608, 1246209, 196610, 196611, 2820100, 2820101, 196614, 2295815, 196864, 196865, 721154, 3869955, 3869956, 2820357, 196870, 2295047, 1246720, 1246721, 1246722, 2296323, 721412, 721413, 1246726, 197127, 197376, 197377, 5444354, 197379, 721668, 1245957, 2820870, 197383];
                }
                if (frame < 3) {
                    return [-1, 1, 2, 2623491, 4, 1049605, 1573894, 1049607, 6296832, 2098433, 1049858, 259, 260, 1049861, 2099462, 2098439, 2624000, 513, 2099714, 515, 524804, 1574405, 6297094, 524807, 525056, 1574657, 770, 771, 525060, 1574661, 2624262, 2624263, 3738624, 1114113, 1639426, 65539, 1115140, 1115141, 1115142, 589831, 2689280, 2163969, 3213570, 65795, 3738884, 65797, 590086, 2163975, 66048, 66049, 1114626, 1639939, 66052, 4788741, 2689542, 1639943, 3214080, 2164481, 1640194, 1640195, 590596, 2689797, 1115910, 590599, 3804160, 131073, 131074, 1179651, 4853764, 1704965, 131078, 131079, 131328, 1705217, 2229506, 655619, 3804420, 3279109, 1705222, 4854023, 131584, 655873, 1181186, 655875, 131588, 655877, 131590, 1180167, 1181440, 4854529, 1705730, 3279619, 131844, 656133, 131846, 656135, 196608, 1246209, 196610, 196611, 2820100, 2820101, 196614, 2820103, 196864, 721153, 721154, 3869955, 3344644, 2820357, 196870, 1246471, 1246720, 1771009, 1246722, 2295299, 721412, 721413, 721414, 197127, 197376, 197377, 5444354, 197379, 721668, 1246981, 2820870, 197383];
                }
                if (frame < 4) {
                    return [-1, 1, 2, 2623491, 4, 1049605, 1573894, 1573895, 6296832, 2098433, 1049858, 259, 260, 1574149, 1574150, 1049863, 2624000, 513, 2624002, 515, 524804, 1050117, 6297094, 524807, 525056, 2098945, 525058, 771, 525060, 1574661, 2624262, 2624263, 4262912, 1114113, 1115138, 65539, 1115140, 1115141, 1639430, 589831, 3213568, 1639681, 3213570, 65795, 3213572, 65797, 590086, 2163975, 66048, 66049, 1114626, 1115651, 66052, 4788741, 3739142, 1115655, 3214080, 2689793, 590594, 1640195, 1115908, 2165509, 590598, 590599, 4328448, 131073, 131074, 131075, 4853764, 1704965, 131078, 131079, 131328, 2754817, 1705218, 655619, 3804420, 3279109, 1705222, 4854023, 131584, 655873, 1181186, 655875, 131588, 655877, 131590, 1180167, 656128, 4854529, 656130, 2755331, 131844, 656133, 131846, 131847, 196608, 1770497, 196610, 196611, 3344388, 2820101, 196614, 3344391, 721152, 721153, 721154, 4394243, 3344644, 2820357, 196870, 721159, 1771008, 2295297, 1246722, 1771011, 197124, 1245701, 197126, 197127, 197376, 197377, 5968642, 197379, 721668, 1771269, 3345158, 197383];
                }
                return [-1, 1, 2, 3147779, 4, 1573893, 1573894, 1049607, 5772544, 2098433, 1049858, 259, 260, 1574149, 1049862, 1574151, 2624000, 513, 2624002, 515, 2098692, 1050117, 6297094, 1050119, 525056, 1574657, 525058, 771, 525060, 1574661, 2624262, 2624263, 4262912, 1114113, 1639426, 65539, 1115140, 1115141, 1115142, 589831, 2689280, 1639681, 3213570, 65795, 2164996, 65797, 590086, 2163975, 590336, 66049, 590338, 1115651, 66052, 4787717, 2689542, 1115655, 3214080, 1640193, 1640194, 1640195, 1640196, 2164485, 590598, 590599, 3804160, 131073, 131074, 655363, 4853764, 1704965, 131078, 131079, 131328, 1705217, 1180930, 655619, 3804420, 3279109, 1705222, 4854023, 131584, 655873, 1181186, 655875, 131588, 655877, 131590, 1181191, 2230016, 4854529, 656130, 2755331, 131844, 656133, 131846, 656135, 196608, 1246209, 720898, 196611, 2820100, 2820101, 196614, 3345415, 721152, 721153, 721154, 4394243, 2820356, 2820357, 196870, 1770759, 1771008, 2820609, 1771010, 2295299, 197124, 1246725, 721414, 197127, 197376, 197377, 5444354, 197379, 721668, 1771269, 2820870, 197383];
            }
            if (frame < 8) {
                if (frame < 6) {
                    return [-1, 1, 2, 3147779, 4, 1573893, 2098182, 1048583, 5772544, 1574145, 1049858, 259, 260, 1574149, 1048838, 1574151, 2099712, 513, 2624002, 515, 3673604, 1050117, 6297094, 1574407, 525056, 1574657, 1050370, 771, 525060, 1574661, 2624262, 2624263, 4262912, 1114113, 1639426, 65539, 1115140, 1115141, 589830, 589831, 2689280, 1639681, 3213570, 65795, 1639684, 65797, 590086, 2164999, 590336, 66049, 590338, 1115651, 66052, 4263429, 1639942, 1115655, 2689792, 1114881, 2689794, 1640195, 2164484, 1640197, 590598, 590599, 3278848, 131073, 131074, 655363, 4853764, 1704965, 131078, 131079, 131328, 1180929, 655618, 655619, 3804420, 3279109, 1705222, 4854023, 655872, 1180161, 1181186, 655875, 131588, 655877, 131590, 1181191, 3279616, 4329217, 131842, 2231043, 131844, 656133, 131846, 1180423, 196608, 1245185, 720898, 196611, 2820100, 3344389, 196614, 3869703, 721152, 196865, 721154, 4394243, 2820356, 2820357, 196870, 2820359, 2295296, 3344897, 2820610, 2296323, 197124, 1771013, 1771014, 721415, 197376, 197377, 5444354, 197379, 721668, 1246981, 2820870, 197383];
                }
                if (frame < 7) {
                    return [-1, 1, 2, 3673091, 4, 2098181, 2098182, 524295, 5772544, 1574145, 1049858, 259, 260, 2098437, 524550, 2098439, 2099712, 513, 2624002, 515, 5771780, 1050117, 6297094, 2098695, 525056, 1574657, 1050370, 771, 525060, 1574661, 2624262, 2624263, 4262912, 589825, 1639426, 65539, 1115140, 1115141, 65542, 589831, 2689280, 1115393, 3213570, 590083, 590084, 65797, 590086, 2164999, 590336, 66049, 590338, 1115651, 66052, 4263429, 1115654, 1639943, 2689792, 66305, 3739394, 1640195, 2689796, 1115909, 590598, 590599, 2754560, 131073, 131074, 655363, 4853764, 1704965, 131078, 131079, 131328, 655617, 655618, 131331, 3804420, 3279109, 1705222, 4854023, 655872, 1181185, 1181186, 1180163, 131588, 655877, 131590, 1181191, 4329216, 4329217, 131842, 2230019, 131844, 656133, 131846, 1181447, 196608, 720897, 720898, 196611, 2820100, 3344389, 196614, 4393991, 721152, 196865, 721154, 4394243, 2296068, 2296069, 196870, 3869959, 2296320, 4394497, 3344898, 2296323, 197124, 1771013, 2296326, 721415, 197376, 197377, 5444354, 721667, 197380, 1246981, 2820870, 197383];
                }
                return [-1, 1, 2, 3673091, 4, 2623493, 2098182, 1049607, 5772544, 1574145, 1049858, 259, 260, 2099461, 524550, 2623751, 2099712, 524801, 2624002, 515, 3673604, 1049093, 5772806, 1574407, 525056, 2098945, 1574658, 771, 525060, 1574661, 2624262, 2099975, 4262912, 589825, 2164738, 65539, 1115140, 1115141, 589830, 1115143, 2689280, 1115393, 3213570, 65795, 590084, 65797, 590086, 1639687, 590336, 66049, 590338, 1639939, 66052, 3739141, 2164230, 1639943, 2689792, 590593, 2689794, 1640195, 1640196, 1115909, 1115910, 590599, 2229248, 131073, 131074, 655363, 4853764, 1704965, 131078, 131079, 131328, 655617, 655618, 131331, 4328708, 3804421, 1705222, 4854023, 655872, 1181185, 1181186, 1181187, 131588, 655877, 131590, 1705479, 3279616, 3804929, 656130, 2755331, 131844, 656133, 131846, 1180423, 196608, 1246209, 720898, 196611, 2295812, 3344389, 196614, 3345415, 721152, 721153, 721154, 4394243, 2295044, 2296069, 196870, 3344647, 2296320, 4394497, 2820610, 2295299, 197124, 1771013, 1771014, 721415, 197376, 197377, 5444354, 721667, 721668, 721669, 2820870, 197383];
            }
            if (frame < 9) {
                return [-1, 1, 2, 4197379, 4, 3147781, 1573894, 1573895, 5772544, 1049857, 1049858, 259, 260, 2623749, 262, 3673351, 2624000, 524801, 2099714, 515, 2099716, 524805, 5772806, 1049095, 525056, 2099969, 1574658, 771, 525060, 1574661, 2624262, 1574663, 4262912, 589825, 2689026, 65539, 1115140, 1115141, 589830, 1639431, 2689280, 1115393, 3213570, 65795, 590084, 65797, 590086, 1115399, 590336, 66049, 590338, 1639939, 66052, 3739141, 3213830, 1639943, 2165504, 1640193, 1115906, 1640195, 1115908, 1115909, 1115910, 590599, 1704960, 655361, 131074, 655363, 4853764, 1704965, 131078, 131079, 655616, 655617, 1180930, 131331, 4328708, 4328709, 1705222, 4854023, 655872, 655873, 1181186, 1181187, 131588, 655877, 131590, 1705479, 2755328, 3804929, 1181442, 2755331, 131844, 656133, 131846, 656135, 196608, 1770497, 720898, 196611, 1770500, 3869701, 720902, 2820103, 1245440, 721153, 721154, 4918531, 1770756, 2296069, 196870, 2295047, 2296320, 4394497, 2295298, 1771011, 197124, 1771013, 721414, 721415, 197376, 197377, 4920066, 721667, 721668, 721669, 3345158, 197383];
            }
            if (frame < 10) {
                return [-1, 1, 2, 4197379, 4, 3673093, 1573894, 2098183, 5771520, 1049857, 1049858, 259, 260, 2623749, 262, 4722951, 2624000, 524801, 2098690, 515, 524804, 524805, 5772806, 519, 525056, 2624257, 1574658, 771, 525060, 1574661, 2624262, 1574663, 4262912, 589825, 3213314, 65539, 1115140, 1115141, 1115142, 2164743, 2689280, 590081, 3213570, 65795, 1114372, 65797, 590086, 590087, 590336, 66049, 590338, 1639939, 66052, 3213829, 4263430, 1639943, 2164480, 2165505, 66306, 1640195, 590596, 1115909, 1640198, 590599, 1180672, 655361, 131074, 655363, 4853764, 2229253, 131078, 131079, 655616, 655617, 1705218, 131331, 4328708, 4854021, 1705222, 4854023, 655872, 655873, 1181186, 1181187, 131588, 1180165, 131590, 2229767, 1705728, 3280641, 1705730, 3279619, 131844, 656133, 131846, 131847, 196608, 2295809, 720898, 196611, 1246212, 3869701, 720902, 2294791, 1246464, 1246465, 721154, 4918531, 1770756, 2296069, 196870, 1246471, 2296320, 4919809, 1771010, 1771011, 197124, 1771013, 197126, 721415, 197376, 197377, 4920066, 721667, 721668, 721669, 3345158, 197383];
            }
            return [-1, 1, 2, 4197379, 4, 2623493, 1573894, 1573895, 5771520, 1049857, 1049858, 259, 260, 3148037, 524550, 3148039, 2624000, 524801, 1574402, 515, 1050116, 524805, 5772806, 1050119, 525056, 2099969, 1574658, 771, 525060, 1574661, 2624262, 1574663, 4262912, 589825, 2689026, 65539, 1639428, 1639429, 1115142, 1639431, 2689280, 590081, 3213570, 65795, 2164996, 65797, 590086, 1115399, 590336, 66049, 1115650, 1639939, 66052, 3213829, 2689542, 2164231, 2164480, 1640193, 1115906, 1640195, 590596, 1115909, 1640198, 590599, 1704960, 655361, 131074, 655363, 4853764, 1704965, 131078, 131079, 655616, 1180929, 1705218, 131331, 4328708, 4328709, 1180934, 4854023, 655872, 655873, 1181186, 1181187, 655876, 1181189, 131590, 1705479, 1705728, 3279617, 2755330, 3279619, 131844, 656133, 131846, 656135, 196608, 1770497, 720898, 196611, 2294788, 3344389, 720902, 2294791, 1246464, 721153, 721154, 4394243, 1770756, 2296069, 196870, 1246471, 2296320, 4394497, 1771010, 2296323, 197124, 1771013, 721414, 721415, 197376, 197377, 4920066, 721667, 721668, 721669, 3345158, 197383];
        }
        if (frame < 17) {
            if (frame < 14) {
                if (frame < 12) {
                    return [-1, 1, 2, 4197379, 524292, 1573893, 1573894, 1573895, 5771520, 1048833, 1049858, 259, 260, 3673349, 524550, 2098439, 2624000, 1049089, 1574402, 515, 1574404, 524805, 5771782, 1574407, 525056, 2098945, 1574658, 771, 525060, 1574661, 2624262, 1574663, 4262912, 589825, 2164738, 65539, 1639428, 1639429, 589830, 1115143, 2689280, 590081, 3213570, 590083, 3738884, 590085, 590086, 1639687, 590336, 66049, 1639938, 1639939, 66052, 2689541, 1639942, 2165255, 2164480, 1114881, 2165506, 1640195, 1115908, 1115909, 1115910, 590599, 2754560, 655361, 131074, 655363, 4853764, 1704965, 131078, 131079, 655616, 1180929, 2230530, 131331, 4328708, 3279109, 1180934, 5378311, 1181184, 655873, 1181186, 1705475, 655876, 1181189, 131590, 1705479, 1705728, 3279617, 3804930, 3279619, 131844, 656133, 131846, 1181447, 196608, 1245185, 196610, 196611, 2820100, 2295813, 720902, 2294791, 1770752, 721153, 721154, 4394243, 1770756, 2296069, 196870, 1245447, 2296320, 3870209, 1771010, 2820611, 197124, 2295301, 1246726, 1245703, 197376, 197377, 4394754, 721667, 1246980, 1245957, 3346182, 197383];
                }
                if (frame < 13) {
                    return [-1, 1, 2, 4197379, 524292, 1048581, 1573894, 1049607, 5771520, 1048833, 1049858, 259, 260, 3673349, 1049862, 524551, 2624000, 1049089, 1574402, 515, 2624004, 524805, 5247494, 2099719, 525056, 2098945, 1574658, 771, 772, 1574661, 2624262, 1574663, 4262912, 589825, 1639426, 65539, 1639428, 1639429, 589830, 589831, 2689280, 590081, 3213570, 590083, 5312772, 590085, 590086, 2164999, 590336, 66049, 2165250, 1115651, 66052, 2165253, 590342, 2689543, 1640192, 66305, 3215106, 1640195, 1115908, 1115909, 1115910, 590599, 3278848, 655361, 131074, 655363, 4853764, 1704965, 131078, 131079, 655616, 1705217, 2754818, 131331, 4328708, 2230533, 1180934, 5378311, 1181184, 655873, 1181186, 1705475, 1180164, 1705477, 131590, 1705479, 1705728, 2755329, 5378818, 3279619, 131844, 1180421, 131846, 1705735, 196608, 196609, 196610, 196611, 3869700, 1770501, 1245190, 2294791, 2295040, 721153, 721154, 4394243, 1770756, 2820357, 196870, 721159, 2295296, 3870209, 1771010, 3870211, 197124, 2295301, 1771014, 1246727, 197376, 197377, 4394754, 721667, 1246980, 1246981, 3870470, 197383];
                }
                return [-1, 1, 2, 4197379, 1049604, 1573893, 1573894, 1573895, 5771520, 524545, 1049858, 259, 260, 4197637, 1049862, 2099463, 2624000, 1050113, 2098690, 515, 2099716, 524805, 5247494, 1574407, 1049344, 1574657, 1574658, 771, 772, 1574661, 2624262, 1574663, 4262912, 589825, 2163714, 65539, 1639428, 1639429, 589830, 1114119, 2689280, 590081, 3213570, 1114371, 3738884, 1114373, 590086, 2163975, 590336, 66049, 1639938, 1115651, 590340, 2164229, 590342, 2689543, 1640192, 590593, 3214082, 1640195, 1115908, 1115909, 1115910, 590599, 2754560, 1180673, 131074, 655363, 4853764, 1704965, 131078, 131079, 655616, 1705217, 2230530, 131331, 4328708, 2230533, 1180934, 5378311, 1705472, 655873, 1181186, 1705475, 655876, 1705477, 131590, 1705479, 2231040, 2755329, 3804930, 3279619, 131844, 1181445, 131846, 1705735, 196608, 1246209, 720898, 196611, 2820100, 2295813, 1246214, 2294791, 2295040, 721153, 721154, 3869955, 1770756, 2820357, 196870, 2295047, 2296320, 3344897, 2820610, 2820611, 197124, 2295301, 1771014, 1246727, 197376, 197377, 4394754, 721667, 1246980, 1246981, 3870470, 197383];
            }
            if (frame < 15) {
                return [-1, 1, 2, 4197379, 1049604, 1573893, 1573894, 2098183, 5247232, 524545, 1049858, 259, 260, 4197637, 1049862, 3673351, 2624000, 1050113, 2624002, 515, 2099716, 524805, 5247494, 1050119, 1050368, 1574657, 1050370, 525059, 772, 2098949, 2099974, 1574663, 4262912, 589825, 2164738, 65539, 2163716, 1639429, 65542, 1639431, 2689280, 590081, 3213570, 1115395, 2164996, 1115397, 590086, 1639687, 590336, 66049, 1115650, 1115651, 590340, 2164229, 1115654, 3213831, 1640192, 1114881, 2689794, 1640195, 1115908, 1115909, 1115910, 590599, 2754560, 1180673, 131074, 655363, 4853764, 1704965, 131078, 131079, 655616, 1180929, 1705218, 131331, 4328708, 2229509, 1180934, 5378311, 1705472, 1181185, 655874, 1705475, 655876, 2229765, 131590, 2229767, 2755328, 2755329, 2755330, 3280643, 131844, 1181445, 131846, 1705735, 196608, 2294785, 720898, 196611, 1770500, 3344389, 1246214, 2295815, 2295040, 721153, 721154, 3344643, 1770756, 2820357, 196870, 3344647, 2820608, 2820609, 3870210, 2295299, 197124, 2295301, 1246726, 1246727, 197376, 197377, 3870466, 721667, 1771268, 721669, 3870470, 197383];
            }
            if (frame < 16) {
                return [-1, 1, 2, 3673091, 1573892, 2099205, 1573894, 2099207, 5247232, 524545, 1049858, 259, 260, 4722949, 1049862, 4722951, 2624000, 1050113, 2624002, 515, 2098692, 524805, 5247494, 524807, 1050368, 1574657, 1050370, 525059, 772, 2098949, 2098950, 1574663, 4262912, 65537, 2689026, 65539, 2163716, 1639429, 65542, 2163719, 2689280, 590081, 3213570, 1639683, 590084, 1115397, 590086, 1639687, 590336, 66049, 590338, 1115651, 590340, 1639941, 1639942, 3214855, 1640192, 1115905, 2164482, 1640195, 1640196, 1115909, 1115910, 590599, 2229248, 1180673, 131074, 655363, 5378052, 1704965, 131078, 131079, 655616, 1180929, 1180930, 131331, 4328708, 1705221, 1179910, 5378311, 2229760, 1705473, 655874, 1705475, 655876, 2230789, 131590, 2229767, 3804928, 2230017, 1705730, 3804931, 131844, 1181445, 131846, 1181447, 196608, 2820097, 1246210, 196611, 720900, 4393989, 1246214, 2295815, 2296064, 721153, 721154, 2820355, 1770756, 2296069, 196870, 4394247, 2820608, 2820609, 4919810, 1246723, 197124, 2295301, 1245702, 1246727, 197376, 197377, 3870466, 721667, 1771268, 721669, 3870470, 197383];
            }
            return [-1, 1, 2, 3673091, 1573892, 2623493, 1573894, 2099207, 5247232, 524545, 1049858, 259, 260, 4722949, 1049862, 3673351, 2624000, 1050113, 2624002, 515, 2098692, 524805, 4723206, 1050119, 1050368, 1574657, 1050370, 525059, 772, 2098949, 2099974, 1574663, 4262912, 65537, 2689026, 65539, 1639428, 1639429, 65542, 1639431, 2689280, 590081, 3214594, 1639683, 1114372, 1115397, 590086, 1639687, 590336, 66049, 590338, 1115651, 590340, 1639941, 2165254, 3739143, 1640192, 1115905, 1640194, 1640195, 1640196, 1640197, 1115910, 590599, 2229248, 1704961, 131074, 655363, 5378052, 1704965, 131078, 131079, 655616, 1180929, 1180930, 131331, 4328708, 2754821, 1179910, 5378311, 2230784, 1181185, 131586, 1705475, 655876, 2230789, 131590, 2230791, 2755328, 2230017, 1181442, 3279619, 131844, 1705733, 131846, 1181447, 196608, 2295809, 1246210, 196611, 1246212, 3344389, 1770502, 2820103, 2295040, 721153, 721154, 2820355, 2295044, 2820357, 196870, 3869959, 2820608, 2296321, 3870210, 1771011, 197124, 2295301, 1245702, 1246727, 197376, 197377, 3346178, 721667, 1771268, 721669, 3870470, 197383];
        }
        if (frame < 20) {
            if (frame < 18) {
                return [-1, 1, 2, 3147779, 2098180, 2623493, 1573894, 2098183, 5247232, 524545, 1048834, 259, 260, 4722949, 1049862, 2099463, 2624000, 1050113, 2099714, 515, 2098692, 524805, 4723206, 1574407, 1050368, 1574657, 1050370, 525059, 772, 2099973, 2099974, 1574663, 4262912, 65537, 3213314, 65539, 1639428, 2163717, 65542, 1639431, 2689280, 590081, 3214594, 2163971, 1115396, 1115397, 590086, 1115399, 1115648, 66049, 1115650, 1115651, 590340, 1639941, 2689542, 4263431, 1640192, 1114881, 1115906, 1640195, 1640196, 1640197, 1115910, 590599, 1704960, 2230273, 131074, 1179651, 5378052, 1704965, 131078, 131079, 1180928, 1180929, 1180930, 131331, 3804420, 3804421, 1179910, 5378311, 2755072, 1180161, 131586, 1705475, 655876, 2230789, 131590, 2755079, 2230016, 2230017, 1181442, 3279619, 131844, 1705733, 131846, 1180423, 720896, 1770497, 720898, 196611, 2294788, 2820101, 1770502, 2820103, 1770752, 1246465, 196866, 2296067, 2295044, 2820357, 196870, 3344647, 2820608, 2296321, 3344898, 1771011, 197124, 2295301, 1245702, 1246727, 721664, 197377, 3345154, 721667, 1771268, 1245957, 3870470, 197383];
            }
            if (frame < 19) {
                return [-1, 1, 2, 3147779, 2098180, 2623493, 1573894, 1573895, 5247232, 524545, 524546, 259, 524548, 4722949, 1049862, 1048839, 2624000, 1049089, 1574402, 515, 1574404, 524805, 4723206, 2098695, 1050368, 2098945, 1050370, 525059, 772, 2624261, 2624262, 1574663, 4262912, 65537, 3213314, 65539, 1639428, 2164741, 589830, 1115143, 2689280, 1114369, 3738882, 2164995, 1115396, 1115397, 590086, 1115399, 1115648, 66049, 1639938, 1115651, 590340, 1639941, 3739142, 4787719, 1640192, 590593, 590594, 1640195, 1640196, 1640197, 1114886, 590599, 1704960, 2754561, 131074, 1180675, 5378052, 1180677, 131078, 131079, 1180928, 1180929, 1180930, 131331, 3804420, 4328709, 1179910, 5378311, 2755072, 655873, 131586, 2229763, 655876, 2230789, 131590, 2755079, 1181440, 2230017, 656130, 2755331, 131844, 2230021, 131846, 656135, 720896, 1245185, 720898, 196611, 2820100, 2294789, 1770502, 2820103, 1770752, 1246465, 196866, 2295043, 2296068, 2820357, 196870, 2820359, 2296320, 2295297, 2295298, 2295299, 197124, 2295301, 1245702, 1246727, 721664, 197377, 3345154, 721667, 1246980, 1246981, 3870470, 197383];
            }
            return [-1, 1, 2, 2623491, 2098180, 2623493, 1573894, 2623495, 5247232, 524545, 524546, 259, 260, 4197637, 1049862, 2098439, 2624000, 1049089, 1574402, 524803, 2098692, 524805, 4723206, 1574407, 1050368, 2098945, 1050370, 1049347, 772, 1574661, 2099974, 1574663, 4262912, 65537, 2689026, 589827, 1115140, 2164741, 589830, 1115143, 2689280, 1114369, 3214594, 2163971, 2689284, 1639685, 590086, 1115399, 1115648, 66049, 1639938, 1115651, 590340, 1639941, 3213830, 4788743, 1640192, 590593, 590594, 1640195, 1640196, 1640197, 1115910, 590599, 2754560, 3278849, 131074, 1180675, 5378052, 1704965, 655366, 131079, 1705216, 1180929, 1705218, 655619, 3804420, 3804421, 1179910, 5378311, 3279360, 655873, 131586, 2229763, 655876, 2230789, 131590, 2755079, 2230016, 2230017, 2230018, 2755331, 656132, 1705733, 131846, 1180423, 720896, 1246209, 720898, 196611, 2294788, 2295813, 1770502, 3344391, 1770752, 1246465, 196866, 1770755, 2820356, 2820357, 196870, 2295047, 2296320, 2295297, 2295298, 2296323, 197124, 2295301, 1245702, 1246727, 1245952, 197377, 2820866, 721667, 1246980, 1246981, 4394758, 197383];
        }
        if (frame < 21) {
            return [-1, 1, 2, 2099203, 2098180, 2099205, 1573894, 3147783, 5247232, 524545, 524546, 259, 260, 4197637, 1049862, 3148039, 2624000, 1049089, 1574402, 524803, 2099716, 524805, 4197894, 1574407, 1050368, 2098945, 1050370, 1050371, 772, 1050373, 2098950, 2098951, 4262912, 65537, 2164738, 589827, 1115140, 2164741, 1115142, 1115143, 2689280, 1114369, 3214594, 1639683, 3738884, 1639685, 590086, 1115399, 1115648, 66049, 1639938, 1115651, 590340, 2164229, 2689542, 4788743, 1640192, 590593, 1115906, 2164483, 1115908, 1640197, 1115910, 590599, 3804160, 3804161, 131074, 1180675, 5378052, 1704965, 655366, 131079, 1705216, 1180929, 2229506, 655619, 3804420, 2754821, 1179910, 5378311, 3279360, 655873, 131586, 2230787, 655876, 2229765, 131590, 2755079, 3279616, 2230017, 3279618, 2755331, 656132, 1705733, 131846, 1181447, 720896, 1246209, 1245186, 196611, 1770500, 2295813, 2294790, 3344391, 1770752, 1246465, 196866, 1770755, 3344644, 2820357, 196870, 1246471, 2820608, 2296321, 2295298, 2820611, 197124, 2295301, 1245702, 1246727, 1246976, 197377, 2820866, 721667, 1246980, 1245957, 4394758, 197383];
        }
        if (frame < 22) {
            return [-1, 1, 2, 2098179, 2098180, 1573893, 1573894, 3673095, 5247232, 524545, 524546, 259, 260, 3673349, 1049862, 4721927, 2624000, 1049089, 1574402, 524803, 2624004, 524805, 4197894, 1574407, 1050368, 2099969, 1050370, 1050371, 772, 525061, 2098950, 2098951, 4262912, 65537, 1639426, 1114115, 589828, 2164741, 1115142, 1115143, 2689280, 1114369, 3214594, 1639683, 5312772, 2163973, 590086, 1115399, 1115648, 590337, 1639938, 590339, 590340, 2164229, 2689542, 4788743, 1640192, 590593, 1115906, 2164483, 1115908, 1640197, 1640198, 1114887, 4853760, 3804161, 131074, 1704963, 5378052, 2229253, 655366, 131079, 1705216, 1180929, 2754818, 655619, 3804420, 1705221, 1179910, 5378311, 3804672, 131585, 131586, 2755075, 1180164, 1705477, 131590, 2230791, 3804928, 2230017, 4329218, 3279619, 656132, 1705733, 131846, 1181447, 720896, 1770497, 1246210, 196611, 1246212, 2820101, 2295814, 3344391, 1770752, 1246465, 196866, 1770755, 3869956, 2820357, 196870, 721159, 2820608, 2296321, 1771010, 2820611, 197124, 1771013, 1245702, 1246727, 1771264, 197377, 2820866, 721667, 1246980, 1245957, 4394758, 721671];
        }
        return [-1, 1, 2, 1573891, 2098180, 2098181, 1573894, 3147783, 5247232, 524545, 524546, 259, 260, 3148037, 1049862, 3673351, 2624000, 1049089, 2099714, 524803, 2624004, 524805, 4197894, 1574407, 1050368, 2098945, 1050370, 1050371, 772, 1050373, 2099974, 2099975, 4262912, 65537, 2689026, 1115139, 589828, 2164741, 1115142, 1115143, 2689280, 1115393, 3214594, 1639683, 4263172, 2689285, 590086, 1115399, 1115648, 590337, 1639938, 1114627, 590340, 2689541, 2164230, 4788743, 1640192, 1114881, 1640194, 2164483, 1115908, 1640197, 1640198, 1114887, 3804160, 3278849, 131074, 1180675, 5378052, 1704965, 655366, 131079, 1705216, 1180929, 2230530, 655619, 3804420, 2230533, 1180934, 5902599, 3804672, 655873, 131586, 2230787, 1180164, 1705477, 131590, 2755079, 3279616, 1705729, 3804930, 3279619, 656132, 1705733, 131846, 1181447, 720896, 1246209, 1246210, 196611, 1770500, 2820101, 2295814, 2820103, 1770752, 1246465, 196866, 1770755, 4394244, 2820357, 196870, 721159, 2820608, 2820609, 2820610, 3344899, 197124, 2295301, 1245702, 1245703, 1771264, 197377, 2820866, 721667, 1246980, 721669, 4394758, 721671];
    }
    if (frame < 34) {
        if (frame < 28) {
            if (frame < 25) {
                if (frame < 24) {
                    return [-1, 1, 2, 1573891, 1573892, 2098181, 1573894, 2623495, 5247232, 524545, 524546, 259, 524548, 2623749, 1049862, 2623751, 2624000, 1050113, 2624002, 515, 2624004, 524805, 3673606, 1574407, 1050368, 2098945, 1574658, 525059, 525060, 1050373, 2099974, 2099975, 4262912, 65537, 3213314, 1115139, 589828, 2163717, 1114118, 1115143, 2689280, 1115393, 3738882, 1115395, 2689284, 2689285, 590086, 1114375, 1115648, 590337, 1639938, 1115651, 590340, 3213829, 1639942, 4263431, 1640192, 1115905, 2164482, 2164483, 1115908, 1640197, 1640198, 1114887, 2754560, 2754561, 131074, 1180675, 5378052, 1704965, 655366, 131079, 1705216, 1180929, 2229506, 1180931, 3804420, 2754821, 1180934, 5902599, 3804672, 1180161, 655874, 2230787, 1181188, 1181189, 131590, 2755079, 2231040, 1705729, 3804930, 3804931, 656132, 1705733, 131846, 1181447, 720896, 1246209, 1246210, 196611, 1770500, 3344389, 2820102, 2295815, 2295040, 1246465, 196866, 2295043, 4919556, 2820357, 196870, 721159, 2296320, 3344897, 3345922, 3870211, 197124, 2295301, 1245702, 1245703, 1771264, 197377, 2820866, 197379, 1246980, 721669, 4394758, 721671];
                }
                return [-1, 1, 2, 1573891, 1573892, 2098181, 1573894, 1573895, 5247232, 524545, 524546, 259, 524548, 2099461, 1574150, 1574151, 2624000, 1050113, 3148290, 515, 2624004, 517, 3673606, 1574407, 1574656, 2098945, 1574658, 525059, 525060, 1574661, 2624262, 2624263, 4262912, 65537, 3738626, 1639427, 589828, 2163717, 589830, 1115143, 2689280, 1115393, 3738882, 1115395, 1639684, 3213573, 590086, 590087, 1115648, 590337, 1639938, 1115651, 590340, 3739141, 1115654, 4263431, 1640192, 1115905, 2689794, 2164483, 1115908, 1640197, 1640198, 1114887, 1704960, 2229249, 131074, 1179651, 5378052, 1180677, 1179654, 131079, 1705216, 1180929, 1705218, 1180931, 3804420, 3279109, 1180934, 5902599, 3804672, 1181185, 655874, 2230787, 1181188, 1181189, 131590, 2755079, 1705728, 1705729, 3279618, 3804931, 1180420, 2230021, 131846, 1181447, 720896, 1246209, 1246210, 196611, 1770500, 3345413, 2820102, 1770503, 2820352, 1770753, 196866, 2296067, 5443844, 2820357, 196870, 721159, 2296320, 3345921, 4394498, 3870211, 197124, 2295301, 721414, 1245703, 2295552, 197377, 2820866, 197379, 1246980, 721669, 4919046, 721671];
            }
            if (frame < 26) {
                return [-1, 1, 2, 1573891, 1573892, 1573893, 1573894, 1573895, 5247232, 524545, 524546, 259, 524548, 2099461, 1574150, 1574151, 2624000, 1050113, 2624002, 524803, 2098692, 524805, 3673606, 1574407, 1574656, 1574657, 1574658, 1050371, 525060, 1574661, 2099974, 2624263, 4262912, 65537, 3213314, 1639427, 589828, 2164741, 589830, 1639431, 2689280, 1115393, 3738882, 1115395, 1639684, 2689285, 590086, 1114375, 1639936, 590337, 1639938, 1115651, 590340, 3739141, 1114630, 3739143, 1640192, 1115905, 2689794, 2164483, 1640196, 1640197, 1640198, 590599, 1704960, 1704961, 131074, 1179651, 5378052, 1180677, 1179654, 131079, 1705216, 1705217, 1705218, 1180931, 3280132, 2754821, 1180934, 5902599, 3804672, 1181185, 655874, 2230787, 1181188, 1181189, 131590, 2755079, 1705728, 1705729, 2755330, 3804931, 1181444, 2230021, 131846, 1181447, 720896, 1246209, 1246210, 720899, 1770500, 2820101, 2820102, 2294791, 2295040, 1246465, 721154, 2820355, 5443844, 2820357, 196870, 1246471, 2296320, 3870209, 3870210, 3344899, 197124, 2295301, 1245702, 1245703, 2295552, 197377, 2820866, 197379, 1246980, 721669, 4920070, 721671];
            }
            if (frame < 27) {
                return [-1, 1, 2, 1573891, 2098180, 1573893, 1573894, 1573895, 5247232, 1048833, 258, 259, 524548, 2098437, 1574150, 2098439, 2624000, 1050113, 2624002, 1050115, 1574404, 1050117, 3673606, 1574407, 1574656, 1574657, 1574658, 1574659, 525060, 1574661, 2098950, 2624263, 4262912, 65537, 2164738, 1639427, 589828, 2164741, 589830, 1639431, 2689280, 1115393, 3738882, 1639683, 2163972, 2164997, 590086, 1115399, 1639936, 590337, 1639938, 1114627, 590340, 4263429, 590342, 3739143, 1640192, 1114881, 2689794, 2165507, 1640196, 1640197, 1640198, 590599, 1704960, 1704961, 131074, 1180675, 5378052, 1180677, 1179654, 131079, 1705216, 1705217, 1705218, 655619, 3280132, 2754821, 1180934, 5903623, 3279360, 1180161, 655874, 2230787, 1181188, 1180165, 131590, 2755079, 1705728, 1705729, 2230018, 3279619, 1181444, 2230021, 131846, 1181447, 720896, 1245185, 1246210, 720899, 1246212, 2820101, 2820102, 2294791, 1770752, 1246465, 721154, 2820355, 5443844, 2820357, 196870, 1770759, 2296320, 3870209, 2820610, 2296323, 197124, 2296325, 1246726, 721415, 2296576, 197377, 2820866, 197379, 1771268, 1246981, 4920070, 721671];
            }
            return [-1, 1, 524290, 1573891, 2099204, 1573893, 1573894, 1573895, 5247232, 1049857, 258, 259, 524548, 1574149, 1574150, 2098439, 2624000, 1050113, 2099714, 1574403, 1574404, 1574405, 3673606, 1050119, 1574656, 1574657, 1574658, 2099971, 525060, 1574661, 2098950, 2624263, 4262912, 65537, 1639426, 1639427, 589828, 2164741, 589830, 1639431, 2689280, 1114369, 3738882, 1639683, 2163972, 2163973, 590086, 1115399, 1639936, 590337, 1639938, 1114627, 590340, 4788741, 590342, 3213831, 1640192, 1114881, 2689794, 2165507, 1640196, 1640197, 1640198, 590599, 1704960, 1704961, 131074, 1180675, 5378052, 1180677, 1179654, 131079, 1705216, 1705217, 1705218, 655619, 3279108, 2754821, 1180934, 5903623, 3279360, 655873, 131586, 2230787, 1181188, 1180165, 131590, 2755079, 1705728, 1705729, 1705730, 2755331, 1705732, 2231045, 656134, 1181447, 720896, 1245185, 1246210, 720899, 1245188, 2294789, 2820102, 2295815, 1246464, 1246465, 721154, 3344643, 5443844, 3344645, 196870, 2296071, 2296320, 4394497, 2295298, 1771011, 197124, 2820613, 1246726, 721415, 2296576, 197377, 2820866, 197379, 1771268, 1246981, 4920070, 721671];
        }
        if (frame < 31) {
            if (frame < 29) {
                return [-1, 1, 524290, 2098179, 2099204, 1573893, 1573894, 1573895, 5247232, 1049857, 258, 259, 524548, 1574149, 1574150, 2098439, 2624000, 1050113, 2099714, 1574403, 1574404, 1050117, 3673606, 1050119, 1574656, 1050369, 1574658, 1574659, 525060, 1574661, 1574662, 2624263, 4262912, 65537, 2164738, 1639427, 589828, 2164741, 589830, 1639431, 2689280, 1115393, 3738882, 1639683, 1639684, 1639685, 590086, 1115399, 2164224, 590337, 1639938, 1114627, 590340, 4788741, 1115654, 3213831, 1640192, 1114881, 2164482, 2165507, 1640196, 1640197, 1640198, 590599, 1704960, 1180673, 131074, 1179651, 5378052, 1180677, 1180678, 131079, 1705216, 1705217, 1705218, 655619, 3279108, 2754821, 1180934, 5903623, 3279360, 655873, 655874, 2229763, 1181188, 655877, 131590, 3279367, 1705728, 1705729, 1705730, 2755331, 1705732, 2231045, 656134, 1181447, 720896, 1246209, 1246210, 720899, 1246212, 2295813, 2820102, 2820103, 1246464, 1246465, 721154, 3869955, 4919556, 3344645, 196870, 2295047, 2820608, 3870209, 1771010, 1246723, 197124, 2296325, 1246726, 721415, 2296576, 197377, 2820866, 197379, 1771268, 1246981, 4920070, 721671];
            }
            if (frame < 30) {
                return [-1, 1, 524290, 2099203, 2623492, 1573893, 1573894, 1573895, 5247232, 1049857, 258, 259, 1048836, 1574149, 1574150, 1574151, 3148288, 1050113, 2099714, 1574403, 1050116, 1049093, 3673606, 1050119, 1574656, 1050369, 1574658, 1050371, 525060, 1574661, 1574662, 2624263, 4262912, 65537, 2689026, 1639427, 589828, 2164741, 589830, 1639431, 2689280, 1115393, 3738882, 1639683, 1639684, 1639685, 590086, 1115399, 2165248, 590337, 1639938, 1114627, 590340, 5313029, 1115654, 2689543, 1640192, 1115905, 1640194, 2689795, 1640196, 1640197, 2164486, 1114887, 1704960, 1180673, 131074, 1179651, 5378052, 1180677, 1180678, 131079, 1705216, 1705217, 1705218, 1180931, 3279108, 2230533, 1180934, 5903623, 2755072, 655873, 655874, 2229763, 1181188, 655877, 655878, 3279367, 1181440, 1705729, 2230018, 2231043, 1705732, 2231045, 656134, 1181447, 720896, 1246209, 1770498, 720899, 1246212, 2820101, 2820102, 2820103, 1245440, 1246465, 721154, 4394243, 4919556, 3344645, 196870, 1770759, 2820608, 3870209, 1246722, 1246723, 197124, 2296325, 1245702, 721415, 2820864, 197377, 2820866, 197379, 1771268, 1246981, 4920070, 1245959];
            }
            return [-1, 1, 524290, 2623491, 2623492, 1049605, 1573894, 1049607, 5247232, 1049857, 258, 259, 1049860, 1574149, 1574150, 1049863, 3148288, 1574401, 2098690, 1050115, 1050116, 524805, 3673606, 1050119, 1574656, 525057, 1574658, 525059, 772, 1574661, 1574662, 3148551, 4787200, 65537, 3213314, 1639427, 65540, 2689029, 589830, 1639431, 2689280, 1115393, 3738882, 1639683, 1115396, 1639685, 1114374, 1115399, 2165248, 590337, 1639938, 1114627, 590340, 5313029, 1639942, 2689543, 1640192, 1115905, 1114882, 2689795, 1640196, 1640197, 2164486, 1114887, 1704960, 1179649, 655362, 1179651, 5378052, 1704965, 1180678, 131079, 1705216, 1705217, 1705218, 1180931, 3279108, 2229509, 1180934, 5903623, 2755072, 655873, 655874, 2229763, 1181188, 655877, 655878, 3279367, 1181440, 1705729, 2231042, 2231043, 1705732, 2231045, 1181446, 1181447, 720896, 1246209, 1770498, 1245187, 1246212, 2820101, 2820102, 3344391, 721152, 1246465, 721154, 4918531, 4394244, 3344645, 196870, 1246471, 2820608, 3345921, 1245698, 721411, 197124, 2296325, 1245702, 721415, 2820864, 197377, 2820866, 197379, 1771268, 1246981, 4920070, 1246983];
        }
        if (frame < 32) {
            return [-1, 1, 524290, 3147779, 2623492, 1049605, 1573894, 1049607, 5247232, 1049857, 258, 259, 1049860, 1574149, 1574150, 1049863, 3148288, 1574401, 2624002, 1050115, 1050116, 524805, 3673606, 1050119, 1574656, 525057, 1574658, 525059, 772, 1574661, 1574662, 2624263, 4787200, 65537, 3213314, 2163715, 65540, 2689029, 589830, 1639431, 2689280, 1115393, 3738882, 1115395, 1115396, 1639685, 1115398, 1115399, 2164224, 590337, 1639938, 590339, 590340, 5313029, 1639942, 2165255, 1640192, 1115905, 1114882, 2689795, 1640196, 2164485, 2164486, 1114887, 1180672, 655361, 655362, 655363, 5378052, 1180677, 1180678, 131079, 1705216, 1705217, 1705218, 1180931, 3279108, 2230533, 1180934, 5903623, 2755072, 655873, 655874, 2229763, 1181188, 655877, 655878, 3279367, 1181440, 1705729, 1705730, 2231043, 2230020, 2755333, 1181446, 1181447, 1245184, 1246209, 1770498, 1245187, 1246212, 2820101, 2820102, 3344391, 721152, 1246465, 721154, 4919555, 4394244, 3344645, 196870, 1246471, 2820608, 3345921, 1245698, 721411, 197124, 2295301, 1245702, 721415, 2820864, 197377, 2820866, 197379, 1771268, 1246981, 4920070, 1246983];
        }
        if (frame < 33) {
            return [-1, 1, 524290, 3673091, 2623492, 1049605, 1573894, 1049607, 5247232, 1574145, 258, 259, 1049860, 2098437, 1574150, 1049863, 3148288, 1574401, 3148290, 1050115, 1050116, 524805, 3673606, 1050119, 1574656, 525057, 1574658, 525059, 772, 1574661, 1574662, 2099975, 4788224, 65537, 2689026, 2164739, 65540, 2689029, 589830, 1639431, 2689280, 1115393, 3738882, 1114371, 1115396, 1115397, 1115398, 1115399, 1639936, 66049, 1639938, 590339, 590340, 5313029, 1115654, 2165255, 2164480, 1114881, 590594, 2689795, 1640196, 2164485, 2164486, 1114887, 1180672, 655361, 655362, 655363, 5378052, 1180677, 1180678, 131079, 1705216, 1705217, 1705218, 1180931, 3279108, 2754821, 1180934, 5903623, 2229760, 655873, 655874, 2229763, 1181188, 655877, 655878, 3279367, 1181440, 2230017, 1705730, 2231043, 2230020, 2755333, 1705734, 1181447, 1246208, 1246209, 1770498, 1245187, 1246212, 2294789, 2820102, 3344391, 721152, 1246465, 721154, 5443843, 3869956, 3344645, 196870, 1245447, 2296320, 3344897, 1246722, 1245699, 197124, 1771013, 1245702, 721415, 2820864, 197377, 2296578, 197379, 1246980, 1246981, 4920070, 1246983];
        }
        return [-1, 1, 524290, 4197379, 2623492, 1049605, 1573894, 1049607, 5247232, 1574145, 258, 259, 1049860, 2098437, 1574150, 1049863, 3149312, 1574401, 3673602, 1050115, 1049092, 524805, 3149318, 1050119, 1574656, 525057, 1574658, 525059, 772, 1574661, 1574662, 2099975, 4788224, 65537, 2689026, 2164739, 65540, 2689029, 589830, 1639431, 2689280, 1115393, 3738882, 590083, 1115396, 1115397, 1115398, 1115399, 1639936, 66049, 1639938, 590339, 590340, 5313029, 1114630, 2164231, 2164480, 1114881, 590594, 2689795, 1640196, 2164485, 2165510, 1115911, 1180672, 655361, 1179650, 655363, 5378052, 1180677, 1180678, 131079, 1705216, 1705217, 1705218, 1179907, 2754820, 2754821, 1180934, 6427911, 2229760, 655873, 655874, 2229763, 1181188, 655877, 655878, 3279367, 1181440, 2230017, 1181442, 2231043, 2230020, 2755333, 2230022, 1181447, 1246208, 1246209, 1770498, 1245187, 1246212, 1770501, 2820102, 3344391, 196864, 1246465, 721154, 5443843, 3344644, 3345669, 196870, 721159, 2295296, 3344897, 1246722, 1245699, 197124, 1771013, 721414, 197127, 2820864, 721665, 2296578, 197379, 1246980, 1246981, 4920070, 1246983];
    }
    if (frame < 40) {
        if (frame < 37) {
            if (frame < 35) {
                return [-1, 1, 524290, 4197379, 2099204, 1049605, 2098182, 1049607, 5247232, 1574145, 258, 259, 1574148, 2623749, 1574150, 1049863, 3149312, 1574401, 3673602, 1050115, 1050116, 524805, 3673606, 1050119, 1574656, 525057, 2098946, 525059, 772, 1574661, 1574662, 2098951, 4788224, 65537, 2689026, 2689027, 65540, 2689029, 589830, 1639431, 2689280, 1115393, 3738882, 590083, 1115396, 1114373, 1115398, 1115399, 1639936, 66049, 1639938, 590339, 590340, 4788741, 590342, 2164231, 2165504, 590593, 590594, 2689795, 1640196, 2164485, 2165510, 1115911, 1180672, 655361, 1179650, 655363, 5378052, 1180677, 1180678, 131079, 1705216, 1705217, 1180930, 655619, 2754820, 2754821, 1180934, 6427911, 1705472, 655873, 655874, 2229763, 1181188, 131589, 655878, 3279367, 1180416, 2230017, 1181442, 2230019, 2230020, 2755333, 2230022, 1181447, 1770496, 1246209, 1770498, 1246211, 1246212, 1770501, 2820102, 3344391, 196864, 1246465, 721154, 5443843, 3344644, 3869957, 196870, 721159, 2820608, 3344897, 1245698, 721411, 197124, 1246725, 721414, 197127, 2820864, 721665, 2296578, 197379, 1246980, 1246981, 5444358, 1771271];
            }
            if (frame < 36) {
                return [-1, 1, 1048578, 4722691, 2098180, 1049605, 2098182, 1048583, 5247232, 1574145, 258, 259, 1574148, 3148037, 1574150, 1049863, 3149312, 1574401, 3673602, 1050115, 1050116, 524805, 3673606, 1050119, 1574656, 525057, 2098946, 525059, 772, 1574661, 1050374, 2098951, 4788224, 65537, 2164738, 3213315, 65540, 2689029, 589830, 1639431, 2689280, 1115393, 3738882, 590083, 1115396, 590085, 1115398, 1115399, 1639936, 66049, 1639938, 590339, 590340, 4263429, 590342, 2164231, 2165504, 590593, 590594, 2689795, 1640196, 2165509, 2165510, 1115911, 1180672, 655361, 1179650, 655363, 5378052, 1180677, 1180678, 131079, 1705216, 1705217, 1180930, 655619, 3279108, 2230533, 1180934, 6427911, 1705472, 655873, 131586, 2229763, 1705476, 131589, 655878, 3279367, 1180416, 2230017, 1181442, 2230019, 2230020, 2755333, 2230022, 1181447, 2294784, 1246209, 1770498, 1246211, 1246212, 1770501, 2820102, 3344391, 196864, 1245441, 721154, 5443843, 2820356, 3869957, 196870, 721159, 2820608, 3344897, 721410, 721411, 197124, 1246725, 721414, 197127, 2820864, 721665, 2296578, 197379, 1771268, 1246981, 5444358, 1771271];
            }
            return [-1, 1, 1049602, 5246979, 1573892, 1048581, 2098182, 1048583, 5771520, 1574145, 258, 259, 1574148, 3673349, 1574150, 1049863, 3149312, 1574401, 3673602, 1050115, 1050116, 524805, 3673606, 1050119, 1574656, 769, 2098946, 525059, 772, 1574661, 1050374, 1574663, 4788224, 65537, 2163714, 3213315, 65540, 2689029, 65542, 1639431, 2689280, 1115393, 3738882, 590083, 1115396, 590085, 1639686, 1115399, 1639936, 66049, 2164226, 590339, 590340, 3739141, 590342, 2164231, 2689792, 590593, 590594, 2689795, 1640196, 2165509, 2165510, 1114887, 1180672, 655361, 1180674, 655363, 5378052, 1180677, 1180678, 655367, 1705216, 1705217, 1180930, 655619, 3279108, 2229509, 1180934, 6427911, 1705472, 655873, 131586, 1705475, 1705476, 131589, 655878, 3280391, 1180416, 2230017, 1181442, 1705731, 2230020, 2755333, 2230022, 1181447, 2295808, 1246209, 1770498, 1246211, 1246212, 1770501, 2820102, 3344391, 196864, 1245441, 721154, 5443843, 2820356, 3869957, 196870, 721159, 3344896, 3344897, 721410, 721411, 197124, 721413, 721414, 197127, 2820864, 721665, 2296578, 197379, 1771268, 1246981, 5444358, 1771271];
        }
        if (frame < 38) {
            return [-1, 1, 1049602, 5246979, 1573892, 1048581, 2098182, 1048583, 5772544, 2098433, 258, 259, 2623748, 3673349, 1574150, 1048839, 3149312, 1574401, 3148290, 1050115, 1050116, 524805, 3673606, 1050119, 1574656, 769, 2098946, 525059, 772, 1574661, 1050374, 1574663, 4788224, 65537, 2689026, 3213315, 65540, 2689029, 65542, 1639431, 2689280, 1115393, 4263170, 590083, 1115396, 590085, 1639686, 1115399, 2165248, 66049, 2164226, 590339, 590340, 3739141, 590342, 2165255, 2689792, 590593, 590594, 2689795, 1640196, 2165509, 2165510, 1114887, 1180672, 655361, 1704962, 655363, 5378052, 1180677, 1704966, 655367, 1705216, 1705217, 1180930, 655619, 3279108, 1705221, 1180934, 6427911, 1705472, 655873, 131586, 1705475, 1705476, 131589, 655878, 3804679, 1180416, 2230017, 1181442, 1705731, 2230020, 2755333, 1705734, 1180423, 2820096, 1246209, 1770498, 1246211, 1246212, 1770501, 2820102, 3344391, 196864, 721153, 721154, 5443843, 2296068, 4394245, 196870, 721159, 3344896, 3345921, 721410, 721411, 197124, 721413, 721414, 197127, 2820864, 721665, 2296578, 197379, 1771268, 1246981, 5444358, 2295559];
        }
        if (frame < 39) {
            return [-1, 1, 1049602, 5246979, 1049604, 524293, 2098182, 524295, 5772544, 2099457, 258, 259, 3148036, 4197637, 1574150, 524551, 3149312, 2098689, 2624002, 524803, 1049092, 524805, 3673606, 1050119, 1574656, 769, 2099970, 771, 772, 1574661, 1050374, 1574663, 4788224, 65537, 3738626, 3213315, 65540, 2689029, 65542, 1639431, 2689280, 1639681, 4263170, 590083, 1115396, 590085, 1639686, 1115399, 2689536, 66049, 2164226, 590339, 590340, 3214853, 590342, 2689543, 2689792, 590593, 590594, 2689795, 1640196, 2165509, 2165510, 1114887, 1180672, 655361, 2230274, 655363, 5378052, 1180677, 1704966, 655367, 1705216, 1705217, 1180930, 655619, 3279108, 1705221, 1180934, 6427911, 1705472, 655873, 131586, 1705475, 1705476, 131589, 655878, 3804679, 1180416, 2230017, 1705730, 1705731, 2230020, 2755333, 1705734, 656135, 3344384, 720897, 1770498, 1246211, 1246212, 1770501, 2820102, 2820103, 196864, 721153, 721154, 5443843, 2296068, 4394245, 196870, 721159, 3344896, 3870209, 721410, 721411, 197124, 721413, 721414, 197127, 2820864, 1245953, 2296578, 197379, 1246980, 1245957, 5444358, 2295559];
        }
        return [-1, 1, 1049602, 5246979, 1049604, 524293, 2098182, 524295, 5772544, 2623745, 258, 259, 4197636, 4722949, 1574150, 524551, 3148288, 2098689, 2098690, 524803, 1049092, 517, 3673606, 1050119, 1574656, 769, 2099970, 771, 772, 1574661, 1050374, 1574663, 4788224, 65537, 4262914, 2689027, 65540, 2689029, 65542, 1639431, 2689280, 1639681, 4263170, 590083, 1115396, 590085, 1639686, 1115399, 3213824, 66049, 2164226, 590339, 590340, 3213829, 590342, 2689543, 3214080, 590593, 590594, 3214083, 1640196, 2689797, 2164486, 1114887, 1180672, 131073, 3278850, 655363, 5378052, 1180677, 1704966, 655367, 1705216, 1180929, 1180930, 655619, 3279108, 1705221, 1180934, 6427911, 1181184, 655873, 131586, 1705475, 1705476, 131589, 655878, 3804679, 656128, 2230017, 1705730, 1705731, 2231044, 2755333, 1181446, 656135, 3869696, 720897, 1770498, 1246211, 1246212, 1770501, 2295814, 2820103, 196864, 721153, 1245442, 4919555, 2296068, 4394245, 196870, 721159, 3344896, 3870209, 721410, 721411, 197124, 197125, 721414, 197127, 2820864, 1246977, 2296578, 197379, 1246980, 1245957, 5444358, 2295559];
    }
    if (frame < 43) {
        if (frame < 41) {
            return [-1, 1, 1573890, 5246979, 1049604, 524293, 2098182, 524295, 5772544, 2623745, 258, 259, 3673348, 4722949, 1049862, 524551, 3148288, 2099713, 2099714, 524803, 1049092, 517, 3673606, 1049095, 1574656, 769, 2099970, 771, 772, 1574661, 1050374, 1574663, 4788224, 65537, 4262914, 2689027, 65540, 2689029, 65542, 1639431, 2689280, 1639681, 4263170, 590083, 1115396, 65797, 1639686, 1114375, 3214848, 66049, 2164226, 590339, 590340, 3213829, 590342, 3213831, 3214080, 590593, 590594, 3214083, 1640196, 2689797, 2164486, 1114887, 1180672, 131073, 2230274, 655363, 5378052, 1180677, 1704966, 1180679, 1705216, 1180929, 1180930, 655619, 3279108, 1705221, 1180934, 6427911, 1181184, 131585, 131586, 1705475, 1705476, 131589, 655878, 3804679, 656128, 2230017, 1181442, 1705731, 2230020, 3279621, 1705734, 656135, 3869696, 720897, 1770498, 1246211, 1245188, 1770501, 2295814, 2820103, 196864, 721153, 1245442, 4919555, 2296068, 4394245, 721158, 721159, 3344896, 3870209, 197122, 197123, 197124, 197125, 197126, 197127, 2820864, 1246977, 2296578, 197379, 1771268, 721669, 5444358, 2295559];
        }
        if (frame < 42) {
            return [-1, 1, 1573890, 5246979, 1048580, 524293, 2099206, 524295, 6296832, 2623745, 258, 259, 3148036, 5247237, 1049862, 524551, 3148288, 2099713, 2099714, 524803, 1050116, 517, 3149318, 1049095, 2098944, 769, 2099970, 771, 772, 1574661, 1050374, 1574663, 4788224, 65537, 3738626, 2689027, 65540, 2689029, 65542, 1639431, 2689280, 1639681, 4263170, 65795, 1115396, 65797, 1639686, 1114375, 3739136, 66049, 1639938, 590339, 590340, 2689541, 66054, 3213831, 3214080, 590593, 590594, 3214083, 1640196, 2689797, 2164486, 1114887, 1180672, 131073, 1704962, 131075, 5378052, 1180677, 1704966, 1704967, 1705216, 1180929, 1180930, 131331, 3279108, 1705221, 1180934, 6427911, 1181184, 131585, 131586, 1705475, 1705476, 131589, 655878, 3804679, 656128, 2230017, 1181442, 1705731, 2230020, 3279621, 2231046, 656135, 4393984, 720897, 1770498, 1246211, 1245188, 1770501, 2295814, 2820103, 196864, 721153, 1245442, 4394243, 2296068, 4919557, 721158, 721159, 3344896, 3870209, 197122, 197123, 197124, 197125, 197126, 197127, 2820864, 1246977, 2296578, 197379, 1771268, 721669, 5444358, 2295559];
        }
        return [-1, 1, 2098178, 5771267, 524292, 524293, 2099206, 524295, 6296832, 2623745, 258, 259, 3148036, 5247237, 1049862, 524551, 3148288, 2099713, 2099714, 524803, 1050116, 517, 3148294, 524807, 2098944, 769, 2099970, 771, 772, 1574661, 1049350, 1574663, 4788224, 65537, 3738626, 2163715, 65540, 2689029, 65542, 1115143, 2689280, 1639681, 4263170, 65795, 1115396, 65797, 2163974, 1114375, 4263424, 66049, 1639938, 590339, 590340, 2689541, 66054, 3213831, 3214080, 590593, 590594, 3214083, 1640196, 2689797, 2164486, 1114887, 1180672, 131073, 655362, 131075, 5378052, 1180677, 1704966, 2754567, 1705216, 1180929, 1180930, 131331, 3279108, 1705221, 1705222, 6427911, 1181184, 131585, 131586, 1705475, 1705476, 131589, 655878, 3804679, 656128, 1705729, 1181442, 1705731, 2230020, 3279621, 2755334, 656135, 4393984, 720897, 1770498, 1246211, 720900, 1770501, 2295814, 2820103, 196864, 721153, 1245442, 4394243, 2296068, 4919557, 721158, 196871, 2820608, 3870209, 197122, 197123, 197124, 197125, 197126, 197127, 2820864, 1246977, 2296578, 197379, 1771268, 721669, 5444358, 2295559];
    }
    if (frame < 44) {
        return [-1, 1, 2098178, 5246979, 524292, 524293, 2099206, 524295, 6296832, 2623745, 258, 259, 2623748, 5771525, 1049862, 524551, 3148288, 2099713, 2624002, 515, 1049092, 517, 3148294, 524807, 2098944, 769, 2099970, 771, 772, 1574661, 1050374, 1574663, 4788224, 65537, 3214338, 2689027, 65540, 2689029, 65542, 1115143, 2689280, 1639681, 4263170, 65795, 1115396, 65797, 2163974, 590087, 3739136, 66049, 1639938, 590339, 590340, 2689541, 66054, 3214855, 3214080, 590593, 66306, 3214083, 1640196, 2689797, 2165510, 1114887, 1180672, 131073, 1704962, 131075, 5378052, 1180677, 1704966, 1704967, 1705216, 1180929, 1180930, 131331, 3279108, 1705221, 1705222, 6427911, 1181184, 131585, 131586, 1705475, 1705476, 131589, 655878, 3804679, 656128, 2230017, 1181442, 1705731, 2230020, 3279621, 2230022, 656135, 4393984, 720897, 1770498, 1246211, 720900, 1770501, 2294790, 2820103, 196864, 721153, 1246466, 4394243, 2820356, 4919557, 721158, 196871, 3344896, 3870209, 197122, 197123, 197124, 197125, 197126, 197127, 2820864, 1246977, 2296578, 197379, 1771268, 721669, 5444358, 2295559];
    }
    if (frame < 45) {
        return [-1, 1, 2099202, 5246979, 524292, 524293, 2099206, 524295, 6296832, 2623745, 258, 259, 2099460, 5772549, 1049862, 524551, 3148288, 2624001, 2624002, 515, 524804, 517, 3149318, 524807, 2098944, 769, 2099970, 771, 772, 1574661, 1050374, 2098951, 5312512, 65537, 2689026, 3213315, 65540, 2689029, 65542, 1115143, 2689280, 1639681, 4263170, 65795, 1115396, 65797, 2163974, 590087, 3739136, 66049, 1639938, 590339, 590340, 2689541, 66054, 3739143, 3214080, 66305, 66306, 3214083, 1640196, 2689797, 2165510, 1114887, 1180672, 131073, 2229250, 131075, 5378052, 1180677, 1704966, 1180679, 1705216, 1180929, 1180930, 131331, 3279108, 1180933, 1705222, 6427911, 1181184, 131585, 131586, 1181187, 1705476, 131589, 131590, 3804679, 656128, 2230017, 1181442, 1705731, 2231044, 3279621, 1705734, 656135, 4918272, 196609, 1770498, 1246211, 720900, 1246213, 2294790, 2820103, 196864, 196865, 1246466, 3869955, 2820356, 4919557, 1245446, 196871, 3344896, 3870209, 197122, 197123, 197124, 197125, 197126, 197127, 2296576, 1771265, 2296578, 197379, 1771268, 721669, 5444358, 2296583];
    }
    return [-1, 1, 2623490, 5246979, 524292, 524293, 2099206, 524295, 6296832, 2623745, 258, 259, 2098436, 6296837, 1574150, 524551, 3148288, 2624001, 3148290, 515, 524804, 517, 3149318, 524807, 2098944, 769, 2099970, 771, 772, 1574661, 1050374, 2098951, 5312512, 65537, 2164738, 3213315, 65540, 2689029, 65542, 1115143, 2689280, 1639681, 4263170, 65795, 1115396, 65797, 2163974, 590087, 3213824, 66049, 1639938, 590339, 590340, 2689541, 66054, 3739143, 3215104, 66305, 66306, 3214083, 1640196, 2689797, 2165510, 1114887, 1180672, 131073, 2754562, 131075, 5378052, 1180677, 1704966, 655367, 1705216, 1180929, 1180930, 131331, 3279108, 1180933, 1705222, 6427911, 1181184, 131585, 131586, 1181187, 1705476, 131589, 131590, 3804679, 656128, 2230017, 1705730, 1705731, 2231044, 3280645, 1180422, 656135, 4919296, 196609, 1770498, 1246211, 720900, 1245189, 2294790, 2820103, 196864, 196865, 1246466, 3869955, 2820356, 4919557, 1246470, 196871, 3344896, 3870209, 197122, 197123, 197124, 197125, 197126, 197127, 2295552, 1771265, 2296578, 197379, 1771268, 721669, 5444358, 2296583];
}

(:extendedCode)
function sparks(key as Number) as Array<Number> {
    if (key < 96) {
        if (key < 48) {
            if (key < 24) {
                if (key < 12) {
                    if (key < 6) {
                        if (key < 3) {
                            if (key < 1) {
                                return [4,60572,60638,60716,88328,212566,223638,208431,219503,204721,142366,215368,185379,181669,130386,213610,224682];
                            }
                            if (key < 2) {
                                return [4,59192,60572,60638,89843,212566,223638,208431,219503,204721,142366,215368,185379,181669,130386,213610,224682];
                            }
                            return [4,59189,60569,60635,88307,212566,223638,208431,219503,204721,142366,215368,185379,181669,130386,213610,224682];
                        }
                        if (key < 4) {
                            return [4,57662,59036,59102,88307,212566,223638,208431,146501,219503,204721,142366,185379,134521,181669,213610,224682];
                        }
                        if (key < 5) {
                            return [4,56126,57566,86771,92849,212566,223638,208431,219503,204721,142366,185379,134521,224682,209475,220547,205340];
                        }
                        return [4,56123,57566,86762,108128,165418,223638,208431,219503,204721,185379,134521,224682,220547,205340,216412,227059];
                    }
                    if (key < 9) {
                        if (key < 7) {
                            return [4,56027,68375,85352,86750,165418,223638,219503,204721,226015,127584,185379,134521,224682,162327,220547,205340];
                        }
                        if (key < 8) {
                            return [4,53054,54491,83699,89783,165418,223638,219503,204721,134521,224682,162327,220547,227059,135565,131430,163371];
                        }
                        return [4,51422,51515,80624,106700,165418,223638,219503,142366,134521,115604,224682,162327,220547,135565,163371,221591];
                    }
                    if (key < 10) {
                        return [4,49886,51506,79085,105167,165418,223638,146501,219503,142366,134521,162327,220547,143410,163371,221591,144454];
                    }
                    if (key < 11) {
                        return [4,40700,51509,77540,106655,146501,142366,119739,162327,143410,120358,163371,144454,140319,117692,160280,141363];
                    }
                    return [4,48353,53027,79073,103592,146501,142366,123449,143410,124493,120358,144454,140319,121402,160280,109422,141363];
                }
                if (key < 18) {
                    if (key < 15) {
                        if (key < 13) {
                            return [4,39161,48317,54572,76007,103488,212566,142366,127584,123449,143410,128628,124493,182713,120358,225301,101441];
                        }
                        if (key < 14) {
                            return [4,46784,54524,80588,109805,103488,212566,161708,142366,127584,123449,181669,104532,162327,209475,111469,143410];
                        }
                        return [4,45248,54539,79055,108191,103488,212566,161708,99353,208431,95643,204721,142366,91508,127584,123449,181669];
                    }
                    if (key < 16) {
                        return [4,43724,56066,79058,86888,103488,212566,114560,161708,99353,208431,95643,204721,142366,91508,127584,123449];
                    }
                    if (key < 17) {
                        return [4,36080,57626,66683,69998,103488,212566,161708,99353,208431,95643,204721,142366,91508,127584,123449,108667];
                    }
                    return [4,42182,56066,79058,88364,103488,212566,114560,161708,99353,208431,95643,204721,142366,91508,127584,87373];
                }
                if (key < 21) {
                    if (key < 19) {
                        return [4,40646,57593,86744,91436,103488,212566,114560,161708,99353,208431,95643,204721,91508,127584,87373,123449];
                    }
                    if (key < 20) {
                        return [4,36041,59120,88241,116021,103488,212566,223638,88706,161708,99353,208431,84571,95643,204721,80436,91508];
                    }
                    return [4,63710,86678,117449,122162,67412,103488,223638,88706,161708,99353,208431,84571,95643,204721,80436,91508];
                }
                if (key < 22) {
                    return [4,74447,111314,120590,138935,67412,103488,114560,223638,88706,63277,99353,208431,84571,95643,204721,80436];
                }
                if (key < 23) {
                    return [4,69794,118976,119048,135809,56340,67412,103488,223638,88706,99353,208431,84571,95643,204721,80436,91508];
                }
                return [4,72941,80693,103580,117521,56340,67412,223638,208431,84571,95643,204721,80436,91508,65654,76726,185379];
            }
            if (key < 36) {
                if (key < 30) {
                    if (key < 27) {
                        if (key < 25) {
                            return [4,40706,59066,72959,83774,56340,223638,208431,95643,204721,142366,65654,76726,185379,61519,72591,119739];
                        }
                        if (key < 26) {
                            return [4,50006,60617,62222,88304,223638,219503,95643,142366,65654,76726,185379,61519,72591,119739,224682,162327];
                        }
                        return [4,49877,69911,89825,106670,165418,99353,219503,95643,142366,76726,185379,72591,119739,162327,100397,220547];
                    }
                    if (key < 28) {
                        return [4,36134,51422,77666,91373,165418,161708,99353,95643,142366,215368,80436,226015,76726,119739,162327,100397];
                    }
                    if (key < 29) {
                        return [4,37685,48371,79220,97523,56340,161708,99353,95643,142366,80436,226015,76726,221880,181669,217745,119739];
                    }
                    return [4,52988,82211,85364,100460,56340,212566,161708,99353,95643,204721,142366,80436,226015,138656,221880,61519];
                }
                if (key < 33) {
                    if (key < 31) {
                        return [4,54539,86912,97394,108311,56340,212566,161708,99353,193649,204721,142366,80436,226015,200586,138656,221880];
                    }
                    if (key < 32) {
                        return [4,93059,95861,120554,123533,56340,212566,223638,161708,99353,208431,193649,204721,80436,226015,200586,138656];
                    }
                    return [4,40640,55940,56192,57614,56340,212566,223638,161708,99353,208431,193649,204721,80436,226015,200586,138656];
                }
                if (key < 34) {
                    return [4,92795,97661,119033,123533,56340,212566,223638,161708,99353,208431,193649,204721,80436,226015,200586,138656];
                }
                if (key < 35) {
                    return [4,89714,94499,99203,114416,56340,212566,223638,161708,99353,208431,193649,204721,80436,189514,226015,200586];
                }
                return [4,56108,83576,86828,106733,56340,212566,223638,161708,99353,208431,204721,80436,189514,226015,200586,221880];
            }
            if (key < 42) {
                if (key < 39) {
                    if (key < 37) {
                        return [4,53099,66851,75890,83810,56340,212566,223638,161708,208431,219503,204721,80436,200586,185379,61519,181669];
                    }
                    if (key < 38) {
                        return [4,65144,71429,85160,86855,212566,223638,208431,219503,204721,185379,61519,224682,209475,220547,205340,201630];
                    }
                    return [4,36002,46853,49772,59267,223638,99353,204721,224682,205340,225301,221591,97306,202674,226345,222635,203293];
                }
                if (key < 40) {
                    return [4,37628,43655,48464,62147,96687,77345,225301,94640,223254,92593,221207,91165,89118,87071,104366,85024];
                }
                if (key < 41) {
                    return [4,43631,43700,52976,59189,56340,119739,96687,117692,73251,71204,110507,69157,108460,67110,106413,104366];
                }
                return [4,43682,45278,51491,73037,56340,99353,119739,57384,96687,116648,97306,117692,94640,114601,95259,92593];
            }
            if (key < 45) {
                if (key < 43) {
                    return [4,36101,36182,45203,56021,99353,119739,100397,96687,139700,116648,97306,136609,117692,98350,94640,137653];
                }
                if (key < 44) {
                    return [4,56036,73001,88289,105128,138656,119739,139700,113846,135565,116648,136609,117692,137653,133518,114601,134562];
                }
                return [4,40649,65258,79148,103550,162327,136898,139700,159661,160280,134851,137653,157614,158233,132804,154523,135606];
            }
            if (key < 46) {
                return [4,40691,72932,83741,103562,161708,162327,158617,159661,160280,161324,157614,158233,159277,155567,156186,153520];
            }
            if (key < 47) {
                return [4,51440,80609,85277,132767,223638,224682,162327,225301,163371,226345,222635,160280,223254,161324,224298,158233];
            }
            return [4,56048,85265,123644,135800,223638,219503,226015,221880,217745,224682,220547,205340,227059,222924,225301,163371];
        }
        if (key < 72) {
            if (key < 60) {
                if (key < 54) {
                    if (key < 51) {
                        if (key < 49) {
                            return [4,56048,86789,111254,120413,212566,223638,208431,219503,215368,226015,221880,217745,213610,224682,209475,220547];
                        }
                        if (key < 50) {
                            return [4,57584,86798,123641,135812,212566,223638,208431,219503,215368,226015,221880,217745,213610,224682,162327,209475];
                        }
                        return [4,57581,86795,89987,114416,212566,223638,208431,219503,215368,226015,221880,217745,213610,224682,162327,209475];
                    }
                    if (key < 52) {
                        return [4,57581,91490,97538,126701,212566,208431,226015,221880,217745,213610,162327,209475,205340,227059,222924,218789];
                    }
                    if (key < 53) {
                        return [4,77627,83687,94580,112805,212566,208431,153438,226015,221880,217745,213610,151680,209475,205340,154482,227059];
                    }
                    return [4,91409,111329,134498,148184,212566,150636,208431,217745,151680,209475,205340,218789,225301,206384,202674,226345];
                }
                if (key < 57) {
                    if (key < 55) {
                        return [4,99008,100610,131333,140453,212566,150636,223638,208431,219503,157573,204721,153438,224682,209475,220547,205340];
                    }
                    if (key < 56) {
                        return [4,68357,100514,114284,118994,223638,146501,219503,157573,204721,153438,224682,220547,158617,216412,154482,150347];
                    }
                    return [4,40643,66806,100562,135854,223638,161708,219503,157573,204721,153438,226015,221880,141033,224682,147545,220547];
                }
                if (key < 58) {
                    return [4,57569,65315,86765,100433,223638,161708,219503,157573,226015,221880,217745,224682,220547,158617,216412,154482];
                }
                if (key < 59) {
                    return [4,59102,63788,88307,105155,212566,223638,161708,219503,226015,221880,217745,213610,209475,220547,158617,216412];
                }
                return [4,59102,63794,88307,117470,212566,150636,161708,208431,146501,226015,221880,217745,141033,213610,209475,147545];
            }
            if (key < 66) {
                if (key < 63) {
                    if (key < 61) {
                        return [4,59102,62264,88298,114377,212566,150636,208431,146501,226015,138656,221880,217745,141033,213610,209475,147545];
                    }
                    if (key < 62) {
                        return [4,57506,60728,86753,114377,212566,208431,204721,185379,221880,217745,213610,209475,147545,205340,201630,182713];
                    }
                    return [4,59036,60638,60728,89846,212566,223638,208431,204721,185379,181669,217745,213610,224682,209475,147545,220547];
                }
                if (key < 64) {
                    return [4,60572,60638,60728,89834,212566,223638,208431,219503,204721,142366,185379,181669,217745,213610,224682,209475];
                }
                if (key < 65) {
                    return [4,36140,36215,56036,60749,212566,223638,208431,219503,204721,142366,215368,127584,185379,181669,119739,213610];
                }
                return [4,36143,36221,59222,66842,212566,223638,208431,219503,204721,142366,215368,127584,185379,181669,119739,213610];
            }
            if (key < 69) {
                if (key < 67) {
                    return [4,36173,54656,56036,68387,212566,223638,208431,219503,204721,142366,215368,185379,181669,119739,130386,213610];
                }
                if (key < 68) {
                    return [4,36203,56045,63875,66884,212566,114560,223638,99353,208431,146501,219503,204721,142366,185379,134521,181669];
                }
                return [4,46928,54509,62339,71342,212566,114560,223638,99353,208431,219503,95643,204721,142366,185379,134521,119739];
            }
            if (key < 70) {
                return [4,56129,57725,62144,66812,165418,114560,223638,208431,219503,95643,204721,116937,91508,185379,134521,130386];
            }
            if (key < 71) {
                return [4,50039,54473,56090,62036,165418,114560,223638,88706,219503,84571,121072,95643,204721,116937,226015,91508];
            }
            return [4,46820,48461,54353,55949,165418,114560,223638,88706,219503,84571,121072,95643,204721,116937,91508,134521];
        }
        if (key < 84) {
            if (key < 78) {
                if (key < 75) {
                    if (key < 73) {
                        return [4,43598,46967,48266,48365,165418,223638,88706,219503,121072,95643,69789,142366,116937,76726,134521,108667];
                    }
                    if (key < 74) {
                        return [4,37493,40625,42221,45374,165418,223638,146501,219503,121072,142366,76726,134521,108667,89750,162327,220547];
                    }
                    return [4,36014,36074,39269,68282,146501,142366,119739,162327,143410,117981,109711,120358,163371,76012,144454,119025];
                }
                if (key < 76) {
                    return [4,35915,36011,36071,36131,146501,142366,87373,123449,74968,143410,117981,88417,124493,120358,144454,119025];
                }
                if (key < 77) {
                    return [4,35915,36041,36101,36161,103488,212566,99353,142366,91508,127584,87373,123449,100397,143410,128628,88417];
                }
                return [4,35921,36059,36119,36179,56340,103488,212566,161708,99353,142366,91508,127584,87373,123449,181669,104532];
            }
            if (key < 81) {
                if (key < 79) {
                    return [4,35942,36080,36140,36200,56340,103488,212566,161708,99353,208431,95643,204721,142366,91508,127584,87373];
                }
                if (key < 80) {
                    return [4,35960,36092,56015,77582,56340,67412,103488,212566,161708,99353,208431,95643,204721,142366,80436,91508];
                }
                return [4,35963,37604,62213,66761,56340,67412,103488,212566,161708,99353,208431,95643,204721,142366,80436,91508];
            }
            if (key < 82) {
                return [4,59084,77585,89819,95903,56340,67412,103488,212566,114560,161708,99353,208431,95643,204721,142366,80436];
            }
            if (key < 83) {
                return [4,56015,76046,80519,86732,56340,67412,103488,212566,114560,161708,99353,208431,84571,95643,204721,80436];
            }
            return [4,46805,71345,74498,89921,56340,67412,103488,212566,223638,88706,161708,99353,208431,84571,95643,204721];
        }
        if (key < 90) {
            if (key < 87) {
                if (key < 85) {
                    return [4,40688,66761,76058,91469,56340,67412,103488,223638,88706,161708,99353,208431,84571,95643,204721,80436];
                }
                if (key < 86) {
                    return [4,36071,59063,68339,85283,56340,67412,103488,223638,99353,208431,84571,95643,204721,80436,91508,65654];
                }
                return [4,36068,55988,60686,77534,56340,67412,103488,223638,63277,99353,208431,84571,95643,204721,80436,91508];
            }
            if (key < 88) {
                return [4,36065,59168,65186,71387,56340,67412,223638,208431,84571,95643,204721,80436,91508,65654,76726,185379];
            }
            if (key < 89) {
                return [4,37637,45377,51407,68366,56340,223638,208431,95643,204721,142366,65654,76726,185379,61519,72591,119739];
            }
            return [4,48416,51413,53084,66707,223638,219503,95643,142366,65654,76726,185379,61519,72591,119739,224682,162327];
        }
        if (key < 93) {
            if (key < 91) {
                return [4,43814,48359,55970,56174,165418,99353,219503,95643,142366,76726,185379,72591,119739,162327,100397,220547];
            }
            if (key < 92) {
                return [4,39251,43730,46862,69791,165418,161708,99353,95643,142366,215368,80436,226015,76726,119739,162327,100397];
            }
            return [4,40676,46880,60758,65219,56340,161708,99353,95643,142366,80436,226015,76726,221880,181669,217745,119739];
        }
        if (key < 94) {
            return [4,56042,60740,77588,79022,56340,212566,161708,99353,95643,204721,142366,80436,226015,138656,221880,61519];
        }
        if (key < 95) {
            return [4,46835,65375,72887,77570,56340,212566,161708,99353,193649,204721,142366,80436,226015,200586,138656,221880];
        }
        return [4,59129,66911,72896,86804,56340,212566,223638,161708,99353,208431,193649,204721,80436,226015,200586,138656];
    }
    if (key < 144) {
        if (key < 120) {
            if (key < 108) {
                if (key < 102) {
                    if (key < 99) {
                        if (key < 97) {
                            return [4,35960,36053,37649,49991,56340,212566,223638,161708,99353,208431,193649,204721,80436,226015,200586,138656];
                        }
                        if (key < 98) {
                            return [4,59123,69986,77501,80678,56340,212566,223638,161708,99353,208431,193649,204721,80436,226015,200586,138656];
                        }
                        return [4,46853,69824,72995,73073,56340,212566,223638,161708,99353,208431,204721,80436,189514,226015,200586,138656];
                    }
                    if (key < 100) {
                        return [4,52979,69821,73061,76064,56340,212566,223638,161708,99353,208431,204721,80436,189514,226015,200586,221880];
                    }
                    if (key < 101) {
                        return [4,54479,54539,65372,71324,56340,212566,223638,161708,99353,208431,219503,204721,80436,200586,185379,61519];
                    }
                    return [4,48338,57653,66698,69998,56340,212566,223638,99353,208431,219503,204721,80436,185379,61519,72591,57384];
                }
                if (key < 105) {
                    if (key < 103) {
                        return [4,39116,46739,51458,62267,56340,223638,99353,204721,80436,76726,61519,72591,57384,224682,205340,77345];
                    }
                    if (key < 104) {
                        return [4,36014,36134,37610,42080,56340,80436,76726,57384,68456,96687,77345,73635,58428,225301,78389,74679];
                    }
                    return [4,36005,36149,39152,42368,56340,80436,76726,119739,57384,96687,73635,58428,78389,74679,117692,94640];
                }
                if (key < 106) {
                    return [4,36023,36143,46976,59024,69789,76726,61519,119739,57384,96687,81480,73635,58428,116648,90794,74679];
                }
                if (key < 107) {
                    return [4,36197,39152,43649,43820,63277,95643,76726,83238,119739,68456,115604,96687,139700,73635,116648,61230];
                }
                return [4,36167,51473,55949,57545,121072,138656,76726,119739,122116,96687,92552,139700,77345,135565,116648,119025];
            }
            if (key < 114) {
                if (key < 111) {
                    if (key < 109) {
                        return [4,39215,42179,65285,66887,114560,121072,115604,162327,136898,111469,122116,117981,139700,116648,112513,159661];
                    }
                    if (key < 110) {
                        return [4,40673,68408,69815,89828,161708,145168,162327,158617,135565,146212,131430,159661,143121,160280,133518,144165];
                    }
                    return [4,46829,74543,82085,89822,223638,142366,145168,224682,162327,143410,225301,163371,140319,143121,226345,222635];
                }
                if (key < 112) {
                    return [4,54509,80672,82109,97520,223638,219503,226015,221880,217745,224682,220547,205340,143410,227059,222924,225301];
                }
                if (key < 113) {
                    return [4,52979,68390,80582,94472,212566,223638,208431,219503,215368,153438,226015,221880,217745,213610,224682,209475];
                }
                return [4,56048,80681,88265,102143,212566,223638,208431,219503,215368,153438,226015,221880,217745,213610,224682,162327];
            }
            if (key < 117) {
                if (key < 115) {
                    return [4,56045,80675,83648,89987,212566,223638,208431,146501,219503,215368,226015,221880,217745,213610,224682,162327];
                }
                if (key < 116) {
                    return [4,54506,76058,83645,91490,212566,208431,226015,221880,217745,213610,162327,209475,205340,227059,222924,218789];
                }
                return [4,52985,79133,83669,88409,212566,150636,208431,153438,226015,221880,217745,213610,151680,209475,147545,205340];
            }
            if (key < 118) {
                return [4,54506,77594,86717,105197,212566,150636,208431,146501,142366,217745,151680,209475,147545,205340,143410,218789];
            }
            if (key < 119) {
                return [4,66791,95945,99116,113003,212566,150636,223638,208431,219503,157573,204721,142366,153438,224682,209475,147545];
            }
            return [4,54500,83696,86684,97580,223638,135854,146501,219503,157573,204721,142366,153438,149303,151680,224682,220547];
        }
        if (key < 132) {
            if (key < 126) {
                if (key < 123) {
                    if (key < 121) {
                        return [4,54485,76031,83648,95870,223638,161708,219503,157573,131719,204721,142366,153438,226015,221880,224682,147545];
                    }
                    if (key < 122) {
                        return [4,54485,69896,86738,92750,223638,161708,219503,157573,226015,221880,123449,217745,224682,220547,158617,216412];
                    }
                    return [4,49739,57584,80663,81995,212566,223638,161708,219503,131719,226015,221880,217745,130386,213610,209475,220547];
                }
                if (key < 124) {
                    return [4,35975,56036,57437,71315,212566,150636,161708,208431,146501,226015,138656,221880,217745,213610,115604,209475];
                }
                if (key < 125) {
                    return [4,36005,39137,62216,65201,212566,150636,208431,146501,226015,138656,221880,217745,119739,213610,209475,147545];
                }
                return [4,36065,36125,63737,75902,212566,208431,110425,204721,185379,221880,217745,119739,130386,213610,209475,147545];
            }
            if (key < 129) {
                if (key < 127) {
                    return [4,36104,36170,59102,60713,212566,223638,208431,110425,204721,127584,185379,181669,217745,119739,213610,224682];
                }
                if (key < 128) {
                    return [4,36134,40811,57572,63806,212566,223638,208431,219503,204721,142366,127584,185379,181669,217745,119739,213610];
                }
                return [4,54509,66743,96023,97466,103488,212566,223638,208431,219503,204721,142366,215368,185379,108667,181669,104532];
            }
            if (key < 130) {
                return [4,52970,77483,82166,105167,103488,212566,223638,208431,219503,204721,142366,215368,185379,108667,181669,104532];
            }
            if (key < 131) {
                return [4,51434,60593,77579,85202,103488,212566,223638,208431,219503,204721,142366,215368,185379,181669,104532,213610];
            }
            return [4,49898,60593,66842,80606,103488,212566,223638,99353,208431,146501,219503,204721,185379,134521,181669,104532];
        }
        if (key < 138) {
            if (key < 135) {
                if (key < 133) {
                    return [4,54500,76046,83663,105212,103488,212566,223638,99353,208431,110425,219503,204721,142366,185379,119739,104532];
                }
                if (key < 134) {
                    return [4,59048,65285,80594,92957,165418,103488,223638,88706,99353,208431,219503,204721,185379,119739,104532,224682];
                }
                return [4,56075,59048,77528,86804,165418,103488,114560,223638,88706,219503,84571,204721,226015,127584,185379,134521];
            }
            if (key < 136) {
                return [4,56066,56138,59045,75989,165418,223638,88706,219503,84571,204721,119739,104532,115604,224682,89750,220547];
            }
            if (key < 137) {
                return [4,51530,60596,60686,77690,165418,103488,223638,88706,99353,219503,69789,142366,76726,104532,115604,224682];
            }
            return [4,54515,57509,60770,79055,165418,103488,223638,99353,146501,219503,69789,142366,80436,76726,134521,119739];
        }
        if (key < 141) {
            if (key < 139) {
                return [4,54434,57584,85361,88229,67412,88706,63277,84571,142366,80436,61519,119739,68456,89750,162327,64321];
            }
            if (key < 140) {
                return [4,52898,56030,60698,83609,67412,88706,146501,84571,65654,123449,61519,57384,68456,89750,64321,85615];
            }
            return [4,54440,57641,65249,83612,67412,103488,212566,88706,99353,84571,95643,69789,142366,127584,65654,123449];
        }
        if (key < 142) {
            return [4,40679,52901,60494,62234,67412,103488,212566,161708,99353,84571,69789,142366,127584,65654,138656,76726];
        }
        if (key < 143) {
            return [4,39146,40535,55982,59165,67412,103488,212566,161708,99353,208431,204721,69789,142366,76726,123449,72591];
        }
        return [4,36071,54374,57641,59063,56340,67412,212566,161708,99353,208431,84571,95643,204721,69789,142366,80436];
    }
    if (key < 168) {
        if (key < 156) {
            if (key < 150) {
                if (key < 147) {
                    if (key < 145) {
                        return [4,37610,39014,51368,53042,56340,67412,212566,161708,63277,99353,208431,84571,95643,204721,69789,142366];
                    }
                    if (key < 146) {
                        return [4,35945,36071,59063,60698,56340,67412,212566,99353,208431,84571,95643,204721,69789,142366,80436,127584];
                    }
                    return [4,36071,43646,57635,62027,67412,103488,212566,99353,208431,84571,95643,204721,69789,80436,127584,76726];
                }
                if (key < 148) {
                    return [4,36071,48281,51290,57632,67412,103488,212566,223638,161708,99353,208431,84571,95643,204721,80436,65654];
                }
                if (key < 149) {
                    return [4,35951,36071,55979,57635,56340,67412,103488,223638,161708,99353,208431,84571,95643,204721,80436,91508];
                }
                return [4,55964,60716,65237,86645,56340,67412,103488,223638,99353,208431,84571,95643,204721,80436,91508,65654];
            }
            if (key < 153) {
                if (key < 151) {
                    return [4,40595,56159,68267,69911,56340,67412,223638,88706,99353,208431,84571,95643,80436,91508,65654,76726];
                }
                if (key < 152) {
                    return [4,54587,74399,82166,91466,56340,67412,223638,208431,84571,95643,204721,80436,91508,76726,185379,61519];
                }
                return [4,59204,71279,85157,94550,56340,223638,95643,204721,142366,76726,185379,61519,72591,119739,57384,68456];
            }
            if (key < 154) {
                return [4,40673,51551,75881,92825,223638,219503,95643,142366,65654,76726,185379,61519,72591,119739,224682,162327];
            }
            if (key < 155) {
                return [4,35972,36146,46826,56183,165418,99353,219503,95643,142366,76726,72591,119739,162327,100397,220547,96687];
            }
            return [4,37706,76139,97406,109910,165418,161708,99353,95643,142366,215368,80436,76726,119739,162327,100397,96687];
        }
        if (key < 162) {
            if (key < 159) {
                if (key < 157) {
                    return [4,46847,79220,105095,114500,56340,161708,99353,95643,142366,80436,226015,76726,181669,119739,57384,100397];
                }
                if (key < 158) {
                    return [4,82298,108155,126779,143627,56340,161708,99353,95643,204721,142366,80436,226015,138656,61519,181669,119739];
                }
                return [4,63761,85157,86903,137552,56340,161708,99353,204721,142366,80436,226015,200586,138656,221880,61519,181669];
            }
            if (key < 160) {
                return [4,57725,82106,91523,106814,56340,223638,161708,99353,208431,204721,80436,226015,200586,138656,221880,61519];
            }
            if (key < 161) {
                return [4,39014,40640,56192,59153,56340,161708,99353,208431,204721,80436,226015,200586,138656,221880,61519,181669];
            }
            return [4,69995,71393,99122,99200,56340,223638,161708,99353,204721,80436,226015,200586,138656,221880,61519,181669];
        }
        if (key < 165) {
            if (key < 163) {
                return [4,72908,77609,77675,108353,56340,212566,223638,161708,99353,80436,226015,200586,138656,221880,61519,181669];
            }
            if (key < 164) {
                return [4,73004,94343,139103,140579,223638,161708,99353,204721,80436,226015,200586,61519,181669,217745,119739,57384];
            }
            return [4,36140,63608,92807,135974,56340,223638,161708,99353,219503,204721,80436,200586,61519,181669,217745,57384];
        }
        if (key < 166) {
            return [4,37493,49901,68222,143717,56340,212566,223638,99353,219503,204721,80436,61519,57384,224682,209475,220547];
        }
        if (key < 167) {
            return [4,35963,66677,131435,143495,56340,223638,204721,80436,61519,57384,224682,205340,77345,62563,58428,225301];
        }
        return [4,37487,86735,88334,134498,56340,76726,57384,58428,225301,74679,56381,223254,221207,70585,67494,68538];
    }
    if (key < 180) {
        if (key < 174) {
            if (key < 171) {
                if (key < 169) {
                    return [4,40550,49850,51503,59123,76726,73635,74679,71588,72632,65406,70585,66450,67494,63359,68538,64403];
                }
                if (key < 170) {
                    return [4,36026,36086,52871,83573,72591,73635,69500,74679,70544,71588,67453,72632,68497,69541,65406,70585];
                }
                return [4,35987,37631,42341,51398,76726,119739,96687,139700,73635,93596,136609,74679,94640,137653,91549,134562];
            }
            if (key < 172) {
                return [4,35993,36137,37607,69755,138656,119739,124493,135565,129672,136609,98350,137653,122446,133518,127625,134562];
            }
            if (key < 173) {
                return [4,36074,37523,40760,57536,162327,139700,120358,125537,160280,137653,123490,126292,158233,154523,135606,151432];
            }
            return [4,36089,46772,51503,66809,162327,158617,135565,159661,160280,133518,161324,157614,134562,158233,159277,155567];
        }
        if (key < 177) {
            if (key < 175) {
                return [4,45269,57644,69812,69878,223638,142366,224682,162327,143410,225301,163371,140319,226345,222635,160280,141363];
            }
            if (key < 176) {
                return [4,42212,59180,66737,71408,223638,219503,226015,221880,217745,224682,220547,205340,143410,227059,222924,225301];
            }
            return [4,43742,63659,65318,72941,212566,223638,208431,146501,219503,215368,153438,226015,221880,217745,213610,224682];
        }
        if (key < 178) {
            return [4,48359,65315,69818,88298,212566,223638,208431,219503,215368,153438,226015,221880,217745,213610,224682,209475];
        }
        if (key < 179) {
            return [4,48353,63782,71354,89834,212566,223638,208431,146501,219503,215368,226015,221880,217745,213610,224682,162327];
        }
        return [4,52970,66737,68381,89819,212566,208431,146501,226015,221880,217745,213610,162327,209475,205340,227059,222924];
    }
    if (key < 186) {
        if (key < 183) {
            if (key < 181) {
                return [4,57608,60620,82235,89816,212566,150636,208431,226015,221880,217745,213610,151680,209475,205340,227059,139700];
            }
            if (key < 182) {
                return [4,49853,54566,69875,85298,212566,150636,208431,146501,142366,217745,151680,209475,147545,205340,143410,139700];
            }
            return [4,55985,56075,75998,80684,212566,150636,223638,208431,219503,204721,134521,224682,209475,147545,220547,205340];
        }
        if (key < 184) {
            return [4,51473,55979,74474,85148,129342,223638,146501,219503,204721,142366,153438,138656,149303,130386,151680,224682];
        }
        if (key < 185) {
            return [4,57611,60584,82154,89894,223638,219503,157573,204721,142366,153438,226015,138656,221880,134521,130386,224682];
        }
        return [4,62120,63725,86840,92921,223638,161708,219503,157573,131719,226015,221880,217745,119739,224682,220547,158617];
    }
    if (key < 189) {
        if (key < 187) {
            return [4,63785,65246,94442,96038,212566,223638,161708,219503,226015,221880,217745,130386,213610,209475,220547,158617];
        }
        if (key < 188) {
            return [4,57551,63782,83693,95924,212566,114560,150636,161708,208431,146501,226015,127584,138656,221880,217745,213610];
        }
        return [4,63773,66767,82019,94499,212566,208431,146501,226015,138656,221880,217745,119739,213610,115604,209475,205340];
    }
    if (key < 190) {
        return [4,56045,62246,78953,79046,212566,208431,204721,185379,221880,217745,119739,130386,213610,209475,147545,205340];
    }
    if (key < 191) {
        return [4,51437,63779,66746,85238,212566,223638,208431,204721,185379,108667,181669,217745,130386,104532,213610,224682];
    }
    return [4,54506,77471,83672,88364,103488,212566,114560,223638,208431,219503,204721,142366,185379,108667,181669,217745];
}

(:extendedCode)
function reflections(stop as Number) as Array<Number> {
    if (stop < 6) {
        if (stop < 3) {
            if (stop < 1) {
                return [280628555,292,280629579,260,280630603,484,280627289,385,280628313,353,280629337,321,280632409,473,280633433,441,280634457,409];
            }
            if (stop < 2) {
                return [293695824,380,293696848,348,293697872,316,295274833,369,295275857,337,295276881,305,299730436,390,299731460,358,299732484,326];
            }
            return [472139461,731,472140997,699,472142533,667,470052555,728,470054091,696,470055627,664,475016378,733,475017914,701,475019450,669];
        }
        if (stop < 4) {
            return [791365636,960,791368196,928,791370756,896,791375364,878,791377924,846,791380484,814,281440276,505,281441300,473,281442324,441];
        }
        if (stop < 5) {
            return [280638042,361,280639066,329,280640090,297,281157209,435,281158233,403,281159257,371,281152089,338,281153113,306,281154137,274];
        }
        return [301045252,488,301046276,456,301047300,424,605781508,962,605783556,930,605785604,898,289246583,329,289247607,297,289248631,265];
    }
    if (stop < 9) {
        if (stop < 7) {
            return [472922818,732,472924354,700,472925890,668,471880902,730,471882438,698,471883974,666,470052555,728,470054091,696,470055627,664];
        }
        if (stop < 8) {
            return [791365636,960,791368196,928,791370756,896,791378948,853,791381508,821,791384068,789,281702932,429,281703956,397,281704980,365];
        }
        return [280898138,485,280899162,453,280900186,421,281422663,485,281423687,453,281424711,421,304714244,508,304715268,476,304716292,444];
    }
    if (stop < 10) {
        return [302097924,345,302098948,313,302099972,281,294254084,561,294255108,529,294256132,753,302365700,425,302366724,393,302367748,361];
    }
    if (stop < 11) {
        return [472401092,731,472402628,699,472404164,667,428090099,734,428091635,702,428093171,670,438853319,729,438854855,697,438856391,665];
    }
    return [791365636,960,791368196,928,791370756,896,791375364,878,791377924,846,791380484,814,278543876,406,278544900,374,278545924,342];
}

function pick(index as Number, v0 as Number, v1 as Number, v2 as Number, v3 as Number, v4 as Number, v5 as Number, v6 as Number, v7 as Number, v8 as Number, v9 as Number, v10 as Number, v11 as Number, v12 as Number, v13 as Number, v14 as Number, v15 as Number) as Number {
    if (index < 8) {
        if (index < 4) {
            if (index < 2) {
                if (index < 1) {
                    return v0;
                }
                return v1;
            }
            if (index < 3) {
                return v2;
            }
            return v3;
        }
        if (index < 6) {
            if (index < 5) {
                return v4;
            }
            return v5;
        }
        if (index < 7) {
            return v6;
        }
        return v7;
    }
    if (index < 12) {
        if (index < 10) {
            if (index < 9) {
                return v8;
            }
            return v9;
        }
        if (index < 11) {
            return v10;
        }
        return v11;
    }
    if (index < 14) {
        if (index < 13) {
            return v12;
        }
        return v13;
    }
    if (index < 15) {
        return v14;
    }
    return v15;
}

const PLACES = 708;

const BLOCK = 24;

const BLOCKS = 30;

var trackId as Number? = null;

var trackTable as Array<Number> = [];

function track(key as Number, p as Number, column as Number) as Number {
    var turn = key / ARC;
    var step = key % ARC;
    var block = turn * BLOCKS + p / BLOCK;
    var id = step == 0 ? -1 - turn : block;
    if (id != trackId) {
        trackTable = [];
        trackTable = WatchUi.loadResource(step == 0 ? stopId(turn) : turnId(block)) as Array<Number>;
        trackId = id;
    }
    return trackTable[step == 0 ? column * PLACES + p : (column * (ARC - 1) + step - 1) * BLOCK + p % BLOCK];
}

function visibility(key as Number, p as Number) as Number {
    return track(key, p, 0);
}

function mirror(key as Number, p as Number) as Number {
    return track(key, p, 1);
}

function shadowClip(key as Number, p as Number) as Number {
    return track(key, p, 2);
}

function tapCells(key as Number, index as Number) as Number {
    return (WatchUi.loadResource(tapsId(key)) as Array<Number>)[index];
}

(:extendedCode)
function stopId(i as Number) as ResourceId {
    if (i < 6) {
        if (i < 3) {
            if (i < 1) {
                return Rez.JsonData.Stop0;
            }
            if (i < 2) {
                return Rez.JsonData.Stop1;
            }
            return Rez.JsonData.Stop2;
        }
        if (i < 4) {
            return Rez.JsonData.Stop3;
        }
        if (i < 5) {
            return Rez.JsonData.Stop4;
        }
        return Rez.JsonData.Stop5;
    }
    if (i < 9) {
        if (i < 7) {
            return Rez.JsonData.Stop6;
        }
        if (i < 8) {
            return Rez.JsonData.Stop7;
        }
        return Rez.JsonData.Stop8;
    }
    if (i < 10) {
        return Rez.JsonData.Stop9;
    }
    if (i < 11) {
        return Rez.JsonData.Stop10;
    }
    return Rez.JsonData.Stop11;
}

(:extendedCode)
function turnId(i as Number) as ResourceId {
    if (i < 180) {
        if (i < 90) {
            if (i < 45) {
                if (i < 22) {
                    if (i < 11) {
                        if (i < 5) {
                            if (i < 2) {
                                if (i < 1) {
                                    return Rez.JsonData.Turn0Block0;
                                }
                                return Rez.JsonData.Turn0Block1;
                            }
                            if (i < 3) {
                                return Rez.JsonData.Turn0Block2;
                            }
                            if (i < 4) {
                                return Rez.JsonData.Turn0Block3;
                            }
                            return Rez.JsonData.Turn0Block4;
                        }
                        if (i < 8) {
                            if (i < 6) {
                                return Rez.JsonData.Turn0Block5;
                            }
                            if (i < 7) {
                                return Rez.JsonData.Turn0Block6;
                            }
                            return Rez.JsonData.Turn0Block7;
                        }
                        if (i < 9) {
                            return Rez.JsonData.Turn0Block8;
                        }
                        if (i < 10) {
                            return Rez.JsonData.Turn0Block9;
                        }
                        return Rez.JsonData.Turn0Block10;
                    }
                    if (i < 16) {
                        if (i < 13) {
                            if (i < 12) {
                                return Rez.JsonData.Turn0Block11;
                            }
                            return Rez.JsonData.Turn0Block12;
                        }
                        if (i < 14) {
                            return Rez.JsonData.Turn0Block13;
                        }
                        if (i < 15) {
                            return Rez.JsonData.Turn0Block14;
                        }
                        return Rez.JsonData.Turn0Block15;
                    }
                    if (i < 19) {
                        if (i < 17) {
                            return Rez.JsonData.Turn0Block16;
                        }
                        if (i < 18) {
                            return Rez.JsonData.Turn0Block17;
                        }
                        return Rez.JsonData.Turn0Block18;
                    }
                    if (i < 20) {
                        return Rez.JsonData.Turn0Block19;
                    }
                    if (i < 21) {
                        return Rez.JsonData.Turn0Block20;
                    }
                    return Rez.JsonData.Turn0Block21;
                }
                if (i < 33) {
                    if (i < 27) {
                        if (i < 24) {
                            if (i < 23) {
                                return Rez.JsonData.Turn0Block22;
                            }
                            return Rez.JsonData.Turn0Block23;
                        }
                        if (i < 25) {
                            return Rez.JsonData.Turn0Block24;
                        }
                        if (i < 26) {
                            return Rez.JsonData.Turn0Block25;
                        }
                        return Rez.JsonData.Turn0Block26;
                    }
                    if (i < 30) {
                        if (i < 28) {
                            return Rez.JsonData.Turn0Block27;
                        }
                        if (i < 29) {
                            return Rez.JsonData.Turn0Block28;
                        }
                        return Rez.JsonData.Turn0Block29;
                    }
                    if (i < 31) {
                        return Rez.JsonData.Turn1Block0;
                    }
                    if (i < 32) {
                        return Rez.JsonData.Turn1Block1;
                    }
                    return Rez.JsonData.Turn1Block2;
                }
                if (i < 39) {
                    if (i < 36) {
                        if (i < 34) {
                            return Rez.JsonData.Turn1Block3;
                        }
                        if (i < 35) {
                            return Rez.JsonData.Turn1Block4;
                        }
                        return Rez.JsonData.Turn1Block5;
                    }
                    if (i < 37) {
                        return Rez.JsonData.Turn1Block6;
                    }
                    if (i < 38) {
                        return Rez.JsonData.Turn1Block7;
                    }
                    return Rez.JsonData.Turn1Block8;
                }
                if (i < 42) {
                    if (i < 40) {
                        return Rez.JsonData.Turn1Block9;
                    }
                    if (i < 41) {
                        return Rez.JsonData.Turn1Block10;
                    }
                    return Rez.JsonData.Turn1Block11;
                }
                if (i < 43) {
                    return Rez.JsonData.Turn1Block12;
                }
                if (i < 44) {
                    return Rez.JsonData.Turn1Block13;
                }
                return Rez.JsonData.Turn1Block14;
            }
            if (i < 67) {
                if (i < 56) {
                    if (i < 50) {
                        if (i < 47) {
                            if (i < 46) {
                                return Rez.JsonData.Turn1Block15;
                            }
                            return Rez.JsonData.Turn1Block16;
                        }
                        if (i < 48) {
                            return Rez.JsonData.Turn1Block17;
                        }
                        if (i < 49) {
                            return Rez.JsonData.Turn1Block18;
                        }
                        return Rez.JsonData.Turn1Block19;
                    }
                    if (i < 53) {
                        if (i < 51) {
                            return Rez.JsonData.Turn1Block20;
                        }
                        if (i < 52) {
                            return Rez.JsonData.Turn1Block21;
                        }
                        return Rez.JsonData.Turn1Block22;
                    }
                    if (i < 54) {
                        return Rez.JsonData.Turn1Block23;
                    }
                    if (i < 55) {
                        return Rez.JsonData.Turn1Block24;
                    }
                    return Rez.JsonData.Turn1Block25;
                }
                if (i < 61) {
                    if (i < 58) {
                        if (i < 57) {
                            return Rez.JsonData.Turn1Block26;
                        }
                        return Rez.JsonData.Turn1Block27;
                    }
                    if (i < 59) {
                        return Rez.JsonData.Turn1Block28;
                    }
                    if (i < 60) {
                        return Rez.JsonData.Turn1Block29;
                    }
                    return Rez.JsonData.Turn2Block0;
                }
                if (i < 64) {
                    if (i < 62) {
                        return Rez.JsonData.Turn2Block1;
                    }
                    if (i < 63) {
                        return Rez.JsonData.Turn2Block2;
                    }
                    return Rez.JsonData.Turn2Block3;
                }
                if (i < 65) {
                    return Rez.JsonData.Turn2Block4;
                }
                if (i < 66) {
                    return Rez.JsonData.Turn2Block5;
                }
                return Rez.JsonData.Turn2Block6;
            }
            if (i < 78) {
                if (i < 72) {
                    if (i < 69) {
                        if (i < 68) {
                            return Rez.JsonData.Turn2Block7;
                        }
                        return Rez.JsonData.Turn2Block8;
                    }
                    if (i < 70) {
                        return Rez.JsonData.Turn2Block9;
                    }
                    if (i < 71) {
                        return Rez.JsonData.Turn2Block10;
                    }
                    return Rez.JsonData.Turn2Block11;
                }
                if (i < 75) {
                    if (i < 73) {
                        return Rez.JsonData.Turn2Block12;
                    }
                    if (i < 74) {
                        return Rez.JsonData.Turn2Block13;
                    }
                    return Rez.JsonData.Turn2Block14;
                }
                if (i < 76) {
                    return Rez.JsonData.Turn2Block15;
                }
                if (i < 77) {
                    return Rez.JsonData.Turn2Block16;
                }
                return Rez.JsonData.Turn2Block17;
            }
            if (i < 84) {
                if (i < 81) {
                    if (i < 79) {
                        return Rez.JsonData.Turn2Block18;
                    }
                    if (i < 80) {
                        return Rez.JsonData.Turn2Block19;
                    }
                    return Rez.JsonData.Turn2Block20;
                }
                if (i < 82) {
                    return Rez.JsonData.Turn2Block21;
                }
                if (i < 83) {
                    return Rez.JsonData.Turn2Block22;
                }
                return Rez.JsonData.Turn2Block23;
            }
            if (i < 87) {
                if (i < 85) {
                    return Rez.JsonData.Turn2Block24;
                }
                if (i < 86) {
                    return Rez.JsonData.Turn2Block25;
                }
                return Rez.JsonData.Turn2Block26;
            }
            if (i < 88) {
                return Rez.JsonData.Turn2Block27;
            }
            if (i < 89) {
                return Rez.JsonData.Turn2Block28;
            }
            return Rez.JsonData.Turn2Block29;
        }
        if (i < 135) {
            if (i < 112) {
                if (i < 101) {
                    if (i < 95) {
                        if (i < 92) {
                            if (i < 91) {
                                return Rez.JsonData.Turn3Block0;
                            }
                            return Rez.JsonData.Turn3Block1;
                        }
                        if (i < 93) {
                            return Rez.JsonData.Turn3Block2;
                        }
                        if (i < 94) {
                            return Rez.JsonData.Turn3Block3;
                        }
                        return Rez.JsonData.Turn3Block4;
                    }
                    if (i < 98) {
                        if (i < 96) {
                            return Rez.JsonData.Turn3Block5;
                        }
                        if (i < 97) {
                            return Rez.JsonData.Turn3Block6;
                        }
                        return Rez.JsonData.Turn3Block7;
                    }
                    if (i < 99) {
                        return Rez.JsonData.Turn3Block8;
                    }
                    if (i < 100) {
                        return Rez.JsonData.Turn3Block9;
                    }
                    return Rez.JsonData.Turn3Block10;
                }
                if (i < 106) {
                    if (i < 103) {
                        if (i < 102) {
                            return Rez.JsonData.Turn3Block11;
                        }
                        return Rez.JsonData.Turn3Block12;
                    }
                    if (i < 104) {
                        return Rez.JsonData.Turn3Block13;
                    }
                    if (i < 105) {
                        return Rez.JsonData.Turn3Block14;
                    }
                    return Rez.JsonData.Turn3Block15;
                }
                if (i < 109) {
                    if (i < 107) {
                        return Rez.JsonData.Turn3Block16;
                    }
                    if (i < 108) {
                        return Rez.JsonData.Turn3Block17;
                    }
                    return Rez.JsonData.Turn3Block18;
                }
                if (i < 110) {
                    return Rez.JsonData.Turn3Block19;
                }
                if (i < 111) {
                    return Rez.JsonData.Turn3Block20;
                }
                return Rez.JsonData.Turn3Block21;
            }
            if (i < 123) {
                if (i < 117) {
                    if (i < 114) {
                        if (i < 113) {
                            return Rez.JsonData.Turn3Block22;
                        }
                        return Rez.JsonData.Turn3Block23;
                    }
                    if (i < 115) {
                        return Rez.JsonData.Turn3Block24;
                    }
                    if (i < 116) {
                        return Rez.JsonData.Turn3Block25;
                    }
                    return Rez.JsonData.Turn3Block26;
                }
                if (i < 120) {
                    if (i < 118) {
                        return Rez.JsonData.Turn3Block27;
                    }
                    if (i < 119) {
                        return Rez.JsonData.Turn3Block28;
                    }
                    return Rez.JsonData.Turn3Block29;
                }
                if (i < 121) {
                    return Rez.JsonData.Turn4Block0;
                }
                if (i < 122) {
                    return Rez.JsonData.Turn4Block1;
                }
                return Rez.JsonData.Turn4Block2;
            }
            if (i < 129) {
                if (i < 126) {
                    if (i < 124) {
                        return Rez.JsonData.Turn4Block3;
                    }
                    if (i < 125) {
                        return Rez.JsonData.Turn4Block4;
                    }
                    return Rez.JsonData.Turn4Block5;
                }
                if (i < 127) {
                    return Rez.JsonData.Turn4Block6;
                }
                if (i < 128) {
                    return Rez.JsonData.Turn4Block7;
                }
                return Rez.JsonData.Turn4Block8;
            }
            if (i < 132) {
                if (i < 130) {
                    return Rez.JsonData.Turn4Block9;
                }
                if (i < 131) {
                    return Rez.JsonData.Turn4Block10;
                }
                return Rez.JsonData.Turn4Block11;
            }
            if (i < 133) {
                return Rez.JsonData.Turn4Block12;
            }
            if (i < 134) {
                return Rez.JsonData.Turn4Block13;
            }
            return Rez.JsonData.Turn4Block14;
        }
        if (i < 157) {
            if (i < 146) {
                if (i < 140) {
                    if (i < 137) {
                        if (i < 136) {
                            return Rez.JsonData.Turn4Block15;
                        }
                        return Rez.JsonData.Turn4Block16;
                    }
                    if (i < 138) {
                        return Rez.JsonData.Turn4Block17;
                    }
                    if (i < 139) {
                        return Rez.JsonData.Turn4Block18;
                    }
                    return Rez.JsonData.Turn4Block19;
                }
                if (i < 143) {
                    if (i < 141) {
                        return Rez.JsonData.Turn4Block20;
                    }
                    if (i < 142) {
                        return Rez.JsonData.Turn4Block21;
                    }
                    return Rez.JsonData.Turn4Block22;
                }
                if (i < 144) {
                    return Rez.JsonData.Turn4Block23;
                }
                if (i < 145) {
                    return Rez.JsonData.Turn4Block24;
                }
                return Rez.JsonData.Turn4Block25;
            }
            if (i < 151) {
                if (i < 148) {
                    if (i < 147) {
                        return Rez.JsonData.Turn4Block26;
                    }
                    return Rez.JsonData.Turn4Block27;
                }
                if (i < 149) {
                    return Rez.JsonData.Turn4Block28;
                }
                if (i < 150) {
                    return Rez.JsonData.Turn4Block29;
                }
                return Rez.JsonData.Turn5Block0;
            }
            if (i < 154) {
                if (i < 152) {
                    return Rez.JsonData.Turn5Block1;
                }
                if (i < 153) {
                    return Rez.JsonData.Turn5Block2;
                }
                return Rez.JsonData.Turn5Block3;
            }
            if (i < 155) {
                return Rez.JsonData.Turn5Block4;
            }
            if (i < 156) {
                return Rez.JsonData.Turn5Block5;
            }
            return Rez.JsonData.Turn5Block6;
        }
        if (i < 168) {
            if (i < 162) {
                if (i < 159) {
                    if (i < 158) {
                        return Rez.JsonData.Turn5Block7;
                    }
                    return Rez.JsonData.Turn5Block8;
                }
                if (i < 160) {
                    return Rez.JsonData.Turn5Block9;
                }
                if (i < 161) {
                    return Rez.JsonData.Turn5Block10;
                }
                return Rez.JsonData.Turn5Block11;
            }
            if (i < 165) {
                if (i < 163) {
                    return Rez.JsonData.Turn5Block12;
                }
                if (i < 164) {
                    return Rez.JsonData.Turn5Block13;
                }
                return Rez.JsonData.Turn5Block14;
            }
            if (i < 166) {
                return Rez.JsonData.Turn5Block15;
            }
            if (i < 167) {
                return Rez.JsonData.Turn5Block16;
            }
            return Rez.JsonData.Turn5Block17;
        }
        if (i < 174) {
            if (i < 171) {
                if (i < 169) {
                    return Rez.JsonData.Turn5Block18;
                }
                if (i < 170) {
                    return Rez.JsonData.Turn5Block19;
                }
                return Rez.JsonData.Turn5Block20;
            }
            if (i < 172) {
                return Rez.JsonData.Turn5Block21;
            }
            if (i < 173) {
                return Rez.JsonData.Turn5Block22;
            }
            return Rez.JsonData.Turn5Block23;
        }
        if (i < 177) {
            if (i < 175) {
                return Rez.JsonData.Turn5Block24;
            }
            if (i < 176) {
                return Rez.JsonData.Turn5Block25;
            }
            return Rez.JsonData.Turn5Block26;
        }
        if (i < 178) {
            return Rez.JsonData.Turn5Block27;
        }
        if (i < 179) {
            return Rez.JsonData.Turn5Block28;
        }
        return Rez.JsonData.Turn5Block29;
    }
    if (i < 270) {
        if (i < 225) {
            if (i < 202) {
                if (i < 191) {
                    if (i < 185) {
                        if (i < 182) {
                            if (i < 181) {
                                return Rez.JsonData.Turn6Block0;
                            }
                            return Rez.JsonData.Turn6Block1;
                        }
                        if (i < 183) {
                            return Rez.JsonData.Turn6Block2;
                        }
                        if (i < 184) {
                            return Rez.JsonData.Turn6Block3;
                        }
                        return Rez.JsonData.Turn6Block4;
                    }
                    if (i < 188) {
                        if (i < 186) {
                            return Rez.JsonData.Turn6Block5;
                        }
                        if (i < 187) {
                            return Rez.JsonData.Turn6Block6;
                        }
                        return Rez.JsonData.Turn6Block7;
                    }
                    if (i < 189) {
                        return Rez.JsonData.Turn6Block8;
                    }
                    if (i < 190) {
                        return Rez.JsonData.Turn6Block9;
                    }
                    return Rez.JsonData.Turn6Block10;
                }
                if (i < 196) {
                    if (i < 193) {
                        if (i < 192) {
                            return Rez.JsonData.Turn6Block11;
                        }
                        return Rez.JsonData.Turn6Block12;
                    }
                    if (i < 194) {
                        return Rez.JsonData.Turn6Block13;
                    }
                    if (i < 195) {
                        return Rez.JsonData.Turn6Block14;
                    }
                    return Rez.JsonData.Turn6Block15;
                }
                if (i < 199) {
                    if (i < 197) {
                        return Rez.JsonData.Turn6Block16;
                    }
                    if (i < 198) {
                        return Rez.JsonData.Turn6Block17;
                    }
                    return Rez.JsonData.Turn6Block18;
                }
                if (i < 200) {
                    return Rez.JsonData.Turn6Block19;
                }
                if (i < 201) {
                    return Rez.JsonData.Turn6Block20;
                }
                return Rez.JsonData.Turn6Block21;
            }
            if (i < 213) {
                if (i < 207) {
                    if (i < 204) {
                        if (i < 203) {
                            return Rez.JsonData.Turn6Block22;
                        }
                        return Rez.JsonData.Turn6Block23;
                    }
                    if (i < 205) {
                        return Rez.JsonData.Turn6Block24;
                    }
                    if (i < 206) {
                        return Rez.JsonData.Turn6Block25;
                    }
                    return Rez.JsonData.Turn6Block26;
                }
                if (i < 210) {
                    if (i < 208) {
                        return Rez.JsonData.Turn6Block27;
                    }
                    if (i < 209) {
                        return Rez.JsonData.Turn6Block28;
                    }
                    return Rez.JsonData.Turn6Block29;
                }
                if (i < 211) {
                    return Rez.JsonData.Turn7Block0;
                }
                if (i < 212) {
                    return Rez.JsonData.Turn7Block1;
                }
                return Rez.JsonData.Turn7Block2;
            }
            if (i < 219) {
                if (i < 216) {
                    if (i < 214) {
                        return Rez.JsonData.Turn7Block3;
                    }
                    if (i < 215) {
                        return Rez.JsonData.Turn7Block4;
                    }
                    return Rez.JsonData.Turn7Block5;
                }
                if (i < 217) {
                    return Rez.JsonData.Turn7Block6;
                }
                if (i < 218) {
                    return Rez.JsonData.Turn7Block7;
                }
                return Rez.JsonData.Turn7Block8;
            }
            if (i < 222) {
                if (i < 220) {
                    return Rez.JsonData.Turn7Block9;
                }
                if (i < 221) {
                    return Rez.JsonData.Turn7Block10;
                }
                return Rez.JsonData.Turn7Block11;
            }
            if (i < 223) {
                return Rez.JsonData.Turn7Block12;
            }
            if (i < 224) {
                return Rez.JsonData.Turn7Block13;
            }
            return Rez.JsonData.Turn7Block14;
        }
        if (i < 247) {
            if (i < 236) {
                if (i < 230) {
                    if (i < 227) {
                        if (i < 226) {
                            return Rez.JsonData.Turn7Block15;
                        }
                        return Rez.JsonData.Turn7Block16;
                    }
                    if (i < 228) {
                        return Rez.JsonData.Turn7Block17;
                    }
                    if (i < 229) {
                        return Rez.JsonData.Turn7Block18;
                    }
                    return Rez.JsonData.Turn7Block19;
                }
                if (i < 233) {
                    if (i < 231) {
                        return Rez.JsonData.Turn7Block20;
                    }
                    if (i < 232) {
                        return Rez.JsonData.Turn7Block21;
                    }
                    return Rez.JsonData.Turn7Block22;
                }
                if (i < 234) {
                    return Rez.JsonData.Turn7Block23;
                }
                if (i < 235) {
                    return Rez.JsonData.Turn7Block24;
                }
                return Rez.JsonData.Turn7Block25;
            }
            if (i < 241) {
                if (i < 238) {
                    if (i < 237) {
                        return Rez.JsonData.Turn7Block26;
                    }
                    return Rez.JsonData.Turn7Block27;
                }
                if (i < 239) {
                    return Rez.JsonData.Turn7Block28;
                }
                if (i < 240) {
                    return Rez.JsonData.Turn7Block29;
                }
                return Rez.JsonData.Turn8Block0;
            }
            if (i < 244) {
                if (i < 242) {
                    return Rez.JsonData.Turn8Block1;
                }
                if (i < 243) {
                    return Rez.JsonData.Turn8Block2;
                }
                return Rez.JsonData.Turn8Block3;
            }
            if (i < 245) {
                return Rez.JsonData.Turn8Block4;
            }
            if (i < 246) {
                return Rez.JsonData.Turn8Block5;
            }
            return Rez.JsonData.Turn8Block6;
        }
        if (i < 258) {
            if (i < 252) {
                if (i < 249) {
                    if (i < 248) {
                        return Rez.JsonData.Turn8Block7;
                    }
                    return Rez.JsonData.Turn8Block8;
                }
                if (i < 250) {
                    return Rez.JsonData.Turn8Block9;
                }
                if (i < 251) {
                    return Rez.JsonData.Turn8Block10;
                }
                return Rez.JsonData.Turn8Block11;
            }
            if (i < 255) {
                if (i < 253) {
                    return Rez.JsonData.Turn8Block12;
                }
                if (i < 254) {
                    return Rez.JsonData.Turn8Block13;
                }
                return Rez.JsonData.Turn8Block14;
            }
            if (i < 256) {
                return Rez.JsonData.Turn8Block15;
            }
            if (i < 257) {
                return Rez.JsonData.Turn8Block16;
            }
            return Rez.JsonData.Turn8Block17;
        }
        if (i < 264) {
            if (i < 261) {
                if (i < 259) {
                    return Rez.JsonData.Turn8Block18;
                }
                if (i < 260) {
                    return Rez.JsonData.Turn8Block19;
                }
                return Rez.JsonData.Turn8Block20;
            }
            if (i < 262) {
                return Rez.JsonData.Turn8Block21;
            }
            if (i < 263) {
                return Rez.JsonData.Turn8Block22;
            }
            return Rez.JsonData.Turn8Block23;
        }
        if (i < 267) {
            if (i < 265) {
                return Rez.JsonData.Turn8Block24;
            }
            if (i < 266) {
                return Rez.JsonData.Turn8Block25;
            }
            return Rez.JsonData.Turn8Block26;
        }
        if (i < 268) {
            return Rez.JsonData.Turn8Block27;
        }
        if (i < 269) {
            return Rez.JsonData.Turn8Block28;
        }
        return Rez.JsonData.Turn8Block29;
    }
    if (i < 315) {
        if (i < 292) {
            if (i < 281) {
                if (i < 275) {
                    if (i < 272) {
                        if (i < 271) {
                            return Rez.JsonData.Turn9Block0;
                        }
                        return Rez.JsonData.Turn9Block1;
                    }
                    if (i < 273) {
                        return Rez.JsonData.Turn9Block2;
                    }
                    if (i < 274) {
                        return Rez.JsonData.Turn9Block3;
                    }
                    return Rez.JsonData.Turn9Block4;
                }
                if (i < 278) {
                    if (i < 276) {
                        return Rez.JsonData.Turn9Block5;
                    }
                    if (i < 277) {
                        return Rez.JsonData.Turn9Block6;
                    }
                    return Rez.JsonData.Turn9Block7;
                }
                if (i < 279) {
                    return Rez.JsonData.Turn9Block8;
                }
                if (i < 280) {
                    return Rez.JsonData.Turn9Block9;
                }
                return Rez.JsonData.Turn9Block10;
            }
            if (i < 286) {
                if (i < 283) {
                    if (i < 282) {
                        return Rez.JsonData.Turn9Block11;
                    }
                    return Rez.JsonData.Turn9Block12;
                }
                if (i < 284) {
                    return Rez.JsonData.Turn9Block13;
                }
                if (i < 285) {
                    return Rez.JsonData.Turn9Block14;
                }
                return Rez.JsonData.Turn9Block15;
            }
            if (i < 289) {
                if (i < 287) {
                    return Rez.JsonData.Turn9Block16;
                }
                if (i < 288) {
                    return Rez.JsonData.Turn9Block17;
                }
                return Rez.JsonData.Turn9Block18;
            }
            if (i < 290) {
                return Rez.JsonData.Turn9Block19;
            }
            if (i < 291) {
                return Rez.JsonData.Turn9Block20;
            }
            return Rez.JsonData.Turn9Block21;
        }
        if (i < 303) {
            if (i < 297) {
                if (i < 294) {
                    if (i < 293) {
                        return Rez.JsonData.Turn9Block22;
                    }
                    return Rez.JsonData.Turn9Block23;
                }
                if (i < 295) {
                    return Rez.JsonData.Turn9Block24;
                }
                if (i < 296) {
                    return Rez.JsonData.Turn9Block25;
                }
                return Rez.JsonData.Turn9Block26;
            }
            if (i < 300) {
                if (i < 298) {
                    return Rez.JsonData.Turn9Block27;
                }
                if (i < 299) {
                    return Rez.JsonData.Turn9Block28;
                }
                return Rez.JsonData.Turn9Block29;
            }
            if (i < 301) {
                return Rez.JsonData.Turn10Block0;
            }
            if (i < 302) {
                return Rez.JsonData.Turn10Block1;
            }
            return Rez.JsonData.Turn10Block2;
        }
        if (i < 309) {
            if (i < 306) {
                if (i < 304) {
                    return Rez.JsonData.Turn10Block3;
                }
                if (i < 305) {
                    return Rez.JsonData.Turn10Block4;
                }
                return Rez.JsonData.Turn10Block5;
            }
            if (i < 307) {
                return Rez.JsonData.Turn10Block6;
            }
            if (i < 308) {
                return Rez.JsonData.Turn10Block7;
            }
            return Rez.JsonData.Turn10Block8;
        }
        if (i < 312) {
            if (i < 310) {
                return Rez.JsonData.Turn10Block9;
            }
            if (i < 311) {
                return Rez.JsonData.Turn10Block10;
            }
            return Rez.JsonData.Turn10Block11;
        }
        if (i < 313) {
            return Rez.JsonData.Turn10Block12;
        }
        if (i < 314) {
            return Rez.JsonData.Turn10Block13;
        }
        return Rez.JsonData.Turn10Block14;
    }
    if (i < 337) {
        if (i < 326) {
            if (i < 320) {
                if (i < 317) {
                    if (i < 316) {
                        return Rez.JsonData.Turn10Block15;
                    }
                    return Rez.JsonData.Turn10Block16;
                }
                if (i < 318) {
                    return Rez.JsonData.Turn10Block17;
                }
                if (i < 319) {
                    return Rez.JsonData.Turn10Block18;
                }
                return Rez.JsonData.Turn10Block19;
            }
            if (i < 323) {
                if (i < 321) {
                    return Rez.JsonData.Turn10Block20;
                }
                if (i < 322) {
                    return Rez.JsonData.Turn10Block21;
                }
                return Rez.JsonData.Turn10Block22;
            }
            if (i < 324) {
                return Rez.JsonData.Turn10Block23;
            }
            if (i < 325) {
                return Rez.JsonData.Turn10Block24;
            }
            return Rez.JsonData.Turn10Block25;
        }
        if (i < 331) {
            if (i < 328) {
                if (i < 327) {
                    return Rez.JsonData.Turn10Block26;
                }
                return Rez.JsonData.Turn10Block27;
            }
            if (i < 329) {
                return Rez.JsonData.Turn10Block28;
            }
            if (i < 330) {
                return Rez.JsonData.Turn10Block29;
            }
            return Rez.JsonData.Turn11Block0;
        }
        if (i < 334) {
            if (i < 332) {
                return Rez.JsonData.Turn11Block1;
            }
            if (i < 333) {
                return Rez.JsonData.Turn11Block2;
            }
            return Rez.JsonData.Turn11Block3;
        }
        if (i < 335) {
            return Rez.JsonData.Turn11Block4;
        }
        if (i < 336) {
            return Rez.JsonData.Turn11Block5;
        }
        return Rez.JsonData.Turn11Block6;
    }
    if (i < 348) {
        if (i < 342) {
            if (i < 339) {
                if (i < 338) {
                    return Rez.JsonData.Turn11Block7;
                }
                return Rez.JsonData.Turn11Block8;
            }
            if (i < 340) {
                return Rez.JsonData.Turn11Block9;
            }
            if (i < 341) {
                return Rez.JsonData.Turn11Block10;
            }
            return Rez.JsonData.Turn11Block11;
        }
        if (i < 345) {
            if (i < 343) {
                return Rez.JsonData.Turn11Block12;
            }
            if (i < 344) {
                return Rez.JsonData.Turn11Block13;
            }
            return Rez.JsonData.Turn11Block14;
        }
        if (i < 346) {
            return Rez.JsonData.Turn11Block15;
        }
        if (i < 347) {
            return Rez.JsonData.Turn11Block16;
        }
        return Rez.JsonData.Turn11Block17;
    }
    if (i < 354) {
        if (i < 351) {
            if (i < 349) {
                return Rez.JsonData.Turn11Block18;
            }
            if (i < 350) {
                return Rez.JsonData.Turn11Block19;
            }
            return Rez.JsonData.Turn11Block20;
        }
        if (i < 352) {
            return Rez.JsonData.Turn11Block21;
        }
        if (i < 353) {
            return Rez.JsonData.Turn11Block22;
        }
        return Rez.JsonData.Turn11Block23;
    }
    if (i < 357) {
        if (i < 355) {
            return Rez.JsonData.Turn11Block24;
        }
        if (i < 356) {
            return Rez.JsonData.Turn11Block25;
        }
        return Rez.JsonData.Turn11Block26;
    }
    if (i < 358) {
        return Rez.JsonData.Turn11Block27;
    }
    if (i < 359) {
        return Rez.JsonData.Turn11Block28;
    }
    return Rez.JsonData.Turn11Block29;
}

(:extendedCode)
function tapsId(i as Number) as ResourceId {
    if (i < 96) {
        if (i < 48) {
            if (i < 24) {
                if (i < 12) {
                    if (i < 6) {
                        if (i < 3) {
                            if (i < 1) {
                                return Rez.JsonData.Taps0;
                            }
                            if (i < 2) {
                                return Rez.JsonData.Taps1;
                            }
                            return Rez.JsonData.Taps2;
                        }
                        if (i < 4) {
                            return Rez.JsonData.Taps3;
                        }
                        if (i < 5) {
                            return Rez.JsonData.Taps4;
                        }
                        return Rez.JsonData.Taps5;
                    }
                    if (i < 9) {
                        if (i < 7) {
                            return Rez.JsonData.Taps6;
                        }
                        if (i < 8) {
                            return Rez.JsonData.Taps7;
                        }
                        return Rez.JsonData.Taps8;
                    }
                    if (i < 10) {
                        return Rez.JsonData.Taps9;
                    }
                    if (i < 11) {
                        return Rez.JsonData.Taps10;
                    }
                    return Rez.JsonData.Taps11;
                }
                if (i < 18) {
                    if (i < 15) {
                        if (i < 13) {
                            return Rez.JsonData.Taps12;
                        }
                        if (i < 14) {
                            return Rez.JsonData.Taps13;
                        }
                        return Rez.JsonData.Taps14;
                    }
                    if (i < 16) {
                        return Rez.JsonData.Taps15;
                    }
                    if (i < 17) {
                        return Rez.JsonData.Taps16;
                    }
                    return Rez.JsonData.Taps17;
                }
                if (i < 21) {
                    if (i < 19) {
                        return Rez.JsonData.Taps18;
                    }
                    if (i < 20) {
                        return Rez.JsonData.Taps19;
                    }
                    return Rez.JsonData.Taps20;
                }
                if (i < 22) {
                    return Rez.JsonData.Taps21;
                }
                if (i < 23) {
                    return Rez.JsonData.Taps22;
                }
                return Rez.JsonData.Taps23;
            }
            if (i < 36) {
                if (i < 30) {
                    if (i < 27) {
                        if (i < 25) {
                            return Rez.JsonData.Taps24;
                        }
                        if (i < 26) {
                            return Rez.JsonData.Taps25;
                        }
                        return Rez.JsonData.Taps26;
                    }
                    if (i < 28) {
                        return Rez.JsonData.Taps27;
                    }
                    if (i < 29) {
                        return Rez.JsonData.Taps28;
                    }
                    return Rez.JsonData.Taps29;
                }
                if (i < 33) {
                    if (i < 31) {
                        return Rez.JsonData.Taps30;
                    }
                    if (i < 32) {
                        return Rez.JsonData.Taps31;
                    }
                    return Rez.JsonData.Taps32;
                }
                if (i < 34) {
                    return Rez.JsonData.Taps33;
                }
                if (i < 35) {
                    return Rez.JsonData.Taps34;
                }
                return Rez.JsonData.Taps35;
            }
            if (i < 42) {
                if (i < 39) {
                    if (i < 37) {
                        return Rez.JsonData.Taps36;
                    }
                    if (i < 38) {
                        return Rez.JsonData.Taps37;
                    }
                    return Rez.JsonData.Taps38;
                }
                if (i < 40) {
                    return Rez.JsonData.Taps39;
                }
                if (i < 41) {
                    return Rez.JsonData.Taps40;
                }
                return Rez.JsonData.Taps41;
            }
            if (i < 45) {
                if (i < 43) {
                    return Rez.JsonData.Taps42;
                }
                if (i < 44) {
                    return Rez.JsonData.Taps43;
                }
                return Rez.JsonData.Taps44;
            }
            if (i < 46) {
                return Rez.JsonData.Taps45;
            }
            if (i < 47) {
                return Rez.JsonData.Taps46;
            }
            return Rez.JsonData.Taps47;
        }
        if (i < 72) {
            if (i < 60) {
                if (i < 54) {
                    if (i < 51) {
                        if (i < 49) {
                            return Rez.JsonData.Taps48;
                        }
                        if (i < 50) {
                            return Rez.JsonData.Taps49;
                        }
                        return Rez.JsonData.Taps50;
                    }
                    if (i < 52) {
                        return Rez.JsonData.Taps51;
                    }
                    if (i < 53) {
                        return Rez.JsonData.Taps52;
                    }
                    return Rez.JsonData.Taps53;
                }
                if (i < 57) {
                    if (i < 55) {
                        return Rez.JsonData.Taps54;
                    }
                    if (i < 56) {
                        return Rez.JsonData.Taps55;
                    }
                    return Rez.JsonData.Taps56;
                }
                if (i < 58) {
                    return Rez.JsonData.Taps57;
                }
                if (i < 59) {
                    return Rez.JsonData.Taps58;
                }
                return Rez.JsonData.Taps59;
            }
            if (i < 66) {
                if (i < 63) {
                    if (i < 61) {
                        return Rez.JsonData.Taps60;
                    }
                    if (i < 62) {
                        return Rez.JsonData.Taps61;
                    }
                    return Rez.JsonData.Taps62;
                }
                if (i < 64) {
                    return Rez.JsonData.Taps63;
                }
                if (i < 65) {
                    return Rez.JsonData.Taps64;
                }
                return Rez.JsonData.Taps65;
            }
            if (i < 69) {
                if (i < 67) {
                    return Rez.JsonData.Taps66;
                }
                if (i < 68) {
                    return Rez.JsonData.Taps67;
                }
                return Rez.JsonData.Taps68;
            }
            if (i < 70) {
                return Rez.JsonData.Taps69;
            }
            if (i < 71) {
                return Rez.JsonData.Taps70;
            }
            return Rez.JsonData.Taps71;
        }
        if (i < 84) {
            if (i < 78) {
                if (i < 75) {
                    if (i < 73) {
                        return Rez.JsonData.Taps72;
                    }
                    if (i < 74) {
                        return Rez.JsonData.Taps73;
                    }
                    return Rez.JsonData.Taps74;
                }
                if (i < 76) {
                    return Rez.JsonData.Taps75;
                }
                if (i < 77) {
                    return Rez.JsonData.Taps76;
                }
                return Rez.JsonData.Taps77;
            }
            if (i < 81) {
                if (i < 79) {
                    return Rez.JsonData.Taps78;
                }
                if (i < 80) {
                    return Rez.JsonData.Taps79;
                }
                return Rez.JsonData.Taps80;
            }
            if (i < 82) {
                return Rez.JsonData.Taps81;
            }
            if (i < 83) {
                return Rez.JsonData.Taps82;
            }
            return Rez.JsonData.Taps83;
        }
        if (i < 90) {
            if (i < 87) {
                if (i < 85) {
                    return Rez.JsonData.Taps84;
                }
                if (i < 86) {
                    return Rez.JsonData.Taps85;
                }
                return Rez.JsonData.Taps86;
            }
            if (i < 88) {
                return Rez.JsonData.Taps87;
            }
            if (i < 89) {
                return Rez.JsonData.Taps88;
            }
            return Rez.JsonData.Taps89;
        }
        if (i < 93) {
            if (i < 91) {
                return Rez.JsonData.Taps90;
            }
            if (i < 92) {
                return Rez.JsonData.Taps91;
            }
            return Rez.JsonData.Taps92;
        }
        if (i < 94) {
            return Rez.JsonData.Taps93;
        }
        if (i < 95) {
            return Rez.JsonData.Taps94;
        }
        return Rez.JsonData.Taps95;
    }
    if (i < 144) {
        if (i < 120) {
            if (i < 108) {
                if (i < 102) {
                    if (i < 99) {
                        if (i < 97) {
                            return Rez.JsonData.Taps96;
                        }
                        if (i < 98) {
                            return Rez.JsonData.Taps97;
                        }
                        return Rez.JsonData.Taps98;
                    }
                    if (i < 100) {
                        return Rez.JsonData.Taps99;
                    }
                    if (i < 101) {
                        return Rez.JsonData.Taps100;
                    }
                    return Rez.JsonData.Taps101;
                }
                if (i < 105) {
                    if (i < 103) {
                        return Rez.JsonData.Taps102;
                    }
                    if (i < 104) {
                        return Rez.JsonData.Taps103;
                    }
                    return Rez.JsonData.Taps104;
                }
                if (i < 106) {
                    return Rez.JsonData.Taps105;
                }
                if (i < 107) {
                    return Rez.JsonData.Taps106;
                }
                return Rez.JsonData.Taps107;
            }
            if (i < 114) {
                if (i < 111) {
                    if (i < 109) {
                        return Rez.JsonData.Taps108;
                    }
                    if (i < 110) {
                        return Rez.JsonData.Taps109;
                    }
                    return Rez.JsonData.Taps110;
                }
                if (i < 112) {
                    return Rez.JsonData.Taps111;
                }
                if (i < 113) {
                    return Rez.JsonData.Taps112;
                }
                return Rez.JsonData.Taps113;
            }
            if (i < 117) {
                if (i < 115) {
                    return Rez.JsonData.Taps114;
                }
                if (i < 116) {
                    return Rez.JsonData.Taps115;
                }
                return Rez.JsonData.Taps116;
            }
            if (i < 118) {
                return Rez.JsonData.Taps117;
            }
            if (i < 119) {
                return Rez.JsonData.Taps118;
            }
            return Rez.JsonData.Taps119;
        }
        if (i < 132) {
            if (i < 126) {
                if (i < 123) {
                    if (i < 121) {
                        return Rez.JsonData.Taps120;
                    }
                    if (i < 122) {
                        return Rez.JsonData.Taps121;
                    }
                    return Rez.JsonData.Taps122;
                }
                if (i < 124) {
                    return Rez.JsonData.Taps123;
                }
                if (i < 125) {
                    return Rez.JsonData.Taps124;
                }
                return Rez.JsonData.Taps125;
            }
            if (i < 129) {
                if (i < 127) {
                    return Rez.JsonData.Taps126;
                }
                if (i < 128) {
                    return Rez.JsonData.Taps127;
                }
                return Rez.JsonData.Taps128;
            }
            if (i < 130) {
                return Rez.JsonData.Taps129;
            }
            if (i < 131) {
                return Rez.JsonData.Taps130;
            }
            return Rez.JsonData.Taps131;
        }
        if (i < 138) {
            if (i < 135) {
                if (i < 133) {
                    return Rez.JsonData.Taps132;
                }
                if (i < 134) {
                    return Rez.JsonData.Taps133;
                }
                return Rez.JsonData.Taps134;
            }
            if (i < 136) {
                return Rez.JsonData.Taps135;
            }
            if (i < 137) {
                return Rez.JsonData.Taps136;
            }
            return Rez.JsonData.Taps137;
        }
        if (i < 141) {
            if (i < 139) {
                return Rez.JsonData.Taps138;
            }
            if (i < 140) {
                return Rez.JsonData.Taps139;
            }
            return Rez.JsonData.Taps140;
        }
        if (i < 142) {
            return Rez.JsonData.Taps141;
        }
        if (i < 143) {
            return Rez.JsonData.Taps142;
        }
        return Rez.JsonData.Taps143;
    }
    if (i < 168) {
        if (i < 156) {
            if (i < 150) {
                if (i < 147) {
                    if (i < 145) {
                        return Rez.JsonData.Taps144;
                    }
                    if (i < 146) {
                        return Rez.JsonData.Taps145;
                    }
                    return Rez.JsonData.Taps146;
                }
                if (i < 148) {
                    return Rez.JsonData.Taps147;
                }
                if (i < 149) {
                    return Rez.JsonData.Taps148;
                }
                return Rez.JsonData.Taps149;
            }
            if (i < 153) {
                if (i < 151) {
                    return Rez.JsonData.Taps150;
                }
                if (i < 152) {
                    return Rez.JsonData.Taps151;
                }
                return Rez.JsonData.Taps152;
            }
            if (i < 154) {
                return Rez.JsonData.Taps153;
            }
            if (i < 155) {
                return Rez.JsonData.Taps154;
            }
            return Rez.JsonData.Taps155;
        }
        if (i < 162) {
            if (i < 159) {
                if (i < 157) {
                    return Rez.JsonData.Taps156;
                }
                if (i < 158) {
                    return Rez.JsonData.Taps157;
                }
                return Rez.JsonData.Taps158;
            }
            if (i < 160) {
                return Rez.JsonData.Taps159;
            }
            if (i < 161) {
                return Rez.JsonData.Taps160;
            }
            return Rez.JsonData.Taps161;
        }
        if (i < 165) {
            if (i < 163) {
                return Rez.JsonData.Taps162;
            }
            if (i < 164) {
                return Rez.JsonData.Taps163;
            }
            return Rez.JsonData.Taps164;
        }
        if (i < 166) {
            return Rez.JsonData.Taps165;
        }
        if (i < 167) {
            return Rez.JsonData.Taps166;
        }
        return Rez.JsonData.Taps167;
    }
    if (i < 180) {
        if (i < 174) {
            if (i < 171) {
                if (i < 169) {
                    return Rez.JsonData.Taps168;
                }
                if (i < 170) {
                    return Rez.JsonData.Taps169;
                }
                return Rez.JsonData.Taps170;
            }
            if (i < 172) {
                return Rez.JsonData.Taps171;
            }
            if (i < 173) {
                return Rez.JsonData.Taps172;
            }
            return Rez.JsonData.Taps173;
        }
        if (i < 177) {
            if (i < 175) {
                return Rez.JsonData.Taps174;
            }
            if (i < 176) {
                return Rez.JsonData.Taps175;
            }
            return Rez.JsonData.Taps176;
        }
        if (i < 178) {
            return Rez.JsonData.Taps177;
        }
        if (i < 179) {
            return Rez.JsonData.Taps178;
        }
        return Rez.JsonData.Taps179;
    }
    if (i < 186) {
        if (i < 183) {
            if (i < 181) {
                return Rez.JsonData.Taps180;
            }
            if (i < 182) {
                return Rez.JsonData.Taps181;
            }
            return Rez.JsonData.Taps182;
        }
        if (i < 184) {
            return Rez.JsonData.Taps183;
        }
        if (i < 185) {
            return Rez.JsonData.Taps184;
        }
        return Rez.JsonData.Taps185;
    }
    if (i < 189) {
        if (i < 187) {
            return Rez.JsonData.Taps186;
        }
        if (i < 188) {
            return Rez.JsonData.Taps187;
        }
        return Rez.JsonData.Taps188;
    }
    if (i < 190) {
        return Rez.JsonData.Taps189;
    }
    if (i < 191) {
        return Rez.JsonData.Taps190;
    }
    return Rez.JsonData.Taps191;
}

(:extendedCode)
function cellAt(key as Number, p as Number) as Number {
    return cellAt0(p / 16, p % 16);
}

(:extendedCode)
function cellAt0(block as Number, index as Number) as Number {
    if (block < 75) {
        if (block < 37) {
            if (block < 18) {
                if (block < 9) {
                    if (block < 4) {
                        if (block < 2) {
                            if (block < 1) {
                                return pick(index, 40, 40, 35, 35, 35, 35, 35, 35, 35, 30, 30, 30, 30, 30, 0, 0);
                            }
                            return pick(index, 0, 0, 0, 0, 0, 0, 0, 1, 12, 13, 14, 14, 14, 14, 14, 14);
                        }
                        if (block < 3) {
                            return pick(index, 14, 14, 14, 112, 112, 112, 112, 112, 122, 122, 122, 122, 122, 122, 122, 129);
                        }
                        return pick(index, 129, 130, 40, 40, 35, 35, 35, 35, 35, 35, 35, 30, 30, 30, 30, 30);
                    }
                    if (block < 6) {
                        if (block < 5) {
                            return pick(index, 2, 2, 2, 2, 2, 2, 2, 2, 3, 15, 16, 17, 17, 17, 17, 17);
                        }
                        return pick(index, 17, 17, 17, 112, 112, 112, 112, 112, 122, 122, 122, 122, 122, 122, 122, 129);
                    }
                    if (block < 7) {
                        return pick(index, 129, 218, 130, 130, 40, 40, 35, 35, 35, 35, 35, 35, 30, 30, 30, 30);
                    }
                    if (block < 8) {
                        return pick(index, 30, 30, 48, 4, 4, 4, 4, 4, 4, 5, 18, 19, 20, 20, 20, 20);
                    }
                    return pick(index, 20, 20, 85, 112, 112, 112, 112, 112, 112, 122, 122, 122, 122, 122, 122, 129);
                }
                if (block < 13) {
                    if (block < 11) {
                        if (block < 10) {
                            return pick(index, 129, 218, 218, 131, 130, 130, 40, 40, 35, 35, 35, 35, 35, 35, 30, 30);
                        }
                        return pick(index, 30, 30, 30, 48, 48, 6, 6, 6, 6, 6, 7, 21, 22, 23, 23, 23);
                    }
                    if (block < 12) {
                        return pick(index, 23, 23, 85, 85, 112, 112, 112, 112, 112, 122, 122, 122, 122, 122, 122, 129);
                    }
                    return pick(index, 129, 218, 218, 221, 131, 131, 130, 130, 40, 40, 35, 35, 35, 35, 35, 35);
                }
                if (block < 15) {
                    if (block < 14) {
                        return pick(index, 30, 30, 30, 30, 30, 48, 48, 8, 8, 8, 8, 9, 24, 25, 26, 26);
                    }
                    return pick(index, 26, 26, 85, 85, 112, 112, 112, 112, 112, 122, 122, 122, 122, 122, 122, 129);
                }
                if (block < 16) {
                    return pick(index, 129, 218, 218, 221, 221, 131, 131, 131, 130, 130, 40, 40, 35, 35, 35, 35);
                }
                if (block < 17) {
                    return pick(index, 35, 30, 30, 30, 30, 30, 48, 48, 48, 10, 10, 10, 11, 27, 28, 29);
                }
                return pick(index, 29, 29, 85, 85, 85, 112, 112, 112, 112, 112, 122, 122, 122, 122, 122, 129);
            }
            if (block < 27) {
                if (block < 22) {
                    if (block < 20) {
                        if (block < 19) {
                            return pick(index, 129, 218, 218, 221, 221, 221, 131, 131, 131, 131, 130, 130, 40, 40, 35, 35);
                        }
                        return pick(index, 35, 35, 35, 30, 30, 30, 30, 31, 48, 48, 49, 46, 46, 47, 77, 78);
                    }
                    if (block < 21) {
                        return pick(index, 79, 79, 84, 85, 85, 111, 112, 112, 112, 112, 122, 122, 122, 122, 122, 129);
                    }
                    return pick(index, 129, 218, 218, 221, 221, 221, 221, 131, 131, 131, 131, 131, 130, 130, 40, 40);
                }
                if (block < 24) {
                    if (block < 23) {
                        return pick(index, 35, 35, 35, 35, 32, 30, 30, 30, 31, 48, 48, 49, 50, 51, 52, 80);
                    }
                    return pick(index, 81, 82, 83, 84, 85, 85, 111, 112, 112, 112, 116, 122, 122, 122, 122, 129);
                }
                if (block < 25) {
                    return pick(index, 129, 218, 218, 221, 221, 221, 221, 221, 131, 131, 131, 131, 131, 131, 130, 130);
                }
                if (block < 26) {
                    return pick(index, 40, 40, 35, 35, 35, 35, 32, 30, 30, 31, 53, 54, 55, 56, 57, 58);
                }
                return pick(index, 86, 87, 88, 89, 90, 91, 110, 111, 112, 112, 116, 122, 122, 122, 122, 129);
            }
            if (block < 32) {
                if (block < 29) {
                    if (block < 28) {
                        return pick(index, 129, 218, 218, 221, 221, 221, 221, 221, 221, 138, 131, 131, 131, 131, 131, 131);
                    }
                    return pick(index, 130, 130, 40, 40, 35, 35, 35, 32, 32, 33, 34, 59, 60, 61, 62, 63);
                }
                if (block < 30) {
                    return pick(index, 64, 92, 93, 94, 95, 96, 97, 113, 114, 115, 116, 116, 122, 122, 122, 129);
                }
                if (block < 31) {
                    return pick(index, 129, 218, 218, 221, 221, 221, 221, 221, 221, 233, 138, 138, 138, 131, 131, 131);
                }
                return pick(index, 131, 131, 130, 130, 40, 40, 35, 35, 36, 37, 38, 39, 65, 66, 67, 68);
            }
            if (block < 34) {
                if (block < 33) {
                    return pick(index, 69, 70, 98, 99, 100, 101, 102, 103, 117, 118, 119, 120, 121, 122, 122, 129);
                }
                return pick(index, 129, 218, 218, 221, 221, 221, 221, 221, 233, 233, 233, 138, 138, 138, 138, 131);
            }
            if (block < 35) {
                return pick(index, 131, 131, 131, 131, 130, 130, 40, 40, 41, 42, 43, 44, 45, 71, 72, 73);
            }
            if (block < 36) {
                return pick(index, 74, 75, 76, 104, 105, 106, 107, 108, 109, 123, 124, 125, 126, 127, 128, 129);
            }
            return pick(index, 129, 218, 218, 221, 221, 221, 221, 221, 233, 233, 233, 233, 138, 138, 138, 138);
        }
        if (block < 56) {
            if (block < 46) {
                if (block < 41) {
                    if (block < 39) {
                        if (block < 38) {
                            return pick(index, 138, 135, 131, 131, 131, 131, 130, 130, 146, 147, 148, 149, 150, 151, 176, 177);
                        }
                        return pick(index, 178, 179, 180, 181, 184, 185, 186, 187, 188, 189, 191, 192, 193, 194, 195, 196);
                    }
                    if (block < 40) {
                        return pick(index, 217, 218, 218, 221, 221, 221, 221, 228, 233, 233, 233, 233, 233, 138, 138, 138);
                    }
                    return pick(index, 138, 138, 138, 135, 135, 131, 131, 131, 132, 152, 153, 154, 155, 156, 157, 182);
                }
                if (block < 43) {
                    if (block < 42) {
                        return pick(index, 183, 178, 179, 180, 181, 184, 185, 186, 187, 188, 190, 197, 198, 199, 200, 201);
                    }
                    return pick(index, 202, 219, 220, 221, 221, 221, 228, 228, 233, 233, 233, 233, 233, 233, 239, 138);
                }
                if (block < 44) {
                    return pick(index, 138, 138, 138, 138, 138, 135, 135, 133, 133, 134, 158, 159, 160, 161, 162, 163);
                }
                if (block < 45) {
                    return pick(index, 182, 183, 183, 179, 180, 181, 184, 185, 186, 187, 190, 190, 197, 203, 204, 205);
                }
                return pick(index, 206, 207, 222, 223, 224, 224, 228, 228, 233, 233, 233, 233, 233, 233, 339, 239);
            }
            if (block < 51) {
                if (block < 48) {
                    if (block < 47) {
                        return pick(index, 240, 138, 138, 138, 138, 138, 138, 135, 135, 136, 137, 164, 165, 166, 167, 168);
                    }
                    return pick(index, 163, 163, 183, 183, 183, 180, 181, 184, 185, 186, 190, 190, 190, 203, 203, 208);
                }
                if (block < 49) {
                    return pick(index, 209, 210, 211, 225, 226, 227, 228, 228, 233, 233, 233, 233, 233, 233, 332, 339);
                }
                if (block < 50) {
                    return pick(index, 239, 240, 255, 138, 138, 138, 138, 138, 138, 139, 140, 141, 169, 170, 171, 172);
                }
                return pick(index, 168, 168, 163, 163, 183, 183, 180, 181, 184, 185, 186, 190, 190, 203, 203, 208);
            }
            if (block < 53) {
                if (block < 52) {
                    return pick(index, 208, 212, 213, 214, 229, 230, 231, 232, 233, 233, 233, 233, 233, 233, 302, 332);
                }
                return pick(index, 339, 239, 240, 241, 255, 255, 255, 142, 142, 142, 143, 144, 145, 173, 174, 175);
            }
            if (block < 54) {
                return pick(index, 172, 172, 168, 168, 163, 183, 183, 180, 181, 184, 185, 186, 190, 190, 203, 208);
            }
            if (block < 55) {
                return pick(index, 208, 212, 212, 215, 216, 234, 235, 236, 237, 238, 238, 238, 302, 302, 302, 331);
            }
            return pick(index, 332, 339, 239, 240, 241, 242, 255, 255, 255, 251, 251, 252, 253, 254, 282, 283);
        }
        if (block < 65) {
            if (block < 60) {
                if (block < 58) {
                    if (block < 57) {
                        return pick(index, 175, 175, 172, 172, 168, 168, 163, 183, 183, 181, 184, 185, 190, 190, 203, 208);
                    }
                    return pick(index, 208, 212, 212, 215, 215, 290, 292, 293, 294, 295, 296, 296, 302, 302, 302, 330);
                }
                if (block < 59) {
                    return pick(index, 331, 332, 339, 239, 240, 241, 242, 255, 255, 255, 255, 256, 257, 258, 259, 284);
                }
                return pick(index, 285, 285, 285, 175, 172, 172, 168, 168, 183, 183, 181, 184, 185, 190, 190, 208);
            }
            if (block < 62) {
                if (block < 61) {
                    return pick(index, 208, 212, 212, 215, 291, 291, 291, 297, 298, 299, 300, 301, 302, 302, 302, 302);
                }
                return pick(index, 330, 331, 332, 339, 239, 240, 241, 242, 243, 260, 260, 260, 261, 262, 263, 264);
            }
            if (block < 63) {
                return pick(index, 286, 285, 285, 285, 285, 285, 172, 172, 168, 168, 183, 181, 184, 185, 190, 208);
            }
            if (block < 64) {
                return pick(index, 208, 212, 212, 291, 291, 291, 291, 291, 303, 304, 305, 306, 307, 308, 308, 308);
            }
            return pick(index, 329, 330, 331, 332, 339, 239, 240, 241, 242, 243, 244, 265, 265, 266, 267, 268);
        }
        if (block < 70) {
            if (block < 67) {
                if (block < 66) {
                    return pick(index, 269, 287, 287, 287, 285, 285, 285, 285, 285, 172, 168, 168, 183, 184, 190, 208);
                }
                return pick(index, 208, 212, 291, 291, 291, 291, 291, 309, 309, 309, 310, 311, 312, 313, 314, 314);
            }
            if (block < 68) {
                return pick(index, 328, 329, 330, 331, 332, 339, 239, 240, 241, 242, 243, 244, 270, 271, 272, 273);
            }
            if (block < 69) {
                return pick(index, 274, 275, 288, 288, 288, 288, 288, 285, 285, 285, 285, 172, 168, 183, 184, 190);
            }
            return pick(index, 208, 212, 291, 291, 291, 291, 315, 315, 315, 315, 315, 316, 317, 318, 319, 320);
        }
        if (block < 72) {
            if (block < 71) {
                return pick(index, 327, 328, 329, 330, 331, 332, 339, 245, 246, 247, 248, 249, 250, 276, 277, 278);
            }
            return pick(index, 279, 280, 281, 289, 289, 289, 289, 289, 289, 289, 289, 289, 285, 285, 168, 184);
        }
        if (block < 73) {
            return pick(index, 208, 291, 291, 321, 321, 321, 321, 321, 321, 321, 321, 321, 322, 323, 324, 325);
        }
        if (block < 74) {
            return pick(index, 326, 333, 334, 335, 336, 337, 338, 340, 341, 342, 343, 344, 345, 346, 359, 360);
        }
        return pick(index, 361, 362, 363, 364, 392, 392, 392, 392, 392, 392, 392, 392, 392, 392, 392, 392);
    }
    if (block < 113) {
        if (block < 94) {
            if (block < 84) {
                if (block < 79) {
                    if (block < 77) {
                        if (block < 76) {
                            return pick(index, 184, 400, 400, 400, 400, 400, 400, 400, 400, 400, 400, 400, 400, 401, 402, 403);
                        }
                        return pick(index, 404, 405, 436, 437, 438, 439, 440, 441, 454, 347, 348, 349, 350, 351, 352, 365);
                    }
                    if (block < 78) {
                        return pick(index, 366, 367, 368, 369, 370, 393, 393, 393, 393, 393, 393, 393, 393, 393, 398, 398);
                    }
                    return pick(index, 484, 609, 508, 399, 399, 406, 406, 406, 406, 406, 406, 406, 406, 406, 407, 408);
                }
                if (block < 81) {
                    if (block < 80) {
                        return pick(index, 409, 410, 411, 442, 443, 444, 445, 446, 447, 455, 353, 354, 355, 356, 357, 358);
                    }
                    return pick(index, 371, 372, 373, 374, 375, 376, 394, 394, 394, 394, 394, 394, 398, 398, 398, 484);
                }
                if (block < 82) {
                    return pick(index, 484, 503, 609, 504, 508, 508, 399, 399, 399, 412, 412, 412, 412, 412, 412, 413);
                }
                if (block < 83) {
                    return pick(index, 414, 415, 416, 417, 448, 449, 450, 451, 452, 453, 456, 353, 354, 355, 356, 357);
                }
                return pick(index, 358, 371, 377, 378, 379, 380, 381, 395, 395, 395, 398, 398, 398, 398, 398, 484);
            }
            if (block < 89) {
                if (block < 86) {
                    if (block < 85) {
                        return pick(index, 484, 489, 503, 609, 504, 511, 508, 508, 399, 399, 399, 399, 399, 418, 418, 418);
                    }
                    return pick(index, 419, 420, 421, 422, 423, 448, 449, 450, 451, 452, 453, 456, 353, 354, 355, 356);
                }
                if (block < 87) {
                    return pick(index, 357, 358, 382, 382, 383, 384, 385, 386, 396, 396, 398, 398, 398, 398, 480, 484);
                }
                if (block < 88) {
                    return pick(index, 484, 489, 503, 579, 609, 610, 504, 511, 508, 508, 506, 399, 399, 399, 399, 424);
                }
                return pick(index, 424, 425, 426, 427, 428, 429, 429, 449, 450, 451, 452, 453, 456, 353, 354, 355);
            }
            if (block < 91) {
                if (block < 90) {
                    return pick(index, 356, 357, 387, 387, 387, 388, 389, 390, 391, 397, 398, 398, 398, 480, 480, 484);
                }
                return pick(index, 484, 489, 503, 503, 579, 609, 610, 504, 504, 511, 508, 508, 506, 506, 399, 399);
            }
            if (block < 92) {
                return pick(index, 399, 430, 431, 432, 433, 434, 435, 435, 435, 450, 451, 452, 453, 456, 353, 354);
            }
            if (block < 93) {
                return pick(index, 355, 356, 387, 387, 387, 387, 457, 458, 459, 460, 476, 477, 477, 480, 480, 484);
            }
            return pick(index, 484, 489, 489, 503, 503, 579, 609, 610, 504, 504, 511, 511, 508, 508, 506, 506);
        }
        if (block < 103) {
            if (block < 98) {
                if (block < 96) {
                    if (block < 95) {
                        return pick(index, 505, 505, 526, 527, 528, 529, 530, 435, 435, 435, 435, 451, 452, 453, 456, 353);
                    }
                    return pick(index, 354, 355, 387, 387, 387, 461, 461, 461, 462, 463, 464, 478, 479, 480, 480, 484);
                }
                if (block < 97) {
                    return pick(index, 484, 489, 489, 503, 503, 503, 579, 609, 610, 504, 504, 504, 511, 511, 508, 508);
                }
                return pick(index, 506, 506, 507, 531, 532, 533, 534, 535, 535, 535, 435, 435, 435, 452, 453, 456);
            }
            if (block < 100) {
                if (block < 99) {
                    return pick(index, 353, 354, 387, 387, 465, 465, 465, 465, 465, 466, 467, 468, 481, 482, 483, 484);
                }
                return pick(index, 484, 489, 489, 495, 503, 503, 578, 579, 609, 610, 611, 504, 504, 515, 511, 511);
            }
            if (block < 101) {
                return pick(index, 508, 508, 509, 510, 536, 537, 538, 539, 540, 540, 540, 540, 540, 435, 435, 453);
            }
            if (block < 102) {
                return pick(index, 456, 353, 354, 465, 465, 465, 465, 465, 465, 465, 469, 470, 471, 485, 486, 487);
            }
            return pick(index, 488, 489, 489, 495, 503, 503, 503, 578, 579, 609, 610, 611, 504, 504, 504, 515);
        }
        if (block < 108) {
            if (block < 105) {
                if (block < 104) {
                    return pick(index, 511, 511, 512, 513, 514, 541, 542, 543, 544, 540, 540, 540, 540, 540, 540, 540);
                }
                return pick(index, 453, 456, 353, 465, 465, 465, 465, 465, 465, 465, 469, 469, 472, 473, 490, 491);
            }
            if (block < 106) {
                return pick(index, 492, 493, 494, 495, 495, 503, 503, 577, 578, 579, 609, 610, 611, 612, 504, 504);
            }
            if (block < 107) {
                return pick(index, 515, 515, 516, 517, 518, 519, 545, 546, 547, 544, 544, 540, 540, 540, 540, 540);
            }
            return pick(index, 540, 540, 456, 465, 465, 465, 465, 465, 465, 465, 469, 474, 474, 474, 475, 496);
        }
        if (block < 110) {
            if (block < 109) {
                return pick(index, 497, 498, 499, 500, 501, 502, 503, 503, 577, 578, 579, 609, 610, 611, 612, 504);
            }
            return pick(index, 504, 520, 521, 522, 523, 524, 525, 548, 549, 550, 550, 550, 544, 540, 540, 540);
        }
        if (block < 111) {
            return pick(index, 540, 540, 540, 540, 465, 465, 465, 465, 465, 465, 474, 474, 474, 474, 474, 551);
        }
        if (block < 112) {
            return pick(index, 552, 553, 554, 555, 556, 557, 574, 575, 576, 577, 578, 579, 609, 610, 611, 612);
        }
        return pick(index, 613, 614, 645, 646, 647, 648, 649, 650, 670, 671, 550, 550, 550, 550, 550, 540);
    }
    if (block < 132) {
        if (block < 122) {
            if (block < 117) {
                if (block < 115) {
                    if (block < 114) {
                        return pick(index, 540, 540, 540, 540, 540, 465, 465, 465, 465, 474, 474, 474, 474, 474, 474, 551);
                    }
                    return pick(index, 551, 558, 559, 560, 561, 562, 563, 580, 581, 582, 583, 584, 585, 615, 616, 617);
                }
                if (block < 116) {
                    return pick(index, 618, 619, 620, 651, 652, 653, 654, 655, 656, 672, 671, 671, 550, 550, 550, 550);
                }
                return pick(index, 550, 550, 540, 540, 540, 540, 465, 465, 465, 474, 474, 474, 474, 474, 474, 551);
            }
            if (block < 119) {
                if (block < 118) {
                    return pick(index, 551, 558, 558, 564, 565, 566, 567, 568, 586, 587, 588, 589, 590, 591, 621, 622);
                }
                return pick(index, 623, 624, 625, 626, 657, 658, 659, 660, 661, 662, 672, 672, 671, 671, 550, 550);
            }
            if (block < 120) {
                return pick(index, 550, 550, 550, 550, 540, 540, 540, 465, 474, 474, 474, 474, 474, 474, 474, 551);
            }
            if (block < 121) {
                return pick(index, 551, 558, 558, 564, 564, 565, 569, 570, 571, 592, 593, 594, 595, 596, 597, 627);
            }
            return pick(index, 628, 629, 630, 631, 632, 663, 664, 665, 666, 661, 662, 662, 672, 672, 671, 671);
        }
        if (block < 127) {
            if (block < 124) {
                if (block < 123) {
                    return pick(index, 550, 550, 550, 550, 550, 550, 550, 540, 474, 474, 474, 474, 474, 474, 474, 551);
                }
                return pick(index, 551, 558, 558, 564, 564, 564, 569, 569, 572, 573, 598, 599, 600, 601, 602, 603);
            }
            if (block < 125) {
                return pick(index, 633, 634, 635, 636, 637, 638, 667, 668, 669, 666, 666, 662, 662, 662, 672, 672);
            }
            if (block < 126) {
                return pick(index, 671, 671, 550, 550, 550, 550, 550, 550, 550, 474, 474, 474, 474, 474, 474, 551);
            }
            return pick(index, 551, 558, 558, 564, 564, 564, 569, 569, 572, 572, 573, 598, 604, 605, 606, 607);
        }
        if (block < 129) {
            if (block < 128) {
                return pick(index, 608, 639, 640, 641, 642, 643, 644, 667, 668, 669, 669, 666, 666, 662, 662, 662);
            }
            return pick(index, 672, 672, 671, 671, 550, 550, 550, 550, 550, 550, 474, 474, 474, 474, 474, 551);
        }
        if (block < 130) {
            return pick(index, 551, 558, 558, 564, 564, 564, 564, 569, 572, 572, 572, 573, 604, 604, 605, 606);
        }
        if (block < 131) {
            return pick(index, 673, 674, 685, 686, 687, 642, 643, 644, 644, 668, 669, 669, 669, 666, 662, 662);
        }
        return pick(index, 662, 662, 672, 672, 671, 671, 550, 550, 550, 550, 550, 474, 474, 474, 474, 551);
    }
    if (block < 141) {
        if (block < 136) {
            if (block < 134) {
                if (block < 133) {
                    return pick(index, 551, 558, 558, 564, 564, 564, 564, 569, 572, 572, 572, 572, 604, 604, 604, 605);
                }
                return pick(index, 675, 675, 676, 688, 689, 690, 690, 643, 644, 644, 644, 669, 669, 669, 669, 666);
            }
            if (block < 135) {
                return pick(index, 662, 662, 662, 662, 672, 672, 671, 671, 550, 550, 550, 550, 474, 474, 474, 551);
            }
            return pick(index, 551, 558, 558, 564, 564, 564, 564, 564, 572, 572, 572, 572, 572, 604, 604, 604);
        }
        if (block < 138) {
            if (block < 137) {
                return pick(index, 677, 677, 677, 678, 691, 692, 693, 693, 693, 644, 644, 644, 669, 669, 669, 669);
            }
            return pick(index, 669, 662, 662, 662, 662, 662, 672, 672, 671, 671, 550, 550, 550, 474, 474, 551);
        }
        if (block < 139) {
            return pick(index, 551, 558, 558, 564, 564, 564, 564, 564, 572, 572, 572, 572, 572, 572, 604, 679);
        }
        if (block < 140) {
            return pick(index, 679, 679, 679, 679, 680, 694, 695, 696, 696, 696, 696, 696, 644, 669, 669, 669);
        }
        return pick(index, 669, 669, 669, 662, 662, 662, 662, 662, 672, 672, 671, 671, 550, 550, 474, 551);
    }
    if (block < 146) {
        if (block < 143) {
            if (block < 142) {
                return pick(index, 551, 558, 558, 564, 564, 564, 564, 564, 572, 572, 572, 572, 572, 572, 604, 681);
            }
            return pick(index, 681, 681, 681, 681, 681, 682, 697, 698, 699, 699, 699, 699, 699, 699, 644, 669);
        }
        if (block < 144) {
            return pick(index, 669, 669, 669, 669, 669, 662, 662, 662, 662, 662, 672, 672, 671, 671, 550, 551);
        }
        if (block < 145) {
            return pick(index, 551, 558, 558, 564, 564, 564, 564, 564, 564, 572, 572, 572, 572, 572, 683, 683);
        }
        return pick(index, 683, 683, 683, 683, 683, 683, 684, 700, 701, 702, 702, 702, 702, 702, 702, 702);
    }
    if (block < 148) {
        if (block < 147) {
            return pick(index, 702, 669, 669, 669, 669, 669, 662, 662, 662, 662, 662, 662, 672, 672, 671, 671);
        }
        return pick(index, 551, 558, 558, 564, 564, 564, 564, 564, 564, 572, 572, 572, 572, 572, 703, 703);
    }
    if (block < 149) {
        return pick(index, 703, 703, 703, 703, 703, 703, 703, 704, 705, 706, 707, 707, 707, 707, 707, 707);
    }
    if (block < 150) {
        return pick(index, 707, 707, 707, 669, 669, 669, 669, 669, 662, 662, 662, 662, 662, 662, 672, 672);
    }
    return 671;
}

(:extendedCode)
function location(key as Number, p as Number) as Number {
    return location0(p / 16, p % 16);
}

(:extendedCode)
function location0(block as Number, index as Number) as Number {
    if (block < 22) {
        if (block < 11) {
            if (block < 5) {
                if (block < 2) {
                    if (block < 1) {
                        return pick(index, 22, 23, 278, 279, 534, 535, 790, 791, 1046, 1047, 1302, 1303, 24, 25, 26, 280);
                    }
                    return pick(index, 281, 282, 536, 537, 538, 792, 793, 794, 1048, 1049, 1050, 1304, 1305, 1306, 2064, 2065);
                }
                if (block < 3) {
                    return pick(index, 2319, 2320, 2321, 2573, 2574, 2575, 2576, 2577, 2828, 2829, 2830, 2831, 2832, 2833, 1558, 1559);
                }
                if (block < 4) {
                    return pick(index, 1811, 1812, 1813, 1814, 1815, 2066, 2067, 2068, 2069, 2070, 2071, 2322, 2323, 2324, 2325, 2326);
                }
                return pick(index, 2327, 2578, 2579, 2580, 2581, 2582, 2583, 2834, 2835, 2836, 2837, 2838, 2839, 1560, 1561, 1562);
            }
            if (block < 8) {
                if (block < 6) {
                    return pick(index, 1816, 1817, 1818, 1819, 1820, 1821, 2072, 2073, 2074, 2075, 2076, 2077, 2328, 2329, 2330, 2331);
                }
                if (block < 7) {
                    return pick(index, 2332, 2333, 2584, 2585, 2586, 2587, 2588, 2589, 2840, 2841, 2842, 2843, 2844, 2845, 2078, 2079);
                }
                return pick(index, 2080, 2334, 2335, 2336, 2337, 2590, 2591, 2592, 2593, 2594, 2595, 2846, 2847, 2848, 2849, 2850);
            }
            if (block < 9) {
                return pick(index, 2851, 2852, 3083, 3338, 3339, 3594, 3595, 3849, 3850, 3851, 4104, 4105, 4106, 4107, 4360, 4361);
            }
            if (block < 10) {
                return pick(index, 4362, 4363, 3084, 3085, 3086, 3087, 3088, 3089, 3340, 3341, 3342, 3343, 3344, 3345, 3596, 3597);
            }
            return pick(index, 3598, 3599, 3600, 3601, 3852, 3853, 3854, 3855, 3856, 4108, 4109, 4110, 4111, 4364, 4365, 4366);
        }
        if (block < 16) {
            if (block < 13) {
                if (block < 12) {
                    return pick(index, 3090, 3091, 3092, 3093, 3094, 3095, 3346, 3347, 3096, 3097, 3098, 3099, 3100, 3101, 3357, 3102);
                }
                return pick(index, 3103, 3104, 3105, 3106, 3107, 3358, 3359, 3360, 3361, 3362, 3363, 3615, 3616, 3617, 3618, 3619);
            }
            if (block < 14) {
                return pick(index, 3872, 3873, 3874, 3875, 4129, 4130, 4131, 4386, 4387, 3108, 3109, 3364, 3365, 3366, 3620, 3621);
            }
            if (block < 15) {
                return pick(index, 3622, 3876, 3877, 3878, 3879, 4132, 4133, 4134, 4135, 4136, 4388, 4389, 4390, 4391, 4392, 5632);
            }
            return pick(index, 5633, 5634, 5635, 5636, 5637, 5888, 5889, 5890, 5891, 5892, 5893, 4616, 4617, 4618, 4619, 4871);
        }
        if (block < 19) {
            if (block < 17) {
                return pick(index, 4872, 4873, 4874, 4875, 5127, 5128, 5129, 5130, 5131, 5383, 5384, 5385, 5386, 5387, 5638, 5639);
            }
            if (block < 18) {
                return pick(index, 5640, 5641, 5642, 5643, 5894, 5895, 5896, 5897, 5898, 5899, 4620, 4621, 4876, 4877, 5132, 5388);
            }
            return pick(index, 5644, 5900, 4643, 4899, 4644, 4645, 4646, 4647, 4648, 4900, 4901, 4902, 4903, 4904, 4905, 5156);
        }
        if (block < 20) {
            return pick(index, 5157, 5158, 5159, 5160, 5161, 5412, 5413, 5414, 5415, 5416, 5417, 5668, 5669, 5670, 5671, 5672);
        }
        if (block < 21) {
            return pick(index, 5673, 5924, 5925, 5926, 5927, 5928, 5929, 5674, 5675, 5676, 5677, 5678, 5679, 5930, 5931, 5932);
        }
        return pick(index, 5933, 5934, 5935, 5680, 5936, 6144, 6145, 6146, 6147, 6148, 6149, 6400, 6401, 6402, 6403, 6404);
    }
    if (block < 33) {
        if (block < 27) {
            if (block < 24) {
                if (block < 23) {
                    return pick(index, 6405, 6656, 6657, 6658, 6659, 6660, 6661, 6150, 6151, 6152, 6153, 6154, 6155, 6406, 6407, 6408);
                }
                return pick(index, 6409, 6410, 6411, 6662, 6663, 6664, 6665, 6666, 6667, 6919, 6920, 6921, 6922, 6923, 7175, 7176);
            }
            if (block < 25) {
                return pick(index, 7177, 7178, 7179, 7431, 7432, 7433, 7434, 7435, 6156, 6412, 6668, 6924, 7180, 7436, 7437, 7459);
            }
            if (block < 26) {
                return pick(index, 6180, 6181, 6182, 6183, 6184, 6185, 6436, 6437, 6438, 6439, 6440, 6441, 6692, 6693, 6694, 6695);
            }
            return pick(index, 6696, 6697, 6948, 6949, 6950, 6951, 6952, 6953, 7204, 7205, 7206, 7207, 7208, 7209, 7460, 7461);
        }
        if (block < 30) {
            if (block < 28) {
                return pick(index, 7462, 7463, 7464, 7465, 6186, 6187, 6188, 6189, 6190, 6191, 6442, 6443, 6444, 6445, 6446, 6447);
            }
            if (block < 29) {
                return pick(index, 6698, 6699, 6700, 6701, 6702, 6703, 6192, 6448, 6704, 7688, 7689, 7690, 7691, 7944, 7945, 7946);
            }
            return pick(index, 7947, 8200, 8201, 8202, 8203, 8457, 8458, 8459, 8714, 8715, 8970, 8971, 7692, 7693, 7948, 7949);
        }
        if (block < 31) {
            return pick(index, 7950, 8204, 8205, 8206, 8207, 8460, 8461, 8462, 8463, 8464, 8716, 8717, 8718, 8719, 8720, 8721);
        }
        if (block < 32) {
            return pick(index, 8972, 8973, 8974, 8975, 8976, 8977, 8978, 8979, 8989, 7715, 7970, 7971, 8225, 8226, 8227, 8480);
        }
        return pick(index, 8481, 8482, 8483, 8735, 8736, 8737, 8738, 8739, 8990, 8991, 8992, 8993, 8994, 8995, 7716, 7717);
    }
    if (block < 39) {
        if (block < 36) {
            if (block < 34) {
                return pick(index, 7718, 7719, 7720, 7972, 7973, 7974, 7975, 7976, 8228, 8229, 8230, 8231, 8232, 8484, 8485, 8486);
            }
            if (block < 35) {
                return pick(index, 8487, 8740, 8741, 8742, 8996, 8997, 8998, 9227, 9228, 9229, 9230, 9231, 9232, 9233, 9484, 9485);
            }
            return pick(index, 9486, 9487, 9488, 9489, 9741, 9742, 9743, 9744, 9745, 9999, 10000, 10001, 10256, 10257, 9234, 9235);
        }
        if (block < 37) {
            return pick(index, 9236, 9237, 9238, 9239, 9490, 9491, 9492, 9493, 9494, 9495, 9746, 9747, 9748, 9749, 9750, 9751);
        }
        if (block < 38) {
            return pick(index, 10002, 10003, 10004, 10005, 10006, 10007, 10258, 10259, 10260, 10261, 10262, 10263, 10515, 10516, 10517, 10518);
        }
        return pick(index, 10519, 9240, 9241, 9242, 9243, 9244, 9245, 9496, 9497, 9498, 9499, 9500, 9501, 9752, 9753, 9754);
    }
    if (block < 42) {
        if (block < 40) {
            return pick(index, 9755, 9756, 9757, 10008, 10009, 10010, 10011, 10012, 10013, 10264, 10265, 10266, 10267, 10268, 10269, 10520);
        }
        if (block < 41) {
            return pick(index, 10521, 10522, 10523, 10524, 10525, 9246, 9247, 9248, 9249, 9250, 9251, 9502, 9503, 9504, 9505, 9506);
        }
        return pick(index, 9507, 9758, 9759, 9760, 9761, 9762, 9763, 10014, 10015, 10016, 10017, 10270, 10271, 10272, 9252, 9253);
    }
    if (block < 43) {
        return pick(index, 9508, 10774, 10775, 11030, 11031, 11286, 11287, 11542, 11543, 11798, 11799, 12054, 12055, 10776, 10777, 10778);
    }
    if (block < 44) {
        return pick(index, 11032, 11033, 11034, 11288, 11289, 11290, 11544, 11545, 11546, 11800, 11801, 11802, 12056, 12057, 12058, 12310);
    }
    return pick(index, 12311, 12312, 12313, 12314, 12314, 12314, 12314, 12314, 12314, 12314, 12314, 12314, 12314, 12314, 12314, 12314);
}

(:extendedCode)
function sunlight(key as Number, p as Number) as Number {
    if (key < 1) {
        return sunlight0(p / 16, p % 16);
    }
    if (key < 2) {
        return sunlight1(p / 16, p % 16);
    }
    return sunlight2(p / 16, p % 16);
}

(:extendedCode)
function sunlight0(block as Number, index as Number) as Number {
    if (block < 22) {
        if (block < 11) {
            if (block < 5) {
                if (block < 2) {
                    if (block < 1) {
                        return pick(index, -67091441, -134217697, -67091441, -134217697, -67092465, -134217697, -67092465, -134217697, -67092465, -134184945, -67092465, -134184945, -201310177, -201326545, -268435393, -201310177);
                    }
                    return pick(index, -201326545, -268435393, -201310177, -201326545, -268435393, -201310177, -201326545, -268435393, -201310177, -268435393, -268435393, -201310177, -268435393, -268435393, 1408237573, -1545601018);
                }
                if (block < 3) {
                    return pick(index, 1391460354, 1408237574, -1814036470, 32243713, 32243714, 1392246786, 1391460354, 1408237573, 15663104, 32243713, 32243969, 1105985538, 1391460354, 1408237574, -134201329, -134184945);
                }
                if (block < 4) {
                    return pick(index, -419430393, -83886057, -117440485, -134201329, -134184945, -1480589305, -419430393, -83886057, -117440485, -134201329, -134184945, -1480585209, -411041781, -419430381, -100658933, -133955557);
                }
                return pick(index, -134184945, -1545601018, -1484783609, -419430397, -100663285, -133955557, -67091441, -1814036470, -1480585209, -419430393, -83886057, -134216677, -67091441, -201310177, -268435393, -536854481);
            }
            if (block < 8) {
                if (block < 6) {
                    return pick(index, -201310177, -268435393, -536854481, -536870801, -738197265, -805305894, -201310177, -268435393, -536854481, -536870801, -738197265, -805305894, -201310177, -268435393, -469762001, -536870737);
                }
                if (block < 7) {
                    return pick(index, -1073741601, -805305638, -201310177, -268435393, -469762001, -805306129, -805306150, -805288998, -201310177, -268435393, -469762001, -738197265, -805305894, -805305382, -1879047206, -1610609719);
                }
                return pick(index, -1879044219, -805305382, 1627393993, -2146431099, -2080370811, -1610609719, -1879044219, -2147479675, -2147467388, 1073756992, 1073756992, 1627393993, -2146431099, -2080370811, -2147468476, 1073756992);
            }
            if (block < 9) {
                return pick(index, 1073756928, 64256, 81463296, 148357440, 81461504, 144162816, 144163328, 411562112, 411549760, 143114304, 490991632, 490991632, 474476544, 411562112, 1027860480, 1027864576);
            }
            if (block < 10) {
                return pick(index, 490991632, 490991632, 81462272, 15663104, 32243713, 32243969, 1123811330, 1391460354, 81463296, 81462272, 15663104, 32243713, 32243714, 1392246786, 81510720, 81463296);
            }
            return pick(index, 81462272, 15466497, 32243713, 1105985538, 144163328, 81510720, 81461248, 81462272, 15466497, 143114320, 144162816, 148357440, 81461248, 407367684, 411549760, 143114304);
        }
        if (block < 16) {
            if (block < 13) {
                if (block < 12) {
                    return pick(index, 1408237573, -1480589305, -411041781, -83886057, -134216677, -67091441, 1408237574, -1814036470, -201310177, -268435393, -469762001, -738197265, -805305638, -805305382, 1627393993, -1879044219);
                }
                return pick(index, -2147479675, -2147467452, 1073756992, 1073756992, 64256, -2146431099, -2147467388, 1073756992, 1073756992, 64256, 1107728, -2147468476, 1073756992, 64256, 1107728, 2156304);
            }
            if (block < 14) {
                return pick(index, 64256, 1107728, 59152, 4445968, 59152, 21222944, 17028640, 17028640, 17814052, 1107728, 2156304, 2156304, 4253472, 21222944, 4445968, 8640032);
            }
            if (block < 15) {
                return pick(index, 17028640, 8640032, 17028640, 17814052, 1032544, 17027620, 1032544, 68141428, 68141428, 68141428, 1032484, 68141428, 68141428, 2867580, 2867580, 1058984381);
            }
            return pick(index, 1058984381, 1058984381, 1060029437, 1059855350, 790944759, 1058984381, 1058984381, 1058984381, 1060029437, 1043139576, 1059855350, 960752640, 1027861504, 1027860480, 1027864576, 1057611596);
        }
        if (block < 19) {
            if (block < 17) {
                return pick(index, 1024978176, 1024715776, 622062592, 1027861504, 990437324, 1026137936, 1024892160, 1024974080, 1024978176, 990437324, 1057611596, 1026137936, 760651008, 1029086464, 1058069475, 1057021911);
            }
            if (block < 18) {
                return pick(index, 1057611596, 1026137936, 1013358080, 1013358080, 790944759, 1057021911, 990437324, 1026137936, 1013358080, 1013358080, 490991632, 490991632, 1027860484, 1027864576, 1024715776, 1029086464);
            }
            return pick(index, 1013358080, 1013358080, 68141428, 2867580, 68141428, 2867580, 2867580, 3916152, 3915900, 271303032, 3916152, 3915964, 8115384, 8098984, 838279388, 8115384);
        }
        if (block < 20) {
            return pick(index, 8098984, 24614040, 7836860, 100099196, 871829756, 7836860, 7836860, 7771324, 100099196, 838279388, 871829756, 217486716, 217486716, 217486716, 100099196, 838279388);
        }
        if (block < 21) {
            return pick(index, -672726788, 217486716, 217486716, 217486716, 100099196, 871829756, -672726788, -874052360, -806939400, -1343998788, 2143532284, 2114368764, 2114368764, -806939400, -1343998788, 802190524);
        }
        return pick(index, 2143532284, 2114368764, 2114368764, 2114368764, 2114368764, 1058984381, 1058984381, 1058984381, 1058984381, 1060029437, 1043139576, 1058984381, 1058984381, 1058984381, 1060028925, -81919235);
    }
    if (block < 33) {
        if (block < 27) {
            if (block < 24) {
                if (block < 23) {
                    return pick(index, -13106179, 1058984381, 1058984381, 1058984381, 1060028925, -13106179, -14646276, 790944759, 1058069475, 990437324, 1057611596, 1013358080, 1013358080, -14646276, -1606663172, -2126756868);
                }
                return pick(index, 947655608, -1132719184, -1132719184, -368802820, -1606663172, 205263800, 947655608, -1132719184, -1132719184, -2126756868, 205263800, 947655608, -121891912, -54783048, -2126756868, 947655608);
            }
            if (block < 25) {
                return pick(index, -54783060, -591649940, -55827604, 205263800, -55827604, -54779026, -51633297, -50584737, 1013358080, -1132719184, -1132719184, -54783048, -54779026, -121887905, -319261857, -171164097);
            }
            if (block < 26) {
                return pick(index, 784608558, 784608558, 784608558, 1069890672, 1069627522, 1069707435, 784608558, 784608558, 784608558, 784612412, 1069627522, 1069692938, 784608558, 784608558, 784608558, 784612412);
            }
            return pick(index, 1069890672, 1069692938, 985939263, 985939263, 717499694, 784612412, 1069890672, 1069627522, -1178059969, 986201663, 969424447, 985939519, 784612412, 1069627522, -171427009, -171427009);
        }
        if (block < 30) {
            if (block < 28) {
                return pick(index, -104317377, -1178059969, 986201663, 1069890672, 2143421631, 2139142396, 2135140540, 2114368764, 2114368764, 2114368764, 2143421631, 2143300863, 2139142396, 2135140540, 2114368764, 2114368764);
            }
            if (block < 29) {
                return pick(index, 1069707435, 2143421631, 2143300863, 2135140540, 2114368764, 2114368764, 2114368764, 2114368764, 2114368764, -50584721, -50584737, -50568353, -319261857, -50568353, -319261857, -318999777);
            }
            return pick(index, -54757617, -318999777, -54757617, 2025616143, -1191397617, -1191397617, -120801521, -386091505, -520292849, -256330225, -222775793, -222496241, -318999777, -54757617, -1195591921, -120801521);
        }
        if (block < 31) {
            return pick(index, -386091505, -118704369, -520292849, -222775793, -201786785, -256330225, -222497265, -201786785, -487802529, -205981350, -222497265, -218318501, -487802529, -205981350, -202050394, -203311962);
        }
        if (block < 32) {
            return pick(index, -218318501, -487802529, -201787045, -206259802, -488589146, -470615834, -1829506831, -940330767, 1326418883, -253935813, -259114193, -253870290, -458277233, -258003185, -257017041, -714129457);
        }
        return pick(index, -445760625, -458277233, -256954737, -1976627317, -1703993650, -714129457, -445760625, -458276913, 1311494090, -1976610865, -1709236337, -1703989554, -714719345, -445760625, -186831045, -171164097);
    }
    if (block < 39) {
        if (block < 36) {
            if (block < 34) {
                return pick(index, -171425985, -171427009, -104318401, -253940178, -253935813, -186831045, -171164097, -171425985, -253871313, -253870546, -253936065, -253935813, -186831045, -256950513, -259114193, -253870290);
            }
            if (block < 35) {
                return pick(index, -253870546, -256954737, -256950513, -257017041, -458276913, -525386097, -258003185, -218318501, -487802529, -201787045, -206259802, -218826586, -202245978, -1544297231, -201787045, -1279985258);
            }
            return pick(index, -218826586, -203311962, -479004447, -1829506831, -202050394, -488589146, -470615834, -1544302351, -1008537359, -479004447, -1829506831, -940330767, -1008537359, -940330767, -1008537359, -877416208);
        }
        if (block < 37) {
            return pick(index, -1897668128, -807144720, -809307408, -1882475551, -940330767, -877399824, -1897729552, -807144720, -809307408, -1882475551, -940330767, -806166304, -1879837968, -811338768, -1899301904, -1882475551);
        }
        if (block < 38) {
            return pick(index, -877399824, -1897668128, -874253584, -878447888, -1899301904, -1882475551, -806096672, -1897729552, -807144720, -874253648, 1321989104, -1882475551, -1897729552, -807144720, -874253648, 1321989104);
        }
        return pick(index, -1882475551, 1338962673, 248505138, 244304867, 261083122, 252694515, 1326436306, 1338962673, 248505138, 244304867, 261083122, 189516786, 1326370515, 1338962673, 248505138, 261080051);
    }
    if (block < 42) {
        if (block < 40) {
            return pick(index, 261082099, 189500338, 252694259, 1338962673, 265282546, 261080051, 265145075, 193711090, 252694515, 1338962673, 265282546, 265020403, 261081843, 261083122, 189516786, 1338962673);
        }
        if (block < 41) {
            return pick(index, 265282546, 265020403, 261081843, 261083122, 189516786, 1326174151, -1909485877, -1976676405, -1708253234, -1703989554, -714719345, 1326418883, 1311494090, -1892708401, -1976627317, -1708253234);
        }
        return pick(index, -647025201, 1326436307, 1326174151, -1909469237, -1976610865, -1709236337, -1703993650, 1326370515, 1326418883, 1311494090, -1892708401, 252694243, 1326436307, 1326174151, -445760625, -458276913);
    }
    if (block < 43) {
        return pick(index, -714719345, 1321989104, -1882475551, 1321988848, -1882475551, 1321988848, -1882475551, 1321988848, -1953795087, 1321988848, -1953795087, -1882475551, -1953795087, 1338962673, 265282546, 265020403);
    }
    if (block < 44) {
        return pick(index, 1338962673, 265282546, 248505266, 1338962673, 265282546, 248505266, 1338962673, 1267655666, 248505266, 1338962673, 1267655666, 248505266, 1338962673, 1267655666, 248505138, -1882475551);
    }
    return pick(index, -1953795087, 1338962673, 1267655666, 248505138, 248505138, 248505138, 248505138, 248505138, 248505138, 248505138, 248505138, 248505138, 248505138, 248505138, 248505138, 248505138);
}

(:extendedCode)
function sunlight1(block as Number, index as Number) as Number {
    if (block < 22) {
        if (block < 11) {
            if (block < 5) {
                if (block < 2) {
                    if (block < 1) {
                        return pick(index, -402651393, -469758209, -402651393, -469758209, -402651649, -469758209, -402651649, -469758209, -402651649, -385873153, -402651649, -385873153, -201062145, -452983297, -737137921, -201062145);
                    }
                    return pick(index, -452983297, -737137921, -201062145, -452983297, -737136897, -201062145, -452983297, -737136897, -201062145, -716175617, -737136897, -201062145, -716175617, -737136897, -1834993, -2097137);
                }
                if (block < 3) {
                    return pick(index, -524283, -786421, -1048561, -67371007, -67371008, -245755, -720889, -1834993, -419495936, -352448512, -67371008, -67354623, -524283, -786421, -113243649, -385873153);
                }
                if (block < 4) {
                    return pick(index, -29359809, -100662913, -50331201, -113243649, -385873153, -3145601, -29359809, -100662913, -50331201, -113243649, -385873153, -3145601, -4193921, -20971137, -33553793, -167768833);
                }
                return pick(index, -385873153, -2097137, -8388545, -8388225, -16776833, -167768833, -402651393, -1048561, -3145601, -29359809, -100662913, -50331137, -402651393, -201062145, -716175617, -1542439169);
            }
            if (block < 8) {
                if (block < 6) {
                    return pick(index, -201062145, -716175617, -1542439169, -1723841537, -1606379521, -1790793729, -201062145, -716175617, -1542439169, -1723841537, -1606379521, -1790793729, -201062145, -716175617, -1810845697, -1807723521);
                }
                if (block < 7) {
                    return pick(index, -1874823169, -1778209793, -201062145, -737137921, -1810845697, -1606396929, -1606387713, -1576981505, -201062145, -737137921, -1795135489, -1606379521, -1790793729, -1862119425, -1576989697, -1056845825);
                }
                return pick(index, -2079809537, -1862119425, -1845108737, -2146869249, 2013933567, -1056845825, -2079809537, -1811390465, 671825919, 270614511, -2144321553, -1845108737, -2146869249, 2013933567, 3227631, 270614511);
            }
            if (block < 9) {
                return pick(index, -534216785, -1869561957, -637599488, -620773312, -620788480, -1983922112, -624967616, 448786496, 1790959744, -1983921984, 780139552, 780138528, 511701024, 448786496, 2122316816, 1048574992);
            }
            if (block < 10) {
                return pick(index, 780139552, 780138528, -352387072, -419495936, -84017152, -67371008, -245759, -786426, -637599488, -352387072, -419495936, -84017152, -67371008, -245755, -620787392, -637599488);
            }
            return pick(index, -352387072, -352448512, -67371007, -67354623, -624967616, -620787392, -620787456, -352387072, -352448512, 1254088832, -1983922112, -620773312, -620787456, 444592160, 1790959744, -1983921984);
        }
        if (block < 16) {
            if (block < 13) {
                if (block < 12) {
                    return pick(index, -1834993, -2097041, -4193921, -100662913, -50331137, -402651393, -786421, -1048561, -201062145, -737137921, -1795135489, -1606379521, -1778209793, -2063429633, -1845108737, -2079809537);
                }
                return pick(index, 1745428479, 337854447, 270614511, -534478929, -1869561957, -2146869249, 671825919, 270614511, -534478929, -1869561957, 8454059, 3227631, -2144321553, -261849169, 8454059, 1086390123);
            }
            if (block < 14) {
                return pick(index, -261849169, 8454059, 1086390183, 1115750295, 1086390183, 37944999, 33734242, 33734242, 34012837, 8454059, 1086390123, 1086390123, 1082195895, 37944999, 1115750295, 33750695);
            }
            if (block < 15) {
                return pick(index, 33734242, 33750695, 33734242, 34012837, 458148, 33734309, 458148, 134675892, 67567028, 458168, 67550628, 67567028, 458168, 392636, 654781, 2147479999);
            }
            return pick(index, 2147479999, 2147479999, 2147469311, -1073987585, -1074462721, 2147479999, 2147479999, 2147479999, 2147469311, 2147422207, -1073987585, -8388864, -1098907900, 2122316816, 1048574992, -14680072);
        }
        if (block < 19) {
            if (block < 17) {
                return pick(index, -12583040, -12583168, -12583168, -1098907900, -7340035, -29360136, -29360192, -12582976, -12583040, -7340035, -14680072, -29360136, -25165856, -25165888, -1075576833, -3932163);
            }
            if (block < 18) {
                return pick(index, -14680072, -29360136, -41943056, -41943056, -1074462721, -3932163, -7340035, -29360136, -41943056, -41943056, 780139552, 780138528, -1098908156, 1048574992, -12583168, -25165888);
            }
            return pick(index, -41943056, -41943056, 67567028, 392636, 458168, 392636, 654781, 538312126, 538377406, 270138814, 538312126, 457983, 457983, 457983, 1044735, 457983);
        }
        if (block < 20) {
            return pick(index, 457983, 457919, 1309887, 17038527, 68154111, 5504191, 5504191, 4455615, 17038527, 1044735, 68154111, 261503, 261503, 261503, 17038527, 1044735);
        }
        if (block < 21) {
            return pick(index, 270517247, 261503, 261503, 261503, 17038527, 68154111, 270517247, 71289855, 343875583, 352075775, 1388576767, 1175453695, 1175453695, 343875583, 352075775, 1374748671);
        }
        return pick(index, 1388576767, 1175453695, 1175453695, 1175453695, 1175453695, 2147479999, 2147479999, 2147479999, 2147479999, 2147469311, 2147422207, 2147479999, 2147479999, 2147479999, -1073757697, -62721);
    }
    if (block < 33) {
        if (block < 27) {
            if (block < 24) {
                if (block < 23) {
                    return pick(index, -512001, 2147479999, 2147479999, 2147479999, -1073757697, -512001, -6225921, -1074462721, -1075576833, -7340035, -14680072, -41943056, -41943056, -6225921, -1606418433, -2080374785);
                }
                return pick(index, 1073741823, -1073741825, -1073741825, -368050177, -1606418433, 268435455, 1073741823, -1073741825, -1073741825, -2080374785, 268435455, 1073741823, -1, -1, -2080374785, 1073741823);
            }
            if (block < 25) {
                return pick(index, -1, -1, -1, 268435455, -1, -1, -1, -1, -41943056, -1073741825, -1073741825, -1, -1, -1, -1, 1879048191);
            }
            if (block < 26) {
                return pick(index, 113246206, 113246206, 113246206, 46137328, 29360066, 33550507, 113246206, 113246206, 113246206, 62914556, 29360066, 33553418, 113246206, 113246206, 113246206, 62914556);
            }
            return pick(index, 46137328, 33553418, 113246207, 113246207, 113246207, 62914556, 46137328, 29360066, 402653183, 1476395007, 402653183, 381681663, 62914556, 29360066, 1879048191, 1610612735);
        }
        if (block < 30) {
            if (block < 28) {
                return pick(index, 738197503, 402653183, 1476395007, 46137328, 50268927, 1134624767, 1128529919, 1175453695, 1175453695, 1175453695, 50268927, 49819647, 1134624767, 1128529919, 1175453695, 1175453695);
            }
            if (block < 29) {
                return pick(index, 33550507, 50268927, 49819647, 1128529919, 1175453695, 1175453695, 1175453695, 1175453695, 1175453695, -1, -1, -1, -1, -1, -1, -1);
            }
            return -1;
        }
        if (block < 31) {
            return -1;
        }
        if (block < 32) {
            return pick(index, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1342177281, -1, -1073741825, -1, -1, -1, -1);
        }
        return pick(index, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1342177281, 1879048191);
    }
    if (block < 39) {
        if (block < 36) {
            if (block < 34) {
                return pick(index, 1879048191, 1610612735, 738197503, -1, -1342177281, -1342177281, 1879048191, 1879048191, -1, -1073741825, -1073741825, -1342177281, -1342177281, -1, -1, -1073741825);
            }
            if (block < 35) {
                return pick(index, -1073741825, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1);
            }
            return -1;
        }
        if (block < 37) {
            return -1;
        }
        if (block < 38) {
            return -1;
        }
        return -1;
    }
    if (block < 42) {
        if (block < 40) {
            return -1;
        }
        if (block < 41) {
            return -1;
        }
        return -1;
    }
    if (block < 43) {
        return -1;
    }
    if (block < 44) {
        return -1;
    }
    return -1;
}

(:extendedCode)
function sunlight2(block as Number, index as Number) as Number {
    if (block < 22) {
        if (block < 11) {
            if (block < 5) {
                if (block < 2) {
                    if (block < 1) {
                        return pick(index, -515899281, -721420177, -515899281, -721420177, -1862270881, -721420177, -1862270881, -721420177, -1862270881, -452984721, -1862270881, -452984721, -721420161, -721420161, -1795161985, -721420161);
                    }
                    return pick(index, -721420161, -1795161985, -721420161, -721420161, -721420113, -721420161, -721420161, -721420113, -721420161, -1795161985, -721420113, -721420161, -1795161985, -721420113, -184549373, -201326585);
                }
                if (block < 3) {
                    return pick(index, -46137343, -117440509, -134217721, -1097859072, -92274688, -29360127, -180355070, -184549373, -270270464, -274464768, -25165824, -12582911, -46137343, -117440509, -536870817, -452984721);
                }
                if (block < 4) {
                    return pick(index, -201326581, -469762021, -469762017, -536870817, -452984721, -402653173, -201326581, -469762021, -469762017, -536870817, -452984721, -201326581, -268435445, -134217701, -738197477, -268435409);
                }
                return pick(index, -452984721, -201326585, -268435445, -469762021, -201326565, -268435409, -515899281, -134217721, -201326581, -201326581, -469762021, -268435345, -515899281, -721420161, -1795161985, -452984657);
            }
            if (block < 8) {
                if (block < 6) {
                    return pick(index, -721420161, -1795161985, -452984657, -1543503761, -1543503761, -1610612353, -721420161, -1795161985, -452984657, -1543503761, -1543503761, -1610612353, -721420161, -1795161985, -1526726545, -1543503761);
                }
                if (block < 7) {
                    return pick(index, -1543503489, -536870529, -721420161, -1795161985, -1526726545, -469761937, -469761665, -536870529, -721420161, -1795161985, -1543503697, -1543503761, -1610612353, -536870529, -536870529, -1073741441);
                }
                return pick(index, -1073741761, -536870529, -1073741761, -2147483265, 1073741951, -1073741441, -1073741761, -2147483521, 1073741951, 447, 255, -1073741761, -2147483265, 1073741951, 1073741951, 191);
            }
            if (block < 9) {
                return pick(index, 187, 443, 1810436096, 1543394304, 1811759104, -1677814784, -1677814784, 385852416, 654287872, -1694870528, 452983040, 385873920, 385853440, 385852416, 432011520, 432011520);
            }
            if (block < 10) {
                return pick(index, 452983040, 385873920, -1343930368, -270270464, -1080033280, -25165824, -29360127, -180355071, 1810436096, -1343930368, -270270464, -1080033280, -92274688, -29360127, 1543323648, 1810436096);
            }
            return pick(index, -1343930368, -270270464, -1097859072, -12582911, -1677814784, 1543323648, 1811562496, -1343930368, -270270464, 1526637568, -1677814784, 1543394304, 1811562496, 385853440, 654287872, -1694870528);
        }
        if (block < 16) {
            if (block < 13) {
                if (block < 12) {
                    return pick(index, -184549373, -469762037, -268435445, -469762021, -268435345, -515899281, -117440509, -134217721, -721420161, -1795161985, -1543503697, -1543503761, -536870529, -805304961, -1073741761, -1073741761);
                }
                return pick(index, 1073741887, 1073741951, 191, 187, 443, -2147483265, 1073741951, 447, 187, 443, 506, 1073741951, 255, 187, 506, 746);
            }
            if (block < 14) {
                return pick(index, 187, 506, 745, 1765, 745, 741, 5030, 934, 5016, 506, 746, 746, 741, 741, 1765, 742);
            }
            if (block < 15) {
                return pick(index, 5030, 742, 934, 5016, 916, 937, 916, 71572, 6036, 26532, 6036, 6036, 26532, 38500, 370276, -3649);
            }
            return pick(index, -3649, -3649, -14338, -245763, -720900, -3649, -3649, -3649, -14338, -61442, -245763, -1715470784, 1505754624, 432011520, 432011520, -367001692);
        }
        if (block < 19) {
            if (block < 17) {
                return pick(index, -1497366912, -1514143872, -1715470464, 1505754624, -28311580, -1469055072, -1501561216, -1497366912, -1497366912, -28311580, -367001692, -1469055072, -1501560944, -1501560960, -2883592, -8126476);
            }
            if (block < 18) {
                return pick(index, -367001692, -1469055072, -1518338160, -1518338160, -720900, -8126476, -28311580, -1469055072, -1518338160, -1518338160, 452983040, 385873920, 1505754368, 432011520, -1514143872, -1501560960);
            }
            return pick(index, -1518338160, -1518338160, 6036, 38500, 26532, 38500, 370276, 1157733, 109157, 113253, 1157733, 16890454, 109210, 4319898, 73135275, 109210);
        }
        if (block < 20) {
            return pick(index, 4319898, 16902554, 17234330, 73070890, 11268543, 18546074, 18546074, 18546074, 73070890, 73135275, 11268543, 68877658, 68877658, 68877658, 73070890, 73135275);
        }
        if (block < 21) {
            return pick(index, 24101631, 68877658, 68877658, 68877658, 73070890, 11268543, 24101631, 24102911, 11476991, 1102856191, 109314047, 1091567615, 1091567615, 11476991, 1102856191, 28377087);
        }
        return pick(index, 109314047, 1091567615, 1091567615, 1091567615, 1091567615, -3649, -3649, -3649, -3649, -14338, -61442, -3649, -3649, -3649, -15873, -62721);
    }
    if (block < 33) {
        if (block < 27) {
            if (block < 24) {
                if (block < 23) {
                    return pick(index, -512002, -3649, -3649, -3649, -15873, -512002, -6225922, -720900, -2883592, -28311580, -367001692, -1518338160, -1518338160, -6225922, -1606418435, -2097152003);
                }
                return pick(index, 805306366, -1073741831, -1073741831, -368312322, -1606418435, 201326589, 805306366, -1073741831, -1073741831, -2097152003, 201326589, 805306366, -1073741827, -1073741827, -2097152003, 805306366);
            }
            if (block < 25) {
                return pick(index, -1073741826, -2, -1, 201326589, -1, -1, -1, -6, -1518338160, -1073741831, -1073741831, -1073741827, -1, -2, -2, -1073741825);
            }
            if (block < 26) {
                return pick(index, 2080374782, 2080374782, 2080374782, 1811939296, 1795161986, 452976811, 2080374782, 2080374782, 2080374782, 2147483640, 1795161986, 1795161098, 2080374782, 2080374782, 2080374782, 2147483640);
            }
            return pick(index, 1811939296, 1795161098, -1140850690, -1140850690, 2080374782, 2147483640, 1811939296, 1795161986, -1, -1, -1073741825, -1073741826, 2147483640, 1795161986, -1073741825, -1342177281);
        }
        if (block < 30) {
            if (block < 28) {
                return pick(index, -1, -1, -1, 1811939296, 1476332287, 396427263, 1178861567, 1091567615, 1091567615, 1091567615, 1476332287, 1475883007, 396427263, 1178861567, 1091567615, 1091567615);
            }
            if (block < 29) {
                return pick(index, 452976811, 1476332287, 1475883007, 1178861567, 1091567615, 1091567615, 1091567615, 1091567615, 1091567615, -6, -6, -2, -2, -2, -2, -1);
            }
            return -1;
        }
        if (block < 31) {
            return -1;
        }
        if (block < 32) {
            return -1;
        }
        return pick(index, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1073741825);
    }
    if (block < 39) {
        if (block < 36) {
            if (block < 34) {
                return pick(index, -1073741825, -1342177281, -1342177281, -1, -1, -1, -1073741825, -1073741825, -1, -1, -1, -1, -1, -1, -1, -1);
            }
            if (block < 35) {
                return -1;
            }
            return -1;
        }
        if (block < 37) {
            return -1;
        }
        if (block < 38) {
            return -1;
        }
        return -1;
    }
    if (block < 42) {
        if (block < 40) {
            return -1;
        }
        if (block < 41) {
            return -1;
        }
        return -1;
    }
    if (block < 43) {
        return -1;
    }
    if (block < 44) {
        return -1;
    }
    return -1;
}

(:extendedCode)
function camera(angle as Number) as Array<Float> {
    if (angle < 32) {
        if (angle < 16) {
            if (angle < 8) {
                if (angle < 4) {
                    if (angle < 2) {
                        if (angle < 1) {
                            return [0.00000000f, 1.00000000f, 11.50000000f, 3.80000000f, 0.12084692f, 0.99267115f, 410.00000000f, 0.00000000f, 1.00000000f];
                        }
                        return [0.01293621f, 0.99991632f, 11.47866211f, 3.83144531f, 0.12427214f, 0.99224817f, 409.75292969f, 0.01293657f, 1.00000000f];
                    }
                    if (angle < 3) {
                        return [0.04947624f, 0.99877530f, 11.41835937f, 3.92031250f, 0.13399663f, 0.99098179f, 409.05468750f, 0.04949645f, 1.00000000f];
                    }
                    return [0.10610476f, 0.99435496f, 11.32465820f, 4.05839844f, 0.14923331f, 0.98880201f, 407.96972656f, 0.10630487f, 1.00000000f];
                }
                if (angle < 6) {
                    if (angle < 5) {
                        return [0.17901686f, 0.98384601f, 11.20312500f, 4.23750000f, 0.16921180f, 0.98557971f, 406.56250000f, 0.17998708f, 1.00000000f];
                    }
                    return [0.26400128f, 0.96452233f, 11.05932617f, 4.44941406f, 0.19313908f, 0.98117139f, 404.89746094f, 0.26716832f, 1.00000000f];
                }
                if (angle < 7) {
                    return [0.35645774f, 0.93431145f, 10.89882812f, 4.68593750f, 0.22017020f, 0.97546147f, 403.03906250f, 0.36447384f, 1.00000000f];
                }
                return [0.45157418f, 0.89223358f, 10.72719727f, 4.93886719f, 0.24939252f, 0.96840248f, 401.05175781f, 0.46852887f, 1.00000000f];
            }
            if (angle < 12) {
                if (angle < 10) {
                    if (angle < 9) {
                        return [0.54463904f, 0.83867057f, 10.55000000f, 5.20000000f, 0.27982528f, 0.96005094f, 399.00000000f, 0.57595865f, 1.00000000f];
                    }
                    return [0.63142417f, 0.77543763f, 10.37280273f, 5.46113281f, 0.31043401f, 0.95059493f, 396.94824219f, 0.68338844f, 1.00000000f];
                }
                if (angle < 11) {
                    return [0.70855155f, 0.70565905f, 10.20117188f, 5.71406250f, 0.34015675f, 0.94036875f, 394.96093750f, 0.78744347f, 1.00000000f];
                }
                return [0.77375600f, 0.63348375f, 10.04067383f, 5.95058594f, 0.36793548f, 0.92985132f, 393.10253906f, 0.88474899f, 1.00000000f];
            }
            if (angle < 14) {
                if (angle < 13) {
                    return [0.82597533f, 0.56370626f, 9.89687500f, 6.16250000f, 0.39274492f, 0.91964745f, 391.43750000f, 0.97193023f, 1.00000000f];
                }
                return [0.86523176f, 0.50137212f, 9.77534180f, 6.34160156f, 0.41361054f, 0.91045391f, 390.03027344f, 1.04561244f, 1.00000000f];
            }
            if (angle < 15) {
                return [0.89230284f, 0.45143731f, 9.68164063f, 6.47968750f, 0.42961040f, 0.90301435f, 388.94531250f, 1.10242086f, 1.00000000f];
            }
            return [0.90820738f, 0.41852043f, 9.62133789f, 6.56855469f, 0.43985886f, 0.89806692f, 388.24707031f, 1.13898074f, 1.00000000f];
        }
        if (angle < 24) {
            if (angle < 20) {
                if (angle < 18) {
                    if (angle < 17) {
                        return [0.91354546f, 0.40673664f, 9.60000000f, 6.60000000f, 0.44347517f, 0.89628666f, 388.00000000f, 1.15191731f, 1.00000000f];
                    }
                    return [0.92034828f, 0.39109980f, 9.49724121f, 6.67636719f, 0.45375412f, 0.89112692f, 389.06689453f, 1.16897006f, 1.00000000f];
                }
                if (angle < 19) {
                    return [0.93812052f, 0.34630894f, 9.20683594f, 6.89218750f, 0.48301007f, 0.87561480f, 392.08203125f, 1.21716262f, 1.00000000f];
                }
                return [0.96140017f, 0.27515399f, 8.75559082f, 7.22753906f, 0.52886487f, 0.84870604f, 396.76708984f, 1.29204645f, 1.00000000f];
            }
            if (angle < 22) {
                if (angle < 21) {
                    return [0.98355177f, 0.18062644f, 8.17031250f, 7.66250000f, 0.58838315f, 0.80858226f, 402.84375000f, 1.38917300f, 1.00000000f];
                }
                return [0.99777621f, 0.06665315f, 7.47780762f, 8.17714844f, 0.65743159f, 0.75351424f, 410.03369141f, 1.50409373f, 1.00000000f];
            }
            if (angle < 23) {
                return [0.99810555f, -0.06152488f, 6.70488281f, 8.75156250f, 0.73042444f, 0.68299351f, 418.05859375f, 1.63236009f, 0.89858519f];
            }
            return [0.98031865f, -0.19742175f, 5.87834473f, 9.36582031f, 0.80087034f, 0.59883779f, 426.64013672f, 1.76952354f, 0.66376553f];
        }
        if (angle < 28) {
            if (angle < 26) {
                if (angle < 25) {
                    return [0.94264149f, -0.33380686f, 5.02500000f, 10.00000000f, 0.86277364f, 0.50559039f, 435.50000000f, 1.91113553f, 0.45742119f];
                }
                return [0.88609221f, -0.46350900f, 4.17165527f, 10.63417969f, 0.91222073f, 0.40969909f, 444.35986328f, 2.05274752f, 0.29259758f];
            }
            if (angle < 27) {
                return [0.81439256f, -0.58031436f, 3.34511719f, 11.24843750f, 0.94815124f, 0.31781948f, 452.94140625f, 2.18991097f, 0.17282919f];
            }
            return [0.73347157f, -0.67972014f, 2.57219238f, 11.82285156f, 0.97192831f, 0.23527718f, 460.96630859f, 2.31817733f, 0.09357228f];
        }
        if (angle < 30) {
            if (angle < 29) {
                return [0.65069139f, -0.75934229f, 1.87968750f, 12.33750000f, 0.98621867f, 0.16544709f, 468.15625000f, 2.43309806f, 0.04593777f];
            }
            return [0.57398824f, -0.81886354f, 1.29440918f, 12.77246094f, 0.99392960f, 0.11001792f, 474.23291016f, 2.53022461f, 0.02023465f];
        }
        if (angle < 31) {
            return [0.51111730f, -0.85951097f, 0.84316406f, 13.10781250f, 0.99756947f, 0.06967895f, 478.91796875f, 2.60510844f, 0.00810177f];
        }
        return [0.46911787f, -0.88313556f, 0.55275879f, 13.32363281f, 0.99899404f, 0.04484317f, 481.93310547f, 2.65330100f, 0.00335320f];
    }
    if (angle < 48) {
        if (angle < 40) {
            if (angle < 36) {
                if (angle < 34) {
                    if (angle < 33) {
                        return [0.45399050f, -0.89100652f, 0.45000000f, 13.40000000f, 0.99934216f, 0.03626645f, 483.00000000f, 2.67035376f, 0.00219281f];
                    }
                    return [0.44031566f, -0.89784304f, 0.54938965f, 13.26298828f, 0.99899554f, 0.04480980f, 481.61865234f, 2.68564243f, 0.00334821f];
                }
                if (angle < 35) {
                    return [0.40112358f, -0.91602395f, 0.83027344f, 12.87578125f, 0.99754166f, 0.07007598f, 477.71484375f, 2.72884956f, 0.00819448f];
                }
                return [0.33876679f, -0.94087038f, 1.26672363f, 12.27412109f, 0.99361109f, 0.11285834f, 471.64892578f, 2.79598678f, 0.02129637f];
            }
            if (angle < 38) {
                if (angle < 37) {
                    return [0.25565668f, -0.96676764f, 1.83281250f, 11.49375000f, 0.98449773f, 0.17539730f, 463.78125000f, 2.88306576f, 0.05167422f];
                }
                return [0.15486867f, -0.98793507f, 2.50261230f, 10.57041016f, 0.96539596f, 0.26078849f, 454.47216797f, 2.98609813f, 0.11534679f];
            }
            if (angle < 39) {
                return [0.04048602f, -0.99918010f, 3.25019531f, 9.53984375f, 0.92842464f, 0.37152078f, 444.08203125f, 3.10109556f, 0.23858453f];
            }
            return [-0.08238356f, -0.99660070f, 4.04963379f, 8.43779297f, 0.86246453f, 0.50611751f, 432.97119141f, 3.22406969f, 0.45845156f];
        }
        if (angle < 44) {
            if (angle < 42) {
                if (angle < 41) {
                    return [-0.20791169f, -0.97814760f, 4.87500000f, 7.30000000f, 0.75655149f, 0.65393413f, 421.50000000f, 3.35103216f, 0.81149504f];
                }
                return [-0.33009290f, -0.94394845f, 5.70036621f, 6.16220703f, 0.60920411f, 0.79301347f, 410.02880859f, 3.47799464f, 1.00000000f];
            }
            if (angle < 43) {
                return [-0.44338899f, -0.89632930f, 6.49980469f, 5.06015625f, 0.43698956f, 0.89946658f, 398.91796875f, 3.60096877f, 1.00000000f];
            }
            return [-0.54330896f, -0.83953283f, 7.24738770f, 4.02958984f, 0.26796212f, 0.96342945f, 388.52783203f, 3.71596619f, 1.00000000f];
        }
        if (angle < 46) {
            if (angle < 45) {
                return [-0.62677382f, -0.77920124f, 7.91718750f, 3.10625000f, 0.12438661f, 0.99223383f, 379.21875000f, 3.81899857f, 1.00000000f];
            }
            return [-0.69216532f, -0.72173899f, 8.48327637f, 2.32587891f, 0.01505089f, 0.99988673f, 371.35107422f, 3.90607755f, 1.00000000f];
        }
        if (angle < 47) {
            return [-0.73902513f, -0.67367786f, 8.91972656f, 1.72421875f, -0.06032480f, 0.99817880f, 365.28515625f, 3.97321477f, 1.00000000f];
        }
        return [-0.76743404f, -0.64112791f, 9.20061035f, 1.33701172f, -0.10465044f, 0.99450907f, 361.38134766f, 4.01642190f, 1.00000000f];
    }
    if (angle < 56) {
        if (angle < 52) {
            if (angle < 50) {
                if (angle < 49) {
                    return [-0.77714596f, -0.62932039f, 9.30000000f, 1.20000000f, -0.11956617f, 0.99282623f, 360.00000000f, 4.03171057f, 1.00000000f];
                }
                return [-0.79280829f, -0.60947110f, 9.32470703f, 1.22919922f, -0.11628177f, 0.99321627f, 360.56152344f, 4.05699569f, 1.00000000f];
            }
            if (angle < 51) {
                return [-0.83429951f, -0.55131146f, 9.39453125f, 1.31171875f, -0.10707320f, 0.99425114f, 362.14843750f, 4.12845363f, 1.00000000f];
            }
            return [-0.89025085f, -0.45547056f, 9.50302734f, 1.43994141f, -0.09298057f, 0.99566792f, 364.61425781f, 4.23948827f, 1.00000000f];
        }
        if (angle < 54) {
            if (angle < 53) {
                return [-0.94640291f, -0.32298845f, 9.64375000f, 1.60625000f, -0.07509520f, 0.99717637f, 367.81250000f, 4.38350350f, 1.00000000f];
            }
            return [-0.98746739f, -0.15782315f, 9.81025391f, 1.80302734f, -0.05450738f, 0.99851337f, 371.59667969f, 4.55390320f, 1.00000000f];
        }
        if (angle < 55) {
            return [-0.99949753f, 0.03169696f, 9.99609375f, 2.02265625f, -0.03226143f, 0.99947946f, 375.82031250f, 4.74409125f, 1.00000000f];
        }
        return [-0.97249512f, 0.23292327f, 10.19482422f, 2.25751953f, -0.00931996f, 0.99995657f, 380.33691406f, 4.94747154f, 1.00000000f];
    }
    if (angle < 60) {
        if (angle < 58) {
            if (angle < 57) {
                return [-0.90258528f, 0.43051110f, 10.40000000f, 2.50000000f, 0.01346032f, 0.99990941f, 385.00000000f, 5.15744794f, 1.00000000f];
            }
            return [-0.79302639f, 0.60918729f, 10.60517578f, 2.74248047f, 0.03533985f, 0.99937535f, 389.66308594f, 5.36742434f, 1.00000000f];
        }
        if (angle < 59) {
            return [-0.65363734f, 0.75680792f, 10.80390625f, 2.97734375f, 0.05569475f, 0.99844784f, 394.17968750f, 5.57080463f, 1.00000000f];
        }
        return [-0.49878175f, 0.86672762f, 10.98974609f, 3.19697266f, 0.07400454f, 0.99725790f, 398.40332031f, 5.76099268f, 1.00000000f];
    }
    if (angle < 62) {
        if (angle < 61) {
            return [-0.34458148f, 0.93875641f, 11.15625000f, 3.39375000f, 0.08983141f, 0.99595699f, 402.18750000f, 5.93139238f, 1.00000000f];
        }
        return [-0.20628591f, 0.97849176f, 11.29697266f, 3.56005859f, 0.10279366f, 0.99470270f, 405.38574219f, 6.07540761f, 1.00000000f];
    }
    if (angle < 63) {
        return [-0.09659222f, 0.99532404f, 11.40546875f, 3.68828125f, 0.11253492f, 0.99364777f, 407.85156250f, 6.18644225f, 1.00000000f];
    }
    return [-0.02528242f, 0.99968035f, 11.47529297f, 3.77080078f, 0.11869006f, 0.99293135f, 409.43847656f, 6.25790019f, 1.00000000f];
}

(:extendedCode)
function curves(key as Number) as Array<Number> {
    if (key < 90) {
        if (key < 45) {
            if (key < 22) {
                if (key < 11) {
                    if (key < 5) {
                        if (key < 2) {
                            if (key < 1) {
                                return [119551,76059,94419,130815,121558,85267,125642,126680,123636,71525,121603,99009,66410,117506,102086,78609,108209,65396,68930,91968,128250,75588,66303,70393,99630,88887,79658,127207,63852,112894,62215,84787,108213,126667,63327,64360,68973,65898,121062,128197,65899,63231,115983,69360,75533,99071,118968,118002,122608,66870,112379,66340,94415,125653,120582,102593,118463,112913,81727,85753,122627,68868,118451,66816,120522,79604,89841,60672,64266,70913,84794,105216,102645,93963,66299,120576,66304,103707,92470,109327,107297,94956,71928,122016,127190,95968,121057,98520,100602,60159,70904,75008,122109,62210,75102,76123,92871,81735,121090,68358,83754,100607,123616,86832,90881,112910,71430,84804,93435,65796,68864,75045,8630014,32370894,33016577,33024725,32108752,32082175,26334466,8637694,651519,31820537,32764132];
                            }
                            return [119551,90341,72024,130815,100550,95443,98589,106739,118000,123633,123629,67430,121081,119015,72941,87790,68408,125179,103196,125183,125687,110779,66307,67335,123649,117461,101567,114911,119459,112383,66310,111310,70397,100143,112408,118021,125180,120576,108211,98614,120981,63230,124158,61695,82670,99072,82713,111383,114916,95029,110335,85305,69967,104182,124159,70907,85736,122087,114443,82680,124667,71428,79599,67340,93444,73977,82703,61183,69975,71930,114921,105726,97511,100100,64272,121076,66822,118024,120578,117508,124669,85217,68453,73469,106246,80128,105724,78660,98047,60159,67327,75520,121066,63745,123648,123086,64260,118534,122595,71927,105755,100607,107724,111784,91901,120479,74993,120060,91386,68346,69371,94461,8629503,32345883,33017574,33003255,32084758,32082176,26335993,8637182,651520,31817471,32750305];
                        }
                        if (key < 3) {
                            return [119551,77038,117415,130815,71411,72966,113939,100609,110320,116494,114345,120051,118012,106735,63744,79081,97479,123134,118023,125183,121591,76108,68357,71450,124663,96032,68941,98560,72542,112383,69950,86243,69376,124662,125183,120996,123592,121088,69369,126718,66809,62723,123627,61695,73982,99586,96047,123648,101086,122532,110333,114881,110863,99602,124158,68853,73964,109749,120580,79121,122608,73972,71437,74048,95995,70941,90874,61183,114959,69377,103659,105214,85277,102653,72944,115376,70408,122615,122115,119971,123641,69984,120486,72444,109856,80638,104186,113929,98048,60159,67340,76031,110313,64882,124161,98094,66824,122116,108323,67838,119968,100607,81647,67402,90879,71419,67889,118516,88829,65791,67359,93395,8629505,32360211,33004785,32999187,32096505,32082687,26332927,8636677,652030,31817471,32734976];
                        }
                        if (key < 4) {
                            return [119551,68437,72485,130815,65280,76635,124117,101679,102649,124121,70387,113841,116383,98559,64256,67842,68892,122624,122013,125173,117485,115425,71424,85214,120500,112883,108826,99069,121096,112383,102140,72022,69886,120025,125182,74485,95427,121597,66302,126191,63831,64827,113308,61703,73470,101120,120576,124145,84208,76083,109307,83201,119037,109321,123534,63745,64255,71923,123137,88321,114838,68391,78675,107247,93943,86265,88377,61184,123137,70399,93435,104702,100639,101627,65396,75087,74998,118447,124054,73021,120467,119456,75006,70913,126670,80114,101632,119031,98578,60160,73966,76032,99056,123649,125181,122056,71417,124636,126721,67344,71454,100606,73490,105757,90880,69442,93500,112804,87809,65797,83729,70900,8630528,32370391,32997631,33009414,32093433,32082687,26332934,8639739,651519,31817490,32735486];
                        }
                        return [119551,112304,91855,130815,65793,123631,102654,126208,99575,104623,64258,73982,67353,98559,64768,69368,83741,123115,71956,119950,108281,100047,71942,68380,82138,106696,122569,98047,125631,112383,100549,116413,69380,100608,124547,69429,64875,120460,65790,117991,108816,95533,62720,65889,72957,101628,121068,116985,76534,102599,107266,84201,117941,114452,65790,64767,64259,65793,124158,89330,61185,88875,121501,99015,89854,83274,117983,61698,124080,70409,91379,104189,116885,99582,125110,115976,70460,77555,70483,104729,65276,70904,74571,71944,101673,73555,102141,114867,108315,60674,65294,76542,91365,124635,124046,93895,68349,106710,127741,76079,87360,100095,83267,121019,91390,103669,124565,66367,88830,68883,92874,65278,8631038,32349964,32997631,33013010,32090362,32082686,26336511,8637691,651519,31827229,32734975];
                    }
                    if (key < 8) {
                        if (key < 6) {
                            return [119551,72021,67331,130815,66815,115443,102158,126709,95480,63743,65794,73472,80682,98558,65277,65796,99085,112797,82719,62212,105192,75495,75596,83252,63232,78594,94926,98067,92868,112383,70891,82706,71931,101118,61294,96984,119950,61808,65285,105719,117397,118930,63230,115862,71935,100093,111291,113926,71935,73993,108798,72953,80111,125182,65276,64769,66301,66815,123559,82680,62206,111287,71476,70399,89344,121587,101632,63227,83675,75521,85244,103167,62750,99072,87835,120567,101645,71427,113417,118013,63742,67328,113361,76570,123088,116482,101118,76115,122621,62212,72954,76031,78055,106153,66300,65276,67340,85834,126688,100606,120572,100095,118019,86238,90878,98597,70390,99081,88319,79077,65804,64782,8630527,32356583,32997630,33022719,32087808,32082175,26336509,8635643,651520,31842555,32734995];
                        }
                        if (key < 7) {
                            return [119551,115913,69474,130815,66816,109233,109857,121556,91901,63743,67326,74069,102590,98049,64254,68377,106255,62723,99059,64765,93432,63233,114955,110270,63742,80120,69962,108323,62721,112383,60673,92362,69920,100607,118020,77130,62212,119543,68349,101628,63234,63233,62719,62229,71938,99078,76630,117490,71933,79102,108286,69986,71972,124674,63742,65789,65279,66815,78558,79167,61694,74536,98504,70429,89855,115400,102129,61183,65281,76553,83707,103168,78564,99579,102077,116417,108829,73527,118515,116905,63233,67842,89845,90351,99123,117949,100606,119042,121594,64780,70396,76032,65777,62209,64765,63744,74073,124161,110858,100122,118954,100095,119996,69409,90369,117965,65795,104143,88319,65793,72540,72464,8630531,32344352,32997122,33022722,32088308,32082178,26335485,8633598,652031,31840509,32745252];
                        }
                        return [119551,88278,120066,130815,67326,69370,127225,99581,90880,63745,66815,118013,69444,99105,63749,81730,114399,64764,92960,63744,89839,64255,121086,77062,63234,76547,108218,126720,63742,112383,61694,65301,86847,100605,120474,115379,64763,115423,67324,100134,64764,64252,62721,73565,73503,102661,121085,110842,70915,78566,107775,120498,90886,126174,63229,64774,65280,66815,61697,111871,61184,95475,70392,85820,89854,87276,94947,61183,66303,81666,81663,103679,64877,97531,68338,84760,124133,102169,112295,72969,64254,69375,84707,82157,125700,84187,100095,120574,119010,71444,68955,76541,58618,63230,63743,64253,120007,125183,116492,113871,75516,100095,85770,86744,91392,92371,67833,79626,88324,66816,120070,81224,8632576,32361235,32998687,33024227,32082686,32083713,26334463,8633085,652031,31839455,32764160];
                    }
                    if (key < 9) {
                        return [119551,67426,121574,130815,66813,66816,124113,98559,91392,64765,66814,116961,104631,116500,66902,115930,97989,63234,109771,64253,81648,64254,120477,80719,64763,78592,72957,127201,63233,112383,61184,76627,119516,99583,68904,76526,62722,99025,65829,120067,63232,62723,63739,121520,89847,105722,120056,108285,72954,65791,107776,81123,94496,109289,62228,68343,65791,66817,62720,111815,61694,89381,66919,116906,89343,77550,80638,61185,66300,83266,81664,103679,121079,95488,61696,97574,110770,115463,67323,78148,63743,69374,70416,72956,128247,65857,100096,120004,104185,82190,115909,75521,56062,62720,63746,63232,91350,125182,123117,89334,74027,100096,91448,66913,91903,69978,64782,85228,90880,67338,123556,118453,8633088,32371440,33015060,33009895,32082175,32084734,26334465,8632059,652031,31823099,32764637];
                    }
                    if (key < 10) {
                        return [119551,118015,108722,130815,65790,67327,100602,98559,91902,63745,66305,101578,67906,127230,111327,97065,68361,64763,83267,63292,73982,63743,70396,121507,62820,79097,72009,111886,64251,112383,61696,119549,101623,99583,89811,67832,64253,75507,85298,122118,63744,64765,61771,81127,85737,103164,116399,107266,70406,65822,108288,66823,111344,98047,73057,64278,65791,67837,63233,83191,61193,108774,120061,73485,89342,68869,80127,62210,64771,117492,82178,103679,116883,96000,62208,117507,71416,119437,65310,113352,63744,68862,79084,71423,124111,99545,100607,89876,101126,89876,86315,76543,55551,63231,65276,63744,70409,124590,113915,84725,96479,100611,120578,116932,91905,116481,72434,75513,91394,72984,77037,80670,8633603,32363750,33025790,32997630,32082177,32084223,26335488,8630016,652030,31821062,32747276];
                    }
                    return [119551,118006,69388,130815,65291,67325,98047,98559,91390,64768,67432,74482,102178,126713,95034,118432,73459,62827,117925,94521,73468,63742,68893,74488,114397,76029,109742,119520,62307,112384,62204,118451,97521,99583,67415,64269,63267,69398,111377,125663,64275,63741,100648,68900,74489,101633,75586,108804,73978,81634,108797,70979,103618,98048,123136,76120,65788,66815,64252,79146,66294,95949,118983,80639,88834,71927,80128,63747,66825,111808,83709,103681,61816,96505,62720,119479,67870,61298,81157,85307,64318,68351,69370,71428,99580,80197,100607,100647,104720,100604,108815,76548,55551,63238,63859,64252,75496,83255,111872,79597,80179,102656,122101,86739,92927,117508,65790,72546,92946,85749,67876,96451,8635651,32350959,33025273,32997120,32083200,32084225,26336000,8630528,651519,31824655,32753893];
                }
                if (key < 16) {
                    if (key < 13) {
                        if (key < 12) {
                            return [119551,113317,76027,130815,71520,66304,98048,98558,90880,65387,121090,67846,119980,123608,125074,69887,67327,118029,71929,124157,71923,63230,84237,70918,96963,75009,68448,103713,113430,112895,60790,79614,90328,99583,112361,71452,81748,81229,120525,109289,74588,62790,121561,87785,71427,102696,109837,111354,71422,66814,107778,105716,72542,98559,123648,121557,64256,66887,62835,101116,61696,70472,90330,80634,90365,67838,80638,65858,72031,79613,82688,104708,123650,93439,63230,82678,83692,120066,84242,115884,96565,68350,66813,73985,98048,115898,100607,121084,113431,99097,116912,79119,55551,66920,123139,62730,63742,111896,112388,70494,106683,103165,116907,64354,92936,119959,65278,123113,102661,80631,86800,65826,8637699,32342781,33022170,32997631,32083708,32085266,26336505,8631037,651519,31832856,32740643];
                        }
                        return [119550,67431,73970,130815,121002,66815,98558,98054,91393,120583,122570,71436,77562,103672,69389,69888,67327,125183,68863,123128,65794,62725,91450,74490,66343,76053,118016,121059,125183,112895,121603,79115,70464,99583,101078,86312,125183,121090,94927,98047,122115,99118,102082,76572,73468,123649,116974,108795,70912,66303,109314,100041,121084,98567,124155,100029,64786,103680,122115,99555,62205,107801,71492,78156,89343,67329,80129,100124,121092,78593,83197,107263,125183,93438,62717,78104,73990,121600,93946,73471,124141,67852,65792,75005,98559,80651,100608,119523,125696,112395,76540,87317,55551,120582,125182,68444,63232,124669,114936,118975,71958,102156,74067,114944,97542,66921,64772,111834,105726,76619,95433,83788,8639737,32341759,33003255,32997639,32082175,32094984,26333438,8630014,651519,31845631,32759011];
                    }
                    if (key < 14) {
                        return [119040,120570,67326,130815,77603,66843,98060,101633,92415,124671,95539,78058,75017,100100,76534,70433,67327,125183,68877,119548,67325,65893,121501,71930,86853,87347,118528,106746,125183,112895,123648,85234,103624,99582,80173,107232,125183,122595,70469,98047,124158,123138,70902,91346,71936,124622,108227,106749,71423,66306,110849,72435,119550,102701,122107,66323,74513,104226,124159,85236,61184,121086,106748,117447,89344,68354,81159,114956,123647,79600,82177,107262,125178,92928,61709,90907,77609,122107,91391,73553,114959,74485,66316,73993,98564,86820,101119,105170,126152,118538,74989,98590,55551,124158,124671,115983,63749,123639,111361,86244,83682,108797,116998,115466,101122,121088,67330,92901,105214,115436,67837,123108,8636672,32341762,32999174,33001771,32082173,32099555,26332933,8629503,651519,31845577,32744694];
                    }
                    if (key < 15) {
                        return [119551,118003,66814,130815,95995,81227,104729,102651,92415,124645,122010,67328,80098,102701,71934,87781,67368,125127,76020,117912,66305,118029,71468,69375,122510,113928,118943,104233,125128,112895,124156,78626,75563,99071,103677,91341,125152,108263,106175,98048,123616,124667,66296,68350,72541,99637,77601,105726,71422,67837,111875,66303,118956,126209,119981,76537,83786,122071,124157,79641,61695,120477,105199,88787,89861,69882,85258,121606,123617,71964,83196,106750,122502,93441,68892,105243,99019,119969,91380,115424,123043,69454,72949,79098,101169,105694,101118,82240,98106,124162,65793,114439,55551,123624,124587,124152,66865,119476,112390,72463,68884,107803,120570,121006,102690,121597,68945,79669,104675,105663,66815,109226,8637184,32343326,33002795,33024256,32081151,32085292,26335997,8629504,651519,31818041,32740139];
                    }
                    return [90840,113405,125684,125647,114853,112894,76628,108829,122115,130815,128255,85759,63351,65387,71422,124054,65892,125685,77653,121023,124672,128760,68864,72038,105185,120070,120071,124158,120577,83219,117504,71960,66313,71416,109737,112384,126675,67328,65332,72039,122109,100038,64357,69883,127723,78067,72955,42397,121559,112402,86285,71451,68861,69468,72988,126199,65313,76131,126206,126210,122528,116985,116936,115378,125150,123632,68448,71924,86858,119528,93501,122105,83701,80724,115860,123134,66919,77590,89375,83704,87334,71006,125184,126200,91876,69879,119046,42363,124158,98093,66821,79682,127732,94995,72037,92917,121568,66299,124158,112403,85237,75514,121557,122115,122111,123116,69445,67439,72533,99520,112864,74008,33157876,27506922,3141888,30009598,22536960,33025244,19911420,31976706,32631000,33286863,30400745];
                }
                if (key < 19) {
                    if (key < 17) {
                        return [70976,112383,120047,101121,68959,112379,120070,124158,124039,130815,128250,85742,124672,120580,70903,70416,117514,120564,121603,88286,125187,125184,69436,124650,89802,123641,124159,123644,121538,93501,118015,84769,71450,67940,65834,112903,104229,67855,92462,125183,121084,70956,116483,67844,117487,71930,70908,123150,101163,122115,93394,85766,67876,117004,87844,122068,82757,127162,125690,127736,73980,113867,88793,76021,108280,115903,118013,66312,125183,107688,125183,119026,78642,124120,61204,122623,120030,89408,105755,80125,107261,119453,125702,122593,78054,65796,122580,105724,123646,121563,69881,113869,122122,105218,124153,87868,105729,64263,123586,122626,80206,72959,100084,124133,122114,113379,105147,124671,116465,67349,97046,86787,33152266,27496193,3142398,30009061,22537471,33007351,19909884,31978226,32611095,33262337,30389502];
                    }
                    if (key < 18) {
                        return [104150,112383,111848,102152,118019,110333,123642,123643,62834,130815,125690,77042,125180,123126,66898,79188,123058,114926,123649,71409,127231,125688,100562,113806,62813,120554,124130,122111,90376,125180,118016,102061,85208,119509,87771,117008,123648,76034,116408,125183,119449,93903,118524,70413,109297,69390,69385,130812,123650,124054,70404,89383,86794,123648,106762,100141,118501,91929,123130,124110,72458,87263,69405,70907,104704,83176,116970,70930,125183,63230,125183,112309,104697,104228,72028,122530,103096,122615,119980,79106,106235,69367,129277,107247,65280,68370,100544,104070,123020,103133,66816,88307,127731,106747,121084,118968,106741,68342,92393,124148,120575,72960,94460,110763,123644,99051,70469,124671,109244,78596,108807,88848,33157876,27497223,3141888,29995754,22537473,33003264,19908349,31971542,32623355,33263368,30389017];
                    }
                    return [83206,112383,100066,106772,120068,109308,121082,121487,121602,130815,123127,70505,123573,118425,109251,122619,83678,106214,124666,64256,127231,122099,77602,56089,110860,109726,109230,122114,95022,123637,118528,60286,65279,98018,69391,125693,124115,77659,80153,125076,67421,69417,116890,77553,102165,77041,74477,129125,125177,70479,72987,109852,92388,124127,112301,123654,105149,105220,120568,99118,78067,70898,84705,68856,105257,71424,106199,80687,125101,62719,125122,74529,101562,123071,119535,75073,66816,118444,77570,80649,104173,65280,128250,99070,65792,78128,68342,42412,64368,85723,67332,82158,121554,104693,119441,82733,101631,63745,81227,118428,120559,73475,92920,67830,122025,88814,106271,124629,75023,81135,112869,97484,33152209,27501321,3142399,29985025,22538497,33003819,19907325,31950639,32621288,33267990,30402303];
                }
                if (key < 20) {
                    return [86743,112383,85214,117511,122567,107770,118428,64271,123134,130815,119028,124643,85750,66345,78574,120503,66888,93430,121999,64767,127227,115952,95434,69434,117484,60219,67942,123648,119032,118514,119039,125142,65280,83245,77560,124653,101632,124586,93393,70477,115464,90893,65311,70409,113429,69887,65292,50445,122122,111372,87283,124626,78566,107707,70443,127230,71437,107756,116952,123144,71936,64256,69468,65278,126717,71929,85728,105240,83236,62719,93936,91929,66302,90321,111285,108821,67392,76107,79181,85755,94956,65813,125692,98559,66304,103121,63746,130745,122103,67434,69884,73468,98615,99578,63303,106223,101628,64771,120058,67831,112298,75540,89340,63232,78100,80118,122568,103118,83188,73044,99542,71420,33128759,27506440,3142400,29986058,22539518,33026301,19906299,31975173,32609531,33279749,30402308];
                }
                if (key < 21) {
                    return [66307,112383,68337,121606,93945,105215,67901,72432,122601,130815,113384,110351,81230,87845,69922,83704,104159,88832,64765,64769,125167,108270,68374,99505,107686,90869,120575,124160,115443,111859,119038,104152,65786,106731,74001,115440,102144,81150,69879,110349,120058,98062,81702,75611,124672,69882,71938,57569,127723,118017,81232,101561,65796,73054,92981,126721,78588,97968,96985,127743,72456,64769,116996,64766,125688,68856,69875,117994,102175,62745,86342,105171,65804,66809,73440,120058,100538,114956,119042,83703,85246,77054,124150,98579,66814,79597,65278,94918,118014,122091,68354,71933,127233,97025,100097,98027,100094,66809,117507,63741,68963,86308,87807,63751,88899,75517,94407,78156,77559,116485,78607,69879,33157377,27511045,3142911,29991688,22538997,33025269,19904252,31978240,32607488,33282822,30404855];
                }
                return [68454,112383,61176,125185,90941,105217,99614,64772,111278,130815,101604,118428,121579,107230,87839,80198,87856,89341,63741,65790,116991,99561,80211,59663,62310,85721,120544,124671,109234,105717,118526,84273,63232,96484,83268,107769,102665,80614,65894,117485,117407,105762,101565,122534,125185,67347,73465,42283,117473,118937,122600,65792,68458,121602,120543,127708,77135,57595,77564,127741,77053,65791,119476,64256,122068,65279,63750,107234,118526,76082,122615,82667,72495,63743,57596,117450,65302,121602,120478,79618,84738,76520,119534,108820,66302,70432,64767,65895,117400,111849,69915,70925,128255,98047,101064,87802,99583,63743,119448,62719,120056,105234,87807,67848,123625,74495,65790,117510,73468,119503,86820,65799,33158399,27514110,3142912,29996304,22533884,33020117,19902723,31978747,32608005,33286400,30400732];
            }
            if (key < 33) {
                if (key < 27) {
                    if (key < 24) {
                        if (key < 23) {
                            return [121090,112382,57598,126164,122619,106238,115453,67323,69986,130815,87778,67834,111314,90388,104127,116482,112834,88318,62720,65279,116992,88294,123023,67809,114952,66303,104728,124671,69972,100594,118014,109827,63748,82666,118517,104727,107768,67838,118439,108225,68415,123537,67913,77059,126198,77604,70503,64723,102185,66836,110773,66301,123120,123136,104138,109824,117993,55552,76028,126665,76021,65791,81117,64767,100093,65278,67315,92377,117909,102070,118436,72449,97071,63742,56062,90327,77028,123117,70904,81162,86269,64793,110829,119565,65803,87353,64767,119047,64843,100548,84228,78060,128222,98045,72996,85237,99582,63745,66902,62723,116485,114916,87806,72435,112336,74494,65280,120995,71932,94973,105749,69876,33158365,27513585,3143423,30005004,22532352,32998653,19904764,31976655,32611067,33286869,30382872];
                        }
                        return [122598,111871,57087,104180,120577,105726,114444,65282,120571,130815,72968,65280,88274,101068,71412,117979,81642,87808,63233,65280,117505,75501,65786,52480,119534,66292,117513,124665,113420,93937,117503,111869,66315,71927,113324,116915,104182,67322,73453,76520,101156,67325,105653,79145,121601,96542,123581,42339,123650,77650,73037,65279,115360,123646,77120,110362,106703,56062,74496,99126,70911,65791,63807,64767,99071,64767,61184,72950,63742,64834,71917,73499,121565,63231,55552,69984,63231,113838,67386,86807,85248,78053,101612,126711,71988,116904,64767,123120,103714,70395,86832,68375,111365,97022,91855,80126,99071,64772,111369,64766,119476,101100,87296,66313,88307,73983,65791,73965,70399,93936,116994,64258,33140998,27506422,3143423,30011642,22532862,32997631,19903229,31952177,32609018,33265395,30395660];
                    }
                    if (key < 25) {
                        return [109739,111871,57088,98561,121492,105215,121082,66822,118514,130815,77563,65793,65293,75078,65791,99522,70903,88318,64258,65856,118522,66284,63329,52999,110752,60670,122529,121604,120005,86774,117505,110839,72545,67835,70909,78150,99582,64770,64271,64766,119964,66303,67916,100563,122600,112318,89906,93437,125188,119983,112904,65283,66814,123031,110344,124165,82147,55551,75006,127228,70913,65790,96466,64768,99070,64767,61693,68350,63245,99042,62770,87842,104225,63233,56061,119528,63232,72545,97481,99072,85760,64825,91880,122627,99057,72440,64765,115375,121561,68396,111884,80717,114452,96514,67337,79615,99072,67339,116476,64335,81193,91375,87807,71432,82229,73984,65790,64772,70413,86248,118452,65795,33144596,27501832,3143423,30009080,22532352,32997631,19902207,31977723,32606462,33259264,30402309];
                    }
                    if (key < 26) {
                        return [66818,111872,57598,99583,66918,105215,118426,70472,111775,130815,75513,66813,72548,111280,65780,68451,66812,87807,65899,99111,115958,56562,113311,57084,62305,60164,74520,124153,90328,82165,118528,106744,122542,65787,69879,114450,99068,66301,72540,64352,69427,66304,107291,78059,110874,79079,115967,92399,127734,79180,117500,67326,66373,69968,114891,127226,67836,55551,74495,125684,71936,65277,73560,65279,98559,64768,60671,67837,70407,84282,88817,105677,121495,64255,55038,107756,63764,122622,69991,99554,86268,94441,80102,124642,91966,68920,63750,74438,102128,91347,118447,120575,125180,98043,72542,79615,99582,73486,114859,105226,102690,83192,87808,76112,109739,74494,65279,67363,77557,74485,80189,67829,33155323,27506447,3143423,30005490,22532854,32997631,19902205,31975672,32605951,33259775,30405368];
                    }
                    return [68360,112383,57086,99584,119549,105214,66903,107799,62822,130815,72446,65791,124160,70901,60160,119553,65279,87806,121092,119518,111360,49912,64253,55542,112392,62718,87357,121091,70470,77058,119038,103156,81154,63740,65791,124159,97537,65278,120019,113938,95944,66815,121490,67857,124646,66819,115877,84209,123095,118429,115888,66920,102105,111385,88327,124625,66345,55551,74494,120023,72447,64260,118972,65285,98558,65279,60670,66817,74499,114403,81745,80126,68343,64287,54529,97996,74556,122110,123051,84742,84735,83190,67305,109827,124070,98008,67425,45307,94420,68858,77554,120475,123623,95996,121074,79613,99072,81157,71957,110796,120569,79664,88318,117501,66910,73982,65278,85807,72444,69370,111890,62719,33153257,27514632,3143423,29998835,22528258,32997630,19901182,31972053,32605951,33259775,30401748];
                }
                if (key < 30) {
                    if (key < 28) {
                        return [72945,112383,56575,100110,118525,104704,111892,120051,115458,130815,71934,65790,124665,65789,60670,120523,65302,87295,123647,102587,111864,46335,63231,50949,116913,62204,119045,123137,106724,78592,118524,97527,82747,62209,65791,124125,98559,64766,97476,123646,67842,66814,65818,77043,111874,68864,69897,77039,102704,68367,75598,120581,82652,124670,92448,101166,87843,55552,73984,99614,72446,66846,84765,68356,98053,65279,60159,67836,76535,100093,123571,79696,64261,80709,55550,71935,105761,121562,80157,88330,84734,78664,56049,111854,78585,78153,117460,43265,72444,66303,70919,69438,111338,94464,114380,78591,99583,84279,83233,84713,117475,104663,87807,116438,115463,73473,64781,110360,70911,66817,121594,62722,33141993,27519203,3143423,29992700,22529788,32997125,19900672,31950627,32605951,33259793,30379822];
                    }
                    if (key < 29) {
                        return [65788,112382,56575,107802,117412,105215,122623,113929,116904,130815,71422,65306,121500,64780,60163,93893,77106,87295,123638,67882,108286,46335,63231,54015,77040,60674,122112,124158,92953,79102,116995,93429,113327,63237,65791,106690,98557,64274,67321,123102,69371,66304,79585,70903,113436,69369,74988,68850,127737,76625,115975,123647,64767,124151,109335,125182,106165,56063,74495,115438,71941,82737,100071,70914,101118,65278,60160,66308,72494,99116,84697,121076,67323,116491,55039,72023,123110,102610,95436,93986,84224,115874,48888,103189,75510,115886,95528,44312,71005,66301,74989,101670,100618,94975,88280,78591,99583,112895,100582,73501,103109,84205,87808,95537,119560,74494,71972,123134,70913,67847,119029,64358,33130762,27504906,3143423,29991191,22528252,33000189,19901187,31969008,32605951,33269019,30403837];
                    }
                    return [64256,111873,56575,121604,70944,105217,122584,118950,72468,130815,70911,79159,70998,71419,62211,64366,103113,87294,118964,89816,107775,46335,63242,54011,69416,62212,122592,123643,106190,78593,119038,88315,72446,66295,65846,75613,97537,74004,64256,106157,67335,66883,64255,66824,128255,66383,65283,62171,124644,118421,120065,123622,64766,119960,121598,124639,68345,56063,74494,106779,75002,108303,87775,72537,100605,64767,60671,68861,96557,122055,65280,115462,65277,122613,55038,116998,110281,79695,69407,111836,84734,68344,45311,114454,70916,74485,116439,57135,119017,65281,65809,121596,106282,94977,68436,78592,99583,112856,87846,88785,73537,75053,88319,120988,124157,73982,90939,122528,71934,71927,113844,116996,33136426,27510549,3143423,30003470,22526718,32999166,19903232,31961364,32605954,33283330,30402785];
                }
                if (key < 31) {
                    return [105238,68893,69909,108831,69468,86279,124552,95488,78602,64873,77549,121605,121604,45824,67347,68867,125691,127728,117500,123613,71436,123647,73452,120576,100095,121595,123134,123647,69438,122626,120498,113317,97499,68861,119472,72990,103608,105156,111874,61286,112918,87361,102656,73536,121521,114927,75523,76023,128766,117410,87879,71008,71424,122070,67435,91876,127218,121510,100108,78601,118007,93997,65311,117501,76543,72440,127737,72030,118026,84732,122090,65284,115389,115981,117507,66316,111892,120051,121598,125677,71938,121600,126210,74587,127717,103159,91433,122107,89317,105206,121088,61182,98098,100644,68454,67853,123613,111384,118453,57600,125658,66371,71506,118507,74492,80212,120587,72020,100061,99527,97070,122507,32764639,32750335,32892135,32763122,32886520,32885521,32740602,32759525,32762594,32744203,32892134];
                }
                if (key < 32) {
                    return [116947,84196,81182,125179,117006,90378,63860,95996,84293,119049,68370,124670,124152,46335,77648,70919,123604,120031,115982,106272,78068,123646,63750,121091,100096,119449,122565,123650,101668,124143,81178,67426,79127,67849,79084,88808,67355,75063,113405,113937,124671,121089,103160,106721,81644,106758,77561,71931,128253,69985,124671,120579,71967,101119,122626,78160,120539,76083,106772,83788,113938,117508,81652,116402,76532,68875,124662,120557,123645,83186,111285,67840,81715,123143,119539,72955,122523,113828,121087,116474,73565,122086,127695,121600,114404,99078,112901,120036,76028,100608,121558,60670,124150,119462,121094,74990,106255,124160,80617,58111,106774,101159,113852,108279,72948,123637,126716,115461,82694,70961,121093,63347,32748266,32750326,32879881,32756455,32882952,32894709,32738047,32746249,32747782,32750342,32879359];
                }
                return [94463,70465,97060,123098,124669,96007,123649,94455,120056,124161,78098,124146,120585,46334,119029,74998,101671,103721,123646,123141,72482,123022,67335,123030,100605,67426,92875,125182,120505,115937,95025,118020,91453,72972,69370,77047,81644,103708,112380,123116,124667,122102,99594,91355,71928,110330,74498,69889,127226,120065,124671,122584,88330,101121,124159,119541,102160,102695,117510,123135,123640,120061,76059,77143,70915,75009,120052,111382,122539,76533,73463,68347,108244,127233,113401,70900,71416,67363,120990,113911,121538,109238,103201,122109,100607,102683,115979,106201,74484,101130,100555,60158,119522,73980,124671,66306,114428,124658,69458,58112,118521,121602,79675,104209,67328,118426,125136,118535,86282,96524,124159,122617,32737538,32745712,32885009,32744199,32887559,32889569,32738057,32751365,32751362,32753910,32879367];
            }
            if (key < 39) {
                if (key < 36) {
                    if (key < 34) {
                        return [94411,104225,115886,104231,123649,100109,124672,90385,116435,125178,87802,117398,125696,45835,113841,70399,122122,125161,123094,126200,90432,65391,71440,69462,99584,118023,66302,124670,84717,100607,120576,120577,123119,79592,66816,72959,71944,118529,110853,113423,122514,117403,105227,72950,68349,107766,76033,70919,124663,121082,124664,102587,93949,102142,124061,114337,110839,123135,121092,123130,119969,118963,90418,122108,72956,76022,114416,123133,79592,71526,69405,66332,86234,128254,110292,65286,67845,85777,71500,109852,90356,72004,120589,121015,100608,116992,122110,86757,68862,106783,74075,59648,104630,72502,124614,67831,112911,117938,111877,58623,115479,123126,110357,113430,67843,66900,101164,122624,91893,103120,124106,119543,32739075,32738046,32894196,32748297,32891620,32874273,32743182,32754417,32752918,32749331,32883469];
                    }
                    if (key < 35) {
                        return [67837,121559,74496,124678,124660,107282,125183,99572,93948,122507,85314,63846,126208,51977,73992,70411,127737,113922,102183,122599,123575,122615,80115,113924,100096,122110,65793,124156,75506,100607,121077,121502,114851,67865,67326,72974,76548,119456,113915,121495,66824,66402,111359,68372,67329,103166,77055,75020,120564,118477,120982,67835,92885,101672,74036,66399,106789,123135,123653,120470,71946,80111,116472,120577,71416,71425,106706,122026,67931,124122,84796,81232,67428,127744,88306,68864,70913,94925,110867,124677,84779,107286,127723,84253,101119,117477,121587,73462,68351,123124,121082,60165,67341,100591,95458,63742,121099,78571,114875,58624,127743,118429,121566,125145,69905,110264,124166,123023,86794,79106,96962,115445,32741131,32737535,32888568,32753425,32877839,32891655,32750842,32747247,32764668,32759556,32890631];
                    }
                    return [66816,101054,75041,128255,118942,116998,125063,93951,92467,63335,119548,116488,126715,57102,78671,76532,124677,115439,122633,110322,86754,118526,73982,116482,100607,121585,66815,122617,68857,100606,115876,72024,67930,81220,66819,80630,79129,70991,111870,68344,71411,117002,111360,79082,68352,102654,77078,81716,114929,92878,67331,65790,71426,122633,101152,115460,126206,123026,126716,66905,77563,71944,112805,121510,67841,72501,83684,78572,114941,105236,115974,122577,119037,128255,81651,69367,71935,69365,121082,127744,107211,119000,117512,99604,101141,104215,115377,68851,68351,117497,118532,63227,74481,92468,80719,63232,127217,68347,80111,59138,127742,68449,104632,105742,79086,74001,127741,65891,92409,80649,65903,110243,32747274,32737534,32884965,32762621,32886032,32895744,32748288,32739076,32763136,32762105,32894711];
                }
                if (key < 37) {
                    return [67327,67936,92423,128219,69377,120587,63855,93950,119034,116496,117953,121055,124675,64797,119554,70923,127714,107279,127744,103695,71937,117913,73530,117916,100609,114341,66819,119550,65794,100098,69477,117509,114446,116395,68859,76037,92468,111861,111362,64852,65281,122615,111859,68367,68861,102143,88850,108801,107748,67906,69370,65284,73048,127729,117978,118019,125700,67418,125143,112909,75582,76531,66818,76092,68871,100131,69874,68856,113871,115884,119470,99110,118017,128253,75516,65284,71934,64255,118490,128249,80629,99023,122094,110342,112412,116492,75508,62714,68371,114446,120984,61184,67324,119508,121602,63745,120031,66301,72006,60675,127180,118530,68345,113436,70410,83171,126720,116996,89346,85803,123135,63266,32752913,32737025,32871701,32761604,32894718,32896242,32748811,32741635,32763601,32759027,32890586];
                }
                if (key < 38) {
                    return [67327,117512,96544,109827,70391,126721,121094,93441,116482,125182,86270,104737,126714,80159,121056,77040,112886,115461,128241,111889,72954,65866,103713,67356,101639,68453,68860,118989,67345,101673,121597,120579,122106,73472,66817,79103,119498,106780,112891,108312,66302,118531,105729,76525,67839,102142,98538,109756,93927,102161,66815,67916,118517,120556,99041,119969,128251,113935,104716,119962,107796,70411,68348,107288,72983,118529,63214,65281,89387,73458,78100,118998,118935,127229,73979,67842,71473,64366,99527,125137,75498,74512,113380,113841,127231,123128,69866,60160,78672,122084,68434,61695,65789,97476,123135,64780,103726,65284,108294,62729,101120,120035,65282,128255,76111,68966,127183,119535,90859,108304,123116,81117,32762107,32738071,32882958,32764135,32894202,32889564,32754935,32743678,32740091,32752889,32871719];
                }
                return [67327,122046,113351,111902,66320,127715,124671,94464,117915,124672,85726,122116,124162,96528,105163,69378,108324,118524,121054,121079,70396,104225,121087,82251,105746,120572,67330,93393,76527,123144,120575,122592,119450,74067,67869,79101,92370,121597,110843,121088,65801,120510,106741,67336,67838,101631,87855,75583,81643,111359,66815,107285,113335,110841,83682,72011,126170,122104,111339,68418,118533,76531,66817,120063,85253,119467,54528,66302,111823,66816,88891,98017,65901,126199,71936,69397,96982,121081,71005,101630,64766,83186,99626,73973,127204,119545,59143,60670,120035,108277,110861,61700,64769,67425,123124,71480,127744,67834,111802,67870,101629,105722,66813,128231,116935,121586,102687,111284,80649,116993,113423,63785,32760047,32750360,32890624,32751854,32891614,32871721,32750835,32743158,32738056,32749804,32892167];
            }
            if (key < 42) {
                if (key < 40) {
                    return [67326,88796,84804,127734,74997,113430,124663,94974,66921,125143,68859,124563,125694,105231,78678,70910,127233,116980,104235,116993,68861,121557,121071,121007,115457,119036,68874,69888,68386,127742,120472,106697,67932,116910,83229,78082,69383,120471,108808,121588,70935,87252,101631,72006,67327,101630,112367,108294,71401,111310,66874,118518,76531,107803,68876,110868,107249,118510,101161,102612,121489,70446,67842,119981,88287,76537,55035,65801,87263,67328,119557,82667,122108,122103,72450,80705,76064,117970,119036,101121,64266,76527,121578,68864,113420,116450,63225,60163,105736,103172,118017,64268,65793,117504,117401,100621,128255,65379,76533,83757,100612,103101,65790,115953,88305,114861,119054,72959,85755,117932,121590,85293,32751884,32763137,32891126,32743159,32874785,32893183,32744698,32738566,32742651,32740137,32896254];
                }
                if (key < 41) {
                    return [66813,70991,120007,123140,69984,125189,120464,94466,121091,104632,66815,69404,125180,113421,123131,70401,128249,111341,126715,118000,67841,100080,112810,80200,116492,117401,74558,70440,86238,127224,67933,79187,115465,75506,98606,79625,73459,67433,113406,115882,83273,65320,101653,108305,67328,101120,104145,111877,60146,86259,97074,113852,70428,122105,75613,121600,100097,109752,122629,80712,65385,94517,69394,78080,71928,73510,52989,70903,71007,67838,122608,72447,120575,117998,73979,114357,92891,94965,117429,102152,69879,68346,110830,69377,120033,101676,60158,62204,110268,105765,118942,70928,66818,118018,65381,107783,128233,116444,71514,107276,103163,69453,65279,108831,81195,73047,126706,72955,83726,75508,116888,108717,32758502,32764154,32886504,32739077,32892160,32893176,32742174,32742144,32740602,32761598,32895727];
                }
                return [65795,111875,91349,125691,119562,128249,63764,95997,123134,68461,66819,84284,123653,120585,121091,71422,125139,102140,124650,110324,68861,92376,69479,117408,123112,65361,106775,91319,69380,123609,115977,122108,120573,68880,122561,84769,67329,121603,112890,72539,121089,86246,112917,117405,67850,101632,80648,114894,53494,80204,123136,79702,85251,119051,123647,122110,101124,73555,125680,117953,119559,122100,79183,78665,68357,93434,51966,66897,120065,67327,114853,72504,120524,109294,71932,76555,74492,89922,79599,106762,65790,65794,102149,70428,104738,124670,59652,60670,76019,125181,69389,79654,68450,119449,117517,111825,116972,98501,118009,113926,101126,109325,65279,125148,103661,118023,120044,71014,91390,69883,64372,66922,32745756,32761564,32874743,32742149,32892652,32889588,32758016,32742653,32738053,32761067,32887524];
            }
            if (key < 43) {
                return [67885,113840,69884,123605,125183,125187,74559,94979,122612,124671,68861,115469,126716,125700,123064,70920,102697,100606,113906,104697,67842,72448,122621,68875,111357,107286,118980,54587,71999,104195,121076,120570,119456,77559,90846,102171,68350,123644,110335,119555,122101,73454,124161,67370,73470,102144,85232,89891,48896,119549,123648,124157,87287,125146,123638,121494,103691,116487,117988,86290,123647,116413,120067,116480,71417,90898,51455,108829,121079,67326,68968,101630,94437,100582,70400,82751,72988,124156,71424,112403,65286,67332,105243,85267,122595,124155,62209,60158,69911,124118,76585,99613,119035,67430,124671,88286,107302,68883,114857,117508,104700,116462,65308,107299,94431,122109,110353,123648,90865,67839,124158,121589,32760545,32743681,32870653,32745232,32882940,32883964,32758521,32741627,32741126,32750838,32873765];
            }
            if (key < 44) {
                return [91439,73472,68348,102174,125182,127219,107279,97022,116894,124671,67847,122627,125179,128257,86841,75605,124161,100105,107264,101628,69388,73048,121598,75085,110340,118962,88886,85238,104713,106237,115365,117914,70970,73462,74004,116465,67842,122059,110345,121594,116997,64764,125127,89400,72973,102656,77563,108311,49406,118520,124156,123134,83171,106268,118961,67937,109857,120511,104231,96050,123639,82674,122112,116918,68351,100557,51454,124160,116990,66839,122625,101099,81231,87784,70911,115381,87791,122627,72009,122631,68861,69900,119541,95496,108289,122078,63231,59648,82165,103205,98017,114955,117006,120066,124664,71410,127228,79140,70914,120067,103163,107704,80195,125690,78068,121054,119532,124159,83730,67839,123647,116467,32745228,32744699,32869629,32753938,32881404,32882428,32755445,32739589,32744696,32746269,32893184];
            }
            return [115977,74018,66811,118034,124612,121068,115360,96512,67430,124582,71925,124647,123134,129280,116485,119543,125146,105256,107810,100095,76076,118506,121007,114848,112917,79651,116920,80604,109748,105256,69422,66395,101139,68859,84715,109246,69423,95439,115446,118956,119971,63233,96568,118513,80180,103174,75550,120572,48894,114848,122526,122554,68861,121100,79133,118022,127233,87772,124657,122066,119462,76014,122599,79596,68454,75022,50944,124656,116440,79154,123647,90848,122110,76017,70916,77557,79595,124581,109848,126716,67837,76528,114415,100051,109345,105257,63221,60159,77062,122633,82748,121092,124624,121596,120977,64768,125682,97986,72529,122106,101118,71478,114952,123145,72451,104130,109836,124142,93422,67838,123640,110243,32751895,32742695,32868623,32763647,32879898,32880912,32750359,32742665,32741114,32761570,32893678];
        }
        if (key < 67) {
            if (key < 56) {
                if (key < 50) {
                    if (key < 47) {
                        if (key < 46) {
                            return [130815,47359,119982,56065,110791,50944,51457,53503,73472,47359,50553,77596,76043,47870,53010,48895,51968,74016,72448,60160,70439,86805,127214,79147,68363,48384,99071,73511,127190,90900,71942,47871,48895,74024,50943,56072,83199,107792,61697,98563,98561,97025,96503,61184,104635,118528,50944,122110,71936,87313,86336,83709,112395,50431,70962,88340,51968,112879,71418,94429,98597,70908,113323,108764,65798,120058,60666,53503,127700,109325,90366,48385,55573,71481,81631,108799,94477,46849,99078,67342,47872,93966,79103,87789,101167,57150,57108,81152,48895,108203,88335,46336,115468,65813,73050,86801,54015,99025,52004,47879,53004,60727,100109,55044,111888,92931,101169,75500,53078,77606,72448,50943,33157331,33156842,32342279,33145103,1552125,33130801,32475393,32735489,32615692,32210687,32866610];
                        }
                        return [130815,47359,78625,57084,82207,51455,52486,53507,73983,47361,112793,92432,82192,47360,62752,48895,52483,90899,72963,60671,90900,98004,118491,101650,74536,48895,99071,93947,106269,101652,75516,47876,48895,95012,50944,60687,83200,116493,62731,100614,99596,98050,92449,61694,69959,119039,51455,121556,72449,96508,119552,82682,118538,50435,97061,99002,52480,104648,68864,77078,118027,69385,70403,90848,69373,117408,58109,53505,105727,116489,89856,49414,66812,101099,65379,108799,101645,47874,102648,75023,48384,101605,79105,78656,125698,89390,67862,81671,48895,65377,96531,46854,122054,77130,119553,96017,54022,75600,70907,51971,59645,89323,107281,57600,120475,94975,126716,65789,97458,97480,72958,50945,33134874,33146081,32346386,33153284,1551104,33156351,32476413,32736521,32622346,32210687,32892676];
                    }
                    if (key < 48) {
                        return [130815,47359,96047,55549,98523,51459,56074,55570,73984,48383,60798,101082,90905,47871,79643,48895,54527,101142,75009,60673,101584,76089,100123,111370,95443,48895,99071,91925,121554,112397,74002,50442,48895,113884,51454,68878,83710,123651,68886,104208,106225,99591,109819,61185,106778,119040,51457,99546,73475,94993,119955,80125,124123,52485,116465,63789,52995,76532,69369,88892,124156,74487,72524,75018,68369,68962,57087,54530,105727,121610,90367,52987,65313,90813,116478,108800,108809,49402,99080,83224,48910,88253,80132,111881,127182,113426,79635,85765,48895,115461,106767,50445,92959,115463,120571,105229,57599,116970,68915,54021,58652,79110,116479,58122,69374,94973,125145,64826,58185,69377,72448,51963,33148634,33130776,32356123,33155790,1551617,33156304,32475399,32741621,32627959,32210688,32895214];
                    }
                    if (key < 49) {
                        return [130815,47360,120576,54526,80104,53513,61680,65318,74495,48388,125700,82124,104212,47872,93970,48895,54527,112880,76042,61694,77510,105640,114419,116966,72969,48900,99072,103093,98600,119557,83753,56046,48895,95979,50945,76515,83200,125697,80679,112866,99077,103687,107739,62205,120577,119551,52480,80713,75527,104220,64792,79103,105747,55563,109232,87250,55037,70925,66316,120046,122583,70418,111877,80723,77559,119552,57088,56062,105749,127231,90367,50938,82669,57090,115953,109311,113927,46847,103672,96020,56593,54638,82694,116997,102185,123141,89875,88840,48895,118531,114951,57618,109290,119460,118495,112398,57593,106158,95506,57069,73449,82740,116485,63733,68932,93956,105758,94998,95911,70443,72959,49919,33129765,33143545,32370375,33130795,1552640,33132330,32479480,32736515,32623857,32211198,32886502];
                    }
                    return [130815,47873,121074,54015,68446,58632,54015,85277,74496,50958,128208,56049,114954,48421,103694,48903,54527,105141,81678,61186,48446,61287,108322,104217,78133,51460,99584,65335,119562,122626,105241,47432,48900,85749,51971,62250,83713,126718,101146,98096,102186,107780,89282,61183,121531,119552,52991,118526,79627,119046,77635,79106,115989,61711,68939,64366,54018,78149,72983,111270,102194,80119,114859,123550,73477,120066,57601,55555,117008,127117,90368,48396,73493,58616,108721,109312,118023,46851,100136,106766,65811,111388,86282,119954,123656,126208,100029,93450,48896,120470,119045,67353,98570,72982,102090,120073,54528,64867,105195,47965,62316,109828,119515,58627,104176,96515,121612,106697,50947,92892,72960,49941,33149195,33140510,32341817,33153288,1553153,33154311,32475934,32738603,32616732,32210713,32873771];
                }
                if (key < 53) {
                    if (key < 51) {
                        return [130815,48905,114338,54028,116989,63237,54053,100644,75008,58656,104121,48896,120581,67869,111347,53006,54536,67437,89327,62725,80719,114388,126200,117504,105681,54009,100096,93994,125188,124159,118537,84762,51457,80608,54021,84259,84739,126201,114910,123143,124161,110341,58107,61184,86739,120063,52993,118014,85775,122520,112268,80638,127233,69886,107790,121083,55555,113926,85219,65882,128255,76044,71948,74015,76525,121553,58633,57592,125697,68851,90879,55129,84738,55037,68962,109823,122115,48908,121089,114443,76048,126086,91916,64356,128255,126702,66301,99091,49420,66913,122114,80671,104200,84798,74985,125179,55039,115971,94932,96029,118023,112277,101040,60743,96552,98550,128255,79078,53131,75092,73471,61212,33155332,33156345,32371455,33157888,1554177,33158399,32491776,32761089,32631552,32224010,32896255];
                    }
                    if (key < 52) {
                        return [130815,54031,66923,60732,115966,66313,73513,119462,75521,75540,68427,49428,123650,83221,105135,60711,59121,123652,81145,65798,121603,92334,122579,117908,82223,50943,100607,115966,127687,124153,123649,98577,52490,64766,57102,102626,86780,123138,98004,127232,125140,113418,56158,61695,64316,120063,54015,117413,93967,69874,53501,80130,128234,69378,115463,118906,57601,117462,70908,112397,128255,82680,78659,90313,67336,98020,63735,54026,126664,62807,90879,101151,86204,54047,119551,109823,124160,55543,122063,120585,84755,64288,98578,115978,128255,117983,65368,109317,56104,117001,123646,97040,108704,116995,63744,123117,55039,118023,72925,111373,121972,58211,60657,97556,117414,93954,128252,66403,124679,118498,73472,76031,33157830,33153234,32371455,33158370,1555203,33158398,32492254,32762066,32632061,32229639,32896255];
                    }
                    return [130815,62242,122109,91952,115360,71384,95010,73943,76546,86282,107154,60294,125187,94375,64234,81196,51985,126189,78129,69404,123656,51087,100149,63229,106684,50975,100607,115367,99123,121084,124673,107658,58143,64297,64745,87808,85257,124567,76036,127738,103203,119044,104740,61697,95489,120063,54012,71494,102158,63330,52488,81666,117473,70971,119531,51086,58617,96473,69441,119548,128212,79102,113408,62727,71941,84292,59646,59704,98617,107702,90879,117512,52093,70390,119554,109823,124673,51499,97591,125700,94946,81110,108298,121592,128196,101537,110777,112395,77000,122111,123134,105744,60270,119019,64275,113949,55123,122002,55570,118495,51084,109344,53519,108188,71947,95489,126663,117511,128653,103601,73984,76013,33128758,33130294,32371431,33143533,1557253,33157829,32475433,32739112,32631001,32233732,32896210];
                }
                if (key < 54) {
                    return [130815,80159,121086,117001,66924,51473,112868,53503,78086,91926,51566,129175,127231,49534,53581,104083,61180,116889,103674,84250,128230,124675,127743,62225,72457,67321,100612,70455,125700,119540,125694,48004,74532,85720,53513,88262,90376,71411,78565,125131,121611,121601,123650,62722,96543,120064,52501,107800,109834,113932,57085,83197,102194,101640,109228,124162,55548,77139,103171,117913,106242,78619,113836,66923,74990,119552,59134,88802,128255,70476,90880,122117,116489,65790,120984,109825,125694,74018,126209,128257,80068,60147,113919,118022,98098,53519,75108,118538,49010,122101,122619,114443,116991,108724,74518,129268,97969,66403,65401,102051,123139,126175,61738,57610,78155,96515,98106,121505,70361,63849,74495,66892,33156866,33158399,32359142,33134382,1560325,33128246,32496894,32760072,32611622,32236237,32873219];
                }
                if (key < 55) {
                    return [130815,96529,120475,122110,122621,60670,98988,53503,81665,103701,108216,76010,127228,114443,93360,49025,59656,64799,101076,98047,115360,126720,127744,71485,77555,64341,103171,99106,128255,113905,125180,115985,93453,65853,58693,59147,94998,65267,65313,98616,127743,122624,125100,64299,112875,120574,63820,120558,115464,120461,56147,82184,128255,106145,66921,125696,54024,120065,105235,65889,107814,92965,71433,122109,66328,120033,58638,73967,128254,109798,91392,125161,121612,65399,68440,110848,125180,91938,127230,129280,49932,54016,113930,121488,124167,61701,126705,124164,107801,116894,120567,120585,116992,70502,86288,123540,58195,117515,127637,55183,125171,109724,83688,63351,116997,98566,128255,73462,51084,118018,74500,106264,33158399,33158399,32346416,33158399,1563385,33156355,32496381,32764672,32631552,32210741,32875304];
                }
                return [130815,105743,69462,121598,121601,60177,56602,53523,82715,114955,71893,65255,125689,120584,52992,115472,64246,81126,79110,98043,66842,127081,128196,103191,71447,108238,105223,116978,128253,106717,123639,125189,100514,97496,94480,65394,106776,59173,82684,127743,127739,123139,82700,86819,102585,120063,103180,111802,120071,62218,99047,86795,128255,58104,121091,126062,58714,121092,115368,115976,127743,112377,76621,120995,79089,104632,66384,65773,127702,96927,91908,113929,128101,126708,113936,111358,123640,109823,126673,129791,56703,54545,119554,64878,128249,64762,119418,126720,121098,67436,116467,125700,117399,123130,94973,68834,101067,123648,73429,128767,118913,59149,71927,124674,120045,102151,128254,68960,123125,119550,77063,119046,33158392,33158342,32371455,33158399,1560320,33158395,32495320,32765167,32632063,32238339,32896254];
            }
            if (key < 61) {
                if (key < 58) {
                    if (key < 57) {
                        return [130815,113931,113934,121088,122545,69370,70505,63841,97059,121096,50505,53089,122613,125116,53649,124160,59759,68424,82683,96047,80701,50557,98101,115450,83678,83138,109317,110346,127176,89316,119533,128255,53093,77554,103097,124161,119558,78554,81198,127742,125643,125181,89396,105236,66920,120061,109818,76559,124162,67859,86730,92966,128245,54619,123135,52064,105233,123533,70913,120574,127743,109258,116481,73983,71947,68445,107801,56665,106749,47906,94475,119047,49548,120965,122621,110847,120057,109704,103198,129789,121969,63736,121085,121593,125188,62216,51537,127230,126707,123127,110323,128258,64307,120582,94009,54104,74490,124153,52098,128765,54617,66367,67884,126154,110764,106224,127744,118520,117988,118933,81150,122486,33154765,33129262,32371455,33158388,1560828,33156355,32475420,32756959,32632059,32240383,32895744];
                    }
                    return [130815,120073,121587,121586,82697,66921,124541,113814,115467,125700,88303,103070,117494,90810,128239,124664,117004,105730,80711,120539,112281,114929,125700,112885,66828,52110,112389,115892,99114,75512,110303,128101,105251,70950,67308,125179,123139,59720,105234,127229,99123,124157,116420,115972,120576,119039,107291,84755,125696,78110,59643,112874,123087,101681,123115,101603,114444,65390,71947,119962,127732,82231,117409,74002,78145,116481,120981,102574,105771,65809,100624,123105,121603,58679,121585,110850,116982,49042,119054,128763,49549,60235,120057,118518,127732,66811,93494,126718,120438,119038,104174,129789,90877,124048,123642,99599,71973,120978,119042,127708,100621,99075,90831,99003,68457,98577,128201,114858,104083,64873,80665,52595,33129263,33153289,32371445,33152720,1559305,33158369,32490235,32740651,32629980,32240383,32896250];
                }
                if (key < 59) {
                    return [130815,125186,115364,114908,87875,121099,58130,60171,121605,128252,80112,53561,112881,55694,120061,120969,123623,107223,117425,102067,60149,107757,128254,107705,73546,125185,115457,77640,121101,71933,93931,49537,123652,90925,57720,123129,125185,97011,114878,126153,125700,123124,86234,118434,121081,119037,121604,94987,126206,93899,57616,102140,98616,127095,112808,87249,121090,122115,78119,68423,122067,110817,69387,83753,111874,117437,66811,61298,128254,74987,109319,107701,123627,87322,114337,112386,112371,124168,126717,126712,122121,99088,116972,113885,122064,64756,121588,126202,50565,118421,95474,128760,89833,67422,121083,107694,91459,65388,120574,109707,107757,101125,66299,64356,122618,107755,100627,71420,48988,119040,93992,111902,33153799,33158397,32366289,33128759,1564413,33143018,32488177,32763139,32612128,32240327,32893642];
                }
                if (key < 60) {
                    return [130815,126724,68901,97015,122622,127225,67810,66296,124672,126719,72404,83163,105702,128764,118909,60722,111243,86802,77592,63240,55031,98539,127743,71968,111845,126086,116482,114944,128254,70905,83704,115980,126210,114354,119567,120052,126206,90835,81633,98613,128255,117505,67309,70998,117912,118014,124160,101134,125691,67316,66291,100584,127744,57592,68458,63720,122629,124159,98535,105240,99638,95466,75610,105242,113319,83708,64831,119967,127744,64746,113422,69899,113374,101096,66409,113921,106227,128766,125691,123124,127114,107706,107233,96468,98105,59122,115954,123640,119039,64348,88824,125177,78572,115976,118981,66277,126173,121092,119930,50552,98539,104155,64238,115958,120047,97533,110881,69911,96494,119552,114961,127738,33157887,33157376,32342838,33157377,1563397,33132338,32481019,32765183,32628997,32211759,32866616];
                }
                return [97534,130304,124667,112382,121598,122622,83706,124159,121094,62208,93450,94444,124159,120066,121598,68348,124665,78568,127743,125181,70921,92876,121599,77036,91381,125698,68863,117513,127743,119045,106171,124671,69878,124671,122105,127741,124159,61700,128255,80637,124672,100607,124159,110312,64771,98047,124672,127736,124677,121062,61704,60670,68887,123644,116451,121597,107282,123646,118011,65796,68395,122004,67838,116461,122111,125178,99073,78592,121083,123609,126720,120056,128254,122088,114446,125182,70899,74064,127727,121088,124159,128255,79177,124159,101087,127743,68337,104227,124083,127743,120022,118535,65794,66812,119555,93949,122112,123646,62718,125183,123137,71001,57599,128255,66806,124159,121598,120558,99070,60671,121549,122624,32502528,31948543,4715263,30137598,32087793,32895222,33023238,31978745,32474878,32896255,32109823];
            }
            if (key < 64) {
                if (key < 62) {
                    return [97024,130815,122618,111871,121086,122111,81150,124159,124671,62721,99096,84713,124159,121591,121074,66828,121506,66821,127743,124115,76014,66873,121576,67377,86252,127231,68858,122624,127743,122111,71419,124671,65286,124671,119032,126717,124159,64253,128255,79615,125183,100608,124159,98558,66834,98051,125183,124118,127740,108260,66323,60158,81193,122058,102126,120568,117000,123117,115921,68381,90941,67420,67326,107200,122111,122628,100106,79105,118977,104114,127231,116476,127742,110315,122084,124672,64808,115469,119513,121583,124160,128255,116988,124151,84808,127743,61184,122625,85211,127743,99111,122622,67332,65275,121604,92929,122623,123092,62213,125183,124130,117004,57599,128255,62224,124159,121088,111854,98560,60670,95951,123131,32503039,31948545,4715263,30137087,32080638,32890583,33026810,31975669,32474373,32896255,32109823];
                }
                if (key < 63) {
                    return [97535,130815,120067,111871,120575,122109,80641,124160,124671,63756,111874,73460,124157,117501,114387,73470,73991,69881,127742,101556,67330,96554,109798,92969,76624,127232,66304,123130,127743,122085,69368,124671,68878,124667,115448,125680,124160,63233,128255,79615,125183,101119,124160,98049,76522,100106,125183,103160,126161,94446,76517,59647,102677,95027,93433,117000,121576,113834,92445,83759,122618,114924,66815,75058,122104,125170,105736,80133,87255,64847,127231,114932,127231,100067,108313,125183,85786,122625,100091,113405,124670,128254,115429,120038,122115,127743,61788,123650,66814,127743,119558,122044,69894,63243,124158,93952,122622,101049,65278,125183,109256,123557,57599,128255,70942,124159,121600,103160,99071,60162,71430,120992,32503039,31949566,4715263,30137087,32080131,32870137,33024211,31970547,32477446,32896255,32109823];
                }
                return [97533,130815,122098,111871,120575,121086,81666,124671,124672,70438,113397,67902,123108,116413,91876,73004,78166,66813,127225,63300,68950,118539,97002,114447,118026,127743,66813,120562,127743,108817,65799,124672,76526,122514,111865,117980,124653,64315,128250,79616,125183,101118,124661,99076,65852,105736,125183,99581,102647,85724,63229,59647,113936,121603,90365,121496,109838,70445,107766,108315,120021,105223,66816,101141,118527,118426,110323,83216,66810,105759,127232,109289,127229,85741,121603,125182,99600,123646,98070,112393,124158,127744,102120,107265,124086,127743,109259,125183,66302,127736,123134,87876,73458,69378,123645,94461,122108,65310,64823,125154,81181,77658,57599,128252,86832,124158,122111,99582,99070,61699,75000,72480,32503032,31949055,4715263,30137086,32082186,32867071,33001719,31964392,32481018,32896253,32109823];
            }
            if (key < 65) {
                return [96513,130815,115387,111871,120576,120573,83199,124671,125175,90420,108270,100051,109278,82674,78063,96022,122623,65790,124131,98611,113319,124657,86336,122624,123630,127737,65796,113916,127739,118012,69890,125094,67840,66881,108795,100096,115383,95022,125698,80128,125083,100607,119464,101631,97068,110366,125163,98572,98558,67854,62241,59648,122623,123644,89342,68957,117415,94001,103163,122625,98609,109341,67326,112398,118506,66851,104183,91929,64260,122066,127743,98033,126204,76541,123635,124666,108307,123131,109831,117512,123572,128254,90350,108223,86739,127737,82684,125174,65789,124162,122526,123137,66814,70904,122536,93441,120507,81133,93494,110256,96563,124159,57600,126675,111895,123648,122112,99070,98559,63741,71428,89340,32499452,31949055,4715264,30136576,32087819,32867085,32997631,31952634,32478458,32895221,32109814];
            }
            if (key < 66) {
                return [97535,130815,80618,111871,121087,119541,83203,124670,121056,117509,99577,77575,92376,76010,69877,107710,122622,65282,109804,125116,68356,117441,119550,123135,114860,124674,68386,112399,125653,116483,71432,79634,68351,100580,106750,100605,78577,119046,127233,80639,74022,100607,74996,101670,120065,126209,114923,105213,98055,75518,79691,60159,122623,122063,88831,116996,72541,119548,101079,123646,124158,124669,66814,120066,107743,85294,100091,105229,66810,99118,127742,90870,124667,75518,117425,122022,118482,121089,113933,122112,85250,127744,81658,75497,64254,124651,81112,120499,64768,125696,72947,124151,66403,67327,78101,94464,85768,71958,121600,69925,123135,124075,58118,104228,124094,124160,122598,98560,98560,62728,73976,87779,32497916,31949055,4715775,30137087,32093977,32874237,32997639,31950078,32475899,32890120,32105184];
            }
            return [97534,130815,69887,111871,121088,114355,85243,124073,105161,120577,96501,81742,72430,65281,64761,74480,122004,66820,100096,90855,70907,85745,119038,123136,72433,126208,86329,120582,104236,118536,76010,89312,68430,86752,106238,99581,71415,122624,128253,80640,93900,100608,69373,121611,121088,127221,104668,104234,102151,75000,118539,60160,122623,97470,88830,119551,120578,118026,80656,123136,123577,123571,66303,121600,91353,109251,98051,112358,64267,123133,127213,86271,122617,75008,77546,76569,95521,122113,121101,122618,86796,128254,79101,64255,63743,114422,61305,81644,65279,126177,66812,119968,117512,67375,89318,94977,90358,83687,122112,89379,123130,81117,61717,123145,90875,124671,109761,99070,99070,67338,70410,73465,32496359,31949055,4715775,30137087,32107263,32873256,33001736,31949565,32473856,32894720,32089364];
        }
        if (key < 78) {
            if (key < 72) {
                if (key < 69) {
                    if (key < 68) {
                        return [97024,130815,69894,111871,121599,75535,83198,80108,77538,121601,91389,121998,63743,66301,61692,66822,67323,69396,100609,78599,68971,78571,118435,123646,65278,126715,115976,124158,127232,123126,65372,73541,108813,70900,105727,98558,67340,123138,127186,81152,67920,101121,68365,127740,121598,122082,86838,126211,106278,71423,124670,60674,122623,64279,88321,119519,122104,123636,89324,123648,87759,84696,66305,122112,71920,78629,100110,99571,70391,122037,118011,86275,119542,75519,66818,89845,112908,123129,128255,120066,93422,127738,78075,64255,63743,109855,123650,71921,65278,110828,65286,71416,122106,91958,76560,96004,85734,71456,122624,107700,120482,63739,72979,128250,88788,124671,78133,98559,98560,72972,76018,70406,32484081,31949055,4715774,30137087,32107248,32894211,33006371,31948544,32474382,32895214,32100112];
                    }
                    return [97536,130815,73460,111871,121598,83728,82696,70438,62720,122560,90367,64254,63744,65279,60160,70449,65296,80137,101631,82702,124159,68397,71426,123113,64771,124647,120577,123647,127734,118527,112912,109250,115981,65296,105727,98047,73976,124670,104196,81663,109291,102143,75519,126169,121077,107282,114886,128250,126211,71441,124160,62211,122597,76541,89340,103115,118443,117964,79612,124159,63231,64764,67330,122623,64257,98036,107809,93455,66402,84190,115954,88320,114936,75524,68357,84755,119529,120047,128206,121603,84809,125165,76035,64254,63746,126205,125184,64813,64769,101119,68875,67847,119547,120067,85255,98567,72945,88295,123116,69372,72942,61695,83218,125645,66807,124671,105762,98558,99072,79612,69380,73967,32476925,31949056,4715261,30137087,32099562,32896245,33024772,31949054,32482076,32886507,32108792];
                }
                if (key < 70) {
                    return [98049,130815,67833,111871,121086,92367,87296,90361,63257,90424,90366,63859,64254,65342,60670,96032,74042,85262,101624,90332,124159,91870,73003,111888,66831,112367,121554,123647,123096,118520,121600,78171,123132,73979,105727,98046,70468,124152,106742,81665,99076,102147,75588,106779,115941,117007,85817,125674,128253,80718,124667,64268,109245,75500,87807,76521,75497,91862,78075,124157,63231,63234,68867,122611,65277,92383,125185,101629,117002,67319,109284,88824,111372,78077,71414,95011,108222,111890,103216,123647,122624,115955,78077,63754,65277,125164,125695,88293,65793,101118,75043,71936,117483,122111,89318,102656,65792,76034,113427,67854,64272,61695,92877,100105,62794,124670,123638,98047,99583,78115,71934,65794,32475900,31949569,4714239,30137087,32088863,32891121,33027325,31948543,32496897,32876282,32105183];
                }
                if (key < 71) {
                    return [99075,130814,64772,111871,120574,67839,87815,87340,76534,119444,89855,123135,63771,97581,60162,112909,104112,92970,98047,72547,124128,75096,95459,120580,75032,104176,98578,123647,103185,114921,122075,125177,121583,71918,105727,97535,105762,120564,102135,82691,101555,104199,110870,121101,102689,125189,115471,114968,127230,121088,122549,70937,75592,65789,87812,65281,64262,70904,76083,123100,63231,64801,70909,116448,64253,76122,126206,100631,122623,63232,95510,85246,118032,77057,66830,113430,74992,121599,128255,123648,123136,109806,77054,69471,64255,115425,125578,75091,66816,100617,93405,72430,107279,122055,76626,103167,66301,77556,123626,75497,72968,61709,67323,105206,101063,124158,119020,98047,99584,96521,71426,67341,32474376,31950595,4714239,30137087,32105224,32883989,33026302,31948543,32497921,32873717,32088827];
                }
                return [101125,130304,67319,111872,120063,67864,91918,110362,72011,64789,89854,123137,78147,121091,61694,120067,63741,114936,98047,123650,108296,120582,81125,123123,87787,96516,108218,123640,112358,103612,103622,122020,113421,63233,105727,97535,123649,114960,98073,84749,62799,108314,122589,128255,120012,128255,123645,127744,126722,121595,84812,84266,112911,64782,90367,66311,67841,67326,102687,105224,63238,82151,69886,100583,63245,122628,125700,112893,122601,63754,107262,84733,126722,78078,74563,125183,67323,121598,128255,124159,123649,101159,76542,118539,64255,100101,65908,118028,67325,105717,76078,63748,115448,93476,119049,103167,65279,71923,112798,64251,77539,68912,65326,100601,72546,123646,109250,98047,100095,101670,73049,74566,32478967,31952661,4714240,30137087,32109823,32895233,33025794,31948543,32498951,32868623,32086775];
            }
            if (key < 75) {
                if (key < 73) {
                    return [104223,130815,63232,112383,120064,80630,99609,124159,110873,76115,89346,124045,112916,123135,61183,122054,62793,111323,98047,125183,112907,124159,67856,116951,77604,99096,73054,119986,99585,69375,74564,75535,120579,64288,105728,97535,124667,123647,111357,91919,103721,122116,105142,128255,93899,128255,122625,128255,128255,119496,124158,106256,121086,72434,90368,70385,68852,66813,119040,109841,66826,69882,69397,88289,70459,125183,128254,111837,111361,69370,106788,83709,128256,77565,109272,125182,65279,121079,128255,124158,124671,121583,76032,124670,64265,103161,125672,124671,66302,100605,100070,66328,111829,112305,124159,103173,65283,65847,63329,62207,63236,93909,89399,97544,123138,123136,78050,98047,100100,121593,119043,110868,32474881,31963916,4714752,30137087,32109823,32896255,33027327,31948543,32503039,32876801,32082686];
                }
                if (key < 74) {
                    return [120581,130814,63744,112383,120577,76085,112879,124159,124160,119033,90875,65896,123648,123135,61184,92986,100554,92877,98046,125182,118962,124159,76587,96464,96457,111899,121603,80608,100622,69370,109839,83782,122575,81205,106239,97535,122564,123645,110367,100111,125183,124671,67830,128254,67380,128239,123650,128255,128255,91392,123591,114941,120572,65788,90876,63232,63235,65790,119550,119048,72432,67347,80690,72969,101159,125180,127735,94483,112402,66809,125680,82688,128767,76543,89344,124669,65280,116973,128255,123618,124670,113435,76543,124158,69367,100093,113833,124671,65792,99584,87251,79096,90398,72537,124156,106233,67358,94511,113427,62208,65814,72501,117998,102154,124671,123647,63231,98048,102666,118535,121084,121601,32475901,31970563,4715263,30137087,32109815,32896255,33027327,31948543,32503029,32877850,32082181];
                }
                return [123653,130303,64254,112383,121600,103709,104662,124155,124670,115983,88825,119485,124159,123125,61696,123136,73455,67347,97535,124671,79701,124159,99087,72462,68856,126206,123648,64803,108318,66814,118020,120073,98012,108824,106240,97535,92364,122615,126721,108312,125183,124676,63258,127744,94500,120078,125183,128255,128255,91955,94916,113938,118990,64267,89345,63754,65290,65282,119044,123639,64783,77553,106757,78075,121602,123649,123655,104702,122110,63745,117976,83204,128767,76552,89819,123649,65791,107710,128255,108721,124153,127743,76545,123647,65276,99079,69989,124671,66305,100095,64767,75578,106259,118537,122621,103154,83264,119047,123646,62741,77569,100027,109236,107805,124671,123645,63231,98561,108305,122627,119549,122623,32474879,31972619,4715263,30137087,32105735,32896255,33027327,31948543,32497929,32891652,32085267];
            }
            if (key < 76) {
                return [127743,127732,130815,125173,124152,120035,93435,124160,125183,68862,70906,123648,107221,123648,124573,125182,62206,122621,80641,124669,63807,124145,66818,125695,125071,126205,70425,120572,123127,123647,122090,67327,120482,125183,124158,124159,124155,125184,112895,124131,126721,127734,124667,129272,121594,127231,128255,67327,116893,78064,65833,121571,124157,125183,67329,124664,124168,97504,71417,124147,124159,124158,118459,120558,77041,128255,66813,124670,125691,124660,128255,109305,123648,85225,125185,122075,125694,126200,81659,114960,68340,95973,79582,124671,124669,122595,123586,124159,75101,126720,125182,119992,80720,126720,124670,124640,110356,126720,72440,114416,123052,124147,123652,67839,128766,127743,112913,124158,67938,120487,124152,70401,11529468,32370924,31978239,1176831,32633599,32896255,29094142,33289471,28952311,33158399,13886720];
            }
            if (key < 77) {
                return [127743,122096,130815,120071,120501,105713,91388,124670,125183,68349,68349,124153,85719,124158,74487,124669,61706,121583,81672,123648,96560,116924,68350,125695,67838,125185,83774,119039,118934,123647,111335,67382,73036,125183,123646,124159,122115,125695,112894,109757,127738,123125,122512,125682,119037,127232,128254,67321,66820,70499,87360,107203,123113,125183,68348,121011,128763,81653,68365,117998,124157,123645,83675,111845,69880,128255,65803,124159,123635,119026,128254,106236,124155,74042,126207,103607,125180,122610,79625,123646,62723,82768,62723,124671,123545,108265,92368,124159,123125,127224,124664,83710,122074,127232,124142,108672,121094,127231,68852,106739,80636,118017,126207,67842,128255,127742,122099,123642,118537,75584,120567,71428,11527931,32361184,31978239,1176831,32633600,32896253,29093630,33289471,28948219,33158399,13887232];
            }
            return [127741,114415,130815,124158,82654,98556,89859,124160,125183,67330,67326,121078,65279,123632,70494,123628,67390,113386,86244,124160,121604,82766,67842,125686,67323,126207,115979,119040,65271,123647,99051,95537,112325,125183,123130,124159,124149,125695,112382,76005,125165,118003,65824,119002,118010,127744,127743,64264,69475,121602,120581,76541,111828,125183,66837,82177,126711,76629,75525,109291,123090,122518,65273,98542,66306,128255,71939,124155,117495,112370,127742,104702,122052,104222,126206,66815,123649,115947,84754,123040,64765,124145,64764,124670,71465,96959,68432,124159,117962,123647,120990,83195,103145,127744,115362,43944,124668,127230,63230,100612,79080,119040,126206,69368,128250,127231,115865,121074,123647,108830,116472,73978,11525882,32345339,31978239,1176831,32634110,32895209,29093118,33289471,28946172,33158399,13887744];
        }
        if (key < 84) {
            if (key < 81) {
                if (key < 79) {
                    return [126687,106217,130815,123626,65787,97023,91897,124671,125183,68865,66815,116379,65272,115977,119049,113816,99629,102601,72521,124670,124107,123134,69400,121008,65276,126209,122112,119551,61184,123646,88815,121092,82769,125183,120579,124159,118947,125695,111871,62716,115954,111856,82759,100010,115460,128253,127744,68932,120574,123121,123647,75514,89867,125183,78074,83232,122612,120582,78591,99028,100068,68932,62207,89852,67837,128252,74038,122062,113399,105713,127227,104192,91869,120068,125690,66885,124670,105718,94488,74578,63740,116885,63239,124149,92981,64320,109852,124159,90945,123653,71474,81149,91889,128255,67838,130144,123122,126716,62719,103170,67354,119539,125694,65791,125687,127232,63737,114430,123647,124588,112887,71414,11523320,32343294,31978238,1176831,32633588,32883937,29092609,33289467,28944643,33158397,13888257];
                }
                if (key < 80) {
                    return [110316,94955,130815,112814,63746,97023,88833,124655,125183,69889,66815,65378,61713,121060,124159,61235,123135,74986,110290,124144,97572,122612,82222,80612,63744,127230,122623,119553,61694,123131,80633,123647,124672,125183,122619,124160,72001,125695,111871,61185,109303,104178,119505,56571,118016,127218,128255,104226,120021,115882,123628,72963,96000,125183,75509,100122,116976,124152,78622,77039,86268,104180,62213,88318,66823,126721,102186,97001,109300,98551,125177,104702,74546,122625,123139,102690,124157,101116,107259,116993,62210,62720,67400,118988,120583,97585,124668,124148,124669,126714,97586,80127,84721,128255,67328,48884,116380,125175,62719,104715,81201,113336,125180,65793,121586,127744,60671,113860,123647,82258,108791,66830,11519737,32342783,31977726,1176831,32627947,32868605,29093632,33287378,28946690,33157375,13889281];
                }
                return [100607,84706,130815,71414,65278,97023,89860,116375,125182,70908,66815,115979,71003,107228,124159,87772,123017,64258,87262,116413,116484,116906,106266,66810,64255,126720,122622,120575,61185,121089,77565,123647,125175,125181,120550,124671,105706,125695,111871,62218,105218,97522,96048,54515,118531,120589,128253,122111,98604,72440,113869,75006,96558,125183,70401,113860,109291,120485,94507,68859,84693,98602,65282,87807,70938,127733,124154,85759,103666,94462,122099,104192,100651,123572,125184,120578,123134,99583,105221,118008,63745,63229,104706,92889,124668,123032,123128,118486,123555,124118,123646,80129,77564,128254,67840,43263,65891,121092,62719,110861,106696,77052,123644,66818,114927,128255,60674,83683,123647,124672,104694,74539,11516669,32342783,31977216,1176831,32617722,32867584,29094143,33264427,28948230,33157377,13890302];
            }
            if (key < 82) {
                return [100603,69866,130815,66821,64778,97024,92413,63309,124671,69381,66816,122115,118003,89312,124159,69976,62831,65787,70402,82678,119008,73451,120064,64276,64253,127232,122111,120576,62204,122113,76543,123647,120993,124151,107709,124671,94914,125695,111871,67857,106757,90873,121089,48382,120581,127738,127229,122110,121593,68856,88385,74504,120575,125182,71492,83711,99038,74475,117001,66817,63231,120577,66813,87808,84781,122568,121594,85771,97003,93951,115961,104704,123136,85232,125685,122109,122620,99583,108284,114364,64775,62207,106243,73458,123060,70498,119552,97494,76517,103098,123125,81153,76031,127739,68352,43289,116996,123645,62719,118027,78595,75507,122106,68370,106759,128255,62204,69370,123647,125103,100082,97074,11515648,32342783,31977717,1176832,32615156,32868092,29094143,33286916,28951817,33158396,13889787];
            }
            if (key < 83) {
                return [98559,59125,130815,69897,70387,97535,91399,103173,124669,72500,67334,124135,111806,73468,124158,115449,120065,63748,72024,78080,103098,63232,120573,75072,63232,127744,122111,121086,60671,123136,76542,123646,72939,119957,73996,124671,63741,125695,111871,77117,109839,87806,122053,47872,123653,125163,126203,121598,118437,65275,122109,79100,120544,124665,106776,83693,82141,64254,122091,67837,63235,121586,65836,88317,108316,94463,119035,91855,86774,93950,112894,105215,123647,77539,120475,121085,121070,99584,106737,80099,68900,62209,108297,66823,84699,121085,120058,76615,63229,67839,117920,82174,76030,125686,68876,56555,119542,122606,62723,124153,80610,69371,119547,78084,110852,128255,60672,66813,123647,84193,93430,123131,11516163,32342783,31972592,1177343,32609526,32866558,29094143,33289462,28956932,33156835,13887735];
            }
            return [98557,54015,130815,75020,64355,97534,95500,106212,123640,99612,70921,111829,78643,71920,123647,112348,121076,66307,117516,78633,67827,63755,119541,108312,63746,128255,122108,120574,60671,123645,76031,123126,62721,65883,80645,124670,62738,125695,111872,108800,118026,87295,92369,48384,126721,114931,124154,121090,72427,63238,121061,77557,104626,121488,119556,74509,64751,63749,111864,66814,65272,114875,88893,87295,123123,94464,116993,67328,82167,93440,112386,105215,123647,63285,69376,120061,112328,100095,99567,65799,87845,63229,113386,70911,66315,119963,117477,113426,62207,67846,69367,81668,75518,121072,75524,46407,114886,113904,64778,121081,65876,67319,117477,80625,113406,128255,61185,65793,123647,68851,88829,121090,11518211,32342783,31964916,1177343,32604925,32866047,29094144,33284822,28959487,33142521,13883638];
        }
        if (key < 87) {
            if (key < 85) {
                return [97538,54014,130815,81681,115464,97023,102146,92376,119997,114419,76034,90319,105250,64258,123647,94422,115360,68442,124159,100120,61692,69886,114437,121086,65279,128253,120569,120061,60672,122617,76031,118528,63751,112919,83672,124158,72430,125695,112382,109308,123655,87295,68853,48897,127744,108795,121593,122598,62205,66823,107703,72451,65285,64870,122111,81638,56566,66831,108286,66304,61699,80097,120569,87296,116968,94989,118014,67860,78066,93951,113926,105214,123646,90849,69890,119038,84225,100094,91383,69906,107281,62208,102598,70981,72483,68863,104137,123135,62207,71419,65294,84220,75007,113396,78063,83132,85720,106226,70397,118024,109335,63230,104130,73497,112894,128254,62207,66821,123647,62719,87804,122618,11520259,32342783,31959286,1177344,32603903,32866047,29094655,33263885,28959489,33139443,13879031];
            }
            if (key < 86) {
                return [99069,53503,130815,90886,120067,97023,103681,72435,86338,108253,77566,65792,123114,65793,123647,73457,66805,114955,124149,112910,60159,69366,117462,120572,65279,127216,117497,119039,61182,119455,76030,119046,67878,125147,63742,123648,63740,125695,111871,107803,127740,87295,63746,49919,128255,106739,118517,109844,61182,70902,70900,74487,68429,117516,122067,68953,51960,75043,107787,66814,63755,64770,117503,87807,105189,102152,117507,78560,71414,93951,117513,104703,123134,75604,71420,118526,85240,99583,87284,79584,116488,62719,73473,106782,90836,68855,76523,123116,62219,69375,72948,82688,75008,107785,69891,48993,65787,99582,69370,122630,121597,62722,72950,86841,112387,127743,62206,69967,123647,62729,86270,120034,11522305,32342783,31954692,1177856,32603903,32866047,29094653,33271020,28960515,33133312,13874942];
            }
            return [98046,53503,130815,94438,122095,97023,104702,66298,120500,90863,77109,66311,112329,66848,123638,66304,61699,121090,118989,120577,60159,64802,96553,119036,65279,119525,114425,119039,60673,70437,75519,122621,87765,106685,63251,124160,62209,125695,111871,122110,126192,87295,65312,49919,128255,100620,113395,120569,60677,66308,65274,70466,108202,124054,99627,114962,48381,93404,113903,66304,69965,66319,117408,87807,91875,106743,119469,62719,66808,93951,122629,104702,122568,119049,69907,118002,81673,99583,81664,63746,121093,62719,74485,122623,68850,64766,66293,113349,68411,69388,67318,83199,75518,112893,71925,99073,63742,99069,66812,126210,120535,64252,68364,116465,114432,127744,61694,110871,123646,67863,85759,105245,11523326,32342783,31957237,1178367,32603903,32866047,29093629,33261307,28962561,33133840,13874432];
        }
        if (key < 88) {
            return [97536,53502,130815,81640,113911,97023,104194,63741,82145,82666,104738,70384,84698,83769,118992,66824,63744,122618,93494,121597,60172,82651,118025,117445,65277,106266,111372,119039,61695,89809,75519,121595,66318,72940,73465,124670,63282,125690,111871,121588,118522,87295,82149,49919,128249,107268,107237,117486,63751,68860,62718,104736,64767,70393,122046,124672,47358,75578,105662,66813,109842,74474,68882,87806,77644,102651,77569,62724,63229,93951,125695,104192,94402,124158,80114,111303,86782,99583,82177,65329,124147,62718,69367,122596,62242,64264,61188,83669,99032,76046,62723,83199,75007,111875,66820,100087,63230,98045,65300,127743,100075,62720,74988,109261,114937,128255,61185,123136,123129,80093,85758,120576,11522814,32342784,31952124,1178367,32603904,32866047,29092609,33259273,28963577,33142535,13874945];
        }
        if (key < 89) {
            return [98049,52992,130815,69878,109839,97022,105726,62720,66808,71937,122599,62721,65792,113425,94911,71402,64256,120063,121555,120573,66804,64259,123131,87763,64257,120077,118014,119041,61698,66300,75519,119508,74004,63230,70447,124159,89398,123123,111871,115875,115984,87295,68851,49916,125188,109846,93927,108762,67826,67329,62210,121602,64814,67323,88880,125182,46847,105652,72480,65790,119545,63742,78659,87295,116999,100601,78673,65307,62207,93951,125701,104702,63228,123649,73456,82655,86260,99583,83199,90875,117952,62207,65290,108724,80117,68860,63746,62207,79147,83686,64792,83197,75007,113913,69410,96001,62720,97023,76111,127738,89833,63231,65269,83687,111867,128255,62208,123646,120002,62725,85247,121024,11522308,32343294,31950588,1178367,32604415,32866047,29093632,33264400,28960511,33146638,13875972];
        }
        return [99071,53503,130815,65284,118015,96512,105218,63247,63231,72977,110266,63751,66296,122623,62233,60671,64764,120068,99088,119542,61184,66299,121086,65278,65280,127231,117508,120064,63229,64766,75519,97483,84701,62719,95023,124159,117513,116932,111871,68851,124678,87296,62729,48383,127745,121611,81657,89806,61183,68340,63741,123133,88863,65274,113931,124672,46847,67321,89393,65280,116466,63245,113423,87295,121077,97529,120579,79683,62208,93951,128768,104192,61699,124671,65790,66307,80633,99583,83202,88862,85729,62207,70902,70391,74996,67320,65277,62207,101567,70915,77572,82177,75007,110845,87343,97027,63233,97025,116977,125188,78645,63235,60159,71454,109832,128255,62716,123133,88818,65816,85247,88794,11524870,32342785,31949055,1178367,32604417,32866047,29094142,33273115,28960518,33154297,13878533];
    }
    if (key < 135) {
        if (key < 112) {
            if (key < 101) {
                if (key < 95) {
                    if (key < 92) {
                        if (key < 91) {
                            return [130815,124666,120073,66818,120549,55552,76536,122604,73466,68909,60677,74998,123125,123645,74496,123138,56056,91455,124159,124671,105736,121605,123648,128190,119031,91389,64254,95492,120066,67330,99073,123647,123137,58113,120582,127232,59129,123071,65278,124672,124161,120576,117494,127743,122600,122112,124150,100095,101060,70394,111357,128255,50946,125187,128768,123647,80633,123644,124085,114448,73509,63762,122114,59259,124671,122117,126209,90363,73477,67839,88821,123136,71926,121600,71997,113409,114445,64763,69455,124671,59644,109295,90388,122112,101119,79609,124665,123642,80608,101117,122098,102596,65285,104200,126207,69377,127232,123647,123135,124670,108778,58112,64271,116487,81665,123648,120552,66320,114431,101118,128255,83266,32765183,32895744,32761596,32765183,32765183,32763129,32749822,32737536,32753915,32738050,32739067];
                        }
                        return [130815,122093,125183,68351,107291,56065,72953,112805,70911,92439,63745,70402,117976,122622,75077,124671,52478,124160,124159,124668,110337,124672,124157,94910,114937,90366,63739,98059,121534,68856,100114,123646,124160,59138,124155,127743,56073,90381,64771,125182,125182,121073,112879,127743,110785,122623,119560,100096,70898,67865,110337,128255,52475,127214,129280,123637,77613,122104,86228,123136,92972,73531,123648,122627,124670,125183,127231,88314,76577,67843,83738,123644,67343,122093,103712,114439,121609,62719,110361,124672,58122,101113,101128,122613,101138,76544,121586,121086,64778,100101,115451,72525,68373,108793,126205,70418,127744,123641,123130,124159,97993,58625,72462,120579,82715,124143,108815,75027,114442,100607,128255,117512,32765183,32896255,32760056,32765183,32765183,32760044,32749319,32738052,32751880,32739585,32737029];
                    }
                    if (key < 93) {
                        return [130815,112905,125183,68359,121602,57085,69913,66871,70915,104738,64756,71945,97988,122101,110862,124671,51966,124672,124159,123123,111382,125184,123123,61673,111828,89855,61696,104197,88361,65281,109838,123133,124672,60679,122105,127743,61166,97504,66822,124662,124671,113919,104691,127743,79139,122626,124156,100610,64253,81150,111358,128255,50433,118495,129791,118524,101151,118524,64256,123647,115980,104225,124160,124663,124150,125182,127231,85760,93989,69892,97586,122023,75503,112860,120579,118527,126670,62719,123648,125183,63800,98048,105718,117408,110853,77053,114940,120518,70401,103174,113409,112407,79656,105618,125185,80181,128255,120478,120516,124159,70396,59648,80144,122628,97035,115981,117005,85282,120074,100607,128255,122053,32765183,32896255,32756470,32765183,32765183,32750318,32753418,32740606,32756480,32740617,32740102];
                    }
                    if (key < 94) {
                        return [130815,118008,125177,72511,123136,56064,83223,95540,72996,122623,59133,77041,67846,116899,118525,124671,51456,125184,124157,116982,123127,125694,116974,50428,89821,89858,62209,107268,109765,66372,117518,122087,125183,64775,119025,127742,52471,81746,70404,120043,124672,113937,98556,127741,97585,124097,122606,102142,63231,80616,110845,128255,51456,102137,129790,116988,117515,116984,64762,123647,122624,121601,124671,120543,119557,124658,127231,86272,113426,72438,123644,77105,67329,94932,122624,118526,101545,62720,124159,125183,92970,98568,101120,68958,113941,76033,113391,91343,71403,106746,114439,124582,100630,49980,126205,107792,128255,70938,90360,124141,68857,60164,88845,125069,103182,123134,124160,103201,125691,100607,128255,92476,32765183,32896255,32751854,32765183,32765181,32741632,32759040,32740093,32756994,32745722,32743691];
                    }
                    return [130815,114398,122078,105243,123649,56571,95475,122598,91924,122620,58124,69881,71423,69893,117484,124672,51971,125696,123112,112367,119006,125179,108235,48921,72442,91396,63228,109817,80211,101672,125186,109815,125183,68875,111880,127225,48382,124160,72968,109813,125180,123127,97021,126715,123138,92365,113841,101629,63232,68893,109823,128255,51979,99080,129277,115459,123643,113395,62206,123647,123137,122626,124672,104208,122617,117998,127231,86786,123132,67868,122056,102696,68407,72945,123136,118024,57601,63235,124159,125175,114952,103167,101594,117462,125183,77055,105171,66921,61194,104234,118531,79193,112393,81127,125181,116481,128255,84726,86825,114860,65798,62724,96014,66783,110854,122620,124670,120582,123647,100607,128255,123646,32765181,32896255,32743160,32765182,32764154,32742145,32759558,32739070,32758526,32743160,32749838];
                }
                if (key < 98) {
                    if (key < 96) {
                        return [130815,97497,105241,119554,124671,54527,89325,109841,102654,121090,64794,66820,71432,72959,107794,125183,54020,126207,111291,104148,102155,123135,81637,62292,69886,93957,61706,106749,123136,122626,126722,105713,125173,75021,116493,124157,47870,124666,77582,104700,123635,119036,95997,124669,124671,66901,73969,100610,63772,84293,109823,128255,58141,103690,128215,117480,121539,107241,61695,123647,124159,124160,125177,112890,119508,109235,127231,88320,121499,82754,93904,123646,97072,65794,123648,122633,58610,65277,124159,121081,119537,103196,82655,96557,125166,77057,82658,121065,66809,126208,120571,125183,117508,68923,124155,117511,128251,80159,108318,72443,69371,65289,103691,50540,114437,121077,124159,124160,123647,100607,128255,123079,32764160,32896255,32739581,32764663,32761598,32743179,32763135,32738559,32758017,32739582,32757515];
                    }
                    if (key < 97) {
                        return [130815,78078,118525,121086,124671,54533,80126,119043,102132,122629,78609,69471,76085,72989,117503,125183,56583,126193,76560,82156,108314,123129,68347,105708,69375,97030,67320,105713,123644,124159,128255,98519,120009,82186,123638,123137,47364,122012,85239,103161,117456,117494,94974,123642,124671,110875,66820,102147,78587,120068,109824,128254,73495,109327,107660,105679,90867,96001,61695,123647,124159,124672,122018,110310,97501,70492,127231,88834,70492,117004,69880,123120,122116,67323,124160,127744,51968,64265,124158,118010,112349,118034,66276,120069,116449,78082,67826,109850,63805,126719,118533,125106,120068,99639,122108,121602,126202,96474,124155,70410,67333,70405,109789,106277,117508,115915,124159,124670,123648,100609,128255,94408,32764671,32896255,32738557,32760573,32761081,32749328,32763135,32738560,32759044,32739091,32763642];
                    }
                    return [130815,77566,117481,120571,124671,57599,79684,121043,96490,125696,87830,118537,103710,88306,117455,125182,60681,118924,85253,72440,122122,120068,66305,95991,69379,100617,63745,98551,122011,124159,128256,78058,92406,87825,119049,124160,49919,71413,81209,100099,93424,112917,94462,121068,124671,125182,69382,104208,76631,122623,110335,127735,85784,117522,48890,81161,84697,97017,61695,123646,124152,125184,74494,97473,80149,118016,127230,90367,118026,123648,66304,115374,124672,65281,124671,128255,52476,69374,123647,115367,94941,127741,52477,123120,101148,79618,61175,123641,95503,126701,121601,85727,122624,128257,120569,123133,123645,77597,122110,76094,70433,73499,92358,125642,120073,89293,124159,124158,124158,101631,128255,66305,32764664,32896255,32737537,32759552,32757998,32758027,32763134,32739070,32761601,32749325,32761083];
                }
                if (key < 99) {
                    return [130815,77051,106168,118501,124670,57591,114953,98516,85738,126208,99614,123648,119562,81669,92891,124672,65808,60278,88356,68860,127744,122609,67325,91884,71423,105739,64797,94459,70900,124123,128767,67329,87782,97035,124160,124664,49915,66310,110868,102141,85743,124159,93952,111347,124671,124648,72978,112916,121603,122614,110334,123626,98579,127231,46369,86283,65310,93944,61704,123130,120486,125695,74066,65804,91371,118539,126717,90370,123633,124160,66820,73978,125182,66327,124671,128254,50951,68852,123647,70467,77560,126702,51455,115376,115978,81151,57088,120520,103602,117514,122627,69364,123138,129242,117483,122097,122623,92905,121602,108272,87871,87835,63299,98477,125178,63737,124160,123637,123649,101632,128255,67323,32761070,32896255,32738558,32760064,32749298,32764153,32762624,32738561,32762625,32756492,32759041];
                }
                if (key < 100) {
                    return [130815,74996,69878,105222,124160,53510,120065,76526,75028,126718,115465,124158,125183,84742,74486,125183,74532,121093,107292,67327,128255,115463,66322,82186,71422,111875,80141,92412,65291,105752,128767,68348,75007,103180,124671,121072,47895,69917,121564,101119,77652,124148,94465,105210,124670,112814,82721,123650,123638,117989,109824,112885,108788,127224,63825,92386,81146,90355,66297,120536,75084,125678,116494,72439,81121,124671,125695,91907,116387,124610,69394,71453,124658,78669,124671,127741,55036,63239,123645,105249,73987,118025,51465,74988,121610,81157,57597,92378,64242,123142,124673,63743,124673,110224,107208,114952,122622,81644,123135,100648,120577,102166,98062,56575,122630,60670,124671,118427,124676,102146,128255,65280,32752373,32896254,32738047,32760569,32742649,32761087,32763136,32739586,32763647,32763136,32760071];
                }
                return [130815,69375,65272,108791,124671,57081,121080,67836,85767,126189,120581,123606,125183,88286,69887,125183,93455,124156,122115,67332,128255,119535,76107,87798,70912,113908,87279,90878,71469,118435,128767,66813,75034,109835,124671,113397,60199,85233,103608,101117,121094,118431,95487,102659,124157,71406,100106,125184,118962,104729,110336,107782,103091,123653,105719,77653,78650,84216,63235,100538,114447,116880,124160,68342,65791,124671,125696,93963,69359,93485,79110,86752,117987,118535,124670,126719,53506,67354,122625,122583,76013,123144,56569,65300,127233,84230,56578,73457,57617,126722,125695,63748,125696,53531,79121,119526,122095,71926,123127,121588,121597,113928,105630,56571,126207,60159,124670,67423,127226,103686,128255,65799,32747261,32895744,32738048,32757491,32739588,32761094,32763645,32741127,32763647,32763648,32764161];
            }
            if (key < 106) {
                if (key < 103) {
                    if (key < 102) {
                        return [130815,69375,61692,104675,124671,54022,117482,66314,89852,116878,123582,102667,125181,71417,69879,125183,101654,122620,124159,69959,128255,111319,114960,83193,71425,108270,79105,90372,94921,71478,128766,65796,88883,115977,124671,108289,80706,78055,67333,100094,124670,69365,95486,104699,123133,62718,105719,125699,79615,118014,110847,111374,64244,126721,101599,121604,108827,80637,65278,65346,122623,60241,124671,63739,65801,124671,126207,100105,61182,116911,82679,70904,103716,122625,124158,126716,55035,81203,123647,102081,66797,127743,53552,76032,128255,87821,58110,66310,66826,128255,125695,66327,126207,67949,88306,106682,113901,67336,118973,115930,120542,118526,56182,54523,126198,60160,124146,116489,124615,107275,128255,69924,32746251,32896255,32738559,32751350,32742139,32764672,32762597,32745236,32763647,32764161,32765183];
                    }
                    return [130815,69370,60163,90348,124657,57654,106779,71928,88302,59211,90317,108787,124154,68351,65789,125182,113414,121082,124159,106784,128249,90836,123648,80103,72449,99572,80130,92926,67323,99627,128254,68388,115409,121093,124671,109310,114925,65841,70397,99585,124160,64252,94977,102651,122093,62209,101602,127743,79693,117406,110846,119048,58720,127743,85251,124160,123129,79609,64768,99614,122618,102189,124670,61698,70913,124670,126202,105225,60671,76084,78603,67345,122621,123644,123638,125136,52993,107790,123646,70391,57592,127743,78664,76523,128251,94994,57597,69885,72455,128254,125692,78572,126208,124129,81643,71413,104703,71971,85210,96965,103668,118024,117012,52473,121473,60673,117414,121598,96001,113414,128255,88820,32752391,32896255,32738558,32746746,32740091,32765183,32749288,32755973,32763633,32765183,32765182];
                }
                if (key < 104) {
                    return [130815,66815,62203,80667,117403,85817,121021,68345,79606,98093,64760,102671,121563,68351,64768,124671,116999,118523,124157,123648,125169,68854,124159,67819,73467,93949,81636,92412,65316,122114,127741,87348,91860,124163,124663,108816,105636,91371,69368,100606,124671,62724,96002,100608,112811,63228,86740,127743,119555,67857,110334,123653,108304,127743,87282,124671,120072,76543,65282,115467,120050,125694,124158,63226,71954,124156,123633,110339,60674,103206,84711,76570,121560,122112,118956,101159,54018,115461,123131,66297,54012,127742,115989,66310,126182,104719,56572,68856,76545,127733,124163,68857,126718,108728,71411,66321,104694,90413,66304,67367,98091,122572,127619,49400,57089,61695,71938,121074,97058,116987,128255,83218,32756492,32896255,32738046,32744183,32738049,32765183,32737567,32759028,32756492,32765172,32764663];
                }
                if (key < 105) {
                    return [130815,66820,60157,94988,66316,115459,87321,65281,75008,121585,61188,110845,103099,68389,65276,124671,121095,116405,123130,124158,118035,64254,124149,57600,71421,92933,67922,90879,84224,123641,126719,114445,69886,126209,120470,117519,59132,81125,65790,100102,124669,65275,97542,101118,69896,61702,64765,127743,121597,77136,109826,126716,116953,127743,80583,124670,124671,76543,66821,121585,113348,125163,123631,60672,81729,122515,116446,112385,62204,123135,72437,90374,101585,122618,76527,121612,55556,118534,121088,63230,52480,127232,127227,69903,113435,112904,55040,65278,77580,122633,126207,65815,126202,72399,65276,75518,100097,113937,66815,87838,120574,96440,64320,45863,58151,61699,73544,114394,114967,114955,128255,92904,32763135,32896253,32737548,32740108,32739071,32765183,32753941,32753429,32763136,32759562,32760584];
                }
                return [47873,130815,49444,98047,46847,123649,83711,114433,71423,121088,68866,114954,111359,50430,62210,47359,111868,83201,103184,119030,91915,97513,50942,106770,77583,57207,118468,85759,102143,60672,72479,55040,52094,49427,103181,47359,53503,98052,99584,58639,120518,47871,114943,57599,121075,114953,46847,124670,57599,46847,105218,50435,99105,46335,83732,106254,47898,46847,46847,45823,123135,70395,51459,47871,96515,48897,70911,92927,127743,50953,75535,67370,48895,55064,121082,88317,105750,83200,109326,94469,55566,90865,50444,77651,72447,82706,61182,64769,123646,94487,48386,118529,70912,99078,56607,47873,61696,66808,91394,64782,59682,61694,75520,79093,123133,71935,48895,103682,66815,79615,111374,46336,33157888,32603903,520959,32868654,32735488,32341759,31948543,32235252,32485639,3378944,32605951];
            }
            if (key < 109) {
                if (key < 107) {
                    return [48893,130815,68436,98048,46847,124671,83711,115455,71423,121600,70401,120582,111359,49919,63747,47360,110327,84224,111883,114401,98064,86252,50431,116493,85777,118537,88339,85758,102143,61184,88853,55553,117001,59679,110346,47359,53503,100602,100096,66836,91360,47871,114942,57599,114915,120067,46855,124159,57599,46852,106651,52481,116498,46335,94482,113923,61715,46847,46847,45823,123134,68345,53501,47871,98564,49921,70911,92927,127744,56066,83726,89382,48895,67853,118525,87306,117511,83712,117002,97540,63246,83706,57104,120576,72447,92433,60676,65792,123136,106767,49918,119555,71434,102660,72955,48897,62207,63233,92927,72472,77605,61188,76030,73989,122046,71936,48895,105217,66821,79615,119042,46864,33158399,32603903,520959,32892678,32736028,32341759,31948543,32229642,32489698,3379458,32605952];
                }
                if (key < 108) {
                    return [47869,130815,111896,98560,46848,124671,83711,115456,71424,122096,71420,124164,111360,49919,65795,47871,106247,84738,118024,99007,106763,76555,50432,123653,94989,123652,98515,85246,102143,61696,100116,56577,122119,76055,115977,47359,53503,98057,100608,77586,75493,47871,114425,57599,100586,122112,50970,124158,57600,49424,55664,53497,126209,46335,104207,115973,71958,46846,46847,45832,122621,65294,52479,47871,101147,50945,70911,92928,128255,57586,91404,109321,48895,75040,117492,92896,121600,84224,122631,100104,70938,81123,65818,121089,72447,101645,63222,66314,123647,114950,49406,121601,77050,105224,70879,49915,62207,64346,92927,85274,97042,63775,75520,77044,88859,72447,48895,106235,69887,79616,120579,55619,33158399,32603907,520959,32896255,32750873,32341759,31948543,32235263,32474931,3380993,32606472];
                }
                return [46847,130815,124678,99075,47364,124671,83712,115968,71935,114416,69885,126721,111871,49919,67849,47871,110264,86277,122628,66333,112797,82712,50942,126723,102155,126188,76008,84735,102143,62208,110863,57604,126210,88339,121093,47368,53503,103124,101121,87314,62220,47871,111366,57599,89843,122624,64793,123645,58111,58107,113309,50431,127231,46335,112396,119042,83735,46336,46847,50455,121586,72985,52558,47883,115476,51968,70926,93439,128254,50938,98061,114432,48895,91924,111855,77095,122112,84736,126723,104711,84764,66887,79635,122113,72447,108811,58623,71951,123647,118534,48894,122621,74489,109830,54523,47871,62208,110874,92929,99089,106765,80180,76031,71422,103155,72448,48895,104165,69893,80125,122625,90417,33158399,32605983,520959,32896254,32764160,32341759,31948543,32235263,32501505,3382019,32611083];
            }
            if (key < 110) {
                return [46847,130815,128256,101152,49939,124670,84223,116481,71936,106742,68887,127745,111871,49921,72973,47878,73962,89357,125186,81725,62824,95449,50435,128769,108301,116454,64274,84736,102144,62720,118981,60173,127744,98576,124160,52057,53503,81161,102148,97037,68924,47871,114944,57603,83717,123135,78100,122619,58111,56066,63361,50431,127231,46340,119049,120577,96018,46847,46847,62745,114899,86337,92952,54037,126209,52476,78588,93439,127743,48390,105228,114945,48904,102670,103648,97531,122623,85248,128768,108805,99601,103625,89874,123137,72447,114952,58624,80139,123648,122116,48383,121594,71418,113415,52587,47894,62718,124673,93952,108298,113931,107291,76031,70914,97043,72959,48895,90871,72970,79103,123650,115982,33158398,32622356,520959,32895743,32764671,32341763,31948543,32235264,32502527,3384064,32617225];
            }
            if (key < 111) {
                return [46847,130815,128767,118032,60185,124160,84223,117506,72446,102097,81171,128766,111871,50951,80146,51478,63230,96524,126717,113425,116362,76049,52489,129788,115471,103635,74019,85246,102656,63236,89319,67346,128253,107278,124670,98073,53504,86293,104710,104208,100039,47878,115445,59665,86778,123135,88851,120517,58115,57642,129789,50433,127231,48914,124165,121602,105733,46847,46849,76053,92372,120069,105740,65292,127231,50938,77056,93439,127743,52056,111883,115968,53578,110346,87770,95499,122624,85761,129277,111881,108813,76030,99600,124158,72448,119559,59143,86254,124158,124673,48387,119030,68867,117499,107801,59736,62209,125693,94464,113928,120072,121601,76031,72440,107197,72960,48896,86773,78616,79108,125175,123655,33157887,32633088,520960,32895743,32764671,32343836,31948543,32235775,32502527,3384575,32622344];
            }
            return [46847,130815,128762,126720,73495,124649,84223,119041,71938,78572,91395,128254,111871,55056,89871,63253,62718,103179,125682,122621,56698,85315,57594,128242,123658,81095,92364,84735,103168,65797,77035,77069,127195,114956,124155,111372,54015,97474,108299,112906,71446,51560,110327,68881,84232,123135,99088,90847,60174,79672,128765,51453,127232,58650,127235,123136,108682,46847,47873,87315,70429,123135,112395,71959,127232,48383,77633,93439,127743,97588,118025,116482,91928,115898,68857,101652,123136,86785,128249,116996,115976,75505,108301,123642,72959,123651,63227,77563,123647,125697,50439,114412,70924,115437,121093,105251,63234,124670,94978,118535,124677,122623,76031,68862,73523,73472,49409,81662,91418,81677,120970,127746,33157887,32633599,521471,32895743,32764671,32358672,31948543,32235775,32502527,3384580,32626952];
        }
        if (key < 123) {
            if (key < 117) {
                if (key < 114) {
                    if (key < 113) {
                        return [46847,130815,126197,127232,85779,113298,84224,120064,73475,68862,93449,127741,111872,63789,98067,74517,62219,109321,118920,121599,119459,119972,55036,121547,129282,52466,66359,84733,103680,68879,66813,84262,108688,121607,122105,118026,54018,66314,114439,118536,83158,105242,106243,78111,88847,123135,107790,74513,67844,108771,127734,50433,127743,72470,129279,123648,49002,46849,48928,97553,85803,123138,118536,84242,127743,48392,111350,93439,127743,124678,123144,118006,104717,80621,65796,112399,123646,87810,125175,119550,120582,68432,115466,120984,72960,125696,61189,75517,123647,126719,54603,104687,77602,106201,124163,123654,64772,124155,96523,122627,127745,122624,76035,68353,100048,73978,50432,81151,105234,88847,61267,129279,33157887,32633599,521471,32895743,32764671,32367366,31948545,32235775,32502527,3387155,32631547];
                    }
                    return [46848,130815,121072,127743,96017,57670,84738,120576,75528,68348,98573,126714,112383,87329,108300,85780,68340,114436,58132,121599,72551,73476,53503,94996,130643,45827,94915,83714,104194,77098,65801,104213,52089,125701,119029,123653,55573,72036,118533,123141,62327,119048,108239,94485,97021,123136,115467,83728,70406,94417,123124,51457,127743,84243,129276,124159,103726,47883,65842,106767,108313,124619,123141,93971,127743,53001,106693,93441,127743,128254,127747,113319,111884,71512,68352,120571,123136,89347,121074,119038,124164,109853,121095,68449,73471,126208,64263,74521,123647,126718,93478,96510,95518,86780,126208,127234,67339,122052,102657,124673,128766,123118,78101,69371,76017,71429,50944,81150,114951,97039,104233,129276,33157887,32633599,521471,32895743,32764671,32370944,31949579,32235775,32502527,3397378,32629499];
                }
                if (key < 115) {
                    return [47382,130815,113399,127743,105231,94002,86274,121088,80140,66815,105749,124150,112383,104727,114952,96531,62834,116993,68901,121599,125697,76120,53505,105713,42756,47870,64348,85256,105729,99089,70913,115464,114418,128769,113907,126723,66845,123648,121605,126210,123650,123652,83697,105745,96040,123647,121608,92465,73993,70871,117422,52493,127743,94481,127736,124160,127746,54103,91927,114956,121602,98062,126211,104202,127743,58167,77043,94467,127743,127739,129789,68455,118536,117012,68879,118494,123641,91396,114416,118520,126720,125182,125188,118538,73472,126715,68408,87864,123647,126205,113418,95983,111377,85244,126717,128768,73492,91955,103679,125697,128251,114449,89362,67351,68861,74492,51455,80640,119044,105227,125695,127737,33157887,32633599,521471,32895743,32764671,32371455,31955722,32235774,32502527,3398913,32627451];
                }
                if (key < 116) {
                    return [59223,130815,109293,127743,113420,120065,87806,121600,86802,66818,116994,119539,112383,117001,119558,106767,121604,118017,88301,121599,126710,121603,54561,98524,45371,47365,111895,89871,106753,108299,71926,120070,107758,129790,107761,128767,82199,124159,124675,127742,125183,126209,76600,114958,116992,123646,126212,118026,79093,50529,75975,59668,127743,103696,124149,124671,129279,99105,104208,121608,123135,105641,128256,109707,127743,86778,70911,96518,127743,125684,128770,121601,123142,127741,77126,101569,120549,93970,106733,114935,127228,124672,127745,124158,73989,124662,97575,116996,123647,125179,119047,87787,120576,83708,125685,129277,84253,118516,103680,126719,126200,123644,99087,79608,67869,72980,51453,81152,121595,111367,125694,124662,33157887,32633599,521471,32895743,32764671,32371455,31961352,32235263,32502527,3399936,32625399];
                }
                return [104221,130815,100072,127743,120072,121084,87303,122112,96527,68401,118427,113390,112383,122119,123140,114956,124154,119036,79091,121583,122099,123645,72006,80579,76138,50436,124156,98068,107779,114441,67328,123649,99052,129274,100589,128765,94484,124121,126721,127229,125124,127230,105756,122616,117493,123127,128769,123646,73953,100655,47432,70461,127743,112396,119026,124670,129275,116490,112907,126212,123136,61791,128765,50466,127743,84262,70911,100104,127743,120055,130303,122624,126722,126714,113426,69898,107189,103696,97516,110838,125691,125114,128766,123647,77073,120036,118006,119514,123647,123130,123140,77552,121075,82186,120570,128249,99601,112839,104188,126717,122613,122040,107275,76106,83273,83744,50449,81667,119552,115458,125183,120049,33157887,32633599,521471,32895743,32764671,32371455,31965959,32235263,32502527,3400450,32621300];
            }
            if (key < 120) {
                if (key < 118) {
                    return [119560,130815,88297,127743,124678,119546,91410,122624,104731,93996,67327,104682,112383,126200,125697,121608,121585,117502,72934,113424,115951,122534,108312,49910,130784,52997,122537,108808,109827,119558,67880,124668,89323,126711,91378,127737,105233,104734,127745,126201,94954,126714,120580,118941,112322,118941,129789,123135,58635,125182,84736,102183,127743,119049,112367,124150,127224,122119,119049,128769,123647,110872,127738,68470,127743,104235,70924,104715,127743,115944,130303,123135,128256,124151,123135,75531,69447,112393,87783,106229,123639,89920,128251,123648,86300,106159,113340,100539,123647,120568,125696,69879,114929,87793,118005,125168,108809,84202,102639,125693,117486,85746,113416,114443,121088,100609,59710,83717,120053,116996,125182,112879,33157887,32633599,521471,32895743,32764671,32371455,31970053,32235263,32502527,3401984,32615667];
                }
                if (key < 119) {
                    return [124161,130815,77034,127742,128257,116986,101137,123135,119023,117000,67322,93933,112383,122516,126719,126210,114417,116986,60157,122112,107759,77129,121094,45311,114815,56058,78564,113412,111874,123138,88847,123123,79083,122612,84724,124663,114445,120573,128767,123117,84222,124151,123138,68842,81141,68892,128762,123135,64855,124672,85227,122494,127743,124166,104172,119462,123636,126210,124164,129790,123647,123647,125175,129125,127743,126708,77554,110858,127743,104171,130303,123126,128764,120052,123131,81648,106271,117488,75496,101109,119434,123095,126201,124154,101143,65252,79065,65900,123647,116977,126206,65787,107760,80642,112882,117496,113931,73463,94457,124666,108783,79176,118021,120571,121597,101577,91947,86780,114879,119554,124670,104684,33157887,32633599,521471,32895743,32764670,32371455,31973125,32235263,32502527,3402497,32609528];
                }
                return [125181,130815,66282,127229,129279,114426,110350,123134,110777,121598,64765,84721,112383,67815,126716,127605,107273,114420,59130,122623,99563,114880,124674,45311,49566,53498,64833,115973,113406,124671,96962,116905,68837,116976,79088,120563,121611,119486,128766,113808,83789,120048,124671,58110,76025,83788,126199,123121,109852,125189,74985,56589,127742,127746,94438,73961,117971,127742,126721,129276,123578,123646,121076,50553,127742,120946,70911,116486,127743,93923,130301,118451,127226,114406,121089,73970,122621,109780,63721,95991,59632,102668,123125,121506,113425,51450,59672,121606,123647,109796,125689,63742,100058,82179,106218,113901,120071,69384,91398,122104,100593,116490,121090,118535,120578,74078,114454,85247,82157,121086,124079,94951,33157887,32633598,521471,32895742,32764158,32371454,31976194,32235264,32502527,3403519,32605951];
            }
            if (key < 121) {
                return [130303,124562,72493,90387,124661,63774,66810,78590,62322,128255,124671,87762,123134,116912,127743,119509,124159,119028,71490,112383,123648,98590,70896,121597,122117,124672,63743,64767,122623,128255,64255,114431,63231,123613,126714,120574,128255,128248,114445,64766,117005,88331,65279,123648,121018,121597,110860,125177,66295,63743,124671,62217,100095,123138,122607,101116,104694,124672,124125,124671,62719,124631,100138,124672,60155,119536,117000,78564,78062,98046,124666,128255,123138,125170,121087,117521,124671,69975,81149,63752,125663,115375,124159,124670,123643,82752,87291,108796,65274,70395,62719,84223,62719,63231,66303,123122,66810,98558,116495,120569,123650,122005,64767,124157,127743,67331,124671,125183,123136,122115,127744,124159,32240890,1042687,29875454,1177855,32210687,33027327,32890116,32627427,32240384,12448512,31817470];
            }
            if (key < 122) {
                return [130304,68851,96039,100615,119530,79640,64255,78080,121098,128255,124672,64834,122623,76517,127744,98021,124159,113404,105763,112383,124146,114448,63231,120565,125181,125183,63743,64767,122623,128255,64256,114373,63231,106155,124117,120068,128255,124660,121598,64256,124159,94501,65279,124160,85714,120515,117509,122033,62207,63743,124670,67411,100097,124671,114446,99581,100093,125183,106678,124672,62734,104120,122113,125183,58111,111781,121599,64770,69390,97536,122013,128255,124671,118435,121082,126715,124671,114891,80126,68418,109291,74492,124159,124149,121571,115984,85248,107263,62719,68412,62719,84226,62718,63231,66303,116385,64255,98052,124570,117486,125183,67832,64767,123134,127742,69446,124672,125177,123647,124159,128255,124159,32238329,1042685,29874943,1177855,32210690,33027327,32892649,32613102,32240895,12449023,31816960];
            }
            return [130815,62719,116492,104724,108781,92465,64255,78593,126711,128255,125183,99094,122614,63231,128255,84737,124159,111847,124138,112383,117409,123136,63231,115367,124114,125177,63743,64767,122622,128254,64801,84708,63231,63242,102646,122616,128251,119024,121012,64767,124159,113918,65279,124656,62799,89808,120566,82142,62222,63743,124159,110356,101117,124672,122107,98555,99071,125183,69416,125174,70494,67833,123138,125183,58111,65786,121594,66312,77094,98047,71916,128255,124670,71422,118527,124619,124671,88272,79615,102697,99069,73051,124159,118952,107278,124670,85754,107263,62719,99625,62719,85764,62207,63231,66303,68340,64255,100605,72947,108749,125183,64341,64787,122608,127226,105758,125183,122031,123648,124157,128254,124159,32235251,1041661,29874943,1177856,32212222,33027326,32881377,32604415,32240895,12449023,31817481];
        }
        if (key < 129) {
            if (key < 126) {
                if (key < 124) {
                    return [130815,62719,123137,115472,99582,118026,64255,79616,122615,128249,125183,110809,117985,63231,128254,85760,124151,99562,113362,112383,69363,123631,63231,70389,101045,122009,63743,64767,122111,127743,82242,70909,63231,68972,98047,119039,126205,111337,82659,64767,124158,113385,65279,116897,103712,65883,115961,65392,69948,63743,124107,121092,100095,125180,119969,96510,99070,125183,90426,120501,119046,64767,124672,125173,58111,63231,119033,70970,97072,98047,62207,128244,124158,70994,118524,98046,124552,64338,79615,124155,98047,120066,124158,74475,114924,124074,83209,107262,62723,121054,62722,88331,62207,63255,66303,62719,64255,99580,66810,83200,125181,108317,75079,114853,124625,121601,125160,81119,124159,123096,127744,124156,32229105,1040638,29874943,1178366,32211709,33026810,32866047,32604414,32240893,12449023,31822601];
                }
                if (key < 125) {
                    return [130815,62719,124158,124157,99069,123646,64255,80129,118518,125186,125170,91452,102596,63231,127741,86269,119952,88824,90322,112383,63235,115386,63231,65278,63333,69879,63743,64767,122111,127696,116492,69895,63240,124672,98046,119043,125134,100093,68455,64783,123645,102124,65279,68852,120580,112910,112904,123140,101155,63743,97468,123647,100095,123643,71919,96021,98559,125060,120475,82648,122623,64766,125163,119961,58114,63231,115963,101157,122106,98046,62207,122623,123647,113317,116989,97535,63739,106769,79616,122086,98047,121574,123529,64253,105145,80648,88341,106751,64763,104200,64334,94472,62207,75596,66303,62719,64255,98048,64341,83710,124055,123649,111889,68856,101127,122623,113314,64876,124154,103093,128214,122539,32221933,1040126,29874943,1177856,32210687,33024237,32866047,32603903,32239859,12449024,31827725];
                }
                return [130815,62719,123645,123128,98046,123135,64285,81154,113893,126671,118417,122619,72435,63231,126693,85247,63230,85243,67339,112383,65275,80184,63231,64767,115426,65885,63743,64787,122110,103669,123135,73982,67940,125182,97535,121088,100096,99046,121605,72962,122554,92415,65279,63230,123135,120547,117504,125643,119443,63744,63228,123648,100096,121600,63741,107287,98559,62207,69370,62719,122621,64256,114850,67832,59648,63231,113914,120519,119551,97536,62207,122585,123651,67432,115960,97535,61695,115982,80127,109226,98048,108817,63231,63231,69369,85324,99602,106751,62719,108719,104729,99083,62207,114960,66303,62719,64255,98560,108214,83179,70894,124577,121089,65278,105203,122619,65784,120569,121603,65273,107285,79586,32212732,1039614,29874943,1178367,32210687,33015012,32866047,32603905,32233710,12449535,31834893];
            }
            if (key < 127) {
                return [130815,62719,122623,119529,97535,123136,79603,82690,100576,102139,62207,120567,66303,63231,113390,85244,62719,83197,73452,112383,63231,109339,63231,64767,100639,113818,63744,75086,121599,98558,123135,73461,119559,124662,97535,121600,100603,86248,124671,74563,87246,92408,65279,62719,123135,106271,118014,98999,64251,64285,61695,124160,100607,122019,62719,119565,98558,62207,66808,62719,121597,64766,67318,64251,60160,63231,111349,91934,119452,98048,62207,103158,125698,121090,112398,97536,61695,123600,80127,65786,98582,118017,63231,63231,66301,124671,109309,106751,62719,67859,118020,105221,62216,123647,66303,62719,64255,99070,70962,72956,62208,76518,122112,64767,99071,120577,62207,117395,123644,62207,118489,64764,32211199,1039105,29874943,1178367,32210688,33001208,32866047,32604950,32225004,12449535,31842044];
            }
            if (key < 128) {
                return [130815,62719,122623,108283,97535,123647,73527,84229,84706,100091,62207,116392,66303,63234,104697,83710,62719,82175,63743,112383,63229,123645,63231,64767,116997,62207,64272,115468,121599,98047,123136,68351,123648,119993,97546,122111,98561,74481,124671,109328,62206,88830,65279,62719,123136,122608,117508,62207,62207,79688,61695,124671,100607,74981,62718,126705,98047,62207,63232,62719,120567,64255,62719,62207,60681,63231,106226,107797,68877,98563,62207,98558,127233,122533,120068,98048,61695,99530,80127,63231,110369,119002,63231,63231,65278,124667,108267,106751,62719,78055,120578,108285,66816,123647,66304,62719,64255,98562,96957,71422,62718,63743,122624,64767,99070,121586,62207,62207,122115,62220,99068,63239,32211199,1040129,29874943,1178367,32211199,32997630,32866051,32616734,32215291,12449535,31840493];
            }
            return [130815,62719,122620,106266,97535,123640,102178,87302,69874,98047,62207,71934,66310,64792,101630,83198,62740,82173,63743,112383,62207,122615,63232,64767,119955,62207,73051,122114,121599,98047,123636,68351,124159,84273,103213,122111,99581,67316,124667,118016,61696,88316,65286,62721,123648,114850,120067,62207,62207,117000,61711,124672,100607,61697,62208,119533,98047,62311,63742,62723,116400,64255,62719,62223,65838,63232,99551,119012,76018,100615,62207,98047,128254,76519,122623,98577,61707,72433,80128,63231,127732,100061,63295,63231,64767,122519,98016,106751,62719,65788,122112,107259,67364,123647,66817,62719,64257,100097,63232,70911,62229,63743,123125,64767,98558,114940,62219,62207,124158,68965,97534,67329,32211198,1041154,29874943,1178367,32211202,32997119,32868126,32632564,32213245,12449535,31831295];
        }
        if (key < 132) {
            if (key < 130) {
                return [130815,62719,121087,120076,97535,120058,120070,90896,63218,98047,62310,71409,69891,77634,101114,82687,73489,81150,63743,112383,62207,118461,63745,64767,64763,62207,120067,123647,121600,98047,118001,68352,124159,109755,126722,122111,98558,61686,122576,118523,62205,86782,68953,63741,124160,67373,122112,62207,62207,121602,69929,125183,100608,62724,62721,110359,98048,115463,63231,64763,76109,64255,62734,70392,89909,63757,83185,105189,69363,104707,62207,98047,127744,64252,122624,107813,67929,65273,80640,63233,122101,82673,96025,63231,64767,69364,82173,106752,62720,64255,122606,105212,86326,123634,67843,62719,65289,101133,63742,70910,73570,63743,117940,64767,98047,113416,68346,62207,123641,121089,97023,68439,32210687,1042689,29874943,1178367,32212742,32997119,32883990,32626935,32212220,12449534,31831320];
            }
            if (key < 131) {
                return [130815,62724,121068,126719,97535,117402,123648,99598,56564,98047,114962,64255,71924,111889,98558,82687,82757,80640,63743,112383,62208,84704,64766,64769,62718,62306,122112,123648,122111,98048,110833,68893,124150,75013,128229,122111,98047,57082,98531,116419,61193,86270,114957,62725,124671,90832,122623,62330,62241,123137,91432,125183,101124,65375,63742,122632,98561,119457,63231,62757,115928,64256,70499,66899,117512,70995,76024,91877,63231,106739,62207,98047,128255,62722,123133,127232,113936,62207,81155,64333,117013,75507,109335,63232,64767,63743,81150,107263,63243,64255,113827,103676,114448,116972,69891,62719,70488,108322,63231,70400,124155,63852,79655,64767,98046,118023,65800,62323,120523,122113,97023,113424,32210687,1043711,29874943,1178367,32216330,32997119,32895732,32622867,32210687,12449023,31844101];
            }
            return [130815,65282,111301,126719,97534,65860,124093,107272,50942,98047,124672,64255,66309,121081,98048,82687,118540,81151,63743,112383,62720,68861,64275,65808,62211,112919,122625,124142,122111,98559,103608,84287,119459,78048,114968,122110,98048,54525,84181,85763,66411,85759,122112,65831,124671,66812,122622,125183,79701,124160,112330,125148,103683,114450,63230,127232,99584,71446,63231,82249,95980,64767,121605,109844,122113,113937,72446,78581,63231,100657,62207,98047,128254,64252,122079,127743,122622,62207,83214,104231,128255,69371,121524,63743,64767,63742,80640,107264,69471,64255,66828,102135,123103,107288,71927,62723,115981,126208,63231,70911,122104,119559,100137,64768,97534,122109,70481,121606,93904,123138,97022,122115,32210687,1043712,29874943,1178367,32221964,32997119,32890121,32633089,32210687,12449023,31847166];
        }
        if (key < 133) {
            return [130815,66838,81632,126715,97024,101159,90335,111878,50432,98047,125183,64255,69389,117983,98559,82688,125145,81153,63743,112383,63231,67834,74576,74552,64251,125183,123645,115361,122112,98609,67385,116995,72442,62207,127743,121600,98565,53501,62718,87868,121604,85759,122625,86339,124671,65278,122093,125183,123649,124639,85205,107188,105748,124159,62718,127743,100098,83279,63231,120070,86258,64767,124671,120584,123121,123132,71929,73461,63231,126211,62208,98052,127741,62719,105650,127744,122111,62207,90898,124670,128255,67327,83160,63750,64767,63231,81151,107775,118534,64255,73537,98036,106690,120029,67841,64811,123136,126721,63231,70911,118529,123647,121599,65297,97024,121089,112399,125183,69879,124670,96512,124159,32210690,1044222,29874942,1178366,32228619,32997134,32895233,32634111,32210687,12449023,31846654];
        }
        if (key < 134) {
            return [130815,78640,65784,124666,97535,121601,74077,115453,50943,98051,125182,64255,76621,101662,98558,83199,105649,82177,63743,112383,63231,65278,115981,103714,62207,125182,122570,67327,122623,124164,97072,119042,69920,62207,127743,122101,101624,52479,62207,119048,124155,85759,123637,121093,124670,64767,112812,125183,124671,108204,63742,68935,116494,124159,62208,127743,101633,124161,63231,123580,79595,64768,124670,125183,115971,121603,68859,68346,63231,128254,62734,100658,126719,62719,66299,128255,122111,62207,100627,124159,128255,67327,63287,67373,64778,63231,81157,107776,122115,64255,107288,92416,75515,102638,68936,87361,123633,127743,63231,70911,119555,123647,121595,74576,97535,122111,120583,125183,65788,124159,97038,124136,32212220,1043711,29874432,1177855,32234758,33004835,32896255,32634111,32210687,12449022,31846142];
        }
        return [130814,103704,62207,122107,97536,122623,122110,114432,50942,100141,124670,64255,116487,117513,98049,83202,65801,83211,63743,112383,63234,64767,123134,121602,62207,124671,95443,67393,122622,126700,122112,120577,86820,62207,127743,116897,98048,52479,62207,123648,122112,85760,118463,124159,124151,64767,70388,125183,124671,65800,63236,105763,124164,124159,62723,127742,102670,125183,63233,89295,69394,65285,124159,125178,118029,123649,66816,65788,63231,127743,70476,126721,126719,62719,64257,128254,122111,62207,110864,124159,128255,67327,91965,90936,70490,63231,84221,108289,124159,64255,120049,92932,73499,93958,106275,121093,116475,127743,63231,70915,121606,123647,119540,115978,97535,122107,124671,125182,64256,124159,104744,112298,32210687,1043712,29874943,1177855,32238340,33023234,32896255,32634111,32210706,12448511,31845629];
    }
    if (key < 157) {
        if (key < 146) {
            if (key < 140) {
                if (key < 137) {
                    if (key < 136) {
                        return [122110,127743,129195,125183,124159,61692,80129,123137,126178,124674,124668,126208,68398,128255,129791,121086,128253,120072,128247,69430,112894,127743,84702,70905,119535,121061,124159,126720,128760,124663,67839,121080,66302,125185,67830,110832,75514,122618,120057,124671,127732,124160,124671,124671,121092,124159,109749,125689,119991,67328,117918,74998,91342,124671,67883,96978,115470,126199,123649,124668,123136,125155,124161,122626,127743,121516,65814,62719,124670,88323,66813,127740,126720,71985,123634,123633,123648,101118,67831,123136,125183,111355,124152,119960,117981,124566,124671,116977,122630,123646,127744,124671,67318,129790,63282,120057,124671,124159,104188,124157,86268,119560,124157,125695,127742,124659,123135,115966,121596,114856,126718,125694,7201532,33158399,28045567,1439999,30403327,28165874,32896255,32895737,28565248,28036852,17953535];
                    }
                    return [121600,127743,86204,125183,124160,60158,81194,124159,111335,126201,123133,126719,92418,128255,129791,120576,127229,124669,124148,97582,112383,127742,67835,67838,111343,107746,124159,127231,125142,120517,67839,117429,65786,126206,63231,103164,72959,119982,116915,124665,122096,124670,124670,124671,123646,124158,71937,122514,83159,67889,68349,70399,66299,124671,90427,73972,123136,122100,124671,123105,123647,110772,125184,124146,127743,79098,77635,62719,124159,90378,65800,126202,127231,97586,116916,116460,124152,100606,63743,123647,125183,109309,120474,67374,100591,70901,124671,109815,126200,123134,128255,124671,62716,129273,89394,116982,124670,124158,102653,123135,84733,124151,123116,125693,127221,118431,123135,115461,120070,70407,126189,125183,7199996,33158399,28045567,1439999,30403327,28159220,32896255,32892660,28565761,28031220,17953535];
                }
                if (key < 138) {
                    return [122103,127741,51959,125183,124670,59648,103207,124159,99068,123126,122061,126718,93902,128254,129791,121058,126202,123624,118502,121589,112383,127228,65791,67327,103163,92908,124159,127231,104087,90832,67842,79618,63264,125693,63241,101632,72972,78567,78057,121512,114414,124158,124159,124670,123137,123647,73052,66809,62747,93496,67413,70400,64255,124671,121092,68364,123546,116466,124671,107790,123644,72427,125695,117408,127742,76533,112405,62719,124149,96007,70398,123641,127229,123646,78560,106731,120492,100093,63743,123647,125183,108285,68885,91448,92411,65791,124671,105732,122628,122622,128252,124671,61182,126196,115469,112368,124158,123617,101638,123132,83710,119957,113389,124667,122070,69367,123136,118539,123633,74549,116973,125183,7198459,33158398,28045568,1439999,30403328,28153601,32896253,32887020,28566785,28025591,17953533];
                }
                if (key < 139) {
                    return [117911,126719,47878,125183,124147,60172,123648,124158,97535,118515,96457,126206,68883,127730,129791,106185,123609,111787,105630,116421,112383,125692,65792,67327,101116,83188,124156,127230,50939,66886,69406,81225,80200,124668,68442,102147,79602,66299,66917,77050,105708,123641,124117,124159,124160,123647,120571,63819,77146,122611,111265,70914,64255,124672,123646,75092,71926,109802,124641,115450,122066,62207,125692,68854,127230,71432,123647,62719,118991,100099,69881,120537,126204,123101,62719,96487,78077,99070,63743,123647,125183,107261,80201,120521,90363,65793,124671,108307,125180,122110,126715,124670,60671,120562,122623,104690,123645,108213,105220,121597,83199,65829,104184,122617,101116,65276,123645,124676,116381,102177,107769,125183,7196414,33157879,28046080,1440000,30403840,28154633,32895224,32877292,28567807,28021500,17952507];
                }
                return [64869,126685,51449,125183,117906,66846,124144,123644,97535,112371,68852,125693,79180,121089,129791,78561,104189,68942,56055,86746,112383,124129,66305,67327,99581,77566,122507,126718,48892,103205,85312,119040,117514,123130,114951,104199,72959,64258,119047,74590,95973,120571,102590,124154,124654,123647,118494,102605,123649,116479,63336,72448,64255,125183,123120,118496,67405,99062,109227,112806,99005,62207,124162,64255,126688,76113,123647,62723,94403,102148,66833,101032,124661,105673,62720,84202,77140,98558,63743,123647,125183,106238,117922,92885,88318,66813,124671,118536,123631,121597,124666,124159,60670,113904,122621,98034,122568,70385,107785,120561,83198,85294,100599,119545,99579,63741,122502,127232,66303,119559,104714,125182,7195905,33153781,28046591,1440511,30404352,28159756,32891611,32867583,28567807,28019967,17950455];
            }
            if (key < 143) {
                if (key < 141) {
                    return [116998,109309,48383,125183,62207,82734,116382,122113,97538,106225,63231,124668,118512,122067,129791,63297,103158,109340,51966,67840,112383,108797,67330,67327,98557,77055,63230,126206,47358,122585,118533,119546,123039,120561,118943,108298,72959,65813,123137,123139,82660,118452,69463,121580,115870,123647,101657,77108,124670,116416,116982,72965,64254,125162,115362,102681,107266,94446,66309,67320,65273,62207,125694,64253,110825,117930,123648,64843,63743,104692,76053,56555,119542,78159,63233,73463,120581,98047,63743,123648,125183,105727,70393,71410,87808,65792,124671,123139,115327,120574,122103,124159,60159,106221,121595,91384,94427,63230,112901,113352,82689,109233,96504,116463,97535,62719,60671,127744,66299,123648,110353,124671,7196931,33148635,28046591,1440511,30404863,28166410,32873215,32867582,28567807,28019967,17946356];
                }
                if (key < 142) {
                    return [120574,108277,48381,125184,62207,106784,66807,123136,99088,99058,63231,123132,110810,99581,129791,97067,98557,124161,51455,68346,112383,107762,68864,67329,97534,77054,62718,125693,46848,103087,121597,116997,74064,113410,69883,113928,72960,77111,124159,125184,68840,80093,114448,111866,66297,123636,114924,104209,124130,84208,112394,76054,63746,114444,67941,115868,108810,85742,69361,63742,62213,62207,125181,63232,99587,74580,124159,103699,63740,99062,87329,46336,114931,119041,64252,69372,123646,98048,63743,124159,125183,105727,67319,64765,88318,66303,124643,125186,49909,120062,118005,124144,60169,96985,119549,87801,76012,62719,115971,85205,83713,69367,92935,108266,97535,62719,60671,128255,64255,124159,119562,124670,7198978,33130241,28046591,1440511,30404862,28172036,32873203,32867070,28567807,28019976,17940725];
                }
                return [120061,103155,47359,125695,62207,123644,62719,123647,107811,92399,63231,121575,91856,98558,129792,119557,97535,125182,51455,65787,112382,101115,69380,68350,97022,76543,62207,124664,47358,62207,120570,120046,115467,114935,67839,118528,73470,105756,124158,125695,57081,62727,123135,109339,63237,118014,105177,113333,109226,76530,117918,87843,65277,120993,120062,65296,114422,77043,62207,63231,65275,62207,124154,63742,101625,118026,124159,113939,62208,94462,104720,46847,108803,120051,62719,67838,123135,98560,63743,124159,125178,105727,63231,63744,87807,66303,110246,126721,44797,119549,112835,116431,65327,77531,118517,84730,66354,62719,118016,63740,84738,65275,97037,97525,97536,62718,60671,128255,64254,124159,125184,124158,7200513,33131258,28046591,1440511,30404342,28174591,32867069,32866559,28567806,28024587,17935618];
            }
            if (key < 144) {
                return [119037,97023,47359,125694,62305,122105,62719,123648,126201,84204,63231,109270,67835,98047,130303,122623,97535,124612,51457,63742,111872,99070,71954,67839,96510,76544,62258,121078,46847,62207,118007,111286,121577,110825,67850,119041,72959,120577,123639,125695,54014,66813,123134,123647,66297,117437,85740,75505,65882,69875,68349,106260,64255,72963,119551,73973,109736,70902,62209,63232,63263,62207,121597,63230,98558,123555,124158,124160,62735,93945,113380,46847,110859,113858,62719,67326,123134,99073,63744,124158,122510,105727,63231,64254,87806,66302,64873,127744,43776,118525,82107,91896,89909,59113,113411,82173,92471,62719,118518,62209,86275,63230,104224,92409,98047,62209,60791,128255,63740,124159,125699,123625,7201536,33128702,28046591,1440511,30399729,28174594,32866047,32866559,28567294,28030725,17937163];
            }
            if (key < 145) {
                return [118015,97026,47359,125183,112382,119033,62725,124159,123122,74477,63231,88297,65787,98047,130303,122621,97535,94402,52479,63231,112383,98558,81706,67839,95999,77055,88361,116470,46847,62207,113889,74028,110290,99553,73463,120073,72962,121599,119490,125673,53502,65783,122582,123646,63309,83675,76017,68345,112302,63742,67317,116994,64255,75105,119490,68854,65275,66300,63242,63743,79684,62207,120573,62719,98048,76521,123647,124670,70910,90877,99561,46850,117007,82654,62730,66815,122623,100099,64258,123633,64872,105726,63231,63743,87295,65791,119049,128255,44293,117501,47359,88300,117513,47864,115450,81148,121092,62719,113902,63232,88327,62719,121093,89335,98047,63230,122042,128255,62208,124158,127744,112302,7202047,33128191,28046591,1440511,30392563,28176129,32866047,32866559,28566783,28033793,17943311];
            }
            return [118015,98555,47359,125182,111777,115957,65902,124158,116501,65266,63231,77067,63744,98047,130303,121599,97535,63236,52477,63232,112383,98047,103707,67839,95999,77054,109844,111862,46847,62320,98527,96971,87253,84200,69409,125186,74589,121598,88320,114354,52991,61701,101587,123134,103206,65386,68863,65282,70896,63232,62207,118521,64257,125183,88281,64255,63231,64765,68888,63743,114958,62207,119542,62719,98560,65273,123647,124153,70449,89854,88284,48383,125188,65791,68376,66815,122624,102148,65843,116380,118523,105215,63230,63743,87297,65791,124158,128254,47362,116475,47358,78566,122618,44287,112894,79614,123648,62724,105207,63744,92425,62719,124149,85242,98047,62719,86733,128255,62721,123647,128255,71001,7202047,33128191,28046591,1440511,30386424,28177151,32866047,32866559,28566783,28034820,17951492];
        }
        if (key < 151) {
            if (key < 148) {
                if (key < 147) {
                    return [118014,96512,47359,124670,63757,110831,122626,123647,127743,58615,63232,83186,64255,98047,130303,121597,97535,65786,51455,63742,112383,98047,118014,67839,95999,76542,120526,107252,46847,120072,82189,70392,65812,72423,86856,126719,122567,121086,88798,74992,52991,64862,79076,122611,123138,120068,68858,66810,63230,63742,62207,115443,65289,125182,68871,64255,63231,63741,81723,63743,122624,62207,114862,62719,99073,62228,123646,121003,96035,89340,70394,48381,127744,65785,81194,66815,123135,104708,92468,65852,116408,105216,62719,63743,88318,65791,123603,127743,48884,114433,46847,65881,120058,44286,112379,79102,124158,65308,101111,64253,97544,62719,119051,82682,98047,62718,61303,128255,63741,123647,128256,116962,7202048,33128192,28046591,1440511,30382839,28177151,32866048,32866558,28566783,28037381,17954048];
                }
                return [117489,97032,47359,124158,71013,102621,124159,123642,127743,54522,63753,76551,64255,98055,130303,120573,97535,63231,51455,63231,112383,98046,117495,67841,95998,76032,95435,101621,46847,124671,89357,66813,76527,60149,124159,126720,93910,120574,71918,67315,52991,113420,65275,116401,124671,122607,66303,64252,62719,63230,62207,109311,70478,124640,72944,64254,63229,62718,112404,63743,123138,62213,73455,62719,100144,72938,123134,78053,114410,87806,67842,47357,128255,62718,103199,66815,123135,107271,119559,96968,80097,105726,62719,63743,87806,65791,101079,127743,43263,115459,46848,111888,117493,43775,110278,78591,123643,80191,97021,63233,102153,62719,125185,80120,98047,62207,122626,128256,62720,123647,128767,102078,7202559,33128726,28046591,1440510,30378746,28177151,32866561,32866047,28566780,28040451,17954559];
            }
            if (key < 149) {
                return [110244,101634,47359,123643,123138,85232,124159,121030,127743,51965,68926,80657,64254,102189,130303,119534,97535,63231,51457,63231,112383,97535,113417,68903,95487,76543,68906,96509,46848,124672,96529,65791,68340,55036,124158,127231,72959,120063,63231,61183,52991,120057,63231,76517,124659,114416,66303,62717,62719,62719,62207,109316,110868,108776,65274,63743,62207,62205,123137,63751,124658,65323,65269,62720,125178,62207,122622,64813,103630,87295,69370,46335,128256,62207,119558,66815,123118,111366,123643,68859,64767,105215,62719,63743,87296,65792,80628,127744,43263,117503,47360,120517,112323,43775,81125,78591,121592,112914,95997,64262,107275,62719,126207,76540,98047,62208,124159,128767,63231,123646,128767,68853,7202560,33140503,28046591,1439999,30376191,28177151,32867581,32866048,28565240,28042497,17954559];
            }
            if (key < 150) {
                return [63742,103212,47360,121594,124671,77562,124160,91849,127743,50942,101155,89862,63743,125700,130303,110756,97535,63231,52479,63230,112383,97535,118526,89410,95488,76543,90926,95487,47366,125183,105735,65790,62719,53504,123647,127231,72959,120050,63231,61183,52991,116993,63229,63229,118518,106712,66302,61694,62720,62719,62207,111875,121598,96962,62719,63742,62207,61183,124156,67903,117986,87865,60166,63238,122604,62207,122103,88384,78566,87295,66815,46335,128766,62207,123134,66816,114330,114948,121597,66832,64768,105216,62720,63744,87808,66308,74985,128255,43263,117505,47873,90869,81658,43775,67837,78592,117905,122622,94974,67842,113413,62724,126206,75005,98048,62723,124159,128767,63235,123083,128767,63741,7203072,33152768,28046589,1439998,30376192,28177151,32866564,32866559,28561655,28043521,17954559];
            }
            return [128255,80124,66300,127212,79125,126718,128255,100606,77568,121094,124157,124158,98050,126721,124671,123125,120054,117511,52995,122580,50943,127232,44287,82204,125179,59128,129278,104189,121587,117511,90367,44287,127226,126721,56580,60673,127224,63743,70397,106272,127743,65275,61185,90829,105223,97022,121603,100096,120069,65269,104702,121601,50435,60153,122624,119556,122618,77536,126209,65296,52478,123136,65787,124160,118534,73487,100102,74000,127743,94504,124580,113855,127232,56652,68360,79592,104705,94966,124666,123613,122625,108313,123134,117501,74502,127743,68343,57603,124160,127206,120066,123649,114942,119031,62213,86342,126721,58102,121077,112916,123632,94970,49919,102139,92949,86235,121091,76564,118435,90432,99583,71937,32765183,32765183,32894721,32764672,32749822,32764645,32737535,32759556,32764159,32740089,32737538];
        }
        if (key < 154) {
            if (key < 152) {
                return [128255,78591,64767,117409,90404,126205,128255,100097,78082,124671,123101,123645,99592,127744,124670,117981,115462,121606,55055,100548,50942,127743,44291,97058,123126,55549,128763,103191,115397,121599,90369,44289,124661,127743,59142,61697,123611,63746,69376,123136,127743,63242,62208,65303,109313,96511,123647,100612,123137,60159,104191,122623,52482,57088,123136,122112,119974,61695,127231,74065,51966,123648,63744,124671,122109,81678,103696,82718,127744,115473,78059,81126,127742,96057,72943,67882,105729,90367,122049,106227,123644,121604,122617,116382,78086,127743,64255,59720,124671,114406,121601,124671,114430,114934,65287,122630,127743,53531,115950,123638,115891,92413,49920,100095,104201,67837,123138,87320,71431,123641,99584,72961,32765183,32765183,32895743,32765183,32749304,32751335,32737540,32762097,32764160,32737025,32739086];
            }
            if (key < 153) {
                return [128255,78591,64768,69345,109322,125181,128255,101119,79620,124671,105663,122597,104189,128255,124159,100547,119021,125150,63252,70410,50430,127743,46341,114944,118433,54529,126711,115474,85724,121599,91403,45315,119537,127743,62730,62723,105208,65293,69887,123648,127743,68937,62719,77650,110357,96512,123643,103207,124124,60160,104188,122624,54014,57606,123636,122624,74445,61695,127229,115980,51456,124158,64256,124671,121070,89357,112410,98538,128255,124671,67839,68346,127227,125689,64802,89909,106757,90365,90320,100094,122113,124159,119542,66837,81669,127743,64257,97074,124668,101625,122624,124671,113919,110322,69386,126207,127743,67931,107251,119028,77104,91390,50430,100095,109318,66815,124671,100107,75608,120498,100094,73985,32765183,32765183,32895743,32765182,32745714,32739067,32740095,32754920,32764671,32738052,32746767];
            }
            return [128255,78592,65286,54008,114942,124154,128255,101119,82187,124671,72946,109243,103192,128256,124151,69903,109759,108278,74011,76098,49921,127743,49399,115452,70421,55550,122612,125187,67835,121593,97553,47365,112368,127743,68365,64773,101627,72482,69887,124159,127737,106774,62718,120025,121598,97024,121574,123604,106166,60670,102655,123135,53505,61272,117910,123112,48890,61695,126210,122624,51968,123619,64769,124671,112351,96525,126196,87809,128250,124672,67839,65788,125170,122611,82741,117517,109832,89341,66304,99587,123138,124157,114932,78164,84744,127743,65283,123135,123092,98561,123135,124671,113919,103672,75018,126207,127744,114961,101106,113413,102178,90879,49917,100095,112907,66813,124671,106249,121095,81136,99585,75010,32765183,32765183,32895743,32764664,32739072,32737023,32740094,32743160,32764671,32740609,32754953];
        }
        if (key < 155) {
            return [128255,79103,68923,50427,114395,121593,128247,101119,88329,124656,66300,74477,115980,128767,119956,78127,77034,103673,88344,110304,50983,127743,45308,113909,81715,55047,116977,127232,65792,118526,106755,50441,104681,127743,75533,67845,99584,90383,69888,124160,124672,118533,62208,100579,121024,97537,108728,101666,68941,60160,102654,123127,54532,106777,64303,111267,46335,61695,127742,123137,52482,109228,65795,124671,95939,103691,120560,88875,125688,125182,67838,64256,118501,116464,110334,124659,114439,88326,66814,101650,124671,123125,109300,121605,89353,127743,67333,123125,101055,99581,123135,124671,113919,100092,80644,126207,128255,124160,94453,116478,119962,90878,48897,100103,119050,65792,124672,111364,125183,73569,100606,76547,32765183,32765183,32895743,32761072,32739585,32737026,32739583,32739579,32764670,32741641,32760070];
        }
        if (key < 156) {
            return [128255,79105,99622,48382,96031,118519,124162,101118,93452,116899,64767,65278,122631,128766,65277,102640,66297,100605,101131,94507,71513,127743,43776,108793,108224,59152,109806,127743,66302,117972,108803,55571,93407,127742,82699,70919,100094,98602,70398,124670,125142,121603,62722,86237,88879,98566,72435,119566,108820,60693,102143,118981,57095,120044,88891,64338,46356,61704,127230,124160,54018,66808,67835,124662,65282,109834,112874,111373,122082,124654,67328,64766,105216,108778,109840,118445,118526,91907,66303,111383,124671,117910,103661,124672,94475,127742,70405,117993,68348,98566,123134,124671,113917,98558,83215,126207,128254,124665,89337,115919,68351,90369,49920,104226,124668,66302,125180,113907,125183,123648,100096,78600,32765182,32765180,32895743,32753392,32740607,32738571,32739581,32737534,32764158,32746765,32763648];
        }
        return [128255,80130,119549,47873,112405,114423,125662,100608,100101,69878,64767,64768,126720,128255,64255,95005,63231,99582,107274,116974,117514,127741,44287,105714,76020,67892,101104,127744,65790,95960,110849,65827,77028,127224,88841,75016,99588,120538,69888,124159,104192,123650,64257,68866,113432,102147,66305,127232,119556,71979,102142,89328,61185,110343,119553,106778,57118,66306,126716,124671,55558,63231,65792,119966,66882,115466,102139,118527,107254,115880,67838,64255,105720,98018,118441,76519,118010,93956,66302,123644,124670,64314,94444,125182,100616,127230,73489,106758,66811,102179,122609,124672,112895,98047,91407,126202,127741,121598,86266,91341,68345,91391,50432,122123,123137,65791,123641,107791,125183,124159,100625,83216,32764668,32763638,32895743,32745714,32740606,32744721,32738559,32737025,32763646,32753931,32764156];
    }
    if (key < 168) {
        if (key < 162) {
            if (key < 159) {
                if (key < 158) {
                    return [128255,81667,118515,48900,123643,110324,108784,101121,103185,65280,64767,65279,127231,128253,64255,110304,63231,99074,112905,108228,123137,126714,44305,99054,70386,95017,93422,128253,65280,76010,111868,84247,63217,123648,93962,79624,102164,101557,70399,124158,104700,125185,65275,70389,126209,104197,67327,127743,122113,94511,101630,81719,62180,114426,120574,120581,72986,67877,125179,124664,59148,63233,66302,70388,101154,121095,100119,118489,102653,71453,67328,64260,102145,83162,74486,64254,115450,96503,65790,122103,124159,94517,84724,124671,105224,126695,82719,110313,64767,120588,115360,125183,112894,98045,99594,123649,126715,121083,83708,65791,65279,91392,50944,128249,124160,65791,120537,115979,125183,124160,109845,91917,32763113,32759038,32895743,32739070,32740095,32753932,32738561,32738054,32763131,32760068,32762620];
                }
                return [128255,83716,112375,51454,121573,104690,101118,102147,112392,65821,64767,65278,127233,127227,64332,94417,63231,100620,118023,78065,124159,124111,53575,90366,63743,116483,84713,127229,65790,65274,110324,96534,56056,124152,99593,84236,112921,63744,70398,123645,103166,126205,63243,65282,127231,107268,67399,127744,123068,119046,101119,110361,48379,111854,120063,123644,86815,87344,123127,121094,65812,64264,65789,64784,119040,125189,112397,99011,101630,86853,67839,66838,103163,64250,69877,63745,112900,92409,65279,118035,124157,122115,79094,124671,109830,114411,99082,99067,64776,127215,66816,125182,112383,97023,105226,124674,124664,119007,82173,65790,65279,91906,51451,125159,124673,65790,101040,122111,125183,124670,121095,99088,32751857,32758524,32895743,32738558,32740096,32760575,32739588,32741655,32761047,32762622,32761090];
            }
            if (key < 160) {
                return [128255,86279,108274,50935,108198,98026,100605,104201,116999,81227,64767,64767,128256,125177,103694,70907,63232,107286,122117,70908,124158,99585,90426,89853,63742,118508,73450,126207,65281,62719,104690,108300,52474,120537,104713,90895,126200,64336,69891,122605,102652,125182,69434,66816,127231,109827,104219,128255,88805,122624,101116,123646,46341,103146,120061,122080,103177,112393,119031,124672,76567,68909,64770,73561,119550,128258,119563,68345,101117,122627,67838,78642,101117,61686,64772,64778,115461,89345,65279,128255,123136,124158,74487,124671,113411,104184,104680,97007,69372,119050,67385,124671,112382,97023,110857,126208,121080,102668,81149,65290,65279,93444,49410,112914,125692,65279,60657,122077,125183,124160,125182,107789,32744696,32756958,32895743,32738045,32740605,32760574,32742154,32753933,32740607,32762114,32762625];
            }
            if (key < 161) {
                return [128255,90378,101620,46851,62713,87279,99583,109328,121066,120070,64767,64767,128765,122101,111339,68858,63744,119046,125187,69370,123641,100635,120573,88827,63231,108765,62702,126208,66317,62727,98037,114952,49917,101111,109832,99084,122623,105760,71935,113357,101117,124673,99622,67324,127231,111870,118524,128255,75503,123130,99583,123098,49402,92396,119039,106213,108282,117499,114899,125183,88855,92457,66333,119561,119039,129792,125698,65278,100094,124671,67329,104736,100093,57084,67330,70483,118534,90363,65279,128255,123646,123647,70394,124671,115459,100608,92882,88806,67865,124678,97072,124671,111871,97023,115976,126719,117495,109311,80126,71009,65278,96005,50964,122631,124155,65277,53502,104647,125183,124671,124674,114945,32741118,32740089,32895743,32737023,32739581,32760072,32747789,32761086,32740628,32763649,32763648];
            }
            return [128255,96016,95994,48895,59645,79091,99583,118029,110278,123649,64767,64773,127742,116980,101061,66305,64253,122630,127234,66811,120570,114967,119509,86782,63231,91362,54005,126721,73515,66893,92926,119560,48894,97046,114440,105739,122633,122623,71931,87764,100097,125696,119553,65793,127230,111354,117003,128255,67322,120562,99590,104147,46851,82684,119036,92887,105709,115360,92356,125183,101133,113936,81726,124671,119038,130303,127233,64767,99585,124671,68350,121601,99070,55550,68859,113427,122114,88320,65279,128255,123135,123648,67835,124671,117509,101118,69901,76025,81206,128255,122113,124671,111870,97025,120582,126719,113387,109296,79615,121092,64767,99082,61762,126722,122101,64268,52989,76014,125183,124671,126209,115963,32740603,32737034,32895743,32737023,32738559,32764672,32754956,32760582,32751383,32764671,32764159];
        }
        if (key < 165) {
            if (key < 163) {
                return [128255,104713,93431,48891,58622,72946,99584,125187,81126,124671,64774,67876,127232,111343,71455,67324,63230,126210,128768,64766,118020,127232,97990,86271,63231,76528,48889,127742,96043,106766,92417,124165,48383,108831,119047,111881,127744,122623,69891,65844,101121,126206,120565,66814,126719,108790,123135,128254,64766,113906,103179,81639,48927,81137,117503,72429,96488,66906,62189,125183,108301,122601,113933,124671,118525,130303,128255,64770,100623,124671,67839,122602,98559,55040,66816,123646,123649,88827,65279,128255,123134,124158,65790,124671,120580,100606,77134,72949,109339,128255,123135,124670,111359,98049,124163,126718,103110,101614,79615,123648,64767,104713,96045,128255,116977,70983,51967,67328,125183,124671,127232,113899,32738556,32742690,32895743,32737029,32738564,32765183,32761605,32764160,32763648,32764671,32764159];
            }
            if (key < 164) {
                return [128255,109834,89336,46847,58111,66291,100098,127231,68345,124669,68392,86842,127744,103153,87838,65791,62718,127742,129279,64255,120572,127737,68844,86271,63231,68849,45820,127230,118537,114440,93440,127232,48383,125187,123141,117001,128254,122623,71996,92984,102140,125694,115417,66303,126719,104186,123137,127741,64256,107276,109324,69372,65381,73974,117501,63234,84713,113426,52991,125182,115467,111301,121091,124671,117503,130302,128254,66313,108831,124671,67852,111884,98557,55549,67319,123135,124672,86787,65279,128255,122591,123646,65276,124670,123136,100093,117506,67835,123649,128255,123135,124158,111361,99073,126199,126207,73965,92880,79618,124159,64770,109830,119555,128255,109799,107805,51969,67841,125183,124671,127743,103626,32737023,32760583,32895742,32740105,32741132,32765183,32764671,32764670,32764155,32764671,32764160];
            }
            return [128255,115463,85754,46847,58111,60156,101659,127232,65277,123648,89401,117003,128254,95995,103709,65792,62209,127229,129278,64254,119030,124665,59129,86268,63234,61692,44287,126717,123646,119037,93953,127745,48382,127231,126208,122120,127743,122625,103207,122112,100616,125182,95947,66303,126719,101630,124158,126722,64768,113919,115976,67830,117515,69372,116477,64770,73447,123137,52993,124670,121610,81644,123133,124671,117503,129791,127744,71420,125183,124671,74529,118534,97534,54523,63227,123135,125183,88843,65294,128255,106158,123134,63743,124148,123649,99072,119044,65789,124668,128255,123135,123645,112384,100098,121978,126207,64770,68855,81155,124159,66332,113414,121584,128255,97537,123136,52994,68862,125182,124670,127743,76533,32737028,32764671,32895230,32745223,32747784,32765183,32764671,32764158,32762106,32764670,32764671];
        }
        if (key < 166) {
            return [127744,44799,51967,65308,89343,46339,112383,47360,70404,45823,122585,107785,74495,97549,54015,113418,54527,101167,100095,57619,54016,62724,63742,119552,90879,86783,52991,130815,97025,63231,59647,75007,50525,63236,63744,47359,46847,81201,114956,50986,46849,47359,59648,109325,56714,97536,45823,121085,46889,52991,116463,72436,120572,64869,46847,63231,46848,123647,72022,76122,84755,111374,58123,61183,95999,112391,104191,95490,62220,54015,48387,47876,61695,48895,84224,113931,65279,88338,45836,45823,62719,62207,88338,72965,74023,67327,46356,50946,62207,102655,105207,86265,68864,46847,46847,63795,111363,70911,54019,76032,58111,58623,83712,42753,47359,49922,60159,114431,54528,51455,44311,110860,2595582,33157887,32604928,32234239,32867613,32605439,32079103,32472831,31949567,511232,391424];
        }
        if (key < 167) {
            return [128255,44799,51967,80171,89345,48383,112383,47873,72974,45823,103098,112905,74495,104703,54015,119038,54536,125699,100095,67858,54529,65391,63232,120063,90878,86785,52995,130815,98048,63231,59648,75007,98606,65879,64256,47359,46847,106776,121600,73018,47872,47360,60160,116489,127747,98048,45823,120063,68454,52991,108263,66813,119028,117001,46847,63231,47358,123647,116489,122624,94993,119045,64270,61208,95999,116486,104191,97026,68948,54015,50440,50435,61695,48895,84736,120064,65280,98051,52613,45823,62719,62235,98063,76054,94490,67328,57126,52481,62223,102656,101164,83198,69376,46847,46847,90429,113412,70911,56067,76542,58111,58623,84222,43772,47359,51456,60159,114433,55038,51463,56572,117511,2595072,33157888,32605440,32234239,32882967,32605442,32079103,32472831,31949567,511747,391934];
        }
        return [128255,44801,51967,102676,90368,48381,112383,48909,80662,45824,67833,118023,74495,104654,54015,118519,59222,127743,100130,77587,55591,122627,63747,120063,90368,87809,55047,130815,98559,63231,60165,75007,122628,110869,64762,47359,46847,119559,122111,103186,48382,47873,60672,121607,129790,98562,45823,120061,121096,52991,95943,65790,113349,122113,46847,63231,46847,123647,121600,123137,104207,122110,71946,74024,95998,120052,104192,98561,112404,54015,55073,52479,61742,48895,85251,120577,65793,100062,121098,45824,62719,76624,106252,87841,108304,67839,77076,53497,70489,103165,124165,82688,69888,46847,46847,122113,115972,70913,58104,76038,58111,58623,83712,42239,47362,51964,60160,115455,54525,55570,55075,121604,2595584,33158399,32605984,32234239,32895233,32606986,32079103,32472831,31949567,513793,391423];
    }
    if (key < 174) {
        if (key < 171) {
            if (key < 169) {
                return [128255,45826,51967,113419,90882,47357,112383,56094,92431,46336,64767,122115,74495,79577,54016,114383,103714,127743,118032,87825,76088,124671,65796,120064,90880,88833,59154,130815,98570,63231,63328,75007,125187,122112,62206,47359,46847,123655,122111,112907,47869,48902,61185,125699,129278,100103,45823,119036,125700,52991,67322,65278,83691,123136,46847,63231,46847,123646,122112,124142,112396,121596,77583,95025,95487,114400,104703,99587,123137,54015,72471,52469,85825,48895,87307,121600,66818,83175,126722,46335,62719,118020,112907,105219,116997,67842,87827,50437,116488,102147,127232,83198,70400,46849,46849,123135,118527,71938,54523,79619,58126,58624,84223,42239,48909,50505,60670,115455,53503,65312,73430,124161,2596097,33158399,32622867,32234239,32896254,32612620,32079103,32472836,31949567,514817,391423];
            }
            if (key < 170) {
                return [128255,47357,51967,119560,92417,46334,112383,71960,100626,46852,64767,124162,74495,60156,54532,89815,121605,127743,126720,97041,105246,124671,68366,120577,91392,89862,68907,130815,104217,63232,112908,75008,127231,122624,61693,47359,46848,127652,122113,119049,46847,52501,62215,127745,128768,104201,45823,117494,128257,52991,64767,64766,73467,123647,46847,63231,46847,123136,122624,115363,119049,120046,85797,120581,95487,98509,104704,101635,124159,54016,84754,47359,119560,48896,93449,122112,68358,70902,128257,46338,62743,120577,119050,107216,120068,69372,98064,53592,121088,104194,127743,82690,70912,47906,47889,123136,118527,73480,52493,81650,65881,59139,84223,42239,56091,88351,60160,115458,53503,82204,52515,125184,2597113,33158398,32633088,32234239,32895743,32619274,32079103,32475423,31949567,515840,391423];
            }
            return [128255,46334,51967,124165,93440,45823,112383,84755,110344,49430,64767,125698,74496,58623,57097,69424,124674,127743,127232,106253,121092,124671,76054,121600,91904,93449,91423,130815,117517,63745,119554,75521,127228,123135,60671,47369,47361,81113,123123,124165,46847,63773,66320,128765,129226,109318,45823,112863,129278,52991,64767,64254,71422,123647,46847,63232,46850,123647,123137,68364,124165,111277,105231,123647,95488,72942,105215,103686,124158,54527,94481,47359,124160,49414,98575,122624,71955,66342,129278,47879,75095,121600,124676,83175,122626,67840,106766,99096,121601,105730,127743,84220,71426,65811,57114,123642,118524,78105,59748,75007,111891,61194,84223,42239,70438,104717,60671,116993,53503,97036,70877,125693,2594048,33157887,32633599,32234239,32895743,32624903,32079108,32491795,31949568,516352,391423];
        }
        if (key < 172) {
            return [128255,45938,51967,127234,93956,45823,112383,94993,114931,61208,64767,127231,75007,58623,62239,94491,126209,127743,127743,113419,123649,124671,87832,122112,92421,98575,107796,130815,124674,64772,121090,76542,125665,123136,60675,52584,48385,61668,116909,127234,46853,79125,75058,127739,102035,112902,45826,96498,128684,52991,64767,63743,70909,123648,46847,63744,48452,123646,124160,75012,127234,69364,113416,123648,96000,64253,105216,107276,123639,54527,103695,47360,124672,52985,106759,123136,82206,86300,128738,51996,120071,122112,127235,70947,124161,68357,114309,111883,122623,107268,127743,82687,72963,76051,70933,120988,116986,91406,111375,75011,122116,66838,84222,42316,90389,111883,60675,118018,53503,103696,53653,124666,2594561,33157887,32633599,32234239,32895743,32628997,32081691,32502016,31950084,516862,391423];
        }
        if (key < 173) {
            return [128255,104736,51967,128767,96516,45824,112383,104207,108725,74004,64767,127230,75008,58628,78643,108824,127231,127743,127743,119560,124671,124670,100624,122623,95492,106759,118537,130815,126209,67337,122625,76035,110219,123648,62717,106269,49480,47871,74999,128768,50047,90386,101138,125685,46847,116482,47458,89892,86203,52991,64767,63743,69886,124159,46852,64255,83745,123135,124671,77557,128768,63743,118023,124159,96511,63231,105727,113931,119445,54530,111884,47889,125182,49922,110844,123647,98068,101170,113790,66839,124159,122613,129278,89393,125185,71435,52062,118024,122620,109823,127743,82687,75016,86291,82196,70464,114427,99100,119559,77074,124672,78641,83712,81718,101647,118025,62719,119553,53503,112410,130149,122096,2595606,33157887,32633599,32234239,32895743,32632062,32096013,32502527,31952634,516351,391423];
        }
        return [128254,121609,51969,128764,99075,46345,112383,112396,70902,84756,64767,126718,75520,61213,105235,121600,127225,127743,127743,124165,124669,124159,109328,122622,98056,110859,123651,130815,127232,72488,123649,78087,51064,124159,61694,121607,86809,47870,70936,129275,115470,100112,110857,120565,46850,118011,98098,108782,51582,52991,64767,63743,69376,124158,49479,64255,101136,123135,124671,72527,129276,63754,122117,124157,96512,63234,105727,120070,65380,56086,118537,57194,124670,51450,109282,123647,108812,127194,47989,79123,124159,117400,128764,114889,126208,77610,100661,122629,121067,109827,127743,82688,79634,96492,92946,103714,112370,113923,123653,86825,125180,104212,84224,109846,109837,123141,62718,120575,53514,126178,51454,114371,2607364,33157887,32633599,32234239,32895743,32631548,32103176,32502527,31950078,516351,391423];
    }
    if (key < 177) {
        if (key < 175) {
            return [127743,126705,52990,127225,101136,51566,112383,119049,66306,95504,64767,126204,76032,76631,115464,122111,124158,127743,127743,127234,123643,124159,118027,122112,102668,116997,125683,130815,127743,93482,124668,82188,112877,124158,61203,125699,100113,47357,83782,127225,123142,108814,115976,115440,48468,115963,124164,100097,116465,52999,64767,63743,69887,123647,86305,64258,109837,123136,124670,113430,127736,69445,125185,123117,97025,64777,105727,123651,117000,67869,123654,111897,124159,48898,94452,123648,115461,108212,108271,89362,124159,64882,127223,87310,126718,99610,128258,125699,110872,111875,127743,83199,89362,86732,102671,121604,105722,115912,126720,108304,123645,114951,84740,121612,117002,126211,62205,120578,59190,111265,50964,83693,2609922,33157887,32633599,32234239,32895743,32630011,32107777,32502527,31949576,516351,391423];
        }
        if (key < 176) {
            return [127743,119539,52485,124151,109835,108311,112383,124166,67841,104207,64767,124667,76544,121595,120070,122112,123641,127743,127743,128767,121574,124159,124137,122624,109309,120064,119455,130815,127743,115464,123139,88862,103663,123647,71507,127744,109326,46360,120068,124150,126722,116490,120583,107756,91972,113912,126712,101147,109295,57151,64785,63747,69890,123647,103698,65799,117001,123647,124158,125183,124150,105241,126208,113922,98052,69938,105729,125697,121593,83221,127234,125187,124159,50429,88835,124158,118531,69866,100089,99088,124160,123622,123120,94999,126205,113410,129790,127744,123647,113924,127743,83199,99086,60670,110861,124159,103158,87778,127231,116916,122590,119046,87309,128260,122630,128256,61184,122112,87368,63209,61707,74482,2611458,33157887,32633599,32234239,32895743,32627958,32108799,32502527,31954186,516351,391422];
        }
        return [127743,113361,55639,120051,115975,120581,112383,127746,68859,112397,64767,122618,77076,119551,123652,122624,120567,127743,127743,128764,108738,124144,112808,123136,108284,120574,70369,130815,127743,120066,125181,104730,95469,123646,114448,128253,117002,59157,122623,119538,128254,122119,124655,98027,127224,110326,123099,115464,101100,89896,74053,65813,71423,123646,113420,69952,122119,123647,123624,125183,119538,118535,126717,115353,100614,96037,106751,126721,118523,94483,128767,127231,124133,49410,90877,123645,120580,59132,97005,107790,124611,110780,115415,107277,125180,114866,129274,128253,123646,116482,127743,83199,106764,60211,118026,124159,98565,72956,127228,78587,105707,122627,94480,130812,126211,128764,61700,122624,124652,51966,67793,67846,2612994,33157887,32633599,32234239,32895743,32623349,32108800,32502527,31959817,516351,390911];
    }
    if (key < 178) {
        return [127743,89846,100640,113896,120066,123648,112383,129279,66813,119561,64776,120056,87831,119541,126209,123135,116466,127743,127743,127225,77525,116387,68340,123647,106735,120057,55033,130815,127742,121598,124155,118481,86252,123135,123137,127226,122631,70398,122623,112881,127741,126211,116382,87785,123636,105718,104710,120066,91370,110860,109849,77106,71433,123134,120072,103198,126212,123647,111806,125183,112879,122624,125684,63288,104201,115466,106751,127744,116467,104721,128764,127230,110752,51026,89846,122592,123136,57598,87784,115468,93891,76539,94914,114435,123643,75513,126711,127226,123135,118017,127743,83203,113416,86866,123654,124158,101617,71423,125689,76536,95507,124649,103181,129185,128256,127226,64251,123136,114867,51455,44287,71420,2614530,33157887,32633599,32234239,32895743,32618225,32109311,32502527,31964934,516351,390911];
    }
    if (key < 179) {
        return [127743,85273,117515,102084,121600,124158,112383,129275,65790,124678,69405,116467,100120,114417,127216,123136,109796,127743,127743,124151,56059,69465,62716,123638,98548,116969,51966,130815,127230,121057,122112,94939,76522,123134,124157,124662,126723,69874,122622,105707,126714,128257,66802,76523,118002,101113,108223,121599,80616,117513,123132,103202,76562,122622,124677,119011,128768,123647,78587,125183,104684,123129,119983,92475,109319,121073,106753,128255,110331,113934,127225,126714,62246,93499,85250,106676,123648,57085,76009,122120,63271,74476,63723,116414,121583,72440,122612,124665,123135,119039,127743,85271,118023,129278,127235,123647,94460,71423,122608,72959,105723,113311,110346,81082,128765,124663,62249,123647,76006,51456,44287,69878,2616065,33157887,32633599,32234239,32895743,32611061,32109310,32502527,31968518,516353,390911];
    }
    return [127743,98621,123654,71891,122106,123644,112383,127225,65282,128257,84766,110324,112913,107250,119441,123642,95974,127742,127742,120050,54013,115472,61183,118938,92927,105714,51455,130815,126717,105677,122620,76541,65771,122621,123117,120044,128767,63215,122111,95465,124150,129276,60166,66282,111345,98045,75471,121590,68839,122628,121596,121092,86322,122109,127745,104633,129276,123647,76622,125183,94956,120060,79058,123133,113413,113916,107777,128255,108279,121611,124149,124147,82255,124161,86783,68353,124153,56061,64743,126724,83782,64779,53502,83186,113305,68862,116977,121589,123133,119042,127742,97576,122115,128761,129279,123646,92920,71424,114889,72959,103662,64250,115973,45816,127737,120563,83793,123647,63221,51965,44287,65268,2617088,33157887,32633599,32234239,32895742,32605950,32108798,32502526,31972099,517376,390911];
}
