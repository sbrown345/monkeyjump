import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

enum { TITLE, READING, LOADING, PLAYING, PAUSED, RESULT, STOPPED, PICKING }

const CLIPS_PER_FRAME = 3;
const LIGHT_MS = 5000;
const FIRST_LAG = 60;
// Taps meant for the last notes of a song mustn't answer the card that follows it.
const CARD_MS = 900;

class SecondHandsApp extends Application.AppBase {
    private var mView as SecondHandsView?;
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        var view = new SecondHandsView();
        mView = view;
        return [view, new SecondHandsInput(view)];
    }
    function onStop(state as Dictionary?) as Void {
        if (mView != null) { (mView as SecondHandsView).silence(); }
    }
}

class SecondHandsView extends WatchUi.View {
    var mMode as Number = TITLE;
    var mChapter as Number = 0;
    var mUnlocked as Number = 0;
    var mHard as Boolean = false;
    private var mNewBest as Boolean = false;
    var mGig as Gig?;
    var mPages as Array<Page> = [] as Array<Page>;
    var mPage as Number = 0;
    private var mAfter as Boolean = false;
    private var mPicture as WatchUi.BitmapResource?;
    private var mPictureId as ResourceId?;
    private var mZones as Array<WatchUi.Drawable> = [] as Array<WatchUi.Drawable>;
    private var mWidth as Number = 0;
    private var mLitAt as Number = 0;
    private var mCardAt as Number = 0;

    function initialize() {
        View.initialize();
        var saved = Application.Storage.getValue("unlocked");
        if (saved instanceof Number) { mUnlocked = saved; mChapter = saved; }
        var hard = Application.Storage.getValue("hard");
        if (hard instanceof Boolean) { mHard = hard; }
    }

    function onLayout(dc as Graphics.Dc) as Void {
        mWidth = dc.getWidth();
        var third = mWidth * 0.36, height = dc.getHeight();
        mZones = [
            new WatchUi.Selectable({:identifier => 0, :locX => 0, :locY => 0, :width => third, :height => height}),
            new WatchUi.Selectable({:identifier => 1, :locX => third, :locY => 0, :width => mWidth - 2 * third, :height => height}),
            new WatchUi.Selectable({:identifier => 2, :locX => mWidth - third, :locY => 0, :width => third, :height => height})
        ] as Array<WatchUi.Drawable>;
    }

    function lane(x as Number) as Number { return x < mWidth * 0.36 ? 0 : x < mWidth * 0.64 ? 1 : 2; }

    private function go(mode as Number) as Void {
        mMode = mode;
        setLayout(mode == PLAYING ? mZones : [] as Array<WatchUi.Drawable>);
        WatchUi.requestUpdate();
    }

    function onHide() as Void { pause(); }

    function silence() as Void {
        if (mGig != null) { (mGig as Gig).mSpeaker.stop(); }
    }

    function pause() as Void {
        if (mMode != PLAYING) { return; }
        silence();
        go(PAUSED);
    }

    function quit() as Void {
        silence();
        mGig = null;
        go(TITLE);
    }

    function choose(by as Number) as Void {
        if (mMode != PICKING) { return; }
        mChapter = (mChapter + by + mUnlocked + 1) % (mUnlocked + 1);
        WatchUi.requestUpdate();
    }

    // A tap on the set list picks a level: the upper card is Normal and the lower one Hard.
    function pick(y as Number) as Void {
        var at = y.toFloat() / mWidth;
        if (at < 0.33 || at > 0.8) { return; }
        mHard = at > 0.565;
        Application.Storage.setValue("hard", mHard);
        next();
    }

    // A tap or START anywhere but in a song.
    function next() as Void {
        if (mMode == TITLE) {
            mPicture = null;
            go(PICKING);
        } else if (mMode == PICKING) {
            read(Story.before(mChapter), false);
        } else if (mMode == READING) {
            mPage++;
            if (mPage >= mPages.size()) { closeBook(); } else { WatchUi.requestUpdate(); }
        } else if (mMode == PAUSED) {
            (mGig as Gig).start();
            go(PLAYING);
        } else if (System.getTimer() - mCardAt < CARD_MS) {
            return;
        } else if (mMode == RESULT) {
            var chapter = mChapter;
            mGig = null;
            if (chapter + 1 < Chapters.COUNT) { mChapter = chapter + 1; }
            read(Story.after(chapter), true);
        } else if (mMode == STOPPED) {
            tuneUp();
        }
    }

