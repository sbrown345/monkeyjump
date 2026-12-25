import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

const ROOFED = 1;
const VILLAGE = 2;

// The circuit, a node every 4 m. Two nodes make a section, which is what is drawn and what scenery stands on.
class Track {
    var xs as Array<Float>;
    var ys as Array<Float>;
    var hs as Array<Float>;
    var headings as Array<Float>;
    // Radians to the right for each metre.
    var bends as Array<Float>;
    // Rise for each metre to the right.
    var banks as Array<Float>;
    // The same for the mountain the road lies on, along the map's two sides.
    var landX as Array<Float> = [] as Array<Float>;
    var landY as Array<Float> = [] as Array<Float>;
    // One metre to the right of the road.
    var acrossX as Array<Float> = [] as Array<Float>;
    var acrossY as Array<Float> = [] as Array<Float>;
    // The quick way round: metres right of the middle, and metres a second.
    var line as Array<Float>;
    var pace as Array<Float>;
    // Metres from the middle to what a car runs into, by section.
    var roomLeft as Array<Float>;
    var roomRight as Array<Float>;
    // By section, packed as art/bake.py's pieces() says.
    var pieces as Array<Array<Number> >;
    var flags as Array<Number>;
    // For each family of flat pictures: which picture is nearest, by cell of the table of slants.
    var slants as Array<Array<Number> >;
    var tints as Array<Number>;
    var views as Array;
    var cars as Array;
    var carShade as Array;
    // For each family, each picture's height / the length of the square's left edge.
    var stretches as Array<Array<Numeric> >;

    function initialize() {
        var data = WatchUi.loadResource(Rez.JsonData.Track) as Array;
        xs = singles(data[0] as Array<Numeric>);
        ys = singles(data[1] as Array<Numeric>);
        hs = singles(data[2] as Array<Numeric>);
        headings = singles(data[3] as Array<Numeric>);
        bends = singles(data[4] as Array<Numeric>);
        banks = singles(data[5] as Array<Numeric>);
        stretches = data[6] as Array<Array<Numeric> >;
        line = singles(data[7] as Array<Numeric>);
        pace = singles(data[8] as Array<Numeric>);
        roomLeft = singles(data[9] as Array<Numeric>);
        roomRight = singles(data[10] as Array<Numeric>);
        pieces = data[11] as Array<Array<Number> >;
        flags = data[12] as Array<Number>;
        tints = data[13] as Array<Number>;
        views = data[14] as Array;
        var lands = data[15] as Array<Numeric>;
        cars = data[16] as Array;
        carShade = data[18] as Array;
        slants = data[17] as Array<Array<Number> >;
        for (var i = 0; i < NODES; i++) {
            var x = Math.cos(headings[i]).toFloat();
            var y = -Math.sin(headings[i]).toFloat();
            var land = lands[i].toFloat();
            acrossX.add(x);
            acrossY.add(y);
            landX.add(x * land);
            landY.add(y * land);
        }
    }

    // JSON gives doubles, and one of those makes all the arithmetic it touches about 20 times slower.
    static function singles(from as Array<Numeric>) as Array<Float> {
        var out = new [from.size()] as Array<Float>;
        for (var i = 0; i < from.size(); i++) { out[i] = from[i].toFloat(); }
        return out;
    }
}
