import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.WatchUi;

class AstraCameraApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        return opened();
    }
}

const HINT_W = 280;
const HINT_H = 72;
const HINT_MS = 5000;
const HINTS = [
    ["Tap: walk", "START: camera"],
    ["Tap a side: move", "START: auto flight"],
    ["Auto flight", "START: hold still"]
] as Array<Array<String>>;

function limit(v as Float, lo as Float, hi as Float) as Float {
    return v < lo ? lo : (v > hi ? hi : v);
}

class Steer extends WatchUi.InputDelegate {
    var view as Cathedral;
    var lastX as Number = 0;
    var lastY as Number = 0;
    var dolly as Boolean = false;
    function initialize(v as Cathedral) {
        InputDelegate.initialize();
        view = v;
    }
    function onKey(e as WatchUi.KeyEvent) as Boolean {
        var k = e.getKey();
        if (k == WatchUi.KEY_UP) { view.td = limit(view.td - 1.25f, 9.95f, 13.05f); }
        else if (k == WatchUi.KEY_DOWN) { view.td = limit(view.td + 1.25f, 9.95f, 13.05f); }
        else if (k == WatchUi.KEY_ENTER) {
            view.mode = (view.mode + 1) % 3;
            view.start = System.getTimer();
            view.explain();
            return true;
        } else if (k == WatchUi.KEY_ESC) { System.exit(); }
        else { return false; }
        if (view.mode == 2) { view.mode = 1; }
        return true;
    }
    function onDrag(e as WatchUi.DragEvent) as Boolean {
        var p = e.getCoordinates();
        if (view.mode == 2) { view.mode = 0; }
        if (e.getType() == WatchUi.DRAG_TYPE_START) {
            dolly = p[0] > 390;
        } else if (dolly) {
            view.td = limit(view.td + (p[1] - lastY) * 0.016f, 9.95f, 13.05f);
        } else {
            view.tx = limit(view.tx + (p[0] - lastX) * 0.015f, -3.2f, 3.2f);
            view.th = limit(view.th - (p[1] - lastY) * 0.0125f, 2.95f, 5.75f);
        }
        lastX = p[0];
        lastY = p[1];
        return true;
    }
    function onTap(e as WatchUi.ClickEvent) as Boolean {
        var p = e.getCoordinates();
        if (view.mode == 1) {
            view.tx = limit((p[0]-233)*0.01875f, -3.2f, 3.2f);
            view.th = limit(4.1f-(p[1]-233)*0.0125f, 2.95f, 5.75f);
        } else { view.go(p[0],p[1]); }
        return true;
    }
}

