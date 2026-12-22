import Toybox.Graphics;
import Toybox.Lang;

const HOUR_NAMES = ["DAY", "GOLDEN HOUR", "DUSK", "NIGHT", "DAWN"];
const CLOSE_MS = 350;
const SHUT_MS = 600;
const REPAINT_MS = 200;
const TOUR_HOUR_MS = 40000;
const CURTAIN = 0x0B1026;

// Closes like an eye while the hour changes, because painting the whole town again takes longer than a frame.
class Curtain {
    private var mWalk as Walk;
    private var mClosing as Boolean = false;
    var shut as Boolean = false;
    private var mPainted as Boolean = false;
    private var mClock as Number = CLOSE_MS;

    function initialize(walk as Walk) {
        mWalk = walk;
    }

    function close() as Void {
        if (mClosing || shut) { return; }
        mClosing = true;
        mClock = 0;
    }

    // True when a page was there to turn, or still is.
    function turnPage() as Boolean {
        var pages = mWalk.post.pages;
        if (!shut || pages.size() == 0) { return false; }
        if (mClock > PAGE_LEAST_MS) {
            pages.remove(pages[0]);
            mClock = 0;
        }
        return true;
    }

    // Draws over the picture, or in place of it when shut.
    function draw(dc as Graphics.Dc, ms as Number) as Void {
        mClock += ms;
        var middle = dc.getWidth() / 2;
        if (shut) {
            var post = mWalk.post;
            if (post.pages.size() > 0) {
                post.drawPage(dc, mPainted);
            } else {
                dc.setColor(0xFFE9A8, CURTAIN);
                dc.clear();
                dc.drawText(middle, middle, Graphics.FONT_SMALL, HOUR_NAMES[mWalk.world.shop.hour], Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            }
            if (!mPainted) {
                mPainted = !mWalk.repaint(REPAINT_MS);
            } else if (post.pages.size() == 0 && mClock > SHUT_MS) {
                shut = false;
                mClock = 0;
            }
            return;
        }
        if (mClosing && mClock >= CLOSE_MS) {
            mClosing = false;
            shut = true;
            mClock = 0;
            var shop = mWalk.world.shop;
            var hour = mWalk.nextHour();
            mPainted = hour == shop.hour;
            if (!mPainted) { shop.turnTo(hour); }
        }
        if (mClock < CLOSE_MS) {
            var part = mClock.toFloat() / CLOSE_MS;
            var hole = (middle * (mClosing ? 1 - part : part)).toNumber();
            var thick = middle - hole + 2;
            dc.setColor(CURTAIN, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(thick);
            dc.drawCircle(middle, middle, hole + thick / 2);
        } else if (mWalk.post.pages.size() > 0 || mWalk.finale.wantsNight() || (mWalk.touring && !mWalk.post.carrying() && mClock > TOUR_HOUR_MS)) {
            close();
        }
    }
}