    private function read(pages as Array<Page>, after as Boolean) as Void {
        mPages = pages;
        mPage = 0;
        mAfter = after;
        if (pages.size() == 0) { closeBook(); } else { go(READING); }
    }

    private function closeBook() as Void {
        var ended = mAfter && mPages[0][0] != null;
        mPages = [] as Array<Page>;
        if (ended) { mChapter = 0; go(TITLE); } else { tuneUp(); }
    }

    private function tuneUp() as Void {
        mGig = null;
        mPicture = null;
        mPictureId = null;
        go(LOADING);
    }

    private function finish(gig as Gig) as Void {
        gig.mSpeaker.stop();
        mCardAt = System.getTimer();
        Application.Storage.setValue("lag", gig.lag());
        if (gig.mFailed) { go(STOPPED); return; }
        if (mChapter == mUnlocked && mUnlocked + 1 < Chapters.COUNT) {
            mUnlocked++;
            Application.Storage.setValue("unlocked", mUnlocked);
        }
        mNewBest = Scores.save(mChapter, mHard, gig.mScore, gig.accuracy());
        go(RESULT);
    }

    private function picture(id as ResourceId) as WatchUi.BitmapResource {
        if (mPicture == null || mPictureId != id) {
            mPicture = null;
            mPicture = WatchUi.loadResource(id) as WatchUi.BitmapResource;
            mPictureId = id;
        }
        return mPicture as WatchUi.BitmapResource;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        if (mMode == PLAYING) {
            var gig = mGig as Gig;
            gig.step();
            gig.draw(dc);
            if (gig.mOver) { finish(gig); return; }
            keepLit();
            WatchUi.requestUpdate();
            return;
        }
        if (mMode == LOADING) { load(dc); return; }
        dc.setColor(BONE, Graphics.COLOR_BLACK);
        dc.clear();
        if (mMode == TITLE) { drawTitle(dc); }
        else if (mMode == PICKING) { drawSetList(dc); }
        else if (mMode == READING) { drawPage(dc); }
        else { drawCard(dc); }
    }

    private function keepLit() as Void {
        var now = System.getTimer();
        if (now - mLitAt < LIGHT_MS) { return; }
        mLitAt = now;
        try { Attention.backlight(true); } catch (e) {}
    }

