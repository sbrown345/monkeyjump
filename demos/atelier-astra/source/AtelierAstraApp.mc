import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.Sensor;
import Toybox.System;
import Toybox.WatchUi;

(:debug)
const DIAGNOSTICS = true;
(:release)
const DIAGNOSTICS = false;

const HINT_W = 304;
const HINT_H = 72;
const HINT_MS = 7000;

class AtelierAstraApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var scene = new Gallery();
        return [scene, new Controls(scene)];
    }
}

class Controls extends WatchUi.InputDelegate {
    private var scene as Gallery;
    private var lastTouch as Number = -500;

    function initialize(view as Gallery) {
        InputDelegate.initialize();
        scene = view;
    }

    function onKeyPressed(e as WatchUi.KeyEvent) as Boolean {
        scene.inputUntil = System.getTimer() + 180;
        return false;
    }

    function onKey(e as WatchUi.KeyEvent) as Boolean {
        scene.inputUntil = 0;
        var key = e.getKey();
        if (key == WatchUi.KEY_DOWN) { scene.change(1); }
        else if (key == WatchUi.KEY_UP) { scene.awaken(); }
        else if (key == WatchUi.KEY_ENTER) { scene.light(); }
        else if (key == WatchUi.KEY_ESC) { System.exit(); }
        else { return false; }
        return true;
    }

    function onDrag(e as WatchUi.DragEvent) as Boolean {
        scene.inputUntil = e.getType() == WatchUi.DRAG_TYPE_STOP ? 0 : System.getTimer() + 80;
        return false;
    }

    function onSwipe(e as WatchUi.SwipeEvent) as Boolean {
        lastTouch = System.getTimer();
        var dir = e.getDirection();
        if (dir == WatchUi.SWIPE_LEFT) { scene.change(1); }
        else if (dir == WatchUi.SWIPE_RIGHT) { scene.change(-1); }
        else { scene.orbit(dir == WatchUi.SWIPE_UP ? 1 : -1); }
        return true;
    }

    function onTap(e as WatchUi.ClickEvent) as Boolean {
        lastTouch = System.getTimer();
        var xy = e.getCoordinates();
        scene.walk(xy[0], xy[1]);
        return true;
    }

    function onRelease(e as WatchUi.ClickEvent) as Boolean {
        if (System.getTimer() - lastTouch > 180) { return onTap(e); }
        return true;
    }
}

class Gallery extends WatchUi.View {
    var inputUntil as Number = 0;
    private var interacting as Boolean = false;
    var world as Number = 0;
    var angle as Number = 0;
    var target as Number = 0;
    var mood as Number = 0;
    var walker as Walker = new Walker();
    private var cam as Array<Float> = [];
    private var markKey as Number = -1;
    private var markX as Number = 0;
    private var markY as Number = 0;
    var row as Number = 0;
    private var key as Number = -1;
    private var turn as Number = 1;
    private var previous as Number = 0;
    private var flash as Number = -1000;
    private var shadowBuf as Graphics.BufferedBitmap;
    private var scoutCodes as Array<Number> = CANONICAL.slice(0, 256) as Array<Number>;
    private var charBuf as Graphics.BufferedBitmap;
    private var shadowPal as Array<Number> = livePalette();
    private var charPal as Array<Number> = livePalette();
    private var reflectionPal as Array<Number> = livePalette();
    private var reflectionKey as Number = -1;
    private var pair as Number = -1;
    private var beat as Boolean = false;
    private var ramps as Array<Number> = [];
    private var costumeId as Number = -1;
    private var litMood as Number = -1;
    private var decoding as Boolean = false;
    private var turned as Boolean = false;
    private var painted as Boolean = false;
    private var panorama as Graphics.BufferedBitmap;
    private var glass as Graphics.BitmapTexture;
    private var rim as Graphics.BufferedBitmap;
    private var shafts as Graphics.BufferedBitmap;
    private var rayCodes as Array<Number> = CANONICAL.slice(0, 128) as Array<Number>;
    private var rayFrame as Number = -1;
    var rayRow as Number = 0;
    var seals as Number = 0;
    var sealRows as Number = 0;
    private var original as Graphics.BufferedBitmap;
    private var draft as WatchUi.BitmapResource?;
    private var textures as Array<Graphics.BufferedBitmap> = [];
    private var paths as Array<ResourceId> = [];
    private var bands as Array<Number> = [];
    private var points as Array<Number> = [];
    private var tiltX as Array<Number> = [];
    private var tiltY as Array<Number> = [];
    private var tiltAt as Number = -10000;
    private var glossX as Number = 0;
    private var glossY as Number = 0;
    private var prism as Graphics.BufferedBitmap;
    private var lens as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var hint as Graphics.BufferedBitmap?;
    private var hintUntil as Number = 0;
    private var optics as {:transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode};

