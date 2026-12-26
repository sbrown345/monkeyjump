import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;

const NOWHERE = -1;
const NODE_PICTURES = YAWS * 7;
const WALK_MS = 100;
const FLY_MS = 95;
const TURN_MS = 95;
const CYCLE_MS = 110;
const ABOUT_MS = 260;
const LOOK_AHEAD = 7;
const ROWS_WAITING = 8;
const JUMP_MS = 620;
const JUMP_HEIGHT = 1.35;
const STAR_REACH = 0.4;
const LANE_SPEED = 0.0035;
const REST_MS = 900;
const IDLE_MS = 25000;
const TOUR = [0, 4, 6, 8, 10, 12, 14, 15, 13, 11, 9, 7, 3, 0, 16, 12, 14] as Array<Number>;

enum Goal {
    GOAL_REST,
    GOAL_TURN,
    GOAL_GO
}

class Trip {
    var daylight as Daylight = new Daylight(CYCLE_MS);
    var stage as Stage;
    var pip as Pip = new Pip();
    private var mSigns as Signs;
    private var mWidth as Number;
    private var mHeight as Number;

    var here as Number = 0;
    var next as Number = NOWHERE;
    private var mPart as Float = 0.0;
    private var mAbout as Boolean = false;
    private var mGoal as Goal = GOAL_REST;
    private var mTurn as Number = 1;
    private var mTurnTo as Number = 0;
    private var mThenGo as Boolean = false;
    var edge as Number = NOWHERE;
    private var mStarAt as Dictionary<Number, Number> = {} as Dictionary<Number, Number>;

    private var mJump as Number = NOWHERE;
    private var mLane as Float = 0.0;
    private var mLaneTo as Float = 0.0;
    var jar as StarJar = new StarJar(STARS.size());

    var touring as Boolean = true;
    private var mTourStop as Number = 0;
    private var mRest as Number = 0;
    private var mStalls as Number = 0;
    private var mMoved as Number = 0;

    function initialize(width as Number, height as Number) {
        mWidth = width;
        mHeight = height;
        stage = new Stage(width, height, daylight);
        mSigns = new Signs(width, height);
    }

    function report() as String {
        var text = "at=" + here + " edge=" + edge + " moved=" + mMoved + " stalls=" + mStalls + " loads=" + stage.library.loads + " stars=" + jar.score;
        mStalls = 0;
        mMoved = 0;
        return text;
    }

    function node() as Number {
        return here < NODE_PICTURES ? here / YAWS : NOWHERE;
    }

    function flying() as Boolean {
        return edge != NOWHERE && EDGES[edge][EDGE_FLIES] == 1;
    }

    private function after(picture as Number) as Number {
        if (picture < NODE_PICTURES) {
            var first = picture - picture % YAWS;
            if (mGoal == GOAL_TURN && picture - first != mTurnTo) { return first + (picture - first + mTurn + YAWS) % YAWS; }
            if (mGoal == GOAL_GO && edge != NOWHERE && EDGES[edge][EDGE_FROM] * YAWS == first) { return EDGES[edge][EDGE_FIRST]; }
            return NOWHERE;
        }
        var e = EDGES[edge];
        return picture + 1 < e[EDGE_FIRST] + e[EDGE_COUNT] ? picture + 1 : e[EDGE_TO] * YAWS + e[EDGE_ARRIVE];
    }

    private function exitAt(yaw as Number) as Number {
        var edges = EDGES;
        var count = edges.size();
        var from = node();
        for (var i = 0; i < count; i++) {
            var e = edges[i];
            if (e[EDGE_FROM] == from && e[EDGE_LEAVE] == yaw) { return i; }
        }
        return NOWHERE;
    }

    private function exitBeside(way as Number) as Number {
        var best = NOWHERE;
        var least = YAWS + 1;
        for (var i = 0; i < EDGES.size(); i++) {
            if (EDGES[i][EDGE_FROM] != node()) { continue; }
            var turn = (way * (EDGES[i][EDGE_LEAVE] - here % YAWS) + YAWS) % YAWS;
            if (turn > 0 && turn < least) {
                least = turn;
                best = i;
            }
        }
        return best;
    }