    private function load(dc as Graphics.Dc) as Void {
        dc.setColor(BONE, Graphics.COLOR_BLACK);
        dc.clear();
        if (mGig == null) {
            var saved = Application.Storage.getValue("lag");
            mGig = new Gig(mChapter, mHard, mWidth, saved instanceof Number ? saved : FIRST_LAG);
        }
        var gig = mGig as Gig, ready = gig.mSpeaker.load(CLIPS_PER_FRAME);
        if (ready) {
            gig.start();
            gig.draw(dc);
            go(PLAYING);
            return;
        }
        var c = mWidth / 2, center = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.drawText(c, c * 0.86, Graphics.FONT_XTINY, "Chapter " + (mChapter + 1), center);
        dc.setColor(AMBER, Graphics.COLOR_TRANSPARENT);
        dc.drawText(c, c * 1.06, Graphics.FONT_TINY, Chapters.TITLES[mChapter], center);
        var a = gig.mSpeaker.progress() * 2 * Math.PI;
        dc.setColor(TEAL, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(6);
        dc.drawLine(c + c * 0.8 * Math.sin(a), c - c * 0.8 * Math.cos(a), c + c * 0.95 * Math.sin(a), c - c * 0.95 * Math.cos(a));
        WatchUi.requestUpdate();
    }

    private function words(dc as Graphics.Dc, text as String, font as Graphics.FontDefinition, top as Float, width as Float, height as Float) as Void {
        var fitted = Graphics.fitTextToArea(text, font, (width * mWidth).toNumber(), (height * mWidth).toNumber(), true);
        dc.drawText(mWidth / 2, top * mWidth, font, fitted == null ? text : fitted, Graphics.TEXT_JUSTIFY_CENTER);
    }

    private function drawTitle(dc as Graphics.Dc) as Void {
        dc.drawBitmap(0, 0, picture(Rez.Drawables.Title));
        dc.setColor(AMBER, Graphics.COLOR_TRANSPARENT);
        words(dc, (mChapter + 1) + ". " + Chapters.TITLES[mChapter], Graphics.FONT_XTINY, 0.79, 0.7, 0.09);
        dc.setColor(BONE, Graphics.COLOR_TRANSPARENT);
        words(dc, "Tap to start", Graphics.FONT_XTINY, 0.87, 0.55, 0.09);
    }

    private function drawStars(dc as Graphics.Dc, x as Float, y as Float, gap as Float, count as Number) as Void {
        for (var i = 0; i < 5; i++) {
            dc.setColor(i < count ? AMBER : 0x404040, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(mWidth * (x + gap * i), mWidth * y, mWidth * gap * 0.32);
        }
    }

    private function drawSetList(dc as Graphics.Dc) as Void {
        dc.setColor(BONE, Graphics.COLOR_TRANSPARENT);
        words(dc, "Chapter " + (mChapter + 1), Graphics.FONT_XTINY, 0.1, 0.6, 0.09);
        dc.setColor(AMBER, Graphics.COLOR_TRANSPARENT);
        words(dc, Chapters.TITLES[mChapter], Graphics.FONT_XTINY, 0.19, 0.8, 0.09);
        for (var row = 0; row < 2; row++) {
            var hard = row == 1, best = Scores.best(mChapter, hard), top = 0.33 + 0.235 * row, on = hard == mHard;
            dc.setColor(on ? 0x123C38 : 0x181818, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(mWidth * 0.1, mWidth * top, mWidth * 0.8, mWidth * 0.205, mWidth * 0.05);
            dc.setColor(hard ? CORAL : TEAL, Graphics.COLOR_TRANSPARENT);
            dc.drawText(mWidth * 0.16, mWidth * (top + 0.015), Graphics.FONT_XTINY, hard ? "Hard" : "Normal", Graphics.TEXT_JUSTIFY_LEFT);
            dc.setColor(BONE, Graphics.COLOR_TRANSPARENT);
            dc.drawText(mWidth * 0.84, mWidth * (top + 0.015), Graphics.FONT_XTINY, best[0] == 0 ? "New" : best[0], Graphics.TEXT_JUSTIFY_RIGHT);
            drawStars(dc, 0.185, top + 0.15, 0.06, Scores.stars(best[1]));
        }
        dc.setColor(BONE, Graphics.COLOR_TRANSPARENT);
        words(dc, mUnlocked > 0 ? "Swipe for chapters" : "Tap a level", Graphics.FONT_XTINY, 0.83, 0.6, 0.09);
    }

    private function drawPage(dc as Graphics.Dc) as Void {
        var page = mPages[mPage], id = page[0], who = page[1];
        if (id != null) {
            dc.drawBitmap(0, 0, picture(id));
            dc.setColor(who == YOU ? BONE : TEAL, Graphics.COLOR_TRANSPARENT);
            words(dc, page[2], Graphics.FONT_XTINY, 0.67, 0.68, 0.3);
            return;
        }
        var face = picture(Chapters.face(who));
        dc.drawBitmap((mWidth - face.getWidth()) / 2, mWidth * 0.05, face);
        dc.setColor(who == QUARTZ ? CORAL : TEAL, Graphics.COLOR_TRANSPARENT);
        words(dc, Story.NAMES[who], Graphics.FONT_XTINY, 0.56, 0.7, 0.09);
        dc.setColor(BONE, Graphics.COLOR_TRANSPARENT);
        words(dc, page[2], Graphics.FONT_XTINY, 0.645, 0.72, 0.3);
    }

    private function drawCard(dc as Graphics.Dc) as Void {
        var gig = mGig as Gig, percent = gig.mHits * 100 / gig.mAt.size();
        var head = mMode == PAUSED ? "On a break" : mMode == STOPPED ? "The watch stopped" : Chapters.TITLES[mChapter];
        dc.setColor(mMode == STOPPED ? CORAL : AMBER, Graphics.COLOR_TRANSPARENT);
        var fits = dc.getTextWidthInPixels(head, Graphics.FONT_TINY) < mWidth * 0.72;
        words(dc, head, fits ? Graphics.FONT_TINY : Graphics.FONT_XTINY, 0.2, 0.8, 0.12);
        dc.setColor(BONE, Graphics.COLOR_TRANSPARENT);
        if (mMode == RESULT) {
            drawStars(dc, 0.3, 0.38, 0.1, Scores.stars(gig.accuracy()));
            dc.setColor(BONE, Graphics.COLOR_TRANSPARENT);
            words(dc, "You hit " + percent + "% of the notes.", Graphics.FONT_XTINY, 0.44, 0.8, 0.09);
            words(dc, gig.mBest + " in a row", Graphics.FONT_XTINY, 0.52, 0.8, 0.09);
            words(dc, gig.mScore + (mNewBest ? " points, your best" : " points"), Graphics.FONT_XTINY, 0.6, 0.8, 0.09);
            if (gig.mWrong > 0) { words(dc, gig.mWrong + (gig.mWrong == 1 ? " wrong tap" : " wrong taps"), Graphics.FONT_XTINY, 0.68, 0.8, 0.09); }
        } else if (mMode == STOPPED) {
            words(dc, "Knuckles is ready to count you back in.", Graphics.FONT_XTINY, 0.4, 0.75, 0.3);
        } else {
            words(dc, "We'll pick up where you left off.", Graphics.FONT_XTINY, 0.42, 0.75, 0.2);
        }
        dc.setColor(TEAL, Graphics.COLOR_TRANSPARENT);
        words(dc, mMode == RESULT ? "Tap to continue" : mMode == PAUSED ? "Tap to resume or press BACK to quit" : "Tap to try again", Graphics.FONT_XTINY, 0.77, 0.6, 0.18);
    }
}

class SecondHandsInput extends WatchUi.BehaviorDelegate {
    private var mView as SecondHandsView;
    private var mTouchedAt as Number = -9999;
    private var mTouchedLane as Number = -1;

    function initialize(view as SecondHandsView) { BehaviorDelegate.initialize(); mView = view; }

    function onSelectable(event as WatchUi.SelectableEvent) as Boolean {
        var zone = event.getInstance(), lane = zone.identifier as Number;
        if (mView.mMode != PLAYING) { return true; }
        if (zone.getState() == :stateHighlighted) { strike(lane); }
        else if (event.getPreviousState() == :stateHighlighted) { (mView.mGig as Gig).lift(lane); }
        return true;
    }

    private function strike(lane as Number) as Void {
        var now = System.getTimer();
        if (lane == mTouchedLane && now - mTouchedAt < 80) { return; }
        mTouchedAt = now;
        mTouchedLane = lane;
        (mView.mGig as Gig).press(lane);
    }

    // A finger that lands exactly between two zones reaches neither, and arrives here instead.
    private function touch(event as WatchUi.ClickEvent) as Boolean {
        if (mView.mMode == PLAYING) { strike(mView.lane(event.getCoordinates()[0])); return true; }
        var now = System.getTimer();
        if (now - mTouchedAt < 250) { return true; }
        mTouchedAt = now;
        if (mView.mMode == PICKING) { mView.pick(event.getCoordinates()[1]); } else { mView.next(); }
        return true;
    }
    function onTap(event as WatchUi.ClickEvent) as Boolean { return touch(event); }
    function onRelease(event as WatchUi.ClickEvent) as Boolean { return touch(event); }

    function onKey(event as WatchUi.KeyEvent) as Boolean {
        if (event.getKey() != WatchUi.KEY_ENTER) { return false; }
        if (mView.mMode == PLAYING) { mView.pause(); } else { mView.next(); }
        return true;
    }

    function onNextPage() as Boolean { mView.choose(1); return true; }
    function onPreviousPage() as Boolean { mView.choose(-1); return true; }
    function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
        var way = event.getDirection();
        if (way == WatchUi.SWIPE_LEFT) { mView.choose(1); return true; }
        if (way == WatchUi.SWIPE_RIGHT && mView.mMode == PICKING) { mView.choose(-1); return true; }
        return mView.mMode == PLAYING;
    }

    function onBack() as Boolean {
        if (mView.mMode == TITLE) { return false; }
        if (mView.mMode == PLAYING) { mView.pause(); } else { mView.quit(); }
        return true;
    }
}
