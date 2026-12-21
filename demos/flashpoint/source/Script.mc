import Toybox.Lang;

const SOLDIER = 0;
const TROOPER = 1;
const DRONE = 2;
const BARREL = 3;
const CRATE = 4;
const GATE = 5;
const BOSS = 6;

// The level's events in order: [camera x that triggers it, kind, x, y above the ground].
// Barrels and crates stand at a level x. The rest walk or fly in, x pixels beyond the right edge.
// A GATE holds the camera and the script until every enemy on screen is down.
module Script {
    function events() as Array<Array<Number>> {
        return [
            [0, BARREL, 520, 0], [0, BARREL, 700, 0], [0, CRATE, 742, 0],
            [0, SOLDIER, 0, 0], [0, SOLDIER, 60, 0], [40, SOLDIER, 30, 0],
            [150, SOLDIER, 0, 0], [170, SOLDIER, 20, 0], [190, SOLDIER, 70, 0], [230, DRONE, 40, 150],
            [300, GATE, 0, 0],
            [320, SOLDIER, 0, 0], [330, SOLDIER, 50, 0], [340, SOLDIER, 95, 0], [350, SOLDIER, 140, 0],

            [500, BARREL, 1030, 0], [500, BARREL, 1070, 0], [560, TROOPER, 0, 0], [580, SOLDIER, 30, 0], [600, SOLDIER, 80, 0],
            [660, GATE, 0, 0],
            [700, BARREL, 1250, 0], [700, BARREL, 1292, 0], [700, BARREL, 1334, 0], [760, SOLDIER, 0, 0], [770, SOLDIER, 44, 0],
            [780, SOLDIER, 88, 0], [790, SOLDIER, 132, 0], [800, DRONE, 30, 170], [820, DRONE, 160, 130],
            [900, GATE, 0, 0],

            [1080, BARREL, 1640, 0], [1080, CRATE, 1690, 0], [1130, SOLDIER, 0, 0], [1140, SOLDIER, 50, 0], [1160, TROOPER, 20, 0],
            [1240, GATE, 0, 0],
            [1300, BARREL, 1840, 0], [1300, BARREL, 1885, 0], [1300, BARREL, 1930, 0], [1300, BARREL, 1975, 0],
            [1400, SOLDIER, 0, 0], [1405, SOLDIER, 40, 0], [1410, SOLDIER, 80, 0], [1415, SOLDIER, 120, 0], [1420, SOLDIER, 160, 0],
            [1430, SOLDIER, 200, 0], [1440, TROOPER, 60, 0], [1450, TROOPER, 200, 0], [1460, DRONE, 100, 160],
            [1520, GATE, 0, 0],
            [1640, BARREL, 2200, 0], [1640, BARREL, 2245, 0], [1720, SOLDIER, 0, 0], [1730, SOLDIER, 50, 0], [1740, DRONE, 0, 170],
            [1750, DRONE, 90, 130], [1760, DRONE, 180, 180],
            [1900, GATE, 0, 0],

            [2020, BARREL, 2560, 0], [2020, BARREL, 2602, 0], [2060, SOLDIER, 0, 0], [2070, SOLDIER, 40, 0], [2080, SOLDIER, 80, 0],
            [2090, SOLDIER, 120, 0], [2100, SOLDIER, 160, 0], [2110, SOLDIER, 200, 0], [2120, TROOPER, 100, 0],
            [2200, GATE, 0, 0],
            [2320, BARREL, 2850, 0], [2320, BARREL, 2892, 0], [2320, BARREL, 2934, 0], [2360, SOLDIER, 0, 0], [2370, SOLDIER, 45, 0],
            [2380, TROOPER, 90, 0], [2390, SOLDIER, 150, 0], [2400, DRONE, 60, 150], [2410, DRONE, 200, 180],
            [2560, GATE, 0, 0],

            [2985, BOSS, 0, 0]
        ];
    }
}
