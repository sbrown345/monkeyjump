import Toybox.Lang;
import Toybox.System;

// The last inputs before the game was left, for the log: the watch says nothing about why an app went away.
module Trail {
    const KEPT = 10;
    var mWhat as Array<String> = [] as Array<String>;
    var mWhen as Array<Number> = [] as Array<Number>;

    function add(what as String) as Void {
        mWhat.add(what);
        mWhen.add(System.getTimer());
        if (mWhat.size() > KEPT) {
            mWhat = mWhat.slice(1, null);
            mWhen = mWhen.slice(1, null);
        }
    }

    function print(event as String) as Void {
        var now = System.getTimer();
        var line = "#E " + event + " at=" + now + " after";
        for (var i = 0; i < mWhat.size(); i++) { line += " " + mWhat[i] + "-" + (now - mWhen[i]); }
        System.println(line);
    }
}
