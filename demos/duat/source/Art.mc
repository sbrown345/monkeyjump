import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const TEX = 32;
const WALL_TINT = [0xFFFFFF, 0xBDBDBD, 0x828282, 0x4E4E4E];
const WALL_TINT_DARK = [0xCFCFCF, 0x949494, 0x626262, 0x3A3A3A];
const SPR_TINT = [0xFFFFFF, 0xA8A8A8, 0x666666];
const WEAP_W = 48;
const NWEAP = 6;
const RIM_W = 16;
const RIM_ARGB = [[180, 210, 10, 0], [100, 255, 200, 70]];
const ART_STEPS = NKINDS * 2 + NSPR * 2 + NWEAP + 2;

const SKIN = 0xB07A50;
const SKIN_D = 0x7A4A2A;
const GOLD = 0xE8B830;
const GOLD_L = 0xFFE680;
const GOLD_D = 0x9A6A18;
const LAPIS = 0x2A4A9A;
const BONE = 0xE0D4B0;

class Art {
    var mWall = new [NKINDS * 8];
    var mSpr = new [NSPR * 3];
    var mWeap = new [NWEAP];
    var mRim = new [2];
    var mStep = 0;

    var d;
    var mOx = 0;
    var mOy = 0;
    var mW = TEX;
    var mSeed = 4242;

    function initialize() {}

    function done() { return mStep >= ART_STEPS; }

    function step() {
        var i = mStep;
        mStep++;
        if (i < NKINDS) { mWall[i * 8] = wall(i); return; }
        i -= NKINDS;
        if (i < NKINDS) { wallShades(i); return; }
        i -= NKINDS;
        if (i < NSPR) { mSpr[i * 3] = sprite(i); return; }
        i -= NSPR;
        if (i < NSPR) {
            var src = mSpr[i * 3];
            mSpr[i * 3 + 1] = tinted(src, TEX, SPR_TINT[1], true);
            mSpr[i * 3 + 2] = tinted(src, TEX, SPR_TINT[2], true);
            return;
        }
        i -= NSPR;
        if (i < NWEAP) { mWeap[i] = weapon(i); return; }
        i -= NWEAP;
        mRim[i] = rim(RIM_ARGB[i]);
    }

    function rim(argb) {
        var b = canvas(RIM_W, RIM_W, true);
        var mid = (RIM_W - 1) / 2.0;
        for (var y = 0; y < RIM_W; y++) {
            for (var x = 0; x < RIM_W / 2; x++) {
                var r = Math.sqrt((x - mid) * (x - mid) + (y - mid) * (y - mid)) / mid;
                var a = ((r - 0.55) * 2.2 * argb[0]).toNumber();
                if (a <= 0) { continue; }
                d.setFill(Graphics.createColor(a > argb[0] ? argb[0] : a, argb[1], argb[2], argb[3]));
                d.fillRectangle(x, y, 1, 1);
                d.fillRectangle(RIM_W - 1 - x, y, 1, 1);
            }
        }
        return b;
    }

    function rnd(n) {
        mSeed = (mSeed * 1103515245 + 12345) & 0x7FFFFFFF;
        return (mSeed >> 8) % n;
    }

    function canvas(w, h, clear) {
        var b = Graphics.createBufferedBitmap({ :width => w, :height => h }).get();
        d = b.getDc();
        if (clear) {
            d.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
            d.clear();
        }
        mOx = 0;
        mOy = 0;
        mW = w;
        return b;
    }

    function tinted(src, w, tint, clear) {
        var b = canvas(w, TEX, clear);
        d.drawBitmap2(0, 0, src, { :tintColor => tint });
        return b;
    }

    function wallShades(k) {
        var src = mWall[k * 8];
        for (var s = 0; s < 4; s++) {
            if (s > 0) { mWall[k * 8 + s * 2] = tinted(src, TEX, WALL_TINT[s], false); }
            mWall[k * 8 + s * 2 + 1] = tinted(src, TEX, WALL_TINT_DARK[s], false);
        }
    }

    function rect(c, x, y, w, h) {
        d.setColor(c, Graphics.COLOR_TRANSPARENT);
        d.fillRectangle(x + mOx, y + mOy, w, h);
    }

    function rectM(c, x, y, w, h) {
        rect(c, x, y, w, h);
        rect(c, mW - x - w, y, w, h);
    }

    function circ(c, x, y, r) {
        d.setColor(c, Graphics.COLOR_TRANSPARENT);
        d.fillCircle(x + mOx, y + mOy, r);
    }

