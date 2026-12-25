import Toybox.Ant;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

const EMPTY = 0;
const X = 1;
const O = 2;
const DRAW = 3;

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

class TicTacToeView extends WatchUi.View {
    var mMe as Number = EMPTY;
    var mChannel as GameChannel? = null;
    var mLinked as Boolean = false;
    var mBoard as Array<Number> = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    var mTurn as Number = X;
    var mWinner as Number = EMPTY;
    var mRound as Number = 0;
    var mCursor as Number = 4;
    var mPending as Number = -1;
    var mAskedMs as Number = 0;
    var mNote as String = "";
    var mSent as Number = 0;
    var mTry as Number = 1;
    var mRadioOff as Boolean = false;
    var mNumber as Number = 0;
    var mWatchdog as Timer.Timer = new Timer.Timer();
    var mMissed as Number = 0;

    function initialize() {
        View.initialize();
    }

    function log(text as String) as Void {
        if (DIAGNOSTICS) {
            System.println(text);
        }
    }

    function host() as Void {
        mMe = X;
        mNote = "waiting for O";
        mNumber = 1 + Math.rand() % 65000;
        mChannel = new GameChannel(self, true, mNumber);
        broadcast();
        mWatchdog.start(method(:checkRadio), 1000, true);
        log("hosting");
        WatchUi.requestUpdate();
    }

    function join() as Void {
        mMe = O;
        mNote = "looking for a game";
        mChannel = new GameChannel(self, false, 0);
        mWatchdog.start(method(:checkRadio), 1000, true);
        log("joining");
        WatchUi.requestUpdate();
    }

    function checkRadio() as Void {
        if (mChannel.mHeard > 0) {
            mWatchdog.stop();
            mRadioOff = false;
        } else if (mChannel.isSilent()) {
            mTry++;
            mRadioOff = true;
            log("radio silent, try " + mTry);
            mChannel.stop();
            mChannel = new GameChannel(self, mMe == X, mNumber);
            if (mMe == X) {
                broadcast();
            }
        }
        WatchUi.requestUpdate();
    }

    function broadcast() as Void {
        var b = mBoard;
        mChannel.send([MSG_BOARD, mRound,
            b[0] | (b[1] << 2) | (b[2] << 4) | (b[3] << 6),
            b[4] | (b[5] << 2) | (b[6] << 4) | (b[7] << 6),
            b[8], mTurn, mWinner, 0], false);
    }

    function onPacket(p as Array<Number>) as Void {
        if (mMe == X) {
            if (p[0] == MSG_JOIN && !mLinked) {
                mLinked = true;
                mNote = "";
                log("O joined");
            } else if (p[0] == MSG_MOVE && p[1] == mRound && mTurn == O) {
                place(p[2], O);
            }
        } else if (mMe == O && p[0] == MSG_BOARD) {
            if (!mLinked) {
                mLinked = true;
                mNote = "";
                sendJoin();
                log("joined X");
            }
            var newRound = p[1] != mRound;
            mRound = p[1];
            for (var i = 0; i < 9; i++) {
                var packed = i < 4 ? p[2] : i < 8 ? p[3] : p[4];
                mBoard[i] = (packed >> ((i % 4) * 2)) & 3;
            }
            mTurn = p[5];
            mWinner = p[6];
            if (newRound || (mPending >= 0 && mBoard[mPending] != EMPTY)) {
                if (!newRound) {
                    log("on X's board after " + (System.getTimer() - mAskedMs) + " ms");
                }
                mPending = -1;
            }
            keepCursorOnEmpty();
        }
        WatchUi.requestUpdate();
    }

    function sendJoin() as Void {
        mChannel.send([MSG_JOIN, 0, 0, 0, 0, 0, 0, 0], true);
    }

    function sendMove() as Void {
        mChannel.send([MSG_MOVE, mRound, mPending, 0, 0, 0, 0, 0], true);
    }

