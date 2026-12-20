import Toybox.Lang;
import Toybox.System;

// Lantern slice trace: the Lantern bench again (its classes are compiled into
// MJ Probe by the lanterncamera bench), timing every renderSlice: when it
// started after the recenter, the gap since the previous slice, and its own
// work. Lines are "#S slice trial=N since=ms gap=ms work=ms face=K", so the
// bench's "#B sample" lines stay comparable.
class LanternTraceView extends LanternView {
    var mSliceAt = 0;
    function initialize() { LanternView.initialize(); }
    function renderSlice() {
        var t0 = System.getTimer();
        LanternView.renderSlice();
        var t1 = System.getTimer();
        System.println("#S slice trial=" + mTrial + " since=" + (mStart == null ? -1 : t0 - mStart) + " gap=" + (mSliceAt == 0 ? 0 : t0 - mSliceAt) + " work=" + (t1 - t0) + " face=" + mFace);
        mSliceAt = t0;
    }
}