    function ell(c, x, y, a, b) {
        d.setColor(c, Graphics.COLOR_TRANSPARENT);
        d.fillEllipse(x + mOx, y + mOy, a, b);
    }

    function ring(c, x, y, r, pen) {
        d.setColor(c, Graphics.COLOR_TRANSPARENT);
        d.setPenWidth(pen);
        d.drawCircle(x + mOx, y + mOy, r);
        d.setPenWidth(1);
    }

    function poly(c, p) {
        var n = p.size() / 2;
        var pts = new [n];
        for (var i = 0; i < n; i++) { pts[i] = [p[2 * i] + mOx, p[2 * i + 1] + mOy]; }
        d.setColor(c, Graphics.COLOR_TRANSPARENT);
        d.fillPolygon(pts);
    }

    function polyM(c, p) {
        poly(c, p);
        var q = new [p.size()];
        for (var i = 0; i < p.size(); i += 2) {
            q[i] = mW - 1 - p[i];
            q[i + 1] = p[i + 1];
        }
        poly(c, q);
    }

    function wall(k) {
        var b = canvas(TEX, TEX, false);
        if (k == 0) { sand(0xB08A58, 0x6E5434); }
        else if (k == 1) { glyphs(); }
        else if (k == 2) { eyePanel(); }
        else if (k == 3) { goldWall(); }
        else if (k == 4) { hellWall(); }
        else if (k == 5) { boneWall(); }
        else if (k == 6) { exitWall(); }
        else if (k == 7) { door(0); }
        else if (k == 8) { door(1); }
        else if (k == 9) { door(2); }
        else if (k == 10) { jamb(); }
        else { anubisWall(); }
        return b;
    }

    function sand(base, mortar) {
        rect(mortar, 0, 0, TEX, TEX);
        var tones = [base, base - 0x0A0A06, base + 0x0A0C0C, base - 0x08060A];
        for (var row = 0; row < 4; row++) {
            var off = (row % 2) * 8;
            for (var bx = -8; bx < TEX; bx += 16) {
                var c = tones[rnd(4)];
                rect(c, bx + off + 1, row * 8 + 1, 15, 6);
                rect(c + 0x141410, bx + off + 1, row * 8 + 1, 15, 1);
                if (rnd(3) == 0) { rect(mortar, bx + off + 3 + rnd(9), row * 8 + 3 + rnd(3), 2, 1); }
            }
        }
    }

    function glyphs() {
        var bg = 0xB89464;
        var cut = 0x5A3E24;
        rect(bg, 0, 0, TEX, TEX);
        rect(0x7A5A36, 0, 0, TEX, 2);
        rect(0x7A5A36, 0, 15, TEX, 2);
        rect(0x7A5A36, 0, 30, TEX, 2);
        ring(cut, 5, 6, 2, 1);
        rect(cut, 4, 8, 2, 5);
        rect(cut, 2, 9, 6, 1);
        poly(cut, [10, 8, 15, 4, 21, 8, 15, 12]);
        poly(bg, [12, 8, 15, 6, 19, 8, 15, 10]);
        circ(LAPIS, 15, 8, 1);
        rect(cut, 10, 12, 1, 2);
        ell(0x8A2A1A, 27, 8, 3, 2);
        circ(cut, 25, 5, 2);
        poly(cut, [23, 5, 21, 6, 23, 7]);
        rect(cut, 27, 10, 1, 3);
        rect(cut, 29, 10, 1, 3);
        for (var x = 1; x < 12; x += 4) {
            rect(LAPIS, x, 20, 2, 1);
            rect(LAPIS, x + 2, 21, 2, 1);
        }
        rect(LAPIS, 1, 24, 11, 1);
        circ(cut, 17, 20, 2);
        rect(cut, 16, 22, 3, 6);
        rect(cut, 14, 24, 2, 1);
        rect(0x8A2A1A, 19, 23, 2, 1);
        rect(cut, 24, 19, 1, 9);
        poly(0x3A7A4A, [24, 19, 28, 18, 26, 22]);
        rect(cut, 28, 25, 3, 3);
    }

