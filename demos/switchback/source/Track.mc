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
    // The same for the mountain the road lies on.
    var lands as Array<Float>;
    // One metre to the right of the road.
    var acrossX as Array<Float> = [] as Array<Float>;
    var acrossY as Array<Float> = [] as Array<Float>;
    // The quick way round: metres right of the middle, and metres a second.
    var line as Array<Float>;
    var pace as Array<Float>;
    // Metres from the middle to what a car runs into, by section.
    var roomLeft as Array<Float>;
    var roomRight as Array<Float>;
    // By section: kind, place in half ribbons right of the middle, metres over the road's slope and tint of each wall, and kind, place, turn from the road and metres over its slope of each thing.
    var walls as Array<Array<Numeric> >;
    var things as Array<Array<Numeric> >;
    var flags as Array<Number>;
    // For each family of flat pictures: which to use for each pair of slants.
    var slants as Array<Array<Number> >;
    var tints as Array<Number>;
    // By section: where lamps are mirrored in the road, in half ribbons right of the middle.
    var shines as Array<Array<Float> > = [] as Array<Array<Float> >;
    var views as Array;
    var cars as Array;
    var matrices as Array<Array<Array<Float> > > = [] as Array<Array<Array<Float> > >;

    function initialize() {
        var data = WatchUi.loadResource(Rez.JsonData.Track) as Array;
        xs = singles(data[0] as Array<Numeric>);
        ys = singles(data[1] as Array<Numeric>);
        hs = singles(data[2] as Array<Numeric>);
        headings = singles(data[3] as Array<Numeric>);
        bends = singles(data[4] as Array<Numeric>);
        banks = singles(data[5] as Array<Numeric>);
        var families = data[6] as Array<Array<Array<Numeric> > >;
        for (var i = 0; i < families.size(); i++) {
            var made = [] as Array<Array<Float> >;
            for (var k = 0; k < families[i].size(); k++) { made.add(singles(families[i][k])); }
            matrices.add(made);
        }
        line = singles(data[7] as Array<Numeric>);
        pace = singles(data[8] as Array<Numeric>);
        roomLeft = singles(data[9] as Array<Numeric>);
        roomRight = singles(data[10] as Array<Numeric>);
        walls = data[11] as Array<Array<Numeric> >;
        things = data[12] as Array<Array<Numeric> >;
        for (var i = 0; i < walls.size(); i++) {
            for (var k = 1; k < walls[i].size(); k += 4) {
                walls[i][k] = walls[i][k].toFloat();
                walls[i][k + 1] = walls[i][k + 1].toFloat();
            }
            for (var k = 0; k < things[i].size(); k += 4) {
                things[i][k + 1] = things[i][k + 1].toFloat();
                things[i][k + 2] = things[i][k + 2].toFloat();
                things[i][k + 3] = things[i][k + 3].toFloat();
            }
        }
        flags = data[13] as Array<Number>;
        tints = data[14] as Array<Number>;
        views = data[15] as Array;
        lands = singles(data[16] as Array<Numeric>);
        slants = data[19] as Array<Array<Number> >;
        cars = data[17] as Array;
        var some = data[18] as Array<Array<Numeric> >;
        for (var i = 0; i < some.size(); i++) { shines.add(singles(some[i])); }
        for (var i = 0; i < NODES; i++) {
            acrossX.add(Math.cos(headings[i]).toFloat());
            acrossY.add(-Math.sin(headings[i]).toFloat());
        }
    }

    // JSON gives doubles, and one of those makes all the arithmetic it touches about 20 times slower.
    static function singles(from as Array<Numeric>) as Array<Float> {
        var out = new [from.size()] as Array<Float>;
        for (var i = 0; i < from.size(); i++) { out[i] = from[i].toFloat(); }
        return out;
    }
}