    private function touch() as Void {
        if (touring) { jar.putTourStarsBack(); }
        touring = false;
        mRest = 0;
    }

    function pressGo() as Void {
        touch();
        go();
    }

    function pressSide(way as Number) as Void {
        touch();
        if (node() != NOWHERE) {
            if (mGoal == GOAL_GO) { return; }
            var to = exitBeside(way);
            if (to != NOWHERE) { turnTo(way, EDGES[to][EDGE_LEAVE]); }
        } else if (flying()) {
            mLaneTo += way * 0.5;
            if (mLaneTo > 1) { mLaneTo = 1.0; }
            if (mLaneTo < -1) { mLaneTo = -1.0; }
        } else {
            turnAbout();
        }
    }

    private function go() as Void {
        if (node() == NOWHERE) {
            if (!flying() && mJump == NOWHERE) { mJump = 0; }
            return;
        }
        if (mGoal == GOAL_TURN) { mThenGo = true; }
        if (mGoal != GOAL_REST) { return; }
        var way = exitAt(here % YAWS);
        if (way == NOWHERE) { return; }
        take(way);
        mGoal = GOAL_GO;
    }

    private function take(way as Number) as Void {
        edge = way;
        mStarAt = {} as Dictionary<Number, Number>;
        var last = EDGES[way][EDGE_COUNT] - 1;
        for (var i = 0; i < STARS.size(); i++) {
            var s = STARS[i];
            if (s[STAR_EDGE] == way) { mStarAt.put(s[STAR_AT], i); } else if (s[STAR_BACK_EDGE] == way) { mStarAt.put(last - s[STAR_AT], i); }
        }
    }

    private function turnTo(way as Number, yaw as Number) as Void {
        mGoal = GOAL_TURN;
        mThenGo = false;
        mTurn = way;
        mTurnTo = yaw;
    }

    private function turnAbout() as Void {
        if (mAbout || mJump != NOWHERE) { return; }
        var e = EDGES[edge];
        var back = e[EDGE_BACK];
        if (back == NOWHERE) { return; }
        next = EDGES[back][EDGE_FIRST] + e[EDGE_COUNT] - 1 - (here - e[EDGE_FIRST]);
        take(back);
        mAbout = true;
        mPart = 0.0;
    }

    function advance(ms as Number) as Void {
        daylight.advance(ms);
        if (touring) { tour(ms); } else if (next == NOWHERE) {
            mRest += ms;
            if (mRest > IDLE_MS) { joinTour(); }
        }
        if (mJump != NOWHERE) {
            mJump += ms;
            if (mJump > JUMP_MS) { mJump = NOWHERE; }
        }
        if (!flying()) { mLaneTo = 0.0; }
        var drift = mLaneTo - mLane;
        var most = ms * LANE_SPEED;
        mLane += drift > most ? most : drift < -most ? -most : drift;
        pip.advance(ms, moving(), flying(), mJump != NOWHERE, drift);

        if (next == NOWHERE) { next = after(here); }
        var period = mAbout ? ABOUT_MS : flying() ? FLY_MS : here < NODE_PICTURES ? TURN_MS : WALK_MS;
        if (next != NOWHERE) {
            var slides = mAbout || here < NODE_PICTURES;
            // A slide shows the next picture from its start, a zoom only at its end.
            if (!slides || stage.ready(next)) {
                mPart += ms.toFloat() / period;
                if (mPart >= 1.0) {
                    if (stage.ready(next)) {
                        arrive();
                    } else {
                        mPart = 1.0;
                        mStalls++;
                    }
                }
            }
        }
        build(ROWS * ms / period + 2);
    }