    function eyePanel() {
        rect(LAPIS, 0, 0, TEX, TEX);
        rect(GOLD, 0, 0, TEX, 2);
        rect(GOLD, 0, 30, TEX, 2);
        rect(GOLD_D, 0, 2, TEX, 1);
        poly(0x101010, [5, 9, 16, 6, 27, 9, 27, 10, 16, 8, 5, 11]);
        poly(0xE8E0C8, [5, 15, 16, 10, 27, 15, 16, 19]);
        circ(0x101010, 16, 14, 3);
        circ(GOLD_L, 15, 13, 1);
        poly(0x101010, [5, 15, 27, 15, 27, 16, 5, 16]);
        poly(0x101010, [13, 18, 15, 18, 13, 27, 11, 26]);
        poly(0x101010, [19, 18, 21, 17, 26, 24, 24, 27, 22, 25, 24, 24]);
        for (var x = 3; x < TEX; x += 6) { rect(GOLD, x, 4, 2, 1); }
    }

    function goldWall() {
        sand(0xA8845A, 0x6E5434);
        rect(GOLD, 0, 3, TEX, 4);
        rect(GOLD_L, 0, 3, TEX, 1);
        rect(GOLD, 0, 25, TEX, 4);
        rect(GOLD_D, 0, 28, TEX, 1);
        rect(GOLD_D, 0, 11, TEX, 10);
        for (var x = 1; x < TEX; x += 8) {
            rect(x % 16 == 1 ? LAPIS : 0x2A9A8A, x, 12, 6, 8);
            rect(GOLD_L, x + 2, 15, 2, 2);
        }
    }

    function hellWall() {
        rect(0x1A0806, 0, 0, TEX, TEX);
        for (var row = 0; row < 4; row++) {
            var off = (row % 2) * 8;
            for (var bx = -8; bx < TEX; bx += 16) {
                rect(rnd(2) == 0 ? 0x4A1410 : 0x3A100C, bx + off + 1, row * 8 + 1, 15, 6);
            }
        }
        var glow = 0xFF6A10;
        var core = 0xFFD040;
        var x = 6;
        for (var y = 0; y < TEX; y += 2) {
            rect(glow, x, y, 2, 2);
            x += rnd(3) - 1;
        }
        x = 24;
        for (var y = 6; y < 28; y += 2) {
            rect(glow, x, y, 2, 2);
            if (y % 6 == 0) { rect(core, x, y, 1, 1); }
            x += rnd(3) - 1;
        }
        poly(0xC01810, [12, 10, 20, 10, 16, 20]);
        poly(0x1A0806, [14, 12, 18, 12, 16, 16]);
        poly(0xC01810, [12, 10, 10, 6, 13, 9]);
        poly(0xC01810, [20, 10, 22, 6, 19, 9]);
    }

    function boneWall() {
        rect(0x1A1410, 0, 0, TEX, TEX);
        for (var row = 0; row < 3; row++) {
            for (var col = 0; col < 3; col++) {
                var x = 5 + col * 11 + (row % 2) * 3 - 1;
                var y = 5 + row * 11;
                circ(BONE - rnd(3) * 0x0C0C0C, x, y, 4);
                rect(BONE - 0x202020, x - 2, y + 3, 5, 3);
                rect(0x000000, x - 2, y - 1, 2, 2);
                rect(0x000000, x + 1, y - 1, 2, 2);
                rect(0x000000, x, y + 2, 1, 1);
            }
        }
    }

    function exitWall() {
        rect(0x1A1A24, 0, 0, TEX, TEX);
        rect(GOLD_D, 0, 0, TEX, 2);
        rect(GOLD_D, 0, 30, TEX, 2);
        rect(GOLD_D, 0, 0, 2, TEX);
        rect(GOLD_D, 30, 0, 2, TEX);
        for (var i = 0; i < 8; i++) {
            var a = i * 0.785;
            var cx = 16 + (Math.cos(a) * 12).toNumber();
            var cy = 14 + (Math.sin(a) * 12).toNumber();
            rect(GOLD, cx - 1, cy - 1, 3, 3);
        }
        circ(GOLD, 16, 14, 8);
        circ(GOLD_L, 16, 14, 5);
        circ(0xFFFFFF, 16, 14, 2);
        polyM(0x2A9A8A, [4, 22, 9, 18, 10, 24, 6, 27]);
        rect(GOLD_D, 13, 24, 6, 6);
        rect(0xC01810, 15, 25, 2, 4);
    }