    function logRadio(code as Number) as Void {
        if (code == Ant.MSG_CODE_EVENT_TX) {
            mSent++;
            if (mSent == 1 || mSent % 100 == 0) {
                log("sent " + mSent);
            }
        } else if (code == Ant.MSG_CODE_EVENT_RX_FAIL) {
            mMissed++;
            if (mMissed == 1 || mMissed % 20 == 0) {
                log("missed " + mMissed);
            }
        } else {
            log("radio event " + code);
        }
    }

    function onRadioEvent(code as Number) as Void {
        if (DIAGNOSTICS) {
            logRadio(code);
        }
        if (code == Ant.MSG_CODE_EVENT_TX && mMe == X) {
            broadcast();
        } else if (code == Ant.MSG_CODE_EVENT_TRANSFER_TX_FAILED && mMe == O && mLinked) {
            log("send failed, again");
            if (mPending >= 0) {
                sendMove();
            } else {
                sendJoin();
            }
        } else if (code == Ant.MSG_CODE_EVENT_RX_SEARCH_TIMEOUT) {
            mNote = "no game found";
            log(mNote);
        } else if (code == Ant.MSG_CODE_EVENT_RX_FAIL_GO_TO_SEARCH) {
            mLinked = false;
            mNote = "lost X, looking again";
            log(mNote);
        } else if (code == Ant.MSG_CODE_EVENT_CHANNEL_CLOSED && mMe == O && !mLinked) {
            mChannel.openChannel();
        }
        WatchUi.requestUpdate();
    }

    function place(cell as Number, who as Number) as Void {
        if (cell < 0 || cell > 8 || mBoard[cell] != EMPTY || mWinner != EMPTY || mTurn != who) {
            return;
        }
        mBoard[cell] = who;
        mTurn = who == X ? O : X;
        mWinner = winner();
        keepCursorOnEmpty();
        log((who == X ? "X" : "O") + " takes " + cell + (mWinner == EMPTY ? "" : mWinner == DRAW ? ", draw" : mWinner == X ? ", X wins" : ", O wins"));
        broadcast();
        WatchUi.requestUpdate();
    }

    function winner() as Number {
        for (var i = 0; i < LINES.size(); i++) {
            var l = LINES[i];
            var a = mBoard[l[0]];
            if (a != EMPTY && a == mBoard[l[1]] && a == mBoard[l[2]]) {
                return a;
            }
        }
        for (var i = 0; i < 9; i++) {
            if (mBoard[i] == EMPTY) {
                return EMPTY;
            }
        }
        return DRAW;
    }

    function myTurn() as Boolean {
        return mLinked && mWinner == EMPTY && mTurn == mMe && mPending < 0;
    }

    function keepCursorOnEmpty() as Void {
        if (mBoard[mCursor] != EMPTY) {
            moveCursor(1);
        }
    }

    function moveCursor(step as Number) as Void {
        for (var i = 1; i <= 9; i++) {
            var c = (mCursor + step * i + 18) % 9;
            if (mBoard[c] == EMPTY) {
                mCursor = c;
                break;
            }
        }
        WatchUi.requestUpdate();
    }

    function moveCursorTo(cell as Number) as Void {
        if (mBoard[cell] == EMPTY) {
            mCursor = cell;
        }
    }

    function choose(cell as Number) as Void {
        if (mMe == X && mWinner != EMPTY) {
            mBoard = [0, 0, 0, 0, 0, 0, 0, 0, 0];
            mRound = (mRound + 1) % 256;
            mWinner = EMPTY;
            mTurn = mRound % 2 == 0 ? X : O;
            log("round " + mRound);
            broadcast();
            WatchUi.requestUpdate();
            return;
        }
        if (!myTurn() || mBoard[cell] != EMPTY) {
            return;
        }
        if (mMe == X) {
            place(cell, X);
        } else {
            mPending = cell;
            mAskedMs = System.getTimer();
            sendMove();
            log("O asks for " + cell);
        }
        WatchUi.requestUpdate();
    }

    function cellAt(x as Number, y as Number) as Number {
        var g = gridBox();
        var col = (x - g[0]) / g[2];
        var row = (y - g[1]) / g[2];
        if (x < g[0] || y < g[1] || col > 2 || row > 2) {
            return -1;
        }
        return row * 3 + col;
    }

