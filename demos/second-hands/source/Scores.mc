import Toybox.Application;
import Toybox.Lang;

// The best run of each chapter, as [score, accuracy percent], kept apart for each level.
module Scores {
    const NONE = [0, 0] as Array<Number>;

    function key(chapter as Number, hard as Boolean) as String { return (hard ? "hard" : "normal") + chapter; }

    function best(chapter as Number, hard as Boolean) as Array<Number> {
        var saved = Application.Storage.getValue(key(chapter, hard));
        return saved instanceof Array && saved.size() == 2 ? saved as Array<Number> : NONE;
    }

    // True when the score is a new best. The best accuracy can come from another run.
    function save(chapter as Number, hard as Boolean, score as Number, percent as Number) as Boolean {
        var old = best(chapter, hard), better = score > old[0];
        if (better || percent > old[1]) {
            Application.Storage.setValue(key(chapter, hard), [better ? score : old[0], percent > old[1] ? percent : old[1]]);
        }
        return better;
    }

    function stars(percent as Number) as Number {
        return percent >= 95 ? 5 : percent >= 85 ? 4 : percent >= 70 ? 3 : percent >= 50 ? 2 : percent > 0 ? 1 : 0;
    }
}