    function door(key) {
        rect(0x6A4020, 0, 0, TEX, TEX);
        for (var x = 0; x < TEX; x += 8) {
            rect(0x3A200C, x, 0, 1, TEX);
            rect(0x7A4C28, x + 2, 0, 1, TEX);
        }
        rect(0xA0702A, 0, 4, TEX, 3);
        rect(0xA0702A, 0, 25, TEX, 3);
        for (var x = 2; x < TEX; x += 6) {
            rect(GOLD_L, x, 5, 1, 1);
            rect(GOLD_L, x, 26, 1, 1);
        }
        if (key == 0) {
            ring(0xC08A3A, 24, 16, 2, 1);
            return;
        }
        rect(0x2A1808, 9, 9, 14, 14);
        if (key == 1) {
            rect(GOLD_D, 10, 10, 12, 12);
            ring(GOLD_L, 16, 13, 2, 2);
            rect(GOLD_L, 15, 15, 3, 6);
            rect(GOLD_L, 12, 16, 9, 2);
        } else {
            rect(LAPIS, 10, 10, 12, 12);
            ell(0x30B0A0, 16, 17, 3, 4);
            circ(0x30B0A0, 16, 12, 2);
            polyM(GOLD, [12, 14, 15, 15, 14, 20, 11, 18]);
        }
    }

    function jamb() {
        sand(0x9A7448, 0x5E4428);
        rect(0x5A3A18, 12, 0, 8, TEX);
        rect(0xA0702A, 13, 0, 6, TEX);
        for (var y = 3; y < TEX; y += 7) { rect(GOLD_L, 15, y, 2, 2); }
    }

    function anubisWall() {
        rect(0x16161E, 0, 0, TEX, TEX);
        rect(GOLD_D, 0, 0, TEX, 1);
        rect(GOLD_D, 0, 31, TEX, 1);
        poly(GOLD, [9, 28, 9, 14, 11, 9, 10, 2, 14, 8, 16, 2, 17, 9, 24, 12, 25, 15, 17, 16, 15, 20, 17, 28]);
        poly(0x16161E, [11, 27, 11, 15, 13, 10, 14, 12, 15, 17, 14, 21, 15, 27]);
        rect(0xFFFFFF, 17, 11, 2, 1);
        rect(LAPIS, 9, 22, 8, 2);
    }

    function sprite(s) {
        var b = canvas(TEX, TEX, true);
        if (s < SP_DAMNED) { jackal(s - SP_JACKAL); }
        else if (s < SP_FIEND) { damned(s - SP_DAMNED); }
        else if (s < SP_FIRE) { fiend(s - SP_FIEND); }
        else if (s < SP_BOOM) { fireball(s - SP_FIRE); }
        else if (s == SP_BOOM) { boomArt(); }
        else if (s < SP_URN) { brazier(s - SP_BRAZIER); }
        else if (s == SP_URN) { urn(); }
        else if (s == SP_COLUMN) { column(); }
        else if (s == SP_STATUE) { statue(); }
        else if (s == SP_BONES) { bones(); }
        else if (s == SP_BLOOD) { blood(); }
        else { item(s); }
        return b;
    }

    function jackal(f) {
        var fur = 0x2A1410;
        var hi = 0x6A2418;
        var dark = 0x120604;
        var eye = 0xFF4A10;
        var maw = 0x700A08;
        if (f == 3) { fur = 0x7A3020; hi = 0xC05038; mOx = 1; }
        if (f == 4) {
            ell(maw, 18, 29, 9, 2);
            ell(fur, 17, 25, 10, 4);
            poly(fur, [2, 21, 10, 20, 11, 27, 4, 28]);
            poly(fur, [3, 21, 2, 15, 6, 20]);
            rect(fur, 20, 18, 2, 5);
            rect(fur, 24, 19, 2, 4);
            rect(eye, 5, 23, 2, 1);
            return;
        }
        if (f == 5) {
            ell(maw, 16, 30, 13, 2);
            ell(fur, 17, 28, 10, 3);
            ell(fur, 6, 27, 4, 3);
            poly(fur, [4, 25, 3, 21, 7, 25]);
            rect(0x501008, 5, 26, 2, 1);
            return;
        }
        rect(dark, 7, 21, 3, f == 1 ? 9 : 8);
        rect(dark, 22, 21, 3, f == 0 ? 9 : 8);
        ell(fur, 16, 20, 9, 5);
        ell(hi, 16, 21, 5, 3);
        rect(fur, 10, 22, 3, f == 1 ? 8 : 10);
        rect(fur, 19, 22, 3, f == 0 ? 8 : 10);
        rect(dark, 9, f == 1 ? 29 : 31, 5, 1);
        rect(dark, 18, f == 0 ? 29 : 31, 5, 1);
        polyM(dark, [8, 17, 5, 10, 11, 15]);
        if (f == 2) {
            poly(fur, [8, 6, 24, 6, 23, 15, 19, 25, 13, 25, 9, 15]);
            polyM(fur, [8, 8, 6, 0, 13, 6]);
            poly(maw, [11, 14, 21, 14, 19, 24, 13, 24]);
            for (var x = 12; x < 21; x += 2) {
                rect(BONE, x, 14, 1, 2);
                rect(BONE, x, 22, 1, 2);
            }
            rectM(eye, 10, 9, 5, 2);
            rectM(0xFFE070, 11, 9, 2, 1);
            return;
        }
        poly(fur, [10, 9, 22, 9, 20, 16, 17, 21, 15, 21, 12, 16]);
        polyM(fur, [10, 11, 9, 1, 14, 8]);
        polyM(maw, [11, 8, 10, 3, 13, 7]);
        poly(dark, [14, 15, 18, 15, 17, 21, 15, 21]);
        rectM(eye, 12, 11, 3, 2);
        rectM(0xFFE070, 13, 11, 1, 1);
        rect(0x000000, 15, 19, 2, 2);
        rectM(BONE, 14, 17, 1, 2);
    }