    private function build(rows as Number) as Void {
        if (next == NOWHERE) {
            if (stage.ready(here)) { preload(); } else { stage.build(here, ROWS, [here] as Array<Number>); }
            return;
        }
        if (!stage.ready(next)) {
            stage.build(next, rows > ROWS_WAITING ? rows : ROWS_WAITING, [here, next] as Array<Number>);
            return;
        }
        var then = after(next);
        if (then == NOWHERE || stage.ready(then)) { preload(); } else { stage.build(then, rows, [here, next, then] as Array<Number>); }
    }

    private function moving() as Boolean {
        return mGoal == GOAL_GO && next != NOWHERE;
    }

    private function preload() as Void {
        var p = next == NOWHERE ? here : next;
        for (var i = 0; i < LOOK_AHEAD; i++) {
            var q = after(p);
            if (q == NOWHERE) { break; }
            p = q;
            if (stage.preload(p)) { return; }
        }
        if (node() == NOWHERE || mGoal != GOAL_REST) { return; }
        var ahead = exitAt(here % YAWS);
        if (ahead != NOWHERE && stage.preload(EDGES[ahead][EDGE_FIRST])) { return; }
        var first = here - here % YAWS;
        if (stage.preload(first + (here + 4) % YAWS)) { return; }
        stage.preload(first + (here + YAWS - 4) % YAWS);
    }

    private function arrive() as Void {
        here = next;
        mPart = 0.0;
        mAbout = false;
        mMoved++;
        if (here < NODE_PICTURES) {
            if (mGoal == GOAL_GO || here % YAWS == mTurnTo) {
                mGoal = GOAL_REST;
                edge = NOWHERE;
                mRest = 0;
                if (mThenGo) { go(); }
                mThenGo = false;
            }
        } else {
            collect();
            if (touring) { tourStars(); }
        }
        next = after(here);
    }