    function initialize() {
        View.initialize();
        panorama = Graphics.createBufferedBitmap({:width => 466, :height => 466, :colorDepth => 16}).get() as Graphics.BufferedBitmap;
        shadowBuf = Graphics.createBufferedBitmap({:width => 466, :height => 466, :palette => CANONICAL}).get() as Graphics.BufferedBitmap;
        scoutCodes[0] = 0;
        charBuf = Graphics.createBufferedBitmap({:width => 128, :height => 128, :palette => scoutCodes}).get() as Graphics.BufferedBitmap;
        prism = Graphics.createBufferedBitmap({:width => 144, :height => 32}).get() as Graphics.BufferedBitmap;
        optics = {:transform => lens, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        glass = new Graphics.BitmapTexture({:bitmap => panorama});
        rim = Graphics.createBufferedBitmap({:width => 25, :height => 25}).get() as Graphics.BufferedBitmap;
        original = Graphics.createBufferedBitmap({:width => 288, :height => 288, :colorDepth => 16}).get() as Graphics.BufferedBitmap;
        shafts = Graphics.createBufferedBitmap({:width => 288, :height => 288, :palette => rayCodes}).get() as Graphics.BufferedBitmap;
        hint = swipeHint();
        previous = System.getTimer();
    }

    private function swipeHint() as Graphics.BufferedBitmap {
        var image = Graphics.createBufferedBitmap({:width => HINT_W, :height => HINT_H}).get() as Graphics.BufferedBitmap;
        var dc = image.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.setFill(0xd0111029);
        dc.fillRoundedRectangle(0, 0, HINT_W, HINT_H, 20);
        dc.setColor(0xffdc96, Graphics.COLOR_TRANSPARENT);
        dc.drawText(HINT_W / 2, HINT_H / 4, Graphics.FONT_XTINY, "Swipe up: camera", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.drawText(HINT_W / 2, HINT_H * 3 / 4, Graphics.FONT_XTINY, "Swipe left: next world", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        return image;
    }

    private function drawHint(dc as Graphics.Dc, now as Number) as Void {
        var image = hint;
        if (image == null || row < 24) { return; }
        if (hintUntil == 0) { hintUntil = now + HINT_MS; }
        if (now < hintUntil) { dc.drawBitmap(233 - HINT_W / 2, 62, image); }
        else { hint = null; }
    }

    function onShow() as Void {
        if (Sensor has :registerSensorDataListener) {
            try {
                Sensor.registerSensorDataListener(method(:onAccel), {:period => 1, :accelerometer => {:enabled => true, :sampleRate => 25}});
            } catch (e) {
                tiltAt = -10000;
            }
        }
    }

    function onHide() as Void {
        if (Sensor has :unregisterSensorDataListener) { Sensor.unregisterSensorDataListener(); }
    }

    function onAccel(data as Sensor.SensorData) as Void {
        var a = data.accelerometerData;
        if (a != null && a.x.size() > 1) {
            tiltX = a.x;
            tiltY = a.y;
            tiltAt = System.getTimer();
        }
    }

    private function gloss(now as Number) as Void {
        var tx = 0;
        var ty = 0;
        var age = now - tiltAt;
        if (age < 2500) {
            var i = (age < 1000 ? age : 999) * tiltX.size() / 1000;
            tx = tiltX[i];
            ty = -tiltY[i];
        }
        var ax = tx < 0 ? -tx : tx;
        var ay = ty < 0 ? -ty : ty;
        var calm = 700 - (ax > ay ? ax + ay / 2 : ay + ax / 2);
        if (calm > 0) {
            var sine = SINE;
            tx += sine[(now / 47) & 255] * calm / 512;
            ty += sine[(now / 29 + 40) & 255] * calm / 640;
        }
        glossX += (tx - glossX) / 4;
        glossY += (ty - glossY) / 4;
    }

    private function sheen(dc as Graphics.Dc) as Void {
        if (glossX * glossX + glossY * glossY < 1600) { return; }
        lens.setToRotation((Math.atan2(glossY, glossX) + Math.PI / 2).toFloat());
        lens.translate(-72.0f, -233.0f);
        dc.drawBitmap2(233, 233, prism, optics);
    }

    function change(delta as Number) as Void {
        hint = null;
        world = (world + delta + 3) % 3;
        target = 0;
        angle = 0;
        flash = System.getTimer();
        if (DIAGNOSTICS) { System.println("world " + world); }
    }

    function orbit(delta as Number) as Void {
        hint = null;
        turn = delta;
        target = (target + ARC * delta + STOPS) % STOPS;
        if (DIAGNOSTICS) { System.println("camera " + target); }
    }

    function light() as Void {
        mood = (mood + 1) % 3;
        flash = System.getTimer();
    }

    function awaken() as Void {
        seals ^= 1 << world;
        flash = System.getTimer();
    }

    function walk(px as Number, py as Number) as Void {
        markKey = world * STOPS + angle;
        walker.walkTo(markKey, px, py);
        var c = camera(angle);
        var u = walker.goalX * c[1] + walker.goalY * c[0];
        var v = c[2] - walker.goalX * c[0] + walker.goalY * c[1];
        var scale = c[6] / (v * c[5] + c[3] * c[4]);
        markX = (233.5f + u * scale).toNumber();
        markY = (233.5f + (c[3] * c[5] - v * c[4]) * scale).toNumber();
    }

    private function destination(dc as Graphics.Dc, now as Number) as Void {
        var r = 10 + SINE[(now / 4) & 255] / 96;
        var h = 2 + (r * cam[4]).toNumber();
        dc.setColor(0x4b251c, Graphics.COLOR_TRANSPARENT);
        dc.drawEllipse(markX, markY, r + 1, h + 1);
        dc.setColor(0xffe597, Graphics.COLOR_TRANSPARENT);
        dc.drawEllipse(markX, markY, r, h);
        dc.fillCircle(markX, markY, 2);
    }

    private function loadOne() as Void {
        var index = textures.size();
        if (index == 0 || index == 1) {
            var pen = (index == 0 ? rim : prism).getDc();
            pen.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
            pen.clear();
            pen.drawBitmap(0, 0, Application.loadResource(index == 0 ? Rez.Drawables.Droplet : Rez.Drawables.Prism) as WatchUi.BitmapResource);
        }
        var src = Application.loadResource(costume(index)) as WatchUi.BitmapResource;
        var buf = index < 4
            ? Graphics.createBufferedBitmap({:width => 48, :height => 48}).get() as Graphics.BufferedBitmap
            : Graphics.createBufferedBitmap({:width => src.getWidth(), :height => src.getHeight(), :palette => scoutCodes}).get() as Graphics.BufferedBitmap;
        var dc = buf.getDc();
        if (index < 4) {
            dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
            dc.clear();
        }
        dc.drawBitmap(0, 0, src);
        textures.add(buf);
    }

    private function sway(dc as Graphics.Dc, wave as Number) as Void {
        var strips = bands;
        var image = panorama;
        var sine = SINE;
        var n = strips.size();
        for (var i = 0; i < n; i += 2) {
            var rect = strips[i];
            var motion = strips[i + 1];
            var dx = (sine[(wave + motion) & 255] * (motion >> 8) + 128) >> 8;
            if (dx != 0) {
                var x = rect & 511;
                var y = (rect >> 9) & 511;
                dc.drawOffsetBitmap(x + dx, y, x, y, (rect >> 18) & 511, rect >> 27, image);
            }
        }
    }

    private function sweep(dc as Graphics.Dc, phase as Number, mix as Number, wave as Number) as Void {
        if ((!interacting && !decoding) || pair < 0) {
            var first = pair < 0;
            var next = key / ARC * 15 + phase;
            if (next != pair) {
                pair = next;
                ramps = curves(pair);
            }
            beat = !beat;
            var bias = 2 + glossX * 5 / 2400;
            var tint = TINTS[mood * 5 + (bias < 0 ? 0 : (bias > 4 ? 4 : bias))];
            if (first || beat) { shadeLand(shadowPal, ramps, mix, tint); }
            if (first || !beat) { shadeWater(shadowPal, ramps, mix, tint, wave, CRESTS[mood == 1 ? 1 : 0]); }
            shadowBuf.setPalette(shadowPal);
        }
        dc.setBlendMode(Graphics.BLEND_MODE_MULTIPLY);
        dc.drawBitmap(0, 0, shadowBuf);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    private function detail() as Void {
        var active = (seals & (1 << world)) != 0;
        if (!interacting && active && sealRows < 8) {
            var strip = Application.loadResource(paths[31 + sealRows]) as WatchUi.BitmapResource;
            panorama.getDc().drawBitmap(89, 89 + sealRows * 36, strip);
            sealRows++;
            decoding = true;
        } else if (!interacting && !active && sealRows > 0) {
            sealRows--;
            panorama.getDc().drawOffsetBitmap(89, 89 + sealRows * 36, 0, sealRows * 36, 288, 36, original);
        } else if (!interacting && rayRow < 6) {
            if (rayRow == 0) { shafts.setPalette(rayCodes); }
            var map = Application.loadResource(paths[25 + rayRow]) as WatchUi.BitmapResource;
            shafts.getDc().drawBitmap(0, rayRow * 48, map);
            rayRow++;
            decoding = true;
        }
    }

    private function radiance(dc as Graphics.Dc, sun as Number) as Void {
        var frame = (sun * 3 + 128) >> 8;
        if (frame != rayFrame) {
            shafts.setPalette(rayPalette(key / ARC, frame));
            rayFrame = frame;
        }
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(89, 89, shafts);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    private function rain(dc as Graphics.Dc, now as Number) as Void {
        dc.setFill(glass);
        for (var i = 0; i < 2; i++) {
            var t = now / (i == 0 ? 10 : 14) + i * 241;
            var y = t % 466;
            var x = 115 + i * 195 + SINE[(t / 2) & 255] / 24 + ((t / 466) * 37) % 65;
            glass.setOffset(x - 10 - (i == 0 ? 9 : -8), y - 23);
            dc.fillCircle(x, y, 10);
            dc.drawBitmap(x - 12, y - 12, rim);
        }
    }

    private function background(dc as Graphics.Dc, phase as Number, mix as Number, now as Number) as Void {
        if (!interacting && angle != target) { angle = (angle + turn + STOPS) % STOPS; }
        var next = world * STOPS + angle;
        var lightReady = row == 24 && next == key;
        decoding = row < 24 || next != key;
        if (next != key) {
            key = next;
            cam = camera(angle);
            paths = pictures(key);
            points = sparks(key);
            draft = Application.loadResource(paths[0]) as WatchUi.BitmapResource;
            row = 0;
            rayRow = 0;
            rayFrame = -1;
            sealRows = 0;
            painted = angle == target && textures.size() == CAST_SIZE;
            if (painted) { panorama.getDc().drawScaledBitmap(0, 0, 466, 466, draft as WatchUi.BitmapResource); }
        } else if (!interacting && textures.size() < CAST_SIZE) {
            loadOne();
        } else if (!interacting && row < 24) {
            var strip = Application.loadResource(paths[1 + row]) as WatchUi.BitmapResource;
            if (row < 12) {
                panorama.getDc().drawBitmap(0, row * ROWS, strip);
                if (row == 11) {
                    bands = reflections(key / ARC);
                    original.getDc().drawOffsetBitmap(0, 0, 89, 89, 288, 288, panorama);
                }
            } else {
                if (row == 12) {
                    pair = -1;
                    shadowBuf.setPalette(CANONICAL);
                }
                shadowBuf.getDc().drawBitmap(0, (row - 12) * ROWS, strip);
            }
            row++;
        }
        if (lightReady && pair >= 0) { detail(); }
        if (row < 12 && !painted) {
            dc.drawScaledBitmap(0, 0, 466, 466, draft as WatchUi.BitmapResource);
        } else {
            dc.drawBitmap(0, 0, panorama);
            var wave = -(now / 5);
            if (row >= 12 && !interacting) { sway(dc, wave); }
            if (lightReady) {
                sweep(dc, phase, mix, wave);
                if (rayRow == 6) { radiance(dc, phase * 256 + mix); }
            }
        }
    }

    private function illuminate(pose as Number, bearing as Number, phase as Number, mix as Number) as Void {
        var page = costumeId / 4;
        turned = page != pose / 4;
        if (pose != costumeId) {
            costumeId = pose;
            charBuf.setPalette(scoutCodes);
            var dst = charBuf.getDc();
            dst.setColor(0, 0);
            dst.clear();
            dst.drawBitmap(-(pose % 4) * 128, CROP[pose / 4], textures[4 + pose / 4]);
        }
        if (decoding && page == pose / 4 && litMood == mood) {
            charBuf.setPalette(charPal);
            return;
        }
        litMood = mood;
        var visibilityBits = sunlight(world, walker.cell) >> (phase * 2);
        var exposure = ((visibilityBits & 3) * (256 - mix) + ((visibilityBits >> 2) & 3) * mix) >> 4;
        var power = 6 + (exposure * 2 / 3);
        var dx = (SUN_X[phase] * (256 - mix) + SUN_X[phase + 1] * mix) >> 8;
        var dy = (SUN_Y[phase] * (256 - mix) + SUN_Y[phase + 1] * mix) >> 8;
        var cs = ((bearing >> 5) & 2047) - 1024;
        var sn = ((bearing >> 16) & 2047) - 1024;
        var lamp = LAMP[pose & 31];
        var x = (dx * cs + dy * sn) * power >> 20;
        var y = (dy * cs - dx * sn) * power >> 20;
        var z = power * 3 / 5;
        var u = (lamp & 255) - 64;
        var v = ((lamp >> 8) & 255) - 64;
        var w = (lamp >> 16) - 64;
        var tint = mood == 1 ? 0x000918 : (mood == 2 ? 0x0c0009 : 0x050206);
        shadeCloth(pose / 4, charPal, x, y, z, u, v, w, exposure >> 2, tint);
        charBuf.setPalette(charPal);
    }

    private function explorer(dc as Graphics.Dc, now as Number, phase as Number, mix as Number) as Void {
        if (textures.size() < CAST_SIZE) { return; }
        if (walker.moving && markKey == key) { destination(dc, now); }
        var cell = walker.cell;
        var mask = visibility(key, cell);
        if (mask == 0) { return; }
        var c = cam;
        var u = walker.x * c[1] + walker.y * c[0];
        var v = c[2] - walker.x * c[0] + walker.y * c[1];
        var dz = c[3] - 0.84f;
        var scale = c[6] / (v * c[5] + dz * c[4]);
        var x = (233.5f + u * scale).toNumber();
        var y = (233.5f + (dz * c[5] - v * c[4]) * scale).toNumber();
        var size = (2.1f * scale + 0.5f).toNumber();
        var left = x - size / 2;
        var top = y - size / 2;
        var range = u * u + v * v;
        var pitch = dz * dz < range * 0.19823f ? 0 : (dz * dz < range * 2.03961f ? 8 : 16);
        var az = c[7] + Math.atan2(-u, v).toFloat() * c[8];
        var bin = pitch + ((32.5f + (walker.facing - az) * 1.2732395f).toNumber() & 7);
        var bearing = ((Math.cos(az) * 1023 + 1024.5f).toNumber() << 5) | ((Math.sin(az) * 1023 + 1024.5f).toNumber() << 16);
        var pose = bin * 4 + (walker.moving ? (now / 105) % 4 : 0);
        if (interacting && costumeId >= 0) { pose = costumeId; turned = false; }
        else { illuminate(pose, bearing, phase, mix); }
        var water = mirror(key, cell);
        if (water != 0) {
            var aboveWater = c[3] + 1.94f;
            var reflectedScale = c[6] / (v * c[5] + aboveWater * c[4]);
            var rx = (233.5f + u * reflectedScale).toNumber() - size / 2;
            var ry = (233.5f + (aboveWater * c[5] - v * c[4]) * reflectedScale).toNumber() - size / 2;
            var sy = ((water >> 9) & 511) + ((water >> 18) & 127);
            var length = (water >> 25) & 127;
            dc.setClip((water & 511) - size / 2, sy, size, length);
            var reflection = (pose / 4 * 3 + mood) * 16 + phase;
            if (reflection != reflectionKey && !turned) {
                reflectionKey = reflection;
                dimReflection(charPal, reflectionPal);
            }
            if (reflection == reflectionKey) {
                charBuf.setPalette(reflectionPal);
                dc.drawScaledBitmap(rx + ((now / 87) % 3) - 1, ry + size, size, -size, charBuf);
                charBuf.setPalette(charPal);
            }
            dc.clearClip();
        }
        var floorClip = shadowClip(key, cell);
        if (floorClip != 0) {
            var footScale = c[6] / (v * c[5] + c[3] * c[4]);
            var fx = (233.5f + u * footScale).toNumber();
            var fy = (233.5f + (c[3] * c[5] - v * c[4]) * footScale).toNumber();
            var sw = (size * 52 + 50) / 100;
            var sh = (sw * c[3] / Math.sqrt(range + c[3] * c[3]) + 0.5f).toNumber();
            var dx = (SUN_X[phase] * (256 - mix) + SUN_X[phase + 1] * mix) >> 8;
            var dy = (SUN_Y[phase] * (256 - mix) + SUN_Y[phase + 1] * mix) >> 8;
            var cs = ((bearing >> 5) & 2047) - 1024;
            var sn = ((bearing >> 16) & 2047) - 1024;
            var ox = -(((dx * cs + dy * sn) >> 10) * sw) / 8192;
            var oy = (((dy * cs - dx * sn) >> 10) * sh) / 8192;
            dc.setClip(floorClip & 511, (floorClip >> 9) & 511, (floorClip >> 18) & 127, (floorClip >> 25) & 127);
            dc.drawScaledBitmap(fx - sw / 2 + ox, fy - sh / 2 + oy, sw, sh, textures[3]);
            dc.clearClip();
        }
        if (mask == 0xf0f0f0f0) {
            dc.drawScaledBitmap(left, top, size, size, charBuf);
            var s = size / 2 + (now / 83) % 4;
            var mount = FLAME[pose];
            dc.drawScaledBitmap(left + (mount & 255) * size / 64 - s / 2, top + (mount >> 8) * size / 64 - s / 2, s, s, textures[0]);
        } else {
            for (var band = 0; band < 4; band++) {
                var span = (mask >> (band * 8)) & 255;
                if (span == 0) { continue; }
                var lo = (span & 15) * size / 15;
                var hi = (span >> 4) * size / 15;
                var y0 = band * size / 4;
                dc.setClip(left + lo, top + y0, hi - lo, (band + 1) * size / 4 - y0);
                dc.drawScaledBitmap(left, top, size, size, charBuf);
            }
            dc.clearClip();
        }
    }

    private function atmosphere(dc as Graphics.Dc, now as Number) as Void {
        var age = now - flash;
        var tick = now / 22;
        if (row == 24 && age >= 0 && age < 299) {
            dc.setFill(Graphics.createColor((300 - age) / 2, 255, 226, 178));
            dc.fillRectangle(0, 0, 466, 466);
        }
        var fx = points;
        var n = fx[0];
        var px = glossX * 3 / 1024;
        var py = glossY * 3 / 1024;
        if (row == 24) {
            var glow = textures[mood];
            for (var k = 1; k <= n; k++) {
                var p = fx[k];
                var radius = (k == 1 ? 28 : 18) + (Math.sin(now * 0.005 + k) * 7).toNumber() + (tick * k % 5);
                dc.drawScaledBitmap((p & 511) - radius + px, (p >> 9) - radius + py, radius * 2, radius * 2, glow);
            }
        }
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.setFill(mood == 2 ? 0x88ff7048 : 0x7868d3ff);
        var limit = row == 24 ? fx.size() : 0;
        for (var i = n + 1; i < limit; i += 3) {
            var q = fx[i];
            var width = (tick + i * 7) % 17;
            if (width > 8) { width = 17 - width; }
            var depth = q >> 9;
            dc.fillRectangle((q & 511) - width + px * depth / 64, depth + py * depth / 128, width * 2 + 1, 1);
        }
        dc.setFill(mood == 1 ? 0x99bafcff : (world == 2 ? 0xd0ff99ad : 0xe8ffce63));
        var falling = world == 2 || mood == 1;
        var length = mood == 1 ? 5 : 1;
        var breadth = world == 2 ? 4 : 2;
        var count = row == 24 ? 8 : 3;
        for (var j = 0; j < count; j++) {
            var sy = (j * 113 + tick * (1 + j % 3)) % 466;
            var sx = (j * 197 + 96 + (Math.sin((tick + j * 19) * 0.032) * 35).toNumber()) % 466;
            dc.fillRectangle(sx, falling ? sy : 466 - sy, breadth, length + j % 3);
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var now = System.getTimer();
        interacting = now < inputUntil;
        var elapsed = now - previous;
        if (elapsed > 100) { elapsed = 100; }
        if (walker.moving && textures.size() == CAST_SIZE) { walker.advance(elapsed); }
        previous = now;
        gloss(now);
        var t = now % 7680;
        if (t >= 3840) { t = 7679 - t; }
        background(dc, t >> 8, t & 255, now);
        atmosphere(dc, now);
        explorer(dc, now, t >> 8, t & 255);
        if (mood == 1 && row == 24 && !interacting) { rain(dc, now); }
        if (textures.size() >= 2) { sheen(dc); }
        drawHint(dc, now);
        WatchUi.requestUpdate();
    }
}