    function damned(f) {
        var wrap = 0xA89874;
        var wrapD = 0x6A5A40;
        var sash = 0x8A1A10;
        var hood = 0x3A2418;
        var eye = 0xFF5A10;
        if (f == 3) { wrap = 0xE0D0A8; sash = 0xD03A28; mOx = -1; }
        if (f == 4) {
            poly(wrap, [6, 22, 26, 22, 28, 31, 4, 31]);
            rect(wrapD, 6, 26, 20, 1);
            circ(wrap, 10, 20, 4);
            rect(eye, 8, 19, 2, 1);
            poly(0xFF6A10, [9, 23, 12, 13, 14, 21, 17, 10, 20, 21, 23, 14, 25, 23]);
            poly(0xFFD040, [13, 23, 15, 17, 17, 15, 19, 18, 21, 23]);
            return;
        }
        if (f == 5) {
            ell(wrap, 16, 29, 11, 3);
            rect(wrapD, 7, 29, 18, 1);
            circ(wrap, 8, 27, 3);
            poly(sash, [12, 28, 20, 27, 22, 30, 14, 31]);
            rect(0xFF6A10, 18, 27, 1, 1);
            rect(0xFF6A10, 13, 26, 1, 1);
            rect(0xFFD040, 22, 28, 1, 1);
            return;
        }
        rect(wrap, 12, 24, 3, f == 0 ? 8 : 6);
        rect(wrap, 17, 24, 3, f == 1 ? 8 : 6);
        poly(hood, [9, 9, 16, 0, 23, 9, 23, 14, 9, 14]);
        poly(wrap, [10, 12, 22, 12, 23, 25, 9, 25]);
        rect(wrapD, 10, 15, 13, 1);
        rect(wrapD, 9, 19, 14, 1);
        rect(wrapD, 9, 23, 14, 1);
        poly(sash, [10, 12, 13, 12, 22, 25, 19, 25]);
        poly(sash, [19, 25, 22, 25, 21, 29]);
        if (f == 2) {
            polyM(wrap, [9, 13, 5, 15, 12, 20, 14, 18]);
            circ(0xFF5A10, 16, 18, 5);
            circ(0xFFC040, 16, 18, 3);
            circ(0xFFFFE0, 16, 18, 1);
        } else {
            rectM(wrap, 6, 13, 4, 10);
            rectM(wrapD, 6, 17, 4, 1);
            rectM(0x2A1A10, 6, 23, 4, 2);
        }
        circ(wrap, 16, 7, 5);
        rect(wrapD, 11, 5, 10, 1);
        rect(wrapD, 12, 10, 8, 1);
        rectM(0x000000, 13, 6, 2, 2);
        rectM(eye, 13, 6, 2, 1);
        rect(0x000000, 14, 9, 4, 1);
    }

