import Toybox.Application;
import Toybox.Lang;

const STARS_KEY = "stars";

class StarJar {
    var taken as Array<Boolean> = [] as Array<Boolean>;
    var score as Number = 0;
    private var mOwn as Array<Boolean> = [] as Array<Boolean>;

    function initialize(all as Number) {
        var saved = Application.Storage.getValue(STARS_KEY) as Array<Boolean>?;
        var usable = saved != null && saved.size() == all;
        var full = usable && (saved as Array<Boolean>).indexOf(false) < 0;
        for (var i = 0; i < all; i++) { mOwn.add(usable && !full && (saved as Array<Boolean>)[i]); }
        putTourStarsBack();
    }

    function putTourStarsBack() as Void {
        taken = mOwn.slice(0, null);
        score = 0;
        for (var i = 0; i < taken.size(); i++) {
            if (taken[i]) { score++; }
        }
    }

    function take(star as Number, touring as Boolean) as Void {
        taken[star] = true;
        score++;
        if (touring) { return; }
        mOwn[star] = true;
        Application.Storage.setValue(STARS_KEY, mOwn as Array<Application.Storage.ValueType>);
    }
}
