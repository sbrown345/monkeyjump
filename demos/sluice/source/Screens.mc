import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Math;
import Toybox.WatchUi;

const NAME = "SLUICE";
// To either side of where a hit came from, in degrees.
const HURT_ARC = 42;

// The title, the cards and what else only this game shows.
class Screens extends Overlay {
    function initialize(width as Number, height as Number) {
        Overlay.initialize(width, height);
    }

    function loading(dc as Graphics.Dc, view as Stage, part as Float) as Void {
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        if (view.at == AT_TITLE) {
            title(dc, view);
        } else {
            text(dc, 0.36, Graphics.FONT_MEDIUM, NAME, ORANGE);
            text(dc, 0.49, Graphics.FONT_TINY, levelNames()[view.number], PALE);
        }
        dc.setColor(ORANGE, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(mWidth * 0.25, mHeight * 0.62, mWidth * 0.5 * part, 8);
    }

    function over(dc as Graphics.Dc, view as Stage, w as World, kit as Kit, lights as Lights) as Void {
        var at = view.at;
        if (at != AT_DEAD) { weapon(dc, w, kit, lights); }
        if (at == AT_PLAY) {
            hud(dc, w, kit);
        } else if (at == AT_TITLE) {
            title(dc, view);
        } else if (at == AT_PAUSE) {
            var sound = view.sound;
            card(dc, "PAUSED", "START  GO ON", "DOWN  SOUND " + (sound == null || sound.on ? "ON" : "OFF"), "BACK  TITLE", PALE);
        } else if (at == AT_DEAD) {
            // Lets the player see the fall.
            if (System.getTimer() - (view as SluiceView).endedAt < DEATH_MS) { return; }
            card(dc, "YOU DIED", w.level.name, w.kills + " OF " + w.many + " KILLED", "START  TRY AGAIN", 0xFF4030);
        } else if (at == AT_CLEAR) {
            card(dc, "WAY OUT", clock(w.ms), w.kills + " OF " + w.many + " KILLED", "START  NEXT LEVEL", 0x50E8FF);
        } else {
            card(dc, "YOU ESCAPED", "TIME " + clock(view.pastMs), view.first == 0 ? "BEST " + clock(view.best) : "FROM LEVEL " + (view.first + 1), "START  TITLE", 0x50E8FF);
        }
    }

    // Only the side that the hit came from turns red.
    protected function struck(dc as Graphics.Dc, w as World) as Void {
        var way = w.hurtWay;
        if (way == null) {
            Overlay.struck(dc, w);
            return;
        }
        var middle = 90 - Math.toDegrees(way - w.heading).toNumber();
        dc.drawArc(mWidth / 2, mHeight / 2, mWidth / 2 - 8, Graphics.ARC_COUNTER_CLOCKWISE, middle - HURT_ARC, middle + HURT_ARC);
    }

    private function title(dc as Graphics.Dc, view as Stage) as Void {
        text(dc, 0.1, Graphics.FONT_LARGE, NAME, ORANGE);
        dc.setColor(0x08080C, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, mHeight * 0.245, mWidth, mHeight * 0.195);
        text(dc, 0.25, Graphics.FONT_SMALL, view.offer, PALE);
        text(dc, 0.355, Graphics.FONT_XTINY, "UP / DOWN  CHOOSE", AMMO_COLOUR);
        text(dc, 0.72, Graphics.FONT_SMALL, "START TO PLAY", PALE);
        if (view.best > 0) { text(dc, 0.82, Graphics.FONT_XTINY, "BEST " + clock(view.best), AMMO_COLOUR); }
    }

    private function card(dc as Graphics.Dc, title as String, first as String, second as String, third as String, colour as Number) as Void {
        dc.setColor(0x08080C, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, mHeight * 0.24, mWidth, mHeight * 0.52);
        dc.setColor(colour, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, mHeight * 0.24, mWidth, 4);
        dc.fillRectangle(0, mHeight * 0.76, mWidth, 4);
        text(dc, 0.26, Graphics.FONT_MEDIUM, title, colour);
        text(dc, 0.42, Graphics.FONT_TINY, first, PALE);
        text(dc, 0.52, Graphics.FONT_TINY, second, PALE);
        text(dc, 0.63, Graphics.FONT_TINY, third, AMMO_COLOUR);
    }

    private function clock(ms as Number) as String {
        return (ms / 60000) + ":" + (ms / 1000 % 60).format("%02d");
    }
}