    function fiend(f) {
        var skin = 0x9A1A14;
        var hi = 0xC8402A;
        var dark = 0x4A0A08;
        var horn = 0x2A2018;
        var wing = 0x2A0A12;
        var eye = 0xFFE020;
        if (f == 3) { skin = 0xE84A30; hi = 0xFF9A70; mOy = 1; }
        if (f == 4) {
            polyM(wing, [3, 14, 11, 18, 10, 28, 2, 26]);
            rect(skin, 10, 24, 12, 7);
            poly(skin, [9, 15, 23, 15, 22, 26, 10, 26]);
            circ(skin, 16, 14, 4);
            polyM(horn, [12, 13, 7, 8, 8, 6, 14, 11]);
            rectM(0x806010, 13, 13, 2, 1);
            ell(0x3A3A3A, 22, 6, 4, 3);
            ell(0x2A2A2A, 18, 3, 3, 2);
            return;
        }
        if (f == 5) {
            ell(dark, 16, 30, 14, 2);
            poly(wing, [2, 29, 10, 22, 14, 29]);
            ell(skin, 17, 27, 10, 4);
            circ(skin, 8, 26, 4);
            poly(horn, [6, 24, 2, 19, 4, 18, 8, 23]);
            poly(horn, [10, 23, 12, 18, 13, 19, 11, 24]);
            return;
        }
        polyM(wing, [2, 3, 11, 10, 10, 22, 1, 17]);
        polyM(0x4A1420, [2, 3, 4, 4, 5, 18, 3, 17]);
        rect(skin, 10, 23, 5, f == 1 ? 7 : 8);
        rect(skin, 17, 23, 5, f == 0 ? 7 : 8);
        rect(0x101010, 10, f == 1 ? 29 : 30, 5, 2);
        rect(0x101010, 17, f == 0 ? 29 : 30, 5, 2);
        poly(skin, [9, 11, 23, 11, 21, 24, 11, 24]);
        poly(hi, [12, 12, 20, 12, 19, 18, 13, 18]);
        rect(dark, 15, 18, 2, 6);
        rect(dark, 12, 20, 8, 1);
        if (f == 2) {
            polyM(skin, [9, 12, 4, 4, 7, 3, 12, 14]);
            rectM(BONE, 3, 1, 2, 3);
            circ(0xFF6A10, 16, 3, 3);
        } else {
            polyM(skin, [9, 12, 5, 14, 4, 24, 8, 24]);
            rectM(BONE, 3, 24, 2, 3);
            rectM(BONE, 6, 24, 1, 3);
        }
        circ(skin, 16, 9, 4);
        polyM(horn, [12, 7, 7, 1, 8, 0, 14, 5]);
        rectM(eye, 13, 8, 2, 1);
        if (f == 2) {
            rect(0x000000, 13, 11, 6, 3);
            circ(0xFF7010, 16, 13, 2);
            rectM(BONE, 13, 11, 1, 1);
        } else {
            rect(0x000000, 14, 11, 4, 2);
            rectM(BONE, 14, 11, 1, 1);
        }
    }

    function fireball(f) {
        if (f == 0) { poly(0xA01808, [16, 11, 25, 6, 21, 16, 25, 26, 16, 21]); }
        else { poly(0xA01808, [16, 11, 26, 9, 22, 16, 26, 23, 16, 21]); }
        circ(0xFF5A10, 16, 16, 5);
        circ(0xFFB030, 15, 16, 3);
        circ(0xFFF0A0, 15, 15, 1);
    }

    function boomArt() {
        poly(0xFF6A10, [16, 5, 18, 13, 27, 9, 20, 16, 27, 23, 18, 19, 16, 28, 14, 19, 5, 23, 12, 16, 5, 9, 14, 13]);
        circ(0xFFD040, 16, 16, 4);
        circ(0xFFFFE0, 16, 16, 2);
    }

    function brazier(f) {
        rect(GOLD_D, 10, 22, 2, 10);
        rect(GOLD_D, 20, 22, 2, 10);
        rect(GOLD_D, 15, 22, 2, 10);
        poly(0x8A5A20, [7, 16, 25, 16, 22, 23, 10, 23]);
        rect(0xC08A3A, 7, 15, 18, 2);
        if (f == 0) {
            poly(0xFF7A10, [9, 16, 12, 6, 14, 12, 16, 2, 18, 11, 20, 5, 23, 16]);
            poly(0xFFD040, [12, 16, 14, 9, 16, 6, 18, 10, 20, 16]);
        } else {
            poly(0xFF7A10, [9, 16, 11, 7, 14, 11, 17, 1, 19, 12, 21, 7, 23, 16]);
            poly(0xFFD040, [12, 16, 15, 8, 17, 5, 18, 11, 20, 16]);
        }
        rect(0xFFF6C0, 15, 12, 2, 3);
    }

    function urn() {
        ell(0xA0603A, 16, 23, 7, 8);
        rect(0x7A4A2A, 12, 13, 8, 3);
        rect(LAPIS, 9, 21, 14, 2);
        rect(GOLD, 10, 26, 12, 1);
        circ(0xC8A050, 16, 10, 4);
        rect(0x2A1A10, 14, 9, 1, 1);
        rect(0x2A1A10, 17, 9, 1, 1);
        rect(LAPIS, 12, 6, 8, 1);
    }