    private function collect() as Void {
        var at = here - EDGES[edge][EDGE_FIRST];
        for (var spot = at - 1; spot <= at + 1; spot++) {
            var i = mStarAt[spot];
            if (i == null || jar.taken[i]) { continue; }
            var s = STARS[i];
            if (s[STAR_HIGH] == 1 && lift() < STAR_REACH) { continue; }
            if (flying() && (mLane - s[STAR_LANE] / LANE_UNITS).abs() > STAR_REACH) { continue; }
            jar.take(i, touring);
            pip.sparkle();
            if (!touring && Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(40, 60)] as Array<Attention.VibeProfile>); }
        }
    }

    private function lift() as Float {
        if (mJump == NOWHERE) { return 0.0; }
        var u = mJump.toFloat() / JUMP_MS;
        return 4 * u * (1 - u) * JUMP_HEIGHT;
    }

    private function joinTour() as Void {
        touring = true;
        mRest = 0;
        for (var i = 0; i < TOUR.size(); i++) {
            if (EDGES[TOUR[i]][EDGE_FROM] == node()) {
                mTourStop = i;
                return;
            }
        }
    }

    private function tour(ms as Number) as Void {
        if (node() == NOWHERE) { return; }
        if (mGoal != GOAL_REST) { return; }
        mRest += ms;
        if (mRest < REST_MS) { return; }
        var way = TOUR[mTourStop];
        var yaw = EDGES[way][EDGE_LEAVE];
        if (here % YAWS != yaw) {
            turnTo((yaw - here % YAWS + YAWS) % YAWS <= YAWS / 2 ? 1 : -1, yaw);
            return;
        }
        mTourStop = (mTourStop + 1) % TOUR.size();
        go();
    }

    private function tourStars() as Void {
        var at = here - EDGES[edge][EDGE_FIRST];
        if (!flying()) {
            var above = mStarAt[at + 3];
            if (above != null && !jar.taken[above] && STARS[above][STAR_HIGH] == 1) { go(); }
            return;
        }
        for (var spot = at; spot < at + 9; spot++) {
            var i = mStarAt[spot];
            if (i != null && !jar.taken[i]) {
                mLaneTo = STARS[i][STAR_LANE] / LANE_UNITS;
                return;
            }
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        var facts = stage.library.facts(here);
        var zoom = 1.0;
        var dx = 0.0;
        var dy = 0.0;
        var slides = next != NOWHERE && (mAbout || (here < NODE_PICTURES && next < NODE_PICTURES));
        if (slides && mPart > 0) {
            if (mAbout) {
                dx = -VIEW_SIDE.toFloat();
            } else {
                var right = mTurn > 0;
                var turn = right ? facts : stage.library.facts(next);
                dx = (right ? turn[FACT_DX] : -turn[FACT_DX]) / 16.0;
            }
            stage.slide(dc, here, next, dx, dy, mPart);
            dx *= mPart;
        } else {
            if (next != NOWHERE && here >= NODE_PICTURES) {
                zoom = 1 + (facts[FACT_ZOOM] / 4096.0 - 1) * mPart;
                if (zoom < 1) { zoom = 1.0; }
                dx = facts[FACT_DX] / 16.0 * mPart;
                dy = facts[FACT_DY] / 16.0 * mPart;
                dx = slideThatCovers(dx, zoom, mWidth);
                dy = slideThatCovers(dy, zoom, mHeight);
            }
            stage.show(dc, here, zoom, dx, dy);
        }
        var then = next == NOWHERE || slides ? facts : stage.library.facts(next);
        if (!mAbout) { drawStars(dc, facts, then, slides, zoom, dx, dy); }
        var x = facts[FACT_FOOT_X] + (then[FACT_FOOT_X] - facts[FACT_FOOT_X]) * mPart;
        var y = facts[FACT_FOOT_Y] + (then[FACT_FOOT_Y] - facts[FACT_FOOT_Y]) * mPart;
        var size = facts[FACT_SCALE] + (then[FACT_SCALE] - facts[FACT_SCALE]) * mPart;
        pip.draw(dc, mWidth / 2 + x - VIEW_SIDE, mHeight / 2 + y - VIEW_SIDE, size, lift(), mLane, daylight.light, daylight.ink);
        if (node() != NOWHERE && mGoal != GOAL_GO) { drawExits(dc); }
        if (!touring || node() != NOWHERE) { mSigns.status(dc, jar.score, STARS.size(), touring); }
    }

    private function slideThatCovers(slide as Float, zoom as Float, side as Number) as Float {
        var farthest = (VIEW_SIDE * zoom - side / PIXEL.toFloat()) / 2;
        return slide > farthest ? farthest : slide < -farthest ? -farthest : slide;
    }

    private function drawStars(dc as Graphics.Dc, facts as Array<Number>, then as Array<Number>, slides as Boolean, zoom as Float, dx as Float, dy as Float) as Void {
        for (var i = FACT_STARS; i < facts.size(); i += 4) {
            var which = facts[i];
            if (jar.taken[which]) { continue; }
            var x = facts[i + 1] - VIEW_SIDE / 2;
            var y = facts[i + 2] - VIEW_SIDE / 2;
            var size = facts[i + 3];
            var sx = x * zoom + dx;
            var sy = y * zoom + dy;
            if (!slides) {
                for (var k = FACT_STARS; k < then.size(); k += 4) {
                    if (then[k] == which) {
                        sx = x + (then[k + 1] - VIEW_SIDE / 2 - x) * mPart;
                        sy = y + (then[k + 2] - VIEW_SIDE / 2 - y) * mPart;
                        size += (then[k + 3] - size) * mPart;
                        break;
                    }
                }
            }
            pip.drawStar(dc, mWidth / 2 + PIXEL * sx, mHeight / 2 + PIXEL * sy, size, which);
        }
    }

    private function drawExits(dc as Graphics.Dc) as Void {
        var yaw = here % YAWS;
        var ahead = mGoal == GOAL_REST ? exitAt(yaw) : NOWHERE;
        if (ahead != NOWHERE) { mSigns.ahead(dc, EDGES[ahead][EDGE_TO], EDGES[ahead][EDGE_FLIES] == 1); }
        if (mGoal == GOAL_REST) { mSigns.sides(dc); }
    }
}
