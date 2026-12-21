import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

class Meadow {
    private const MAP_CENTER = 320.0;
    private const TEXELS_PER_UNIT = 32.0;

    private var mMap as Graphics.BufferedBitmap;
    private var mTransform as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mMatrix as [Float, Float, Float, Float, Float, Float] = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0];
    private var mOptions as { :transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode };

    function initialize(map as WatchUi.BitmapResource) {
        mMap = Graphics.createBufferedBitmap({
            :width => map.getWidth(), :height => map.getHeight(), :colorDepth => 16
        }).get() as Graphics.BufferedBitmap;
        mMap.getDc().drawBitmap(0, 0, map);
        mOptions = { :transform => mTransform, :filterMode => Graphics.FILTER_MODE_POINT };
    }

    function draw(dc as Graphics.Dc, camera as Camera, firstRow as Number, turning as Boolean) as Void {
        var width = dc.getWidth();
        var center = camera.center;
        var c = camera.c;
        var s = camera.s;
        var u = MAP_CENTER + TEXELS_PER_UNIT * camera.x;
        var v = MAP_CENTER - TEXELS_PER_UNIT * camera.z;
        var camRight = c * u + s * v;
        var camForward = s * u - c * v;
        var cameraHeight = CAMERA_HEIGHT * TEXELS_PER_UNIT;
        var matrix = mMatrix;
        var transform = mTransform;
        var options = mOptions;
        var map = mMap;
        var bottom = dc.getHeight() - HORIZON;
        var start = firstRow - HORIZON;
        var bands = turning ? 12 : 18;
        while (bottom > start) {
            var top = bottom * (bands - 1) / bands;
            if (top < start) { top = start; }
            var across = (top + bottom) / (2.0 * cameraHeight);
            var along = top * bottom / (FOCAL_LENGTH * cameraHeight);
            matrix[0] = across * c;
            matrix[1] = across * s;
            matrix[2] = center - across * camRight;
            matrix[3] = -along * s;
            matrix[4] = along * c;
            matrix[5] = HORIZON + top + bottom + along * camForward;
            transform.setMatrix(matrix);
            dc.setClip(0, HORIZON + top, width, bottom - top);
            dc.drawBitmap2(0, 0, map, options);
            bottom = top;
        }
        dc.clearClip();
    }
}