class Cathedral extends WatchUi.View {
    var tx as Float = 0.0f;
    var th as Float = 4.1f;
    var td as Float = 11.5f;
    var x as Float = 0.0f;
    var h as Float = 4.1f;
    var d as Float = 11.5f;
    var ox as Float = 233.0f;
    var oy as Float = 170.61f;
    var mode as Number = 0;
    var start as Number = 0;
    var last as Number = 0;
    var flat as Boolean = false;
    var showHero as Boolean = true;
    var ids as Array<ResourceId> = assets();
    var art as Array<WatchUi.BitmapResource or Graphics.BufferedBitmap> = [];
    var loaded as Number = 0;
    var transform as Graphics.AffineTransform = new Graphics.AffineTransform();
    var opts as {:transform as Graphics.AffineTransform, :filterMode as Graphics.FilterMode};
    var px as Float = 0.0f;
    var py as Float = -3.5f;
    var bearing as Float = 0.0f;
    var angle as Float = 0.0f;
    var target as Float = 0.0f;
    var radius as Float = 3.5f;
    var goal as Float = 3.5f;
    var walking as Boolean = false;
    var hint as Graphics.BufferedBitmap = Graphics.createBufferedBitmap({:width => HINT_W, :height => HINT_H}).get() as Graphics.BufferedBitmap;
    var hintUntil as Number = 0;
    function explain() as Void {
        var lines = HINTS[mode];
        var dc = hint.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.setFill(0xd0111029);
        dc.fillRoundedRectangle(0, 0, HINT_W, HINT_H, 20);
        dc.setColor(0xffdc96, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < 2; i++) {
            dc.drawText(HINT_W / 2, HINT_H * (2 * i + 1) / 4, Graphics.FONT_XTINY, lines[i], Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }
        hintUntil = System.getTimer() + HINT_MS;
    }
    function initialize() {
        View.initialize();
        opts = {:transform => transform, :filterMode => Graphics.FILTER_MODE_BILINEAR};
    }
    function go(u as Number, v as Number) as Void {
        var z = v - oy;
        if (z < 1) { z = 1.0f; }
        var dist = 410 * h / z;
        var a = x + (u - ox) * dist / 410;
        var b = dist - d;
        target = Math.atan2(a,-b).toFloat();
        if (target - angle > 3.1415927f) { target -= 6.2831853f; }
        if (target - angle < -3.1415927f) { target += 6.2831853f; }
        goal = limit(Math.sqrt(a*a + b*b).toFloat(),3.15f,4.25f);
        walking = true;
    }
    function move(ms as Number) as Void {
        var turn = target - angle;
        var dr = goal - radius;
        var remaining = Math.sqrt(turn*turn*radius*radius + dr*dr).toFloat();
        var part = remaining < 0.001f ? 1.0f : limit(ms * 0.0024f / remaining,0.0f,1.0f);
        angle += turn * part;
        radius += dr * part;
        var nx = radius * Math.sin(angle).toFloat();
        var ny = -radius * Math.cos(angle).toFloat();
        if (nx != px || ny != py) { bearing = Math.atan2(nx-px,py-ny).toFloat(); }
        px = nx;
        py = ny;
        if (part >= 1) {
            walking = false;
            angle = Math.atan2(px,-py).toFloat();
        }
    }
    function sheet(dc as Graphics.Dc, i as Number, y as Float, u as Number, v as Number) as Void {
        var f = 410.0f / (d + y);
        var s = f * (11.5f + y) / 480;
        transform.setMatrix([s,0.0f,ox - x*f + (u-384)*s, 0.0f,s,oy + (h-4.1f)*f + (v-310.95652f)*s]);
        dc.drawBitmap2(0,0,art[i],opts);
    }
    function gate(dc as Graphics.Dc, i as Number, a as Float, u as Number) as Void {
        var s = 410.0f / d * 11.5f / 480;
        var sx = s * (1 - 0.76f*x / a);
        var sy = s * (h - 4.1f) / a;
        transform.setMatrix([sx,0.0f,ox+(u-384)*sx-0.24f*x*410/d,sy,s,oy+(u-384)*sy+29.04348f*s]);
        dc.drawBitmap2(0,0,art[i],opts);
    }
    function ground(dc as Graphics.Dc) as Void {
        var k = (d-11.5f)/1968;
        var q = 64.0f;
        var f = 410.0f/480;
        var t = f/(1+k*q);
        var z = h/4.1f;
        var shear = -x/4.1f;
        var y0 = oy+q*t*z;
        var top = (y0+0.5f).toNumber();
        var i=0;
        while (top < 466 && i < BANDS) {
            var end = EDGES[i+1].toFloat();
            var stride = end-q;
            var next = f/(1+k*end);
            var a = (t+next)*0.5f;
            var scale = (end*next-q*t)/stride;
            var bottom = (oy+end*next*z+0.5f).toNumber();
            var offset = q*t - scale*2;
            transform.setMatrix([a,shear*scale,ox-WIDTHS[i]*a+shear*offset,0.0f,z*scale,oy+z*offset]);
            dc.setClip(0,top,466,bottom-top);
            dc.drawBitmap2(0,0,art[i==0 ? 1 : i+12],opts);
            i++;
            top=bottom;
            q=end;
            t=next;
        }
        dc.clearClip();
    }
    function hero(dc as Graphics.Dc, now as Number) as Void {
        if (!showHero) { return; }
        var f = 410.0f/(d+py);
        var u = ox+(px-x)*f;
        var v = oy+h*f;
        var size = 2.1f*f;
        if (v-size > 466 || u < -size || u > 466+size) { return; }
        var yaw = Math.atan2(x-px,d+py).toFloat();
        var pose = (32.5f+(bearing-yaw)*1.2732395f).toNumber() & 7;
        if ((h-0.84f)*2.24f > d+py) { pose += 8; }
        var phase = walking ? (now/102)%4 : 0;
        var sw = size*0.49f;
        var sh = sw*h/Math.sqrt((d+py)*(d+py)+h*h+(px-x)*(px-x)).toFloat();
        dc.drawScaledBitmap(u-sw*0.5f,v-sh*0.5f,sw,sh,art[10]);
        var index=pose*4+phase;
        dc.drawScaledBitmap(u-size*0.5f,v-size*0.9f,size,size,art[SCOUT+index]);
        var lamp=MOUNTS[index];
        var r=size*0.23f+(now/84)%3;
        dc.drawScaledBitmap(u+((lamp&255)-32)*size/64-r,v-size*0.9f+(lamp>>8)*size/64-r,2*r,2*r,art[11]);
    }
    var piece as Number=0;
    var row as Number=0;
    var ready as Boolean=false;
    var preview as WatchUi.BitmapResource?=decoded(Rez.Drawables.Preview);

    function load() as Void {
        if (loaded<SCOUT) {
            var w=DIM[loaded*3];
            var height=DIM[loaded*3+1];
            if (row==0) {
                var buf=(loaded==0 || loaded==12)
                    ? Graphics.createBufferedBitmap({:width=>w,:height=>height,:colorDepth=>16}).get() as Graphics.BufferedBitmap
                    : Graphics.createBufferedBitmap({:width=>w,:height=>height}).get() as Graphics.BufferedBitmap;
                var ctx=buf.getDc();
                ctx.setColor(Graphics.COLOR_TRANSPARENT,Graphics.COLOR_TRANSPARENT);
                ctx.clear();
                art.add(buf);
            }
            var part=decoded(ids[piece]);
            (art[loaded] as Graphics.BufferedBitmap).getDc().drawBitmap(0,row,part);
            row+=DIM[loaded*3+2];
            piece++;
            if (row>=height) { row=0; loaded++; }
        } else {
            for (var k=0;k<8;k++) {
                art.add(decoded(ids[piece]));
                loaded++;
                piece++;
            }
            ready=piece==ids.size();
            if (ready) { explain(); }
        }
    }

    function sparks(dc as Graphics.Dc,now as Number) as Void {
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.setFill(0xcdffca65);
        for (var j=0;j<10;j++) {
            var age=(now/12+j*149)%266;
            var u=233+(j*79)%240-120+Math.sin(0.032f*age+j)*11;
            var v=233+2.35f*410/d-age;
            dc.fillRectangle(u,v,1+(j&1),2);
        }
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        try {
            frame(dc);
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            new Waiting().takeOver();
        }
    }

    private function frame(dc as Graphics.Dc) as Void {
        var now=System.getTimer();
        var ms=now-last;
        last=now;
        if (ms>100) { ms=100; }
        if (!ready) {
            load();
            dc.drawScaledBitmap(0,0,466,466,preview as WatchUi.BitmapResource);
            dc.setFill(0xc0091027);
            dc.fillRectangle(126,376,214,8);
            dc.setFill(0xffffcf75);
            dc.fillRectangle(129,378,208*piece/ids.size(),4);
        } else {
            preview = null;
            if (mode == 2) {
                var t = (now-start)*0.001f;
                tx = 3.15f*Math.sin(t*0.76f).toFloat();
                th = 4.1f+1.14f*Math.sin(t*1.15f).toFloat();
                td = 11.5f-1.44f*Math.sin(t*0.59f).toFloat();
            }
            var ease = mode == 2 ? 0.18f : limit(ms*0.0024f, 0.05f, 0.16f);
            x += (tx-x)*ease;
            h += (th-h)*ease;
            d += (td-d)*ease;
            ox=233.0f+x*410/d;
            oy=233.0f+(2.35f-h)*410/d;
            if (walking) { move(ms); }

            if (flat) {
                dc.drawBitmap(0,0,art[12]);
            } else {
                sheet(dc,0,13.4f,-32,8);
                ground(dc);
                sheet(dc,4,5.1f,338,366);
                if (py>1.62f) { hero(dc,now); }
                sheet(dc,5,1.62f,278,244);
                if (py<=1.62f && py>0) { hero(dc,now); }
                gate(dc,2,-4.78f,0);
                gate(dc,3,4.78f,464);
                sheet(dc,6,0.0f,255,161);
                sheet(dc,7,0.0f,275,427);
                if (py<=0 && py> -1.62f) { hero(dc,now); }
                sheet(dc,8,-1.62f,267,242);
                if (py<= -1.62f) { hero(dc,now); }
                sheet(dc,9,-5.1f,274,540);
                if (showHero) {
                    sparks(dc,now);
                    if (now < hintUntil) { dc.drawBitmap(233 - HINT_W / 2, 54, hint); }
                    if (mode == 1) {
                        dc.setFill(0xd0111029);
                        dc.fillCircle(233,29,18);
                        dc.setColor(0xffdc96, Graphics.COLOR_TRANSPARENT);
                        dc.setPenWidth(2);
                        dc.drawRectangle(223,23,20,13);
                        dc.drawCircle(233,29,4);
                        dc.drawLine(230,20,236,20);
                    }
                }
            }
        }
        WatchUi.requestUpdate();
    }
}
