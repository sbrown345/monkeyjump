import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

class ImpastoApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        return opened();
    }
}

class Controls extends WatchUi.InputDelegate {
    var view as Painting;
    function initialize(v as Painting) {
        InputDelegate.initialize();
        view = v;
    }
    function onKey(e as WatchUi.KeyEvent) as Boolean {
        var key = e.getKey();
        if (key == WatchUi.KEY_ESC) { System.exit(); }
        else if (key == WatchUi.KEY_ENTER) { view.toggle(); }
        else if (key == WatchUi.KEY_UP) { view.point(-2.36f); }
        else if (key == WatchUi.KEY_DOWN) { view.point(0.79f); }
        else { return false; }
        return true;
    }
    function onTap(e as WatchUi.ClickEvent) as Boolean {
        var p = e.getCoordinates();
        view.point(Math.atan2(p[1]-233, p[0]-233).toFloat());
        return true;
    }
}
class Painting extends WatchUi.View {
    var spot as Graphics.BufferedBitmap;
    var base as Graphics.BufferedBitmap;
    var shade as Graphics.BufferedBitmap;
    var shine as Graphics.BufferedBitmap;
    var diffuse as Array<Number> = new [256] as Array<Number>;
    var spec as Array<Number> = new [256] as Array<Number>;
    var row as Number = 0;
    var angle as Float = -2.6f;
    var target as Float = -2.6f;
    var last as Number = 0;
    var until as Number = 0;
    var hint as Number = 0;
    var flat as Boolean = true;
    var intro as Boolean = true;
    private var reveal as Timer.Timer = new Timer.Timer();
    private var labels as Array<Graphics.BufferedBitmap> = [];
    var ready as Boolean = false;
    function initialize() {
        View.initialize();
        spot = Graphics.createBufferedBitmap({:width=>776, :height=>776, :colorDepth=>16}).get() as Graphics.BufferedBitmap;
        base = Graphics.createBufferedBitmap({:width=>466, :height=>466, :colorDepth=>16}).get() as Graphics.BufferedBitmap;
        shade = Graphics.createBufferedBitmap({:width=>466, :height=>466, :palette=>KEYS}).get() as Graphics.BufferedBitmap;
        shine = Graphics.createBufferedBitmap({:width=>466, :height=>466, :palette=>KEYS}).get() as Graphics.BufferedBitmap;
    }
    private function label(text as String) as Void {
        var w = base.getDc().getTextWidthInPixels(text,Graphics.FONT_XTINY)/2+16;
        var image = Graphics.createBufferedBitmap({:width=>2*w, :height=>46}).get() as Graphics.BufferedBitmap;
        var dc = image.getDc();
        dc.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        dc.clear();
        dc.setFill(0xdf0a1630);
        dc.fillRoundedRectangle(0,0,2*w,46,23);
        dc.setColor(0xffeecc,Graphics.COLOR_TRANSPARENT);
        dc.drawText(w,23,Graphics.FONT_XTINY,text,Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        labels.add(image);
    }
    function begin() as Void {
        if (!intro) { return; }
        intro = false;
        flat = false;
        last = System.getTimer();
        hint = last+3600;
        WatchUi.requestUpdate();
    }
    function onHide() as Void {
        reveal.stop();
        if (ready && intro) { begin(); }
    }
    function toggle() as Void {
        intro = false;
        flat = !flat;
        until = System.getTimer();
        hint = until+1400;
        WatchUi.requestUpdate();
    }
    function point(a as Float) as Void {
        intro = false;
        flat = false;
        hint = 0;
        target = a;
        if (angle>3.1415927f) { angle-=6.2831853f; }
        if (angle< -3.1415927f) { angle+=6.2831853f; }
        if (target-angle > Math.PI) { target -= 6.2831853f; }
        if (target-angle < -Math.PI) { target += 6.2831853f; }
        until = System.getTimer()+1500;
        WatchUi.requestUpdate();
    }
    function load() as Void {
        if (row == 0) { label("Flat colour"); }
        if (row == 1) { label("Raised paint"); }
        if (row == 2) { label("Tap to move light"); }
        if (row==24) {
            spot.getDc().drawScaledBitmap(0,0,776,776,decoded(Rez.Drawables.Falloff));
            ready = true;
            last = System.getTimer();
            if (intro) { reveal.start(method(:begin),1450,false); }
            return;
        }
        var i = row/2;
        var tile = decoded((row%2==0 ? PAINT[i] : RELIEF[i]) as ResourceId);
        if (row%2==0) { base.getDc().drawBitmap(0,i*39,tile); }
        else {
            shade.getDc().drawBitmap(0,i*39,tile);
            shine.getDc().drawBitmap(0,i*39,tile);
        }
        row++;
    }
    function illuminate(dc as Graphics.Dc) as Void {
        var u = (Math.cos(angle)*128).toNumber();
        var v = (Math.sin(angle)*128).toNumber();
        var start = (Math.round(-angle*20.3718327f).toNumber()+256) & 127;
        var a = diffuse;
        var b = spec;
        var a0 = A0; var b0 = B0;
        var a1 = A1; var b1 = B1;
        var a2 = A2; var b2 = B2;
        var a3 = A3; var b3 = B3;
        var a4 = A4; var b4 = B4;
        var a5 = A5; var b5 = B5;
        var a6 = A6; var b6 = B6;
        var a7 = A7; var b7 = B7;
        var a8 = A8; var b8 = B8;
        var a9 = A9; var b9 = B9;
        var a10 = A10; var b10 = B10;
        var a11 = A11; var b11 = B11;
        var a12 = A12; var b12 = B12;
        var a13 = A13; var b13 = B13;
        var a14 = A14; var b14 = B14;
        var a15 = A15; var b15 = B15;
        for (var i=0; i<16; i++) {
            var j = (start+i*8)&127;
            a[i+0]=a0[j]; b[i+0]=b0[j];
            a[i+16]=a1[j]; b[i+16]=b1[j];
            a[i+32]=a2[j]; b[i+32]=b2[j];
            a[i+48]=a3[j]; b[i+48]=b3[j];
            a[i+64]=a4[j]; b[i+64]=b4[j];
            a[i+80]=a5[j]; b[i+80]=b5[j];
            a[i+96]=a6[j]; b[i+96]=b6[j];
            a[i+112]=a7[j]; b[i+112]=b7[j];
            a[i+128]=a8[j]; b[i+128]=b8[j];
            a[i+144]=a9[j]; b[i+144]=b9[j];
            a[i+160]=a10[j]; b[i+160]=b10[j];
            a[i+176]=a11[j]; b[i+176]=b11[j];
            a[i+192]=a12[j]; b[i+192]=b12[j];
            a[i+208]=a13[j]; b[i+208]=b13[j];
            a[i+224]=a14[j]; b[i+224]=b14[j];
            a[i+240]=a15[j]; b[i+240]=b15[j];
        }
        shade.setPalette(a);
        shine.setPalette(b);
        dc.setBlendMode(Graphics.BLEND_MODE_MULTIPLY);
        dc.drawBitmap(0,0,shade);
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(0,0,shine);
        dc.setBlendMode(Graphics.BLEND_MODE_MULTIPLY);
        dc.drawBitmap(-155+u,-155+v,spot);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
        var px = 233+(u*213>>7);
        var py = 233+(v*213>>7);
        dc.setFill(0x70102035);
        dc.fillCircle(px,py,15);
        dc.setFill(0x70ffba32);
        dc.fillCircle(px,py,13);
        dc.setFill(0xfffff7cb);
        dc.fillCircle(px,py,8);
    }
    function onUpdate(dc as Graphics.Dc) as Void {
        try {
            frame(dc);
        } catch (e instanceof Graphics.OutOfGraphicsMemoryException) {
            new Waiting().takeOver();
        }
    }

    private function frame(dc as Graphics.Dc) as Void {
        var now = System.getTimer();
        if (!ready) {
            load();
            dc.setColor(0xffbc36,0x08132c);
            dc.clear();
            dc.setPenWidth(4);
            dc.drawArc(233,233,36,Graphics.ARC_CLOCKWISE,90,90-row*360/24);
            WatchUi.requestUpdate();
            return;
        }
        dc.drawBitmap(0,0,base);
        if (!flat) {
            var ms = now-last;
            if (ms>60) { ms=60; }
            if (now<until) { angle += (target-angle)*ms*0.007f; }
            else {
                angle += ms*0.00125f;
                if (angle>3.1415927f) { angle-=6.2831853f; }
                if (angle< -3.1415927f) { angle+=6.2831853f; }
            }
            illuminate(dc);
        }
        last = now;
        if (flat || now<hint) {
            var tag = labels[flat ? 0 : (hint-now>1900 || until>0 ? 1 : 2)];
            dc.drawBitmap(233-tag.getWidth()/2,371,tag);
        }
        if (!flat) { WatchUi.requestUpdate(); }
    }
}