    function column() {
        rect(0xB89464, 11, 4, 10, 26);
        rect(0xD0B080, 11, 4, 2, 26);
        rect(0x8A6A40, 19, 4, 2, 26);
        for (var y = 8; y < 28; y += 5) { rect(0x5A3E24, 14 + rnd(3), y, 2, 2); }
        poly(0xC8A060, [7, 0, 25, 0, 21, 5, 11, 5]);
        rect(0x2A7A6A, 9, 1, 14, 1);
        rect(LAPIS, 11, 3, 10, 1);
        rect(0x8A6A40, 9, 29, 14, 3);
    }

    function statue() {
        rect(0x5A4A3A, 8, 27, 16, 5);
        rect(0x7A6A5A, 8, 27, 16, 1);
        rect(0x1C1C22, 11, 15, 10, 12);
        rect(0x1C1C22, 11, 23, 4, 4);
        rect(GOLD, 10, 14, 12, 3);
        rect(LAPIS, 10, 15, 12, 1);
        circ(0x1C1C22, 15, 10, 3);
        poly(0x1C1C22, [13, 8, 22, 9, 22, 11, 14, 13]);
        poly(0x1C1C22, [12, 8, 13, 1, 16, 7]);
        poly(0x1C1C22, [15, 7, 17, 1, 18, 8]);
        rect(GOLD, 16, 9, 1, 1);
        rect(GOLD, 23, 5, 1, 22);
        rect(GOLD_L, 22, 5, 3, 1);
    }

    function bones() {
        circ(BONE, 11, 27, 3);
        rect(0x000000, 10, 26, 1, 1);
        rect(0x000000, 12, 26, 1, 1);
        rect(BONE - 0x202020, 15, 28, 11, 2);
        rect(BONE, 18, 26, 2, 5);
        rect(BONE - 0x101010, 5, 30, 7, 2);
        rect(BONE, 24, 30, 4, 1);
    }

    function blood() {
        ell(0x5A0806, 16, 29, 11, 2);
        ell(0x7A0A08, 15, 29, 7, 1);
        ell(0x5A0806, 6, 27, 2, 1);
        ell(0x5A0806, 26, 30, 2, 1);
    }

    function item(s) {
        if (s == SP_DATES) {
            ell(0x5A2A10, 13, 25, 2, 2);
            ell(0x6A3014, 16, 24, 2, 2);
            ell(0x5A2A10, 19, 25, 2, 2);
            poly(0x8A5030, [8, 26, 24, 26, 21, 31, 11, 31]);
            rect(0xB07A50, 8, 26, 16, 1);
        } else if (s == SP_ANKH) {
            ring(GOLD, 16, 13, 4, 3);
            rect(GOLD, 14, 17, 4, 13);
            rect(GOLD, 9, 17, 14, 3);
            rect(GOLD_L, 14, 17, 1, 13);
            circ(0x30D060, 16, 18, 1);
        } else if (s == SP_HEART) {
            circ(0xC01020, 13, 20, 4);
            circ(0xC01020, 19, 20, 4);
            poly(0xC01020, [9, 21, 23, 21, 16, 30]);
            circ(0xFF6A70, 12, 19, 1);
            rect(GOLD, 14, 14, 4, 3);
        } else if (s == SP_CHARGES) {
            poly(0x6A4A2A, [9, 22, 23, 22, 25, 31, 7, 31]);
            rect(0x8A6A3A, 9, 22, 14, 2);
            circ(0xFFC830, 12, 20, 2);
            circ(0xFFC830, 16, 19, 2);
            circ(0xFFC830, 20, 20, 2);
            rect(0xFFFFE0, 15, 18, 1, 1);
        } else if (s == SP_DISC) {
            polyM(LAPIS, [15, 22, 3, 18, 1, 22, 6, 25, 15, 26]);
            polyM(GOLD, [15, 22, 3, 18, 4, 20, 15, 23]);
            circ(GOLD, 16, 23, 5);
            circ(GOLD_L, 16, 23, 3);
            rect(0xC01810, 15, 17, 2, 2);
        } else if (s == SP_KEYG || s == SP_KEYL) {
            var c = s == SP_KEYG ? GOLD : 0x3A6AE0;
            var l = s == SP_KEYG ? GOLD_L : 0x8AB0FF;
            if (s == SP_KEYG) { ring(c, 16, 19, 3, 2); } else { ell(c, 16, 19, 3, 4); rect(l, 16, 16, 1, 6); }
            rect(c, 15, 22, 3, 9);
            rect(c, 18, 27, 3, 1);
            rect(c, 18, 29, 3, 1);
            rect(l, 15, 22, 1, 9);
            if (s == SP_KEYG) { rect(c, 11, 22, 11, 2); }
        } else if (s == SP_IDOL) {
            rect(GOLD_D, 12, 29, 8, 3);
            ell(GOLD, 16, 24, 4, 5);
            circ(GOLD, 16, 17, 3);
            polyM(GOLD, [13, 16, 13, 11, 15, 15]);
            rectM(0x30D060, 14, 17, 1, 1);
            rect(GOLD_L, 14, 21, 1, 6);
        } else if (s == SP_CHALICE) {
            poly(GOLD, [9, 16, 23, 16, 20, 23, 12, 23]);
            rect(GOLD_L, 9, 16, 14, 1);
            rect(GOLD, 15, 23, 2, 5);
            rect(GOLD, 11, 28, 10, 3);
            circ(0xC01820, 16, 19, 1);
            circ(LAPIS, 12, 18, 1);
            circ(LAPIS, 20, 18, 1);
        } else if (s == SP_MASK) {
            polyM(LAPIS, [8, 12, 13, 9, 13, 30, 7, 28]);
            polyM(GOLD, [10, 14, 13, 13, 13, 29, 9, 27]);
            ell(GOLD, 16, 18, 5, 8);
            rect(LAPIS, 9, 13, 14, 1);
            rectM(0x101010, 13, 16, 2, 1);
            rect(GOLD_D, 15, 21, 2, 2);
            rect(0x8A2A1A, 14, 24, 4, 1);
            rect(LAPIS, 15, 26, 2, 5);
        }
    }