    function gridBox() as Array<Number> {
        var cell = System.getDeviceSettings().screenWidth * 15 / 100;
        var w = System.getDeviceSettings().screenWidth;
        var h = System.getDeviceSettings().screenHeight;
        return [(w - cell * 3) / 2, (h - cell * 3) / 2 + cell / 6, cell];
    }

    function status() as String {
        if (mMe == EMPTY) {
            return "Tic-tac-toe";
        }
        if (mRadioOff) {
            return "no radio";
        }
        if (mNote.length() > 0) {
            return mNote;
        }
        if (mWinner == DRAW) {
            return mMe == X ? "draw - START again" : "draw";
        }
        if (mWinner != EMPTY) {
            var won = mWinner == mMe ? "you win" : "you lose";
            return mMe == X ? won + " - START" : won;
        }
        return myTurn() ? "your turn" : (mTurn == mMe ? "sending..." : (mTurn == X ? "X" : "O") + " to play");
    }

    function onUpdate(dc as Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        if (mMe == EMPTY) {
            dc.drawText(w / 2, h / 4, Graphics.FONT_MEDIUM, "Tic-tac-toe", Graphics.TEXT_JUSTIFY_CENTER);
            dc.drawText(w / 2, h / 2 - 30, Graphics.FONT_SMALL, "START  host a game", Graphics.TEXT_JUSTIFY_CENTER);
            dc.drawText(w / 2, h / 2 + 20, Graphics.FONT_SMALL, "DOWN  join a game", Graphics.TEXT_JUSTIFY_CENTER);
            return;
        }
        var g = gridBox();
        var x0 = g[0], y0 = g[1], c = g[2];
        dc.drawText(w / 2, y0 - c / 2 - 30, Graphics.FONT_SMALL, status(), Graphics.TEXT_JUSTIFY_CENTER);
        if (myTurn()) {
            dc.setColor(0x303050, Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(x0 + (mCursor % 3) * c + 4, y0 + (mCursor / 3) * c + 4, c - 8, c - 8);
        }
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(4);
        for (var i = 1; i < 3; i++) {
            dc.drawLine(x0 + i * c, y0, x0 + i * c, y0 + 3 * c);
            dc.drawLine(x0, y0 + i * c, x0 + 3 * c, y0 + i * c);
        }
        dc.setPenWidth(8);
        var m = c / 4;
        for (var i = 0; i < 9; i++) {
            var cx = x0 + (i % 3) * c + c / 2;
            var cy = y0 + (i / 3) * c + c / 2;
            if (mBoard[i] == X) {
                dc.setColor(0x55AAFF, Graphics.COLOR_TRANSPARENT);
                dc.drawLine(cx - m, cy - m, cx + m, cy + m);
                dc.drawLine(cx - m, cy + m, cx + m, cy - m);
            } else if (mBoard[i] == O) {
                dc.setColor(0xFFAA00, Graphics.COLOR_TRANSPARENT);
                dc.drawCircle(cx, cy, m + 2);
            }
        }
        dc.setPenWidth(1);
        dc.setColor(mMe == X ? 0x55AAFF : 0xFFAA00, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, y0 + 3 * c + 12, Graphics.FONT_XTINY, mRadioOff ? "airplane mode on?" : mMe == X ? "you are X" : "you are O", Graphics.TEXT_JUSTIFY_CENTER);
        if (!mLinked) {
            dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
            dc.drawText(w / 2, y0 + 3 * c + 12 + dc.getFontHeight(Graphics.FONT_XTINY), Graphics.FONT_XTINY, "BACK to leave", Graphics.TEXT_JUSTIFY_CENTER);
        }
        if (DIAGNOSTICS) {
            dc.setColor(Graphics.COLOR_GREEN, Graphics.COLOR_TRANSPARENT);
            dc.drawText(w / 2, h / 40, Graphics.FONT_XTINY, "try " + mTry + " got " + mChannel.mHeard, Graphics.TEXT_JUSTIFY_CENTER);
        }
    }
}