    function weapon(w) {
        var b = canvas(WEAP_W, TEX, true);
        var bronze = 0xC8903A;
        if (w <= 1) {
            if (w == 0) {
                rect(0x4A2A10, 30, 20, 5, 12);
                poly(bronze, [31, 21, 29, 13, 26, 6, 21, 2, 15, 2, 19, 5, 24, 9, 27, 15, 29, 21]);
                poly(GOLD_L, [15, 2, 21, 2, 26, 6, 25, 7, 20, 4]);
                ell(SKIN, 32, 27, 6, 5);
                rect(SKIN_D, 27, 24, 10, 1);
            } else {
                rect(0x4A2A10, 25, 22, 10, 4);
                poly(bronze, [26, 22, 18, 20, 10, 17, 4, 13, 2, 15, 9, 20, 17, 24, 25, 26]);
                poly(GOLD_L, [2, 15, 4, 13, 10, 17, 9, 18]);
                ell(SKIN, 31, 27, 7, 5);
                rect(SKIN_D, 25, 25, 12, 1);
            }
            rect(GOLD, 29, 20, 7, 2);
            return b;
        }
        if (w <= 3) {
            if (w == 3) {
                circ(0xFFB020, 24, 7, 10);
                circ(0xFFE070, 24, 7, 7);
                circ(0xFFFFF0, 24, 7, 4);
            }
            rect(0x5A3A1A, 22, 8, 4, 24);
            rect(0x7A5A2A, 22, 8, 1, 24);
            rect(GOLD, 21, 13, 6, 2);
            rect(GOLD, 21, 20, 6, 2);
            poly(GOLD, [17, 7, 19, 0, 21, 4]);
            poly(GOLD, [31, 7, 29, 0, 27, 4]);
            circ(GOLD, 24, 6, 5);
            circ(w == 3 ? 0xFFFFFF : GOLD_L, 24, 6, 3);
            ell(SKIN, 24, 27, 7, 5);
            rect(SKIN_D, 18, 25, 12, 1);
            rect(SKIN_D, 18, 28, 12, 1);
            return b;
        }
        polyM(LAPIS, [22, 19, 4, 14, 2, 18, 8, 22, 22, 23]);
        polyM(GOLD, [22, 19, 4, 14, 5, 16, 22, 20]);
        if (w == 5) {
            circ(0xFFB020, 24, 19, 11);
            circ(0xFFF0A0, 24, 19, 8);
        }
        circ(GOLD, 24, 20, 7);
        circ(w == 5 ? 0xFFFFFF : GOLD_L, 24, 20, 4);
        ell(SKIN, 9, 28, 6, 4);
        ell(SKIN, 38, 28, 6, 4);
        rect(SKIN_D, 5, 27, 9, 1);
        rect(SKIN_D, 34, 27, 9, 1);
        return b;
    }
}
